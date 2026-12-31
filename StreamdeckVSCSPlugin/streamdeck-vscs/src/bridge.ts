/** What the vatSys plugin reports. Mirrors Models.cs in VscsStreamdeckBridge. */
export type VscsState = {
	apiVersion: number;
	/** In the order the VSCS shows them: hotlines, then coldlines, each sorted by button text. */
	lines: VscsLine[];
	toggles: {
		group: boolean;
		allSpeaker: boolean;
		tonesSpeaker: boolean;
		mute: boolean;
		atisReceive: boolean;
	};
};

export type VscsLine = {
	id: string;
	name: string;
	type: string;
	state: string;
	label: string;
	sublabel: string;
	/** False when a call couldn't connect, e.g. the controller isn't using vatSys voice. */
	callable: boolean;
};

/** The vatSys plugin is running, but it's a version this plugin can't work with. */
export class BridgeOutdatedError extends Error {}

const BASE = "http://127.0.0.1:18084";
const API_VERSION = 2;

// Without a limit, one reply that never comes would stop every key from updating.
const TIMEOUT_MS = 2000;

async function request<T>(method: "GET" | "POST", path: string): Promise<T> {
	const res = await fetch(`${BASE}${path}`, {
		method,
		// The bridge refuses requests without this header, which keeps websites from using it.
		headers: { "X-VSCS-Bridge": String(API_VERSION) },
		signal: AbortSignal.timeout(TIMEOUT_MS)
	});
	if (!res.ok) throw new Error(`Bridge error ${res.status}: ${await res.text()}`);
	return (await res.json()) as T;
}

export async function fetchState(): Promise<VscsState> {
	const state = await request<VscsState>("GET", "/state");
	if (state.apiVersion !== API_VERSION) {
		throw new BridgeOutdatedError(`vatSys plugin uses API ${state.apiVersion ?? 1}, expected ${API_VERSION}`);
	}
	return state;
}

export async function pressLine(id: string): Promise<void> {
	await request("POST", `/line/${encodeURIComponent(id)}/toggle`);
}

export async function toggleSwitch(target: "allspeaker" | "mute"): Promise<void> {
	await request("POST", `/toggle/${target}`);
}

export async function openDevices(): Promise<void> {
	await request("POST", "/open/devices");
}
