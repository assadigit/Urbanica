import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useOverlays, useSelection } from "../core/store";
import { Icon } from "../design/icons/Icon";
import { t } from "../i18n";
import { flyToLandmark, loadLandmarks, useLandmarks } from "./landmarks";
import {
	brandIconUrl,
	flyToPlace,
	kindDotColor,
	kindIconName,
	loadSearchIndex,
	type SearchIndex,
} from "./searchIndex";
import { searchAll } from "./searchAll";
import type { SuburbMeta } from "./suburbs";

/**
 * The search box: a combobox over everything on the map. An empty query
 * still lists every suburb (the keyboard list alternative); a query ranks
 * suburbs first, then the places of the search index (shops, stops,
 * streets, landmarks, parks, water). Picking a suburb keeps today's flow;
 * picking a place flies the map there and clears the suburb selection
 * (the store stays suburb-only), keeping the query and the list open so
 * the next match of the same search is one click away.
 *
 * The search index is requested on the input's first focus (and first
 * change, belt and braces) — never on mount: the opening view must not
 * pay for it (the budget gate). Until it lands, a query runs against the
 * suburbs alone. The host's suburb index waits for the map instead
 * (Home.tsx, useSuburbIndex.ts); `onRequestSuburbs` brings it forward at
 * that same first focus or change, so the two arrive together and
 * nobody waits on the map to search.
 */

/** The type badge of a place option: one en.ts key per data-contract kind
 * (the i18n completeness gate reads keys from the source, so each is
 * spelled out here rather than built from the kind string; the multi-word
 * kinds take the file's camelCase keys). */
const KIND_LABELS: Record<string, () => string> = {
	freeway: () => t("search.type.freeway"),
	arterial: () => t("search.type.arterial"),
	street: () => t("search.type.street"),
	station: () => t("search.type.station"),
	tram_stop: () => t("search.type.tramStop"),
	taxi_rank: () => t("search.type.taxiRank"),
	supermarket: () => t("search.type.supermarket"),
	discount_chain: () => t("search.type.discountChain"),
	market: () => t("search.type.market"),
	op_shop: () => t("search.type.opShop"),
	chemist: () => t("search.type.chemist"),
	fruit_veg: () => t("search.type.fruitVeg"),
	cheap_eats: () => t("search.type.cheapEats"),
	middle_eastern_grocer: () => t("search.type.middleEasternGrocer"),
	iranian_grocer: () => t("search.type.iranianGrocer"),
	printing: () => t("search.type.printing"),
	bicycle_shop: () => t("search.type.bicycleShop"),
	medical_centre: () => t("search.type.medicalCentre"),
	bank: () => t("search.type.bank"),
	community_centre: () => t("search.type.communityCentre"),
	budget_gym: () => t("search.type.budgetGym"),
	aquatic_centre: () => t("search.type.aquaticCentre"),
	government_service: () => t("search.type.governmentService"),
	hospital: () => t("search.type.hospital"),
	library: () => t("search.type.library"),
	stadium: () => t("search.type.stadium"),
	landmark: () => t("search.type.landmark"),
	museum: () => t("search.type.museum"),
	zoo: () => t("search.type.zoo"),
	monument: () => t("search.type.monument"),
	attraction: () => t("search.type.attraction"),
	university: () => t("search.type.university"),
	arts_centre: () => t("search.type.artsCentre"),
	gallery: () => t("search.type.gallery"),
	park: () => t("search.type.park"),
	river: () => t("search.type.river"),
	canal: () => t("search.type.canal"),
	basin: () => t("search.type.basin"),
	water: () => t("search.type.water"),
};

const kindLabel = (kind: string): string => KIND_LABELS[kind]?.() ?? kind;

