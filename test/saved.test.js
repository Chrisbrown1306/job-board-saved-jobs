import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addId, createSavedStore, removeId } from "../lib/saved.js";

async function tempPath(t) {
  const dir = await mkdtemp(join(tmpdir(), "saved-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return join(dir, "saved.json");
}

test("addId adds once and keeps order", () => {
  assert.deepEqual(addId([], "j1"), ["j1"]);
  assert.deepEqual(addId(["j1"], "j2"), ["j1", "j2"]);
  const ids = ["j1"];
  assert.equal(addId(ids, "j1"), ids, "already saved: same list back");
});

test("removeId removes, and leaves the list alone if the id is not there", () => {
  assert.deepEqual(removeId(["j1", "j2"], "j1"), ["j2"]);
  const ids = ["j1"];
  assert.equal(removeId(ids, "j9"), ids);
});

test("store starts empty when there is no file yet", async (t) => {
  const store = createSavedStore(await tempPath(t));
  assert.deepEqual(await store.list(), []);
});

test("store saves to the file, and a new store reads it back", async (t) => {
  const path = await tempPath(t);
  const store = createSavedStore(path);
  assert.equal(await store.add("j2"), true);
  assert.equal(await store.add("j5"), true);
  assert.equal(await store.add("j2"), false, "second save of j2 is not new");

  assert.deepEqual(JSON.parse(await readFile(path, "utf8")), ["j2", "j5"]);
  assert.deepEqual(await createSavedStore(path).list(), ["j2", "j5"], "like a server restart");

  assert.equal(await store.remove("j2"), true);
  assert.equal(await store.remove("j2"), false);
  assert.deepEqual(await store.list(), ["j5"]);
});

test("many saves at once all land, with no lost writes or duplicates", async (t) => {
  const store = createSavedStore(await tempPath(t));
  const ids = ["j1", "j2", "j3", "j4", "j1", "j2"];
  await Promise.all(ids.map((id) => store.add(id)));
  assert.deepEqual(await store.list(), ["j1", "j2", "j3", "j4"]);
});

test("a file that is not a list is an error, not silently wiped", async (t) => {
  const path = await tempPath(t);
  await writeFile(path, '{"oops": true}');
  const store = createSavedStore(path);
  await assert.rejects(store.list(), /JSON array/);
  await assert.rejects(store.add("j1"));
  assert.equal(await readFile(path, "utf8"), '{"oops": true}', "file left as it was");
});
