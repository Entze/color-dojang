// SPDX-License-Identifier: AGPL-3.0-or-later

/** Validation of minerva tickets and the glossary, as described in minerva/PRIMER.md. */
import { lexer } from "marked";
import { parse } from "yaml";

export type Kind = "adr" | "usc";
export type Status = "planned" | "active" | "superseded" | "retired";

export interface Ticket {
	readonly id: string;
	readonly kind: Kind;
	readonly status: Status;
	readonly supersededBy: readonly string[];
	readonly body: string;
}

export interface Problem {
	readonly file: string;
	readonly message: string;
}

/** Maps paths relative to the repository root to file contents. */
export type Files = ReadonlyMap<string, string>;

const STATUSES: readonly string[] = [
	"planned",
	"active",
	"superseded",
	"retired",
];
const MAX_CONTEXT_WORDS = 1000;

interface Section {
	readonly level: number;
	readonly title: string;
	/** The text up to the next heading of any level. */
	readonly intro: string;
	/** The text up to the next heading of the same or a higher level. */
	readonly text: string;
}

/** Splits markdown into the text before the first heading and its sections. */
export function sections(markdown: string): {
	preamble: string;
	sections: Section[];
} {
	const all: { level: number; title: string; intro: string; text: string }[] =
		[];
	// The sections that contain the current position, from the outside in.
	let open: typeof all = [];
	let preamble = "";
	for (const token of lexer(markdown)) {
		if (token.type === "heading") {
			const level: number = token["depth"];
			open = open.filter((section) => section.level < level);
			for (const section of open) section.text += token.raw;
			const title = String(token["text"]).trim();
			const section = { level, title, intro: "", text: "" };
			all.push(section);
			open.push(section);
		} else {
			for (const section of open) section.text += token.raw;
			const current = all.at(-1);
			if (current) current.intro += token.raw;
			else preamble += token.raw;
		}
	}
	return {
		preamble: preamble.trim(),
		sections: all.map(({ intro, text, ...section }) => ({
			...section,
			intro: intro.trim(),
			text: text.trim(),
		})),
	};
}

export function parseTicket(
	file: string,
	content: string,
): { ticket?: Ticket; problems: Problem[] } {
	const problems: Problem[] = [];
	const report = (message: string) => problems.push({ file, message });

	const location = /^minerva\/(adr|usc)\/(\d{4})\.md$/.exec(file);
	if (!location) {
		report("a ticket must be located at minerva/{adr,usc}/<four digits>.md");
		return { problems };
	}
	const kind = location[1] as Kind;
	const id = `${kind}/${location[2]}`;

	const parts = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(content);
	if (!parts) {
		report("the ticket must start with a frontmatter block");
		return { problems };
	}

	let frontmatter: unknown;
	try {
		frontmatter = parse(parts[1] ?? "");
	} catch (error) {
		report(`the frontmatter is not valid YAML: ${String(error)}`);
		return { problems };
	}
	if (
		typeof frontmatter !== "object" ||
		frontmatter === null ||
		Array.isArray(frontmatter)
	) {
		report("the frontmatter must be a mapping");
		return { problems };
	}
	const entries = frontmatter as Record<string, unknown>;
	for (const key of Object.keys(entries)) {
		if (key !== "status" && key !== "superseded_by")
			report(`the frontmatter key "${key}" is not permitted`);
	}
	const status = entries["status"];
	if (typeof status !== "string" || !STATUSES.includes(status)) {
		report(`status must be one of ${STATUSES.join(", ")}`);
		return { problems };
	}

	let supersededBy: string[] = [];
	if (status === "superseded") {
		const value = entries["superseded_by"];
		if (
			Array.isArray(value) &&
			value.length > 0 &&
			value.every((item) => typeof item === "string")
		) {
			supersededBy = value;
		} else {
			report("superseded_by must list at least one identifier");
		}
	} else if ("superseded_by" in entries) {
		report("superseded_by is permitted only if the status is superseded");
	}

	const body = (parts[2] ?? "").trim();
	for (const message of kind === "adr" ? checkAdr(body) : checkUsc(body))
		report(message);

	return {
		ticket: { id, kind, status: status as Status, supersededBy, body },
		problems,
	};
}

function checkOutline(
	body: string,
	expected: readonly [string, string],
): string[] {
	const { preamble, sections: all } = sections(body);
	const messages: string[] = [];
	if (preamble !== "")
		messages.push("there must be no text before the h1 heading");
	if (
		all.filter(({ level }) => level === 1).length !== 1 ||
		all[0]?.level !== 1
	)
		messages.push("the ticket must start with its only h1 heading");
	if (all[0]?.level === 1 && all[0].intro !== "")
		messages.push("there must be no text directly below the h1 heading");
	if (all[0]?.title === "") messages.push("the h1 heading must not be empty");
	const titles = all
		.filter(({ level }) => level === 2)
		.map(({ title }) => title);
	if (titles.join("\n") !== expected.join("\n"))
		messages.push(
			`the h2 headings must be exactly: ${expected.join(", ")} (in this order)`,
		);
	return messages;
}

