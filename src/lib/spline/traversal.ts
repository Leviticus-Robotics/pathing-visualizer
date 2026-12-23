import { signedTurn } from '../angles';
import type { Robot, SplineLeg, SplineSample } from '../types';
import { CubicHermite } from './cubic-hermite';
import { sortedUnique } from './polynomial';

const NODES = [0, -0.5384693101056831, 0.5384693101056831, -0.906179845938664, 0.906179845938664];
const WEIGHTS = [0.5688888888888889, 0.4786286704993665, 0.4786286704993665, 0.2369268850561891, 0.2369268850561891];

export class SplineTraversal {
	private readonly samples: SplineSample[];
	readonly spline: SplineLeg;
	readonly curvaturePenalty: number;

	constructor(curve: CubicHermite, robot: Pick<Robot, 'speed' | 'turnSpeed' | 'lateralAcceleration' | 'curvatureLambda'>, contacts: number[]) {
		const interior = [
			...curve.headingBreakpoints(), ...contacts, ...Array.from({ length: 23 }, (_, i) => (i + 1) / 24)
		].filter((t) => t > 1e-9 && t < 1 - 1e-9);
		const parameters = [0, ...sortedUnique(interior), 1];
		let distance = 0;
		let turnTime = 0;
		let curvatureTime = 0;
		let curvatureSquaredIntegral = 0;
		let previousHeading = curve.pose(0).heading;
		this.samples = parameters.map((t, i) => {
			const heading = curve.pose(t).heading;
			if (i > 0) {
				const half = (t - parameters[i - 1]) / 2;
				const middle = t - half;
				for (let j = 0; j < NODES.length; j++) {
					const t = middle + half * NODES[j];
					const tangent = curve.tangent(t);
					const acceleration = curve.secondDerivative(t);
					const ds = Math.hypot(tangent.x, tangent.y);
					const cross = Math.abs(tangent.x * acceleration.y - tangent.y * acceleration.x);
					const weight = half * WEIGHTS[j];
					distance += weight * ds;

					// Convert both time-per-inch limits to time per unit of spline parameter.
					// Curvature only adds time where its limit exceeds the drive-turn limit.
					const driveTurnRate = ds / robot.speed + cross / (ds * ds * robot.turnSpeed);
					const lateralRate = Math.sqrt(cross / (ds * robot.lateralAcceleration));
					curvatureTime += weight * Math.max(0, lateralRate - driveTurnRate);

					if (robot.curvatureLambda > 0) {
						const curvature = cross / (ds * ds * ds);
						curvatureSquaredIntegral += weight * ds * curvature * curvature;
					}
				}
				turnTime += Math.abs(signedTurn(previousHeading, heading)) / robot.turnSpeed;
			}
			previousHeading = heading;
			return { t, distance, turnTime, curvatureTime, time: distance / robot.speed + turnTime + curvatureTime };
		});
		this.curvaturePenalty = robot.curvatureLambda * curvatureSquaredIntegral;
		this.spline = { controls: curve.controls, samples: this.samples };
	}

	at(t: number): SplineSample {
		return sampleAtParameter(this.samples, t);
	}
}

export function sampleAtParameter(samples: SplineSample[], t: number) {
	let low = 0;
	let high = samples.length - 1;
	while (low + 1 < high) {
		const middle = (low + high) >> 1;
		if (samples[middle].t < t) low = middle;
		else high = middle;
	}
	return Math.abs(samples[low].t - t) <= Math.abs(samples[high].t - t) ? samples[low] : samples[high];
}

export function splinePoseAt(spline: SplineLeg, elapsed: number) {
	const { samples } = spline;
	const index = samples.findIndex(({ time }) => time > elapsed);
	const end = index > 0 ? samples[index] : samples[samples.length - 1];
	const start = index > 0 ? samples[index - 1] : end;
	const ratio = end.time > start.time ? (elapsed - start.time) / (end.time - start.time) : 0;
	return new CubicHermite(spline.controls).pose(start.t + (end.t - start.t) * ratio);
}
