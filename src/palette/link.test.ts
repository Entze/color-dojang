// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { readLink, toLink } from "./link.ts";
import { EXAMPLE, renameColor } from "./palette.ts";

const address = "https://example.com/color-dojang/?a=b#old";
const fragmentOf = (link: string) => new URL(link).hash;

describe("links", () => {
	it("contain the whole palette, also with unusual names", () => {
		const palette = renameColor(EXAMPLE, "c1", "背景 ✓ <&>") ?? EXAMPLE;
		const link = toLink(palette, address);
		expect(link).toMatch(
			/^https:\/\/example\.com\/color-dojang\/\?a=b#palette=[\w-]+\.[\da-z]+$/,
		);
		expect(readLink(fragmentOf(link), "new")).toEqual({
			...palette,
			key: "new",
		});
	});

	it("are ignored if they contain something else", () => {
		expect(readLink("", "k")).toBe("none");
		expect(readLink("#main", "k")).toBe("none");
	});

	it("are damaged if a single character was changed", () => {
		const fragment = fragmentOf(toLink(EXAMPLE, address));
		for (let i = "#palette=".length; i < fragment.length; i++) {
			const other = fragment[i] === "A" ? "B" : "A";
			const changed = fragment.slice(0, i) + other + fragment.slice(i + 1);
			expect(readLink(changed, "k"), `position ${i}`).toBe("damaged");
		}
	});

	it("are damaged if a part is missing or wrong", () => {
		const fragment = fragmentOf(toLink(EXAMPLE, address));
		for (const broken of [
			"#palette=",
			"#palette=%%%",
			"#palette=e30",
			"#palette=_____w",
			fragment.slice(0, -10),
			fragment.slice(0, 30),
		])
			expect(readLink(broken, "k"), broken).toBe("damaged");
	});
});
