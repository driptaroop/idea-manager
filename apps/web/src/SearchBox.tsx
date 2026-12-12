import { readIdeaQuery, writeIdeaQuery } from "@idea-manager/shared";
import { Search } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { navigate, useRoute, useSearch } from "./router.ts";
import styles from "./SearchBox.module.css";
import { useShortcut } from "./shortcuts.ts";

const DELAY_MS = 250;

/**
 * Search in the header. On the Dashboard it narrows the list as you type, keeping the URL in step;
 * from an Idea page it takes you to the Dashboard with the search applied.
 */
export function SearchBox() {
	const route = useRoute();
	const search = useSearch();
	const onDashboard = route.page === "dashboard";
	const urlQ = onDashboard ? (new URLSearchParams(search).get("q") ?? "") : "";
	const [text, setText] = useState(urlQ);
	const lastSent = useRef(urlQ);
	const input = useRef<HTMLInputElement>(null);
	useShortcut("/", () => input.current?.select());

	// When the URL changes from elsewhere (Back, removing the search chip, leaving the Dashboard), follow it.
	useEffect(() => {
		if (urlQ !== lastSent.current) {
			lastSent.current = urlQ;
			setText(urlQ);
		}
	}, [urlQ]);

	function apply(value: string) {
		const q = value.trim();
		if (q === urlQ.trim() && onDashboard) return;
		// Through the shared reader/writer, so the URL is in the same canonical form the other controls make.
		const current = readIdeaQuery(new URLSearchParams(onDashboard ? search : "")).query;
		lastSent.current = q;
		const next = writeIdeaQuery({ ...current, q }).toString();
		// The first keystroke adds a history entry (Back returns to the unsearched list); refining replaces it.
		navigate(next ? `/?${next}` : "/", { replace: onDashboard && urlQ !== "" });
	}

	useEffect(() => {
		if (text.trim() === urlQ.trim() || (!onDashboard && !text.trim())) return;
		const timer = setTimeout(() => apply(text), DELAY_MS);
		return () => clearTimeout(timer);
	});

	return (
		<search className={styles.search}>
			<form
				className={styles.form}
				onSubmit={(e: FormEvent) => {
					e.preventDefault();
					apply(text);
				}}
			>
				<Search aria-hidden size={16} className={styles.icon} />
				<input
					ref={input}
					type="search"
					aria-keyshortcuts="/"
					className={styles.input}
					aria-label="Search ideas"
					placeholder="Search ideas"
					value={text}
					onChange={(e) => setText(e.target.value)}
				/>
			</form>
		</search>
	);
}
