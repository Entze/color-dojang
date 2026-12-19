// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Library, Saved } from "../palette/library.ts";
import { EXAMPLE, newKey, type Palette } from "../palette/palette.ts";
import { isSamePalette } from "../palette/serialize.ts";
import type { Store } from "../palette/store.ts";
import { button, el, focusedChild, type Panel, uniqueId } from "./dom.ts";

const REFUSED =
	"The browser did not save the palette. Its storage may be full or turned off. Export the palette or share a link to keep it.";

const titleOf = ({ title }: Palette) => title.trim() || "Untitled";

/** Saves palettes in the browser and opens them again. */
export function createLibraryPanel(store: Store, library: Library): Panel {
	const heading = el("h2", { id: uniqueId("library") }, "Saved palettes");
	const list = el("ul", { className: "library" });
	const none = el("p", {}, "There are no saved palettes yet.");
	const state = el("p");
	const news = el("p", { className: "message" });
	news.setAttribute("aria-live", "polite");
	let deleted: Saved | undefined;

	/** Runs an action on the storage, which the browser may refuse. */
	function attempt(action: () => void): boolean {
		try {
			action();
			return true;
		} catch {
			news.textContent = REFUSED;
			return false;
		}
	}

	function read(): Saved[] {
		try {
			return library.list();
		} catch {
			return [];
		}
	}

	const save = button("Save", () => {
		const { palette } = store;
		if (!attempt(() => library.save(palette))) return;
		refresh();
		news.textContent = `${titleOf(palette)} was saved.`;
	});
	const create = button("New palette", () => {
		store.change({ ...EXAMPLE, key: newKey() });
		news.textContent = "A new palette was started. Undo leads back.";
	});
	const restore = button("Restore the deleted palette", () => {
		const saved = deleted;
		if (!saved || !attempt(() => library.save(saved.palette, saved.savedAt)))
			return;
		deleted = undefined;
		refresh();
		save.focus();
		news.textContent = `${titleOf(saved.palette)} was restored.`;
	});

	function createEntry(saved: Saved): HTMLLIElement {
		const { palette, savedAt } = saved;
		const title = titleOf(palette);
		const named = (element: HTMLButtonElement, label: string) => {
			element.setAttribute("aria-label", `${label} ${title}`);
			return element;
		};
		const open = named(
			button("Open", () => {
				// Not `palette`, because another tab may have changed it.
				const current = library.find(palette.key)?.palette ?? palette;
				store.change(current);
				news.textContent = `${title} was opened. Undo leads back.`;
			}),
			"Open",
		);
		const duplicate = named(
			button("Duplicate", () => {
				const twin = { ...palette, key: newKey(), title: `${title} (copy)` };
				if (!attempt(() => library.save(twin))) return;
				refresh();
				news.textContent = `${title} was duplicated.`;
			}),
			"Duplicate",
		);
		const remove = named(
			button("Delete", () => {
				const index = focusedChild(list);
				if (!attempt(() => library.delete(palette.key))) return;
				deleted = saved;
				refresh();
				focus(index);
				news.textContent = `${title} was deleted.`;
			}),
			"Delete",
		);
		const chips = el(
			"div",
			{ className: "chips" },
			...palette.colors.map(({ color }) => {
				const chip = el("span", { className: "chip" });
				chip.style.backgroundColor = color;
				return chip;
			}),
		);
		return el(
			"li",
			{},
			el(
				"div",
				{},
				el("strong", {}, title),
				` ${new Date(savedAt).toLocaleString("en", { dateStyle: "medium", timeStyle: "short" })}`,
			),
			chips,
			el("div", { className: "actions" }, open, duplicate, remove),
		);
	}

	let drawn = "";

	/** Reads the saved palettes again. */
	function refresh(): void {
		const entries = read();
		const signature = JSON.stringify(entries);
		if (signature !== drawn) {
			const index = focusedChild(list);
			const label = document.activeElement?.getAttribute("aria-label");
			list.replaceChildren(...entries.map(createEntry));
			drawn = signature;
			if (index !== -1) {
				const same = [...list.querySelectorAll("button")].find(
					(element) => element.getAttribute("aria-label") === label,
				);
				if (same) same.focus();
				else focus(index);
			}
		}
		none.hidden = entries.length > 0;
		restore.hidden = deleted === undefined;
		renderState();
	}

	function renderState(): void {
		const { palette } = store;
		let saved: Saved | undefined;
		try {
			saved = library.find(palette.key);
		} catch {
			// Without access to the storage, nothing is saved.
		}
		const text = !saved
			? "This palette is not saved."
			: isSamePalette(saved.palette, palette)
				? "All changes are saved."
				: "There are unsaved changes.";
		if (state.textContent !== text) state.textContent = text;
	}

	function focus(index: number): void {
		const entry = list.children[index] ?? list.lastElementChild;
		const target = index === -1 ? undefined : entry?.querySelector("button");
		(target ?? save).focus();
	}

	// Another tab saved or deleted a palette.
	window.addEventListener("storage", refresh);

	const element = el(
		"section",
		{ className: "panel wide" },
		heading,
		state,
		el("div", { className: "actions" }, save, create, restore),
		news,
		none,
		list,
	);
	element.setAttribute("aria-labelledby", heading.id);
	refresh();
	return {
		element,
		render() {
			news.textContent = "";
			renderState();
		},
		focusedIndex: () => focusedChild(list),
		focus,
	};
}
