'use strict';
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const {pipeline} = require('node:stream');
const {loadCatalog} = require('./catalog');
const pages = require('./pages');

const types = {
  html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8', json: 'application/json', wasm: 'application/wasm',
  svg: 'image/svg+xml', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
  avif: 'image/avif', gif: 'image/gif', ico: 'image/x-icon', webm: 'video/webm', mp4: 'video/mp4',
  ogg: 'audio/ogg', mp3: 'audio/mpeg', wav: 'audio/wav', woff2: 'font/woff2', glb: 'model/gltf-binary'
};

// Browsers request byte ranges to seek and load video metadata.
function byteRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return start <= end ? {start, end} : null;
}

function serveFile(req, res, file) {
  fs.stat(file, (err, stat) => {
    if (err) return res.writeHead(404).end();
    const size = stat.size;
    const ext = path.extname(file).slice(1).toLowerCase();
    res.setHeader('Content-Type', types[ext] || 'application/octet-stream');
    res.setHeader('Accept-Ranges', 'bytes');
    const partial = req.method === 'GET' && req.headers.range;
    const range = partial ? byteRange(req.headers.range, size) : null;
    if (partial && !range) return res.writeHead(416, {'Content-Range': 'bytes */' + size}).end();
    if (range) {
      res.statusCode = 206;
      res.setHeader('Content-Range', 'bytes ' + range.start + '-' + range.end + '/' + size);
    }
    res.setHeader('Content-Length', range ? range.end - range.start + 1 : size);
    if (req.method === 'HEAD') return res.end();
    pipeline(fs.createReadStream(file, range || {}), res, error => {
      if (error && error.code !== 'ERR_STREAM_PREMATURE_CLOSE') console.error(error);
    });
  });
}

// The HTTP server and static export share routes and a single file allowlist.
function createSite(root, base = '/') {
  const {games, files} = loadCatalog(root, base);
  const html = new Map([
    [base, pages.library(games, false, base)],
    [base + 'saved/', pages.library(games, true, base)],
    ...games.map(game => [game.base, pages.detail(game, base)])
  ]);
  return {files, html, missing: pages.missing(base)};
}

function createApp(root = path.join(__dirname, '..')) {
  const {files, html, missing} = createSite(root);
  return function handle(req, res) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('Cache-Control', 'no-cache');
    if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405, {Allow: 'GET, HEAD'}).end();
    const url = req.url.split('?')[0];
    if (files.has(url)) return serveFile(req, res, files.get(url));
    if (html.has(url + '/') || files.has(url + '/')) {
      return res.writeHead(308, {Location: url + '/'}).end();
    }
    const page = html.get(url);
    const body = page ?? missing;
    res.writeHead(page ? 200 : 404, {'Content-Type': types.html, 'Content-Length': Buffer.byteLength(body)});
    res.end(req.method === 'HEAD' ? undefined : body);
  };
}

function createServer() {
  return http.createServer(createApp());
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '127.0.0.1';
  const server = createServer();
  server.on('error', error => {
    console.error('Could not start Playdeck. ' + error.message);
    process.exitCode = 1;
  });
  server.listen(port, host, () => {
    console.log('Playdeck is running at http://' + host + ':' + server.address().port + '/');
  });
}

module.exports = {createApp, createServer, byteRange, createSite, serveFile};
