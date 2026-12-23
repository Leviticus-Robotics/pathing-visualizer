import type { Point } from './types';

type Neighbor = { index: number; distance: number };

export type ShortestFour = {
	balls: [number] | [number, number] | [number, number, number] | [number, number, number, number];
	distance: number;
};

function addNeighbor(neighbors: Neighbor[], candidate: Neighbor) {
	const before = neighbors.findIndex((neighbor) =>
		candidate.distance < neighbor.distance ||
		(candidate.distance === neighbor.distance && candidate.index < neighbor.index)
	);
	if (before !== -1) neighbors.splice(before, 0, candidate);
	else if (neighbors.length < 3) neighbors.push(candidate);
	if (neighbors.length > 3) neighbors.pop();
}

function distance(a: Point, b: Point) {
	return Math.hypot(a.x - b.x, a.y - b.y);
}

function shortestThree(balls: readonly Point[], approach: readonly number[]): ShortestFour {
	let best: ShortestFour = {
		balls: [0, 1, 2],
		distance: approach[0] + distance(balls[0], balls[1]) + distance(balls[1], balls[2])
	};
	for (let a = 0; a < 3; a++) {
		for (let b = 0; b < 3; b++) {
			if (a === b) continue;
			const c = 3 - a - b; // The remaining index from {0, 1, 2}.
			const length = approach[a] + distance(balls[a], balls[b]) + distance(balls[b], balls[c]);
			if (length < best.distance) best = { balls: [a, b, c], distance: length };
		}
	}
	return best;
}

// Shortest open route from the robot through up to four distinct balls.
export function findShortestFour(start: Point, balls: readonly Point[]): ShortestFour | null {
	if (balls.length === 0) return null;
	const approach = balls.map((ball) => distance(start, ball));
	if (balls.length === 1) return { balls: [0], distance: approach[0] };
	if (balls.length === 2) {
		const first = approach[0] <= approach[1] ? 0 : 1;
		return { balls: [first, 1 - first], distance: approach[first] + distance(balls[0], balls[1]) };
	}
	if (balls.length === 3) return shortestThree(balls, approach);
	const prefixes = balls.map((): Neighbor[] => []);
	const suffixes = balls.map((): Neighbor[] => []);

	for (let b = 0; b < balls.length; b++) {
		for (let c = b + 1; c < balls.length; c++) {
			const length = distance(balls[b], balls[c]);
			addNeighbor(prefixes[b], { index: c, distance: approach[c] + length });
			addNeighbor(prefixes[c], { index: b, distance: approach[b] + length });
			addNeighbor(suffixes[b], { index: c, distance: length });
			addNeighbor(suffixes[c], { index: b, distance: length });
		}
	}

	let best: ShortestFour | null = null;
	for (let b = 0; b < balls.length; b++) {
		for (let c = 0; c < balls.length; c++) {
			if (b === c) continue;
			// Excluding the other middle ball still leaves two candidates.
			let [left, nextLeft] = prefixes[b].filter(({ index }) => index !== c);
			let [right, nextRight] = suffixes[c].filter(({ index }) => index !== b);
			if (left.index === right.index) {
				if (nextLeft.distance + right.distance <= left.distance + nextRight.distance) left = nextLeft;
				else right = nextRight;
			}
			const length = left.distance + distance(balls[b], balls[c]) + right.distance;
			if (!best || length < best.distance) {
				best = { balls: [left.index, b, c, right.index], distance: length };
			}
		}
	}
	return best;
}
