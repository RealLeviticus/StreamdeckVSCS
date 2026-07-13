export type VscsState = {
	frequencies: VscsFrequency[];
	lines: VscsLine[];
	toggles: {
		group: boolean;
		allSpeaker: boolean;
		tonesSpeaker: boolean;
		mute: boolean;
		atisReceive: boolean;
	};
	networkValid: boolean;
	error?: string;
};

export type VscsFrequency = {
	id: string;
	name: string;
	frequency: number;
	receive: boolean;
	transmit: boolean;
	friendlyName?: string;
};

export type VscsLine = {
	id: string;
	name: string;
	type: string;
	state: string;
	external: boolean;
	color?: string;
};

const BASE = "http://127.0.0.1:18084";

async function http<T>(path: string, options: RequestInit = {}): Promise<T> {
	const res = await fetch(`${BASE}${path}`, {
		...options,
		headers: {
			"Content-Type": "application/json",
			...(options.headers ?? {})
		}
	});

	if (!res.ok) {
		const msg = await res.text();
		throw new Error(`Bridge error ${res.status}: ${msg}`);
	}

	if (res.status === 204) return undefined as unknown as T;
	return (await res.json()) as T;
}

// Many buttons poll the bridge at once; share one in-flight request and a
// short-lived cache so the bridge only sees a couple of requests per second
// regardless of how many keys are on the deck.
const STATE_CACHE_MS = 250;
let cachedState: VscsState | undefined;
let cachedAt = 0;
let inflight: Promise<VscsState> | undefined;

export async function fetchState(): Promise<VscsState> {
	if (cachedState && Date.now() - cachedAt < STATE_CACHE_MS) return cachedState;
	if (inflight) return inflight;
	inflight = http<VscsState>("/state")
		.then((state) => {
			cachedState = state;
			cachedAt = Date.now();
			return state;
		})
		.finally(() => {
			inflight = undefined;
		});
	return inflight;
}

function invalidateState(): void {
	cachedState = undefined;
	cachedAt = 0;
}

export async function setFrequencyMode(id: string, mode: "off" | "rx" | "tx"): Promise<void> {
	await http(`/freq/${encodeURIComponent(id)}/mode`, { method: "POST", body: JSON.stringify(mode) });
	invalidateState();
}

export async function removeFrequency(id: string): Promise<void> {
	await http(`/freq/${encodeURIComponent(id)}/remove`, { method: "POST" });
	invalidateState();
}

export async function toggleLine(id: string): Promise<void> {
	await http(`/line/${encodeURIComponent(id)}/toggle`, { method: "POST" });
	invalidateState();
}

export async function toggleSwitch(target: "group" | "allspeaker" | "tonesspeaker" | "mute" | "atis"): Promise<void> {
	await http(`/toggle/${target}`, { method: "POST" });
	invalidateState();
}

export async function openDevices(): Promise<void> {
	await http("/open/devices", { method: "POST" });
}
