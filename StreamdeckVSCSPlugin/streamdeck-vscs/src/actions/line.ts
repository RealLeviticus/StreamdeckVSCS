import streamDeck, {
	action,
	type DidReceiveSettingsEvent,
	type KeyAction,
	type KeyDownEvent,
	type SendToPluginEvent,
	SingletonAction,
	type WillAppearEvent,
	type WillDisappearEvent
} from "@elgato/streamdeck";
import type { JsonValue } from "@elgato/utils";
import { pressLine, type VscsLine, type VscsState } from "../bridge";
import { blankFace, lineFace } from "../faces";
import { forgetFace, runPress, setFace, unavailableFace, vscs } from "../keys";
import { inFillOrder, LinePages, type Page } from "../pages";
import type { Snapshot } from "../poller";

type LineSettings = {
	/** `auto` follows the VSCS; `manual` always shows the line in `targetId`. */
	mode?: "auto" | "manual";
	targetId?: string | null;
	/** Which page of line keys this key is on. Written by the plugin, see pages.ts. */
	page?: string;
	/** The ID auto keys needed before version 1.2. Only read to put existing pages in order. */
	autoAssignId?: string | null;
};

type GlobalSettings = { pages?: Page[] };

type LineKey = {
	action: KeyAction<LineSettings>;
	settings: LineSettings;
	/** Which line an auto key shows, counting from 0 in VSCS order. */
	position?: number;
	/** The line on the key right now, which is the one a press acts on. */
	shown?: string;
};

// Stream Deck reports a page change one key at a time; wait for all of it before working out positions.
const LAYOUT_DELAY_MS = 100;

@action({ UUID: "com.leviticus.streamdeck-vscs.line" })
export class VscsLineAction extends SingletonAction<LineSettings> {
	readonly #keys = new Map<string, LineKey>();
	#pages: LinePages | undefined;
	#pagesLoading: Promise<LinePages> | undefined;
	#layoutTimer: NodeJS.Timeout | undefined;

	override onWillAppear(ev: WillAppearEvent<LineSettings>): void {
		if (!ev.action.isKey()) return;
		const id = ev.action.id;
		this.#keys.set(id, { action: ev.action, settings: ev.payload.settings });
		void ev.action.setTitle("");
		vscs.subscribe(id, (snapshot) => this.#draw(id, snapshot));
		this.#scheduleLayout();
	}

	override onWillDisappear(ev: WillDisappearEvent<LineSettings>): void {
		const id = ev.action.id;
		this.#keys.delete(id);
		vscs.unsubscribe(id);
		forgetFace(id);
		this.#scheduleLayout();
	}

	override onDidReceiveSettings(ev: DidReceiveSettingsEvent<LineSettings>): void {
		const key = this.#keys.get(ev.action.id);
		if (!key) return;
		key.settings = ev.payload.settings;
		this.#scheduleLayout();
	}

	override async onKeyDown(ev: KeyDownEvent<LineSettings>): Promise<void> {
		// Keys inside a multi-action are never drawn, so those go by their settings.
		const target = this.#keys.get(ev.action.id)?.shown ?? (ev.payload.isInMultiAction ? manualTarget(ev.payload.settings) : undefined);
		if (target) await runPress(ev.action, () => pressLine(target));
		else if (!vscs.snapshot?.state && ev.action.isKey()) await ev.action.showAlert();
	}

	/** Messages from the settings panel. */
	override async onSendToPlugin(ev: SendToPluginEvent<JsonValue, LineSettings>): Promise<void> {
		const type = (ev.payload as { type?: string } | null)?.type;
		if (type === "startHere") {
			const page = this.#keys.get(ev.action.id)?.settings.page;
			if (page) {
				this.#pages?.startFrom(page);
				await this.#layout();
			}
		}
		await this.#sendInfo(ev.action.id);
	}

	#scheduleLayout(): void {
		clearTimeout(this.#layoutTimer);
		this.#layoutTimer = setTimeout(() => {
			this.#layout().catch((err) => streamDeck.logger.error("Could not work out key order", err));
		}, LAYOUT_DELAY_MS);
	}

	async #layout(): Promise<void> {
		this.#pagesLoading ??= streamDeck.settings.getGlobalSettings<GlobalSettings>().then((saved) => new LinePages(saved.pages));
		const pages = (this.#pages = await this.#pagesLoading);
		const before = JSON.stringify(pages);

		// Each device shows one page at a time.
		const devices = Map.groupBy(
			[...this.#keys.values()].flatMap((key) => {
				const at = key.action.coordinates;
				key.position = undefined;
				return at && isAuto(key.settings) ? [{ key, column: at.column, row: at.row }] : [];
			}),
			({ key }) => key.action.device.id
		);

		const groups = [...devices.values()].map((placed) => ({
			placed: inFillOrder(placed),
			page: pages.update(
				placed.map(({ key, column, row }) => ({
					id: key.action.id,
					column,
					row,
					page: key.settings.page,
					legacyId: Number(key.settings.autoAssignId) || undefined
				}))
			)
		}));

		for (const { placed, page } of groups) {
			const offset = pages.offsetOf(page);
			placed.forEach(({ key }, i) => {
				key.position = offset + i;
				if (key.settings.page === page) return;
				key.settings = { ...key.settings, page };
				key.action.setSettings(key.settings).catch((err) => streamDeck.logger.error("Could not save key", err));
			});
		}

		if (JSON.stringify(pages) !== before) {
			await streamDeck.settings.setGlobalSettings<GlobalSettings>({ pages: pages.toJSON() });
		}
		if (vscs.snapshot) for (const id of this.#keys.keys()) this.#draw(id, vscs.snapshot);
	}

	#draw(id: string, { status, state, blink }: Snapshot): void {
		const key = this.#keys.get(id);
		if (!key) return;
		// A new key has no position until the layout has run.
		if (isAuto(key.settings) && key.position === undefined && key.action.coordinates) return;

		const line = state && this.#lineFor(key, state);
		key.shown = line?.id;
		if (!state) setFace(key.action, unavailableFace(status));
		else setFace(key.action, line ? lineFace(line, blink) : blankFace());
	}

	#lineFor(key: LineKey, state: VscsState): VscsLine | undefined {
		if (!isAuto(key.settings)) return state.lines.find((l) => l.id === key.settings.targetId);
		return key.position === undefined ? undefined : coordLines(state)[key.position];
	}

	async #sendInfo(id: string): Promise<void> {
		const key = this.#keys.get(id);
		const page = key?.settings.page;
		const index = page && this.#pages ? this.#pages.indexOf(page) : -1;
		const snapshot = vscs.snapshot;
		await streamDeck.ui.sendToPropertyInspector({
			type: "info",
			status: snapshot?.status ?? "offline",
			lines: (snapshot?.state?.lines ?? []).map((l) => ({
				id: l.id,
				text: `${[l.label, l.sublabel].filter(Boolean).join(" - ")} (${l.type})`
			})),
			page:
				page && index >= 0
					? { number: index + 1, count: this.#pages!.count, firstLine: this.#pages!.offsetOf(page) + 1 }
					: null
		});
	}
}

function isAuto(settings: LineSettings): boolean {
	return settings.mode !== "manual";
}

function manualTarget(settings: LineSettings): string | undefined {
	return isAuto(settings) ? undefined : (settings.targetId ?? undefined);
}

/** The lines on the VSCS Coord page. Monitor lines have a page of their own there. */
function coordLines(state: VscsState): VscsLine[] {
	return state.lines.filter((l) => l.type === "Hotline" || l.type === "Coldline");
}
