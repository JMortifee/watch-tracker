import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/worker.js";

const upload = async (sizes) => {
  const saved = [];
  const env = {
    DB: { prepare: () => ({ bind: () => ({ first: async () => ({ id: 1, photo: null, receipt: null }), run: async () => {} }) }) },
    PHOTOS: {
      // One file a page, to check that every page is counted.
      list: async ({ cursor = 0 }) => ({ objects: [{ size: sizes[cursor] }], truncated: cursor + 1 < sizes.length, cursor: cursor + 1 }),
      put: async (key) => saved.push(key),
      head: async () => ({}),
    },
  };
  const statuses = [];
  for (const path of ["watches/1/photo", "watches/1/receipt", "photos/1-a"])
    statuses.push((await worker.fetch(new Request(`http://localhost:8787/api/${path}`, { method: "PUT", headers: { "Content-Type": "image/png" }, body: "123" }), env)).status);
  return { statuses, saved: saved.length };
};

test("uploads stop before the store costs money", async () => {
  assert.deepEqual(await upload([3e9, 3e9]), { statuses: [200, 200, 200], saved: 3 });
  assert.deepEqual(await upload([4e9, 4e9]), { statuses: [507, 507, 507], saved: 0 });
});
