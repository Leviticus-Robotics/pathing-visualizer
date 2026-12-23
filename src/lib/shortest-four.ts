import { signedTurn } from './angles';
import { retainTopK } from './top-k';
import type { OrderSearch, Point, Pose, Robot } from './types';

type BallOrder = [number] | [number, number] | [number, number, number] | [number, number, number, number];
type Segment = { distance: number; driveTime: number; heading: number | null };
type Arrival = { time: number; heading: number };
type Endpoint = { index: number; cost: number };
type OrderCandidate<Order extends BallOrder = BallOrder> = { balls: Order; cost: number };

export type RankedBallOrder = {
	balls: readonly number[];
	distance: number;
	time: number;
};

function segment(from: Point, to: Point, speed: number): Segment {
	const x = to.x - from.x;
	const y = to.y - from.y;
	const distance = Math.hypot(x, y);
	return { distance, driveTime: distance / speed, heading: distance === 0 ? null : Math.atan2(y, x) };
}

function compareOrders(a: OrderCandidate, b: OrderCandidate) {
	const cost = a.cost - b.cost;
	if (cost) return cost;
	for (let i = 0; i < a.balls.length; i++) {
		if (a.balls[i] !== b.balls[i]) return a.balls[i] - b.balls[i];
	}
	return 0;
}

function compareEndpoints(a: Endpoint, b: Endpoint) {
	return a.cost - b.cost || a.index - b.index;
}

function collectOrder<Order extends BallOrder>(batch: OrderCandidate<Order>[], count: number, balls: Order, cost: number) {
	batch.push({ balls, cost });
	if (batch.length >= 2 * count) retainTopK(batch, count, compareOrders);
}

function combineEndpoints(
	left: Endpoint[], right: Endpoint[], b: number, c: number, middleCost: number,
	record: (order: BallOrder, cost: number) => void
) {
	for (const a of left) {
		for (const d of right) {
			if (a.index !== d.index) record([a.index, b, c, d.index], a.cost + middleCost + d.cost);
		}
	}
}

function rankDistanceOrders(
	approach: Segment[], legs: Segment[][], k: number, record: (order: BallOrder, cost: number) => void
) {
	const endpoints = legs.map((row, middle) => {
		const left: Endpoint[] = [];
		const right: Endpoint[] = [];
		for (const [index, leg] of row.entries()) {
			if (index === middle) continue;
			left.push({ index, cost: approach[index].distance + leg.distance });
			right.push({ index, cost: leg.distance });
		}

		// The other middle ball and the opposite endpoint can each rule out one index.
		retainTopK(left, k + 2, compareEndpoints);
		retainTopK(right, k + 2, compareEndpoints);
		return { left, right };
	});

	for (const [b, row] of legs.entries()) {
		for (const [c, middle] of row.entries()) {
			if (b === c) continue;
			combineEndpoints(
				endpoints[b].left.filter(({ index }) => index !== c),
				endpoints[c].right.filter(({ index }) => index !== b),
				b, c, middle.distance, record
			);
		}
	}
}

