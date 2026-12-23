import type { Leg } from '../types';

export function splineScore({ driveTime, curvaturePenalty = 0 }: Pick<Leg, 'driveTime' | 'curvaturePenalty'>) {
	return driveTime + curvaturePenalty;
}
