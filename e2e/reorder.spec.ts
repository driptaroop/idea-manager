import { expect, type Page, test } from "@playwright/test";

/** Ideas A–D under a Tag unique to this test, so other tests' Ideas stay out of view. B and D also get `even`. */
async function seed(page: Page) {
	const tag = `ord${Date.now().toString(36)}${test.info().workerIndex}${test.info().repeatEachIndex}`;
	for (const code of ["A", "B", "C", "D"]) {
		const tags = code === "B" || code === "D" ? [tag, `${tag}-even`] : [tag];
		await page.request.post("/api/v1/ideas", {
			data: { title: `${tag} ${code}`, shortDescription: "Reorder test", kind: "tool", tags },
		});
	}
	return tag;
}

const order = async (page: Page, tag: string) =>
	(await page.getByRole("list", { name: "Ideas" }).getByRole("heading", { level: 2 }).allTextContents())
		.map((t) => t.replace(`${tag} `, ""))
		.join("");

test("Alt+Down and Alt+Up move the focused Idea, announce it, and the order survives reload", async ({ page }) => {
	const tag = await seed(page);
	await page.goto(`/?tag=${tag}`);
	await expect.poll(() => order(page, tag)).toBe("ABCD");

	const a = page.getByRole("link", { name: `${tag} A` });
	await a.focus();
	await expect(a).toBeFocused();
	await page.keyboard.press("Alt+ArrowDown");
	await page.keyboard.press("Alt+ArrowDown");
	await expect.poll(() => order(page, tag)).toBe("BCAD");
	await expect(a).toBeFocused();
	await expect(page.getByText(`Moved “${tag} A” at position 3 of 4`)).toBeAttached();

	await page.keyboard.press("Alt+ArrowUp");
	await expect.poll(() => order(page, tag)).toBe("BACD");

	await page.reload();
	await expect.poll(() => order(page, tag)).toBe("BACD");
});

test("dragging by the handle lifts the row and drops it in place, saved for reload", async ({ page }) => {
	const tag = await seed(page);
	await page.goto(`/?tag=${tag}`);
	await expect.poll(() => order(page, tag)).toBe("ABCD");

	const handle = page.getByRole("button", { name: `Reorder “${tag} D”` });
	const target = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: `${tag} A` }) });
	const from = await handle.boundingBox();
	const to = await target.boundingBox();
	if (!from || !to) throw new Error("rows not laid out");

	await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
	await page.mouse.down();
	await page.mouse.move(from.x + from.width / 2, from.y - 10, { steps: 5 });
	await expect(page.locator("li[data-dragging]:not([data-dnd-placeholder])")).toHaveCount(1);
	await page.mouse.move(from.x + from.width / 2, to.y + 4, { steps: 20 });
	await page.mouse.up();

	await expect.poll(() => order(page, tag)).toBe("DABC");
	await page.reload();
	await expect.poll(() => order(page, tag)).toBe("DABC");
});

test("moving in a filtered view lands next to the visible neighbour, leaving hidden Ideas in place", async ({
	page,
}) => {
	const tag = await seed(page);
	await page.goto(`/?tag=${tag}-even`);
	await expect.poll(() => order(page, tag)).toBe("BD");
	await page.getByRole("link", { name: `${tag} D` }).focus();
	await page.keyboard.press("Alt+ArrowUp");
	await expect.poll(() => order(page, tag)).toBe("DB");

	await page.goto(`/?tag=${tag}`);
	await expect.poll(() => order(page, tag)).toBe("ADBC");
});

test("a move the server refuses rolls back with a message", async ({ page }) => {
	const tag = await seed(page);
	await page.route("**/api/v1/ideas/*/move", (route) =>
		route.fulfill({
			status: 503,
			contentType: "application/problem+json",
			json: { type: "about:blank", title: "Service unavailable", status: 503 },
		}),
	);
	await page.goto(`/?tag=${tag}`);
	await expect.poll(() => order(page, tag)).toBe("ABCD");
	await page.getByRole("link", { name: `${tag} A` }).focus();
	await page.keyboard.press("Alt+ArrowDown");
	await expect(page.getByRole("alert")).toContainText(`Couldn't move “${tag} A”: Service unavailable`);
	await expect.poll(() => order(page, tag)).toBe("ABCD");
});

test("reordering is only offered in Priority order", async ({ page }) => {
	const tag = await seed(page);
	await page.goto(`/?tag=${tag}&sort=title`);
	await expect.poll(() => order(page, tag)).toBe("ABCD");
	await expect(page.getByRole("button", { name: /^Reorder/ })).toHaveCount(0);
	await page.getByRole("link", { name: `${tag} A` }).focus();
	await page.keyboard.press("Alt+ArrowDown");
	await expect.poll(() => order(page, tag)).toBe("ABCD");
});
