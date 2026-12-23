import { signedTurn } from '../angles';
import { assemble, legDuration, makeStraightContinuation } from '../planner';
import type { Leg, Point, Pose, Robot, Route, Setup } from '../types';
import { MinPriorityQueue } from './min-priority-queue';
import { edgePickup, makePickupSpline, pickupControls, type PickupControls } from './pickup-leg';
import type { SplineSettings } from './settings';

type Arrival = { leg: Leg; previous: Arrival | null; score: number };
type PickupState = {
	pose: Pose;
	collected: number;
	remainingCost: number;
	straightFinish: Leg | null;
	settled: boolean;
};
type CandidateStep =
	| { kind: 'estimate' }
	| { kind: 'midpoint'; controls: PickupControls }
	| { kind: 'verified'; leg: Leg };

type Candidate = {
	from: PickupState;
	to: PickupState;
	previous: Arrival | null;
	step: CandidateStep;
	cost: number;
	priority: number;
};

const TIME_EPSILON = 1e-7;
const ESTIMATE: CandidateStep = { kind: 'estimate' };

function pickupState(pose: Pose, collected: number): PickupState {
	return { pose, collected, remainingCost: Infinity, straightFinish: null, settled: false };
}

function distance(a: Point, b: Point) {
	return Math.hypot(a.x - b.x, a.y - b.y);
}

