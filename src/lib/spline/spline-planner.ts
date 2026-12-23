import { signedTurn } from '../angles';
import { assemble, legDuration, makeStraightContinuation } from '../planner';
import type { Leg, Point, Pose, Robot, Route, Setup } from '../types';
import { MinPriorityQueue } from './min-priority-queue';
import { edgePickup, makePickupSpline, pickupControls, type PickupControls } from './pickup-leg';
import type { SplineSettings } from './settings';

type Arrival = { leg: Leg; previous: Arrival | null; time: number };
type PickupState = {
	pose: Pose;
	collected: number;
	remainingTime: number;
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
	return { pose, collected, remainingTime: Infinity, straightFinish: null, settled: false };
}

function distance(a: Point, b: Point) {
	return Math.hypot(a.x - b.x, a.y - b.y);
}

function midpointTimeBound([a, b, c, d]: PickupControls, robot: Robot) {
	// Chords through an intermediate point and the two wrapped turns both bound the true motion below.
	const midpoint = { x: (a.x + 3 * b.x + 3 * c.x + d.x) / 8, y: (a.y + 3 * b.y + 3 * c.y + d.y) / 8 };
	const heading = Math.atan2((c.y - b.y) + (d.y - a.y), (c.x - b.x) + (d.x - a.x));
	const travel = distance(a, midpoint) + distance(midpoint, d);
	const turn = Math.abs(signedTurn(a.heading, heading)) + Math.abs(signedTurn(heading, d.heading));
	return travel / robot.speed + turn / robot.turnSpeed - TIME_EPSILON;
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
		straightGoal.remainingTime = 0;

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
					state.remainingTime = 0;
					continue;
				}
				state.straightFinish = makeStraightContinuation(state.pose, remaining, count, robot);
				if (state.straightFinish) state.remainingTime = legDuration(state.straightFinish);
				eachSpline(state, (to, bound) => {
					state.remainingTime = Math.min(state.remainingTime, bound + to.remainingTime);
				});
			}
		}

		const queue = new MinPriorityQueue<Candidate>();
		function queueArrival(from: PickupState, to: PickupState, previous: Arrival | null, step: CandidateStep, cost: number) {
			if (to.settled) return;
			queue.push({ from, to, previous, step, cost, priority: (previous?.time ?? 0) + cost + to.remainingTime });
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
						const bound = Math.max(cost, midpointTimeBound(controls, robot));
						queueArrival(from, to, previous, { kind: 'midpoint', controls }, bound);
					}
				}
				continue;
			}

			if (step.kind === 'midpoint') {
				const block = balls.slice(from.collected, to.collected);
				const leg = makePickupSpline(step.controls, block, from.collected, robot);
				// Validation raises the edge cost. Requeue it before accepting the arrival.
				if (leg) queueArrival(from, to, previous, { kind: 'verified', leg }, legDuration(leg));
				continue;
			}

			to.settled = true;
			const arrival: Arrival = { leg: step.leg, previous, time: (previous?.time ?? 0) + cost };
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