function checkAdr(body: string): string[] {
	const messages = checkOutline(body, ["Decisions", "Rejected"]);
	const { sections: all } = sections(body);
	if (all[0]?.level === 1 && !all[0].title.endsWith("?"))
		messages.push("the h1 heading of an ADR must be a question");
	const decisions = all.find(({ title }) => title === "Decisions");
	if (decisions?.text === "") messages.push("the decision must not be empty");
	const start = all.findIndex(({ title }) => title === "Rejected");
	if (start !== -1) {
		const proposals = all.slice(start + 1).filter(({ level }) => level === 3);
		if (proposals.length === 0)
			messages.push(
				"Rejected must list at least one proposal under an h3 heading",
			);
		for (const { title, text } of proposals)
			if (text === "")
				messages.push(`the proposal "${title}" must say why it was rejected`);
	}
	return messages;
}

function checkUsc(body: string): string[] {
	const messages = checkOutline(body, ["Context", "Acceptance Criteria"]);
	const { sections: all } = sections(body);
	const context = all.find(({ title }) => title === "Context");
	if (context?.text === "") messages.push("the context must not be empty");
	const words = context?.text.split(/\s+/).length ?? 0;
	if (words > MAX_CONTEXT_WORDS)
		messages.push(
			`the context has ${words} words, split the USC (limit: ${MAX_CONTEXT_WORDS})`,
		);
	const criteria = all.find(({ title }) => title === "Acceptance Criteria");
	if (criteria && lexer(criteria.text)[0]?.type !== "list")
		messages.push("the acceptance criteria must be a list");
	return messages;
}

export function checkGlossary(content: string): string[] {
	const { sections: all } = sections(content);
	const messages: string[] = [];
	const seen = new Set<string>();
	for (const { level, title, text } of all) {
		if (level === 1) continue;
		if (level !== 2) {
			messages.push(`"${title}" must be an h2 heading`);
			continue;
		}
		if (text === "") messages.push(`"${title}" has no definition`);
		const key = title.toLowerCase();
		if (seen.has(key)) messages.push(`"${title}" is defined more than once`);
		seen.add(key);
	}
	return messages;
}

function ticketsOf(files: Files): {
	tickets: Map<string, Ticket>;
	problems: Problem[];
} {
	const tickets = new Map<string, Ticket>();
	const problems: Problem[] = [];
	for (const [file, content] of files) {
		if (!/^minerva\/(adr|usc)\//.test(file)) continue;
		const result = parseTicket(file, content);
		problems.push(...result.problems);
		if (result.ticket) tickets.set(result.ticket.id, result.ticket);
	}
	return { tickets, problems };
}

/**
 * Validates all files under minerva/. If the files of the base (the commit on
 * main that the branch started from) are given, it also checks the changes.
 */
export function validate(files: Files, base?: Files): Problem[] {
	const { tickets, problems } = ticketsOf(files);
	for (const ticket of tickets.values()) {
		for (const id of ticket.supersededBy) {
			const message =
				id === ticket.id
					? "a ticket must not supersede itself"
					: !id.startsWith(`${ticket.kind}/`)
						? `"${id}" is not a ticket of the same kind`
						: !tickets.has(id)
							? `"${id}" does not exist`
							: tickets.get(id)?.status === "planned"
								? `"${id}" is still planned and cannot supersede a ticket`
								: undefined;
			if (message) problems.push({ file: `minerva/${ticket.id}.md`, message });
		}
	}
	const glossary = files.get("minerva/GLOSSARY.md");
	if (glossary === undefined)
		problems.push({ file: "minerva/GLOSSARY.md", message: "is missing" });
	else
		for (const message of checkGlossary(glossary))
			problems.push({ file: "minerva/GLOSSARY.md", message });

	if (base) problems.push(...validateChanges(tickets, ticketsOf(base).tickets));
	return problems;
}

function validateChanges(
	current: ReadonlyMap<string, Ticket>,
	base: ReadonlyMap<string, Ticket>,
): Problem[] {
	const problems: Problem[] = [];
	for (const [id, old] of base) {
		if (old.status === "planned") continue;
		const file = `minerva/${id}.md`;
		const ticket = current.get(id);
		if (!ticket)
			problems.push({
				file,
				message: `is ${old.status} and must not be deleted`,
			});
		else if (ticket.body !== old.body)
			problems.push({
				file,
				message: `is ${old.status} on main, its body is immutable`,
			});
		else if (ticket.status === "planned")
			problems.push({
				file,
				message: `is ${old.status} on main and must not return to planned`,
			});
	}

	const became = (...statuses: Status[]) =>
		[...current.values()]
			.filter(
				({ id, kind, status }) =>
					kind === "usc" &&
					statuses.includes(status) &&
					base.get(id)?.status !== status,
			)
			.map(({ id }) => id);
	const activated = became("active");
	if (activated.length > 1)
		problems.push({
			file: "minerva/usc",
			message: `a pull request may activate only one USC, not ${activated.join(", ")}`,
		});
	const ended = became("superseded", "retired");
	if (ended.length > 1)
		problems.push({
			file: "minerva/usc",
			message: `a pull request may supersede or retire only one USC, not ${ended.join(", ")}`,
		});
	return problems;
}
