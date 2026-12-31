// Works out which line each key shows, so users only have to place keys.
//
// Keys fill down each column and then across, like the buttons in the VSCS window. When there are
// more lines than keys, the next Stream Deck page carries on where the previous one stopped. Stream
// Deck doesn't tell plugins which page a key is on, so pages are recognised by an id saved in each
// key's settings, and their order is remembered in the order they were first opened.

export type PlacedKey = {
	id: string;
	column: number;
	row: number;
	/** Page id saved in the key's settings. */
	page?: string;
	/** ID the user picked in versions before 1.2, used once to put existing pages in order. */
	legacyId?: number;
};

export type Page = {
	id: string;
	/** How many line keys it had when last shown. */
	keys: number;
	legacyId?: number;
};

export class LinePages {
	#pages: Page[];
	#newId: () => string;
	/** Keys seen on each page since the plugin started. */
	#seen = new Map<string, Set<string>>();

	constructor(pages: Page[] = [], newId: () => string = () => crypto.randomUUID().slice(0, 8)) {
		this.#pages = pages.map((p) => ({ ...p }));
		this.#newId = newId;
	}

	/** For saving. */
	toJSON(): Page[] {
		return this.#pages.map((p) => ({ ...p }));
	}

	get count(): number {
		return this.#pages.length;
	}

	/** Records the keys now showing on one device and returns the id of the page they make up. */
	update(keys: PlacedKey[]): string {
		const id = this.#identify(keys) ?? this.#newId();
		let page = this.#pages.find((p) => p.id === id);
		if (!page) {
			page = this.#insert(id, keys);
		}
		page.keys = keys.length;
		this.#seen.set(id, new Set(keys.map((k) => k.id)));
		return id;
	}

	/** Position of the page, from 0. */
	indexOf(id: string): number {
		return this.#pages.findIndex((p) => p.id === id);
	}

	/** Number of lines shown on the pages before this one. */
	offsetOf(id: string): number {
		return this.#pages.slice(0, this.indexOf(id)).reduce((sum, p) => sum + p.keys, 0);
	}

	/** Makes this the first page and forgets the rest, which rejoin in the order they're next opened. */
	startFrom(id: string): void {
		this.#pages = this.#pages.filter((p) => p.id === id).map(({ id, keys }) => ({ id, keys }));
	}

	#identify(keys: PlacedKey[]): string | undefined {
		// A key pasted from another page brings that page's id with it, so go with the majority.
		const votes = new Map<string, number>();
		for (const { page } of keys) if (page) votes.set(page, (votes.get(page) ?? 0) + 1);
		const [id] = [...votes].sort((a, b) => b[1] - a[1])[0] ?? [];
		if (!id) return undefined;

		// None of the page's keys are here, so this is a copy of it, not the page itself.
		const seen = this.#seen.get(id);
		if (seen && !keys.some((k) => seen.has(k.id))) return undefined;
		return id;
	}

	#insert(id: string, keys: PlacedKey[]): Page {
		const legacyIds = keys.flatMap((k) => (k.legacyId ? [k.legacyId] : []));
		const page: Page = { id, keys: keys.length };
		let at = this.#pages.length;
		if (legacyIds.length > 0) {
			const legacyId = Math.min(...legacyIds);
			page.legacyId = legacyId;
			const later = this.#pages.findIndex((p) => p.legacyId !== undefined && p.legacyId > legacyId);
			if (later >= 0) at = later;
		}
		this.#pages.splice(at, 0, page);
		return page;
	}
}

/** Sorts keys the way the VSCS fills its window: down each column, then across. */
export function inFillOrder<T extends { column: number; row: number }>(keys: T[]): T[] {
	return [...keys].sort((a, b) => a.column - b.column || a.row - b.row);
}
