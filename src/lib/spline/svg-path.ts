import { signedTurn } from '../angles';
import { intakeMidpoint } from '../intake-geometry';
import { CubicHermite } from './cubic-hermite';
import type { Route } from '../types';

export function routePath(route: Route) {
	const start = route.legs[0].start;
	let path = `M ${start.x} ${start.y}`;
	for (const leg of route.legs) {
		const controls = leg.spline?.controls;
		if (controls) {
			const [, a, b, end] = controls;
			path += ` C ${a.x} ${a.y} ${b.x} ${b.y} ${end.x} ${end.y}`;
		} else {
			path += ` L ${leg.end.x} ${leg.end.y}`;
		}
	}
	return path;
}

export function intakePath(route: Route, offset: number) {
	const start = intakeMidpoint(route.legs[0].start, offset);
	let path = `M ${start.x} ${start.y}`;
	for (const leg of route.legs) {
		if (leg.spline) {
			const curve = new CubicHermite(leg.spline.controls);
			for (const { t } of leg.spline.samples.slice(1)) {
				const intake = intakeMidpoint(curve.pose(t), offset);
				path += ` L ${intake.x} ${intake.y}`;
			}
		} else {
			const turn = signedTurn(leg.start.heading, leg.end.heading);
			if (turn && offset > 0) {
				const intake = intakeMidpoint({ ...leg.start, heading: leg.end.heading }, offset);
				path += ` A ${offset} ${offset} 0 0 ${turn > 0 ? 1 : 0} ${intake.x} ${intake.y}`;
			}
			const end = intakeMidpoint(leg.end, offset);
			path += ` L ${end.x} ${end.y}`;
		}
	}
	return path;
}
