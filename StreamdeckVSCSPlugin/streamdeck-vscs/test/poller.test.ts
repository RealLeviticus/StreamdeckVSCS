import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import type { VscsState } from "../src/bridge.ts";
import { type Snapshot, StatePoller } from "../src/poller.ts";

const state = (mute: boolean) => ({ toggles: { mute } }) as VscsState;

test("many keys share one request, and polling stops when the last key goes", async () => {
	let requests = 0;
	const poller = new StatePoller({ intervalMs: 20, fetchState: async () => (requests++, state(false)) });
	for (const id of ["a", "b", "c"]) poller.subscribe(id, () => {});
	await sleep(5);
	assert.equal(requests, 1);
	for (const id of ["a", "b", "c"]) poller.unsubscribe(id);
	await sleep(60);
	assert.equal(requests, 1);
});

test("changing pages mid-request doesn't start a second polling loop", async () => {
	let running = 0;
	let most = 0;
	const poller = new StatePoller({
		intervalMs: 5,
		fetchState: async () => {
			most = Math.max(most, ++running);
			await sleep(10);
			running--;
			return state(false);
		}
	});
	for (let i = 0; i < 5; i++) {
		poller.subscribe("a", () => {});
		poller.unsubscribe("a");
	}
	await sleep(30);
	most = 0;
	poller.subscribe("a", () => {});
	await sleep(100);
	poller.unsubscribe("a");
	assert.equal(most, 1);
});

test("a failed poll reports offline with no state, then recovers", async () => {
	let up = true;
	const seen: Snapshot[] = [];
	const poller = new StatePoller({
		intervalMs: 10,
		fetchState: async () => {
			if (!up) throw new Error("down");
			return state(true);
		}
	});
	poller.subscribe("a", (s) => seen.push(s));
	await sleep(5);
	assert.equal(seen.at(-1)?.status, "online");
	up = false;
	await sleep(30);
	assert.equal(seen.at(-1)?.status, "offline");
	assert.equal(seen.at(-1)?.state, undefined);
	up = true;
	await sleep(30);
	assert.equal(seen.at(-1)?.status, "online");
	poller.unsubscribe("a");
});

test("a slow reply from before a key press doesn't overwrite the one from after it", async () => {
	const replies = [sleep(40).then(() => state(false)), Promise.resolve(state(true))];
	const poller = new StatePoller({ intervalMs: 1000, fetchState: () => replies.shift()! });
	let last: Snapshot | undefined;
	poller.subscribe("a", (s) => (last = s));
	await poller.refresh();
	assert.equal(last?.state?.toggles.mute, true);
	await sleep(60);
	assert.equal(last?.state?.toggles.mute, true);
	poller.unsubscribe("a");
});
