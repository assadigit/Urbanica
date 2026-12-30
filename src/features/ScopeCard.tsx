import { useId, useState, type CSSProperties, type ReactNode } from "react";
import { useOverlays } from "../core/store";
import { Chevron } from "../design/Chevron";
import { PinIcon } from "../design/Pin";
import { Skyline } from "../design/Skyline";
import { t } from "../i18n";
import { theme } from "../map/theme";
import { CouncilIndex } from "./CouncilIndex";
import { LAND_USE_COLORS, useLandUseLayer } from "./landUse";
import { KeyCentres } from "./KeyCentres";
import { LayerRows } from "./LayerControl";
import { Methodology } from "./Methodology";
import { SEIFA_BANDS, SEIFA_MISSING_COLOR, useSeifaLayer } from "./seifa";
import {
	WALKABILITY_BANDS,
	WALKABILITY_NOT_RATED_COLOR,
	useWalkabilityLayer,
} from "./walkability";
import type { ScopeData } from "./scope";


export type SwatchKind =
	| "perimeter"
	| "regional"
	| "central-city"
	| "centre"
	| "centre-future"
	/** a line of the layer's colour, `weight` px thick (3 px by default) */
	| "line"
	/** the same line, dashed: footpaths and V/Line trains */
	| "line-dashed"
	/** a railway: the line broken by white dashes */
	| "railway"
	/** a dot; `second` paints its halo */
	| "dot"
	/** a pin — the map's marker for a named place: a disc of the layer's colour with a white rim and core */
	| "pin"
	/** a filled area swatch: the socio-economic profile choropleth bands */
	| "fill";

/**
 * A legend swatch (decorative: the entry's text carries the meaning, so
 * the swatch is aria-hidden). The colour always comes from the map theme
 * object (orchestrator/CONTRACTS.md §5.6, CONTRACTS-DETAIL.md §7) through
 * a custom property — never a literal — so the legend and the map cannot
 * drift apart. Shape and weight differ per kind as well, so nothing
 * depends on colour alone.
 */
export function Swatch({
	kind,
	color,
	second,
	weight,
	opacity = 1,
}: {
	kind: SwatchKind;
	color: string;
	/** A second theme colour: a fill or outline for the two-tone coverage kinds, a line's casing, a dot's halo. */
	second?: string;
	/** A line's thickness in px (line kinds only). */
	weight?: number;
	/** The layer's paint opacity (the transit lines of CONTRACTS-DETAIL §7.1), so the swatch shows the colour the map shows. */
	opacity?: number;
}) {
	const style = {
		"--u-swatch": color,
		...(second !== undefined ? { "--u-swatch-2": second } : {}),
		...(weight !== undefined ? { "--u-swatch-w": `${weight}px` } : {}),
		...(opacity !== 1 ? { "--u-swatch-o": opacity } : {}),
	} as CSSProperties;
	return <span className={`u-swatch u-swatch-${kind}`} style={style} aria-hidden="true" />;
}

/** One key row: a swatch and its label (and an optional muted note under it). */
function LegendRow({
	entry,
	children,
	note,
	geometryStatus,
	swatch,
}: {
	entry: string;
	children: ReactNode;
	note?: string;
	/** For the central-city rows: what the outline is (official, indicative or an anchor point). */
	geometryStatus?: string;
	swatch: ReactNode;
}) {
	return (
		<li className="u-legend-row" data-entry={entry} data-geometry-status={geometryStatus}>
			{swatch}
			<span>
				{children}
				{note !== undefined && <span className="u-legend-sub">{note}</span>}
			</span>
		</li>
	);
}

/** A named group of rows: a heading and the list it names. */
function LegendGroup({ id, title, children }: { id: string; title: string; children: ReactNode }) {
	const headingId = useId();
	return (
		// biome-ignore lint/a11y/useSemanticElements: a fieldset is for form controls; role="group" is the right semantics for a titled list of legend rows
		<div className="u-legend-group" data-group={id} role="group" aria-labelledby={headingId}>
			<h3 className="u-legend-heading" id={headingId}>
				{title}
			</h3>
			{/* role="list" is deliberate: the global `ul { list-style: none }`
			    makes Safari/VoiceOver drop list semantics without it. */}
			<ul
				className="u-legend-list"
				// biome-ignore lint/a11y/noRedundantRoles: required for VoiceOver once list-style is none
				role="list"
			>
				{children}
			</ul>
		</div>
	);
}

