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

// The Dashboard view last shown, filters and all, so "back to all ideas" returns to it.
let dashboardUrl = "/";
const setCurrent = (url: string) => {
	if (new URL(url, "http://x").pathname === "/") dashboardUrl = url;
	return url;
};
/** Where "All ideas" leads: the Dashboard as it was last shown. */
export const lastDashboardUrl = () => dashboardUrl;

// Back/forward can't be cancelled, so when a blocker refuses, put the old URL back.
let current = typeof window === "undefined" ? "/" : setCurrent(window.location.pathname + window.location.search);
if (typeof window !== "undefined") {
	window.addEventListener("popstate", () => {
		const next = window.location.pathname + window.location.search;
		if (next !== current && !allowed()) {
			history.pushState(null, "", current);
			return;
		}
		current = setCurrent(next);
		notify();
	});
}

/**
 * Goes to `to` (a path with an optional query string). `replace` updates the current history entry
 * instead of adding one, for changes like typing in search that shouldn't each need a Back press.
 */
export function navigate(to: string, { replace = false }: { replace?: boolean } = {}): void {
	if (to === current) return;
	if (!allowed()) return;
	const samePage = new URL(to, window.location.origin).pathname === window.location.pathname;
	history[replace ? "replaceState" : "pushState"](null, "", to);
	current = setCurrent(to);
	if (!samePage) window.scrollTo(0, 0);
	notify();
}

const subscribe = (listener: () => void) => {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
};

/** The current query string, e.g. "?status=raw&q=grep" (or ""), re-rendering when it changes. */
export function useSearch(): string {
	return useSyncExternalStore(subscribe, () => window.location.search);
}

export function useRoute(): Route {
	const pathname = useSyncExternalStore(subscribe, () => window.location.pathname);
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
