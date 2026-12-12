import { expect, type Page, test } from "@playwright/test";
import { expectAccessible } from "./axe.ts";

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });

/** Fails if the page scrolls sideways. */
async function expectNoSidewaysScroll(page: Page, where: string) {
	const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
	expect(overflow, `${where} scrolls sideways by ${overflow}px`).toBeLessThanOrEqual(0);
}

/**
 * Every visible control is at least 24×24 px (WCAG 2.2 2.5.8), except links inside running text, which
 * the criterion exempts. Lists what's too small, with its size.
 */
async function expectTouchTargets(page: Page, where: string) {
	const small = await page.evaluate(() => {
		const controls = document.querySelectorAll<HTMLElement>(
			'button, a[href], input:not([type="hidden"]), select, textarea, [role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"]',
		);
		return [...controls]
			.filter((el) => {
				const r = el.getBoundingClientRect();
				if (r.width === 0 || r.height === 0 || getComputedStyle(el).visibility === "hidden") return false;
				if (el.closest(".visually-hidden")) return false;
				// Inline links in a sentence (rendered markdown, notices) are exempt.
				if (el.tagName === "A" && getComputedStyle(el).display === "inline" && el.closest("p, li, dd")) return false;
				// A checkbox inside its label counts the label as its target.
				if (el instanceof HTMLInputElement && el.type === "checkbox" && el.closest("label")) return false;
				return r.width < 24 || r.height < 24;
			})
			.map((el) => {
				const r = el.getBoundingClientRect();
				return `${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 30)}" ${Math.round(r.width)}×${Math.round(r.height)}`;
			});
	});
	expect(small, `${where}: controls under 24×24`).toEqual([]);
}

async function check(page: Page, where: string) {
	await expectNoSidewaysScroll(page, where);
	await expectTouchTargets(page, where);
	await expectAccessible(page, `${where} at 375px`);
}

test("Dashboard, add form and Idea page work at 375px wide", async ({ page }) => {
	const word = `mob${Date.now().toString(36)}${test.info().repeatEachIndex}`;
	const long = `${word} a-very-long-unbroken-title-that-could-push-the-layout-sideways-on-a-phone`;
	const res = await page.request.post("/api/v1/ideas", {
		data: {
			title: long,
			shortDescription: "Short description that wraps over a couple of lines on a narrow phone screen",
			kind: "tool",
			tags: [word, "a-rather-long-tag-name"],
			pitch:
				"Some `inline code` and a [link](https://example.com) in a sentence.\n\n```\nconst wide = 'a code block wider than the phone screen, which must scroll inside itself';\n```\n\n| Competitor | Pricing | Licence | Notes |\n|---|---|---|---|\n| ripgrep | free | MIT or Unlicense | very fast, no preview pane at all |",
			competitors: [{ name: "ripgrep", url: "https://github.com/BurntSushi/ripgrep" }],
			links: [{ label: "A link", url: "https://example.com/a/very/long/path/that/goes/on/and/on" }],
		},
	});
	const idea = await res.json();

	await page.goto(`/?q=${word}`);
	await expect(page.getByRole("link", { name: long })).toBeVisible();
	await check(page, "Dashboard");

	// Add an Idea by touch.
	await page.getByRole("banner").getByRole("button", { name: "Add idea" }).tap();
	const form = page.getByRole("form", { name: "Add idea" });
	await expect(form.getByLabel("Title")).toBeFocused();
	await check(page, "Add form");
	await form.getByLabel("Title").fill(`${word} added on a phone`);
	await form.getByLabel("Short description").fill("Captured in a few taps");
	await form.getByLabel("Kind").selectOption("product");
	await form.getByRole("button", { name: "Add idea" }).tap();
	await expect(page.getByRole("link", { name: `${word} added on a phone` })).toBeVisible();

	await page.goto(`/ideas/${idea.id}`);
	await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
	await check(page, "Idea page");

	await page.getByRole("button", { name: "Edit" }).tap();
	await expect(page.getByRole("form", { name: "Edit idea" })).toBeVisible();
	await check(page, "Edit form");
});