/**
/**
 * Area-character layer controls: the socio-economic profile,
 * land-use character and walkability choropleths shade the same
 * suburb polygons, so they share one group and only one is ever on
 * (turning one on turns the others off — src/features/choropleth.ts).
 * The switches are always in the key (like bus routes); the legend
 * rows below them belong to whichever layer is on. All off by
 * default.
 */
function AreaCharacterLegendGroup() {
	const seifaOn = useSeifaLayer((s) => s.on);
	const setSeifaOn = useSeifaLayer((s) => s.setOn);
	const landUseOn = useLandUseLayer((s) => s.on);
	const setLandUseOn = useLandUseLayer((s) => s.setOn);
	const walkabilityOn = useWalkabilityLayer((s) => s.on);
	const setWalkabilityOn = useWalkabilityLayer((s) => s.setOn);
	const bandRows = [
		{ entry: "seifa-highest", band: SEIFA_BANDS[4], label: t("legend.seifa.highest") },
		{ entry: "seifa-upper-middle", band: SEIFA_BANDS[3], label: t("legend.seifa.upperMiddle") },
		{ entry: "seifa-middle", band: SEIFA_BANDS[2], label: t("legend.seifa.middle") },
		{ entry: "seifa-lower-middle", band: SEIFA_BANDS[1], label: t("legend.seifa.lowerMiddle") },
		{ entry: "seifa-lowest", band: SEIFA_BANDS[0], label: t("legend.seifa.lowest") },
	];
	const walkabilityRows = [
		{ entry: "walkability-exceptionally", band: WALKABILITY_BANDS[4], label: t("legend.walkability.exceptionally") },
		{ entry: "walkability-very", band: WALKABILITY_BANDS[3], label: t("legend.walkability.very") },
		{ entry: "walkability-walkable", band: WALKABILITY_BANDS[2], label: t("legend.walkability.walkable") },
		{ entry: "walkability-limited", band: WALKABILITY_BANDS[1], label: t("legend.walkability.limited") },
		{ entry: "walkability-car-reliant", band: WALKABILITY_BANDS[0], label: t("legend.walkability.carReliant") },
	];
	const landUseRows = [
		{ entry: "land-use-residential", color: LAND_USE_COLORS.residential, label: t("legend.landUse.residential") },
		{ entry: "land-use-commercial", color: LAND_USE_COLORS.commercial, label: t("legend.landUse.commercial") },
		{ entry: "land-use-green", color: LAND_USE_COLORS.green, label: t("legend.landUse.green") },
		{ entry: "land-use-mixed", color: LAND_USE_COLORS.mixed, label: t("legend.landUse.mixed") },
		{ entry: "land-use-industrial", color: LAND_USE_COLORS.industrial, label: t("legend.landUse.industrial") },
		{ entry: "land-use-rural", color: LAND_USE_COLORS.rural, label: t("legend.landUse.rural") },
		{ entry: "land-use-other", color: LAND_USE_COLORS.other, label: t("legend.landUse.other") },
	];
	return (
		<LegendGroup id="area-character" title={t("legend.group.areaCharacter")}>
			<li className="u-legend-row u-legend-row-switch" data-entry="land-use-switch">
				<Swatch kind="fill" color={LAND_USE_COLORS.residential} />
				<label className="u-switch-label">
					<input
						type="checkbox"
						className="u-switch"
						data-testid="land-use-switch"
						checked={landUseOn}
						onChange={(event) => setLandUseOn(event.target.checked)}
					/>
					<span>{t("landUse.label")}</span>
				</label>
			</li>
			<li className="u-legend-row u-legend-row-switch" data-entry="seifa-switch">
				<Swatch kind="fill" color={SEIFA_BANDS[4].color} />
				<label className="u-switch-label">
					<input
						type="checkbox"
						className="u-switch"
						data-testid="seifa-switch"
						checked={seifaOn}
						onChange={(event) => setSeifaOn(event.target.checked)}
					/>
					<span>{t("seifa.label")}</span>
				</label>
			</li>
			<li className="u-legend-row u-legend-row-switch" data-entry="walkability-switch">
				<Swatch kind="fill" color={WALKABILITY_BANDS[4].color} />
				<label className="u-switch-label">
					<input
						type="checkbox"
						className="u-switch"
						data-testid="walkability-switch"
						checked={walkabilityOn}
						onChange={(event) => setWalkabilityOn(event.target.checked)}
					/>
					<span>{t("walkability.label")}</span>
				</label>
			</li>
			{walkabilityOn && (
				<>
					{walkabilityRows.map((row) => (
						<LegendRow key={row.entry} entry={row.entry} swatch={<Swatch kind="fill" color={row.band.color} />}>
							{row.label}
						</LegendRow>
					))}
					<LegendRow entry="walkability-not-rated" swatch={<Swatch kind="fill" color={WALKABILITY_NOT_RATED_COLOR} />}>
						{t("legend.walkability.notRated")}
					</LegendRow>
					<li className="u-legend-row" data-entry="walkability-note">
						<span aria-hidden="true" />
						<span className="u-legend-sub">{t("legend.walkability.note")}</span>
					</li>
				</>
			)}
			{landUseOn && (
				<>
					{landUseRows.map((row) => (
						<LegendRow key={row.entry} entry={row.entry} swatch={<Swatch kind="fill" color={row.color} />}>
							{row.label}
						</LegendRow>
					))}
					<li className="u-legend-row" data-entry="land-use-note">
						<span aria-hidden="true" />
						<span className="u-legend-sub">{t("legend.landUse.note")}</span>
					</li>
				</>
			)}
			{seifaOn && (
				<>
					{bandRows.map((row) => (
						<LegendRow key={row.entry} entry={row.entry} swatch={<Swatch kind="fill" color={row.band.color} />}>
							{row.label}
						</LegendRow>
					))}
					<LegendRow entry="seifa-missing" swatch={<Swatch kind="fill" color={SEIFA_MISSING_COLOR} />}>
						{t("legend.seifa.missing")}
					</LegendRow>
					<li className="u-legend-row" data-entry="seifa-note">
						<span aria-hidden="true" />
						<span className="u-legend-sub">{t("legend.seifa.note")}</span>
					</li>
				</>
			)}
		</LegendGroup>
	);
}

