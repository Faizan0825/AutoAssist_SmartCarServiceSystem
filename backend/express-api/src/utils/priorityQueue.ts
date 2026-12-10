/** A binary heap. `before(a, b)` is negative when `a` has to be served before `b`. */
export class PriorityQueue<T> {
  private readonly heap: T[] = [];

  constructor(private readonly before: (a: T, b: T) => number) {}

  get size() {
    return this.heap.length;
  }

  push(item: T): void {
    const heap = this.heap;
    let child = heap.push(item) - 1;
    while (child > 0) {
      const parent = (child - 1) >> 1;
      if (this.before(heap[child], heap[parent]) >= 0) break;
      [heap[child], heap[parent]] = [heap[parent], heap[child]];
      child = parent;
    }
  }

  pop(): T | undefined {
    const heap = this.heap;
    const first = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last!;
      let parent = 0;
      for (;;) {
        let next = parent;
        for (const child of [2 * parent + 1, 2 * parent + 2]) {
          if (child < heap.length && this.before(heap[child], heap[next]) < 0) next = child;
        }
        if (next === parent) break;
        [heap[parent], heap[next]] = [heap[next], heap[parent]];
        parent = next;
      }
    }
    return first;
  }

  /** The first `count` items in order of priority. */
  static take<T>(items: Iterable<T>, before: (a: T, b: T) => number, count = Infinity): T[] {
    const queue = new PriorityQueue(before);
    for (const item of items) queue.push(item);
    const first: T[] = [];
    while (queue.size && first.length < count) first.push(queue.pop()!);
    return first;
  }
}
