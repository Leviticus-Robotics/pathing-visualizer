export class MinPriorityQueue<T extends { priority: number }> {
	private readonly items: T[] = [];

	push(item: T) {
		const items = this.items;
		let index = items.length;
		items.push(item);

		while (index > 0) {
			const parent = (index - 1) >>> 1;
			if (items[parent].priority <= item.priority) break;
			items[index] = items[parent];
			index = parent;
		}
		items[index] = item;
	}

	pop(): T | undefined {
		const items = this.items;
		const first = items[0];
		const last = items.pop();
		if (!last || !items.length) return first;

		let index = 0;
		let child = 1;
		while (child < items.length) {
			if (child + 1 < items.length && items[child + 1].priority < items[child].priority) child++;
			if (last.priority <= items[child].priority) break;
			items[index] = items[child];
			index = child;
			child = 2 * index + 1;
		}
		items[index] = last;
		return first;
	}
}
