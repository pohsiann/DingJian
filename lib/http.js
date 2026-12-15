// Small helpers so the API works on Vercel and in a plain Node server alike.

export function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

export function fail(res, err) {
  const status = err && err.status ? err.status : 500;
  if (status >= 500) console.error(err);
  send(res, status, { error: (err && err.message) || 'Something went wrong' });
}

export function httpError(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}

export function query(req) {
  return Object.fromEntries(new URL(req.url, 'http://localhost').searchParams);
}

export async function readRaw(req, limit = 4 * 1024 * 1024) {
  // On Vercel the body may already be buffered for us.
  if (Buffer.isBuffer(req.body)) {
    if (req.body.length > limit) throw httpError(413, 'File is too large (max 4 MB). 文件太大（最多4MB）。');
    return req.body;
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw httpError(413, 'File is too large (max 4 MB). 文件太大（最多4MB）。');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export async function readJson(req, limit = 1024 * 1024) {
  // Vercel may already have parsed the body.
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === 'string') return req.body ? JSON.parse(req.body) : {};
  const raw = await readRaw(req, limit);
  if (!raw.length) return {};
  try { return JSON.parse(raw.toString('utf8')); } catch { throw httpError(400, 'Bad request'); }
}

export function onlyMethods(req, methods) {
  if (!methods.includes(req.method)) throw httpError(405, 'Method not allowed');
}
