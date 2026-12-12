import { expect, test } from "@playwright/test";

test("the theme follows the system by default and can be forced from the menu", async ({ page }) => {
	await page.emulateMedia({ colorScheme: "dark" });
	await page.goto("/");
	const html = page.locator("html");
	await expect(html).not.toHaveAttribute("data-theme");
	const background = () => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
	expect(await background()).toBe("rgb(21, 27, 39)"); // dark drawer

	await page.getByRole("button", { name: "Menu" }).click();
	await page.getByRole("menuitemradio", { name: "Light" }).click();
	await expect(html).toHaveAttribute("data-theme", "light");
	expect(await background()).toBe("rgb(230, 234, 232)"); // light drawer

	// Remembered across reloads, and applied before the app renders.
	await page.reload();
	await expect(html).toHaveAttribute("data-theme", "light");

	await page.getByRole("button", { name: "Menu" }).click();
	await expect(page.getByRole("menuitemradio", { name: "Light" })).toHaveAttribute("aria-checked", "true");
	await page.getByRole("menuitemradio", { name: "Match system" }).click();
	await expect(html).not.toHaveAttribute("data-theme");
	expect(await background()).toBe("rgb(21, 27, 39)");
});

test("the menu works from the keyboard", async ({ page }) => {
	await page.goto("/");
	await page.getByRole("button", { name: "Menu" }).focus();
	await page.keyboard.press("Enter");
	// Opening from the keyboard moves focus into the menu, onto the first item.
	await expect(page.getByRole("menuitemradio", { name: "Match system" })).toBeFocused();
	await page.keyboard.press("ArrowDown");
	await expect(page.getByRole("menuitemradio", { name: "Light" })).toBeFocused();
	await page.keyboard.press("Enter");
	await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
	await expect(page.getByRole("menu")).toBeHidden();
	await expect(page.getByRole("button", { name: "Menu" })).toBeFocused();
});

test("each row shows Kind, title, Short description, a Status stamp with its word, and the date updated", async ({
	page,
	request,
}) => {
	const title = `Stamp check ${test.info().workerIndex}-${Date.now()}`;
	const res = await request.post("/api/v1/ideas", {
		data: { title, shortDescription: "Has a Status stamp", kind: "product" },
	});
	expect(res.status()).toBe(201);
	await page.goto(`/?q=${encodeURIComponent(title)}`);
	const row = page.getByRole("list", { name: "Ideas" }).getByRole("listitem").filter({ hasText: title });
	await expect(row).toContainText("Product");
	await expect(row).toContainText("Has a Status stamp");
	await expect(row.getByText("Status: Raw")).toBeVisible();
	await expect(row.locator("time")).toHaveAttribute("datetime", /^\d{4}-\d{2}-\d{2}T/);
});

test("fonts are bundled, not loaded from a CDN, and ship with their licences", async ({ page, request }) => {
	const origins = new Set<string>();
	page.on("request", (req) => origins.add(new URL(req.url()).origin));
	await page.goto("/");
	await page.evaluate(() => document.fonts.ready);
	expect([...origins]).toEqual([new URL(page.url()).origin]);
	const loaded = await page.evaluate(() =>
		[...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replaceAll('"', "")),
	);
	expect(loaded).toEqual(expect.arrayContaining(["Literata Variable", "Atkinson Hyperlegible Next Variable"]));

	for (const font of ["literata", "atkinson-hyperlegible-next"]) {
		const license = await request.get(`/licenses/${font}-OFL.txt`);
		expect(license.ok()).toBe(true);
		expect(await license.text()).toContain("SIL Open Font License, Version 1.1");
	}
});
