// Document store: one Postgres table of JSON documents keyed by path, e.g. "orders/abc123".
// Set DJ_MEMORY_STORE=1 to keep everything in memory (local testing only).
import { httpError } from './http.js';
import { databaseUrl } from './env.js';

const memory = process.env.DJ_MEMORY_STORE === '1';
const mem = globalThis.__djMem || (globalThis.__djMem = new Map());

let sql = null;
let ready = null;

async function db() {
  if (!sql) {
    const url = databaseUrl();
    if (!url) throw httpError(500, 'Database not connected. In Vercel, open Storage and add a Neon Postgres database to this project.');
    const { neon } = await import('@neondatabase/serverless');
    sql = neon(url);
  }
  if (!ready) {
    ready = (async () => {
      await sql`create table if not exists docs (
        path text primary key,
        coll text not null,
        data jsonb not null,
        updated_at timestamptz not null default now()
      )`;
      await sql`create index if not exists docs_coll_idx on docs (coll)`;
      await sql`create table if not exists files (
        id text primary key,
        type text not null,
        data text not null,
        created_at timestamptz not null default now()
      )`;
    })().catch(e => { ready = null; throw e; });
  }
  await ready;
  return sql;
}

const collOf = path => path.split('/')[0];

export async function listColl(coll) {
  if (memory) {
    return [...mem.entries()].filter(([p]) => collOf(p) === coll).map(([p, v]) => ({ path: p, data: structuredClone(v) }));
  }
  const s = await db();
  return await s`select path, data from docs where coll = ${coll}`;
}

export async function getDoc(path) {
  if (memory) return mem.has(path) ? structuredClone(mem.get(path)) : null;
  const s = await db();
  const rows = await s`select data from docs where path = ${path}`;
  return rows.length ? rows[0].data : null;
}

export async function putDoc(path, data) {
  if (memory) { mem.set(path, structuredClone(data)); return; }
  const s = await db();
  const json = JSON.stringify(data);
  await s`insert into docs (path, coll, data, updated_at)
          values (${path}, ${collOf(path)}, ${json}::jsonb, now())
          on conflict (path) do update set data = excluded.data, updated_at = now()`;
}

export async function delDoc(path) {
  if (memory) { mem.delete(path); return; }
  const s = await db();
  await s`delete from docs where path = ${path}`;
}

// Payment screenshots, kept in the same database (base64 text).
const memFiles = globalThis.__djFiles || (globalThis.__djFiles = new Map());

export async function putFile(id, type, buf) {
  if (memory) { memFiles.set(id, { type, buf }); return; }
  const s = await db();
  await s`insert into files (id, type, data) values (${id}, ${type}, ${buf.toString('base64')})`;
}

export async function getFile(id) {
  if (memory) return memFiles.get(id) || null;
  const s = await db();
  const rows = await s`select type, data from files where id = ${id}`;
  return rows.length ? { type: rows[0].type, buf: Buffer.from(rows[0].data, 'base64') } : null;
}
