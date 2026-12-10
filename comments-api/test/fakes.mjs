// In-memory stand-ins for Cloudflare D1 and R2, used by Node tests.
import { DatabaseSync } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const MIGRATIONS = fileURLToPath(new URL("../migrations/", import.meta.url));

const clean = (args) => args.map((a) => (a === undefined ? null : a));

function runAll(sqlite, sql, args) {
  const st = sqlite.prepare(sql);
  if (/^\s*(select|with|pragma)/i.test(sql) || /\breturning\b/i.test(sql)) {
    const results = st.all(...args).map((r) => ({ ...r }));
    return { results, success: true, meta: { changes: 0, last_row_id: 0 } };
  }
  const info = st.run(...args);
  return {
    results: [],
    success: true,
    meta: { changes: Number(info.changes), last_row_id: Number(info.lastInsertRowid) },
  };
}

export function fakeD1() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys = ON");
  const files = readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort();
  for (const f of files) sqlite.exec(readFileSync(join(MIGRATIONS, f), "utf8"));

  const bound = (sql, args) => ({
    _sql: sql,
    _args: args,
    bind: (...more) => bound(sql, clean(more)),
    all: async () => runAll(sqlite, sql, args),
    first: async (col) => {
      const row = sqlite.prepare(sql).get(...args);
      if (row === undefined) return null;
      return col === undefined ? { ...row } : (row[col] ?? null);
    },
    run: async () => {
      const r = runAll(sqlite, sql, args);
      return { success: true, meta: r.meta };
    },
  });

  return {
    prepare: (sql) => bound(sql, []),
    async batch(stmts) {
      sqlite.exec("BEGIN");
      try {
        const out = stmts.map((s) => runAll(sqlite, s._sql, s._args));
        sqlite.exec("COMMIT");
        return out;
      } catch (e) {
        sqlite.exec("ROLLBACK");
        throw e;
      }
    },
  };
}

async function toBytes(body) {
  if (body instanceof Uint8Array) return new Uint8Array(body);
  if (body instanceof ArrayBuffer) return new Uint8Array(body.slice(0));
  if (typeof Blob !== "undefined" && body instanceof Blob) return new Uint8Array(await body.arrayBuffer());
  throw new TypeError("fakeR2.put: unsupported body type");
}

export function fakeR2() {
  const store = new Map();
  return {
    async put(key, body, opts = {}) {
      store.set(key, { bytes: await toBytes(body), httpMetadata: opts.httpMetadata || {} });
    },
    async get(key) {
      const o = store.get(key);
      if (!o) return null;
      const copy = () => o.bytes.slice();
      return {
        body: new Blob([copy()]).stream(),
        arrayBuffer: async () => copy().buffer,
        httpMetadata: o.httpMetadata,
        size: o.bytes.byteLength,
      };
    },
    async delete(keys) {
      for (const k of Array.isArray(keys) ? keys : [keys]) store.delete(k);
    },
    keys: () => [...store.keys()],
  };
}
