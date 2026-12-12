import { useSyncExternalStore } from "react";

/*
 * The API token, for a server that has one set (ADR 0003). It's kept in this browser so the user is
 * asked once. When the server answers 401, the API client asks for it through `askForToken`, and the
 * TokenPrompt dialog answers; every request that fails meanwhile waits on the same question.
 */

const KEY = "idea-manager.api-token";

export function getToken(): string | null {
	return localStorage.getItem(KEY);
}

export function forgetToken(): void {
	localStorage.removeItem(KEY);
}

/** What the prompt shows: `rejected` when the last token sent wasn't accepted. */
export type TokenRequest = { rejected: boolean };

let pending: { request: TokenRequest; promise: Promise<boolean>; answer: (gotOne: boolean) => void } | null = null;
const listeners = new Set<() => void>();
const notify = () => {
	for (const l of listeners) l();
};

/** Resolves true once the user has given a token to retry with, false if they cancelled. */
export function askForToken(rejected: boolean): Promise<boolean> {
	if (rejected) forgetToken();
	if (pending) {
		if (rejected && !pending.request.rejected) {
			pending.request = { rejected: true };
			notify();
		}
		return pending.promise;
	}
	let answer: (gotOne: boolean) => void = () => {};
	const promise = new Promise<boolean>((resolve) => {
		answer = resolve;
	});
	pending = { request: { rejected }, promise, answer };
	notify();
	return promise;
}

/** Called by the prompt: a token to save and retry with, or null to give up. */
export function answerTokenRequest(token: string | null): void {
	if (!pending) return;
	if (token) localStorage.setItem(KEY, token);
	const { answer } = pending;
	pending = null;
	notify();
	answer(token !== null);
}

const subscribe = (listener: () => void) => {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
};

/** The open question, if any, re-rendering when it changes. */
export function useTokenRequest(): TokenRequest | null {
	return useSyncExternalStore(subscribe, () => pending?.request ?? null);
}
