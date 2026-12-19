// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, type Page, test } from "@playwright/test";
import { toLink } from "../src/palette/link.ts";
import { fromData } from "../src/palette/serialize.ts";

const panel = (page: Page) =>
	page.getByRole("region", { name: "Share", exact: true });
const link = (page: Page) => panel(page).getByLabel("Link to this palette");
const title = (page: Page) => page.getByLabel("Title", { exact: true });
const notice = (page: Page) => page.locator(".notice");

test.beforeEach(async ({ page }) => {
	await page.goto("./");
});

test("a link opens the palette for somebody else", async ({
	page,
	browser,
}) => {
	await title(page).fill("Für dich ✓");
	await page.getByLabel("CSS color").fill("#123456");
	await page.getByLabel("CSS color").press("Enter");
	const address = await link(page).inputValue();

	const requests: string[] = [];
	const other = await browser.newContext();
	const recipient = await other.newPage();
	recipient.on("request", (request) => requests.push(request.url()));
	await recipient.goto(address);
	await expect(title(recipient)).toHaveValue("Für dich ✓");
	await expect(notice(recipient)).toContainText(
		"Für dich ✓ was opened from a link.",
	);
	await recipient.getByRole("button", { name: "Edit primary" }).click();
	await expect(recipient.getByLabel("CSS color")).toHaveValue("#123456");
	const hosts = new Set(
		requests
			.filter((url) => /^https?:/.test(url))
			.map((url) => new URL(url).host),
	);
	expect([...hosts]).toEqual([new URL(address).host]);
	await other.close();
});

test("a link does not overwrite saved palettes", async ({ page }) => {
	const saved = page.getByRole("region", { name: "Saved palettes" });
	await saved.getByRole("button", { name: "Save", exact: true }).click();
	const address = await link(page).inputValue();
	await title(page).fill("Mine");
	await title(page).press("Enter");
	await saved.getByRole("button", { name: "Save", exact: true }).click();
	await page.goto(address);
	await page.reload();
	await expect(title(page)).toHaveValue("My palette");
	await expect(saved.getByText("This palette is not saved.")).toBeVisible();
	await expect(saved.getByRole("listitem")).toHaveCount(1);
	await saved.getByRole("button", { name: "Save", exact: true }).click();
	await expect(saved.getByRole("button", { name: "Open Mine" })).toBeVisible();
	await expect(saved.getByRole("listitem")).toHaveCount(2);
});

test("a link that is followed in the same tab can be undone", async ({
	page,
}) => {
	const address = await link(page).inputValue();
	await title(page).fill("Work in progress");
	await title(page).press("Enter");
	await page.evaluate((url) => {
		location.href = url;
	}, address);
	await expect(title(page)).toHaveValue("My palette");
	await page.getByRole("button", { name: "Undo" }).click();
	await expect(title(page)).toHaveValue("Work in progress");
});

test("a damaged link is explained, and the application works", async ({
	page,
}) => {
	const address = await link(page).inputValue();
	await page.goto(address.slice(0, -20));
	await page.reload();
	await expect(notice(page)).toContainText("cannot be read");
	await page.getByRole("button", { name: "Add color" }).click();
	await expect(
		page.getByRole("button", { name: "Edit color 6" }),
	).toBeVisible();
});

test("the link can be copied", async ({ page, context, browserName }) => {
	test.skip(
		browserName !== "chromium",
		"Only Chromium lets tests read the clipboard.",
	);
	await context.grantPermissions(["clipboard-read", "clipboard-write"]);
	await panel(page).getByRole("button", { name: "Copy link" }).click();
	await expect(panel(page).getByText("Copied to the clipboard.")).toBeVisible();
	expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
		await link(page).inputValue(),
	);
});

test("a palette that is too large for a link is explained", async ({
	page,
}) => {
	const colors = Array.from({ length: 200 }, (_, i) => ({
		id: `c${i}`,
		name: `color ${i}`,
		color: "#123456",
	}));
	const data = { version: 1, title: "Big", colors };
	const palette = fromData(data, "key");
	if (!palette) throw new Error("the palette is not valid");
	await page.goto(toLink(palette, page.url()));
	await page.reload();
	await expect(title(page)).toHaveValue("Big");
	await expect(link(page)).toBeVisible();
	await page.getByRole("button", { name: "Add color" }).click();
	await expect(panel(page).getByText("too large for a link")).toBeVisible();
	await expect(link(page)).toBeHidden();
});

test("the notice and the address last until the palette is changed", async ({
	page,
}) => {
	const address = await link(page).inputValue();
	await page.goto(address);
	await page.reload();
	await expect(notice(page)).toHaveText("My palette was opened from a link.");
	await page.reload();
	await expect(notice(page)).toHaveText("My palette was opened from a link.");
	await title(page).fill("Mine");
	await expect(notice(page)).toBeEmpty();
	expect(new URL(page.url()).hash).toBe("");
	// The same link can be followed again.
	await page.evaluate((url) => {
		location.href = url;
	}, address);
	await expect(title(page)).toHaveValue("My palette");
});

test("an unfinished edit does not end up in the linked palette", async ({
	page,
}) => {
	const address = await link(page).inputValue();
	const name = page.getByRole("textbox", { name: "Name of color 1" });
	await name.fill("unfinished");
	await page.evaluate((url) => {
		location.href = url;
	}, address);
	await expect(notice(page)).toContainText("was opened from a link.");
	await expect(name).toHaveValue("background");
	await page.getByRole("button", { name: "Undo" }).click();
	await expect(name).toHaveValue("unfinished");
});

test("the empty notice takes no space", async ({ page }) => {
	const top = (selector: string) =>
		page
			.locator(selector)
			.first()
			.evaluate((element) => element.getBoundingClientRect().top);
	expect(await top(".palette")).toBe(await top("#app"));
});

/** Holds back all animation frames, as if the browser was very slow. */
async function holdFrames(page: Page): Promise<void> {
	await page.addInitScript(() => {
		const waiting: FrameRequestCallback[] = [];
		window.requestAnimationFrame = (callback) => waiting.push(callback);
		Object.assign(window, {
			runFrames: () => {
				for (let next = waiting.shift(); next; next = waiting.shift()) next(0);
			},
		});
	});
	await page.reload();
}
const runFrames = (page: Page) =>
	page.evaluate(() => (window as unknown as { runFrames(): void }).runFrames());
const follow = (page: Page, address: string) =>
	page.evaluate((url) => {
		location.href = url;
	}, address);

for (const [name, cut, text] of [
	["a link", 0, "was opened from a link."],
	["a damaged link", 20, "cannot be read"],
] as const)
	test(`${name} that is followed right after the start keeps its notice`, async ({
		page,
	}) => {
		const address = await link(page).inputValue();
		await holdFrames(page);
		await follow(page, address.slice(0, address.length - cut));
		await expect(notice(page)).toContainText(text);
		await runFrames(page);
		await expect(notice(page)).toContainText(text);
	});

test("the notice of the start does not return after it was outdated early", async ({
	page,
}) => {
	const address = await link(page).inputValue();
	// The address loses the link.
	await page.goto(address);
	await holdFrames(page);
	await follow(page, "#");
	await expect.poll(() => new URL(page.url()).hash).toBe("");
	await runFrames(page);
	await expect(notice(page)).toBeEmpty();
	// The palette is changed, and the change is undone.
	await page.goto(address);
	await page.reload();
	await page.getByRole("button", { name: "Add color" }).click();
	await page.getByRole("button", { name: "Undo" }).click();
	await runFrames(page);
	await expect(notice(page)).toBeEmpty();
});
