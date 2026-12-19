#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later
//MISE description="Print the next version, or nothing if there is nothing to release"
import { readFileSync } from "node:fs";
import { nextVersion } from "../tooling/changelog.ts";

const version = nextVersion(readFileSync("CHANGELOG.md", "utf8"));
if (version) console.log(version);
