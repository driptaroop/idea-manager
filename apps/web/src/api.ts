import {
	type FieldError,
	type Idea,
	type IdeaCreateInput,
	type IdeaList,
	type IdeaMove,
	type IdeaQuery,
	type IdeaUpdateInput,
	type ProblemDetails,
	type TagList,
	writeIdeaQuery,
} from "@idea-manager/shared";
import { askForToken, getToken } from "./token.ts";

/** A failed API call, carrying the server's Problem Details. */
export class ApiError extends Error {
	readonly problem: ProblemDetails;
	constructor(problem: ProblemDetails) {
		super(problem.detail ?? problem.title);
		this.problem = problem;
	}
	get fieldErrors(): FieldError[] {
		return this.problem.errors ?? [];
	}
}

/** A successful response, or an ApiError. Asks for the API token and retries when the server wants one. */
async function send(path: string, init?: RequestInit): Promise<Response> {
	let res: Response;
	const token = getToken();
	try {
		res = await fetch(`/api/v1${path}`, {
			...init,
			headers: {
				"content-type": "application/json",
				...(token ? { authorization: `Bearer ${token}` } : {}),
				...init?.headers,
			},
		});
	} catch {
		throw new ApiError({ type: "about:blank", title: "Can't reach the server", status: 0 });
	}
	// The server has an API token: ask for it, then try again with it.
	if (res.status === 401) {
		if (await askForToken(token !== null)) return send(path, init);
		throw new ApiError({
			type: "about:blank",
			title: "This server needs an API token",
			status: 401,
			detail: "This server needs an API token. Reload the page to enter it.",
		});
	}
	if (!res.ok) {
		const problem = (await res.json().catch(() => null)) as ProblemDetails | null;
		throw new ApiError(
			problem ?? { type: "about:blank", title: res.statusText || "Request failed", status: res.status },
		);
	}
	return res;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
	const res = await send(path, init);
	return (res.status === 204 ? undefined : await res.json()) as T;
}

export const api = {
	listIdeas: (query: Partial<IdeaQuery> = {}) => {
		const search = writeIdeaQuery(query).toString();
		return request<IdeaList>(`/ideas${search ? `?${search}` : ""}`);
	},
	createIdea: (input: IdeaCreateInput) => request<Idea>("/ideas", { method: "POST", body: JSON.stringify(input) }),
	listTags: () => request<TagList>("/tags"),
	/** Same shape as Tags: every Source in use, with counts. */
	listSources: () => request<TagList>("/sources"),
	getIdea: (id: string) => request<Idea>(`/ideas/${encodeURIComponent(id)}`),
	updateIdea: (id: string, changes: IdeaUpdateInput) =>
		request<Idea>(`/ideas/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(changes) }),
	moveIdea: (id: string, move: IdeaMove) =>
		request<Idea>(`/ideas/${encodeURIComponent(id)}/move`, { method: "POST", body: JSON.stringify(move) }),
	archiveIdea: (id: string) => request<Idea>(`/ideas/${encodeURIComponent(id)}/archive`, { method: "POST" }),
	restoreIdea: (id: string) => request<Idea>(`/ideas/${encodeURIComponent(id)}/restore`, { method: "POST" }),
	/** Only an Archived Idea can be deleted; the server answers 409 otherwise. */
	/** A snapshot of all data, with the file name the server gave it. */
	downloadBackup: async () => {
		const res = await send("/backup");
		const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1];
		return { blob: await res.blob(), name: name ?? "idea-manager.sqlite" };
	},
	deleteIdea: (id: string) => request<void>(`/ideas/${encodeURIComponent(id)}`, { method: "DELETE" }),
};
