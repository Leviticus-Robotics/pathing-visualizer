// Prune in batches to get amortized constant work per arrival.
// Median-of-medians keeps selection linear even for ordered inputs.
export function retainTopK<T>(items: T[], k: number, compare: (a: T, b: T) => number) {
	if (items.length <= k) return;

	function select(values: T[], index: number): T {
		if (values.length <= 5) return values.sort(compare)[index];

		const medians: T[] = [];
		for (let i = 0; i < values.length; i += 5) {
			const group = values.slice(i, i + 5).sort(compare);
			medians.push(group[Math.floor(group.length / 2)]);
		}
		const pivot = select(medians, Math.floor(medians.length / 2));
		const less: T[] = [];
		const greater: T[] = [];
		let equal = 0;
		for (const value of values) {
			const order = compare(value, pivot);
			if (order < 0) less.push(value);
			else if (order > 0) greater.push(value);
			else equal++;
		}
		if (index < less.length) return select(less, index);
		if (index < less.length + equal) return pivot;
		return select(greater, index - less.length - equal);
	}

	const cutoff = select(items, k - 1);
	const ties: T[] = [];
	let count = 0;
	for (const item of items) {
		const order = compare(item, cutoff);
		if (order < 0) items[count++] = item;
		else if (order === 0) ties.push(item);
	}
	for (let i = 0; count < k; i++) items[count++] = ties[i];
	items.length = k;
}
