// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Prepares HTML and CSS that a user loads. The isolation described in adr/0005
 * keeps them from doing harm. This module removes what the isolation would block
 * anyway, so that the user can be told, and addresses that a browser might
 * connect to while the user presses a link.
 */
import { findInCss, findInSrcset, isInline, isScript } from "./addresses.ts";
import type { Content } from "./document.ts";

export interface Loaded extends Content {
	/** What was blocked, in words, such as “2 scripts”. */
	readonly blocked: readonly string[];
}

const FRAMES = "iframe, frame, object, embed, portal";
const MEDIA = "video, audio, track, video > source, audio > source";
/** Kinds of links that make a browser connect or load something. */
const LOADING =
	/\b(stylesheet|preload|modulepreload|prefetch|prerender|preconnect|dns-prefetch|icon|apple-touch-icon|mask-icon|manifest)\b/i;
/** Attributes of SVG elements that take the same values as CSS properties. */
const PRESENTATION =
	/^(fill|stroke|filter|mask|clip-path|cursor|marker|marker-start|marker-mid|marker-end)$/;

class Counter {
	scripts = 0;
	external = 0;
	media = 0;
	frames = 0;
	forms = 0;

	css(text: string): void {
		// The policy does not allow data addresses for style sheets.
		this.external += findInCss(text).filter(
			({ address, isImport }) => isImport || !isInline(address),
		).length;
	}

	describe(): string[] {
		const entries: [number, string, string][] = [
			[this.scripts, "script", "scripts"],
			[this.external, "external resource", "external resources"],
			[this.media, "video or sound", "videos or sounds"],
			[this.frames, "embedded page", "embedded pages"],
			[this.forms, "form address", "form addresses"],
		];
		return entries.flatMap(([count, one, many]) =>
			count === 0 ? [] : [`${count} ${count === 1 ? one : many}`],
		);
	}
}

/** Removes elements that the isolation blocks as a whole. */
function cleanElement(element: Element, counter: Counter): boolean {
	const name = element.localName;
	if (name === "script") counter.scripts += 1;
	else if (element.matches(FRAMES)) counter.frames += 1;
	else if (name === "link") {
		const rel = element.getAttribute("rel") ?? "";
		const href = element.getAttribute("href") ?? "";
		const images = findInSrcset(element.getAttribute("imagesrcset") ?? "");
		// The policy does not allow data addresses for style sheets.
		const isBlocked =
			![href, ...images].every(isInline) ||
			(/\bstylesheet\b/i.test(rel) && href.trim() !== "");
		if (LOADING.test(rel) && isBlocked) counter.external += 1;
	} else if (name === "meta" && element.hasAttribute("http-equiv")) {
		if (element.getAttribute("http-equiv")?.toLowerCase() === "refresh")
			counter.external += 1;
	} else if (
		element instanceof SVGAnimationElement &&
		/^(xlink:)?href$/i.test(element.getAttribute("attributeName")?.trim() ?? "")
	) {
		// It would give a link another address after this module has seen it.
		const addresses = ["from", "to", "by", "values"].flatMap(
			(attribute) => element.getAttribute(attribute)?.split(";") ?? [],
		);
		if (addresses.some(isScript)) counter.scripts += 1;
		else if (
			!(element.parentElement instanceof SVGAElement) &&
			!addresses.every(isInline)
		)
			counter.external += 1;
	} else if (name !== "base") return false;
	element.remove();
	return true;
}

