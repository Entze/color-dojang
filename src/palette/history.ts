// SPDX-License-Identifier: AGPL-3.0-or-later

const MAX_STEPS = 200;

/** Holds a state, tells listeners about changes and can undo and redo them. */
export class History<T> {
	#past: T[] = [];
	#present: T;
	#future: T[] = [];
	#openKey: string | undefined;
	readonly #listeners = new Set<() => void>();

	constructor(initial: T) {
		this.#present = initial;
	}

	get state(): T {
		return this.#present;
	}

	get undoCount(): number {
		return this.#past.length;
	}

	get redoCount(): number {
		return this.#future.length;
	}

	/**
	 * Sets a new state. Successive changes with the same key, such as the steps
	 * of a slider that is being dragged, are undone together.
	 */
	update(next: T, key?: string): void {
		if (next === this.#present) return;
		if (key === undefined || key !== this.#openKey) {
			this.#past.push(this.#present);
			if (this.#past.length > MAX_STEPS) this.#past.shift();
		}
		this.#openKey = key;
		this.#present = next;
		this.#future = [];
		this.#notify();
	}

	/** Sets a new state without a step that can be undone. */
	replace(next: T): void {
		this.#present = next;
		this.seal();
		this.#notify();
	}

	/** Ends a series of changes: the next one is undone separately. */
	seal(): void {
		this.#openKey = undefined;
	}

	/** Returns to the previous state. Redo leads to the given one. */
	undo(current: T = this.#present): void {
		if (this.#past.length === 0) return;
		this.#present = current;
		this.#travel(this.#past, this.#future);
	}

	redo(): void {
		this.#travel(this.#future, this.#past);
	}

	subscribe(listener: () => void): void {
		this.#listeners.add(listener);
	}

	#travel(from: T[], to: T[]): void {
		if (from.length === 0) return;
		to.push(this.#present);
		this.#present = from.pop() as T;
		this.seal();
		this.#notify();
	}

	#notify(): void {
		for (const listener of this.#listeners) listener();
	}
}
