import { expect, type Page, test } from "@playwright/test";

/** Ideas with a Tag unique to this test, so other tests' Ideas don't get in the way. */
async function seed(page: Page) {
	const tag = `dash${Date.now().toString(36)}${test.info().workerIndex}`;
	const ideas = [
		{ title: `${tag} zebra`, kind: "tool", status: "raw", pitch: "Uses grep under the hood" },
		{ title: `${tag} alpha`, kind: "product", status: "exploring" },
		{ title: `${tag} mango`, kind: "tool", status: "shipped" },
	];
	for (const i of ideas) {
		const res = await page.request.post("/api/v1/ideas", {
			data: { title: i.title, shortDescription: "Dashboard test", kind: i.kind, tags: [tag], pitch: i.pitch },
		});
		const created = (await res.json()) as { id: string };
		if (i.status !== "raw") {
			await page.request.patch(`/api/v1/ideas/${created.id}`, { data: { version: 1, status: i.status } });
		}
	}
	return tag;
}

const titles = (page: Page) =>
	page.getByRole("list", { name: "Ideas" }).getByRole("heading", { level: 2 }).allTextContents();

test("filter, search and sort live in the URL and survive reload and Back", async ({ page }) => {
	const tag = await seed(page);
	await page.goto(`/?tag=${tag}`);
	await expect.poll(() => titles(page)).toEqual([`${tag} zebra`, `${tag} alpha`, `${tag} mango`]);

	await page.getByRole("button", { name: "Kind" }).click();
	await page.getByRole("menuitemcheckbox", { name: "Tool" }).click();
	await page.keyboard.press("Escape");
	await expect(page).toHaveURL(`/?kind=tool&tag=${tag}`);
	await expect.poll(() => titles(page)).toEqual([`${tag} zebra`, `${tag} mango`]);

	await page.getByLabel("Sort by").selectOption("title");
	await expect.poll(() => titles(page)).toEqual([`${tag} mango`, `${tag} zebra`]);
	await page.getByRole("button", { name: /^A to Z/ }).click();
	await expect.poll(() => titles(page)).toEqual([`${tag} zebra`, `${tag} mango`]);
	await expect(page).toHaveURL(`/?kind=tool&tag=${tag}&sort=title&order=desc`);

	// Search matches the Pitch too, and joins the URL.
	await page.getByRole("searchbox", { name: "Search ideas" }).fill("GREP");
	await expect.poll(() => titles(page)).toEqual([`${tag} zebra`]);
	await expect(page).toHaveURL(`/?kind=tool&tag=${tag}&q=GREP&sort=title&order=desc`);

	await page.reload();
	await expect.poll(() => titles(page)).toEqual([`${tag} zebra`]);
	await expect(page.getByRole("searchbox", { name: "Search ideas" })).toHaveValue("GREP");
	await expect(page.getByLabel("Sort by")).toHaveValue("title");
	await expect(page.getByRole("button", { name: "Kind 1 selected" })).toBeVisible();

	// Back undoes the search (refining it didn't add history entries), then the order.
	await page.goBack();
	await expect.poll(() => titles(page)).toEqual([`${tag} zebra`, `${tag} mango`]);
	await expect(page.getByRole("searchbox", { name: "Search ideas" })).toHaveValue("");
	await page.goBack();
	await expect.poll(() => titles(page)).toEqual([`${tag} mango`, `${tag} zebra`]);
});

test("active filters can be removed one by one or cleared, and an empty result says so", async ({ page }) => {
	const tag = await seed(page);
	await page.goto(`/?tag=${tag}&status=shipped&status=exploring`);
	await expect(page.getByText("2 ideas match")).toBeVisible();

	await page.getByRole("button", { name: "Remove filter Status: Shipped" }).click();
	await expect.poll(() => titles(page)).toEqual([`${tag} alpha`]);
	await expect(page).toHaveURL(`/?status=exploring&tag=${tag}`);

	await page.getByRole("searchbox", { name: "Search ideas" }).fill("nothing matches this");
	await expect(page.getByText("No ideas match these filters.")).toBeVisible();
	await page.getByRole("button", { name: "Clear filters" }).click();
	await expect(page).toHaveURL("/");
	await expect(page.getByRole("searchbox", { name: "Search ideas" })).toHaveValue("");
	await expect(page.getByRole("link", { name: `${tag} alpha` })).toBeVisible();
});

test("searching from an Idea page goes to the Dashboard with the search applied", async ({ page }) => {
	const tag = await seed(page);
	await page.goto(`/?tag=${tag}`);
	await page.getByRole("link", { name: `${tag} alpha` }).click();
	await expect(page.getByRole("heading", { level: 1, name: `${tag} alpha` })).toBeVisible();
	await page.getByRole("searchbox", { name: "Search ideas" }).fill(`${tag} mango`);
	await expect(page).toHaveURL(`/?q=${tag}+mango`);
	await expect.poll(() => titles(page)).toEqual([`${tag} mango`]);
});

test("the Dashboard refetches when the window regains focus", async ({ page }) => {
	const tag = await seed(page);
	await page.goto(`/?tag=${tag}`);
	await expect.poll(() => titles(page)).toHaveLength(3);
	// An agent adds an Idea while the user is elsewhere.
	await page.request.post("/api/v1/ideas", {
		data: { title: `${tag} from agent`, shortDescription: "Added by an agent", kind: "other", tags: [tag] },
	});
	await page.evaluate(() => window.dispatchEvent(new Event("focus")));
	await expect(page.getByRole("link", { name: `${tag} from agent` })).toBeVisible();
});

test("an empty Dashboard invites adding the first Idea", async ({ page }) => {
	await page.route(/\/api\/v1\/ideas(\?.*)?$/, (route) =>
		route.fulfill({ json: { items: [], total: 0, limit: 200, offset: 0 } }),
	);
	await page.goto("/");
	await expect(page.getByText(/No ideas yet/)).toBeVisible();
	await expect(page.getByRole("region", { name: "Sort and filter" })).toHaveCount(0);
	await page.getByRole("main").getByRole("button", { name: "Add idea" }).click();
	await expect(page.getByRole("form", { name: "Add idea" })).toBeVisible();
});