export function rankBallOrders(
	start: Pose, balls: readonly Point[], robot: Pick<Robot, 'speed' | 'turnSpeed'>, k: number, orderCost: Exclude<OrderSearch, 'intake-sweep'> = 'drive-turn'
): RankedBallOrder[] {
	const { speed, turnSpeed } = robot;
	const count = balls.length;
	if (count === 0 || !Number.isSafeInteger(k) || k < 1) return [];
	const approach = balls.map((ball) => segment(start, ball, speed));
	const legs = balls.map((from) => balls.map((to) => segment(from, to, speed)));

	function segmentTime(leg: Segment, heading: number) {
		// A zero-length move keeps the incoming heading.
		return leg.heading === null ? 0 : leg.driveTime + Math.abs(signedTurn(heading, leg.heading)) / turnSpeed;
	}

	function follow(previous: Arrival, leg: Segment): Arrival {
		return { time: previous.time + segmentTime(leg, previous.heading), heading: leg.heading ?? previous.heading };
	}

	const firstArrivals = approach.map((leg) => follow({ time: 0, heading: start.heading }, leg));
	const pairArrivals = firstArrivals.map((from, a) => legs[a].map((leg) => follow(from, leg)));
	const best: OrderCandidate[] = [];
	const record = (order: BallOrder, cost: number) => collectOrder(best, k, order, cost);
	const distanceOnly = orderCost === 'distance';

	if (count === 1) record([0], distanceOnly ? approach[0].distance : firstArrivals[0].time);
	if (count === 2) {
		record([0, 1], distanceOnly ? approach[0].distance + legs[0][1].distance : pairArrivals[0][1].time);
		record([1, 0], distanceOnly ? approach[1].distance + legs[1][0].distance : pairArrivals[1][0].time);
	}
	if (count === 3) {
		for (let a = 0; a < count; a++) {
			for (let b = 0; b < count; b++) {
				if (a === b) continue;
				const c = 3 - a - b;
				const prefix = pairArrivals[a][b];
				const cost = distanceOnly
					? approach[a].distance + legs[a][b].distance + legs[b][c].distance
					: prefix.time + segmentTime(legs[b][c], prefix.heading);
				record([a, b, c], cost);
			}
		}
	}
	if (count >= 4 && distanceOnly) rankDistanceOrders(approach, legs, k, record);
	if (count >= 4 && !distanceOnly) {
		for (let b = 0; b < count; b++) {
			for (let c = 0; c < count; c++) {
				const middle = legs[b][c];
				const heading = middle.heading;
				if (heading === null) continue;

				const left: Endpoint[] = [];
				const right: Endpoint[] = [];
				for (let i = 0; i < count; i++) {
					if (i === b || i === c) continue;
					const prefix = pairArrivals[i][b];
					left.push({ index: i, cost: prefix.time + segmentTime(middle, prefix.heading) });
					right.push({ index: i, cost: segmentTime(legs[c][i], heading) });
				}
				// Fixing one endpoint rules out only one entry on the opposite side.
				retainTopK(left, k + 1, compareEndpoints);
				retainTopK(right, k + 1, compareEndpoints);
				combineEndpoints(left, right, b, c, 0, record);
			}
		}

		// Coincident middle balls have no bearing to separate the endpoint costs.
		// Score the endpoint pairs once per location, then expand the retained pairs
		// into distinct ball-index orders.
		const locations = new Map<string, number[]>();
		for (const [index, ball] of balls.entries()) {
			const key = `${ball.x},${ball.y}`;
			const group = locations.get(key);
			if (group) group.push(index);
			else locations.set(key, [index]);
		}
		for (const middle of locations.values()) {
			if (middle.length < 2) continue;
			const representative = middle[0];
			const nearbyIndices = middle.slice(0, 4);
			const pairs: OrderCandidate<[number, number, number, number]>[] = [];
			for (let a = 0; a < count; a++) {
				const prefix = pairArrivals[a][representative];
				for (let d = 0; d < count; d++) {
					if (a === d) continue;
					const [b, c] = nearbyIndices.filter((index) => index !== a && index !== d);
					if (c === undefined) continue;
					const time = prefix.time + segmentTime(legs[representative][d], prefix.heading);
					collectOrder(pairs, k, [a, b, c, d], time);
				}
			}
			retainTopK(pairs, k, compareOrders);
			for (const { balls: [a, , , d], cost } of pairs) {
				let remaining = k;
				for (const b of middle) {
					if (!remaining) break;
					if (b === a || b === d) continue;
					for (const c of middle) {
						if (c === a || c === b || c === d) continue;
						record([a, b, c, d], cost);
						if (--remaining === 0) break;
					}
				}
			}
		}
	}

	retainTopK(best, k, compareOrders);
	return best.sort(compareOrders).map(({ balls: order, cost }) => {
		let distance = approach[order[0]].distance;
		let arrival = firstArrivals[order[0]];
		for (let i = 1; i < order.length; i++) {
			const leg = legs[order[i - 1]][order[i]];
			distance += leg.distance;
			if (distanceOnly) arrival = follow(arrival, leg);
		}
		return { balls: order, distance, time: distanceOnly ? arrival.time : cost };
	});
}
