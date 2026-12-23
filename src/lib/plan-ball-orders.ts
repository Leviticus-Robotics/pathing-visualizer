import type { Route, Setup } from './types';

export type PlannedOrders = { routes: (Route | null)[]; bestOrderIndex: number | null };

export function planBallOrders(
	setup: Setup,
	orders: readonly (readonly number[])[] | null,
	plan: (input: Setup) => Route | null,
	scoreRoute: (route: Route) => number = (route) => route.total
): PlannedOrders {
	if (orders === null) return { routes: [plan(setup)], bestOrderIndex: null };

	let bestOrderIndex: number | null = null;
	let bestScore = Infinity;
	const routes = orders.map((order, index) => {
		const route = plan({ ...setup, balls: order.map((ball) => setup.balls[ball]) });
		const score = route ? scoreRoute(route) : Infinity;
		if (score < bestScore) {
			bestScore = score;
			bestOrderIndex = index;
		}
		return route;
	});
	return { routes, bestOrderIndex };
}
