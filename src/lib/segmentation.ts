import { createHeadingRanges } from './heading-ranges';
import { assemble, fastestPickupTime, makeLeg, signedTurn } from './planner';
import { retainTopK } from './top-k';
import type { Leg, Pose, Route, Setup } from './types';

type Arrival = {
	collected: number;
	pose: Pose;
	elapsed: number;
	score: number;
	parent: Arrival | null;
};

function compareArrivals(a: Arrival, b: Arrival) {
	return a.score - b.score || a.elapsed - b.elapsed || a.pose.heading - b.pose.heading ||
		a.pose.x - b.pose.x || a.pose.y - b.pose.y;
}

export function planSegmentation({ balls, robot }: Setup, beamWidth: number): Route | null {
	if (!balls.length || !Number.isSafeInteger(beamWidth) || beamWidth < 1) return null;
	const arrivals = Array.from({ length: balls.length + 1 }, () => new Map<string, Arrival>());
	const start: Arrival = { collected: 0, pose: robot.start, elapsed: 0, score: 0, parent: null };
	arrivals[0].set('start', start);

	function key({ pose }: Arrival) {
		return `${pose.x},${pose.y},${pose.heading}`;
	}

	function prune(layer: Map<string, Arrival>) {
		const best = [...layer.values()];
		retainTopK(best, beamWidth, compareArrivals);
		layer.clear();
		for (const arrival of best) layer.set(key(arrival), arrival);
	}

	for (let i = 0; i < balls.length; i++) {
		const layer = arrivals[i];
		if (layer.size > beamWidth) prune(layer);
		for (const arrival of layer.values()) {
			const ranges = createHeadingRanges(arrival.pose, robot.halfWidth, robot.intakeOffset);
			for (let j = i; j < balls.length; j++) {
				const ball = balls[j];
				if (!ranges.add(ball, j === i ? undefined : balls[j - 1])) break;
				for (const candidate of ranges.candidates()) {
					const heading = signedTurn(0, candidate);
					const forwardX = Math.cos(heading);
					const forwardY = Math.sin(heading);
					const projection = (ball.x - arrival.pose.x) * forwardX + (ball.y - arrival.pose.y) * forwardY;
					const distance = Math.max(0, projection - robot.intakeOffset);
					const pose: Pose = {
						x: arrival.pose.x + distance * forwardX,
						y: arrival.pose.y + distance * forwardY,
						heading
					};
					const elapsed = arrival.elapsed + distance / robot.speed +
						Math.abs(signedTurn(arrival.pose.heading, heading)) / robot.turnSpeed;
					const score = elapsed + (j + 1 === balls.length ? 0 : fastestPickupTime(pose, balls[j + 1], robot));
					if (!Number.isFinite(score)) continue;

					const next: Arrival = { collected: j + 1, pose, elapsed, score, parent: arrival };
					const group = arrivals[next.collected];
					const stateKey = key(next);
					const existing = group.get(stateKey);
					if (existing && compareArrivals(existing, next) <= 0) continue;
					group.set(stateKey, next);
					if (group.size >= 2 * beamWidth) prune(group);
				}
			}
		}
		layer.clear();
	}

	let best: Arrival | null = null;
	for (const arrival of arrivals[balls.length].values()) {
		if (!best || compareArrivals(arrival, best) < 0) best = arrival;
	}
	if (!best) return null;

	const legs: Leg[] = [];
	for (let arrival = best; arrival.parent; arrival = arrival.parent) {
		const parent = arrival.parent;
		const leg = makeLeg(
			parent.pose, balls.slice(parent.collected, arrival.collected), parent.collected, arrival.pose.heading, robot
		);
		if (!leg) return null;
		legs.push(leg);
	}
	return assemble(legs.reverse());
}
