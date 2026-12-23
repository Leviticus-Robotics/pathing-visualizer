import type { Route, Setup } from '../types';
import type { SplineSettings } from './settings';
import { SplinePlanner } from './spline-planner';

export type SplineRequest = { setup: Setup; settings: SplineSettings };
export type SplineResponse = { route: Route | null; planningMs: number } | { error: string };

self.addEventListener('message', ({ data }: MessageEvent<SplineRequest>) => {
	try {
		const planner = new SplinePlanner(data.settings);
		const startedAt = performance.now();
		const route = planner.plan(data.setup);
		self.postMessage({ route, planningMs: performance.now() - startedAt } satisfies SplineResponse);
	} catch (error) {
		self.postMessage({ error: error instanceof Error ? error.message : 'Spline planning failed.' } satisfies SplineResponse);
	}
});
