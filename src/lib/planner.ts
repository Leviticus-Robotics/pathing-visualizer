import { signedTurn } from './angles';
import { splinePoseAt } from './spline/traversal';
import type { Leg, Pickup, Point, Pose, Robot, Route } from './types';

export const FIELD_SIZE = 144;
export const INCHES_PER_FOOT = 12;
const EPSILON = 1e-8;

export { signedTurn } from './angles';

function boundaryAngles(a: number, b: number, level: number): number[] {
	const radius = Math.hypot(a, b);
	if (radius < EPSILON || Math.abs(level) > radius + EPSILON) return [];
	const offset = Math.acos(Math.max(-1, Math.min(1, level / radius)));
	const center = Math.atan2(b, a);
	return [signedTurn(0, center - offset), signedTurn(0, center + offset)];
}

function headingBreakpoints(start: Pose, balls: Point[], halfWidth: number) {
	const angles = [-Math.PI, Math.PI, signedTurn(0, start.heading)];
	for (let index = 0; index < balls.length; index++) {
		const x = balls[index].x - start.x;
		const y = balls[index].y - start.y;
		angles.push(...boundaryAngles(x, y, 0));
		angles.push(...boundaryAngles(y, -x, halfWidth), ...boundaryAngles(y, -x, -halfWidth));
		if (index > 0) {
			const previous = balls[index - 1];
			angles.push(...boundaryAngles(balls[index].x - previous.x, balls[index].y - previous.y, 0));
		}
	}
	return [...new Set(angles)].sort((a, b) => a - b);
}

export function makeLeg(start: Pose, balls: Point[], firstBall: number, heading: number, robot: Robot): Leg | null {
	const forwardX = Math.cos(heading);
	const forwardY = Math.sin(heading);
	const pickups: Pickup[] = [];
	let distance = 0;
	for (const [index, ball] of balls.entries()) {
		const x = ball.x - start.x;
		const y = ball.y - start.y;
		const forward = x * forwardX + y * forwardY;
		const lateral = y * forwardX - x * forwardY;
		if (forward < distance - EPSILON || Math.abs(lateral) > robot.halfWidth + EPSILON) {
			return null;
		}
		distance = Math.max(distance, forward);
		pickups.push({
			x: start.x + distance * forwardX,
			y: start.y + distance * forwardY,
			heading,
			distance,
			ball: firstBall + index
		});
	}
	const { x, y } = pickups[pickups.length - 1];
	return {
		start,
		end: { x, y, heading },
		pickups,
		driveTime: distance / robot.speed,
		turnTime: Math.abs(signedTurn(start.heading, heading)) / robot.turnSpeed
	};
}

export function makeStraightContinuation(start: Pose, balls: Point[], firstBall: number, robot: Robot): Leg | null {
	return makeLeg(start, balls, firstBall, start.heading, robot);
}

function bestLeg(start: Pose, balls: Point[], firstBall: number, robot: Robot): Leg | null {
	let best: Leg | null = null;
	for (const heading of headingBreakpoints(start, balls, robot.halfWidth)) {
		const leg = makeLeg(start, balls, firstBall, heading, robot);
		if (leg && (!best || leg.driveTime + leg.turnTime < best.driveTime + best.turnTime)) {
			best = leg;
		}
	}
	return best;
}

export function fastestPickupTime(start: Pose, ball: Point, robot: Robot): number {
	const leg = bestLeg(start, [ball], 0, robot);
	return leg ? leg.driveTime + leg.turnTime : Infinity;
}

export function legDuration(leg: Leg) {
	return leg.driveTime + leg.turnTime + (leg.curvatureTime ?? 0);
}

export function assemble(legs: Leg[]): Route {
	let driveTime = 0;
	let turnTime = 0;
	let curvatureTime = 0;
	for (const leg of legs) {
		driveTime += leg.driveTime;
		turnTime += leg.turnTime;
		curvatureTime += leg.curvatureTime ?? 0;
	}
	return { legs, driveTime, turnTime, curvatureTime, total: driveTime + turnTime + curvatureTime };
}

export function replayPose(route: Route | null, start: Pose, time: number): Pose {
	if (!route) return start;
	for (const leg of route.legs) {
		if (leg.spline) {
			const duration = legDuration(leg);
			if (time < duration) return splinePoseAt(leg.spline, time);
			time -= duration;
			continue;
		}
		if (time < leg.turnTime) {
			return {
				...leg.start,
				heading: leg.start.heading + signedTurn(leg.start.heading, leg.end.heading) * time / leg.turnTime
			};
		}
		time -= leg.turnTime;
		if (time < leg.driveTime) {
			const progress = time / leg.driveTime;
			return {
				x: leg.start.x + (leg.end.x - leg.start.x) * progress,
				y: leg.start.y + (leg.end.y - leg.start.y) * progress,
				heading: leg.end.heading
			};
		}
		time -= leg.driveTime;
	}
	return route.legs[route.legs.length - 1].end;
}
