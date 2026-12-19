// SPDX-License-Identifier: AGPL-3.0-or-later
import { Library } from "./palette/library.ts";
import { readLink } from "./palette/link.ts";
import { EXAMPLE, newKey, type Palette, recolor } from "./palette/palette.ts";
import { Store } from "./palette/store.ts";
import { createColorEditor } from "./ui/color-editor.ts";
import { createContrastPanel } from "./ui/contrast-panel.ts";
import { el, keepFocus } from "./ui/dom.ts";
import { createExportPanel } from "./ui/export-panel.ts";
import { createGroupsPanel } from "./ui/groups-panel.ts";
import { createLibraryPanel } from "./ui/library-panel.ts";
import { createNextColorPanel } from "./ui/next-color-panel.ts";
import { createPalettePanel } from "./ui/palette-panel.ts";
import { createSharePanel } from "./ui/share-panel.ts";
import { createSpecimenPanel } from "./ui/specimen-panel.ts";

const app = document.querySelector("#app");
if (!app) throw new Error("the page has no #app element");

const notice = el("p", { className: "notice" });
notice.setAttribute("role", "status");

/** Opens the palette that the address contains, if there is one. */
function openLink(): Palette | undefined {
	const linked = readLink(location.hash, newKey());
	if (linked === "none") return undefined;
	if (linked === "damaged") {
		notice.textContent =
			"The palette in this link cannot be read. The link may be incomplete, or it was made with a newer version of color-dojang. Ask for a new link.";
		return undefined;
	}
	notice.textContent = `${linked.title.trim() || "Untitled"} was opened from a link. Save it if you want to keep it.`;
	return linked;
}

const linked = openLink();
const store = linked
	? new Store(linked)
	: new Store({ ...EXAMPLE, key: newKey() }, "c3");
// The user followed another link in the same tab. Undo leads back.
window.addEventListener("hashchange", () => {
	const palette = openLink();
	if (palette) store.change(palette);
});
let shown: string | undefined;

const palettePanel = createPalettePanel(store);
const panels = [
	palettePanel,
	createContrastPanel(store),
	createGroupsPanel(store),
	createSpecimenPanel(store),
	createLibraryPanel(store, new Library(() => localStorage)),
	createNextColorPanel(store),
	createExportPanel(store),
	createSharePanel(store),
];
const editor = createColorEditor("#2f6f5e", (color) => {
	if (store.selected)
		store.change(recolor(store.palette, store.selected, color), store.selected);
});
// The steps of one drag, or of successive keys in one field, are undone together.
let dragging = false;
editor.element.addEventListener("pointerdown", () => {
	store.seal();
	dragging = true;
});
editor.element.addEventListener("focusout", () => store.seal());
editor.element.addEventListener("change", ({ target }) => {
	// This event also fires for every key that moves a slider, which ends nothing.
	if (
		dragging ||
		(target instanceof HTMLInputElement && target.type === "text")
	)
		store.seal();
	dragging = false;
});

function renderEditor(): void {
	const color = store.palette.colors.find(({ id }) => id === store.selected);
	editor.element.hidden = color === undefined;
	// The editor keeps the coordinates as entered unless it has to show another color.
	if (color) {
		if (color.id !== shown || color.color !== editor.color)
			editor.show(color.color);
		editor.setName(color.name);
	}
	shown = color?.id;
}

function render(): void {
	const owner =
		panels.find(({ element }) => element.contains(document.activeElement)) ??
		palettePanel;
	const index = owner.focusedIndex();
	keepFocus(
		() => {
			renderEditor();
			for (const panel of panels) panel.render();
		},
		() => owner.focus(index),
	);
}

store.subscribe(render);
const [first, ...others] = panels.map(({ element }) => element);
app.append(notice, first ?? "", editor.element, ...others);
render();
