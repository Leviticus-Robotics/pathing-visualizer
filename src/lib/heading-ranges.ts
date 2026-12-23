import { signedTurn } from './planner';
import type { Point, Pose } from './types';

type Range = { low: number; high: number; lowEdge: boolean; highEdge: boolean };
const EPSILON = 1e-12;
const TAU = 2 * Math.PI;

export function createHeadingRanges(start: Pose, halfWidth: number) {
	let ranges: Range[] = [{ low: -Math.PI, high: Math.PI, lowEdge: false, highEdge: false }];

	// Work in signed turns from the incoming heading, keeping copies that can
	// intersect [-pi, pi]. This also handles an arc crossing the angular seam.
	function intersect(center: number, radius: number, edge: boolean) {
		const relative = signedTurn(start.heading, center);
		const next: Range[] = [];
		for (const range of ranges) {
			for (const shift of [-TAU, 0, TAU]) {
				const arcLow = relative + shift - radius;
				const arcHigh = relative + shift + radius;
				const low = Math.max(range.low, arcLow);
				const high = Math.min(range.high, arcHigh);
				if (low > high + EPSILON) continue;
				next.push({
					low, high: Math.max(low, high),
					lowEdge: (range.lowEdge && Math.abs(low - range.low) <= EPSILON) ||
						(edge && Math.abs(low - arcLow) <= EPSILON),
					highEdge: (range.highEdge && Math.abs(high - range.high) <= EPSILON) ||
						(edge && Math.abs(high - arcHigh) <= EPSILON)
				});
			}
		}
		ranges = next;
	}

	function add(ball: Point, previous?: Point) {
		const x = ball.x - start.x;
		const y = ball.y - start.y;
		const distance = Math.hypot(x, y);
		if (distance > EPSILON) {
			const edge = distance >= halfWidth;
			const radius = edge ? Math.asin(halfWidth / distance) : Math.PI / 2;
			intersect(Math.atan2(y, x), radius, edge);
		}

		if (previous && (previous.x !== ball.x || previous.y !== ball.y)) {
			// The new pickup's forward projection must follow the previous one.
			intersect(Math.atan2(ball.y - previous.y, ball.x - previous.x), Math.PI / 2, false);
		}
		return ranges.length > 0;
	}

	function candidates() {
		const headings: number[] = [];
		function addHeading(turn: number) {
			if (headings.some((heading) => Math.abs(signedTurn(heading, start.heading + turn)) <= EPSILON)) return;
			headings.push(start.heading + turn);
		}
		for (const range of ranges) {
			if (range.low <= EPSILON && range.high >= -EPSILON) addHeading(0);
			if (range.lowEdge) addHeading(range.low);
			if (range.highEdge) addHeading(range.high);
		}
		return headings;
	}

	return { add, candidates };
}
