// SPDX-License-Identifier: AGPL-3.0-or-later

const MARKS: readonly (readonly [string, readonly number[]])[] = [
	["utf-8", [0xef, 0xbb, 0xbf]],
	["utf-16le", [0xff, 0xfe]],
	["utf-16be", [0xfe, 0xff]],
];

/**
 * Reads a file in the encoding that it names, as browsers do: wrong bytes become
 * replacement characters. Without a name it is UTF-8, or Windows-1252 if it is
 * not valid as UTF-8.
 */
export function decode(bytes: Uint8Array): string {
	const marked = MARKS.find(([, mark]) =>
		mark.every((byte, i) => bytes[i] === byte),
	)?.[0];
	const start = new TextDecoder("windows-1252").decode(bytes.subarray(0, 1024));
	const named =
		/^@charset "([\w-]+)";/i.exec(start)?.[1] ??
		/<meta[^>]+charset\s*=\s*["']?\s*([\w-]+)/i.exec(start)?.[1];
	// A name that can be read byte by byte cannot be that of UTF-16.
	const label = marked ?? (named && /^utf-16/i.test(named) ? "utf-8" : named);
	if (label) {
		try {
			return new TextDecoder(label).decode(bytes);
		} catch {
			// Nobody knows this name, so it is treated as missing.
		}
	}
	try {
		return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
	} catch {
		return new TextDecoder("windows-1252").decode(bytes);
	}
}
