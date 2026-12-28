import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useSelection } from "../core/store";
import { t } from "../i18n";
import { filterSuburbs, type SuburbMeta } from "./suburbs";

/**
 * Suburb search and the keyboard list alternative in one combobox:
 * an empty query lists every suburb, arrow keys move, Enter picks.
 */
export function SearchBox({ suburbs, inputId }: { suburbs: SuburbMeta[]; inputId: string }) {
	const select = useSelection((s) => s.select);
	const [query, setQuery] = useState("");
	const [open, setOpen] = useState(false);
	const [active, setActive] = useState(0);
	const listId = useId();
	const rootRef = useRef<HTMLDivElement>(null);

	const results = useMemo(() => filterSuburbs(suburbs, query), [suburbs, query]);
	const activeIndex = Math.min(active, Math.max(results.length - 1, 0));

	useEffect(() => {
		if (!open) return;
		const onPointerDown = (event: PointerEvent) => {
			if (rootRef.current !== null && !rootRef.current.contains(event.target as Node)) setOpen(false);
		};
		window.addEventListener("pointerdown", onPointerDown);
		return () => window.removeEventListener("pointerdown", onPointerDown);
	}, [open]);

	const pick = (suburbId: string) => {
		select(suburbId);
		setQuery("");
		setActive(0);
		setOpen(false);
	};

	const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
		if (event.key === "ArrowDown" || event.key === "ArrowUp") {
			event.preventDefault();
			setOpen(true);
			setActive((current) => {
				const next = event.key === "ArrowDown" ? current + 1 : current - 1;
				return (next + results.length) % Math.max(results.length, 1);
			});
		} else if (event.key === "Enter" && open && results[activeIndex] !== undefined) {
			event.preventDefault();
			pick(results[activeIndex].suburbId);
		} else if (event.key === "Home") {
			if (open && results.length > 0) {
				event.preventDefault();
				setActive(0);
			}
		} else if (event.key === "End") {
			if (open && results.length > 0) {
				event.preventDefault();
				setActive(results.length - 1);
			}
		} else if (event.key === "Escape") {
			if (open) setOpen(false);
			else setQuery("");
		}
	};

	return (
		<div className="u-search" ref={rootRef} data-testid="search-box">
			<svg className="u-search-icon" aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" focusable="false">
				<circle cx="6.5" cy="6.5" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
				<path d="M10 10l3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
			</svg>
			<input
				id={inputId}
				className="u-search-input"
				role="combobox"
				aria-label={t("search.label")}
				aria-expanded={open}
				aria-haspopup="listbox"
				aria-controls={listId}
				aria-autocomplete="list"
				aria-activedescendant={open && results.length > 0 ? `${listId}-opt-${activeIndex}` : undefined}
				autoComplete="off"
				placeholder={t("search.placeholder")}
				spellCheck={false}
				value={query}
				onChange={(event) => {
					setQuery(event.target.value);
					setActive(0);
					setOpen(true);
				}}
				onFocus={() => setOpen(true)}
				onBlur={() => setOpen(false)}
				onKeyDown={onKeyDown}
			/>
			{open &&
				(results.length > 0 ? (
					/* The list scrolls, and browsers make a scrollable box a
					   sequential focus stop — focus then drops to <body> for one
					   Tab press (Chromium). tabIndex -1 keeps it out of the tab
					   order; the input owns focus via aria-activedescendant. */
					<div id={listId} role="listbox" aria-label={t("search.label")} className="u-search-popup" tabIndex={-1}>
						{results.map((suburb, index) => (
							// biome-ignore lint/a11y/useFocusableInteractive: ARIA combobox pattern (WAI-ARIA APG): the input owns focus and announces the active option through aria-activedescendant, so options stay out of the tab order.
							// biome-ignore lint/a11y/useKeyWithClickEvents: the arrow keys and Enter on the search input (onKeyDown above) provide the keyboard path for picking this option.
							<div
								key={suburb.suburbId}
								id={`${listId}-opt-${index}`}
								role="option"
								aria-selected={index === activeIndex}
								className="u-option"
								onMouseDown={(event) => event.preventDefault()}
								onMouseEnter={() => setActive(index)}
								onClick={() => pick(suburb.suburbId)}
							>
								<span>{suburb.name}</span>
								{suburb.inner && <span className="u-option-badge">{t("preview.inner")}</span>}
							</div>
						))}
					</div>
				) : (
					<div className="u-search-popup u-no-results" role="status" tabIndex={-1}>
						{t("search.noResults", { query: query.trim() })}
					</div>
				))}
		</div>
	);
}
