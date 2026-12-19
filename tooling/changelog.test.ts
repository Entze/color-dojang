// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { nextVersion, notes, release } from "./changelog.ts";

const repository = "https://example.com/repo";
const changelog = (entries: string, latest?: string) =>
	`# Changelog\n\n## [Unreleased]\n\n${entries}\n\n${latest ? `## [${latest}] - 2026-01-01\n\n### Added\n\n- Old.\n\n` : ""}[Unreleased]: ${repository}/commits/main\n${latest ? `[${latest}]: ${repository}/releases/tag/${latest}\n` : ""}`;

describe("nextVersion", () => {
	it.each([
		["", "1.2.3", undefined],
		["### Added", "1.2.3", undefined],
		["### Added\n\n- New.", undefined, "0.1.0"],
		["### Added\n\n- New.", "1.2.3", "1.3.0"],
		["### Fixed\n\n- Bug.", "1.2.3", "1.2.4"],
		["### Fixed\n\n- Bug.\n\n### Added\n\n- New.", "1.2.3", "1.3.0"],
		["### Added\n\n### Fixed\n\n- Bug.", "1.2.3", "1.2.4"],
		["### Changed\n\n- **breaking:** Gone.", "1.2.3", "2.0.0"],
		["### Changed\n\n- **breaking:** Gone.", "0.2.3", "0.3.0"],
	])("bumps %j from %s to %s", (entries, latest, expected) => {
		expect(nextVersion(changelog(entries, latest))).toBe(expected);
	});
});

describe("release", () => {
	it("moves the entries and updates the links", () => {
		const first = release(
			changelog("### Added\n\n- New."),
			"0.1.0",
			"2026-02-03",
			repository,
		);
		expect(first).toBe(
			`# Changelog\n\n## [Unreleased]\n\n## [0.1.0] - 2026-02-03\n\n### Added\n\n- New.\n\n[Unreleased]: ${repository}/compare/0.1.0...HEAD\n[0.1.0]: ${repository}/releases/tag/0.1.0\n`,
		);
		expect(nextVersion(first)).toBeUndefined();
		expect(notes(first, "0.1.0")).toBe("### Added\n\n- New.");
	});

	it("links later versions to the comparison with the previous one", () => {
		expect(
			release(
				changelog("### Fixed\n\n- Bug.", "0.1.0"),
				"0.1.1",
				"2026-02-03",
				repository,
			),
		).toContain(`[0.1.1]: ${repository}/compare/0.1.0...0.1.1\n[0.1.0]:`);
	});

	it("refuses versions that are not newer", () => {
		const text = changelog("### Fixed\n\n- Bug.", "0.2.0");
		expect(() => release(text, "0.1.9", "2026-02-03", repository)).toThrow(
			/not newer/,
		);
	});

	it("releases a requested version without entries", () => {
		const text = release(
			changelog("", "0.2.0"),
			"1.0.0",
			"2026-02-03",
			repository,
		);
		expect(notes(text, "1.0.0")).toBe("No notable changes since 0.2.0.");
		expect(notes(text, "0.2.0")).toContain("- Old.");
	});
});
