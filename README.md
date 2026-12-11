# Job board starter

A small job board for an insiderOne work sample. It is made up: the jobs and
companies are not real.

## Run it

You need Node 20 or newer. There are no packages to install.

```
npm start      # then open http://localhost:3000
npm test       # runs the tests in test/
```

## What is here

- `server.js`: the web server. `GET /api/jobs?q=` lists jobs, `GET /` serves the page.
- `lib/jobs.js`: reading and searching the jobs. Pure functions.
- `jobs.json`: the jobs.
- `public/`: the page and its script.
- `test/`: tests, using Node's built-in test runner.

## Your task

See the work sample brief on insiderOne: add saved jobs (save, list, remove),
with tests, and add a short section to this README about what you built.

## Saved jobs (what I added)

### What I built

- A **Save** button on each job. Once saved it shows **Saved** and is disabled.
- A **Saved jobs** list at the top of the page, with a **Remove** button on each.
  It shows a short message when nothing is saved yet.
- The API:
  - `GET /api/saved` returns the saved jobs as full job objects, in the order they were saved.
  - `POST /api/saved` with `{ "jobId": "j2" }` saves a job. `201` when newly saved,
    `200` if it was already saved (still only one copy).
  - `DELETE /api/saved/:jobId` removes it and returns `204`.
  - Errors come back as `{ "error": "..." }` with a clear status: `404` for an unknown
    job id or a job that is not saved, `400` for a missing `jobId` or a body that is
    not JSON, `405` for a wrong method. None of these crash the server.
- Saved jobs are kept in `data/saved.json`, so they survive a page reload and a server
  restart. The file is created on the first save and is in `.gitignore`.

New and changed files: `lib/saved.js` (new), `server.js`, `public/index.html`,
`public/app.js`, `test/saved.test.js` (new), `test/api.test.js` (new).

### Run it and the tests

```
npm start      # then open http://localhost:3000
npm test       # 20 tests: the 3 starter tests plus 17 new ones
```

Still Node 20 or newer, still no packages. The tests use a temporary file for saved
jobs, so running them never touches your real `data/saved.json`.

- `test/saved.test.js` tests the store on its own: adding once, removing, reading back
  from the file in a fresh store, ten saves at once with no lost writes, and a broken
  file being reported rather than overwritten.
- `test/api.test.js` starts the real server on a free port and calls it with `fetch`:
  save, list, duplicate save, unknown id, bad bodies, delete, restart, and that the
  starter's routes still work.

### One decision and why

**The file stores only job ids, and `GET /api/saved` looks the jobs up in `jobs.json`
each time.** Storing a copy of each job would be simpler to read back, but the copy goes
stale when a job's stipend or title changes, and the same data would live in two places.
With ids, `jobs.json` stays the one source of truth. If a job is later removed from
`jobs.json`, it quietly drops out of the saved list instead of showing old details.

A smaller one: saves and removes go through a queue, one read-change-write at a time,
and each write goes to a temp file that is then renamed into place. Without the queue,
two quick clicks could both read the old list and one save would be lost (there is a
test for this). The rename means a crash mid-write cannot leave a half-written file.

### What I would do next

- **Saved jobs per student.** Right now there is one saved list for everyone using the
  server. With login, the file would become a map from user id to a list of ids, or
  this would move to a small database such as SQLite.
- **Make Save a toggle** (press **Saved** to unsave) and update the page without a
  second request, rolling back if the request fails.
- **Browser tests** of the page with Playwright, since the tests now cover the API but
  not the buttons.
- Fix a small starter issue: typing fast in search can show an older result last,
  because responses can arrive out of order.

Use of AI Tools

AI tools were used during development to assist with implementation. I reviewed the implementation and tested the feature to make sure it works as expected.

What I Tested
Ran npm test and confirmed that all tests passed.
Ran npm start and manually tested the feature.
Saved two jobs and reloaded the page to verify that the saved jobs persisted.
Removed a saved job and confirmed that it was removed successfully.
Stopped and restarted the server and verified that the saved list remained unchanged.
Added my own test to verify that GET /api/saved skips saved job IDs that no longer exist in jobs.json.
Reviewed lib/saved.js and server.js to understand how the saving functionality works and why only job IDs are stored.

All tests passed, and the feature is working as expected.
