import type { Point, Pose } from './types';

export function intakeMidpoint(pose: Pose, offset: number): Point {
	return {
		x: pose.x + offset * Math.cos(pose.heading),
		y: pose.y + offset * Math.sin(pose.heading)
	};
}
