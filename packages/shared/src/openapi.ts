import { z } from "zod";
import { Idea, IdeaCreate, IdeaList, IdeaUpdate, ProblemDetails } from "./idea.ts";
import { TagList } from "./tags.ts";

const schema = (s: z.ZodType, io: "input" | "output" = "output") => {
	const { $schema: _, ...rest } = z.toJSONSchema(s, { io, unrepresentable: "any" });
	return rest;
};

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
	return {
		openapi: "3.1.0",
		info: {
			title: "Idea Manager API",
			version,
			description: "Capture, read and organise Ideas. Errors use RFC 9457 Problem Details.",
		},
		servers: [{ url: "/api/v1" }],
		paths: {
			"/ideas": {
				get: {
					operationId: "listIdeas",
					summary: "List Ideas",
					responses: { "200": json("IdeaList", "The Ideas") },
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
			},
			"/tags": {
				get: {
					operationId: "listTags",
					summary: "Every Tag in use, with how many Ideas have it",
					description: "Sorted by count, most used first, then by name. Useful for suggestions and filters.",
					responses: { "200": json("TagList", "The Tags") },
				},
			},
			"/health": {
				get: {
					operationId: "health",
					summary: "Liveness check",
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
				IdeaList: schema(IdeaList),
				TagList: schema(TagList),
				ProblemDetails: schema(ProblemDetails),
			},
		},
	};
}
