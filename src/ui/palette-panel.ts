// SPDX-License-Identifier: AGPL-3.0-or-later
import type { History } from "../palette/history.ts";
import {
	addColor,
	isNameTaken,
	moveColor,
	type Palette,
	type PaletteColor,
	removeColor,
	renameColor,
} from "../palette/palette.ts";
import { el, uniqueId } from "./dom.ts";

interface Row {
	readonly element: HTMLLIElement;
	readonly select: HTMLButtonElement;
	update(color: PaletteColor, index: number, count: number): void;
}

/** A button that stays focusable while it has no effect, so that focus is not lost. */
function setInert(button: HTMLButtonElement, inert: boolean): void {
	button.setAttribute("aria-disabled", String(inert));
}

/** Shows the palette and lets the user compose it. */
export function createPalettePanel(
	history: History<Palette>,
	selection: { get(): string | undefined; set(id: string | undefined): void },
): { element: HTMLElement; render(): void } {
	const rows = new Map<string, Row>();
	const heading = el("h2", { id: uniqueId("palette") }, "Palette");
	const title = el("input", { type: "text", id: uniqueId("title") });
	title.autocomplete = "off";
	const list = el("ol", { className: "colors" });
	const news = el("p", { className: "message" });
	news.setAttribute("aria-live", "polite");

	const button = (label: string, action: () => void) => {
		const element = el("button", { type: "button" }, label);
		element.addEventListener("click", () => {
			if (element.getAttribute("aria-disabled") !== "true") action();
		});
		return element;
	};
	const add = button("Add color", () => {
		const { palette, id } = addColor(history.state);
		history.update(palette);
		selection.set(id);
		news.textContent = `${nameOf(id)} was added.`;
	});
	const undo = button("Undo", () => history.undo());
	const redo = button("Redo", () => history.redo());

	const nameOf = (id: string) =>
		history.state.colors.find((color) => color.id === id)?.name ?? "";

	title.addEventListener("input", () => {
		history.update({ ...history.state, title: title.value }, "title");
	});
	title.addEventListener("change", () => history.seal());

	function createRow(id: string): Row {
		const chip = el("span", { className: "chip" });
		const select = button("", () => {
			selection.set(id);
			render();
		});
		select.className = "select";
		select.append(chip);
		const name = el("input", { type: "text" });
		name.autocomplete = "off";
		name.addEventListener("change", () => {
			const entered = name.value.trim();
			const old = nameOf(id);
			const renamed = renameColor(history.state, id, entered);
			if (renamed) {
				news.textContent = "";
				history.update(renamed);
			} else {
				news.textContent = isNameTaken(history.state, entered, id)
					? `Another color is already called “${entered}”. The name stays “${old}”.`
					: `A color needs a name. The name stays “${old}”.`;
			}
			name.value = nameOf(id);
		});
		const move = (offset: number) => (): void => {
			const focused = document.activeElement;
			history.update(moveColor(history.state, id, offset));
			// Moving an element in the document takes the focus away from it.
			if (focused instanceof HTMLElement) focused.focus();
			const index = history.state.colors.findIndex((color) => color.id === id);
			news.textContent = `${nameOf(id)} is now at position ${index + 1} of ${history.state.colors.length}.`;
		};
		const up = button("↑", move(-1));
		const down = button("↓", move(1));
		const remove = button("✕", () => {
			const index = history.state.colors.findIndex((color) => color.id === id);
			const old = nameOf(id);
			history.update(removeColor(history.state, id));
			const next = history.state.colors[index] ?? history.state.colors.at(-1);
			((next && rows.get(next.id)?.select) ?? add).focus();
			news.textContent = `${old} was removed.`;
		});
		return {
			element: el("li", {}, select, name, up, down, remove),
			select,
			update(color, index, count) {
				chip.style.backgroundColor = color.color;
				select.setAttribute("aria-label", `Edit ${color.name}`);
				select.setAttribute("aria-pressed", String(selection.get() === id));
				name.setAttribute("aria-label", `Name of color ${index + 1}`);
				if (document.activeElement !== name) name.value = color.name;
				up.setAttribute("aria-label", `Move ${color.name} up`);
				down.setAttribute("aria-label", `Move ${color.name} down`);
				remove.setAttribute("aria-label", `Remove ${color.name}`);
				setInert(up, index === 0);
				setInert(down, index === count - 1);
			},
		};
	}

	function render(): void {
		const { colors, title: text } = history.state;
		if (title.value !== text) title.value = text;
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
		setInert(undo, !history.canUndo);
		setInert(redo, !history.canRedo);
	}

	// Text fields have their own undo, which must keep working while they are used.
	document.addEventListener("keydown", (event) => {
		const target = event.target;
		const typing =
			target instanceof HTMLInputElement &&
			["text", "number"].includes(target.type);
		if (typing || event.altKey || !(event.ctrlKey || event.metaKey)) return;
		const key = event.key.toLowerCase();
		if (key === "z" && !event.shiftKey) history.undo();
		else if (key === "y" || key === "z") history.redo();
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
		news,
		el("div", { className: "actions" }, add, undo, redo),
	);
	element.setAttribute("aria-labelledby", heading.id);
	return { element, render };
}
