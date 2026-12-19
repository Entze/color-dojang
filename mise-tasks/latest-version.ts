#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later
//MISE description="Print the latest released version, or 0.0.0"
import { readFileSync } from "node:fs";
import { latestVersion } from "../tooling/changelog.ts";

console.log(latestVersion(readFileSync("CHANGELOG.md", "utf8")));
