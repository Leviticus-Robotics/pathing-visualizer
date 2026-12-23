import { legDuration } from './planner';
import type { Route } from './types';

export function createReplay(getRoute: () => Route | null, getSpeed: () => number) {
	let elapsed = $state(0);
	let playing = $state(false);
	let frame: number | undefined;
	let lastFrame: number | undefined;

	const pickupTimes = $derived.by(() => {
		let before = 0;
		const speed = getSpeed();
		return (getRoute()?.legs ?? []).flatMap((leg) => {
			const times = leg.pickups.map((pickup) => before + (pickup.elapsed ?? leg.turnTime + pickup.distance / speed));
			before += legDuration(leg);
			return times;
		});
	});
	const pickupCount = $derived(pickupTimes.filter((time) => time <= elapsed + 1e-7).length);

	function stop() {
		if (frame !== undefined) cancelAnimationFrame(frame);
		frame = undefined;
		lastFrame = undefined;
		playing = false;
	}

	function tick(now: number) {
		const route = getRoute();
		if (!route) return stop();
		elapsed = Math.min(route.total, elapsed + (now - (lastFrame ?? now)) / 1000);
		lastFrame = now;
		if (elapsed >= route.total) return stop();
		frame = requestAnimationFrame(tick);
	}

	function toggle() {
		const route = getRoute();
		if (!route?.total) return;
		if (playing) return stop();
		if (elapsed >= route.total) elapsed = 0;
		playing = true;
		frame = requestAnimationFrame(tick);
	}

	function seek(seconds: number) {
		stop();
		elapsed = seconds;
	}

	function step(direction: -1 | 1) {
		const times = [0, ...pickupTimes];
		const next = direction === 1
			? times.find((value) => value > elapsed + 1e-7)
			: times.filter((value) => value < elapsed - 1e-7).at(-1);
		seek(next ?? (direction === 1 ? getRoute()?.total ?? 0 : 0));
	}

	return {
		get elapsed() { return elapsed; },
		get playing() { return playing; },
		get pickupCount() { return pickupCount; },
		get hasNextPickup() { return pickupCount < pickupTimes.length; },
		toggle, stop, seek, step
	};
}
