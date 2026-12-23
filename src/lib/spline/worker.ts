import { planBallOrders, type PlannedOrders } from '../plan-ball-orders';
import type { Setup } from '../types';
import { splineScore } from './score';
import type { SplineSettings } from './settings';
import { SplinePlanner } from './spline-planner';

export type SplineRequest = { setup: Setup; orders: readonly (readonly number[])[] | null; settings: SplineSettings };
export type SplineResponse = (PlannedOrders & { planningMs: number }) | { error: string };

self.addEventListener('message', ({ data }: MessageEvent<SplineRequest>) => {
	try {
		const planner = new SplinePlanner(data.settings);
		const startedAt = performance.now();
		const result = planBallOrders(data.setup, data.orders, (setup) => planner.plan(setup), splineScore);
		self.postMessage({ ...result, planningMs: performance.now() - startedAt } satisfies SplineResponse);
	} catch (error) {
		self.postMessage({ error: error instanceof Error ? error.message : 'Spline planning failed.' } satisfies SplineResponse);
	}
});
