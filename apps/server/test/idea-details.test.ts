import { Idea, LONG_FIELDS, ProblemDetails } from "@idea-manager/shared";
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

async function create(extra: Record<string, unknown> = {}) {
	const res = await server.post("/api/v1/ideas", { ...base, ...extra });
	expect(res.status).toBe(201);
	return Idea.parse(await res.json());
}

async function problemOf(res: Response, status: number) {
	expect(res.status).toBe(status);
	expect(res.headers.get("content-type")).toContain("application/problem+json");
	return ProblemDetails.parse(await res.json());
}

describe("long fields", () => {
	it("are null until filled in", async () => {
		const idea = await create();
		for (const f of LONG_FIELDS) expect(idea[f]).toBeNull();
	});

	it("can be set when creating, and blank ones are stored as null", async () => {
		const idea = await create({ pitch: "## Why\n\n- fast", gap: "   ", usp: "Live preview" });
		expect(idea).toMatchObject({ pitch: "## Why\n\n- fast", gap: null, usp: "Live preview" });
	});

	it("accept 20,000 characters and reject one more", async () => {
		const idea = await create({ risks: "x".repeat(20_000) });
		expect(idea.risks).toHaveLength(20_000);
		const body = await problemOf(await server.post("/api/v1/ideas", { ...base, risks: "x".repeat(20_001) }), 422);
		expect(body.errors).toEqual([{ field: "risks", message: "Must be at most 20000 characters" }]);
	});
});

describe("GET /api/v1/ideas/:id", () => {
	it("returns the Idea", async () => {
		const idea = await create({ pitch: "p" });
		expect(Idea.parse(await (await server.get(`/api/v1/ideas/${idea.id}`)).json())).toEqual(idea);
	});

	it("is 404 for an unknown or malformed id", async () => {
		await problemOf(await server.get("/api/v1/ideas/01a26b20-dd2a-7570-905e-b60c65bf06ba"), 404);
		await problemOf(await server.get("/api/v1/ideas/not-an-id"), 404);
	});
});

describe("PATCH /api/v1/ideas/:id", () => {
	it("changes only the fields sent, bumps the version and updatedAt", async () => {
		const idea = await create({ pitch: "keep me" });
		await new Promise((r) => setTimeout(r, 5));
		const res = await server.patch(`/api/v1/ideas/${idea.id}`, {
			version: 1,
			title: "  tuigrep 2  ",
			status: "exploring",
			gap: "No good TUI exists",
		});
		expect(res.status).toBe(200);
		const updated = Idea.parse(await res.json());
		expect(updated).toMatchObject({
			title: "tuigrep 2",
			status: "exploring",
			gap: "No good TUI exists",
			pitch: "keep me",
			shortDescription: base.shortDescription,
			version: 2,
			createdAt: idea.createdAt,
		});
		expect(updated.updatedAt > idea.updatedAt).toBe(true);
		expect(Idea.parse(await (await server.get(`/api/v1/ideas/${idea.id}`)).json())).toEqual(updated);
	});

	it("allows any Status to change to any other", async () => {
		const idea = await create();
		let version = idea.version;
		for (const status of ["rejected", "exploring", "shipped", "raw"]) {
			const res = await server.patch(`/api/v1/ideas/${idea.id}`, { version, status });
			const next = Idea.parse(await res.json());
			expect(next.status).toBe(status);
			version = next.version;
		}
	});

	it("clears a long field when sent blank or null", async () => {
		const idea = await create({ pitch: "p", risks: "r" });
		const res = await server.patch(`/api/v1/ideas/${idea.id}`, { version: 1, pitch: "", risks: null });
		expect(Idea.parse(await res.json())).toMatchObject({ pitch: null, risks: null });
	});

	it("rejects a stale version with 409 and the current version, without changing anything", async () => {
		const idea = await create();
		await server.patch(`/api/v1/ideas/${idea.id}`, { version: 1, title: "agent edit" });

		const body = await problemOf(await server.patch(`/api/v1/ideas/${idea.id}`, { version: 1, title: "my edit" }), 409);
		expect(body.currentVersion).toBe(2);
		const now = Idea.parse(await (await server.get(`/api/v1/ideas/${idea.id}`)).json());
		expect(now).toMatchObject({ title: "agent edit", version: 2 });
	});

	it("lets only one of two simultaneous updates from the same version win", async () => {
		const idea = await create();
		const results = await Promise.all(
			["a", "b", "c"].map((t) => server.patch(`/api/v1/ideas/${idea.id}`, { version: 1, title: t })),
		);
		expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409]);
	});

	it("names read-only fields instead of changing them", async () => {
		const idea = await create();
		const body = await problemOf(
			await server.patch(`/api/v1/ideas/${idea.id}`, {
				version: 1,
				id: "x",
				source: "me",
				archived: true,
				createdAt: "2020-01-01T00:00:00Z",
				updatedAt: "2020-01-01T00:00:00Z",
			}),
			422,
		);
		expect(body.errors?.map((e) => [e.field, e.message])).toEqual([
			["id", "Can't be changed"],
			["source", "Can't be changed"],
			["archived", "Can't be changed"],
			["createdAt", "Can't be changed"],
			["updatedAt", "Can't be changed"],
		]);
	});

	it("requires a version and validates every field", async () => {
		const idea = await create();
		const body = await problemOf(
			await server.patch(`/api/v1/ideas/${idea.id}`, { title: "", status: "done", kind: "app", colour: 1 }),
			422,
		);
		expect(body.errors).toEqual(
			expect.arrayContaining([
				{ field: "version", message: "Required" },
				{ field: "title", message: "Required" },
				{ field: "status", message: "Must be one of raw, exploring, building, shipped, shelved, rejected" },
				{ field: "kind", message: "Must be one of startup, product, tool, other" },
				{ field: "colour", message: "Unknown field" },
			]),
		);
	});

	it("is 404 for an unknown Idea and 400 for a body that isn't JSON", async () => {
		await problemOf(
			await server.patch("/api/v1/ideas/01a26b20-dd2a-7570-905e-b60c65bf06ba", { version: 1, title: "x" }),
			404,
		);
		const idea = await create();
		await problemOf(await server.patch(`/api/v1/ideas/${idea.id}`, "{nope"), 400);
	});

	it("is documented in the OpenAPI spec", async () => {
		const doc = (await (await server.get("/api/v1/openapi.json")).json()) as {
			paths: Record<string, Record<string, unknown>>;
			components: { schemas: Record<string, { required?: string[] }> };
		};
		expect(Object.keys(doc.paths["/ideas/{id}"] ?? {})).toEqual(expect.arrayContaining(["get", "patch"]));
		expect(doc.components.schemas.IdeaUpdate?.required).toEqual(["version"]);
	});
});
