import { z } from "zod";
import { Idea, IdeaCreate, IdeaList, IdeaMove, IdeaUpdate, KINDS, ProblemDetails, STATUSES } from "./idea.ts";
import { ARCHIVED_VIEWS, PAGE, SORTS } from "./query.ts";
import { SourceList, TagList } from "./tags.ts";

const schema = (s: z.ZodType, io: "input" | "output" = "output") => {
	const { $schema: _, ...rest } = z.toJSONSchema(s, { io, unrepresentable: "any" });
	return rest;
};

const queryParam = (name: string, description: string, schema: object) => ({
	name,
	in: "query",
	required: false,
	description,
	schema,
});
/** A repeatable query parameter: `?kind=tool&kind=product`. */
const listParam = (name: string, description: string, items: object) => ({
	...queryParam(name, `${description} Repeat to give several.`, { type: "array", items }),
	style: "form",
	explode: true,
});

const problem = (description: string) => ({
	description,
	content: { "application/problem+json": { schema: { $ref: "#/components/schemas/ProblemDetails" } } },
});

const json = (ref: string, description: string) => ({
	description,
	content: { "application/json": { schema: { $ref: `#/components/schemas/${ref}` } } },
});

/** The OpenAPI 3.1 document for /api/v1, generated from the same schemas the server validates with. */
export function buildOpenApi(version: string) {
	const doc = {
		openapi: "3.1.0",
		info: {
			title: "Idea Manager API",
			version,
			description:
				"Capture, read and organise Ideas. Errors use RFC 9457 Problem Details. When the server has an API " +
				"token set, every request except `/health` must send it as `Authorization: Bearer <token>`; " +
				"without one the API is open.",
		},
		// Either scheme satisfies it: the token is needed only when the server has one set.
		security: [{ bearerAuth: [] }, {}],
		servers: [{ url: "/api/v1" }],
		paths: {
			"/ideas": {
				get: {
					operationId: "listIdeas",
					summary: "List Ideas, filtered, searched, sorted and paginated",
					description:
						"Values of one filter are OR-ed (`status=raw&status=exploring`); different filters are AND-ed; " +
						"several `tag` values are AND-ed (an Idea must have every listed Tag). Ties in any sort fall back " +
						"to Priority order. Unknown parameters are rejected with 422, so a typo can't silently widen the list.",
					parameters: [
						listParam("kind", "Only these Kinds.", { type: "string", enum: [...KINDS] }),
						listParam("status", "Only these Statuses.", { type: "string", enum: [...STATUSES] }),
						listParam("tag", "Only Ideas with every one of these Tags (normalised like stored Tags).", {
							type: "string",
						}),
						listParam("source", "Only Ideas from these Sources (exact match).", { type: "string" }),
						queryParam("q", "Case-insensitive text search over title, Short description and Pitch.", {
							type: "string",
						}),
						queryParam(
							"archived",
							"Which Ideas to list: `false` leaves out Archived Ideas, `true` lists only them, `all` lists both.",
							{ type: "string", enum: [...ARCHIVED_VIEWS], default: "false" },
						),
						queryParam("sort", "What to sort by. Status sorts in lifecycle order (Raw first).", {
							type: "string",
							enum: [...SORTS],
							default: "priority",
						}),
						queryParam(
							"order",
							"Sort direction. Defaults to each sort's natural one: newest first for `created` and `updated`, otherwise ascending.",
							{ type: "string", enum: ["asc", "desc"] },
						),
						queryParam("limit", "Page size.", {
							type: "integer",
							minimum: 1,
							maximum: PAGE.maxLimit,
							default: PAGE.defaultLimit,
						}),
						queryParam("offset", "How many matching Ideas to skip.", { type: "integer", minimum: 0, default: 0 }),
					],
					responses: {
						"200": json("IdeaList", "One page of matching Ideas, with the total that match"),
						"422": problem("A parameter is unknown or has a bad value; `errors` lists each"),
					},
				},
				post: {
					operationId: "createIdea",
					summary: "Add an Idea",
					requestBody: {
						required: true,
						content: { "application/json": { schema: { $ref: "#/components/schemas/IdeaCreate" } } },
					},
					responses: {
						"201": json("Idea", "The created Idea"),
						"400": problem("The body isn't valid JSON"),
						"422": problem("The body failed validation; `errors` lists each field"),
					},
				},
			},
			"/ideas/{id}": {
				parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
				get: {
					operationId: "getIdea",
					summary: "Get one Idea",
					responses: { "200": json("Idea", "The Idea"), "404": problem("No Idea has this id") },
				},
				patch: {
					operationId: "updateIdea",
					summary: "Change some of an Idea's fields",
					description:
						"Send only the fields to change, plus the `version` you last read. If the Idea has changed since, " +
						"the update is rejected with 409 and `currentVersion`; fetch it again and reapply. " +
						"Blank long fields are stored as null. `id`, `source`, `archived` and timestamps can't be changed here.",
					requestBody: {
						required: true,
						content: { "application/json": { schema: { $ref: "#/components/schemas/IdeaUpdate" } } },
					},
					responses: {
						"200": json("Idea", "The updated Idea, with its new version"),
						"400": problem("The body isn't valid JSON"),
						"404": problem("No Idea has this id"),
						"409": problem("The Idea changed since `version`; `currentVersion` says what it is now"),
						"422": problem("The body failed validation; `errors` lists each field"),
					},
				},
				delete: {
					operationId: "deleteIdea",
					summary: "Permanently delete an Archived Idea",
					description:
						"Deletes the Idea with its Tags, Competitors and Links. This can't be undone. Only an Archived " +
						"Idea can be deleted: archive it first.",
					responses: {
						"204": { description: "The Idea is gone" },
						"404": problem("No Idea has this id"),
						"409": problem("The Idea isn't Archived"),
					},
				},
			},
			"/ideas/{id}/archive": {
				parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
				post: {
					operationId: "archiveIdea",
					summary: "Archive an Idea",
					description:
						"Hides the Idea from the default list. Its Status and place in the Priority order stay as they " +
						"were. Bumps `version` and `updatedAt`; archiving an Archived Idea changes nothing.",
					responses: { "200": json("Idea", "The Archived Idea"), "404": problem("No Idea has this id") },
				},
			},
			"/ideas/{id}/restore": {
				parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
				post: {
					operationId: "restoreIdea",
					summary: "Restore an Archived Idea",
					description:
						"Lists the Idea again, with the Status and place in the Priority order it had. Bumps `version` " +
						"and `updatedAt`; restoring an Idea that isn't Archived changes nothing.",
					responses: { "200": json("Idea", "The restored Idea"), "404": problem("No Idea has this id") },
				},
			},
			"/ideas/{id}/move": {
				parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
				post: {
					operationId: "moveIdea",
					summary: "Reorder an Idea in the Priority order",
					description:
						"Places this Idea directly before or after another Idea in the overall Priority order, which " +
						"includes Ideas hidden by filters and Archived Ideas. No other Idea moves. To move an Idea within " +
						"a filtered list, name its new visible neighbour. Bumps `version` and `updatedAt`, but needs no " +
						"`version`, since it only changes order.",
					requestBody: {
						required: true,
						content: { "application/json": { schema: { $ref: "#/components/schemas/IdeaMove" } } },
					},
					responses: {
						"200": json("Idea", "The moved Idea, with its new version"),
						"400": problem("The body isn't valid JSON"),
						"404": problem("No Idea has this id"),
						"422": problem("The body failed validation, names this Idea itself, or names an Idea that doesn't exist"),
					},
				},
			},
			"/tags": {
				get: {
					operationId: "listTags",
					summary: "Every Tag in use, with how many Ideas have it",
					description: "Sorted by count, most used first, then by name. Useful for suggestions and filters.",
					responses: { "200": json("TagList", "The Tags") },
				},
			},
			"/sources": {
				get: {
					operationId: "listSources",
					summary: "Every Source in use, with how many Ideas have it",
					description: "Sorted by count, most used first, then by name. Useful for the Source filter.",
					responses: { "200": json("SourceList", "The Sources") },
				},
			},
			"/backup": {
				get: {
					operationId: "downloadBackup",
					summary: "Download a snapshot of all data",
					description:
						"A consistent SQLite snapshot of every Idea, Archived ones included, taken while the server keeps " +
						"running, as `idea-manager-<UTC timestamp>.sqlite`. To restore: stop the server, put the file in " +
						"the data directory as `idea-manager.sqlite`, and start it again.",
					responses: {
						"200": {
							description: "The snapshot, as an attachment",
							content: { "application/vnd.sqlite3": { schema: { type: "string", format: "binary" } } },
						},
					},
				},
			},
			"/health": {
				get: {
					operationId: "health",
					summary: "Liveness check",
					description: "Never needs the API token.",
					security: [],
					responses: { "200": { description: "The server is up" } },
				},
			},
			"/openapi.json": {
				get: {
					operationId: "openapi",
					summary: "This document",
					responses: { "200": { description: "The OpenAPI document" } },
				},
			},
		},
		components: {
			schemas: {
				Idea: schema(Idea),
				IdeaCreate: schema(IdeaCreate, "input"),
				IdeaUpdate: schema(IdeaUpdate, "input"),
				IdeaMove: schema(IdeaMove, "input"),
				IdeaList: schema(IdeaList),
				TagList: schema(TagList),
				SourceList: schema(SourceList),
				ProblemDetails: schema(ProblemDetails),
			},
			securitySchemes: {
				bearerAuth: {
					type: "http",
					scheme: "bearer",
					description: "The server's API token (`IDEA_MANAGER_API_TOKEN`), when one is set.",
				},
			},
		},
	};
	// Every operation that needs the token can answer 401.
	for (const [path, item] of Object.entries(doc.paths)) {
		if (path === "/health") continue;
		for (const operation of Object.values(item)) {
			if (typeof operation === "object" && "responses" in operation) {
				(operation.responses as Record<string, unknown>)["401"] = problem(
					"The server has an API token and the request didn't send it, or sent a wrong one",
				);
			}
		}
	}
	return doc;
}
