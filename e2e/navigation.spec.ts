// SPDX-License-Identifier: AGPL-3.0-or-later
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const PARTS = [
	"Palette",
	"Next color",
	"Contrast",
	"Groups",
	"Trial",
	"Saved palettes",
	"Export",
	"Share",
];
const list = (page: Page) =>
	page.getByRole("navigation", { name: "Parts of the application" });

test.beforeEach(async ({ page }) => {
	await page.goto("./");
});

test("the list names all parts in their order", async ({ page }) => {
	await expect(list(page).getByRole("link")).toHaveText(PARTS);
	const headings = page.locator("#app > section > h2");
	await expect(headings).toHaveText([
		"Palette",
		"Color: primary",
		...PARTS.slice(1),
	]);
});

test("each part can be reached with the keyboard", async ({ page }) => {
	await page
		.getByRole("button", { name: "Remove highlight", exact: true })
		.click();
	const address = page.url();
	for (const name of PARTS) {
		await list(page).getByRole("link", { name, exact: true }).press("Enter");
		const heading = page.getByRole("heading", { level: 2, name, exact: true });
		await expect(heading).toBeFocused();
		await expect(heading).toBeInViewport({ ratio: 1 });
		// The bar must not cover the heading.
		const bar = await list(page).boundingBox();
		const box = await heading.boundingBox();
		expect((box?.y ?? 0) >= (bar?.y ?? 0) + (bar?.height ?? 0)).toBe(true);
		// The edge can lie between two pixels.
		await expect(list(page)).toBeInViewport({ ratio: 0.95 });
	}
	expect(page.url()).toBe(address);
	await expect(
		page.getByRole("button", { name: "Edit highlight" }),
	).toHaveCount(0);
});

test("a shared palette stays in the address", async ({ page }) => {
	const address = await page.getByLabel("Link to this palette").inputValue();
	await page.goto(address);
	await page.reload();
	await list(page).getByRole("link", { name: "Export" }).click();
	expect(page.url()).toBe(address);
});

test("small screens have the list at the top, and words stay whole", async ({
	page,
}) => {
	await page.setViewportSize({ width: 320, height: 640 });
	await list(page).getByRole("link", { name: "Groups" }).click();
	await expect(
		page.getByRole("heading", { level: 2, name: "Groups" }),
	).toBeInViewport();
	await expect(list(page)).not.toBeInViewport();
	const row = page
		.getByRole("region", { name: "signals", exact: true })
		.getByRole("rowheader", { name: "Normal" });
	expect((await row.boundingBox())?.height).toBeLessThan(60);
	const { violations } = await new AxeBuilder({ page })
		.exclude("iframe")
		.analyze();
	expect(violations).toEqual([]);
	expect(
		await page.evaluate(
			() => document.documentElement.scrollWidth <= window.innerWidth,
		),
	).toBe(true);
});

for (const [name, style] of [
	["", "html {}"],
	// WebKit ignores the space that is reserved for the bar.
	[" without reserved space", "html { scroll-padding: 0 !important }"],
] as const)
	test(`the bar never covers the focused control${name}`, async ({ page }) => {
		// A low window leaves the least space next to the bar.
		await page.setViewportSize({ width: 1280, height: 480 });
		await page.addStyleTag({ content: style });
		await page.getByRole("link", { name: "Source code" }).focus();
		const hidden: string[] = [];
		let visited = 0;
		for (let i = 0; i < 200; i++) {
			await page.keyboard.press("Shift+Tab");
			const state = await page.evaluate(async () => {
				// The page may correct the position in the next frame.
				for (let frame = 0; frame < 2; frame++)
					await new Promise((done) => requestAnimationFrame(done));
				const { activeElement } = document;
				const bar = document.querySelector(".parts");
				if (!bar || !activeElement || activeElement === document.body)
					return "end";
				if (bar.contains(activeElement)) return "end";
				const covered =
					activeElement.getBoundingClientRect().bottom <=
					bar.getBoundingClientRect().bottom;
				return covered
					? (activeElement.getAttribute("aria-label") ?? activeElement.id)
					: "";
			});
			if (state === "end") break;
			visited += 1;
			if (state) hidden.push(state);
		}
		expect(hidden).toEqual([]);
		// Otherwise the loop would prove nothing.
		expect(visited).toBeGreaterThan(40);
	});

test("a bar with several lines does not cover the headings", async ({
	page,
}) => {
	await page.setViewportSize({ width: 768, height: 600 });
	await page.addStyleTag({
		content: "* { letter-spacing: 0.12em; word-spacing: 0.16em }",
	});
	await list(page).getByRole("link", { name: "Trial" }).click();
	const heading = page.getByRole("heading", { level: 2, name: "Trial" });
	await expect
		.poll(async () => {
			const bar = await list(page).boundingBox();
			const box = await heading.boundingBox();
			return (box?.y ?? 0) - ((bar?.y ?? 0) + (bar?.height ?? 0));
		})
		.toBeGreaterThanOrEqual(0);
});
