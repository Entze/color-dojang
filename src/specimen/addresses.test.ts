// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { findInCss, findInSrcset, isInline, isScript } from "./addresses.ts";
import { decode } from "./decode.ts";

describe("findInCss", () => {
	it.each([
		["a{background:url(//a/b.png)}", ["//a/b.png"]],
		["a{background:url( '//a/b c.png' )}", ["//a/b c.png"]],
		["a{background:URL(//a)}", ["//a"]],
		["a{background:\\75 rl(//a)}", ["//a"]],
		["a{background:u\\72l(//a)}", ["//a"]],
		["a{background:url(\\2f/a\\)b)}", ["//a)b"]],
		["@import url(//a);@import '//b' screen;", ["//a", "//b"]],
		['@import"//a";', ["//a"]],
		['@import/**/"//a";', ["//a"]],
		["@import layer(x) '//not-an-address';", ["//not-an-address"]],
		["@font-face{src:local('x'),url(//a) format('woff2')}", ["//a"]],
		['a{background:image-set("//a" 1x, url(//b) 2x)}', ["//a", "//b"]],
		["a{background:-webkit-image-set(url('//a') 1x)}", ["//a"]],
		["a{background:linear-gradient(red,blue),url(#g)}", ["#g"]],
		["@namespace svg url(http://www.w3.org/2000/svg);b{c:url(//a)}", ["//a"]],
		["a::before{content:\"url(//a) @import '//b'\"}", []],
		["/* url(//a) */ a{color:red} /* unclosed url(//b)", []],
		["a{content:'unclosed\n} b{background:url(//a)}", ["//a"]],
		["a{background:url(//a", ["//a"]],
		["a{background:url('//a", ["//a"]],
		["\\", []],
		["", []],
	])("reads %j", (css, expected) => {
		expect(findInCss(css).map(({ address }) => address)).toEqual(expected);
	});

	it("reads long sheets with long comments quickly", () => {
		const css = `/*${"x".repeat(100_000)}*/${"a{b:c(d) 'e'}".repeat(50_000)}url(//a)`;
		expect(findInCss(css)).toEqual([{ address: "//a", isImport: false }]);
	});

	it("finds the end of a comment of any length", () => {
		for (const length of [0, 1, 4093, 4094, 4095, 4096, 4097])
			expect(findInCss(`/*${"x".repeat(length)}*/a{b:url(//a)}`)).toHaveLength(
				1,
			);
	});

	it("tells imports from other addresses", () => {
		const css = "@import url(data:,a);a{b:url(data:,b)}";
		expect(findInCss(css).map(({ isImport }) => isImport)).toEqual([
			true,
			false,
		]);
	});
});

describe("findInSrcset", () => {
	it.each([
		["a.png", ["a.png"]],
		["a.png 1x, b.png 2x", ["a.png", "b.png"]],
		["a.png, b.png 2x,", ["a.png", "b.png"]],
		[
			"data:image/png;base64,AA== 1x, //a 2x",
			["data:image/png;base64,AA==", "//a"],
		],
		["", []],
	])("reads %j", (srcset, expected) => {
		expect(findInSrcset(srcset)).toEqual(expected);
	});
});

describe("addresses", () => {
	it("tells scripts and inline data from others", () => {
		expect(isScript(" java\nscript:1")).toBe(true);
		expect(isScript("https://a.example/javascript:")).toBe(false);
		expect([" DATA:,x", "#a", ""].every(isInline)).toBe(true);
		expect(isInline("a.png")).toBe(false);
	});
});

describe("decode", () => {
	it("reads wrong bytes and impossible names as browsers do", () => {
		const utf8 = (text: string) => [...Buffer.from(text, "utf8")];
		const named = '<meta charset="utf-8">ö';
		expect(decode(new Uint8Array([...utf8(named), 0xff]))).toBe(
			`${named}\ufffd`,
		);
		const wrong = '<meta charset="utf-16">ö';
		expect(decode(new Uint8Array(utf8(wrong)))).toBe(wrong);
	});

	const bytes = (text: string, encoding: BufferEncoding) =>
		new Uint8Array(Buffer.from(text, encoding));
	it.each([
		["UTF-8", bytes("Größe", "utf8"), "Größe"],
		["UTF-8 with a mark", bytes("\ufeffGröße", "utf8"), "Größe"],
		["UTF-16 with a mark", bytes("\ufeffGröße", "utf16le"), "Größe"],
		["no name and not UTF-8", bytes("Größe", "latin1"), "Größe"],
		[
			"a wrong name",
			bytes('<meta charset="nonsense">ö', "utf8"),
			'<meta charset="nonsense">ö',
		],
		[
			"a named encoding",
			bytes('@charset "iso-8859-1";ö', "latin1"),
			'@charset "iso-8859-1";ö',
		],
	])("reads %s", (_, data, expected) => {
		expect(decode(data)).toBe(expected);
	});
});
