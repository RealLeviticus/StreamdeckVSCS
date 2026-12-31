import assert from "node:assert/strict";
import { test } from "node:test";
import { inFillOrder, LinePages, type PlacedKey } from "../src/pages.ts";

/** Keys named by id, down one column, optionally already marked with a page. */
const keys = (ids: string, page?: string): PlacedKey[] => [...ids].map((id, row) => ({ id, column: 0, row, page }));

function make(saved?: ConstructorParameters<typeof LinePages>[0]) {
	let n = 0;
	return new LinePages(saved, () => `p${++n}`);
}

test("keys fill down each column, then across", () => {
	const at = (column: number, row: number) => ({ column, row });
	assert.deepEqual(inFillOrder([at(1, 0), at(0, 2), at(0, 1), at(1, 1)]), [at(0, 1), at(0, 2), at(1, 0), at(1, 1)]);
});

test("the second page carries on after the first", () => {
	const pages = make();
	const first = pages.update(keys("abc"));
	const second = pages.update(keys("de"));
	assert.equal(pages.offsetOf(first), 0);
	assert.equal(pages.offsetOf(second), 3);
});

test("adding or deleting a key moves the pages after it", () => {
	const pages = make();
	const first = pages.update(keys("abc"));
	const second = pages.update(keys("de"));
	pages.update(keys("ab", first));
	assert.equal(pages.offsetOf(second), 2);
	pages.update([...keys("ab", first), { id: "new", column: 1, row: 0 }]);
	assert.equal(pages.offsetOf(second), 3);
});

test("page order survives a restart, whichever page opens first and whatever the new key ids", () => {
	const before = make();
	const first = before.update(keys("abc"));
	const second = before.update(keys("de"));

	const after = make(JSON.parse(JSON.stringify(before)));
	assert.equal(after.update(keys("xy", second)), second);
	assert.equal(after.offsetOf(second), 3);
	assert.equal(after.update(keys("uvw", first)), first);
	assert.equal(after.count, 2);
});

test("a key pasted from another page joins the page it's on", () => {
	const pages = make();
	const first = pages.update(keys("abc"));
	const second = pages.update(keys("de"));
	assert.equal(pages.update([...keys("de", second), { id: "pasted", column: 1, row: 0, page: first }]), second);
	assert.equal(pages.offsetOf(second), 3);
});

test("a copy of a whole page becomes a new page", () => {
	const pages = make();
	const first = pages.update(keys("abc"));
	const copy = pages.update(keys("xyz", first));
	assert.notEqual(copy, first);
	assert.equal(pages.offsetOf(copy), 3);
});

test("pages set up with IDs keep their order even if the later one opens first", () => {
	const pages = make();
	const withIds = (ids: string, from: number) => keys(ids).map((k, i) => ({ ...k, legacyId: from + i }));
	const second = pages.update(withIds("de", 13));
	const first = pages.update(withIds("abc", 2));
	assert.equal(pages.offsetOf(first), 0);
	assert.equal(pages.offsetOf(second), 3);
});

test("starting from a page makes it first and drops pages that no longer exist", () => {
	const pages = make();
	pages.update(keys("abc"));
	const second = pages.update(keys("de"));
	pages.startFrom(second);
	assert.equal(pages.offsetOf(second), 0);
	assert.equal(pages.count, 1);
});