export function SearchBox({
	suburbs,
	inputId,
	onRequestSuburbs,
}: {
	suburbs: SuburbMeta[];
	inputId: string;
	/** called on the input's first focus and first change, with the search
	    index request: the host releases its map-gated suburb index */
	onRequestSuburbs?: () => void;
}) {
	const select = useSelection((s) => s.select);
	const setOverlay = useOverlays((s) => s.setOverlay);
	const landmarks = useLandmarks((s) => s.landmarks);
	const openLandmark = useLandmarks((s) => s.openLandmark);
	const closeLandmark = useLandmarks((s) => s.closeLandmark);
	const [query, setQuery] = useState("");
	const [open, setOpen] = useState(false);
	const [active, setActive] = useState(0);
	const [index, setIndex] = useState<SearchIndex | null>(null);
	/** set once the index load settles (success or failure), so the loading hint stops */
	const [placesSettled, setPlacesSettled] = useState(false);
	const listId = useId();
	const rootRef = useRef<HTMLDivElement>(null);
	/** the one load of the search index, requested on first focus or change but never at mount */
	const requested = useRef<Promise<void> | null>(null);
	const requestIndex = (): void => {
		/* The curated landmarks ride along with the first focus: the map
		   layer usually has them already (one shared load), and a visitor
		   who unticked Landmarks still finds "MCG" here. */
		void loadLandmarks();
		/* The suburb index may still be waiting for the map (Home.tsx): a
		   visitor who types or focuses must not. */
		onRequestSuburbs?.();
		requested.current ??= loadSearchIndex().then((loaded) => {
			setIndex(loaded);
			setPlacesSettled(true);
		});
	};

	const results = useMemo(
		() => searchAll(suburbs, index, query, 30, landmarks),
		[suburbs, index, query, landmarks],
	);
	const hits = results.hits;
	const activeIndex = Math.min(active, Math.max(hits.length - 1, 0));
	const searchingPlaces = !placesSettled && query.trim() !== "";

	useEffect(() => {
		if (!open) return;
		const onPointerDown = (event: PointerEvent) => {
			if (
				rootRef.current !== null &&
				!rootRef.current.contains(event.target as Node)
			)
				setOpen(false);
		};
		window.addEventListener("pointerdown", onPointerDown);
		return () => window.removeEventListener("pointerdown", onPointerDown);
	}, [open]);

	const pick = (optionIndex: number): void => {
		const hit = hits[optionIndex];
		if (hit === undefined) return;
		if (hit.type === "suburb") {
			closeLandmark();
			select(hit.meta.suburbId);
			setQuery("");
			setActive(0);
			setOpen(false);
			return;
		}
		if (hit.type === "landmark") {
			/* A landmark: clear the suburb selection, make sure the
			   Landmarks layer is on (the pick must land on a visible
			   illustration), fly to street zoom and open its card. */
			select(null);
			setOverlay("landmarks", true);
			openLandmark(hit.landmark.id);
			flyToLandmark(hit.landmark);
			/* The card is the destination, so the list closes (unlike a
			   place pick, which keeps it open for the next match) —
			   otherwise it covers the card on a phone. */
			setOpen(false);
			return;
		}
		// a place: clear the suburb selection (the store stays suburb-only),
		// fly there, and keep the query and the list open for the next match
		select(null);
		flyToPlace(hit.place);
		setActive(optionIndex);
	};

	const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
		if (event.key === "ArrowDown" || event.key === "ArrowUp") {
			event.preventDefault();
			setOpen(true);
			setActive((current) => {
				const next = event.key === "ArrowDown" ? current + 1 : current - 1;
				return (next + hits.length) % Math.max(hits.length, 1);
			});
		} else if (
			event.key === "Enter" &&
			open &&
			hits[activeIndex] !== undefined
		) {
			event.preventDefault();
			pick(activeIndex);
		} else if (event.key === "Home") {
			if (open && hits.length > 0) {
				event.preventDefault();
				setActive(0);
			}
		} else if (event.key === "End") {
			if (open && hits.length > 0) {
				event.preventDefault();
				setActive(hits.length - 1);
			}
		} else if (event.key === "Escape") {
			if (open) setOpen(false);
			else setQuery("");
		}
	};

	return (
		<div className="u-search" ref={rootRef} data-testid="search-box">
			<Icon name="search" size="sm" className="u-search-icon" />
			<input
				id={inputId}
				className="u-search-input"
				role="combobox"
				aria-label={t("search.label")}
				aria-expanded={open}
				aria-haspopup="listbox"
				aria-controls={listId}
				aria-autocomplete="list"
				aria-activedescendant={
					open && hits.length > 0 ? `${listId}-opt-${activeIndex}` : undefined
				}
				autoComplete="off"
				placeholder={t("search.placeholder")}
				spellCheck={false}
				value={query}
				onChange={(event) => {
					setQuery(event.target.value);
					setActive(0);
					setOpen(true);
					requestIndex();
				}}
				onFocus={() => {
					setOpen(true);
					requestIndex();
				}}
				onBlur={() => setOpen(false)}
				onKeyDown={onKeyDown}
			/>
			{open &&
				(results.total > 0 ? (
					/* Both the popup (it scrolls, holding the list and the footers
					   below it) and the listbox get tabIndex -1: browsers make a
					   scrollable box a sequential focus stop — focus then drops
					   to <body> for one Tab press (Chromium). The input owns focus
					   via aria-activedescendant. */
					<div className="u-search-popup" tabIndex={-1}>
						<div
							id={listId}
							role="listbox"
							aria-label={t("search.label")}
							className="u-search-list"
							tabIndex={-1}
						>
							{hits.map((hit, index) => {
								const icon =
									hit.type === "place" ? brandIconUrl(hit.place) : null;
								return (
									// biome-ignore lint/a11y/useFocusableInteractive: ARIA combobox pattern (WAI-ARIA APG): the input owns focus and announces the active option through aria-activedescendant, so options stay out of the tab order.
									// biome-ignore lint/a11y/useKeyWithClickEvents: the arrow keys and Enter on the search input (onKeyDown above) provide the keyboard path for picking this option.
									<div
										key={
											hit.type === "suburb"
												? hit.meta.suburbId
												: hit.type === "landmark"
													? `landmark-${hit.landmark.id}`
													: `${hit.place.lng},${hit.place.lat}`
										}
										id={`${listId}-opt-${index}`}
										role="option"
										aria-selected={index === activeIndex}
										className="u-option"
										onMouseDown={(event) => event.preventDefault()}
										onMouseEnter={() => setActive(index)}
										onClick={() => pick(index)}
									>
										{hit.type === "suburb" ? (
											<>
												<span className="u-option-icon">
													<Icon name="suburb" size="sm" tone="accent" />
												</span>
												<span className="u-option-name">{hit.meta.name}</span>
												<span className="u-option-badge">
													{hit.meta.inner
														? t("preview.inner")
														: t("search.type.suburb")}
												</span>
											</>
										) : hit.type === "landmark" ? (
											<>
												{/* The landmark's own illustration in the icon slot, the
												    full name over its suburb and postcode. */}
												<span
													className="u-option-icon"
													style={{ color: kindDotColor("landmark") }}
												>
													<Icon
														name={kindIconName("landmark")}
														size="sm"
														className="u-option-glyph"
													/>
													<img
														src={hit.landmark.image}
														alt=""
														width={22}
														height={22}
														loading="lazy"
														onError={(event) => {
															(event.target as HTMLImageElement).style.display =
																"none";
														}}
														onLoad={(event) => {
															(event.target as HTMLImageElement).classList.add(
																"is-loaded",
															);
														}}
													/>
												</span>
												<span className="u-option-main">
													<span className="u-option-name">
														{hit.landmark.name}
													</span>
													<span className="u-option-context">
														{hit.landmark.suburbName} VIC{" "}
														{hit.landmark.postcode}
													</span>
												</span>
												<span className="u-option-badge">
													{kindLabel("landmark")}
												</span>
											</>
										) : (
											<>
												{/* The golden rule: the brand logo where one ships, else the kind's
												    glyph — the tint is the kind's map-theme tone (inline: no
												    per-kind CSS class), and a failed brand decode leaves the glyph. */}
												<span
													className="u-option-icon"
													style={{ color: kindDotColor(hit.place.kind) }}
												>
													<Icon
														name={kindIconName(hit.place.kind)}
														size="sm"
														className="u-option-glyph"
													/>
													{icon !== null && (
														<img
															src={icon}
															alt=""
															width={22}
															height={22}
															loading="lazy"
															onError={(event) => {
																(
																	event.target as HTMLImageElement
																).style.display = "none";
															}}
															onLoad={(event) => {
																(
																	event.target as HTMLImageElement
																).classList.add("is-loaded");
															}}
														/>
													)}
												</span>
												<span className="u-option-main">
													<span className="u-option-name">
														{hit.place.name}
													</span>
													{hit.place.near !== null && (
														<span className="u-option-context">
															{hit.place.near}
														</span>
													)}
												</span>
												<span className="u-option-badge">
													{kindLabel(hit.place.kind)}
												</span>
											</>
										)}
									</div>
								);
							})}
						</div>
						{results.total > hits.length && (
							<div className="u-search-more">
								{t("search.moreResults", {
									count: results.total - hits.length,
								})}
							</div>
						)}
						{searchingPlaces && (
							<div className="u-search-hint" aria-live="polite">
								{t("search.loadingPlaces")}
							</div>
						)}
					</div>
				) : (
					<div
						className="u-search-popup u-no-results"
						role="status"
						tabIndex={-1}
					>
						{t("search.noResults", { query: query.trim() })}
						{searchingPlaces && (
							<div className="u-search-hint" aria-live="polite">
								{t("search.loadingPlaces")}
							</div>
						)}
					</div>
				))}
		</div>
	);
}