/**
 * Melbourne boundary overlays (the boundary-toggle feature): two
 * off-by-default switches in their own group, under the detail rows —
 * the City of Melbourne's municipal boundary set apart from its
 * neighbouring councils, and Greater Melbourne, the metropolitan
 * emphasis (the heavier perimeter and the pale tint over the 31
 * councils). Like every overlay group the switches write the store's
 * flags (persisted per device under `urbanica.overlays.v1`), and the
 * note under each row shows while its overlay is on, so the group never
 * adds rows to the closed legend.
 */
function BoundaryLegendGroup() {
	const melbourneOn = useOverlays((s) => s.overlays.melbourneCity);
	const greaterOn = useOverlays((s) => s.overlays.greaterMelbourne);
	const setOverlay = useOverlays((s) => s.setOverlay);
	return (
		<LegendGroup id="melbourne-boundaries" title={t("layers.boundaries")}>
			<li className="u-legend-row u-legend-row-switch" data-entry="melbourne-city-switch">
				<Swatch kind="central-city" color={theme.melbourneBoundary} second={theme.melbourneBoundaryFill} />
				<label className="u-switch-label">
					<input
						type="checkbox"
						className="u-switch"
						data-testid="overlay-melbourne-city"
						checked={melbourneOn}
						onChange={(event) => setOverlay("melbourneCity", event.target.checked)}
					/>
					<span>{t("layers.melbourneCity")}</span>
				</label>
			</li>
			{melbourneOn && (
				<li className="u-legend-row" data-entry="melbourne-city-note">
					<span aria-hidden="true" />
					<span className="u-legend-sub">{t("legend.melbourneCity.note")}</span>
				</li>
			)}
			<li className="u-legend-row u-legend-row-switch" data-entry="greater-melbourne-switch">
				<Swatch kind="perimeter" color={theme.perimeter} />
				<label className="u-switch-label">
					<input
						type="checkbox"
						className="u-switch"
						data-testid="overlay-greater-melbourne"
						checked={greaterOn}
						onChange={(event) => setOverlay("greaterMelbourne", event.target.checked)}
					/>
					<span>{t("layers.greaterMelbourne")}</span>
				</label>
			</li>
			{greaterOn && (
				<li className="u-legend-row" data-entry="greater-melbourne-note">
					<span aria-hidden="true" />
					<span className="u-legend-sub">{t("legend.greaterMelbourne.note")}</span>
				</li>
			)}
		</LegendGroup>
	);
}