function cleanAttribute(
	element: Element,
	{ name, value }: Attr,
	counter: Counter,
): void {
	const local = name.toLowerCase().replace(/^xlink:/, "");
	const remove = () => element.removeAttribute(name);
	if (/^on[a-z]+$/.test(local) && local in element) {
		counter.scripts += 1;
		remove();
	} else if (local === "style" || PRESENTATION.test(local)) {
		counter.css(value);
	} else if (
		element instanceof SVGAnimationElement &&
		/^(from|to|by|values)$/.test(local)
	) {
		counter.css(value);
	} else if (local === "ping" || local === "target") {
		// Links without a target open a window, which the sandbox blocks.
		remove();
	} else if (local === "srcset") {
		const external = findInSrcset(value).filter((a) => !isInline(a));
		counter.external += external.length;
		if (external.length > 0) remove();
	} else if (/^(href|src|action|formaction|poster|background)$/.test(local)) {
		if (isScript(value)) {
			counter.scripts += 1;
			remove();
		} else if (local === "src" && element.matches(MEDIA)) {
			// The policy does not even allow data addresses for them.
			counter.media += 1;
			remove();
		} else if (local === "href" && element instanceof SVGAElement) {
			// Links in SVG images ignore the default target in Chromium.
			remove();
		} else if (!isInline(value)) {
			if (element.matches("a, area")) element.setAttribute(name, "#");
			else {
				if (local.endsWith("action")) counter.forms += 1;
				else counter.external += 1;
				remove();
			}
		}
	}
}

/**
 * Cleans a form. Its controls hide its properties if they have the same name,
 * such as `<input name="attributes">`. A copy without controls has none of them.
 */
function cleanForm(form: HTMLFormElement, counter: Counter): void {
	const copy = Node.prototype.cloneNode.call(form, false) as HTMLFormElement;
	for (const attribute of [...copy.attributes]) {
		cleanAttribute(copy, attribute, counter);
		if (!copy.hasAttribute(attribute.name))
			Element.prototype.removeAttribute.call(form, attribute.name);
	}
}

/** Cleans an element or a template with everything in it. */
function clean(root: Element | DocumentFragment, counter: Counter): void {
	const elements = [...root.querySelectorAll("*")];
	if (root instanceof Element) elements.unshift(root);
	for (const element of elements) {
		if (element instanceof HTMLFormElement) {
			if (root.contains(element)) cleanForm(element, counter);
			continue;
		}
		// Its ancestor may have been removed in the meantime.
		if (!root.contains(element) || cleanElement(element, counter)) continue;
		if (element.localName === "style") counter.css(element.textContent ?? "");
		// A template can become a shadow tree, which is as alive as the rest. Any
		// other template is cleaned as well, but nothing in it would be loaded.
		if (element instanceof HTMLTemplateElement)
			clean(
				element.content,
				element.hasAttribute("shadowrootmode") ? counter : new Counter(),
			);
		for (const attribute of [...element.attributes])
			cleanAttribute(element, attribute, counter);
	}
}

export function prepare(html: string, css: string): Loaded {
	// A parsed document runs no scripts and loads nothing.
	const page = new DOMParser().parseFromString(html, "text/html");
	const counter = new Counter();
	counter.css(css);
	// Elements hide the properties of the document if they have the same name, such
	// as `<img name="body">`.
	const root = Document.prototype.querySelector.call(
		page,
		"html",
	) as HTMLHtmlElement;
	clean(root, counter);
	const head = root.querySelector(":scope > head");
	const body = root.querySelector(
		":scope > body, :scope > frameset",
	) as HTMLElement;

	// The simulation needs this property, and nothing may replace it.
	root.style.removeProperty("filter");
	if (root.style.getPropertyPriority("all") === "important")
		root.style.removeProperty("all");
	const rootStyle = root.style.cssText;
	const lang = root.lang;
	root.removeAttribute("style");
	root.removeAttribute("lang");
	// Further html and body tags add their attributes to the existing elements.
	const tag = (element: Element) =>
		(element.cloneNode(false) as Element).outerHTML.replace(/<\/\w+>$/, "");
	const styles = [...(head?.querySelectorAll("style") ?? [])].map(
		(style) => style.outerHTML,
	);
	return {
		html: `${tag(root)}${tag(body)}${styles.join("")}${body.innerHTML}`,
		css,
		rootStyle,
		lang,
		blocked: counter.describe(),
	};
}
