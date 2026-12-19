#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later
//MISE description="Print the release notes of the given version"
import { readFileSync } from "node:fs";
import { notes } from "../tooling/changelog.ts";

const version = process.argv[2];
if (!version) throw new Error("usage: release-notes <version>");
console.log(notes(readFileSync("CHANGELOG.md", "utf8"), version));
