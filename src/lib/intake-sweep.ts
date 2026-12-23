import { createHeadingRanges } from './heading-ranges';
import { assemble, legDuration, makeLeg, signedTurn } from './planner';
import type { RankedBallOrder } from './shortest-four';
import { retainTopK } from './top-k';
import type { Leg, Pose, Route, Setup } from './types';

type SweepOrder = RankedBallOrder & { route: Route };
type Contact = { index: number; distance: number };
type Arrival = { balls: number[]; pose: Pose; time: number; score: number; legs: Leg[] };

const CONTACT_EPSILON = 1e-8;

function compareArrivals(a: Arrival, b: Arrival) {
	return a.score - b.score || a.time - b.time;
}

export function rankIntakeSweeps({ balls, robot }: Setup, beamWidth: number, k: number): SweepOrder[] {
	const target = Math.min(balls.length, 4);
	if (!target || !Number.isSafeInteger(beamWidth) || beamWidth < 1 || !Number.isSafeInteger(k) || k < 1) return [];

	const layers = Array.from({ length: target }, () => new Map<string, Arrival>());
	layers[0].set('', { balls: [], pose: robot.start, time: 0, score: 0, legs: [] });
	const complete = new Map<string, Arrival>();
	const reach = Math.hypot(robot.intakeOffset, robot.halfWidth);

	function record(arrival: Arrival) {
		const orderKey = arrival.balls.join(',');
		const finished = arrival.balls.length === target;
		const { x, y, heading } = arrival.pose;
		const key = finished ? orderKey : `${orderKey}:${x},${y},${heading}`;
		const layer = finished ? complete : layers[arrival.balls.length];
		const previous = layer.get(key);
		if (previous && previous.time <= arrival.time) return;
		layer.set(key, arrival);
	}

	for (const [count, layer] of layers.entries()) {
		const arrivals = [...layer.values()];
		layer.clear();
		retainTopK(arrivals, beamWidth, compareArrivals);

		const remaining = target - count;
		for (const parent of arrivals) {
			const { pose } = parent;
			const headings = new Set([pose.heading]);
			const unpicked = balls.flatMap((ball, index) => parent.balls.includes(index) ? [] : [{ ball, index }]);

			for (const { ball } of unpicked) {
				const range = createHeadingRanges(pose, robot.halfWidth, robot.intakeOffset);
				if (!range.add(ball)) continue;
				headings.add(Math.atan2(ball.y - pose.y, ball.x - pose.x));
				for (const heading of range.candidates()) headings.add(signedTurn(0, heading));
			}

			for (const heading of headings) {
				const forwardX = Math.cos(heading);
				const forwardY = Math.sin(heading);
				const contacts: Contact[] = [];
				for (const { ball, index } of unpicked) {
					const x = ball.x - pose.x;
					const y = ball.y - pose.y;
					const forward = x * forwardX + y * forwardY - robot.intakeOffset;
					const lateral = y * forwardX - x * forwardY;
					if (forward < -CONTACT_EPSILON || Math.abs(lateral) > robot.halfWidth + CONTACT_EPSILON) continue;

					// Keep only the earliest contacts, plus one to detect simultaneous pickups.
					const distance = Math.max(0, forward);
					const before = contacts.findIndex((contact) => distance < contact.distance);
					if (before !== -1) contacts.splice(before, 0, { index, distance });
					else if (contacts.length <= remaining) contacts.push({ index, distance });
					if (contacts.length > remaining + 1) contacts.pop();
				}

				const run: number[] = [];
				for (let i = 0; i < Math.min(contacts.length, remaining); i++) {
					run.push(contacts[i].index);
					const collected = count + run.length;
					const next = contacts[i + 1];
					// A partial stop also collects any balls touched at that same position.
					if (collected < target && next && next.distance - contacts[i].distance <= CONTACT_EPSILON) continue;

					const leg = makeLeg(pose, run.map((index) => balls[index]), count, heading, robot);
					if (!leg) continue;
					const order = [...parent.balls, ...run];
					const time = parent.time + legDuration(leg);
					let remainingDistance = 0;
					if (collected < target) {
						remainingDistance = Infinity;
						for (const { ball, index } of unpicked) {
							if (run.includes(index)) continue;
							const distance = Math.hypot(ball.x - leg.end.x, ball.y - leg.end.y);
							remainingDistance = Math.min(remainingDistance, Math.max(0, distance - reach));
						}
					}
					record({ balls: order, pose: leg.end, time, score: time + remainingDistance / robot.speed, legs: [...parent.legs, leg] });
				}
			}
		}
	}

	const winners = [...complete.values()];
	retainTopK(winners, k, compareArrivals);
	return winners.sort(compareArrivals).map(({ balls, legs }) => {
		const route = assemble(legs);
		return { balls, route, time: route.total, distance: route.driveTime * robot.speed };
	});
}
