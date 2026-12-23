import type { Route, Setup } from './types';

export type PlannedOrders = { orderIndex: number; route: Route | null }[];

export function planBallOrders(
	setup: Setup,
	orders: readonly (readonly number[])[] | null,
	plan: (input: Setup) => Route | null
): PlannedOrders {
	if (orders === null) return [{ orderIndex: 0, route: plan(setup) }];

	return orders.map((order, orderIndex) => ({
		orderIndex,
		route: plan({ ...setup, balls: order.map((ball) => setup.balls[ball]) })
	})).sort((a, b) => (a.route?.total ?? Infinity) - (b.route?.total ?? Infinity));
}
