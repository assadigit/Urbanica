import { useId, useState, type ReactNode } from "react";
import { useOverlays, type OverlayId } from "../core/store";
import { Chevron } from "../design/Chevron";
import { Icon } from "../design/icons/Icon";
import type { IconName } from "../design/icons/Icon";
import { t } from "../i18n";
import { BusLineSwatch, DotSwatch, LandmarkSwatch, LogoTileSwatch, ParkSwatch, RoadSwatch, TransitSwatch } from "./LayerSwatches";
import { useCompactPanel, usePhoneLayout } from "./useCompactPanel";

/**
 * The overlay layer control (map-detail round, orchestrator/CONTRACTS-DETAIL
 * §9, owner decision 29 December 2026): the legend's detail half becomes one
 * tick-untick row per overlay group — streets, public transport (with the
 * bus sub-toggle), affordable shopping (with its symbol list), landmarks,
 * parks and taxi ranks — each with its 20 px icon and a swatch in the
 * contract colours. The rows write the `overlays` flags in the store
 * (src/core/store.ts, committed in Session 0); Agent B applies them to the
 * group's MapLibre layer visibility, so the base map underneath never
 * changes. The choice persists per device (localStorage key
 * `urbanica.overlays.v1`), and every row and sub-toggle is a real labelled
 * checkbox: 44 px target, keyboard-operable, native aria-checked.
 *
 * Collapsible like the card it lives in: open by default where the panel
 * has room (tall desktop windows), collapsed to its one title row on
 * phones (the sheet) and on the compact panel, so the scope card keeps the
 * footprint the visual-fidelity round calibrated. The fade of a row's
 * swatches is a CSS transition, which the global reduced-motion rule in
 * tokens.css already disables.
 */

/** The overlay groups in the contract's order (§9). Labels are thunks so
 * each string literal sits inside its t() call — the i18n completeness test
 * reads the source for those calls. */
const GROUPS: readonly { id: OverlayId; icon: IconName; label: () => string }[] = [
	{ id: "streets", icon: "roads", label: () => t("layers.streets") },
	{ id: "transit", icon: "publicTransport", label: () => t("layers.transit") },
	{ id: "shopping", icon: "affordableShopping", label: () => t("layers.shopping") },
	{ id: "landmarks", icon: "landmark", label: () => t("layers.landmarks") },
	{ id: "parks", icon: "parks", label: () => t("layers.parks") },
	{ id: "taxi", icon: "taxiRank", label: () => t("layers.taxi") },
	/* The Round 4 REQUEST-1 port (owner ruling, 31 December 2026): the two
	   newcomer groups — the everyday services and the free facilities */
	{ id: "services", icon: "services", label: () => t("layers.services") },
	{ id: "facilities", icon: "facilities", label: () => t("layers.facilities") },
];

/** The shopping group's symbols (contract §2): the row explains each kind. */
const SHOPPING_KINDS: readonly { key: string; label: () => string; swatch: ReactNode }[] = [
	{ key: "market", label: () => t("layers.shopping.market"), swatch: <DotSwatch size={10} tone="owner" /> },
	{ key: "fruitVeg", label: () => t("layers.shopping.fruitVeg"), swatch: <DotSwatch size={8} tone="other" /> },
	{ key: "discount", label: () => t("layers.shopping.discount"), swatch: <LogoTileSwatch /> },
	{ key: "supermarket", label: () => t("layers.shopping.supermarket"), swatch: <LogoTileSwatch /> },
	{ key: "opShop", label: () => t("layers.shopping.opShop"), swatch: <DotSwatch size={8} tone="other" /> },
	/* the REQUEST-1 port's retail classes (round doc §7): their own colours
	   at the fruit-veg thresholds */
	{ key: "cheapEats", label: () => t("layers.shopping.cheapEats"), swatch: <DotSwatch size={8} tone="cheapEats" /> },
	{ key: "meGrocer", label: () => t("layers.shopping.meGrocer"), swatch: <DotSwatch size={8} tone="meGrocer" /> },
	{ key: "printing", label: () => t("layers.shopping.printing"), swatch: <DotSwatch size={8} tone="printing" /> },
	{ key: "bicycleShop", label: () => t("layers.shopping.bicycleShop"), swatch: <DotSwatch size={8} tone="bicycleShop" /> },
];

/** The services group's symbols (the REQUEST-1 port): one tone per kind. */
const SERVICES_KINDS: readonly { key: string; label: () => string; swatch: ReactNode }[] = [
	{ key: "medical", label: () => t("layers.services.medical"), swatch: <DotSwatch size={8} tone="medical" /> },
	{ key: "bank", label: () => t("layers.services.bank"), swatch: <DotSwatch size={8} tone="bank" /> },
	{ key: "community", label: () => t("layers.services.community"), swatch: <DotSwatch size={8} tone="community" /> },
	{ key: "gym", label: () => t("layers.services.gym"), swatch: <DotSwatch size={8} tone="gym" /> },
	{ key: "aquatic", label: () => t("layers.services.aquatic"), swatch: <DotSwatch size={8} tone="aquatic" /> },
];