/**
 * Floating map key, bottom-right (the owner's PR #86 placement): the
 * map-detail round's overlay control (CONTRACTS-DETAIL §9) — one
 * tick-untick row per detail layer group, each with its cartographic
 * swatch (the road hierarchy, the rail/tram/station trio, the shopping
 * dots and logo tile, the park green, the taxi dot), the bus sub-toggle
 * inside public transport and the affordable-shopping symbol list. The
 * rows both switch the layers and explain the symbols, in the tokens the
 * map paints (tokens.test.ts's mirror). Collapsed by default on phones.
 *
 * Beneath the round's rows sits the Melbourne boundary group (the two
 * off-by-default switches above), then the area-character group: the
 * socio-economic profile and land-use character switches (one
 * choropleth at a time) and, while one is on, its legend rows. The
 * pre-v1.3 static symbol groups stay retired (the release merge,
 * `b70b8e0e`: the round's swatches already explain the symbols the map
 * paints, and the retired rows described a palette this round replaced).
 */
export function MapLegend() {
	const [open, setOpen] = useState(() => typeof window === "undefined" || window.innerWidth > 768);
	const bodyId = useId();
	return (
		<section className="u-map-legend" data-testid="map-legend" data-open={open}>
			<button type="button" className="u-map-legend-toggle" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen(!open)}>
				<span>{t("scope.legendLabel")}</span><Chevron className="u-chevron" />
			</button>
			<div id={bodyId} className="u-map-legend-body" hidden={!open}>
				<LayerRows />
				<BoundaryLegendGroup />
				<AreaCharacterLegendGroup />
			</div>
		</section>
	);
}

/**
 * The scope card (orchestrator/CONTRACTS.md §6, spec §9.5): the council
 * index, the key-centres list and the methodology. The map key — the
 * map-detail round's overlay control (CONTRACTS-DETAIL §9) and every
 * symbol the map draws from zoom 14 — floats at the map's bottom-right
 * (MapLegend above, the owner's PR #86 placement), and the coverage and
 * centre entries were trimmed from the card with it (owner request).
 * Entries whose data are absent are omitted — the card never describes a
 * layer the map is not drawing:
 *
 * - the top of the open card is a decorative skyline strip (aria-hidden,
 *   no text) and a "{count} council areas" pill with a location pin. The
 *   pill is rendered only while the council index holds exactly the 31
 *   metropolitan LGAs (scope.covered); with any other count the card
 *   keeps the legend's neutral copy and counts nothing (spec §9.5).
 * - "31 council areas" is said only when the council index holds exactly
 *   the 31 metropolitan LGAs (scope.covered); otherwise neutral copy.
 * - there is no Urban Growth Boundary entry. Every legend swatch colour
 *   is a §7 token of `src/map/theme.ts`.
 */
export function ScopeCard({
	scope,
	defaultOpen = true,
	onPickLga,
	onPickCentre,
}: {
	scope: ScopeData;
	/** Open at the opening view; collapsed to its title row once a suburb shows. */
	defaultOpen?: boolean;
	onPickLga?: (lgaId: string) => void;
	onPickCentre?: (centreId: string) => void;
}) {
	const [open, setOpen] = useState(defaultOpen);
	const bodyId = useId();

	return (
		<section className="u-scope" data-testid="scope-card" data-open={open}>
			<button
				type="button"
				className="u-disclosure-toggle u-scope-toggle"
				aria-expanded={open}
				aria-controls={bodyId}
				onClick={() => setOpen(!open)}
			>
				<span className="u-eyebrow">{t("scope.title")}</span>
				<Chevron className="u-chevron" />
			</button>
			<div id={bodyId} className="u-scope-body" hidden={!open}>
				{/* The decorative strip and the count pill share one band inside
				    the collapsible body, so the title row (the toggle) never moves
				    when the card opens or closes, and the pair costs the panel one
				    row instead of two. */}
				<div className="u-skyband">
					<Skyline />
					{scope.covered && (
						<span className="u-pill" data-testid="scope-pill">
							<PinIcon />
							{t("scope.pillCount", { count: scope.councils.length })}
						</span>
					)}
				</div>
				<div className="u-scope-tools">
					<CouncilIndex councils={scope.councils} onPick={onPickLga} />
					<KeyCentres centres={scope.centres} onPick={onPickCentre} />
					<Methodology generatedAt={scope.generatedAt} localities={scope.localities} covered={scope.covered} />
				</div>
			</div>
		</section>
	);
}
