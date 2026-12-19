#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later
//MISE description="Create the GitHub release of the latest version if it is missing, and print the version"
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { latestVersion, notes } from "../tooling/changelog.ts";

function gh(args: string[], input = ""): string {
	return execFileSync("gh", args, {
		encoding: "utf8",
		input,
		stdio: ["pipe", "pipe", "inherit"],
	});
}

const changelog = readFileSync("CHANGELOG.md", "utf8");
const version = latestVersion(changelog);
if (version !== "0.0.0") {
	const path = "repos/{owner}/{repo}/releases";
	const releases = gh([
		"api",
		"--paginate",
		path,
		"--jq",
		".[] | select(.draft | not) | .tag_name",
	]);
	if (!releases.split("\n").includes(version)) {
		gh(
			[
				"release",
				"create",
				version,
				"--verify-tag",
				"--title",
				version,
				"--notes-file",
				"-",
			],
			notes(changelog, version),
		);
		console.log(version);
	}
}
