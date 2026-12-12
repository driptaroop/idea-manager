import { type MouseEvent, useEffect, useSyncExternalStore } from "react";

/*
 * A tiny router for the app's two pages (`/` and `/ideas/:id`). It also lets a page block
 * navigation while it has unsaved changes, which a general-purpose router makes awkward.
 */

export type Route = { page: "dashboard" } | { page: "idea"; id: string } | { page: "not-found" };

export function parseRoute(pathname: string): Route {
	if (pathname === "/") return { page: "dashboard" };
	const idea = /^\/ideas\/([^/]+)\/?$/.exec(pathname);
	if (idea?.[1]) return { page: "idea", id: decodeURIComponent(idea[1]) };
	return { page: "not-found" };
}

export const ideaPath = (id: string) => `/ideas/${encodeURIComponent(id)}`;

const listeners = new Set<() => void>();
const notify = () => {
	for (const l of listeners) l();
};

/** A blocker returns true to let navigation continue. */
type Blocker = () => boolean;
const blockers = new Set<Blocker>();
const allowed = () => [...blockers].every((b) => b());

// Back/forward can't be cancelled, so when a blocker refuses, put the old URL back.
let current = typeof window === "undefined" ? "/" : window.location.pathname + window.location.search;
if (typeof window !== "undefined") {
	window.addEventListener("popstate", () => {
		const next = window.location.pathname + window.location.search;
		if (next !== current && !allowed()) {
			history.pushState(null, "", current);
			return;
		}
		current = next;
		notify();
	});
}

export function navigate(to: string): void {
	if (to === current) return;
	if (!allowed()) return;
	history.pushState(null, "", to);
	current = to;
	window.scrollTo(0, 0);
	notify();
}

export function useRoute(): Route {
	const pathname = useSyncExternalStore(
		(listener) => {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		() => window.location.pathname,
	);
	return parseRoute(pathname);
}

/** For <a href> links: handle plain left clicks in-app, leave modified clicks (new tab etc.) to the browser. */
export function linkClick(to: string) {
	return (event: MouseEvent<HTMLAnchorElement>) => {
		if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		event.preventDefault();
		navigate(to);
	};
}

/** While `when` is true, ask before leaving: in-app navigation, back/forward, reload or closing the tab. */
export function useUnsavedChangesGuard(when: boolean, message = "Leave without saving? Your changes will be lost.") {
	useEffect(() => {
		if (!when) return;
		const blocker: Blocker = () => window.confirm(message);
		const beforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
		blockers.add(blocker);
		window.addEventListener("beforeunload", beforeUnload);
		return () => {
			blockers.delete(blocker);
			window.removeEventListener("beforeunload", beforeUnload);
		};
	}, [when, message]);
}
