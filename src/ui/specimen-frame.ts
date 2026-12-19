// SPDX-License-Identifier: AGPL-3.0-or-later
import { el } from "./dom.ts";

/**
 * Whether the simulation has to be applied to the iframe. Firefox ignores an SVG
 * filter on the root element of a page, and the other engines ignore it on an
 * isolated iframe. See adr/0008.
 */
export const FILTERS_FRAME = CSS.supports("-moz-appearance", "none");

export interface SpecimenFrame {
	readonly element: HTMLElement;
	/** Shows a document that was made by `buildDocument`. */
	show(title: string, html: string): void;
}

/**
 * Shows documents in an isolated frame. Every document gets a frame of its own,
 * which replaces the visible one as soon as it has loaded. Loading it into the
 * same frame would flicker and add an entry to the history of the browser. The
 * filter is applied to the frame as a whole.
 */
export function createSpecimenFrame(filter = ""): SpecimenFrame {
	const element = el("div", { className: "stage" });
	let visible: HTMLIFrameElement | undefined;
	let title = "";
	let wanted = "";
	let loading: string | undefined;

	function load(html: string): void {
		loading = html;
		const frame = el("iframe", { title, tabIndex: -1 });
		// Empty on purpose: every permission is denied. See adr/0005.
		frame.setAttribute("sandbox", "");
		frame.setAttribute("aria-hidden", "true");
		frame.style.filter = filter;
		frame.srcdoc = html;
		let loaded = false;
		frame.addEventListener("load", () => {
			if (loaded) {
				// A click on a link leads to an empty page, because the policy of the
				// application blocks it. Show the specimen again.
				if (frame === visible && loading === undefined) load(wanted);
				return;
			}
			loaded = true;
			loading = undefined;
			const focused = visible && document.activeElement === visible;
			visible?.remove();
			visible = frame;
			frame.title = title;
			frame.removeAttribute("aria-hidden");
			frame.removeAttribute("tabindex");
			if (focused) frame.focus();
			// Changes that came in the meantime are shown at once.
			if (wanted !== html) load(wanted);
		});
		element.append(frame);
	}

	return {
		element,
		show(newTitle, html) {
			title = newTitle;
			if (visible) visible.title = title;
			if (html === wanted) return;
			wanted = html;
			if (loading === undefined) load(html);
		},
	};
}
