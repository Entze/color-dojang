// SPDX-License-Identifier: AGPL-3.0-or-later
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
		const loaded = prepare(html.area.value, css.area.value);
		onLoad(loaded);
		const { blocked } = loaded;
		news.textContent =
			blocked.length === 0
				? "The specimen is shown below. Nothing had to be blocked."
				: `The specimen is shown below. Blocked: ${blocked.join(", ")}. Scripts never run, and nothing is loaded from other servers.`;
	}

	function field(label: string, accept: string) {
		const area = el("textarea", {
			id: uniqueId("source"),
			rows: 8,
			spellcheck: false,
		});
		const file = el("input", { type: "file", id: uniqueId("file"), accept });
		file.addEventListener("change", async () => {
			const chosen = file.files?.[0];
			if (!chosen) return;
			try {
				area.value = await chosen.text();
				load();
			} catch {
				news.textContent = `${chosen.name} cannot be read.`;
			}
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
