import type { RobotPreset } from './types';

export const defaultRobot: RobotPreset = {
	id: 'ftc-intake',
	name: 'FTC intake',
	length: 16,
	width: 16,
	intakeSafety: 0,
	speed: 50,
	turnSpeed: 7,
	lateralAcceleration: 40,
	curvatureLambda: 1
};
