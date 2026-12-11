// Tests the saved-jobs API through real HTTP requests to the app.
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../server.js";

let server;
let base;
let dir;
let savedPath;

async function start() {
  server = createApp({ savedPath });
  await new Promise((resolve) => server.listen(0, resolve)); // Port 0: any free port.
  base = `http://localhost:${server.address().port}`;
}

async function stop() {
  await new Promise((resolve) => server.close(resolve));
}

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "api-"));
  savedPath = join(dir, "saved.json"); // Each test gets its own file; the real one is never touched.
  await start();
});

afterEach(async () => {
  await stop();
  await rm(dir, { recursive: true, force: true });
});

const save = (body) =>
  fetch(`${base}/api/saved`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
const listSaved = async () => (await fetch(`${base}/api/saved`)).json();
const unsave = (id) => fetch(`${base}/api/saved/${id}`, { method: "DELETE" });

test("GET /api/saved is empty at first", async () => {
  const res = await fetch(`${base}/api/saved`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), []);
});

test("POST saves a job and GET lists it as a full job", async () => {
  const res = await save({ jobId: "j2" });
  assert.equal(res.status, 201);
  assert.equal((await res.json()).company, "Kite Learning");

  const saved = await listSaved();
  assert.deepEqual(saved.map((j) => j.id), ["j2"]);
  assert.equal(saved[0].title, "Frontend Developer Intern");
});

test("saving the same job twice keeps one copy", async () => {
  assert.equal((await save({ jobId: "j3" })).status, 201);
  assert.equal((await save({ jobId: "j3" })).status, 200);
  assert.deepEqual((await listSaved()).map((j) => j.id), ["j3"]);
});

test("saved jobs keep the order they were saved in", async () => {
  await save({ jobId: "j6" });
  await save({ jobId: "j1" });
  assert.deepEqual((await listSaved()).map((j) => j.id), ["j6", "j1"]);
});

test("an unknown job id gets a clear 404, and nothing is saved", async () => {
  const res = await save({ jobId: "nope" });
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { error: 'No job with id "nope"' });
  assert.deepEqual(await listSaved(), []);
});

test("a bad body gets a 400 with a message, not a crash", async () => {
  for (const body of ["not json", "{}", { jobId: "" }, { jobId: 42 }, "null"]) {
    const res = await save(body);
    assert.equal(res.status, 400, `body ${JSON.stringify(body)}`);
    assert.match((await res.json()).error, /jobId|JSON/);
  }
  // The server is still up.
  assert.equal((await fetch(`${base}/api/jobs`)).status, 200);
});

test("DELETE removes a saved job", async () => {
  await save({ jobId: "j1" });
  await save({ jobId: "j4" });
  const res = await unsave("j1");
  assert.equal(res.status, 204);
  assert.deepEqual((await listSaved()).map((j) => j.id), ["j4"]);
});

test("DELETE of a job that is not saved, or does not exist, is a clear 404", async () => {
  let res = await unsave("j1");
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { error: 'Job "j1" is not saved' });

  res = await unsave("nope");
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { error: 'No job with id "nope"' });
});

test("saved jobs survive a server restart", async () => {
  await save({ jobId: "j5" });
  await stop();
  await start(); // Same saved file, new server.
  assert.deepEqual((await listSaved()).map((j) => j.id), ["j5"]);
});

test("wrong methods get a 405", async () => {
  assert.equal((await fetch(`${base}/api/saved`, { method: "PUT" })).status, 405);
  assert.equal((await fetch(`${base}/api/saved/j1`)).status, 405);
});

test("the starter's routes still work", async () => {
  const jobs = await (await fetch(`${base}/api/jobs?q=kosha`)).json();
  assert.deepEqual(jobs.map((j) => j.id), ["j4"]);
  const page = await fetch(`${base}/`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Saved jobs/);
});
