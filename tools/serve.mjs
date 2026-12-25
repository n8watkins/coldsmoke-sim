#!/usr/bin/env node
// node tools/serve.mjs [port]   serves the sim at http://localhost:8080 (any static file server does the same job)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css' };

export function serve(port = 0) {
  return new Promise((done) => {
    const server = http.createServer((q, s) => {
      let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); const ours = f === root + path.sep || f.startsWith(root + path.sep);
      if (ours && fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
      if (!ours || !fs.existsSync(f)) { s.writeHead(404); return s.end(); }
      s.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(s);
    }).listen(port, '127.0.0.1', () => done(server));
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) { const server = await serve(+process.argv[2] || 8080); console.log(`Coldsmoke Sim is at http://localhost:${server.address().port}`); }
