import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Idea, IdeaList, ProblemDetails } from "@idea-manager/shared";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DB_FILE } from "../src/storage/sqlite.ts";
import { startTestServer, type TestServer } from "./helpers.ts";

let server: TestServer;
let ids: Map<string, string>;

/** Ideas A–E in that order; B and D are tagged `x`, so the filtered view `tag=x` shows only B, D. */
beforeEach(async () => {
	server = await startTestServer();
	ids = new Map();
	for (const code of ["A", "B", "C", "D", "E"]) {
		const tags = code === "B" || code === "D" ? ["x"] : [];
		const res = await server.post("/api/v1/ideas", { title: code, shortDescription: "d", kind: "tool", tags });
		ids.set(code, Idea.parse(await res.json()).id);
	}
});
afterEach(() => server.stop());

const id = (code: string) => ids.get(code) as string;

async function order(search = "") {
	const list = IdeaList.parse(await (await server.get(`/api/v1/ideas${search}`)).json());
	return list.items.map((i) => i.title).join("");
}

async function move(code: string, body: unknown) {
	return server.post(`/api/v1/ideas/${id(code)}/move`, body);
}

describe("POST /ideas/:id/move", () => {
	it("starts in the order Ideas were added, which is the default sort", async () => {
		expect(await order()).toBe("ABCDE");
		expect(await order("?sort=priority&order=asc")).toBe("ABCDE");
		expect(await order("?sort=priority&order=desc")).toBe("EDCBA");
	});

	it("places an Idea directly before or after another", async () => {
		expect((await move("E", { before: id("A") })).status).toBe(200);
		expect(await order()).toBe("EABCD");
		expect((await move("A", { after: id("C") })).status).toBe(200);
		expect(await order()).toBe("EBCAD");
		expect((await move("E", { after: id("D") })).status).toBe(200);
		expect(await order()).toBe("BCADE");
	});

	it("bumps only the moved Idea's version and updatedAt, without needing a version", async () => {
		const before = IdeaList.parse(await (await server.get("/api/v1/ideas")).json()).items;
		const res = await move("C", { before: id("A") });
		const moved = Idea.parse(await res.json());
		const was = before.find((i) => i.id === moved.id) as Idea;
		expect(moved.version).toBe(was.version + 1);
		expect(moved.updatedAt > was.updatedAt).toBe(true);
		const after = IdeaList.parse(await (await server.get("/api/v1/ideas")).json()).items;
		for (const other of after.filter((i) => i.id !== moved.id)) {
			expect(other.version).toBe(1);
		}
	});

	it("moving within a filtered view lands next to the visible neighbour and leaves the rest alone", async () => {
		expect(await order("?tag=x")).toBe("BD");
		// Drag D above B in the filtered view: D goes directly before B overall; A, C, E don't move.
		await move("D", { before: id("B") });
		expect(await order("?tag=x")).toBe("DB");
		expect(await order()).toBe("ADBCE");
		// And back below B: directly after B, not at the end of the list.
		await move("D", { after: id("B") });
		expect(await order()).toBe("ABDCE");
	});

	it("can move relative to an Archived Idea, which keeps its place", async () => {
		const db = new DatabaseSync(join(server.dataDir, DB_FILE));
		db.prepare("UPDATE ideas SET archived = 1 WHERE id = ?").run(id("C"));
		db.close();
		expect((await move("A", { after: id("C") })).status).toBe(200);
		expect(await order()).toBe("BCADE");
	});

	it("is a no-op in order when an Idea is moved to where it already is", async () => {
		await move("B", { after: id("A") });
		await move("B", { before: id("C") });
		expect(await order()).toBe("ABCDE");
	});

	it("keeps a stable order through many moves into the same gap", async () => {
		for (let i = 0; i < 40; i++) {
			await move(i % 2 ? "D" : "E", { after: id("A") });
		}
		// The last two moves put D right after A, after E had just gone there.
		expect(await order()).toBe("ADEBC");
	});

	it("puts new Ideas at the bottom, after Ideas moved there", async () => {
		await move("A", { after: id("E") });
		await server.post("/api/v1/ideas", { title: "F", shortDescription: "d", kind: "tool" });
		expect(await order()).toBe("BCDEAF");
	});

	it.each([
		["neither field", {}, "(body)", "Give exactly one of `before` or `after`"],
		["both fields", { before: "x", after: "y" }, "(body)", "Give exactly one of `before` or `after`"],
		["a value that isn't an id", { after: 12 }, "after", "Must be an Idea id"],
		["an unknown field", { after: "0193e7a4-0000-7000-8000-000000000000", version: 1 }, "version", "Unknown field"],
		["an array", [], "(body)", "Must be an object with `before` or `after`"],
	])("rejects %s with 422", async (_, body, field, message) => {
		const res = await move("A", body);
		expect(res.status).toBe(422);
		expect(ProblemDetails.parse(await res.json()).errors).toContainEqual({ field, message });
	});

	it("rejects a target that doesn't exist, or the Idea itself, with 422", async () => {
		const missing = await move("A", { before: "0193e7a4-0000-7000-8000-000000000000" });
		expect(missing.status).toBe(422);
		expect(ProblemDetails.parse(await missing.json()).errors).toEqual([
			{ field: "before", message: "No Idea has this id" },
		]);
		const self = await move("A", { after: id("A") });
		expect(self.status).toBe(422);
		expect(ProblemDetails.parse(await self.json()).errors).toEqual([
			{ field: "after", message: "Can't move an Idea relative to itself" },
		]);
		expect(await order()).toBe("ABCDE");
	});

	it("answers 404 for an unknown Idea and 400 for a body that isn't JSON", async () => {
		const res = await server.post("/api/v1/ideas/0193e7a4-0000-7000-8000-000000000000/move", { before: id("A") });
		expect(res.status).toBe(404);
		expect((await move("A", "{not json")).status).toBe(400);
	});

	it("is documented in the OpenAPI spec", async () => {
		// biome-ignore lint/suspicious/noExplicitAny: walking a JSON document
		const spec: any = await (await server.get("/api/v1/openapi.json")).json();
		expect(spec.paths["/ideas/{id}/move"].post.operationId).toBe("moveIdea");
		expect(spec.components.schemas.IdeaMove.anyOf ?? spec.components.schemas.IdeaMove.oneOf).toHaveLength(2);
	});
});
