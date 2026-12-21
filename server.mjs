import http from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { privateRooms } from './private-rooms.mjs';

const root = fileURLToPath(new URL('.',import.meta.url));
const contentTypes = { '.svg':'image/svg+xml', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8' };

const server=http.createServer(async (request, response) => {
  let url, requestPath;
  try {
    url=new URL(request.url,'http://localhost');
    requestPath=decodeURIComponent(url.pathname);
  } catch { response.writeHead(400).end('Bad request'); return; }
  if (url.pathname.startsWith('/api/private')) return rooms(request,response,url);
  if (!['GET','HEAD'].includes(request.method)) { response.writeHead(405).end(); return; }
  const relativePath = requestPath === '/' ? '/index.html' : requestPath==='/icon.svg' ? '/public/icon.svg' : requestPath;
  const filePath = resolve(root, `.${relativePath}`);
  const asset=relative(root,filePath).replaceAll('\\','/');
  if (asset!=='index.html' && asset!=='public/icon.svg' && !asset.startsWith('src/')) { response.writeHead(404).end('Not found'); return; }
  try {
    const meta=await stat(filePath);
    if (!meta.isFile()) { response.writeHead(404).end('Not found'); return; }
    const etag=`W/"${meta.size.toString(16)}-${Math.trunc(meta.mtimeMs).toString(16)}"`;
    const headers={ 'Content-Type':contentTypes[extname(filePath)] ?? 'application/octet-stream',
      'Content-Length':meta.size, 'ETag':etag, 'Cache-Control':'no-cache', 'X-Content-Type-Options':'nosniff' };
    if (request.headers['if-none-match']===etag) { response.writeHead(304,headers).end(); return; }
    response.writeHead(200,headers);
    if (request.method==='HEAD') response.end();
    else createReadStream(filePath).on('error',()=>response.destroy()).pipe(response);
  } catch {
    response.writeHead(404).end('Not found');
  }
});
const rooms=privateRooms(server);
const port=Number(process.env.PORT ?? 4173);
const host=process.env.HOST ?? '0.0.0.0';
server.listen(port,host,()=>console.log(`EVO SOCCER: http://127.0.0.1:${server.address().port} (${host})`));
