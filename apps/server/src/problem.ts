import type { FieldError, ProblemDetails } from "@idea-manager/shared";

/** An RFC 9457 Problem Details response. */
export function problem(
	status: number,
	title: string,
	extra: { detail?: string; errors?: FieldError[]; currentVersion?: number } = {},
): Response {
	const body: ProblemDetails = { type: "about:blank", title, status, ...extra };
	return new Response(JSON.stringify(body), {
		status,
		headers: { "content-type": "application/problem+json" },
	});
}
