import { expect, type Page, test } from "@playwright/test";
import { AUTH_PORT } from "../playwright.config.ts";
import { expectAccessible } from "./axe.ts";

/** Ideas covering every Status, with Tags, details, Competitors and Links, one Archived. */
async function seed(page: Page) {
	const word = `a11y${Date.now().toString(36)}${test.info().workerIndex}${test.info().repeatEachIndex}`;
	const statuses = ["raw", "exploring", "building", "shipped", "shelved", "rejected"] as const;
	const ids: string[] = [];
	for (const [i, status] of statuses.entries()) {
		const res = await page.request.post("/api/v1/ideas", {
			data: {
				title: `${word} ${status} idea`,
				shortDescription: `A ${status} idea with a longer line to read`,
				kind: i % 2 ? "product" : "tool",
				tags: [word, "cli"],
				pitch: "Fast **and** safe, with `code` and [a link](https://example.com).",
				risks: "- one\n- two",
				competitors: [{ name: "ripgrep", url: "https://github.com/BurntSushi/ripgrep", notes: "Fast" }],
				links: [{ label: "Notes", url: "https://example.com/notes" }],
			},
		});
		const idea = await res.json();
		ids.push(idea.id);
		if (status !== "raw") {
			await page.request.patch(`/api/v1/ideas/${idea.id}`, { data: { version: idea.version, status } });
		}
	}
	await page.request.post(`/api/v1/ideas/${ids[5]}/archive`);
	return { word, ids };
}

test("the Dashboard: rows, filters, menus and the add form with errors", async ({ page }) => {
	const { word } = await seed(page);
	await page.goto(`/?q=${word}&archived=all`);
	await expect(page.getByRole("list", { name: "Ideas" }).getByRole("heading", { level: 2 })).toHaveCount(6);
	await expectAccessible(page, "Dashboard with every Status and an Archived row");

	await page.getByRole("button", { name: "Status" }).click();
	await expect(page.getByRole("menu")).toBeVisible();
	await expectAccessible(page, "Status filter menu");
	await page.keyboard.press("Escape");

	await page.getByRole("button", { name: "Menu" }).click();
	await expectAccessible(page, "Header menu");
	await page.keyboard.press("Escape");

	await page.goto(`/?q=${word}zzz`);
	await expect(page.getByText("No ideas match these filters.")).toBeVisible();
	await expectAccessible(page, "No matches");

	await page.getByRole("banner").getByRole("button", { name: "Add idea" }).click();
	const form = page.getByRole("form", { name: "Add idea" });
	await form.getByRole("button", { name: "Add idea" }).click();
	await expect(form.getByText("Required").first()).toBeVisible();
	await expectAccessible(page, "Add form with errors");
});

test("the Idea page: details, Status menu, editing, archived, delete dialog", async ({ page }) => {
	const { ids } = await seed(page);
	await page.goto(`/ideas/${ids[1]}`);
	await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
	await expectAccessible(page, "Idea page");

	await page.getByRole("button", { name: "Change status" }).click();
	await expectAccessible(page, "Status menu");
	await page.keyboard.press("Escape");

	await page.getByRole("button", { name: "Edit" }).click();
	await expect(page.getByRole("form", { name: "Edit idea" })).toBeVisible();
	await expectAccessible(page, "Edit form");
	await page.getByRole("button", { name: "Cancel" }).click();

	await page.goto(`/ideas/${ids[5]}`);
	await expect(page.getByText("Archived.", { exact: false }).first()).toBeVisible();
	await expectAccessible(page, "Archived Idea page");
	await page.getByRole("button", { name: "Delete permanently" }).click();
	await expect(page.getByRole("alertdialog")).toBeVisible();
	await expectAccessible(page, "Delete dialog");
});

test("dialogs: keyboard shortcuts and the API token prompt", async ({ page }) => {
	await page.goto("/");
	await page.keyboard.press("?");
	await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeVisible();
	await expectAccessible(page, "Shortcuts dialog");

	await page.goto(`http://127.0.0.1:${AUTH_PORT}/`);
	const prompt = page.getByRole("dialog", { name: "This server needs an API token" });
	await prompt.getByRole("button", { name: "Use token" }).click();
	await expect(prompt.getByLabel("API token")).toHaveAccessibleDescription("Enter the token");
	await expectAccessible(page, "Token prompt with an error");
});

test("reduced motion turns off the stamp press", async ({ page }) => {
	const { ids } = await seed(page);
	const stampDuration = async () => {
		await page.goto(`/ideas/${ids[0]}`);
		await page.getByRole("button", { name: "Change status" }).click();
		await page.getByRole("menuitemradio", { name: "Building" }).click();
		const stamp = page.getByRole("article").locator("[data-land]");
		await expect(stamp).toBeVisible();
		const seconds = await stamp.evaluate((el) => Number.parseFloat(getComputedStyle(el).animationDuration));
		await page.request.patch(`/api/v1/ideas/${ids[0]}`, {
			data: { version: (await (await page.request.get(`/api/v1/ideas/${ids[0]}`)).json()).version, status: "raw" },
		});
		return seconds;
	};
	expect(await stampDuration()).toBeCloseTo(0.15);
	await page.emulateMedia({ reducedMotion: "reduce" });
	expect(await stampDuration()).toBeLessThan(0.001);
});

test("reduced motion turns off the drag animations", async ({ page }) => {
	const { word } = await seed(page);
	/**
	 * Drags the second row above the first, counting the animations dnd-kit starts that last longer than 1ms
	 * (its drop is 250ms normally). Counted as they start, so a slow machine can't miss a short one.
	 */
	const animationsDuringDrag = async () => {
		await page.goto(`/?q=${word}`);
		await page.evaluate(() => {
			const w = window as unknown as { animated: number };
			w.animated = 0;
			const animate = Element.prototype.animate;
			Element.prototype.animate = function (keyframes, options) {
				const duration = typeof options === "number" ? options : Number(options?.duration ?? 0);
				if (duration > 1) w.animated++;
				return animate.call(this, keyframes, options);
			};
		});
		const rows = page
			.getByRole("list", { name: "Ideas" })
			.getByRole("listitem")
			.filter({ has: page.getByRole("heading") });
		const handle = rows.nth(1).getByRole("button", { name: /^Reorder/ });
		const from = await handle.boundingBox();
		const to = await rows.nth(0).boundingBox();
		if (!from || !to) throw new Error("rows not laid out");
		await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
		await page.mouse.down();
		await page.mouse.move(from.x + from.width / 2, from.y - 10, { steps: 5 });
		await page.mouse.move(from.x + from.width / 2, to.y + 4, { steps: 15 });
		await page.mouse.up();
		await page.waitForTimeout(400); // longer than the drop animation
		return page.evaluate(() => (window as unknown as { animated: number }).animated);
	};
	expect(await animationsDuringDrag()).toBeGreaterThan(0);
	await page.emulateMedia({ reducedMotion: "reduce" });
	expect(await animationsDuringDrag()).toBe(0);
});
