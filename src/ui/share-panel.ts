// SPDX-License-Identifier: AGPL-3.0-or-later
import { toLink } from "../palette/link.ts";
import { isReadable } from "../palette/serialize.ts";
import type { Store } from "../palette/store.ts";
import { copyText } from "./clipboard.ts";
import { button, el, type Panel, uniqueId } from "./dom.ts";

/** Shows a link that contains the palette. */
export function createSharePanel(store: Store): Panel {
	const heading = el("h2", { id: uniqueId("share"), tabIndex: -1 }, "Share");
	const link = el("input", {
		type: "text",
		id: uniqueId("link"),
		readOnly: true,
	});
	const news = el("p", { className: "message" });
	news.setAttribute("aria-live", "polite");
	const copy = button("Copy link", async () => {
		news.textContent = await copyText(link);
	});
	const tooLarge = el(
		"p",
		{},
		"This palette is too large for a link. It can have up to 200 colors, 100 groups and 1000 requirements, and a single group up to 100 colors.",
	);
	const field = el(
		"div",
		{ className: "field" },
		el("label", { htmlFor: link.id }, "Link to this palette"),
		link,
	);
	const element = el(
		"section",
		{ className: "panel wide" },
		heading,
		el(
			"p",
			{},
			"Everyone who has the link can open a copy of the palette. The palette is part of the link and is not stored on a server, so later changes need a new link.",
		),
		field,
		tooLarge,
		el("div", { className: "actions" }, copy),
		news,
	);
	element.setAttribute("aria-labelledby", heading.id);
	return {
		element,
		render() {
			const readable = isReadable(store.palette);
			tooLarge.hidden = readable;
			field.hidden = !readable;
			copy.hidden = !readable;
			if (!readable) return;
			const text = toLink(store.palette, location.href);
			if (link.value === text) return;
			link.value = text;
			link.defaultValue = text;
			news.textContent = "";
		},
		focusedIndex: () => -1,
		focus: () => (copy.hidden ? heading : copy).focus(),
	};
}
