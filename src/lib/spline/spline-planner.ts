import { signedTurn } from '../angles';
import { assemble, legDuration, makeStraightContinuation } from '../planner';
import type { Leg, Route, Setup } from '../types';
import { edgePickup, makePickupSpline } from './pickup-leg';
import type { SplineSettings } from './settings';

type Arrival = { leg: Leg; parent: Arrival | null; time: number };

export class SplinePlanner {
	constructor(private readonly settings: SplineSettings) {}

	plan({ balls, robot }: Setup): Route | null {
		if (!balls.length) return null;

		const { headingSamples, departureScale, arrivalScale, tryOtherLengths } = this.settings;
		const headings = Array.from({ length: headingSamples }, (_, i) =>
			signedTurn(0, i * 2 * Math.PI / headingSamples)
		);
		const tips = [-robot.halfWidth, robot.halfWidth];
		const poses = balls.map((ball) => headings.flatMap((heading) =>
			tips.map((tip) => edgePickup(ball, heading, tip, robot.intakeOffset))
		));
		const widths = tryOtherLengths
			? [[1, 1], [0.65, 0.65], [1.4, 1.4], [0.65, 1.4], [1.4, 0.65]]
			: [[1, 1]];
		const straightSlot = poses[0].length;
		const layers = Array.from({ length: balls.length + 1 }, () =>
			new Array<Arrival | undefined>(straightSlot + 1)
		);

		function record(layer: number, slot: number, leg: Leg, parent: Arrival | null) {
			const time = (parent?.time ?? 0) + legDuration(leg);
			const previous = layers[layer][slot];
			if (!previous || time < previous.time) layers[layer][slot] = { leg, parent, time };
		}

		// Each straight prefix from the robot start has one fixed arrival pose.
		for (let count = 1; count <= balls.length; count++) {
			const leg = makeStraightContinuation(robot.start, balls.slice(0, count), 0, robot);
			if (!leg) break;
			record(count, straightSlot, leg, null);
		}

		for (let first = 0; first < balls.length; first++) {
			const previous = first === 0 ? [null] : layers[first].filter((arrival) => arrival !== undefined);
			if (!previous.length) continue;

			if (first > 0) {
				const remaining = balls.slice(first);
				for (const parent of previous) {
					if (!parent) continue;

					// A straight finish may pick up the last ball anywhere across the intake.
					const leg = makeStraightContinuation(parent.leg.end, remaining, first, robot);
					if (leg) record(balls.length, straightSlot, leg, parent);
				}
			}

			for (let last = first; last < balls.length; last++) {
				const block = balls.slice(first, last + 1);
				for (const parent of previous) {
					const start = parent?.leg.end ?? robot.start;
					for (const [slot, end] of poses[last].entries()) {
						for (const [departure, arrival] of widths) {
							const leg = makePickupSpline(
								start, end, departure * departureScale, arrival * arrivalScale, block, first, robot
							);
							if (leg) record(last + 1, slot, leg, parent);
						}
					}
				}
			}
		}

		let best: Arrival | null = null;
		for (const arrival of layers[balls.length]) {
			if (arrival && (!best || arrival.time < best.time)) best = arrival;
		}
		if (!best) return null;

		const legs: Leg[] = [];
		for (let entry: Arrival | null = best; entry; entry = entry.parent) legs.push(entry.leg);
		return assemble(legs.reverse());
	}
}
