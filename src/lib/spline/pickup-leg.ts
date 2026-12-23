import { intakeMidpoint } from '../intake-geometry';
import type { Leg, Point, Pose, Robot } from '../types';
import { CubicHermite } from './cubic-hermite';
import { SplineTraversal } from './traversal';

const CONTACT_EPSILON = 1e-6;

export function edgePickup(ball: Point, heading: number, q: number, intakeOffset: number): Pose {
	const midpoint = { x: ball.x + q * Math.sin(heading), y: ball.y - q * Math.cos(heading), heading };
	return { ...intakeMidpoint(midpoint, -intakeOffset), heading };
}

export type PickupControls = [Pose, Point, Point, Pose];

export function pickupControls(
	start: Pose, end: Pose, departureScale: number, arrivalScale: number
): PickupControls | null {
	const chord = Math.hypot(end.x - start.x, end.y - start.y);
	if (chord < CONTACT_EPSILON) return null;

	const departure = 3 * chord * departureScale;
	const arrival = 3 * chord * arrivalScale;
	return [
		start,
		{ x: start.x + departure * Math.cos(start.heading) / 3, y: start.y + departure * Math.sin(start.heading) / 3 },
		{ x: end.x - arrival * Math.cos(end.heading) / 3, y: end.y - arrival * Math.sin(end.heading) / 3 },
		end
	];
}

export function makePickupSpline(
	controls: PickupControls, balls: Point[], firstBall: number, robot: Robot
): Leg | null {
	const [start, , , end] = controls;
	const curve = new CubicHermite(controls);
	// The spline lies inside its control-point bounds and the intake cannot reach beyond its tip distance.
	if (balls.length > 1) {
		const [a, b, c, d] = curve.controls;
		const minX = Math.min(a.x, b.x, c.x, d.x);
		const maxX = Math.max(a.x, b.x, c.x, d.x);
		const minY = Math.min(a.y, b.y, c.y, d.y);
		const maxY = Math.max(a.y, b.y, c.y, d.y);
		const reachSquared = (Math.hypot(robot.intakeOffset, robot.halfWidth) + 2 * CONTACT_EPSILON) ** 2;
		for (let i = 0; i < balls.length - 1; i++) {
			const { x, y } = balls[i];
			const dx = Math.max(minX - x, x - maxX, 0);
			const dy = Math.max(minY - y, y - maxY, 0);
			if (dx * dx + dy * dy > reachSquared) return null;
		}
	}
	if (!curve.isRegular()) return null;

	const contacts: number[] = [];
	for (const [index, ball] of balls.entries()) {
		const firstContact = curve.contactParameters(ball, robot.intakeOffset).find((t) => {
			const pose = curve.pose(t);
			const intake = intakeMidpoint(pose, robot.intakeOffset);
			const x = ball.x - intake.x;
			const y = ball.y - intake.y;
			return Math.abs(x * Math.cos(pose.heading) + y * Math.sin(pose.heading)) <= CONTACT_EPSILON &&
				Math.hypot(x, y) <= robot.halfWidth + CONTACT_EPSILON;
		});
		// The last ball is constructed at the intake tip at t=1. If it is
		// already touched earlier, the proposed arrival is not its pickup pose.
		const last = index === balls.length - 1;
		const contact = last ? 1 : firstContact;
		const previous = contacts.at(-1) ?? 0;
		if (contact === undefined || (last && firstContact !== undefined && firstContact < 1 - CONTACT_EPSILON) ||
			contact < previous - 1e-9) return null;
		contacts.push(Math.max(previous, contact));
	}

	const traversal = new SplineTraversal(curve, robot, contacts);
	const finish = traversal.at(1);
	return {
		start, end,
		spline: traversal.spline,
		driveTime: finish.distance / robot.speed,
		turnTime: finish.turnTime,
		curvatureTime: finish.curvatureTime,
		curvaturePenalty: traversal.curvaturePenalty,
		pickups: contacts.map((t, index) => {
			const sample = traversal.at(t);
			return { ...curve.pose(t), ball: firstBall + index, distance: sample.distance, elapsed: sample.time, parameter: t };
		})
	};
}
