import { useEffect, useRef } from "react";

/*
 * Single-key shortcuts (`n`, `/`, `j`, `k`, `e`, `?`, Esc). They only fire when nothing else wants the
 * key: not while typing in a field, not inside a dialog or menu, and never with Ctrl, Alt or Meta held,
 * so browser and screen-reader shortcuts keep working. (Screen readers in browse mode keep plain letter
 * keys for themselves, so those don't reach the page at all.)
 */

export const SHORTCUTS = [
	{ keys: ["n"], action: "Add an idea" },
	{ keys: ["/"], action: "Search" },
	{ keys: ["j", "k"], action: "Next or previous idea in the list" },
	{ keys: ["Enter"], action: "Open the focused idea" },
	{ keys: ["Alt", "↑ / ↓"], action: "Move the focused idea up or down the priority order", together: true },
	{ keys: ["e"], action: "Edit the open idea" },
	{ keys: ["Esc"], action: "Cancel editing, or go back to all ideas" },
	{ keys: ["?"], action: "Show these shortcuts" },
] as const;

/** True when a key press belongs to whatever has focus, not to the page's shortcuts. */
export function isTyping(target: EventTarget | null): boolean {
	if (!(target instanceof HTMLElement)) return false;
	if (target.isContentEditable) return true;
	if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
	if (target instanceof HTMLInputElement) {
		return !["checkbox", "radio", "button", "submit", "reset", "range", "color", "file"].includes(target.type);
	}
	return target.closest('[role="combobox"], [role="textbox"], [role="listbox"]') !== null;
}

const insideOverlay = (target: EventTarget | null) =>
	target instanceof Element && target.closest('[role="dialog"], [role="alertdialog"], [role="menu"]') !== null;

/**
 * Runs `handler` when `key` (as in KeyboardEvent.key) is pressed on the page, unless typing, a modifier,
 * or an open dialog or menu says otherwise. Pass `enabled: false` to switch it off.
 */
export function useShortcut(key: string, handler: (event: KeyboardEvent) => void, enabled = true): void {
	const latest = useRef(handler);
	latest.current = handler;
	useEffect(() => {
		if (!enabled) return;
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key !== key || event.defaultPrevented || event.repeat) return;
			if (event.ctrlKey || event.metaKey || event.altKey) return;
			if (isTyping(event.target) || insideOverlay(event.target)) return;
			if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
			event.preventDefault();
			latest.current(event);
		};
		document.addEventListener("keydown", onKeyDown);
		return () => document.removeEventListener("keydown", onKeyDown);
	}, [key, enabled]);
}
