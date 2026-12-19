// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Prepares HTML and CSS that a user loads. The isolation described in adr/0005
 * keeps them from doing harm. This module removes what the isolation would block
 * anyway, so that the user can be told, and addresses that a browser might
 * connect to while the user presses a link.
 */
import type { Content } from "./document.ts";

export interface Loaded extends Content {
	/** What was blocked, in words, such as “2 scripts”. */
	readonly blocked: readonly string[];
}

const SCRIPTS = "script";
const FRAMES = "iframe, frame, object, embed, portal";
/** Attributes whose address a browser loads without the help of the user. */
const SOURCES = [
	"src",
	"srcset",
	"poster",
	"background",
	"data",
	"imagesrcset",
];

const isInline = (address: string) => /^\s*(data:|#|$)/i.test(address);
const isScriptAddress = (address: string) =>
	// Browsers ignore control characters and spaces in front of and inside of it.
	/^(javascript|vbscript):/i.test(address.replace(/[\p{Cc}\s]/gu, ""));

/** Finds addresses in CSS that a browser would load. */
function countExternal(css: string): number {
	const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
	const urls = [...text.matchAll(/url\(\s*(["']?)(.*?)\1\s*\)/gi)].filter(
		([, , address]) => !isInline(address ?? ""),
	);
	const imports = text.match(/@import\s+["']/gi) ?? [];
	return urls.length + imports.length;
}

function describe(count: number, one: string, many: string): string[] {
	return count === 0 ? [] : [`${count} ${count === 1 ? one : many}`];
}

export function prepare(html: string, css: string): Loaded {
	// A parsed document runs no scripts and loads nothing.
	const page = new DOMParser().parseFromString(html, "text/html");
	let scripts = 0;
	let external = countExternal(css);
	let frames = 0;
	let targets = 0;

	for (const element of page.querySelectorAll(SCRIPTS)) {
		element.remove();
		scripts += 1;
	}
	for (const element of page.querySelectorAll(FRAMES)) {
		element.remove();
		frames += 1;
	}
	for (const element of page.querySelectorAll("link, base, meta[http-equiv]")) {
		if (element.matches("link[href], meta[http-equiv=refresh i]"))
			external += 1;
		element.remove();
	}
	for (const style of page.querySelectorAll("style"))
		external += countExternal(style.textContent ?? "");

	for (const element of page.querySelectorAll("*")) {
		for (const { name, value } of [...element.attributes]) {
			const local = name.toLowerCase().replace(/^xlink:/, "");
			if (local.startsWith("on") || isScriptAddress(value)) {
				element.removeAttribute(name);
				scripts += 1;
			} else if (local === "style") {
				external += countExternal(value);
			} else if (SOURCES.includes(local) && !isInline(value)) {
				element.removeAttribute(name);
				external += 1;
			} else if (local === "ping" || local === "target") {
				// Links without a target open a window, which the sandbox blocks.
				element.removeAttribute(name);
			} else if (local === "action" || local === "formaction") {
				element.removeAttribute(name);
				targets += 1;
			} else if (local === "href" && element instanceof SVGAElement) {
				// Links in SVG images ignore the default target in Chromium.
				element.removeAttribute(name);
			} else if (local === "href" && !isInline(value)) {
				if (element.matches("a, area")) element.setAttribute(name, "#");
				else {
					element.removeAttribute(name);
					external += 1;
				}
			}
		}
	}

	// Further html and body tags add their attributes to the existing elements.
	const tag = (element: Element) =>
		(element.cloneNode(false) as Element).outerHTML.replace(/<\/\w+>$/, "");
	const styles = [...page.head.querySelectorAll("style")].map(
		(style) => style.outerHTML,
	);
	return {
		html: `${tag(page.documentElement).replace(/<head>.*$/, "")}${tag(page.body)}${styles.join("")}${page.body.innerHTML}`,
		css,
		blocked: [
			...describe(scripts, "script", "scripts"),
			...describe(external, "external resource", "external resources"),
			...describe(frames, "embedded page", "embedded pages"),
			...describe(targets, "form address", "form addresses"),
		],
	};
}
