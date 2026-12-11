// A small job board: a JSON API and one page. Run with `npm start`.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { findJob, loadJobs, searchJobs } from "./lib/jobs.js";
import { createSavedStore } from "./lib/saved.js";

const PORT = Number(process.env.PORT ?? 3000);
const MAX_BODY_BYTES = 10_000;

/** An error with an HTTP status, so the handler can answer with a clear message. */
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function sendJson(res, status, body) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

async function readJsonBody(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > MAX_BODY_BYTES) throw new HttpError(413, "Request body is too large");
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw new HttpError(400, "Request body must be JSON, like {\"jobId\": \"j1\"}");
  }
}

/** The job for this id, or a 404 that names the id. */
function requireJob(jobs, jobId) {
  const job = findJob(jobs, jobId);
  if (!job) throw new HttpError(404, `No job with id "${jobId}"`);
  return job;
}

/** Saved jobs as full job objects, in the order they were saved. Ids no longer in jobs.json are skipped. */
async function savedJobs(store) {
  const [jobs, ids] = await Promise.all([loadJobs(), store.list()]);
  return ids.map((id) => findJob(jobs, id)).filter(Boolean);
}

export function createApp({ savedPath } = {}) {
  const store = createSavedStore(savedPath);

  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://localhost");

      if (req.method === "GET" && url.pathname === "/api/jobs") {
        const jobs = await loadJobs();
        return sendJson(res, 200, searchJobs(jobs, url.searchParams.get("q")));
      }

      if (url.pathname === "/api/saved") {
        if (req.method === "GET") return sendJson(res, 200, await savedJobs(store));
        if (req.method === "POST") {
          const body = await readJsonBody(req);
          const jobId = body?.jobId;
          if (typeof jobId !== "string" || !jobId.trim()) {
            throw new HttpError(400, "Send a jobId, like {\"jobId\": \"j1\"}");
          }
          const job = requireJob(await loadJobs(), jobId);
          const isNew = await store.add(job.id);
          // 201 when newly saved, 200 when it was already saved (still one copy).
          return sendJson(res, isNew ? 201 : 200, job);
        }
        throw new HttpError(405, "Use GET or POST on /api/saved");
      }

      const savedMatch = url.pathname.match(/^\/api\/saved\/([^/]+)$/);
      if (savedMatch) {
        if (req.method !== "DELETE") throw new HttpError(405, "Use DELETE on /api/saved/:jobId");
        let jobId;
        try {
          jobId = decodeURIComponent(savedMatch[1]);
        } catch {
          throw new HttpError(400, "Job id in the URL is not valid");
        }
        requireJob(await loadJobs(), jobId);
        if (!(await store.remove(jobId))) throw new HttpError(404, `Job "${jobId}" is not saved`);
        res.writeHead(204);
        return res.end();
      }

      if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/app.js")) {
        const file = url.pathname === "/" ? "index.html" : "app.js";
        const type = file.endsWith(".html") ? "text/html" : "text/javascript";
        const body = await readFile(new URL(`./public/${file}`, import.meta.url));
        res.writeHead(200, { "content-type": `${type}; charset=utf-8` });
        return res.end(body);
      }

      sendJson(res, 404, { error: "Not found" });
    } catch (err) {
      if (err instanceof HttpError) return sendJson(res, err.status, { error: err.message });
      console.error(err);
      sendJson(res, 500, { error: "Something went wrong" });
    }
  });
}

// Started directly (npm start), not imported by a test.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createApp().listen(PORT, () => console.log(`Job board on http://localhost:${PORT}`));
}
