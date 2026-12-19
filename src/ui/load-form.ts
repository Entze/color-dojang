// SPDX-License-Identifier: AGPL-3.0-or-later
import { decode } from "../specimen/decode.ts";
import { type Loaded, prepare } from "../specimen/load.ts";
import { button, el, uniqueId } from "./dom.ts";

/** Lets the user enter or open an HTML snippet and a CSS sheet. */
export function createLoadForm(onLoad: (loaded: Loaded) => void): {
	element: HTMLElement;
	/** Lists the custom properties that a sheet can use. */
	showProperties(names: readonly string[]): void;
} {
	const news = el("p", { className: "message" });
	news.setAttribute("aria-live", "polite");
	const properties = el("p");

	function load(): void {
		news.textContent = "";
		const loaded = prepare(html.area.value, css.area.value);
		onLoad(loaded);
		const { blocked } = loaded;
		news.textContent =
			blocked.length === 0
				? "The specimen is shown below. Nothing was found that had to be blocked."
				: `The specimen is shown below. Blocked: ${blocked.join(", ")}. Scripts never run, and nothing is loaded from other servers.`;
	}

	function field(label: string, accept: string) {
		const area = el("textarea", {
			id: uniqueId("source"),
			rows: 8,
			spellcheck: false,
		});
		// The undo of the browser is no help here: Safari restores nothing, and
		// Chromium needs quadratic time in the number of lines to make it possible.
		// The texts change places, so that neither of them is ever lost.
		let previous = "";
		const back = button(`Bring back the previous ${label}`, () => {
			[previous, area.value] = [area.value, previous];
			load();
		});
		back.hidden = true;
		const file = el("input", { type: "file", id: uniqueId("file"), accept });
		// Otherwise, opening the same file again after a change would do nothing.
		file.addEventListener("click", () => {
			file.value = "";
		});
		file.addEventListener("change", async () => {
			const chosen = file.files?.[0];
			if (!chosen) return;
			let text: string;
			try {
				text = decode(new Uint8Array(await chosen.arrayBuffer()));
			} catch {
				news.textContent = `${chosen.name} cannot be read.`;
				return;
			}
			const replaced = area.value;
			area.value = text;
			// Compared afterwards, because the field changes the ends of lines.
			if (replaced.trim() !== "" && replaced !== area.value) {
				previous = replaced;
				back.hidden = false;
			}
			load();
		});
		return {
			area,
			element: el(
				"div",
				{},
				el("label", { htmlFor: area.id }, label),
				area,
				el("label", { htmlFor: file.id }, `Open a file for ${label}`),
				file,
				back,
			),
		};
	}
	const html = field("HTML", ".html,.htm,text/html");
	const css = field("CSS", ".css,text/css");

	return {
		element: el(
			"details",
			{},
			el("summary", {}, "Load your own HTML and CSS"),
			el("div", { className: "sources" }, html.element, css.element),
			properties,
			el("div", { className: "actions" }, button("Show as specimen", load)),
			news,
		),
		showProperties(names) {
			const text = `Your CSS can use the palette: ${names.map((name) => `var(${name})`).join(", ")}`;
			if (properties.textContent !== text) properties.textContent = text;
		},
	};
}
