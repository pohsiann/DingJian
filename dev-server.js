// Local test server: serves public/ and runs api/*.js like Vercel does.
// Run: npm run dev   (data is kept in memory and lost when you stop it)
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.css': 'text/css' };
const port = Number(process.env.PORT || 3000);

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) {
      const name = url.pathname.slice(5).replace(/[^a-z-]/g, '');
      const mod = await import(pathToFileURL(path.join(root, 'api', name + '.js')).href);
      return await mod.default(req, res);
    }
    let file = path.join(root, 'public', url.pathname === '/' ? 'index.html' : ({ '/order': 'order.html', '/guide': 'guide.html' }[url.pathname] || url.pathname));
    if (!file.startsWith(path.join(root, 'public'))) throw new Error('bad path');
    const body = await fs.readFile(file);
    res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
    res.end(body);
  } catch (e) {
    res.statusCode = 404;
    res.end('Not found');
  }
}).listen(port, () => console.log(`Ding Jian orders running at http://localhost:${port}`));
