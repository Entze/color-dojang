// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { checkCommitMessage } from "./commit-message.ts";

const errors = (message: string) =>
	checkCommitMessage(message).errors.join("\n");

describe("checkCommitMessage", () => {
	it.each([
		"Add a thing",
		"Add a thing\n\nBecause it was missing.\n\nRefs: usc/0000\n",
		"Add a thing (again)",
		"Port the tool to C#",
		`Add a thing\n\nRefs: ${"usc/0000, ".repeat(9)}adr/0000`,
		`Merge pull request #1 from ${"x".repeat(80)}`,
		`Add a thing\n\n- https://example.com/${"a".repeat(80)}`,
		`Add a thing\n\nhttps://example.com/${"a".repeat(80)}`,
		`Add a thing\n\nCo-authored-by: ${"A very long name ".repeat(6)}<a@example.com>`,
		`Merge branch 'main' into ${"x".repeat(80)}`,
		`Add a thing\n# ${"a comment ".repeat(10)}`,
	])("accepts %j", (message) => {
		expect(errors(message)).toBe("");
	});

	it.each([
		["", /empty/],
		["add a thing", /capital/],
		["Add a thing.", /punctuation/],
		[`Add ${"a".repeat(69)}`, /hard limit/],
		["Merge branch and tag validation into one module.", /punctuation/],
		[`Add a thing\n\nNote: ${"word ".repeat(15)}word`, /wrap it/],
		["Add a thing\nwithout a blank line", /blank line/],
		[`Add a thing\n\n${"word ".repeat(15)}word`, /wrap it/],
	])("rejects %j", (message, expected) => {
		expect(errors(message)).toMatch(expected);
	});

	it("warns above the soft limit", () => {
		const { errors, warnings } = checkCommitMessage(`Add ${"a".repeat(60)}`);
		expect(errors).toEqual([]);
		expect(warnings).toHaveLength(1);
	});
});
