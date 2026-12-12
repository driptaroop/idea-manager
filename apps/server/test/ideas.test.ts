import { type buildOpenApi, Idea, IdeaList, ProblemDetails } from "@idea-manager/shared";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { startTestServer, type TestServer } from "./helpers.ts";

let server: TestServer;
beforeEach(async () => {
	server = await startTestServer();
});
afterEach(async () => {
	await server.stop();
});

const valid = { title: "tuigrep", shortDescription: "A TUI for interactive grep", kind: "tool" };

async function expectProblem(res: Response, status: number) {
	expect(res.status).toBe(status);
	expect(res.headers.get("content-type")).toContain("application/problem+json");
	const body = ProblemDetails.parse(await res.json());
	expect(body.status).toBe(status);
	return body;
}

describe("POST /api/v1/ideas", () => {
	it("creates an Idea with server-assigned defaults", async () => {
		const res = await server.post("/api/v1/ideas", valid);
		expect(res.status).toBe(201);
		const idea = Idea.parse(await res.json());
		expect(idea).toMatchObject({ ...valid, status: "raw", source: "manual", archived: false, version: 1 });
		expect(idea.id[14]).toBe("7"); // UUIDv7
		expect(idea.createdAt).toBe(idea.updatedAt);
	});

	it("records the Source an external app sends", async () => {
		const res = await server.post("/api/v1/ideas", { ...valid, source: "research-agent" });
		expect(Idea.parse(await res.json()).source).toBe("research-agent");
	});

	it("trims text fields", async () => {
		const res = await server.post("/api/v1/ideas", { ...valid, title: "  spaced  " });
		expect(Idea.parse(await res.json()).title).toBe("spaced");
	});

	it.each([
		["title", 120],
		["shortDescription", 280],
		["source", 100],
	])("accepts %s at %i characters and rejects one more", async (field, max) => {
		const ok = await server.post("/api/v1/ideas", { ...valid, [field]: "x".repeat(max) });
		expect(ok.status).toBe(201);
		const tooLong = await server.post("/api/v1/ideas", { ...valid, [field]: "x".repeat(max + 1) });
		const body = await expectProblem(tooLong, 422);
		expect(body.errors).toEqual([{ field, message: `Must be at most ${max} characters` }]);
	});

	it("lists every failing field, including unknown ones", async () => {
		const res = await server.post("/api/v1/ideas", { title: "   ", kind: "app", colour: "red" });
		const body = await expectProblem(res, 422);
		expect(body.errors).toEqual(
			expect.arrayContaining([
				{ field: "title", message: "Required" },
				{ field: "shortDescription", message: "Required" },
				{ field: "kind", message: "Must be one of startup, product, tool, other" },
				{ field: "colour", message: "Unknown field" },
			]),
		);
	});

	it("rejects a body that isn't JSON", async () => {
		await expectProblem(await server.post("/api/v1/ideas", "{not json"), 400);
	});

	it("doesn't let a client set server-owned fields", async () => {
		const res = await server.post("/api/v1/ideas", { ...valid, status: "shipped", version: 9 });
		const body = await expectProblem(res, 422);
		expect(body.errors?.map((e) => e.field).sort()).toEqual(["status", "version"]);
	});
});

describe("GET /api/v1/ideas", () => {
	it("is empty at first", async () => {
		expect(IdeaList.parse(await (await server.get("/api/v1/ideas")).json())).toEqual({
			items: [],
			total: 0,
			limit: 50,
			offset: 0,
		});
	});

	it("lists created Ideas in Priority order (oldest first until ticket 07)", async () => {
		for (const title of ["one", "two", "three"]) await server.post("/api/v1/ideas", { ...valid, title });
		const list = IdeaList.parse(await (await server.get("/api/v1/ideas")).json());
		expect(list.total).toBe(3);
		expect(list.items.map((i) => i.title)).toEqual(["one", "two", "three"]);
	});
});

describe("other endpoints", () => {
	it("reports health", async () => {
		const res = await server.get("/api/v1/health");
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ status: "ok" });
	});

	it("serves an OpenAPI 3.1 document describing the Idea routes", async () => {
		const doc = (await (await server.get("/api/v1/openapi.json")).json()) as ReturnType<typeof buildOpenApi>;
		expect(doc.openapi).toBe("3.1.0");
		expect(Object.keys(doc.paths)).toEqual(expect.arrayContaining(["/ideas", "/health"]));
		expect(doc.components.schemas.IdeaCreate.required).toEqual(["title", "shortDescription", "kind"]);
	});

	it("answers unknown API routes with Problem Details", async () => {
		await expectProblem(await server.get("/api/v1/nope"), 404);
		await expectProblem(await server.get("/api/v2/ideas"), 404);
	});
});
