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
import { createNavigation } from "./ui/navigation.ts";
import { createNextColorPanel } from "./ui/next-color-panel.ts";
import { createPalettePanel } from "./ui/palette-panel.ts";
import { createSharePanel } from "./ui/share-panel.ts";
import { createSpecimenPanel } from "./ui/specimen-panel.ts";

const app = document.querySelector("#app");
if (!app) throw new Error("the page has no #app element");

const notice = el("p", { className: "notice" });
notice.setAttribute("role", "status");
/** The palette that the notice and the address are about. */
let linked: Palette | undefined;
let opening = false;
/** What the notice says, or will say as soon as the start is over. */
let news = "";

/** Reads the palette in the address, if there is one, and says what to tell the user. */
function readAddress(): { palette?: Palette; news: string } {
	const found = readLink(location.hash, newKey());
	if (found === "none") return { news: "" };
	if (found === "damaged")
		return {
			news: "The palette in this link cannot be read. The link may be incomplete, or it was made with a newer version of color-dojang. Ask for a new link.",
		};
	const title = found.title.trim() || "Untitled";
	return { palette: found, news: `${title} was opened from a link.` };
}

const start = readAddress();
const store = start.palette
	? new Store(start.palette)
	: new Store({ ...EXAMPLE, key: newKey() }, "c3");
// The user followed another link in the same tab. Undo leads back.
window.addEventListener("hashchange", () => {
	const { palette, news: found } = readAddress();
	opening = true;
	// An unfinished edit belongs to the palette that is still open.
	if (document.activeElement instanceof HTMLElement)
		document.activeElement.blur();
	if (palette) store.change(palette);
	opening = false;
	linked = store.palette;
	news = found;
	notice.textContent = news;
});

/** Removes the notice and the link as soon as they no longer describe the palette. */
function forgetLink(): void {
	if (opening || store.palette === linked) return;
	linked = store.palette;
	news = "";
	notice.textContent = news;
	if (readLink(location.hash, "") !== "none")
		history.replaceState(null, "", location.pathname + location.search);
}
let shown: string | undefined;

const palettePanel = createPalettePanel(store);
// In the order in which a palette is made.
const parts = [
	["Palette", palettePanel],
	["Next color", createNextColorPanel(store)],
	["Contrast", createContrastPanel(store)],
	["Groups", createGroupsPanel(store)],
	["Trial", createSpecimenPanel(store)],
	[
		"Saved palettes",
		createLibraryPanel(store, new Library(() => localStorage)),
	],
	["Export", createExportPanel(store)],
	["Share", createSharePanel(store)],
] as const;
const panels = parts.map(([, panel]) => panel);
const navigation = createNavigation(
	parts.map(([label, { element }]) => [label, element]),
);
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
store.subscribe(forgetLink);
const [first, ...others] = panels.map(({ element }) => element);
app.before(navigation);
app.append(notice, first ?? "", editor.element, ...others);
render();
linked = store.palette;
news = start.news;
// Screen readers announce changes of an element that they already know. The news
// may be different by then, for example if another link was followed.
requestAnimationFrame(() =>
	requestAnimationFrame(() => {
		if (notice.textContent !== news) notice.textContent = news;
	}),
);
