// Payment screenshot upload. Body: the raw file. Header x-file-type: its MIME type.
// Stored in Vercel Blob (connect a Blob store to the project in Vercel > Storage).
import crypto from 'node:crypto';
import { send, fail, readRaw, onlyMethods, httpError } from '../lib/http.js';
import { requireSession } from '../lib/auth.js';
import { blobToken, blobReady } from '../lib/env.js';

const TYPES = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif',
  'image/heic': 'heic', 'image/heif': 'heif', 'application/pdf': 'pdf',
};

const mem = globalThis.__djFiles || (globalThis.__djFiles = new Map());

export default async function handler(req, res) {
  try {
    onlyMethods(req, ['POST']);
    requireSession(req);
    const type = String(req.headers['x-file-type'] || '').toLowerCase();
    const ext = TYPES[type];
    if (!ext) throw httpError(415, 'Please upload a photo (JPG, PNG, WebP, HEIC) or a PDF. 请上传图片或PDF。');
    const buf = await readRaw(req);
    if (!buf.length) throw httpError(400, 'Empty file');
    const name = `payments/${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${ext}`;

    if (process.env.DJ_MEMORY_STORE === '1') {
      const id = crypto.randomUUID();
      mem.set(id, { type, buf });
      return send(res, 200, { id, url: `/api/file?id=${id}`, contentType: type, sizeBytes: buf.length });
    }

    if (!blobReady()) {
      throw httpError(500, 'File storage not connected. In Vercel, open Storage and add a Blob store to this project. 未连接文件存储。');
    }
    const { put } = await import('@vercel/blob');
    const opts = { access: 'public', contentType: type, addRandomSuffix: true };
    // Vercel passes a short-lived sign-in token with each request; hand it to the Blob library.
    const oidc = req.headers['x-vercel-oidc-token'];
    if (oidc && !process.env.VERCEL_OIDC_TOKEN) process.env.VERCEL_OIDC_TOKEN = oidc;
    if (blobToken()) opts.token = blobToken();
    else if (oidc) opts.oidcToken = oidc;
    const blob = await put(name, buf, opts);
    send(res, 200, { id: blob.url, url: blob.url, contentType: type, sizeBytes: buf.length });
  } catch (e) { fail(res, e); }
}
