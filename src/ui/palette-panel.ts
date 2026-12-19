// SPDX-License-Identifier: AGPL-3.0-or-later
import {
	addColor,
	isNameEmpty,
	moveColor,
	type PaletteColor,
	removeColor,
	renameColor,
	setTitle,
} from "../palette/palette.ts";
import type { Store } from "../palette/store.ts";
import { el, isEdited, setText, uniqueId } from "./dom.ts";

interface Row {
	readonly element: HTMLLIElement;
	readonly select: HTMLButtonElement;
	update(color: PaletteColor, index: number, count: number): void;
}

/** Creates a button. It does nothing while it is inert. */
function button(label: string, action: () => void): HTMLButtonElement {
	const element = el("button", { type: "button" }, label);
	element.addEventListener("click", () => {
		if (element.getAttribute("aria-disabled") !== "true") action();
	});
	return element;
}

/** Makes a button inert but leaves it focusable, so that the focus is not lost. */
function setInert(element: HTMLButtonElement, inert: boolean): void {
	element.setAttribute("aria-disabled", String(inert));
}

export interface PalettePanel {
	readonly element: HTMLElement;
	render(): void;
	/** The position of the color whose controls have the focus, or -1. */
	focusedIndex(): number;
	/** Focuses the color at the position, or what comes closest to it. */
	focus(index: number): void;
}

/** Shows the palette and lets the user compose it. */
export function createPalettePanel(store: Store): PalettePanel {
	const rows = new Map<string, Row>();
	const heading = el("h2", { id: uniqueId("palette") }, "Palette");
	const title = el("input", { type: "text", id: uniqueId("title") });
	title.autocomplete = "off";
	const list = el("ol", { className: "colors" });
	const news = el("p", { className: "message" });
	news.setAttribute("aria-live", "polite");

	const nameOf = (id: string) =>
		store.palette.colors.find((color) => color.id === id)?.name ?? "";

	const add = button("Add color", () => {
		const { palette, id } = addColor(store.palette);
		store.change(palette, undefined, id);
		news.textContent = `${nameOf(id)} was added.`;
	});
	// The number makes every message different, so that each one is announced.
	const travel = (direction: "undo" | "redo") => {
		const { undoCount, redoCount } = store;
		store[direction]();
		if (direction === "undo" && undoCount > 0)
			news.textContent = `Undone. Changes left to undo: ${store.undoCount}.`;
		if (direction === "redo" && redoCount > 0)
			news.textContent = `Redone. Changes left to redo: ${store.redoCount}.`;
	};
	const undo = button("Undo", () => travel("undo"));
	const redo = button("Redo", () => travel("redo"));

	title.addEventListener("input", () => {
		store.change(setTitle(store.palette, title.value), "title");
	});
	title.addEventListener("change", () => {
		title.defaultValue = title.value;
		store.seal();
	});

	function createRow(id: string): Row {
		const chip = el("span", { className: "chip" });
		const select = button("", () => store.select(id));
		select.className = "select";
		select.append(chip);
		const name = el("input", { type: "text" });
		name.autocomplete = "off";
		name.addEventListener("change", () => {
			const entered = name.value.trim();
			const renamed = renameColor(store.palette, id, entered);
			if (renamed) {
				news.textContent = "";
				store.change(renamed);
			} else {
				const old = nameOf(id);
				news.textContent = isNameEmpty(entered)
					? `A color needs a name. The name stays “${old}”.`
					: `Another color is already called “${entered}”. The name stays “${old}”.`;
			}
			setText(name, nameOf(id));
		});
		const move = (offset: number) => (): void => {
			store.change(moveColor(store.palette, id, offset));
			const { colors } = store.palette;
			const index = colors.findIndex((color) => color.id === id);
			news.textContent = `${nameOf(id)} is now at position ${index + 1} of ${colors.length}.`;
		};
		const up = button("↑", move(-1));
		const down = button("↓", move(1));
		const remove = button("✕", () => {
			const old = nameOf(id);
			store.change(removeColor(store.palette, id));
			news.textContent = `${old} was removed.`;
		});
		return {
			element: el("li", {}, select, name, up, down, remove),
			select,
			update(color, index, count) {
				chip.style.backgroundColor = color.color;
				select.setAttribute("aria-label", `Edit ${color.name}`);
				select.setAttribute("aria-pressed", String(store.selected === id));
				name.setAttribute("aria-label", `Name of color ${index + 1}`);
				if (document.activeElement !== name || !isEdited(name))
					setText(name, color.name);
				up.setAttribute("aria-label", `Move ${color.name} up`);
				down.setAttribute("aria-label", `Move ${color.name} down`);
				remove.setAttribute("aria-label", `Remove ${color.name}`);
				setInert(up, index === 0);
				setInert(down, index === count - 1);
			},
		};
	}

	function render(): void {
		const { colors, title: text } = store.palette;
		if (title.value !== text) setText(title, text);
		for (const [id, row] of rows)
			if (!colors.some((color) => color.id === id)) {
				row.element.remove();
				rows.delete(id);
			}
		colors.forEach((color, index) => {
			const row = rows.get(color.id) ?? createRow(color.id);
			rows.set(color.id, row);
			const current = list.children[index];
			if (current !== row.element)
				list.insertBefore(row.element, current ?? null);
			row.update(color, index, colors.length);
		});
		setInert(undo, store.undoCount === 0);
		setInert(redo, store.redoCount === 0);
	}

	// A text field has its own undo while it holds an edit. A number field always
	// does, and passes every change on at once.
	document.addEventListener("keydown", (event) => {
		const target = event.target;
		if (
			target instanceof HTMLInputElement &&
			(target.type === "number" || (target.type === "text" && isEdited(target)))
		)
			return;
		if (event.altKey || !(event.ctrlKey || event.metaKey)) return;
		const key = event.key.toLowerCase();
		if (key === "z" && !event.shiftKey) travel("undo");
		else if (key === "y" || key === "z") travel("redo");
		else return;
		event.preventDefault();
	});

	const element = el(
		"section",
		{ className: "panel palette" },
		heading,
		el(
			"div",
			{ className: "field" },
			el("label", { htmlFor: title.id }, "Title"),
			title,
		),
		list,
		el("div", { className: "actions" }, add, undo, redo),
		// Below the buttons, because a message that wraps would move them away
		// from a click that has already begun.
		news,
	);
	element.setAttribute("aria-labelledby", heading.id);
	return {
		element,
		render,
		focusedIndex: () =>
			[...list.children].findIndex((row) =>
				row.contains(document.activeElement),
			),
		focus(index) {
			const { colors } = store.palette;
			const color = index === -1 ? undefined : (colors[index] ?? colors.at(-1));
			((color && rows.get(color.id)?.select) ?? add).focus();
		},
	};
}
