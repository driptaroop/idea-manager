import { normalizeTag, TAG_LIMITS, type TagCount } from "@idea-manager/shared";
import { useCombobox, useMultipleSelection } from "downshift";
import { X } from "lucide-react";
import { type KeyboardEvent, useEffect, useMemo, useState } from "react";
import { api } from "./api.ts";
import formStyles from "./IdeaForm.module.css";
import styles from "./TagField.module.css";

/** A suggestion: an existing Tag (with how many Ideas use it) or the typed text as a new one. */
type Option = { name: string; count?: number };

const MAX_SUGGESTIONS = 8;
const bare = (tag: string) => tag.replaceAll("-", "");
const tooLong = (tag: string) => [...tag].length > TAG_LIMITS.length;

/**
 * The Tag field: an accessible combobox (Downshift) that suggests Tags already in use and accepts new ones.
 * What's typed is shown normalised, so "Dev Tools" visibly becomes the Tag "dev-tools".
 */
export function TagField({
	tags,
	onChange,
	error,
}: {
	tags: string[];
	onChange: (tags: string[]) => void;
	error?: string;
}) {
	const [known, setKnown] = useState<TagCount[]>([]);
	const [input, setInput] = useState("");

	useEffect(() => {
		// Suggestions are a convenience: if they can't load, new Tags can still be typed.
		api
			.listTags()
			.then((r) => setKnown(r.items))
			.catch(() => {});
	}, []);

	const typed = normalizeTag(input);
	const full = tags.length >= TAG_LIMITS.perIdea;

	const options = useMemo<Option[]>(() => {
		const rank = (t: TagCount) => (t.name === typed ? 0 : t.name.startsWith(typed) ? 1 : 2);
		const matches = known
			// Hyphens are ignored when matching, so "devtools" still suggests "dev-tools".
			.filter((t) => !tags.includes(t.name) && bare(t.name).includes(bare(typed)))
			.sort((a, b) => rank(a) - rank(b) || b.count - a.count || a.name.localeCompare(b.name))
			.slice(0, MAX_SUGGESTIONS);
		const isNew = typed !== "" && !tooLong(typed) && !tags.includes(typed) && !known.some((t) => t.name === typed);
		// Existing Tags first, so Enter reuses one rather than starting a near-duplicate; new is last.
		return isNew ? [...matches, { name: typed }] : matches;
	}, [known, tags, typed]);

	function add(name: string) {
		if (!name || tags.includes(name) || full || tooLong(name)) return;
		onChange([...tags, name].sort());
	}

	const { getSelectedItemProps, getDropdownProps, removeSelectedItem } = useMultipleSelection<string>({
		selectedItems: tags,
		onStateChange({ selectedItems, type }) {
			switch (type) {
				case useMultipleSelection.stateChangeTypes.SelectedItemKeyDownBackspace:
				case useMultipleSelection.stateChangeTypes.SelectedItemKeyDownDelete:
				case useMultipleSelection.stateChangeTypes.DropdownKeyDownBackspace:
				case useMultipleSelection.stateChangeTypes.FunctionRemoveSelectedItem:
					onChange(selectedItems ?? []);
					break;
			}
		},
	});

	const { isOpen, closeMenu, getLabelProps, getMenuProps, getInputProps, getItemProps, highlightedIndex } =
		useCombobox<Option>({
			items: options,
			itemToString: (o) => o?.name ?? "",
			inputValue: input,
			selectedItem: null,
			defaultHighlightedIndex: 0,
			inputId: "field-tags",
			stateReducer(_state, { type, changes }) {
				switch (type) {
					// After picking, clear the text and stay open for the next Tag.
					case useCombobox.stateChangeTypes.InputKeyDownEnter:
					case useCombobox.stateChangeTypes.ItemClick:
						return { ...changes, inputValue: "", isOpen: true };
					// Leaving the field keeps exactly what was typed (below), not whichever suggestion was highlighted.
					case useCombobox.stateChangeTypes.InputBlur:
						return { ...changes, inputValue: "", selectedItem: null };
					default:
						return changes;
				}
			},
			onStateChange({ type, selectedItem }) {
				switch (type) {
					case useCombobox.stateChangeTypes.InputKeyDownEnter:
					case useCombobox.stateChangeTypes.ItemClick:
						if (selectedItem) add(selectedItem.name);
						setInput("");
						break;
				}
			},
		});

	function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
		// A comma also finishes a Tag, as in most tag inputs.
		if (event.key === ",") {
			event.preventDefault();
			add(typed);
			setInput("");
			closeMenu();
		}
		// Enter on text that's already a Tag here would otherwise submit the whole form.
		if (event.key === "Enter" && typed !== "" && options.length === 0) {
			event.preventDefault();
			setInput("");
		}
	}

	const dropdown = getDropdownProps({ preventKeyAction: isOpen });

	const hintId = "field-tags-hint";
	const errorId = "field-tags-error";
	const hint = full
		? `That's the most an Idea can have (${TAG_LIMITS.perIdea}). Remove one to add another.`
		: tooLong(typed)
			? `Tags can be at most ${TAG_LIMITS.length} characters.`
			: typed && typed !== input.trim()
				? `Will be saved as “${typed}”.`
				: null;

	return (
		<div className={formStyles.field}>
			<div className={formStyles.label}>
				<label {...getLabelProps()} htmlFor="field-tags">
					Tags
				</label>
			</div>
			<div className={styles.body}>
				<div className={styles.box} data-invalid={Boolean(error) || undefined}>
					{tags.map((tag, index) => (
						<span
							key={tag}
							className={styles.chip}
							aria-description="Press Delete to remove"
							{...getSelectedItemProps({ selectedItem: tag, index })}
						>
							{tag}
							<button
								type="button"
								tabIndex={-1}
								className={styles.remove}
								aria-label={`Remove tag ${tag}`}
								onClick={(e) => {
									e.stopPropagation();
									removeSelectedItem(tag);
								}}
							>
								<X aria-hidden size={14} />
							</button>
						</span>
					))}
					<input
						{...getInputProps({
							...dropdown,
							// Ours first, then Downshift's Backspace/Arrow handling (passing ours to getDropdownProps
							// would drop it while the menu is open, and a plain prop would replace theirs).
							onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => {
								onKeyDown(e);
								if (!e.defaultPrevented) dropdown.onKeyDown?.(e);
							},
							// Set the text here, in the event, not in onStateChange: that runs after rendering, and a
							// fast typist's next key would land on the old value and drop characters.
							onChange: (e) => setInput(e.currentTarget.value),
							// Clicking Save straight after typing a Tag shouldn't lose it. This runs on the input's own
							// blur (mousedown elsewhere), before the click; picking a suggestion doesn't blur the input.
							onBlur: () => {
								add(typed);
								setInput("");
							},
							name: "tags",
							disabled: full,
							placeholder: tags.length === 0 ? "Type to find or add a Tag" : "Add another",
							"aria-invalid": Boolean(error),
							"aria-describedby": [hint && hintId, error && errorId].filter(Boolean).join(" ") || undefined,
						})}
						className={styles.input}
					/>
				</div>
				<ul {...getMenuProps()} className={styles.menu} hidden={!(isOpen && options.length > 0)}>
					{isOpen &&
						options.map((o, index) => (
							<li
								key={o.name}
								className={styles.option}
								data-highlighted={highlightedIndex === index || undefined}
								{...getItemProps({ item: o, index })}
							>
								{o.count === undefined ? (
									<>
										Add new Tag <strong>{o.name}</strong>
									</>
								) : (
									<>
										<span>{o.name}</span>
										<span className={styles.count}>
											{o.count} {o.count === 1 ? "idea" : "ideas"}
										</span>
									</>
								)}
							</li>
						))}
				</ul>
				{hint && (
					<p id={hintId} className={styles.hint}>
						{hint}
					</p>
				)}
				{error && (
					<p id={errorId} className={styles.error}>
						{error}
					</p>
				)}
			</div>
		</div>
	);
}