function midpoint(a: Point, b: Point): Point {
	return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function midpointScoreBound([a, b, c, d]: PickupControls, robot: Robot, timeBound: number) {
	// Chords through an intermediate point and the two wrapped turns both bound the true motion below.
	const middle = { x: (a.x + 3 * b.x + 3 * c.x + d.x) / 8, y: (a.y + 3 * b.y + 3 * c.y + d.y) / 8 };
	const heading = Math.atan2((c.y - b.y) + (d.y - a.y), (c.x - b.x) + (d.x - a.x));
	const travel = distance(a, middle) + distance(middle, d);
	const leftTurn = Math.abs(signedTurn(a.heading, heading));
	const rightTurn = Math.abs(signedTurn(heading, d.heading));
	const time = Math.max(timeBound, travel / robot.speed + (leftTurn + rightTurn) / robot.turnSpeed - TIME_EPSILON);
	if (robot.curvatureLambda === 0) return time;

	// Split at t = 1/2. The control polygons bound arc length above, so
	// Cauchy–Schwarz bounds the integral of squared curvature below by turn² / length.
	const ab = midpoint(a, b);
	const bc = midpoint(b, c);
	const cd = midpoint(c, d);
	const leftInner = midpoint(ab, bc);
	const rightInner = midpoint(bc, cd);
	const halfMiddleEdge = distance(leftInner, rightInner) / 2;
	const leftLength = distance(a, ab) + distance(ab, leftInner) + halfMiddleEdge;
	const rightLength = halfMiddleEdge + distance(rightInner, cd) + distance(cd, d);
	const penalty = leftTurn ** 2 / leftLength + rightTurn ** 2 / rightLength;
	return time + robot.curvatureLambda * penalty;
}

export class SplinePlanner {
	constructor(private readonly settings: SplineSettings) {}

	plan({ balls, robot }: Setup): Route | null {
		if (!balls.length) return null;

		const { headingSamples, departureScale, arrivalScale, tryOtherLengths } = this.settings;
		const headings = Array.from({ length: headingSamples }, (_, i) => signedTurn(0, i * 2 * Math.PI / headingSamples));
		const tips = [-robot.halfWidth, robot.halfWidth];
		const grid = [[], ...balls.map((ball, index) => headings.flatMap((heading) =>
			tips.map((tip) => pickupState(edgePickup(ball, heading, tip, robot.intakeOffset), index + 1))
		))];
		const widths = tryOtherLengths
			? [[1, 1], [0.65, 0.65], [1.4, 1.4], [0.65, 1.4], [1.4, 0.65]]
			: [[1, 1]];
		const start = pickupState(robot.start, 0);
		const straightGoal = pickupState(robot.start, balls.length);
		straightGoal.remainingCost = 0;

		const prefixes: { to: PickupState; leg: Leg }[] = [];
		for (let count = 1; count <= balls.length; count++) {
			const leg = makeStraightContinuation(robot.start, balls.slice(0, count), 0, robot);
			if (!leg) break;
			prefixes.push({ to: pickupState(leg.end, count), leg });
		}

		// Any valid pickup center lies in a disk around the ball with the intake-tip radius.
		const reach = Math.hypot(robot.intakeOffset, robot.halfWidth) + 2e-6;
		const diskGaps = [0];
		for (let i = 1; i < balls.length; i++) {
			diskGaps.push(diskGaps[i - 1] + Math.max(0, distance(balls[i - 1], balls[i]) - 2 * reach));
		}

		function eachSpline(from: PickupState, visit: (to: PickupState, lowerBound: number) => void) {
			const first = from.collected;
			const firstGap = Math.max(0, distance(from.pose, balls[first]) - reach);
			for (let count = first + 1; count <= balls.length; count++) {
				for (const to of grid[count]) {
					const chord = distance(from.pose, to.pose);
					let travel = chord;
					if (count > first + 1) {
						const lastIntermediate = count - 2;
						const lastGap = Math.max(0, distance(balls[lastIntermediate], to.pose) - reach);
						travel = Math.max(chord, firstGap + diskGaps[lastIntermediate] - diskGaps[first] + lastGap);
					}
					const turn = Math.abs(signedTurn(from.pose.heading, to.pose.heading));
					visit(to, Math.max(0, travel / robot.speed + turn / robot.turnSpeed - TIME_EPSILON));
				}
			}
		}

		// Solve the optimistic graph backwards once. These suffix costs guide the lazy search.
		for (let count = balls.length; count > 0; count--) {
			const prefix = prefixes[count - 1];
			const states = prefix ? [...grid[count], prefix.to] : grid[count];
			const remaining = balls.slice(count);
			for (const state of states) {
				if (!remaining.length) {
					state.remainingCost = 0;
					continue;
				}
				state.straightFinish = makeStraightContinuation(state.pose, remaining, count, robot);
				if (state.straightFinish) state.remainingCost = legDuration(state.straightFinish);
				eachSpline(state, (to, bound) => {
					state.remainingCost = Math.min(state.remainingCost, bound + to.remainingCost);
				});
			}
		}

		const queue = new MinPriorityQueue<Candidate>();
		function queueArrival(from: PickupState, to: PickupState, previous: Arrival | null, step: CandidateStep, cost: number) {
			if (to.settled) return;
			queue.push({ from, to, previous, step, cost, priority: (previous?.score ?? 0) + cost + to.remainingCost });
		}

		function queueSplines(from: PickupState, previous: Arrival | null) {
			eachSpline(from, (to, bound) => queueArrival(from, to, previous, ESTIMATE, bound));
		}

		for (const { to, leg } of prefixes) queueArrival(start, to, null, { kind: 'verified', leg }, legDuration(leg));
		queueSplines(start, null);

		for (let candidate = queue.pop(); candidate; candidate = queue.pop()) {
			const { from, to, previous, step, cost } = candidate;
			if (to.settled) continue;

			if (step.kind === 'estimate') {
				for (const [departure, arrival] of widths) {
					const controls = pickupControls(from.pose, to.pose, departure * departureScale, arrival * arrivalScale);
					if (controls) {
						const bound = midpointScoreBound(controls, robot, cost);
						queueArrival(from, to, previous, { kind: 'midpoint', controls }, bound);
					}
				}
				continue;
			}

			if (step.kind === 'midpoint') {
				const block = balls.slice(from.collected, to.collected);
				const leg = makePickupSpline(step.controls, block, from.collected, robot);
				// Validation raises the edge cost. Requeue it before accepting the arrival.
				if (leg) {
					const score = legDuration(leg) + (leg.curvaturePenalty ?? 0);
					queueArrival(from, to, previous, { kind: 'verified', leg }, score);
				}
				continue;
			}

			to.settled = true;
			const arrival: Arrival = { leg: step.leg, previous, score: (previous?.score ?? 0) + cost };
			if (to.collected === balls.length) {
				const legs: Leg[] = [];
				for (let entry: Arrival | null = arrival; entry; entry = entry.previous) legs.push(entry.leg);
				return assemble(legs.reverse());
			}

			if (to.straightFinish) queueArrival(to, straightGoal, arrival, { kind: 'verified', leg: to.straightFinish }, legDuration(to.straightFinish));
			queueSplines(to, arrival);
		}
		return null;
	}
}
