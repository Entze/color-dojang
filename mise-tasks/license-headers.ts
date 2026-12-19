#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later
//MISE description="Check that the given source files start with an SPDX header"
import { readFileSync } from "node:fs";

const HEADER =
	/^(#!.*\n)?(\/\/|\/\*|#|<!--) SPDX-License-Identifier: AGPL-3\.0-or-later/;
const missing = process.argv
	.slice(2)
	.filter((file) => !HEADER.test(readFileSync(file, "utf8")));
for (const file of missing)
	console.error(`${file}: the SPDX header is missing`);
process.exitCode = missing.length > 0 ? 1 : 0;
