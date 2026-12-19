#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later
//MISE description="Validate the commit message in the given file"
import { readFileSync } from "node:fs";
import { checkCommitMessage } from "../tooling/commit-message.ts";

const file = process.argv[2];
if (!file) throw new Error("usage: commit-message <file>");
const { errors, warnings } = checkCommitMessage(readFileSync(file, "utf8"));
for (const warning of warnings) console.warn(`warning: ${warning}`);
for (const error of errors) console.error(`error: ${error}`);
process.exitCode = errors.length > 0 ? 1 : 0;
