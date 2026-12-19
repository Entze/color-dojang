// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Palette } from "./palette.ts";
import { fromData, isReadable, toData } from "./serialize.ts";

const PREFIX = "color-dojang/palette/";

/** The palette exceeds the limits for data that is read. */
export class TooLargeError extends Error {}

export interface Saved {
	readonly palette: Palette;
	/** Milliseconds since 1970. */
	readonly savedAt: number;
}

/**
 * The saved palettes. Each one is an entry of its own, so that two open tabs do
 * not overwrite different palettes of each other. If both save the same palette, the
 * last one wins. Writing throws if the browser refuses.
 */
export class Library {
	readonly #storage: () => Storage;

	/** The storage is a function, because merely accessing it can throw. */
	constructor(storage: () => Storage) {
		this.#storage = storage;
	}

	/** All palettes that can be read, the latest first. */
	list(): Saved[] {
		const storage = this.#storage();
		return Array.from({ length: storage.length }, (_, i) => storage.key(i))
			.flatMap((name) => {
				const saved = name?.startsWith(PREFIX)
					? this.find(name.slice(PREFIX.length))
					: undefined;
				return saved ? [saved] : [];
			})
			.sort((a, b) => b.savedAt - a.savedAt);
	}

	find(key: string): Saved | undefined {
		const text = this.#storage().getItem(PREFIX + key);
		if (text === null) return undefined;
		try {
			const data = JSON.parse(text);
			const palette = fromData(data?.palette, key);
			return palette && { palette, savedAt: Number(data.savedAt) || 0 };
		} catch {
			return undefined;
		}
	}

	save(palette: Palette, savedAt = Date.now()): void {
		// Otherwise it would replace a version that can be opened by one that cannot.
		if (!isReadable(palette)) throw new TooLargeError();
		this.#storage().setItem(
			PREFIX + palette.key,
			JSON.stringify({ savedAt, palette: toData(palette) }),
		);
	}

	delete(key: string): void {
		this.#storage().removeItem(PREFIX + key);
	}
}
