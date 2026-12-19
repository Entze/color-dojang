// SPDX-License-Identifier: AGPL-3.0-or-later
import { EXAMPLE, recolor } from "./palette/palette.ts";
import { Store } from "./palette/store.ts";
import { createColorEditor } from "./ui/color-editor.ts";
import { keepFocus } from "./ui/dom.ts";
import { createPalettePanel } from "./ui/palette-panel.ts";

const app = document.querySelector("#app");
if (!app) throw new Error("the page has no #app element");

const store = new Store(EXAMPLE, "c3");
let shown: string | undefined;

const panel = createPalettePanel(store);
const editor = createColorEditor("#2f6f5e", (color) => {
	if (store.selected)
		store.change(recolor(store.palette, store.selected, color), store.selected);
});
// The steps of one drag, or of one visit with the keyboard, are undone together.
// The change event is of no use here: it fires for every key that moves a slider.
for (const type of ["pointerdown", "focusout"])
	editor.element.addEventListener(type, () => store.seal());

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
	const index = panel.focusedIndex();
	keepFocus(
		() => {
			renderEditor();
			panel.render();
		},
		() => panel.focus(index),
	);
}

store.subscribe(render);
app.append(panel.element, editor.element);
render();
