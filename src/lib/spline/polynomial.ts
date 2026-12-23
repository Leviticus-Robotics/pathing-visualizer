type Polynomial = readonly number[];
const ROOT_EPSILON = 1e-9;

export function evaluate(coefficients: Polynomial, t: number): number {
	let value = 0;
	for (let i = coefficients.length - 1; i >= 0; i--) value = value * t + coefficients[i];
	return value;
}

export function derivative(coefficients: Polynomial): number[] {
	return coefficients.slice(1).map((value, i) => value * (i + 1));
}

export function product(a: Polynomial, b: Polynomial): number[] {
	const coefficients = new Array<number>(a.length + b.length - 1).fill(0);
	for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) {
		coefficients[i + j] += a[i] * b[j];
	}
	return coefficients;
}

export function sum(a: Polynomial, b: Polynomial, sign = 1): number[] {
	return Array.from({ length: Math.max(a.length, b.length) }, (_, i) => (a[i] ?? 0) + sign * (b[i] ?? 0));
}

export function sortedUnique(values: number[]): number[] {
	return values.sort((a, b) => a - b).filter((value, i) => i === 0 || value - values[i - 1] > ROOT_EPSILON);
}

// Derivative roots partition the interval into monotone pieces. Testing those
// boundaries also captures even-multiplicity roots with no sign change.
export function rootsOnUnitInterval(coefficients: Polynomial): number[] {
	const scale = Math.max(...coefficients.map(Math.abs));
	if (!scale) return [];
	const p = coefficients.map((coefficient) => coefficient / scale);
	while (p.length > 1 && Math.abs(p[p.length - 1]) < 1e-14) p.pop();
	if (p.length < 2) return [];

	const boundaries = sortedUnique([0, ...rootsOnUnitInterval(derivative(p)), 1]);
	const roots: number[] = [];
	for (const t of boundaries) if (Math.abs(evaluate(p, t)) < 1e-11) roots.push(t);
	for (let i = 1; i < boundaries.length; i++) {
		let low = boundaries[i - 1];
		let high = boundaries[i];
		const sign = Math.sign(evaluate(p, low));
		if (sign * Math.sign(evaluate(p, high)) >= 0) continue;
		for (let step = 0; step < 40; step++) {
			const middle = (low + high) / 2;
			if (evaluate(p, middle) * sign > 0) low = middle;
			else high = middle;
		}
		roots.push((low + high) / 2);
	}
	return sortedUnique(roots);
}
