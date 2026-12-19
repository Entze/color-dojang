// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { checkGlossary, validate } from "./tickets.ts";

const usc = (status = "active", context = "Because.") =>
	`---\nstatus: ${status}\n---\n\n# A user would like to see\n\n## Context\n\n${context}\n\n## Acceptance Criteria\n\n- It works.\n`;
const adr = (frontmatter = "status: active") =>
	`---\n${frontmatter}\n---\n\n# Which one?\n\n## Decisions\n\nThis one.\n\n## Rejected\n\n### That one\n\nToo slow.\n`;
const glossary: [string, string] = [
	"minerva/GLOSSARY.md",
	"# Glossary\n\n## Word\n\nA definition.\n",
];
const files = (...entries: [string, string][]) =>
	new Map([glossary, ...entries]);
const messages = (...args: Parameters<typeof validate>) =>
	validate(...args).map(({ message }) => message);

describe("validate", () => {
	it("accepts well-formed tickets", () => {
		expect(
			messages(
				files(
					["minerva/usc/0000.md", usc()],
					["minerva/adr/0000.md", adr()],
					[
						"minerva/adr/0001.md",
						adr("status: superseded\nsuperseded_by: [adr/0000]"),
					],
				),
			),
		).toEqual([]);
	});

	it.each([
		["minerva/usc/1.md", usc(), /four digits/],
		["minerva/usc/0000.md", usc("done"), /status must be/],
		["minerva/usc/0000.md", usc("superseded"), /at least one/],
		["minerva/usc/0000.md", "# No frontmatter\n", /frontmatter/],
		["minerva/usc/0000.md", usc().replace("- It", "It"), /must be a list/],
		["minerva/usc/0000.md", usc("active", "word ".repeat(1001)), /split/],
		["minerva/usc/0000.md", usc().replace("## Context", "## Why"), /h2/],
		["minerva/usc/0000.md", `${usc()}\n# Second\n`, /only h1/],
		["minerva/adr/0000.md", adr().replace("one?", "one"), /question/],
		["minerva/adr/0000.md", adr().replace("Too slow.", ""), /rejected/],
		["minerva/adr/0000.md", adr("status: active\nowner: me"), /"owner"/],
		[
			"minerva/adr/0000.md",
			adr("status: active\nsuperseded_by: [adr/0001]"),
			/permitted only/,
		],
		[
			"minerva/adr/0000.md",
			adr("status: superseded\nsuperseded_by: [adr/0000]"),
			/itself/,
		],
		[
			"minerva/adr/0000.md",
			adr("status: superseded\nsuperseded_by: [usc/0000]"),
			/same kind/,
		],
		[
			"minerva/adr/0000.md",
			adr("status: superseded\nsuperseded_by: [adr/0009]"),
			/does not exist/,
		],
	])("rejects a malformed ticket (%#)", (file, content, expected) => {
		expect(messages(files([file, content])).join("\n")).toMatch(expected);
	});

	it.each([
		["setext", "Second\n==="],
		["indented", " # Second"],
	])("finds a second h1 heading (%s)", (_, heading) => {
		const content = `${usc()}\n${heading}\n`;
		expect(messages(files(["minerva/usc/0000.md", content])).join()).toMatch(
			/only h1/,
		);
	});

	it("counts the words of the context below subheadings", () => {
		const context = `Text.\n\n### More\n\n${"word ".repeat(1001)}`;
		expect(
			messages(files(["minerva/usc/0000.md", usc("active", context)])).join(),
		).toMatch(/split/);
	});

	it("accepts numbered criteria and inline code at the start of a line", () => {
		const content = usc("active", "```a``` is code.").replace("- It", "1. It");
		expect(messages(files(["minerva/usc/0000.md", content]))).toEqual([]);
	});

	it("rejects a ticket that is superseded by a planned one", () => {
		const old = adr("status: superseded\nsuperseded_by: [adr/0001]");
		const next = adr("status: planned");
		expect(
			messages(
				files(["minerva/adr/0000.md", old], ["minerva/adr/0001.md", next]),
			).join(),
		).toMatch(/still planned/);
	});

	it("ignores headings in code fences", () => {
		const context = "Text.\n\n```md\n# Not a heading\n```";
		expect(
			messages(files(["minerva/usc/0000.md", usc("active", context)])),
		).toEqual([]);
	});

	it("keeps the body of a ticket that is active on main", () => {
		const base = files(["minerva/usc/0000.md", usc()]);
		const changed = files(["minerva/usc/0000.md", usc("active", "Other.")]);
		expect(messages(changed, base).join()).toMatch(/immutable/);
		expect(messages(files(), base).join()).toMatch(/deleted/);
		expect(
			messages(files(["minerva/usc/0000.md", usc("planned")]), base).join(),
		).toMatch(/return to planned/);
		expect(
			messages(files(["minerva/usc/0000.md", usc("retired")]), base),
		).toEqual([]);
	});

	it("lets planned tickets change", () => {
		const base = files(["minerva/usc/0000.md", usc("planned")]);
		const changed = files(["minerva/usc/0000.md", usc("active", "Other.")]);
		expect(messages(changed, base)).toEqual([]);
	});

	it("limits a pull request to one activated and one ended USC", () => {
		const both = (status: string): [string, string][] => [
			["minerva/usc/0000.md", usc(status)],
			["minerva/usc/0001.md", usc(status)],
		];
		expect(
			messages(files(...both("active")), files(...both("planned"))).join(),
		).toMatch(/activate only one/);
		expect(
			messages(files(...both("retired")), files(...both("active"))).join(),
		).toMatch(/retire only one/);
	});
});

describe("checkGlossary", () => {
	it("finds missing and repeated definitions", () => {
		expect(
			checkGlossary("# G\n\n## A\n\n## B\n\nText.\n\n## b\n\nText.\n"),
		).toEqual(['"A" has no definition', '"b" is defined more than once']);
	});
});
