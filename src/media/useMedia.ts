import { useEffect, useState } from "react";
import type { ZodType } from "zod";
import { fetchDataJson } from "../core/loader";
import {
	factsFile,
	type FactsFile,
	MEDIA,
	photosFile,
	type PhotosFile,
	type SuburbFacts,
	type SuburbPhoto,
} from "./schema";

/**
 * public/media/facts.json and public/media/photos.json, each loaded once and
 * only when a suburb preview or page first shows media — never at startup,
 * so the opening budget is unchanged. Both go through the shared core
 * loader (one request per file for the whole app), each is checked against
 * its Zod contract, and the parsed files are cached here so later mounts
 * never refetch — and start with the files in hand, so a later mount shows
 * its block in its first render. A missing file (the pipeline has not
 * landed yet) resolves null silently; a file that fails its contract says
 * why once and also resolves null — either way nothing reaches the
 * visitor. Nothing here throws: media is an enhancement, never a reason
 * for a page to break.
 */
type Slot<T> = { load?: Promise<T | null>; value?: T | null };

let factsSlot: Slot<FactsFile> = {};
let photosSlot: Slot<PhotosFile> = {};

async function loadFile<T>(
	url: string,
	contract: ZodType<T>,
	what: string,
): Promise<T | null> {
	const raw = await fetchDataJson(url);
	if (raw === null) return null;
	const parsed = contract.safeParse(raw);
	if (parsed.success) return parsed.data;
	console.error(
		`${url} fails its media contract; ${what} show nothing`,
		parsed.error,
	);
	return null;
}

/** One file per slot: the first caller fetches; later callers get its promise and, once settled, its value. Never rejects. */
function load<T>(
	slot: Slot<T>,
	url: string,
	contract: ZodType<T>,
	what: string,
) {
	slot.load ??= loadFile(url, contract, what)
		.then(
			(file) => file,
			() => null,
		)
		.then((file) => {
			slot.value = file;
			return file;
		});
	return slot.load;
}

/** The facts file, parsed and cached (null when missing or invalid). */
export function loadFacts(): Promise<FactsFile | null> {
	return load(factsSlot, MEDIA.facts, factsFile, "quick facts");
}

/** The photos file, parsed and cached (null when missing or invalid). */
export function loadPhotos(): Promise<PhotosFile | null> {
	return load(photosSlot, MEDIA.photos, photosFile, "photos");
}

type Files = { facts: FactsFile | null; photos: PhotosFile | null };

/** Both files, one object, once both loads have settled; null until then. */
let files: Files | null = null;

function settled(): Files | null {
	if (
		files === null &&
		factsSlot.value !== undefined &&
		photosSlot.value !== undefined
	) {
		files = { facts: factsSlot.value, photos: photosSlot.value };
	}
	return files;
}

/** Test hook: drop the cached files between isolated cases. */
export function __resetMediaForTests(): void {
	factsSlot = {};
	photosSlot = {};
	files = null;
}

/** An entry of a file's record, or null — own keys only, so no inherited name ever counts as a suburb. */
function entry<T>(
	record: Record<string, T> | null | undefined,
	suburbId: string,
): T | null {
	return record !== null &&
		record !== undefined &&
		Object.hasOwn(record, suburbId)
		? record[suburbId]
		: null;
}

export type Media = {
	/** The suburb's quick facts, or null when the file has no usable entry for it. */
	facts: SuburbFacts | null;
	/** The suburb's freely licensed photo, or null when there is none. */
	photo: SuburbPhoto | null;
	/** True until both files have resolved; render nothing meanwhile. */
	loading: boolean;
};

/** Facts and photo for one suburb. Loads both files on first mount; a later mount starts from the cache. */
export function useMedia(suburbId: string): Media {
	const [state, setState] = useState<Files | null>(settled);

	useEffect(() => {
		/* In hand already (a later mount), or the files settle between this
		   mount's render and its effect: adopt them. Same object when the
		   state already holds them, so React bails out. */
		const ready = settled();
		if (ready !== null) {
			setState(ready);
			return;
		}
		let live = true;
		Promise.all([loadFacts(), loadPhotos()]).then(() => {
			const loaded = settled();
			if (live && loaded !== null) setState(loaded);
		});
		return () => {
			live = false;
		};
	}, []);

	return {
		facts: entry(state?.facts?.suburbs, suburbId),
		photo: entry(state?.photos?.photos, suburbId),
		loading: state === null,
	};
}
