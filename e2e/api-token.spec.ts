import { expect, test } from "@playwright/test";
import { AUTH_PORT, AUTH_TOKEN } from "../playwright.config.ts";

// Against the second server, which has an API token set.
test.use({ baseURL: `http://127.0.0.1:${AUTH_PORT}` });

test("asks for the token once, remembers it, refuses a wrong one, and can forget it", async ({ page }) => {
	const title = `Token test ${Date.now().toString(36)}${test.info().repeatEachIndex}`;
	await page.request.post("/api/v1/ideas", {
		headers: { authorization: `Bearer ${AUTH_TOKEN}` },
		data: { title, shortDescription: "Behind a token", kind: "tool" },
	});

	await page.goto("/");
	const prompt = page.getByRole("dialog", { name: "This server needs an API token" });
	await expect(prompt).toBeVisible();
	const field = prompt.getByLabel("API token");
	await expect(field).toBeFocused();

	// A blank answer is caught in the form; a wrong token comes back with a message.
	await prompt.getByRole("button", { name: "Use token" }).click();
	await expect(field).toHaveAccessibleDescription("Enter the token");
	await field.fill("not-the-token");
	await prompt.getByRole("button", { name: "Use token" }).click();
	await expect(prompt.getByRole("alert")).toHaveText("That token wasn't accepted. Check it and try again.");

	await field.fill(AUTH_TOKEN);
	await prompt.getByRole("button", { name: "Use token" }).click();
	await expect(prompt).toHaveCount(0);
	await expect(page.getByRole("link", { name: title })).toBeVisible();

	// Remembered: a reload and a write need no second prompt.
	await page.reload();
	await expect(page.getByRole("link", { name: title })).toBeVisible();
	await page.getByRole("link", { name: title }).click();
	await page.getByRole("button", { name: "Archive" }).click();
	await expect(page.getByRole("main").getByRole("status")).toHaveText(`Archived “${title}”.`);
	await expect(prompt).toHaveCount(0);

	// Forgotten from the header menu: the server asks again.
	await page.getByRole("button", { name: "Menu" }).click();
	await page.getByRole("menuitem", { name: "Forget API token" }).click();
	await expect(prompt).toBeVisible();
	expect(await page.evaluate(() => localStorage.getItem("idea-manager.api-token"))).toBeNull();

	// Cancelling leaves the page saying what's needed.
	await prompt.getByRole("button", { name: "Cancel" }).click();
	await expect(page.getByText("This server needs an API token. Reload the page to enter it.")).toBeVisible();
});

test("no token prompt and no menu item when the server has no token", async ({ page }) => {
	await page.goto("http://127.0.0.1:18181/");
	await expect(page.getByRole("heading", { name: "All ideas" })).toBeAttached();
	await page.getByRole("button", { name: "Menu" }).click();
	await expect(page.getByRole("menuitem", { name: "Forget API token" })).toHaveCount(0);
	await expect(page.getByRole("dialog")).toHaveCount(0);
});
