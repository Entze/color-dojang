// SPDX-License-Identifier: AGPL-3.0-or-later

/** Reads and releases CHANGELOG.md, as described in AGENTS.md. */
const UNRELEASED = /^## \[Unreleased\][^\n]*\n/m;
const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

/** Returns the text below `## [Unreleased]`, up to the next section or link reference. */
export function unreleased(changelog: string): string {
	const heading = UNRELEASED.exec(changelog);
	if (!heading) throw new Error("CHANGELOG.md has no [Unreleased] section");
	const rest = changelog.slice(heading.index + heading[0].length);
	const end = /^(## |\[[^\]]+\]: )/m.exec(rest);
	return (end ? rest.slice(0, end.index) : rest).trim();
}

/** Returns the version of the topmost released section, or 0.0.0. */
export function latestVersion(changelog: string): string {
	return /^## \[(\d+\.\d+\.\d+)\]/m.exec(changelog)?.[1] ?? "0.0.0";
}

export function hasEntries(section: string): boolean {
	return /^[-*] \S/m.test(section);
}

function parseVersion(version: string): [number, number, number] {
	const match = VERSION.exec(version);
	if (!match) throw new Error(`"${version}" is not a version`);
	return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/** Determines the next version, or undefined if there is nothing to release. */
export function nextVersion(changelog: string): string | undefined {
	const section = unreleased(changelog);
	if (!hasEntries(section)) return undefined;
	const [major, minor, patch] = parseVersion(latestVersion(changelog));
	const minorBump = `${major}.${minor + 1}.0`;
	if (/^[-*] \*\*breaking:\*\*/im.test(section))
		return major === 0 ? minorBump : `${major + 1}.0.0`;
	const added = /^### Added[^\n]*\n([\s\S]*?)(?=^### |(?![\s\S]))/m.exec(
		section,
	);
	if (added && hasEntries(added[1] ?? "")) return minorBump;
	return `${major}.${minor}.${patch + 1}`;
}

/** Moves the unreleased entries into a section for the version and updates the links. */
export function release(
	changelog: string,
	version: string,
	date: string,
	repository: string,
): string {
	const previous = latestVersion(changelog);
	const [a, b] = [parseVersion(version), parseVersion(previous)];
	const order =
		a.map((part, i) => part - (b[i] ?? 0)).find((d) => d !== 0) ?? 0;
	if (order <= 0)
		throw new Error(`${version} is not newer than the release ${previous}`);
	if (!hasEntries(unreleased(changelog)))
		throw new Error("the [Unreleased] section has no entries");

	const link =
		previous === "0.0.0"
			? `${repository}/releases/tag/${version}`
			: `${repository}/compare/${previous}...${version}`;
	const links = `[Unreleased]: ${repository}/compare/${version}...HEAD\n[${version}]: ${link}`;
	const renamed = changelog.replace(
		UNRELEASED,
		() => `## [Unreleased]\n\n## [${version}] - ${date}\n`,
	);
	return /^\[Unreleased\]: .*$/m.test(renamed)
		? renamed.replace(/^\[Unreleased\]: .*$/m, () => links)
		: `${renamed.trimEnd()}\n\n${links}\n`;
}

/** Returns the notes of a released version. */
export function notes(changelog: string, version: string): string {
	const start = changelog.indexOf(`## [${version}]`);
	if (start === -1) throw new Error(`CHANGELOG.md has no section ${version}`);
	const rest = changelog.slice(changelog.indexOf("\n", start) + 1);
	const end = /^(## |\[[^\]]+\]: )/m.exec(rest);
	return (end ? rest.slice(0, end.index) : rest).trim();
}
