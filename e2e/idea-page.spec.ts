import { type APIRequestContext, expect, type Page, test } from "@playwright/test";

async function seed(request: APIRequestContext, extra: Record<string, unknown> = {}) {
	const title = `idea ${test.info().testId} ${Date.now()}`;
	const res = await request.post("/api/v1/ideas", {
		data: { title, shortDescription: "Seeded for the Idea page", kind: "tool", ...extra },
	});
	expect(res.status()).toBe(201);
	return (await res.json()) as { id: string; title: string; version: number };
}

const card = (page: Page) => page.getByRole("article");

test("open an Idea from the Dashboard and fill a detail through its prompt", async ({ page, request }) => {
	const idea = await seed(request, { pitch: "Fast **and** safe" });
	await page.goto(`/?q=${encodeURIComponent(idea.title)}`);
	await page.getByRole("link", { name: idea.title }).click();
	await expect(page).toHaveURL(`/ideas/${idea.id}`);
	await expect(page.getByRole("heading", { level: 1, name: idea.title })).toBeVisible();
	await expect(card(page).getByText("Kind: Tool")).toBeVisible();
	await expect(card(page).locator("strong", { hasText: "and" })).toBeVisible();

	await page.getByRole("button", { name: "Add Gap: What isn't being solved today?" }).click();
	const form = page.getByRole("form", { name: "Edit idea" });
	await expect(form.getByLabel("Gap", { exact: true })).toBeFocused();
	await form.getByLabel("Gap", { exact: true }).fill("- no TUI\n- no preview");
	await form.getByRole("group", { name: "Gap: write or preview" }).getByRole("button", { name: "Preview" }).click();
	await expect(form.getByRole("listitem")).toHaveCount(2);
	await form.getByRole("button", { name: "Save changes" }).click();

	await expect(card(page).getByRole("listitem").filter({ hasText: "no preview" })).toBeVisible();
	await page.reload();
	await expect(card(page).getByRole("listitem").filter({ hasText: "no TUI" })).toBeVisible();

	await page.getByRole("link", { name: "All ideas" }).click();
	await expect(page).toHaveURL("/");
	await page.goBack();
	await expect(page.getByRole("heading", { level: 1, name: idea.title })).toBeVisible();
});

test("untrusted markdown is shown safely", async ({ page, request }) => {
	const idea = await seed(request, {
		risks:
			'<img src=x onerror="window.__pwned=1"> [bad](javascript:window.__pwned=1) [ok](https://example.com) ![i](https://example.com/i.png)',
	});
	await page.goto(`/ideas/${idea.id}`);
	await expect(card(page).getByRole("link", { name: "ok" })).toHaveAttribute("target", "_blank");
	await expect(card(page).getByRole("link", { name: "ok" })).toHaveAttribute("rel", "noopener noreferrer");
	await expect(card(page).getByRole("link", { name: "bad" })).toHaveCount(0);
	await expect(card(page).getByText("bad", { exact: true })).toBeVisible();
	await expect(card(page).locator("img")).toHaveCount(0);
	expect(await page.evaluate(() => (window as { __pwned?: number }).__pwned)).toBeUndefined();
});

test("change the Status", async ({ page, request }) => {
	const idea = await seed(request);
	await page.goto(`/ideas/${idea.id}`);
	await expect(card(page).getByText("Status: Raw")).toBeVisible();
	await page.getByRole("button", { name: "Change status" }).click();
	await page.getByRole("menuitemradio", { name: "Shelved" }).click();
	await expect(card(page).getByText("Status: Shelved")).toBeVisible();
	await page.reload();
	await expect(card(page).getByText("Status: Shelved")).toBeVisible();
});

test("unsaved edits are guarded when leaving", async ({ page, request }) => {
	const idea = await seed(request);
	await page.goto(`/?q=${encodeURIComponent(idea.title)}`);
	await page.getByRole("link", { name: idea.title }).click();
	await page.getByRole("button", { name: "Edit" }).click();
	const form = page.getByRole("form", { name: "Edit idea" });
	await form.getByLabel("Title").fill("half-typed");

	const dialogs: string[] = [];
	page.once("dialog", (d) => {
		dialogs.push(d.message());
		void d.dismiss();
	});
	await page.getByRole("link", { name: "All ideas" }).click();
	await expect(form.getByLabel("Title")).toHaveValue("half-typed");
	await expect(page).toHaveURL(`/ideas/${idea.id}`);
	expect(dialogs).toEqual(["Leave without saving? Your changes will be lost."]);

	// The browser's Back button is guarded too.
	page.once("dialog", (d) => void d.dismiss());
	await page.goBack();
	await expect(form.getByLabel("Title")).toHaveValue("half-typed");

	page.once("dialog", (d) => void d.accept());
	await page.getByRole("link", { name: "All ideas" }).click();
	// Back to the Dashboard as it was left, search included.
	await expect(page).toHaveURL(`/?q=${encodeURIComponent(idea.title)}`);
	await expect(page.getByRole("link", { name: idea.title })).toBeVisible();
});

test("a conflicting edit keeps your text and explains what happened", async ({ page, request }) => {
	const idea = await seed(request);
	await page.goto(`/ideas/${idea.id}`);
	await page.getByRole("button", { name: "Edit" }).click();
	const form = page.getByRole("form", { name: "Edit idea" });
	await form.getByLabel("Pitch", { exact: true }).fill("my careful pitch");

	// Meanwhile an agent changes the Idea through the API.
	const res = await request.patch(`/api/v1/ideas/${idea.id}`, { data: { version: 1, title: "renamed by agent" } });
	expect(res.status()).toBe(200);

	await form.getByRole("button", { name: "Save changes" }).click();
	await expect(form.getByRole("alert")).toContainText("This idea changed since you opened it");
	await expect(form.getByLabel("Pitch", { exact: true })).toHaveValue("my careful pitch");

	page.once("dialog", (d) => void d.accept());
	await form.getByRole("button", { name: "Reload latest" }).click();
	await expect(page.getByRole("heading", { level: 1, name: "renamed by agent" })).toBeVisible();
	await expect(page.getByRole("button", { name: /Add Pitch/ })).toBeVisible();
});

test("add an Idea with details from the start", async ({ page }) => {
	const title = `detailed ${Date.now()}`;
	await page.goto(`/?q=${encodeURIComponent(title)}`);
	await page.getByRole("button", { name: "Add idea" }).click();
	const form = page.getByRole("form", { name: "Add idea" });
	await expect(form.getByLabel("Pitch", { exact: true })).toHaveCount(0);
	await form.getByRole("button", { name: /Add details/ }).click();
	await form.getByLabel("Title").fill(title);
	await form.getByLabel("Short description").fill("Has a USP");
	await form.getByLabel("Kind").selectOption("product");
	await form.getByLabel("USP", { exact: true }).fill("Nobody else does it");
	await form.getByRole("button", { name: "Add idea" }).click();

	await page.getByRole("link", { name: title }).click();
	await expect(card(page).getByText("Nobody else does it")).toBeVisible();
});
