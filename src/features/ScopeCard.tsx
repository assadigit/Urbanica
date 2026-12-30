import { useId, useState, type CSSProperties, type ReactNode } from "react";
import { Chevron } from "../design/Chevron";
import { PinIcon } from "../design/Pin";
import { Skyline } from "../design/Skyline";
import { useTransit } from "../core/store";
import { t } from "../i18n";
import { theme } from "../map/theme";
import { CouncilIndex } from "./CouncilIndex";
import { SEIFA_BANDS, SEIFA_MISSING_COLOR, useSeifaLayer } from "./seifa";
import { KeyCentres } from "./KeyCentres";
import { Methodology } from "./Methodology";
import type { ScopeData } from "./scope";

/**
 * The shapes a legend swatch can take. The coverage shapes are the
 * geographic-integrity round's (orchestrator/CONTRACTS.md §6); the line,
 * railway, dot and pin shapes are the map-detail round's
 * (orchestrator/CONTRACTS-DETAIL.md §7): a line symbol is drawn as a line,
 * a point as a dot or a pin of the layer's colour.
 */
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
 * The bus-route row (CONTRACTS-DETAIL §8): the bus-line swatch, then the
 * switch that shows or hides the bus lines. One row for one concept — the
 * symbol and the control of the same layer — so the key never says "Bus
 * route" and "Bus routes" twice. A native checkbox: the label text is its
 * accessible name, Space toggles it, and the state lives in the transit
 * store, which Agent B's layers read. Shown at every zoom.
 */
function BusRoutesRow() {
	const busRoutes = useTransit((s) => s.busRoutes);
	const setBusRoutes = useTransit((s) => s.setBusRoutes);
	return (
		<li className="u-legend-row u-legend-row-switch" data-entry="bus-route">
			<Swatch kind="line" color={theme.busLine} weight={1.2} opacity={0.45} />
			<label className="u-switch-label">
				<input
					type="checkbox"
					className="u-switch"
					data-testid="bus-routes-switch"
					checked={busRoutes}
					onChange={(event) => setBusRoutes(event.target.checked)}
				/>
				<span>{t("legend.busRoutes")}</span>
			</label>
		</li>
	);
}

/**
 * Socio-economic profile layer control: the switch is always in the key
 * (like bus routes); the band rows appear only while the layer is on.
 * Off by default.
 */