/** The facilities group's symbols (the REQUEST-1 port): nameless dots. */
const FACILITIES_KINDS: readonly { key: string; label: () => string; swatch: ReactNode }[] = [
	{ key: "bbq", label: () => t("layers.facilities.bbq"), swatch: <DotSwatch size={8} tone="bbq" /> },
	{ key: "outdoorGym", label: () => t("layers.facilities.outdoorGym"), swatch: <DotSwatch size={8} tone="outdoorGym" /> },
	{ key: "bicycleRepair", label: () => t("layers.facilities.bicycleRepair"), swatch: <DotSwatch size={8} tone="bicycleRepair" /> },
	{ key: "picnic", label: () => t("layers.facilities.picnic"), swatch: <DotSwatch size={8} tone="picnic" /> },
];

/** The newcomer layer's curated pins (Round 4 enrichment, always on — no
 * switch): each kind's row sits beneath the shopping symbols, in the
 * layer's own saffron and navy. */
const NEWCOMER_KINDS: readonly { key: string; label: () => string; swatch: ReactNode }[] = [
	{ key: "iranian", label: () => t("layers.newcomer.iranian"), swatch: <DotSwatch size={10} tone="iranian" /> },
	{ key: "government", label: () => t("layers.newcomer.government"), swatch: <DotSwatch size={10} tone="government" /> },
];

/** The group's swatch, in the contract colours (§7). */
function GroupSwatch({ id }: { id: OverlayId }) {
	switch (id) {
		case "streets":
			return <RoadSwatch />;
		case "transit":
			return <TransitSwatch />;
		case "shopping":
			return <DotSwatch size={10} tone="owner" />;
		case "landmarks":
			/* the curated illustrations are what the row now shows first;
			   the detail dots share the same flag */
			return <LandmarkSwatch />;
		case "parks":
			return <ParkSwatch />;
		case "taxi":
			return <DotSwatch size={10} tone="taxi" />;
		case "services":
			return <DotSwatch size={10} tone="medical" />;
		case "facilities":
			return <DotSwatch size={10} tone="bbq" />;
	}
}

/** One tick-untick row: the whole row is the checkbox's label, so it is a 44 px target. */
function GroupRow({
	id,
	icon,
	label,
	children,
}: {
	id: OverlayId;
	icon: IconName;
	label: () => string;
	children?: ReactNode;
}) {
	const on = useOverlays((s) => s.overlays[id]);
	const setOverlay = useOverlays((s) => s.setOverlay);
	return (
		<li className="u-layer-row" data-overlay={id} data-off={on ? undefined : "true"}>
			<label className="u-layer-toggle">
				<input
					type="checkbox"
					className="u-layer-checkbox"
					data-testid={`overlay-${id}`}
					checked={on}
					onChange={(event) => setOverlay(id, event.target.checked)}
				/>
				<Icon name={icon} size="lg" />
				<span className="u-layer-name">{label()}</span>
				<span className="u-layer-symbol">
					<GroupSwatch id={id} />
				</span>
			</label>
			{children}
		</li>
	);
}

/**
 * The bus sub-toggle, nested inside the public-transport row. It writes its
 * own flag (the first-visit default is the store's: on desktop, off on
 * phones); while the parent group is off the sub-toggle is disabled and
 * shows the effective state, because bus routes are a sub-toggle of public
 * transport — Agent B draws the two bus layers only while both flags are
 * on. The stored choice survives, so switching the parent back on restores
 * the bus routes the visitor had.
 */
function BusRow() {
	const transitOn = useOverlays((s) => s.overlays.transit);
	const busOn = useOverlays((s) => s.overlays.bus);
	const setOverlay = useOverlays((s) => s.setOverlay);
	return (
		<li
			className="u-layer-row u-layer-sub"
			data-overlay="bus"
			data-off={busOn ? undefined : "true"}
			data-parent-off={!transitOn ? "true" : undefined}
		>
			<label className="u-layer-toggle">
				<input
					type="checkbox"
					className="u-layer-checkbox"
					data-testid="overlay-bus"
					checked={transitOn && busOn}
					disabled={!transitOn}
					onChange={(event) => setOverlay("bus", event.target.checked)}
				/>
				{/* the bus glyph the registry already ships for the Transport
				 * tile — one key, two rows, so the registry stays at the icon
				 * system's size cap */}
				<Icon name="transport" size="lg" />
				<span className="u-layer-name">{t("layers.bus")}</span>
				<span className="u-layer-symbol">
					<BusLineSwatch />
				</span>
			</label>
		</li>
	);
}

/** The affordable-shopping symbols beneath their group's row. */
function ShoppingKinds() {
	return (
		<ul
			className="u-layer-kinds"
			// biome-ignore lint/a11y/noRedundantRoles: required for VoiceOver once list-style is none
			role="list"
			aria-label={t("layers.shopping.kinds")}
		>
			{SHOPPING_KINDS.map((kind) => (
				<li className="u-layer-kind" key={kind.key}>
					<span className="u-layer-kind-swatch">{kind.swatch}</span>
					<span>{kind.label()}</span>
				</li>
			))}
			<li className="u-layer-kind-note">{t("layers.shopping.logoNote")}</li>
		</ul>
	);
}

