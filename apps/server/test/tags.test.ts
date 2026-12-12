import { Idea, ProblemDetails, TagList } from "@idea-manager/shared";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { startTestServer, type TestServer } from "./helpers.ts";

let server: TestServer;
beforeEach(async () => {
	server = await startTestServer();
});
afterEach(async () => {
	await server.stop();
});

const base = { title: "tuigrep", shortDescription: "A TUI for grep", kind: "tool" };

async function create(tags?: unknown) {
	const res = await server.post("/api/v1/ideas", { ...base, ...(tags === undefined ? {} : { tags }) });
	expect(res.status).toBe(201);
	return Idea.parse(await res.json());
}

const tagCounts = async () => TagList.parse(await (await server.get("/api/v1/tags")).json()).items;

describe("Tags on Ideas", () => {
	it("start empty", async () => {
		expect((await create()).tags).toEqual([]);
	});

	it("are normalised and de-duplicated when written, and come back sorted", async () => {
		const idea = await create(["Rust", " rust ", "Dev Tools", "dev-tools", "CLI", "Open   Source"]);
		expect(idea.tags).toEqual(["cli", "dev-tools", "open-source", "rust"]);
		expect(Idea.parse(await (await server.get(`/api/v1/ideas/${idea.id}`)).json()).tags).toEqual(idea.tags);
		const listed = (await (await server.get("/api/v1/ideas")).json()) as { items: Idea[] };
		expect(listed.items[0]?.tags).toEqual(idea.tags);
	});

	it("are replaced as a set by PATCH, which bumps the version", async () => {
		const idea = await create(["rust", "cli"]);
		const res = await server.patch(`/api/v1/ideas/${idea.id}`, { version: 1, tags: ["CLI", "tui"] });
		expect(Idea.parse(await res.json())).toMatchObject({ tags: ["cli", "tui"], version: 2 });

		const untouched = await server.patch(`/api/v1/ideas/${idea.id}`, { version: 2, title: "renamed" });
		expect(Idea.parse(await untouched.json()).tags).toEqual(["cli", "tui"]);

		const cleared = await server.patch(`/api/v1/ideas/${idea.id}`, { version: 3, tags: [] });
		expect(Idea.parse(await cleared.json()).tags).toEqual([]);
	});

	it("allow 20 distinct Tags of up to 40 characters, counted after normalising", async () => {
		const twenty = Array.from({ length: 20 }, (_, i) => `tag-${i}`);
		expect((await create([...twenty, "TAG-0", " tag-1"])).tags).toHaveLength(20);
		expect((await create([`  ${"x".repeat(40)}  `])).tags).toEqual(["x".repeat(40)]);

		const res = await server.post("/api/v1/ideas", { ...base, tags: [...twenty, "one-more"] });
		expect(res.status).toBe(422);
		expect(ProblemDetails.parse(await res.json()).errors).toEqual([
			{ field: "tags", message: "Must have at most 20 Tags" },
		]);
	});

	it("reject blank, too long and non-text Tags by position", async () => {
		const res = await server.post("/api/v1/ideas", { ...base, tags: ["ok", "   ", "y".repeat(41), 7] });
		expect(res.status).toBe(422);
		expect(ProblemDetails.parse(await res.json()).errors).toEqual([
			{ field: "tags.1", message: "Required" },
			{ field: "tags.2", message: "Must be at most 40 characters" },
			{ field: "tags.3", message: "Must be text" },
		]);
		const notList = await server.post("/api/v1/ideas", { ...base, tags: "rust" });
		expect(ProblemDetails.parse(await notList.json()).errors).toEqual([{ field: "tags", message: "Must be a list" }]);
	});
});

describe("GET /api/v1/tags", () => {
	it("is empty with no Tags", async () => {
		expect(await tagCounts()).toEqual([]);
	});

	it("counts the Ideas using each Tag, most used first, then by name", async () => {
		const a = await create(["rust", "cli"]);
		await create(["Rust", "tui"]);
		await create(["rust", "CLI", "web"]);
		expect(await tagCounts()).toEqual([
			{ name: "rust", count: 3 },
			{ name: "cli", count: 2 },
			{ name: "tui", count: 1 },
			{ name: "web", count: 1 },
		]);

		// A Tag no Idea uses any more disappears.
		await server.patch(`/api/v1/ideas/${a.id}`, { version: 1, tags: ["rust"] });
		const res = await server.patch(`/api/v1/ideas/${a.id}`, { version: 2, tags: [] });
		expect(res.status).toBe(200);
		expect(await tagCounts()).toEqual([
			{ name: "rust", count: 2 },
			{ name: "cli", count: 1 },
			{ name: "tui", count: 1 },
			{ name: "web", count: 1 },
		]);
	});

	it("is documented in the OpenAPI spec", async () => {
		const doc = (await (await server.get("/api/v1/openapi.json")).json()) as {
			paths: Record<string, unknown>;
			components: { schemas: Record<string, { properties?: Record<string, unknown> }> };
		};
		expect(doc.paths["/tags"]).toBeDefined();
		expect(doc.components.schemas.TagList).toBeDefined();
		expect(doc.components.schemas.IdeaCreate?.properties?.tags).toMatchObject({ type: "array" });
		expect(doc.components.schemas.Idea?.properties?.tags).toMatchObject({ type: "array" });
	});
});