function SeifaLegendGroup() {
	const on = useSeifaLayer((s) => s.on);
	const setOn = useSeifaLayer((s) => s.setOn);
	const bandRows = [
		{ entry: "seifa-highest", band: SEIFA_BANDS[4], label: t("legend.seifa.highest") },
		{ entry: "seifa-upper-middle", band: SEIFA_BANDS[3], label: t("legend.seifa.upperMiddle") },
		{ entry: "seifa-middle", band: SEIFA_BANDS[2], label: t("legend.seifa.middle") },
		{ entry: "seifa-lower-middle", band: SEIFA_BANDS[1], label: t("legend.seifa.lowerMiddle") },
		{ entry: "seifa-lowest", band: SEIFA_BANDS[0], label: t("legend.seifa.lowest") },
	];
	return (
		<LegendGroup id="seifa" title={t("legend.group.seifa")}>
			<li className="u-legend-row u-legend-row-switch" data-entry="seifa-switch">
				<Swatch kind="fill" color={SEIFA_BANDS[4].color} />
				<label className="u-switch-label">
					<input
						type="checkbox"
						className="u-switch"
						data-testid="seifa-switch"
						checked={on}
						onChange={(event) => setOn(event.target.checked)}
					/>
					<span>{t("seifa.label")}</span>
				</label>
			</li>
			{on && (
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

/** Floating compact map key, bottom-right (owner request): roads, transport, stops, places. Collapsed by default on phones. */
export function MapLegend() {
	const [open, setOpen] = useState(() => typeof window === "undefined" || window.innerWidth > 768);
	const bodyId = useId();
	const halo = theme.stationDotCasing;
	return (
		<section className="u-map-legend" data-testid="map-legend" data-open={open}>
			<button type="button" className="u-map-legend-toggle" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen(!open)}>
				<span>{t("scope.legendLabel")}</span><Chevron className="u-chevron" />
			</button>
			<div id={bodyId} className="u-map-legend-body" hidden={!open}>
			{/* The grouped key. The wrapper is one named group ("Map key");
			    each group is named by its heading. */}
			{/* biome-ignore lint/a11y/useSemanticElements: a fieldset is for form controls; role="group" is the right semantics for a titled set of legend rows */}
			<div className="u-legend" role="group" aria-label={t("scope.legendLabel")}>
				<SeifaLegendGroup />

				{/* CONTRACTS-DETAIL §6–§7: roads of every kind from zoom 14
				    (footpaths from 15, dashed). Widths follow §7.2's order
				    freeway > arterial > street > lane; the casings are the
				    tokens the map paints. */}
				<LegendGroup id="roads" title={t("legend.group.roads")}>
					<LegendRow entry="freeway" swatch={<Swatch kind="line" color={theme.freeway} second={theme.freewayCasing} weight={6} />}>
						{t("legend.freeway")}
					</LegendRow>
					<LegendRow entry="arterial" swatch={<Swatch kind="line" color={theme.arterial} second={theme.arterialCasing} weight={5} />}>
						{t("legend.arterial")}
					</LegendRow>
					<LegendRow entry="street" swatch={<Swatch kind="line" color={theme.street} second={theme.streetCasing} weight={4} />}>
						{t("legend.street")}
					</LegendRow>
					<LegendRow entry="lane" swatch={<Swatch kind="line" color={theme.lane} second={theme.streetCasing} weight={2} />}>
						{t("legend.lane")}
					</LegendRow>
					<LegendRow entry="footpath" swatch={<Swatch kind="line-dashed" color={theme.footpath} weight={2} />}>
						{t("legend.footpath")}
					</LegendRow>
				</LegendGroup>

				{/* The rail of the tiles (railway, tram track) and the
				    transit lines of the GTFS build. The line swatches
				    carry the opacities the map paints them with (§7.1:
				    train 0.55, tram 0.6, bus 0.45 — the same numbers as
				    TRANSIT_LINE in src/layers/transit/index.ts, which
				    legendDetail.test.tsx checks) at twice the zoom-12
				    width, so a 1–2 px line stays legible in the key.
				    V/Line trains are the train-line colour, dashed
				    [3, 2] like the map (§3.2). */}
				<LegendGroup id="transit" title={t("legend.group.transit")}>
					<LegendRow entry="railway" swatch={<Swatch kind="railway" color={theme.railway} />}>
						{t("legend.railway")}
					</LegendRow>
					<LegendRow entry="tram-track" swatch={<Swatch kind="line" color={theme.tramTrack} weight={2} />}>
						{t("legend.tramTrack")}
					</LegendRow>
					<LegendRow entry="train-line" swatch={<Swatch kind="line" color={theme.trainLine} weight={1.6} opacity={0.38} />}>
						{t("legend.trainLine")}
					</LegendRow>
					<LegendRow entry="vline" swatch={<Swatch kind="line-dashed" color={theme.trainLine} weight={1.6} opacity={0.38} />}>
						{t("legend.vline")}
					</LegendRow>
					<LegendRow entry="tram-line" swatch={<Swatch kind="line" color={theme.tramLine} weight={1.4} opacity={0.45} />}>
						{t("legend.tramLine")}
					</LegendRow>
					<BusRoutesRow />
				</LegendGroup>

				{/* Stops: stations from zoom 14 (the only named stops,
				    from 15.5), tram and bus stops from 15, taxi ranks from
				    16. Every stop dot carries a white halo on the map
				    (src/layers/detail/index.ts `halo`). */}
				<LegendGroup id="stops" title={t("legend.group.stops")}>
					<LegendRow entry="station" swatch={<Swatch kind="dot" color={theme.stationDot} second={halo} />}>
						{t("legend.station")}
					</LegendRow>
					<LegendRow entry="tram-stop" swatch={<Swatch kind="dot" color={theme.tramStopDot} second={halo} />}>
						{t("legend.tramStop")}
					</LegendRow>
					<LegendRow entry="bus-stop" swatch={<Swatch kind="dot" color={theme.busStopDot} second={halo} />}>
						{t("legend.busStop")}
					</LegendRow>
					<LegendRow entry="taxi-rank" swatch={<Swatch kind="dot" color={theme.taxiRankDot} second={halo} />}>
						{t("legend.taxiRank")}
					</LegendRow>
				</LegendGroup>

				{/* Places: landmarks (dots with a halo, named from
				    15.5) and the affordable-shopping layer — pins for
				    the named kinds (a disc with a white rim and core on
				    the map), a haloed dot for fruit and vegetable shops
				    (named), a plain dot for supermarkets (never named,
				    §6). */}
				<LegendGroup id="places" title={t("legend.group.places")}>
					<LegendRow entry="landmark" swatch={<Swatch kind="dot" color={theme.landmarkDot} second={halo} />}>
						{t("legend.landmark")}
					</LegendRow>
					<LegendRow entry="market" swatch={<Swatch kind="pin" color={theme.marketPin} />}>
						{t("legend.market")}
					</LegendRow>
					<LegendRow entry="discount-chain" swatch={<Swatch kind="pin" color={theme.discountPin} />}>
						{t("legend.discountStore")}
					</LegendRow>
					<LegendRow entry="op-shop" swatch={<Swatch kind="pin" color={theme.opShopPin} />}>
						{t("legend.opShop")}
					</LegendRow>
					<LegendRow entry="chemist" swatch={<Swatch kind="pin" color={theme.chemistPin} />}>
						{t("legend.chemist")}
					</LegendRow>
					<LegendRow entry="fruit-veg" swatch={<Swatch kind="dot" color={theme.fruitVegDot} second={halo} />}>
						{t("legend.fruitVeg")}
					</LegendRow>
					<LegendRow entry="supermarket" swatch={<Swatch kind="dot" color={theme.supermarketDot} />} note={t("legend.supermarketNote")}>
						{t("legend.supermarket")}
					</LegendRow>

					{/* Round 4 — the newcomer retail rows (CONTRACTS-DETAIL §6–§7):
					    practical, money-saving places. The curated grocers keep
					    pin shapes (a handful each); the high-count kinds are
					    dots, and every note says what the kind means for a
					    newcomer. */}
					<LegendRow entry="cheap-eats" swatch={<Swatch kind="dot" color={theme.cheapEatsDot} second={halo} />} note={t("legend.cheapEatsNote")}>
						{t("legend.cheapEats")}
					</LegendRow>
					<LegendRow entry="budget-supermarket" swatch={<Swatch kind="dot" color={theme.budgetSupermarketDot} second={halo} />} note={t("legend.budgetSupermarketNote")}>
						{t("legend.budgetSupermarket")}
					</LegendRow>
					<LegendRow entry="discount-chemist" swatch={<Swatch kind="pin" color={theme.discountChemistPin} />} note={t("legend.discountChemistNote")}>
						{t("legend.discountChemist")}
					</LegendRow>
					<LegendRow entry="middle-east-grocer" swatch={<Swatch kind="pin" color={theme.middleEastGrocerPin} />} note={t("legend.middleEastGrocerNote")}>
						{t("legend.middleEastGrocer")}
					</LegendRow>
					<LegendRow entry="iranian-grocer" swatch={<Swatch kind="pin" color={theme.iranianGrocerPin} />} note={t("legend.iranianGrocerNote")}>
						{t("legend.iranianGrocer")}
					</LegendRow>
					<LegendRow entry="printing" swatch={<Swatch kind="pin" color={theme.printingPin} />} note={t("legend.printingNote")}>
						{t("legend.printing")}
					</LegendRow>
					<LegendRow entry="bicycle-shop" swatch={<Swatch kind="pin" color={theme.bicycleShopPin} />}>
						{t("legend.bicycleShop")}
					</LegendRow>
					{/* The library reframe (Round 4): libraries are already a
					    landmark class; the row says what they mean to a
					    newcomer. */}
					<LegendRow entry="library" swatch={<Swatch kind="dot" color={theme.landmarkDot} second={halo} />} note={t("legend.libraryNote")}>
						{t("legend.library")}
					</LegendRow>
				</LegendGroup>

				{/* Round 4 — the services group (CONTRACTS-DETAIL §6): named
				    dots from zoom 15, the government sites as pins. The
				    medical-centre note never claims bulk billing — the tiles
				    cannot carry it. */}
				<LegendGroup id="services" title={t("legend.group.services")}>
					<LegendRow entry="medical-centre" swatch={<Swatch kind="dot" color={theme.medicalCentreDot} second={halo} />} note={t("legend.medicalCentreNote")}>
						{t("legend.medicalCentre")}
					</LegendRow>
					<LegendRow entry="bank" swatch={<Swatch kind="dot" color={theme.bankDot} second={halo} />}>
						{t("legend.bank")}
					</LegendRow>
					<LegendRow entry="government-service" swatch={<Swatch kind="pin" color={theme.governmentServicePin} />} note={t("legend.governmentServiceNote")}>
						{t("legend.governmentService")}
					</LegendRow>
					<LegendRow entry="community-centre" swatch={<Swatch kind="dot" color={theme.communityCentreDot} second={halo} />} note={t("legend.communityCentreNote")}>
						{t("legend.communityCentre")}
					</LegendRow>
					<LegendRow entry="budget-gym" swatch={<Swatch kind="dot" color={theme.budgetGymDot} second={halo} />} note={t("legend.budgetGymNote")}>
						{t("legend.budgetGym")}
					</LegendRow>
					<LegendRow entry="aquatic-centre" swatch={<Swatch kind="dot" color={theme.aquaticCentreDot} second={halo} />}>
						{t("legend.aquaticCentre")}
					</LegendRow>
				</LegendGroup>

				{/* Round 4 — the free facilities (CONTRACTS-DETAIL §6): small
				    nameless dots from zoom 15, one colour per kind. */}
				<LegendGroup id="facilities" title={t("legend.group.facilities")}>
					<LegendRow entry="bbq" swatch={<Swatch kind="dot" color={theme.bbqDot} second={halo} />}>
						{t("legend.bbq")}
					</LegendRow>
					<LegendRow entry="outdoor-gym" swatch={<Swatch kind="dot" color={theme.outdoorGymDot} second={halo} />}>
						{t("legend.outdoorGym")}
					</LegendRow>
					<LegendRow entry="bicycle-repair" swatch={<Swatch kind="dot" color={theme.bicycleRepairDot} second={halo} />}>
						{t("legend.bicycleRepair")}
					</LegendRow>
					<LegendRow entry="picnic-site" swatch={<Swatch kind="dot" color={theme.picnicSiteDot} second={halo} />}>
						{t("legend.picnicSite")}
					</LegendRow>
					<LegendRow entry="beach" swatch={<Swatch kind="dot" color={theme.beachFill} />}>
						{t("legend.beach")}
					</LegendRow>
				</LegendGroup>
			</div>
			</div>
		</section>
	);
}

/**
 * The scope card (orchestrator/CONTRACTS.md §6, spec §9.5, and for the
 * map-detail groups CONTRACTS-DETAIL.md §6–§8): the grouped map key — the
 * coverage, the regional context, the central-city overlay and the
 * strategic-centre markers, then every symbol the map draws from zoom 14
 * (roads, public transport, stops, places) — plus the council index, the
 * key-centres list and the methodology. Entries whose data is absent are
 * omitted — the card never describes a layer the map is not drawing:
 *
 * - the top of the open card is a decorative skyline strip (aria-hidden,
 *   no text) and a "{count} council areas" pill with a location pin. The
 *   pill is rendered only while the council index holds exactly the 31
 *   metropolitan LGAs (scope.covered); with any other count the card
 *   keeps the legend's neutral copy and counts nothing (spec §9.5).
 * - "31 council areas" is said only when the council index holds exactly
 *   the 31 metropolitan LGAs (scope.covered); otherwise neutral copy.
 * - the central-city entry is named from the data ("Hoddle Grid (CBD
 *   core)") and says official or indicative from `geometryStatus`. While
 *   central-city-context.geojson is absent, no outline exists, so the
 *   card instead names the central-city strategic centre as a locality
 *   anchor point — never a Hoddle Grid or CBD boundary claim.
 * - the existing-centre entry needs at least one existing centre, the
 *   future-centre entry at least one `status: "future"` feature.
 * - there is no Urban Growth Boundary entry.
 * - the map-detail groups (CONTRACTS-DETAIL §6) are unconditional: the
 *   layers are part of the product's map from zoom 14, so their rows
 *   describe the map whether or not the tiles have loaded yet. Every
 *   swatch colour is a §7 token of `src/map/theme.ts`.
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
