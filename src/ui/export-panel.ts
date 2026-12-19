// SPDX-License-Identifier: AGPL-3.0-or-later
import { SCHEMAS, type SchemaId } from "../color/schema.ts";
import {
	exportPalette,
	FORMATS,
	type FormatId,
	fileName,
} from "../export/export.ts";
import type { Store } from "../palette/store.ts";
import { button, el, type Panel, uniqueId } from "./dom.ts";

/** Shows the palette in a format for other programs, to copy or to download. */
export function createExportPanel(store: Store): Panel {
	const heading = el("h2", { id: uniqueId("export") }, "Export");
	const format = el("select", { id: uniqueId("format") });
	for (const [id, { label }] of Object.entries(FORMATS))
		format.append(new Option(label, id));
	const schema = el("select", { id: uniqueId("schema") });
	for (const { id, label } of Object.values(SCHEMAS))
		schema.append(new Option(label, id));
	const output = el("textarea", {
		id: uniqueId("output"),
		readOnly: true,
		rows: 9,
		spellcheck: false,
	});
	const news = el("p", { className: "message" });
	news.setAttribute("aria-live", "polite");

	const copy = button("Copy", async () => {
		try {
			await navigator.clipboard.writeText(output.value);
			news.textContent = "Copied to the clipboard.";
		} catch {
			output.focus();
			output.select();
			news.textContent =
				"The browser does not allow access to the clipboard. The text is selected, so you can copy it yourself.";
		}
	});
	const download = button("Download", () => {
		const id = format.value as FormatId;
		const blob = new Blob([output.value], { type: FORMATS[id].type });
		const url = URL.createObjectURL(blob);
		const name = fileName(store.palette.title, id);
		el("a", { href: url, download: name }).click();
		// The browser has started to read the address by the next task.
		setTimeout(() => URL.revokeObjectURL(url));
		news.textContent = `Downloaded as ${name}.`;
	});

	function render(): void {
		const text = exportPalette(
			store.palette,
			format.value as FormatId,
			schema.value as SchemaId,
		);
		if (output.value === text) return;
		output.value = text;
		news.textContent = "";
	}
	format.addEventListener("change", render);
	schema.addEventListener("change", render);

	const field = (label: string, control: HTMLElement) =>
		el(
			"div",
			{ className: "field" },
			el("label", { htmlFor: control.id }, label),
			control,
		);
	const element = el(
		"section",
		{ className: "panel wide export" },
		heading,
		field("Format", format),
		field("Coordinates", schema),
		el("label", { htmlFor: output.id }, "Result"),
		output,
		el("div", { className: "actions" }, copy, download),
		news,
	);
	element.setAttribute("aria-labelledby", heading.id);
	return {
		element,
		render,
		focusedIndex: () => -1,
		focus: () => format.focus(),
	};
}
