// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Builds the document that a specimen is shown in. It is meant for an iframe
 * with an empty `sandbox` attribute, which rules out scripts. The policy below
 * rules out requests, except that `<link rel=preconnect>` ignores it. Link
 * elements are therefore renamed, and so are iframes, whose `srcdoc` could hide
 * one. Only the policy of the embedding page (`frame-src 'none'`) can stop
 * links that are clicked. See adr/0005.
 */
import { CVD_MATRICES, type Vision } from "../color/metrics.ts";
import type { Hex } from "../color/schema.ts";
import type { Palette } from "../palette/palette.ts";
import { type Role, readableOn } from "./roles.ts";

const POLICY =
	"default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; form-action 'none'; base-uri 'none'";

export type Deficiency = Exclude<Vision, "normal">;

function filterAddress(space: "linearRGB" | "sRGB", steps: string): string {
	const svg = `<svg xmlns="http://www.w3.org/2000/svg"><filter id="f" x="0" y="0" width="1" height="1" color-interpolation-filters="${space}">${steps}</filter></svg>`;
	const encoded = encodeURIComponent(svg).replaceAll("'", "%27");
	return `url('data:image/svg+xml,${encoded}#f')`;
}

function matrixStep(vision: Deficiency): string {
	const values = CVD_MATRICES[vision]
		.map((row) => `${row.join(" ")} 0 0`)
		.concat("0 0 0 1 0")
		.join(" ");
	return `<feColorMatrix type="matrix" values="${values}"/>`;
}

/** The address of an SVG filter that simulates a vision, for the CSS property `filter`. */
export function simulationFilter(vision: Deficiency): string {
	return filterAddress("linearRGB", matrixStep(vision));
}

/** Linear light is multiplied by one of these for dark colors, so that 8 bits are enough. */
const DARK_SCALES = [4, 16];

const toLinear = (value: number) =>
	value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
const fromLinear = (light: number) =>
	light <= 0.0031308 ? light * 12.92 : 1.055 * light ** (1 / 2.4) - 0.055;

/** A table with the result of a function for each of the 256 values of a channel. */
function tableStep(
	channels: string,
	calculate: (value: number) => number,
): string {
	const values = Array.from({ length: 256 }, (_, i) =>
		Number(Math.min(1, calculate(i / 255)).toFixed(4)),
	).join(" ");
	return [...channels]
		.map((c) => `<feFunc${c} type="discrete" tableValues="${values}"/>`)
		.join("");
}

/**
 * Like `simulationFilter`, but precise in engines that calculate linear light
 * with 8 bits per channel. Dark colors are calculated again with more light, and
 * that result covers the others wherever no channel is cut off by it. The
 * filter puts the white of the frame under the page first, because translucent
 * results would add up.
 * See adr/0009.
 */
export function preciseSimulationFilter(vision: Deficiency): string {
	const simulated = (scale: number, result: string) =>
		`<feComponentTransfer in="source">${tableStep("RGB", (value) => scale * toLinear(value))}</feComponentTransfer>${matrixStep(vision)}<feComponentTransfer result="${result}">${tableStep("RGB", (light) => fromLinear(light / scale))}</feComponentTransfer>`;
	// The matrix can make a channel brighter than all channels were before.
	const gain = Math.max(
		...CVD_MATRICES[vision].map((row) =>
			row.reduce((sum, factor) => sum + Math.max(0, factor), 0),
		),
	);
	const covering = DARK_SCALES.map((scale) => {
		// 1 where the channel is cut off, before or after the matrix. The pixel is
		// transparent if that is true for any of its channels.
		const isCut = tableStep("RGB", (value) =>
			scale * gain * toLinear(value) > 1 ? 1 : 0,
		);
		return `${simulated(scale, "scaled")}<feComponentTransfer in="source">${isCut}</feComponentTransfer><feColorMatrix type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -1 -1 -1 0 1" result="mask"/><feComposite in="scaled" in2="mask" operator="in"/><feComposite in2="total" operator="over" result="total"/>`;
	});
	const source =
		'<feFlood flood-color="#fff"/><feComposite in="SourceGraphic" operator="over" result="source"/>';
	return filterAddress(
		"sRGB",
		`${source}${simulated(1, "total")}${covering.join("")}`,
	);
}

/** The name of the custom property for a color, such as `--accent-2` for “Accent 2”. */
export function propertyName(name: string): string {
	const slug = name
		.normalize("NFC")
		.trim()
		.toLowerCase()
		.replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
		.replace(/^-|-$/g, "");
	return `--${slug || "color"}`;
}

/** Custom properties for all colors. Names that lead to the same property get a number. */
export function paletteProperties({ colors }: Palette): Map<string, Hex> {
	const properties = new Map<string, Hex>();
	for (const { name, color } of colors) {
		const base = propertyName(name);
		let property = base;
		for (let i = 2; properties.has(property); i++) property = `${base}-${i}`;
		properties.set(property, color);
	}
	return properties;
}

/** Custom properties for the roles and for text on top of them. */
export function roleProperties(roles: Record<Role, Hex>): Map<string, Hex> {
	const properties = new Map<string, Hex>();
	for (const [role, color] of Object.entries(roles) as [Role, Hex][]) {
		properties.set(`--role-${role}`, color);
		properties.set(`--role-on-${role}`, readableOn(color, roles));
	}
	return properties;
}

export interface Content {
	readonly html: string;
	readonly css: string;
	/** The declarations in the `style` attribute of the html element. */
	readonly rootStyle?: string;
	/** The language of the page. */
	readonly lang?: string;
}

function escapeAttribute(text: string): string {
	return text
		.replaceAll("&", "&amp;")
		.replaceAll('"', "&quot;")
		.replaceAll("<", "&lt;");
}

export function buildDocument(
	{ html, css, rootStyle = "", lang = "" }: Content,
	properties: ReadonlyMap<string, Hex>,
	simulation = "",
): string {
	const variables = [...properties]
		.map(([name, value]) => `${name}:${value}`)
		.join(";");
	// On the root element, so that the filter covers the whole page, which has to
	// fill the frame for that. Inline and important, so that the style sheet
	// cannot turn it off by accident. See adr/0009 for the engine that needs the
	// filter in another place.
	const filter = simulation && `filter:${simulation}!important`;
	// Otherwise the sheet could end the style element early.
	const sheet = css.replace(/<\/(?=style)/gi, "<\\/");
	// Links open a new window unless they name another target, and the sandbox
	// blocks that. A blocked page in the frame would add an entry to the history.
	// Chromium does not apply this to links in SVG images.
	const body = html.replace(/<(link|iframe)(?=[\s/>])/gi, "<removed-$1");
	return `<!doctype html><html lang="${escapeAttribute(lang || "en")}" style="${escapeAttribute([filter, rootStyle].filter(Boolean).join(";"))}"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${POLICY}"><meta http-equiv="x-dns-prefetch-control" content="off"><base target="_blank"><meta name="viewport" content="width=device-width"><style>:root{min-height:100vh;forced-color-adjust:none;${variables}}</style><style>${sheet}</style></head><body>${body}</body></html>`;
}
