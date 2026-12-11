// Saved jobs, kept as a list of job ids in a JSON file on the server.
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

export const DEFAULT_SAVED_PATH = fileURLToPath(new URL("../data/saved.json", import.meta.url));

/** Ids with jobId added at the end. Already there: the same list, unchanged. Pure. */
export function addId(ids, jobId) {
  return ids.includes(jobId) ? ids : [...ids, jobId];
}

/** Ids without jobId. Not there: the same list, unchanged. Pure. */
export function removeId(ids, jobId) {
  return ids.includes(jobId) ? ids.filter((id) => id !== jobId) : ids;
}

/**
 * A store for saved job ids, backed by one JSON file.
 * Writes are queued one after another, so two quick saves cannot overwrite each other.
 */
export function createSavedStore(path = DEFAULT_SAVED_PATH) {
  let queue = Promise.resolve();

  async function read() {
    try {
      const ids = JSON.parse(await readFile(path, "utf8"));
      if (!Array.isArray(ids)) throw new Error(`${path} should hold a JSON array of job ids`);
      return ids;
    } catch (err) {
      if (err.code === "ENOENT") return []; // Nothing saved yet.
      throw err;
    }
  }

  async function write(ids) {
    await mkdir(dirname(path), { recursive: true });
    // Write to a temp file, then rename: a crash mid-write cannot leave half a file.
    const tmp = `${path}.tmp`;
    await writeFile(tmp, JSON.stringify(ids, null, 2) + "\n");
    await rename(tmp, path);
  }

  // Run one read-change-write at a time.
  function update(change) {
    const next = queue.then(async () => {
      const before = await read();
      const after = change(before);
      if (after !== before) await write(after);
      return { before, after };
    });
    queue = next.catch(() => {}); // A failed write must not block later ones.
    return next;
  }

  return {
    list: () => queue.then(read),
    /** Saves jobId. Returns true if it was new, false if it was already saved. */
    async add(jobId) {
      const { before, after } = await update((ids) => addId(ids, jobId));
      return after !== before;
    },
    /** Removes jobId. Returns true if it was saved, false if it was not. */
    async remove(jobId) {
      const { before, after } = await update((ids) => removeId(ids, jobId));
      return after !== before;
    },
  };
}
