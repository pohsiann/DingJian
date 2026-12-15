// Payment screenshot upload. Body: the raw file. Header x-file-type: its MIME type.
// Files are kept in the app's database and only shown to signed-in staff.
import crypto from 'node:crypto';
import { send, fail, readRaw, onlyMethods, httpError } from '../lib/http.js';
import { requireSession } from '../lib/auth.js';
import { putFile } from '../lib/store.js';

const TYPES = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif',
  'image/heic': 'heic', 'image/heif': 'heif', 'application/pdf': 'pdf',
};

export default async function handler(req, res) {
  try {
    onlyMethods(req, ['POST']);
    requireSession(req);
    const type = String(req.headers['x-file-type'] || '').toLowerCase();
    if (!TYPES[type]) throw httpError(415, 'Please upload a photo (JPG, PNG, WebP, HEIC) or a PDF. 请上传图片或PDF。');
    const buf = await readRaw(req, 3 * 1024 * 1024);
    if (!buf.length) throw httpError(400, 'Empty file');
    const id = crypto.randomUUID();
    await putFile(id, type, buf);
    send(res, 200, { id, url: `/api/file?id=${id}`, contentType: type, sizeBytes: buf.length });
  } catch (e) { fail(res, e); }
}
