import streamDeck, { type Action, type KeyAction } from "@elgato/streamdeck";
import type { JsonObject } from "@elgato/utils";
import { BridgeOutdatedError, fetchState } from "./bridge";
import { messageFace } from "./faces";
import { StatePoller, type Snapshot } from "./poller";

/** The one poller every key listens to. */
export const vscs = new StatePoller({
	fetchState,
	isOutdated: (err) => err instanceof BridgeOutdatedError,
	onStatusChange: (status, err) => streamDeck.logger.info(`vatSys bridge is ${status}`, err ?? "")
});

const shownImages = new Map<string, string>();

/** Sets a key's image, but only when it differs from what the key already shows. */
export function setFace<T extends JsonObject>(key: KeyAction<T>, image: string): void {
	if (shownImages.get(key.id) === image) return;
	shownImages.set(key.id, image);
	key.setImage(image).catch((err) => streamDeck.logger.error("Could not draw key", err));
}

/** Call when a key goes away: Stream Deck won't remember its image. */
export function forgetFace(id: string): void {
	shownImages.delete(id);
}

/** What to show when there's no current state, so a key never passes off old state as live. */
export function unavailableFace(status: Snapshot["status"]): string {
	return status === "outdated" ? messageFace("UPDATE", "VATSYS", "PLUGIN") : messageFace("VATSYS", "OFFLINE");
}

/** Runs what a key press asked for, and flashes the alert icon if vatSys didn't do it. */
export async function runPress<T extends JsonObject>(key: Action<T>, press: () => Promise<void>): Promise<boolean> {
	try {
		await press();
		return true;
	} catch (err) {
		streamDeck.logger.warn("Key press failed", err);
		if (key.isKey()) await key.showAlert();
		return false;
	} finally {
		await vscs.refresh();
	}
}
