#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later
//MISE description="Validate the tickets and the glossary against minerva/PRIMER.md"
import { execFileSync } from "node:child_process";
import { globSync, readFileSync } from "node:fs";
import { validate } from "../tooling/tickets.ts";

function git(...args: string[]): string | undefined {
	try {
		return execFileSync("git", args, {
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"],
		});
	} catch {
		return undefined;
	}
}

/**
 * Finds the commit where the branch left main. While main is being merged, HEAD
 * is still the commit before the merge, so the merged commit counts as well.
 */
function findBase(): string | undefined {
	return ["HEAD", "MERGE_HEAD"]
		.filter((head) => git("rev-parse", "--quiet", "--verify", head))
		.map((head) => git("merge-base", "origin/main", head)?.trim())
		.reduce(
			(older, newer) =>
				older && newer && git("merge-base", older, newer)?.trim() === older
					? newer
					: older || newer,
			undefined as string | undefined,
		);
}

/** Reads minerva/ at the commit where the branch left main. */
function readBase(): Map<string, string> | undefined {
	const commit = findBase();
	if (!commit) return undefined;
	const list = git("ls-tree", "-r", "--name-only", "-z", commit, "minerva/");
	const files = (list ?? "").split("\0").filter((f) => f.endsWith(".md"));
	return new Map(files.map((f) => [f, git("show", `${commit}:${f}`) ?? ""]));
}

const files = new Map(
	globSync("minerva/**/*.md").map((f) => [
		f.replaceAll("\\", "/"),
		readFileSync(f, "utf8"),
	]),
);
const base = readBase();
if (!base)
	console.warn("origin/main is not available, changes are not validated");
const problems = validate(files, base);
for (const { file, message } of problems) console.error(`${file}: ${message}`);
process.exitCode = problems.length > 0 ? 1 : 0;
