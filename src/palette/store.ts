// SPDX-License-Identifier: AGPL-3.0-or-later
import { History } from "./history.ts";
import type { Palette } from "./palette.ts";

interface State {
	readonly palette: Palette;
	readonly selected: string | undefined;
}

/**
 * Holds the palette and the id of the selected color. The selection belongs to
 * every step of the history, so that undo also returns to the color that was
 * changed, but selecting a color is not a step of its own.
 */
export class Store {
	readonly #history: History<State>;

	constructor(palette: Palette, selected = palette.colors[0]?.id) {
		this.#history = new History({ palette, selected });
	}

	get palette(): Palette {
		return this.#history.state.palette;
	}

	get selected(): string | undefined {
		return this.#history.state.selected;
	}

	get undoCount(): number {
		return this.#history.undoCount;
	}

	get redoCount(): number {
		return this.#history.redoCount;
	}

	/** Changes the palette. See `History.update` for the key. */
	change(palette: Palette, key?: string, selected = this.selected): void {
		if (palette === this.palette) return;
		const { colors } = palette;
		let next = selected;
		if (!colors.some(({ id }) => id === next)) {
			// The selected color was removed, so its neighbor takes over.
			const index = this.palette.colors.findIndex(({ id }) => id === next);
			next = (colors[index] ?? colors.at(-1))?.id;
		}
		this.#history.update({ palette, selected: next }, key);
	}

	select(selected: string): void {
		this.#history.replace({ palette: this.palette, selected });
	}

	seal(): void {
		this.#history.seal();
	}

	undo(): void {
		this.#history.undo();
	}

	redo(): void {
		this.#history.redo();
	}

	subscribe(listener: () => void): void {
		this.#history.subscribe(listener);
	}
}
