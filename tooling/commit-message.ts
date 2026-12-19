// SPDX-License-Identifier: AGPL-3.0-or-later

/** Validation of commit messages, as described in AGENTS.md. */
export interface Result {
	readonly errors: string[];
	readonly warnings: string[];
}

const SOFT_LIMIT = 50;
const HARD_LIMIT = 72;
const SCISSORS = "# ------------------------ >8 ------------------------";
const TRAILER = /^[A-Za-z][A-Za-z0-9-]*: \S/;

/** Removes what git removes: the scissors section, comments and outer blank lines. */
function clean(message: string): string[] {
	const raw = message.split(/\r?\n/);
	const cut = raw.indexOf(SCISSORS);
	const lines = (cut === -1 ? raw : raw.slice(0, cut))
		.filter((line) => !line.startsWith("#"))
		.map((line) => line.trimEnd());
	while (lines[0] === "") lines.shift();
	while (lines.at(-1) === "") lines.pop();
	return lines;
}

/** Counts characters as a reader does, not UTF-16 code units. */
function length(line: string): number {
	return [...new Intl.Segmenter("en").segment(line)].length;
}

export function checkCommitMessage(message: string): Result {
	const errors: string[] = [];
	const warnings: string[] = [];
	const lines = clean(message);
	const header = lines[0];
	if (header === undefined)
		return { errors: ["the message is empty"], warnings };
	// Messages that git writes for merge commits are exempt.
	if (
		/^Merge (branch|pull request|remote-tracking branch|commit|tag) /.test(
			header,
		)
	)
		return { errors, warnings };

	const size = length(header);
	if (size > HARD_LIMIT)
		errors.push(
			`the header has ${size} characters (hard limit: ${HARD_LIMIT})`,
		);
	else if (size > SOFT_LIMIT)
		warnings.push(
			`the header has ${size} characters (soft limit: ${SOFT_LIMIT})`,
		);
	if (!/^\p{Lu}/u.test(header))
		errors.push("the header must start with a capital letter");
	if (/[\p{P}]$/u.test(header) && !/[)\]"'`]$/.test(header))
		errors.push("the header must not end with punctuation");
	if (lines.length > 1 && lines[1] !== "")
		errors.push("a blank line must follow the header");

	const lastBlank = lines.lastIndexOf("");
	const footer =
		lastBlank > 0 && TRAILER.test(lines[lastBlank + 1] ?? "")
			? lastBlank
			: lines.length;
	lines.slice(1, footer).forEach((line, index) => {
		// A line without spaces, such as a URL, cannot be wrapped.
		if (length(line) > HARD_LIMIT && /\s/.test(line.trim()))
			errors.push(
				`line ${index + 2} has ${length(line)} characters, wrap the body at ${HARD_LIMIT}`,
			);
	});
	return { errors, warnings };
}
