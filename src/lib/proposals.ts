import { assemble } from './planner';
import { sampleAtParameter } from './spline/traversal';
import { CubicHermite } from './spline/cubic-hermite';
import type { Leg, PlannerMode, Proposal, Route } from './types';

const plannerInfo: Record<PlannerMode, Omit<Proposal, 'id' | 'route'>> = {
	spline: { name: 'Hermite spline route', color: '#69e5c1' },
	beam: { name: 'Segmentation beam', color: '#3dddb0' }
};

function firstPickupLeg(leg: Leg, pickup: Leg['pickups'][number], speed: number): Leg {
	const driveTime = pickup.distance / speed;
	const t = pickup.parameter;
	const partial = { ...leg, end: pickup, pickups: [pickup], driveTime };
	if (!leg.spline || t === undefined) return partial;

	const sample = sampleAtParameter(leg.spline.samples, t);
	return {
		...partial,
		turnTime: sample.turnTime, curvatureTime: sample.curvatureTime,
		spline: t > 0 ? {
			controls: new CubicHermite(leg.spline.controls).prefix(t).controls,
			samples: leg.spline.samples.filter((sample) => sample.t < t - 1e-8)
				.map((sample) => ({ ...sample, t: sample.t / t }))
				.concat({ ...sample, t: 1 })
		} : undefined
	};
}

export function buildProposals(
	route: Route | null,
	mode: PlannerMode,
	speed: number
): Proposal[] {
	const leg = route?.legs[0];
	const pickup = leg?.pickups[0];
	const proposals: Proposal[] = [{ id: mode, ...plannerInfo[mode], route }];
	if (leg && pickup) {
		proposals.push({ id: 'first', name: 'First pickup', color: '#f9c461', route: assemble([firstPickupLeg(leg, pickup, speed)]) });
	}
	return proposals;
}
