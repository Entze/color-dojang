#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later
//MISE description="Write the given version to CHANGELOG.md and package.json"
import { readFileSync, writeFileSync } from "node:fs";
import { release } from "../tooling/changelog.ts";

const version = process.argv[2];
if (!version) throw new Error("usage: prepare-release <version>");
const date = new Date().toISOString().slice(0, 10);
const changelog = release(
	readFileSync("CHANGELOG.md", "utf8"),
	version,
	date,
	"https://github.com/Entze/color-dojang",
);
const manifest = readFileSync("package.json", "utf8").replace(
	/^(\s*"version": ")[^"]*(")/m,
	`$1${version}$2`,
);
writeFileSync("CHANGELOG.md", changelog);
writeFileSync("package.json", manifest);
