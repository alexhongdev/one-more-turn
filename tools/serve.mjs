// 검사할 때만 쓰는 작은 서버. 깃허브 주소와 똑같은 모양으로 세 서버를 띄워요.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { build } from './server.mjs';

const site = path.resolve('.check-site');
fs.rmSync(site, { recursive: true, force: true });
for (const t of ['dev', 'test', 'prod']) build(t, site, '1234567890');
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
http.createServer((q, r) => {
  const url = new URL(q.url, 'http://x'), base = '/one-more-turn/';
  if (url.pathname === '/ien-mate/') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end('<title>다른 앱</title>'); }
  let f = url.pathname.startsWith(base) ? path.join(site, decodeURIComponent(url.pathname.slice(base.length))) : '';
  if (!f.startsWith(site)) { r.writeHead(404); return r.end(); }
  if (f.endsWith(path.sep) || f === site) f = path.join(f, 'index.html');
  fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(f)] || 'text/plain' }); r.end(e ? '' : d); });
}).listen(4173, '127.0.0.1');
