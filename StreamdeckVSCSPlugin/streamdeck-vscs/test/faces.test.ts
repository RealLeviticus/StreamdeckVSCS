import assert from "node:assert/strict";
import { test } from "node:test";
import type { VscsLine } from "../src/bridge.ts";
import { lineFace, wrap } from "../src/faces.ts";

const line = (over: Partial<VscsLine>): VscsLine => ({
	id: "ML-MUN_CTR_Hotline",
	name: "ML-MUN_CTR",
	type: "Hotline",
	state: "Closed",
	label: "MUN",
	sublabel: "Mungo",
	callable: true,
	...over
});
const decode = (image: string) => Buffer.from(image.split(",")[1], "base64").toString("utf8");
const fill = (image: string) => /fill="(#\w+)"/.exec(decode(image))?.[1];

test("a hotline that's ringing flashes, and is only solid green once connected", () => {
	const idle = fill(lineFace(line({}), true));
	const open = fill(lineFace(line({ state: "Open" }), false));
	assert.notEqual(idle, open);
	assert.equal(fill(lineFace(line({ state: "Outbound" }), true)), open);
	assert.equal(fill(lineFace(line({ state: "Outbound" }), false)), idle);
	assert.equal(fill(lineFace(line({ state: "Open" }), true)), open);
});

test("a line that can't be called is dimmed, but never while it's in use", () => {
	const dimmed = (l: VscsLine) => decode(lineFace(l, false)).includes("fill-opacity");
	assert.equal(dimmed(line({ callable: false })), true);
	assert.equal(dimmed(line({})), false);
	assert.equal(dimmed(line({ callable: false, state: "Open" })), false);
});

test("names are escaped, and may use any alphabet", () => {
	const svg = decode(lineFace(line({ label: "A&B", sublabel: "Łódź" }), false));
	assert.ok(svg.includes("A&#38;B"));
	assert.ok(svg.includes("Łódź"));
});

test("long names wrap onto at most three lines without losing words", () => {
	assert.deepEqual(wrap("Mungo"), ["Mungo"]);
	assert.deepEqual(wrap("Alice Springs"), ["Alice", "Springs"]);
	assert.deepEqual(wrap("Brisbane Approach (Gold Coast)"), ["Brisbane", "Approach", "(Gold Coast)"]);
	assert.equal(wrap("one two three four five six seven eight nine ten").length, 3);
	assert.equal(wrap("one two three four five six seven eight nine ten").join(" "), "one two three four five six seven eight nine ten");
});