/** The newcomer layer's symbols (Round 4): beneath the shopping kinds —
 * the curated pins draw from zoom 14.6 with no switch to turn off. */
function NewcomerKinds() {
	return (
		<ul
			className="u-layer-kinds"
			// biome-ignore lint/a11y/noRedundantRoles: required for VoiceOver once list-style is none
			role="list"
			aria-label={t("layers.newcomer.kinds")}
		>
			{NEWCOMER_KINDS.map((kind) => (
				<li className="u-layer-kind" key={kind.key}>
					<span className="u-layer-kind-swatch">{kind.swatch}</span>
					<span>{kind.label()}</span>
				</li>
			))}
			<li className="u-layer-kind-note">{t("layers.newcomer.note")}</li>
		</ul>
	);
}

/** The services group's symbols (the REQUEST-1 port): beneath their row. */
function ServiceKinds() {
	return (
		<ul
			className="u-layer-kinds"
			// biome-ignore lint/a11y/noRedundantRoles: required for VoiceOver once list-style is none
			role="list"
			aria-label={t("layers.services.kinds")}
		>
			{SERVICES_KINDS.map((kind) => (
				<li className="u-layer-kind" key={kind.key}>
					<span className="u-layer-kind-swatch">{kind.swatch}</span>
					<span>{kind.label()}</span>
				</li>
			))}
			<li className="u-layer-kind-note">{t("layers.services.note")}</li>
		</ul>
	);
}

/** The facilities group's symbols (the REQUEST-1 port): beneath their row. */
function FacilityKinds() {
	return (
		<ul
			className="u-layer-kinds"
			// biome-ignore lint/a11y/noRedundantRoles: required for VoiceOver once list-style is none
			role="list"
			aria-label={t("layers.facilities.kinds")}
		>
			{FACILITIES_KINDS.map((kind) => (
				<li className="u-layer-kind" key={kind.key}>
					<span className="u-layer-kind-swatch">{kind.swatch}</span>
					<span>{kind.label()}</span>
				</li>
			))}
			<li className="u-layer-kind-note">{t("layers.facilities.note")}</li>
		</ul>
	);
}

/** The parks group's beach row (the REQUEST-1 port): the sand fill the
 * amended landuse kinds now draw on the coast. */
function ParksKinds() {
	return (
		<ul
			className="u-layer-kinds"
			// biome-ignore lint/a11y/noRedundantRoles: required for VoiceOver once list-style is none
			role="list"
			aria-label={t("layers.parks")}
		>
			<li className="u-layer-kind">
				<span className="u-layer-kind-swatch">
					<DotSwatch size={10} tone="beach" />
				</span>
				<span>{t("layers.beach")}</span>
			</li>
		</ul>
	);
}

/**
 * The overlay rows (contract §9) without any disclosure of their own: the
 * floating map key (`MapLegend` in ScopeCard.tsx) provides the toggle, and
 * these rows are its body. Extracted from `LayerControl` when the legend
 * moved to the floating box (the owner's PR #86 placement) so the round's
 * §9 mechanism keeps its own surface.
 */
export function LayerRows() {
	return (
		<ul
			className="u-layers"
			// biome-ignore lint/a11y/noRedundantRoles: required for VoiceOver once list-style is none
			role="list"
			aria-label={t("layers.listLabel")}
		>
			{GROUPS.map((group) => (
				<GroupRow key={group.id} id={group.id} icon={group.icon} label={group.label}>
					{group.id === "transit" && <BusRow />}
					{group.id === "shopping" && (
						<>
							<ShoppingKinds />
							<NewcomerKinds />
						</>
					)}
					{group.id === "parks" && <ParksKinds />}
					{group.id === "services" && <ServiceKinds />}
					{group.id === "facilities" && <FacilityKinds />}
				</GroupRow>
			))}
		</ul>
	);
}

/** The in-card disclosure form of the overlay control (the map-detail round's
 * Session 1–3 placement). The legend now floats (PR #86, owner request); this
 * component keeps the card-embedded shape for the unit tests and any future
 * surface that wants the control inside a panel again. */
export function LayerControl() {
	const compact = useCompactPanel();
	const phone = usePhoneLayout();
	const [open, setOpen] = useState(!(compact || phone));
	const bodyId = useId();

	return (
		<div className="u-layer-control" data-testid="layer-control" data-open={open}>
			<button
				type="button"
				className="u-disclosure-toggle u-layer-head"
				aria-expanded={open}
				aria-controls={bodyId}
				onClick={() => setOpen(!open)}
			>
				<span>{t("layers.title")}</span>
				<Chevron className="u-chevron" />
			</button>
			<div id={bodyId} hidden={!open}>
				<LayerRows />
			</div>
		</div>
	);
}
