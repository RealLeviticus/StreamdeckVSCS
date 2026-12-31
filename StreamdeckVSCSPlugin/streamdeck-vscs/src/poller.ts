import type { VscsState } from "./bridge";

export type Snapshot = {
	/** `offline`: vatSys can't be reached. `outdated`: the two plugins' versions don't match. */
	status: "online" | "offline" | "outdated";
	/** Only set while online, so stale state can't be shown as if it were current. */
	state?: VscsState;
	/** Flips on every poll, for flashing keys. */
	blink: boolean;
};

type Listener = (snapshot: Snapshot) => void;

type Options = {
	fetchState: () => Promise<VscsState>;
	isOutdated?: (err: unknown) => boolean;
	onStatusChange?: (status: Snapshot["status"], err?: unknown) => void;
	intervalMs?: number;
};

/** Polls the bridge once for all keys, and only while at least one key is showing. */
export class StatePoller {
	#options: Options;
	#listeners = new Map<string, Listener>();
	#timer: NodeJS.Timeout | undefined;
	/** The current polling loop; undefined while no key is showing. */
	#loop: symbol | undefined;
	#snapshot: Snapshot | undefined;
	#blink = false;
	#lastSent = 0;
	#lastApplied = 0;

	constructor(options: Options) {
		this.#options = options;
	}

	get snapshot(): Snapshot | undefined {
		return this.#snapshot;
	}

	subscribe(id: string, listener: Listener): void {
		this.#listeners.set(id, listener);
		if (this.#snapshot) listener(this.#snapshot);
		if (!this.#loop) {
			this.#loop = Symbol();
			void this.#poll(this.#loop);
		}
	}

	unsubscribe(id: string): void {
		this.#listeners.delete(id);
		if (this.#listeners.size > 0) return;
		this.#loop = undefined;
		clearTimeout(this.#timer);
		// By the time a key shows again this would be old news.
		this.#snapshot = undefined;
	}

	/** Fetches now, e.g. straight after a key press. */
	async refresh(): Promise<void> {
		const order = ++this.#lastSent;
		let next: Snapshot;
		let error: unknown;
		try {
			next = { status: "online", state: await this.#options.fetchState(), blink: this.#blink };
		} catch (err) {
			error = err;
			next = { status: this.#options.isOutdated?.(err) ? "outdated" : "offline", blink: this.#blink };
		}

		// A slow reply from before a key press must not overwrite the newer one from after it.
		if (order < this.#lastApplied || !this.#loop) return;
		this.#lastApplied = order;

		if (next.status !== this.#snapshot?.status) this.#options.onStatusChange?.(next.status, error);
		this.#snapshot = next;
		for (const listener of [...this.#listeners.values()]) listener(next);
	}

	async #poll(loop: symbol): Promise<void> {
		this.#blink = !this.#blink;
		await this.refresh();
		// Switching pages can stop this loop and start another while the request was in flight.
		if (this.#loop !== loop) return;
		this.#timer = setTimeout(() => void this.#poll(loop), this.#options.intervalMs ?? 500);
	}
}
