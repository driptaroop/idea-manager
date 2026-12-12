import { z } from "zod";
import { Idea, IdeaCreate, IdeaList, ProblemDetails } from "./idea.ts";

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
				IdeaList: schema(IdeaList),
				ProblemDetails: schema(ProblemDetails),
			},
		},
	};
}
