// SPDX-License-Identifier: AGPL-3.0-or-later
import { History } from "./palette/history.ts";
import { EXAMPLE, recolor } from "./palette/palette.ts";
import { createColorEditor } from "./ui/color-editor.ts";
import { createPalettePanel } from "./ui/palette-panel.ts";

const app = document.querySelector("#app");
if (!app) throw new Error("the page has no #app element");

const history = new History(EXAMPLE);
let selected: string | undefined = "c3";
let shown: string | undefined;

const panel = createPalettePanel(history, {
	get: () => selected,
	set: (id) => {
		selected = id;
		render();
	},
});
const editor = createColorEditor("#2f6f5e", (color) => {
	if (selected)
		history.update(recolor(history.state, selected, color), selected);
});
// Fires when a drag ends or a field is left.
editor.element.addEventListener("change", () => history.seal());

function render(): void {
	const { colors } = history.state;
	const color = colors.find(({ id }) => id === selected) ?? colors[0];
	selected = color?.id;
	editor.element.hidden = color === undefined;
	// The editor keeps the coordinates as entered unless it has to show another color.
	if (color) {
		if (color.id !== shown || color.color !== editor.color)
			editor.show(color.color);
		editor.setName(color.name);
	}
	shown = color?.id;
	panel.render();
}

history.subscribe(render);
app.append(panel.element, editor.element);
render();
