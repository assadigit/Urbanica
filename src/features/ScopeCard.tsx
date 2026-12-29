import { useId, useState, type CSSProperties } from "react";
import { Chevron } from "../design/Chevron";
import { PinIcon } from "../design/Pin";
import { Skyline } from "../design/Skyline";
import { t } from "../i18n";
import { theme } from "../map/theme";
import { CouncilIndex } from "./CouncilIndex";
import { KeyCentres } from "./KeyCentres";
import { LayerControl } from "./LayerControl";
import { Methodology } from "./Methodology";
import { centralCityAnchor, hasExistingCentre, hasFutureCentre, type ScopeData } from "./scope";

/**
 * A legend swatch (decorative: the entry's text carries the meaning, so
 * the swatch is aria-hidden). The colour always comes from the map theme
 * object (orchestrator/CONTRACTS.md §5.6) through a custom property —
 * never a literal — so the legend and the map cannot drift apart. Shape
 * and weight differ per kind as well, so nothing depends on colour alone.
 */
export function Swatch({
	kind,
	color,
	second,
}: {
	kind: "perimeter" | "regional" | "central-city" | "centre" | "centre-future";
	color: string;
	/** A second theme colour (fill or outline) for the two-tone kinds. */
	second?: string;
}) {
	const style = { "--u-swatch": color, ...(second !== undefined ? { "--u-swatch-2": second } : {}) } as CSSProperties;
	return <span className={`u-swatch u-swatch-${kind}`} style={style} aria-hidden="true" />;
}

/**
 * The scope card (orchestrator/CONTRACTS.md §6, spec §9.5): the map key
 * for the coverage, the regional context, the central-city overlay and
 * the strategic-centre markers, plus the council index, the key-centres
 * list and the methodology. Entries whose data is absent are omitted —
 * the card never describes a layer the map is not drawing:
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
	const future = hasFutureCentre(scope.centres);
	/* No central-city geometry → fall back to the central-city centre as an
	   anchor point, with the same accent the outline would use. */
	const anchor = scope.centralCity.length === 0 ? centralCityAnchor(scope.centres) : undefined;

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
				{/* The overlay layer control (map-detail round, CONTRACTS-DETAIL
				    §9): one tick-untick row per detail layer group, above the
				    coverage key — the detail layers are what a visitor can
				    switch, the coverage below stays a static key. */}
				<LayerControl />
				{/* role="list" is deliberate: the global `ul { list-style: none }`
				    makes Safari/VoiceOver drop list semantics without it. */}
				<ul
					className="u-legend"
					// biome-ignore lint/a11y/noRedundantRoles: required for VoiceOver once list-style is none
					role="list"
					aria-label={t("scope.legendLabel")}
				>
					<li className="u-legend-row" data-entry="active">
						<Swatch kind="perimeter" color={theme.perimeter} />
						<span>
							{scope.covered
								? t("scope.active", { count: scope.councils.length })
								: t("scope.activeUncounted")}
						</span>
					</li>
					<li className="u-legend-row" data-entry="regional">
						<Swatch kind="regional" color={theme.regionalLand} second={theme.regionalOutline} />
						<span>{t("scope.regional")}</span>
					</li>
					{scope.centralCity.map((entry) => (
						<li className="u-legend-row" key={entry.name} data-entry="central-city" data-geometry-status={entry.geometryStatus}>
							<Swatch kind="central-city" color={theme.centralCity} second={theme.centralCityFill} />
							<span>
								{t("scope.centralCity", { name: entry.name })}
								<span className="u-legend-sub">
									{entry.geometryStatus === "official_source" ? t("scope.geometryOfficial") : t("scope.geometryIndicative")}
								</span>
							</span>
						</li>
					))}
					{anchor !== undefined && (
						<li className="u-legend-row" data-entry="central-city" data-geometry-status="anchor">
							<Swatch kind="centre" color={theme.centralCity} />
							<span>{t("scope.centralCityAnchor", { name: anchor.name })}</span>
						</li>
					)}
					{hasExistingCentre(scope.centres) && (
						<li className="u-legend-row" data-entry="centre">
							<Swatch kind="centre" color={theme.centreDot} />
							<span>{t("scope.centre")}</span>
						</li>
					)}
					{future && (
						<li className="u-legend-row" data-entry="centre-future">
							<Swatch kind="centre-future" color={theme.centreFuture} />
							<span>{t("scope.centreFuture")}</span>
						</li>
					)}
				</ul>
				<div className="u-scope-tools">
					<CouncilIndex councils={scope.councils} onPick={onPickLga} />
					<KeyCentres centres={scope.centres} onPick={onPickCentre} />
					<Methodology generatedAt={scope.generatedAt} localities={scope.localities} covered={scope.covered} />
				</div>
			</div>
		</section>
	);
}
