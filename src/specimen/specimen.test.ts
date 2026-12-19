// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { EXAMPLE, type Palette } from "../palette/palette.ts";
import {
	buildDocument,
	paletteProperties,
	propertyName,
	roleProperties,
	simulationFilter,
} from "./document.ts";
import { readableOn, resolveRoles } from "./roles.ts";
import { SPECIMENS } from "./specimens.ts";

const named = (...names: string[]): Palette => ({
	...EXAMPLE,
	colors: names.map((name, i) => ({ id: `c${i}`, name, color: "#123456" })),
});

describe("roles", () => {
	it("prefers the assignment, then the name, then the position", () => {
		const roles = resolveRoles(EXAMPLE, { primary: "c4" });
		expect(roles.primary).toBe("#c8553d");
		expect(roles.text).toBe("#1f2a2e");
	});

	it("never leaves text invisible unless the user assigned it so", () => {
		const palettes = [
			[],
			...EXAMPLE.colors.map(({ id }) =>
				EXAMPLE.colors.filter((c) => c.id !== id),
			),
			...EXAMPLE.colors.map((color) => [color]),
			named("a", "b").colors.slice(0, 1),
		];
		for (const colors of palettes) {
			const roles = resolveRoles({ ...EXAMPLE, colors });
			expect(roles.text).not.toBe(roles.background);
		}
	});

	it("keeps text readable when its color is assigned to the background", () => {
		const dark = resolveRoles(EXAMPLE, { background: "c2" });
		expect([dark.background, dark.text]).toEqual(["#1f2a2e", "#f7f5f0"]);
		const light = resolveRoles(EXAMPLE, { text: "c1" });
		expect(light.background).not.toBe(light.text);
	});

	it("fills roles with colors that have none yet", () => {
		const colors = EXAMPLE.colors.map((color) =>
			color.name === "background" ? { ...color, name: "paper" } : color,
		);
		expect(resolveRoles({ ...EXAMPLE, colors }).background).toBe("#f7f5f0");
	});

	it("picks the text that is easier to read", () => {
		const roles = resolveRoles(EXAMPLE);
		expect(readableOn(roles.primary, roles)).toBe(roles.background);
		expect(readableOn(roles.highlight, roles)).toBe(roles.text);
	});
});

describe("custom properties", () => {
	it.each([
		["Accent 2", "--accent-2"],
		["  Größe/hell ", "--größe-hell"],
		["色", "--色"],
		["हिन्दी", "--हिन्दी"],
		["gru\u0308n", "--gr\u00fcn"],
		["a;}body{x:y", "--a-body-x-y"],
		["✦", "--color"],
	])("names %j %s", (name, expected) => {
		expect(propertyName(name)).toBe(expected);
	});

	it("keeps colors apart whose names lead to the same property", () => {
		const properties = paletteProperties(named("a b", "a-b", "a b 2"));
		expect([...properties.keys()]).toEqual(["--a-b", "--a-b-2", "--a-b-2-2"]);
	});
});

describe("buildDocument", () => {
	it("simulates a vision only if it gets a filter", () => {
		const content = { html: "<p>Hi</p>", css: "" };
		expect(buildDocument(content, new Map())).not.toContain("filter:");
		expect(
			buildDocument(content, new Map(), simulationFilter("deutan")),
		).toContain("filter:url");
	});

	it("opens links in a new window, which the sandbox blocks", () => {
		const html = buildDocument({ html: "", css: "" }, new Map());
		expect(html.indexOf('<base target="_blank">')).toBeGreaterThan(0);
	});

	it("removes nested frames, which can hide link elements", () => {
		const html = `<IFRAME srcdoc="&lt;link rel=preconnect href='//a.example'&gt;"></IFRAME>`;
		expect(buildDocument({ html, css: "" }, new Map())).not.toMatch(
			/<iframe\b/i,
		);
	});

	it("removes link elements, which can connect to servers", () => {
		const html = `<LINK rel=preconnect href="//a.example"><link/rel=icon><p>`;
		expect(buildDocument({ html, css: "" }, new Map())).not.toMatch(/<link\b/i);
	});

	it("keeps the style and the language of the root element", () => {
		const content = {
			html: "",
			css: "",
			rootStyle: 'font-family: "a<b"',
			lang: "de",
		};
		const html = buildDocument(content, new Map(), simulationFilter("protan"));
		expect(html).toContain('<html lang="de" style="filter:url(');
		expect(html).toContain(';font-family: &quot;a&lt;b&quot;">');
		expect(buildDocument({ html: "", css: "" }, new Map())).toContain(
			'<html lang="en" style="">',
		);
	});

	it("does not let the sheet leave its element", () => {
		const css = "</style><script>alert(1)</script>";
		const html = buildDocument({ html: "", css }, new Map());
		expect(html.match(/<\/style>/g)).toHaveLength(2);
		expect(html).toContain("<\\/style><script>");
	});
});

describe("specimens", () => {
	it("cover the required widgets and at least three sites", () => {
		const ids = SPECIMENS.map(({ id }) => id);
		expect(new Set(ids).size).toBe(ids.length);
		for (const id of [
			"buttons",
			"form",
			"alerts",
			"navigation",
			"table",
			"chart",
		])
			expect(ids).toContain(id);
		expect(
			SPECIMENS.filter(({ kind }) => kind === "site").length,
		).toBeGreaterThanOrEqual(3);
	});

	it("use only properties that exist, and no colors of their own", () => {
		const known = roleProperties(resolveRoles(EXAMPLE));
		for (const { id, html, css } of SPECIMENS) {
			for (const [, name] of `${html}${css}`.matchAll(/var\((--role-[\w-]+)/g))
				expect(known.has(name ?? ""), `${id} uses ${name}`).toBe(true);
			expect(`${html}${css}`, id).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
		}
	});
});
