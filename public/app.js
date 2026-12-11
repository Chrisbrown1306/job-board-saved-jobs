const list = document.getElementById("jobs");
const savedList = document.getElementById("saved");
const savedEmpty = document.getElementById("saved-empty");
const search = document.getElementById("search");
const errorBox = document.getElementById("error");

let savedIds = new Set();

function describe(job) {
  return `${job.title} at ${job.company}, ${job.location}. Rs ${job.stipend.toLocaleString("en-IN")} a month.`;
}

function jobItem(job, button) {
  const li = document.createElement("li");
  const text = document.createElement("span");
  text.textContent = describe(job);
  li.append(text, button);
  return li;
}

/** Calls the API. Throws with the server's error message if the call fails. */
async function api(path, options) {
  const res = await fetch(path, options);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Request failed (${res.status})`);
  }
  return res.status === 204 ? null : res.json();
}

/** Runs an action, showing any error above the list instead of failing silently. */
async function attempt(action) {
  errorBox.textContent = "";
  try {
    await action();
  } catch (err) {
    errorBox.textContent = err.message;
  }
}

async function showSaved() {
  const jobs = await api("/api/saved");
  savedIds = new Set(jobs.map((j) => j.id));
  savedList.innerHTML = "";
  savedEmpty.hidden = jobs.length > 0;
  for (const job of jobs) {
    const remove = document.createElement("button");
    remove.textContent = "Remove";
    remove.setAttribute("aria-label", `Remove ${job.title} at ${job.company} from saved jobs`);
    remove.addEventListener("click", () => attempt(async () => {
      remove.disabled = true;
      try {
        await api(`/api/saved/${encodeURIComponent(job.id)}`, { method: "DELETE" });
      } finally {
        await refresh();
      }
    }));
    savedList.append(jobItem(job, remove));
  }
}

async function show(query = "") {
  const jobs = await api(`/api/jobs?q=${encodeURIComponent(query)}`);
  list.innerHTML = "";
  for (const job of jobs) {
    const save = document.createElement("button");
    const isSaved = savedIds.has(job.id);
    save.textContent = isSaved ? "Saved" : "Save";
    save.disabled = isSaved;
    save.setAttribute("aria-label", `Save ${job.title} at ${job.company}`);
    save.addEventListener("click", () => attempt(async () => {
      save.disabled = true;
      try {
        await api("/api/saved", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ jobId: job.id }),
        });
      } finally {
        await refresh(); // Redraw from the server either way, so the page matches what is saved.
      }
    }));
    list.append(jobItem(job, save));
  }
}

/** Saved list first, so the job list knows which Save buttons to disable. */
async function refresh() {
  await showSaved();
  await show(search.value);
}

search.addEventListener("input", () => attempt(() => show(search.value)));
attempt(refresh);
