import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { useRef, useState } from "react";
import formStyles from "./IdeaForm.module.css";
import styles from "./ListField.module.css";

/** One entry being edited: its field values as typed, plus a key that follows it when it moves. */
export type Draft = { key: string } & Record<string, string>;

export type SubField = {
	key: string;
	label: string;
	maxLength: number;
	multiline?: boolean;
	type?: "text" | "url";
	placeholder?: string;
};

let nextKey = 0;
export const newDraft = (fields: SubField[], values: Record<string, string | null> = {}): Draft => ({
	...Object.fromEntries(fields.map((f) => [f.key, values[f.key] ?? ""])),
	key: `draft-${nextKey++}`,
});

/**
 * An ordered list of small records (Competitors, Links) inside the Idea form. Entries are reordered with
 * Move up / Move down buttons, which work the same with a mouse, touch or keyboard, and announce the result.
 */
export function ListField({
	name,
	label,
	itemLabel,
	addLabel,
	max,
	fields,
	items,
	onChange,
	errorFor,
}: {
	name: string;
	label: string;
	itemLabel: string;
	addLabel: string;
	max: number;
	fields: SubField[];
	items: Draft[];
	onChange: (items: Draft[]) => void;
	errorFor: (field: string) => string | undefined;
}) {
	const [announcement, setAnnouncement] = useState("");
	const rootRef = useRef<HTMLDivElement>(null);
	const labelId = `field-${name}-label`;
	const listError = errorFor(name);

	const nameOf = (item: Draft, i: number) => item[fields[0]?.key ?? ""]?.trim() || `${itemLabel} ${i + 1}`;

	/** Focus moves with the change, so keyboard users don't lose their place. */
	const focusLater = (selector: string) =>
		requestAnimationFrame(() => rootRef.current?.querySelector<HTMLElement>(selector)?.focus());

	function move(i: number, by: -1 | 1) {
		const to = i + by;
		const item = items[i];
		if (!item || to < 0 || to >= items.length) return;
		const next = [...items];
		next.splice(i, 1);
		next.splice(to, 0, item);
		onChange(next);
		setAnnouncement(`${nameOf(item, i)} moved to position ${to + 1} of ${items.length}`);
		focusLater(`[data-key="${item.key}"] [data-action="${by < 0 ? "up" : "down"}"]`);
	}

	function remove(i: number) {
		const item = items[i];
		if (!item) return;
		const next = items.filter((_, j) => j !== i);
		onChange(next);
		setAnnouncement(`${nameOf(item, i)} removed`);
		const neighbour = next[i] ?? next[i - 1];
		focusLater(neighbour ? `[data-key="${neighbour.key}"] input` : `[data-action="add"]`);
	}

	function add() {
		const draft = newDraft(fields);
		onChange([...items, draft]);
		focusLater(`[data-key="${draft.key}"] input`);
	}

	return (
		<div className={formStyles.field} ref={rootRef}>
			<div className={formStyles.label}>
				<span id={labelId}>{label}</span>
			</div>
			<div className={styles.body}>
				{items.length > 0 && (
					<ol className={styles.entries} aria-labelledby={labelId}>
						{items.map((item, i) => (
							<li key={item.key} data-key={item.key} className={styles.entry}>
								<fieldset className={styles.fieldset}>
									<legend className="visually-hidden">
										{itemLabel} {i + 1} of {items.length}
									</legend>
									{fields.map((f) => {
										const fieldName = `${name}.${i}.${f.key}`;
										const id = `field-${item.key}-${f.key}`;
										const error = errorFor(fieldName);
										const common = {
											id,
											name: fieldName,
											className: `${formStyles.control} ${styles.control}`,
											maxLength: f.maxLength,
											placeholder: f.placeholder,
											value: item[f.key] ?? "",
											"aria-invalid": Boolean(error),
											"aria-describedby": error ? `${id}-error` : undefined,
										};
										const change = (value: string) =>
											onChange(items.map((it) => (it.key === item.key ? { ...it, [f.key]: value } : it)));
										return (
											<div key={f.key} className={styles.sub}>
												<label htmlFor={id} className={styles.subLabel}>
													{f.label}
												</label>
												{f.multiline ? (
													<textarea {...common} rows={2} onChange={(e) => change(e.target.value)} />
												) : (
													<input
														{...common}
														type={f.type ?? "text"}
														inputMode={f.type === "url" ? "url" : undefined}
														onChange={(e) => change(e.target.value)}
													/>
												)}
												{error && (
													<p id={`${id}-error`} className={styles.error}>
														{error}
													</p>
												)}
											</div>
										);
									})}
								</fieldset>
								<div className={styles.actions}>
									<IconButton
										action="up"
										label={`Move ${nameOf(item, i)} up`}
										disabled={i === 0}
										onClick={() => move(i, -1)}
									>
										<ArrowUp aria-hidden size={16} />
									</IconButton>
									<IconButton
										action="down"
										label={`Move ${nameOf(item, i)} down`}
										disabled={i === items.length - 1}
										onClick={() => move(i, 1)}
									>
										<ArrowDown aria-hidden size={16} />
									</IconButton>
									<IconButton action="remove" label={`Remove ${nameOf(item, i)}`} onClick={() => remove(i)}>
										<X aria-hidden size={16} />
									</IconButton>
								</div>
							</li>
						))}
					</ol>
				)}
				{listError && <p className={styles.error}>{listError}</p>}
				{items.length < max ? (
					<button type="button" className={styles.add} data-action="add" onClick={add}>
						<Plus aria-hidden size={16} />
						{addLabel}
					</button>
				) : (
					<p className={styles.full}>That's the most this list can hold ({max}). Remove one to add another.</p>
				)}
				<p className="visually-hidden" aria-live="polite">
					{announcement}
				</p>
			</div>
		</div>
	);
}

function IconButton({
	action,
	label,
	disabled = false,
	onClick,
	children,
}: {
	action: string;
	label: string;
	disabled?: boolean;
	onClick: () => void;
	children: React.ReactNode;
}) {
	// aria-disabled rather than disabled, so a button that just moved its entry to the end keeps focus.
	return (
		<button
			type="button"
			className={styles.icon}
			data-action={action}
			aria-label={label}
			title={label}
			aria-disabled={disabled || undefined}
			onClick={disabled ? undefined : onClick}
		>
			{children}
		</button>
	);
}
