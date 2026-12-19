// SPDX-License-Identifier: AGPL-3.0-or-later

/** Finds the addresses that a browser would load, without loading them. */

/** Whether an address leads to nothing outside of the document. */
export function isInline(address: string): boolean {
	return /^\s*(data:|#|$)/i.test(address);
}

/** Whether an address runs a script. Browsers ignore control characters in it. */
export function isScript(address: string): boolean {
	return /^(javascript|vbscript):/i.test(address.replace(/[\p{Cc}\s]/gu, ""));
}

const ESCAPE = /^\\([0-9a-f]{1,6}\s?|[^\n])/i;
const NAME = /^(?:[\w-]|\P{ASCII}|\\(?:[0-9a-f]{1,6}\s?|[^\n]))+/iu;

function decodeEscapes(text: string): string {
	return text.replace(
		/\\([0-9a-f]{1,6})\s?|\\([^\n])|\\\n/gi,
		(_, hex, char) => {
			if (!hex) return char ?? "";
			const code = Number.parseInt(hex, 16);
			return code > 0 && code <= 0x10ffff
				? String.fromCodePoint(code)
				: "\ufffd";
		},
	);
}

/** Reads a string that starts with a quote. It also ends at the end of the line. */
function readString(
	css: string,
	start: number,
): { value: string; end: number } {
	const quote = css[start];
	let i = start + 1;
	while (i < css.length && css[i] !== quote && css[i] !== "\n")
		i += css[i] === "\\" ? 2 : 1;
	return { value: decodeEscapes(css.slice(start + 1, i)), end: i + 1 };
}

/** The addresses in a style sheet or declaration, as a browser would read them. */
export function findInCss(css: string): string[] {
	const found: string[] = [];
	/** The functions that contain the current position. */
	const open: string[] = [];
	let rule = "";
	let i = 0;
	const skipSpace = () => {
		for (;;) {
			const space = /^(?:\s+|\/\*[\s\S]*?(?:\*\/|$))/.exec(
				css.slice(i, i + 4096),
			);
			if (!space) return;
			i += space[0].length;
			if (space[0].startsWith("/*") && !space[0].endsWith("*/")) {
				const end = css.indexOf("*/", i);
				i = end === -1 ? css.length : end + 2;
			}
		}
	};
	const add = (address: string) => {
		// A namespace looks like an address, but it is only a name.
		if (rule !== "namespace") found.push(address);
	};
	while (i < css.length) {
		const char = css[i] ?? "";
		if (css.startsWith("/*", i)) skipSpace();
		else if (char === '"' || char === "'") {
			const { value, end } = readString(css, i);
			i = end;
			if (rule === "import" && open.length === 0) {
				add(value);
				rule = "";
			} else if (/^(-webkit-)?image-set$/.test(open.at(-1) ?? "")) add(value);
		} else if (char === "@") {
			const name = NAME.exec(css.slice(i + 1, i + 257))?.[0] ?? "";
			rule = decodeEscapes(name).toLowerCase();
			i += 1 + name.length;
		} else if (
			NAME.test(css.slice(i, i + 16)) ||
			ESCAPE.test(css.slice(i, i + 16))
		) {
			const text = NAME.exec(css.slice(i, i + 4096))?.[0] ?? char;
			i += text.length;
			if (css[i] !== "(") continue;
			i += 1;
			const name = decodeEscapes(text).toLowerCase();
			if (name !== "url" && name !== "src") {
				open.push(name);
				continue;
			}
			while (/\s/.test(css[i] ?? "")) i += 1;
			if (css[i] === '"' || css[i] === "'") {
				const { value, end } = readString(css, i);
				add(value);
				i = end;
				open.push(name);
			} else {
				const start = i;
				while (i < css.length && css[i] !== ")") i += css[i] === "\\" ? 2 : 1;
				add(decodeEscapes(css.slice(start, i)).trim());
				i += 1;
			}
			if (rule === "import") rule = "";
		} else {
			if (char === "(") open.push("");
			else if (char === ")") open.pop();
			else if (char === ";" || char === "{" || char === "}") rule = "";
			i += 1;
		}
	}
	return found;
}

/** The addresses in a `srcset`, which may contain commas themselves. */
export function findInSrcset(srcset: string): string[] {
	const found: string[] = [];
	let rest = srcset;
	for (;;) {
		rest = rest.replace(/^[\s,]+/, "");
		const address = /^\S+/.exec(rest)?.[0];
		if (!address) return found;
		rest = rest.slice(address.length);
		found.push(address.replace(/,+$/, ""));
		// Without a comma at its end, a description such as "2x" may follow.
		if (!address.endsWith(",")) rest = rest.replace(/^[^,]*/, "");
	}
}
