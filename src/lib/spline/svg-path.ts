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
