'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {Writable} = require('node:stream');
const {once} = require('node:events');
const {createApp, byteRange, createServer} = require('../server');
const {loadCatalog} = require('../server/catalog');

// Exercise the HTTP handler without needing to reserve a TCP port.
async function request(app, url, {method = 'GET', headers = {}} = {}) {
  const chunks = [];
  const res = new Writable({
    write(chunk, encoding, done) { chunks.push(chunk); done(); }
  });
  res.statusCode = 200;
  res.headers = {};
  res.setHeader = (key, value) => { res.headers[key] = value; };
  res.writeHead = (code, values) => {
    res.statusCode = code;
    Object.assign(res.headers, values);
    return res;
  };
  const finished = once(res, 'finish');
  app({url, method, headers}, res);
  await finished;
  return {status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks)};
}

const app = createApp();
const base = '/games/apex-shift/';

test('a catalog card leads to game information, media and a standalone launcher', async () => {
  const home = await request(app, '/?q=apex');
  assert.equal(home.status, 200);
  assert.match(home.body.toString(), /class="card".*data-game="apex-shift"/);
  assert.match(home.body.toString(), /href="\/games\/apex-shift\/"/);
  const detail = await request(app, base);
  const body = detail.body.toString();
  assert.match(body, /<h1>Apex Shift<\/h1>/);
  assert.match(body, /<video controls/);
  assert.match(body, /About the game/);
  assert.match(body, /href="\/games\/apex-shift\/play\/"/);
  const launch = await request(app, base + 'play/');
  assert.match(launch.body.toString(), /id="scene"/);
  assert.doesNotMatch(launch.body.toString(), /store\.js/);
  for (const [, asset] of launch.body.toString().matchAll(/(?:src|href)="([^"]+)"/g)) {
    assert.equal((await request(app, base + 'play/' + asset)).status, 200, asset);
  }
  for (const url of ['/', '/saved/', base]) {
    const page = await request(app, url);
    for (const [, asset] of page.body.toString().matchAll(/(?:src|href|poster|data-video)="(\/[^"]*)"/g)) {
      assert.equal((await request(app, asset, {method: 'HEAD'})).status, 200, asset);
    }
  }
});

test('game links have canonical URLs and internal files are private', async () => {
  for (const url of ['/games/apex-shift', '/games/apex-shift/play', '/saved']) {
    const response = await request(app, url);
    assert.equal(response.status, 308);
    assert.equal(response.headers.Location, url + '/');
  }
  for (const url of ['/.git/config', '/package.json', '/server/index.js', '/games/unknown/',
    base + 'game.json', base + 'tests/game.test.js', base + 'docs/testing.md',
    base + 'play/../game.json', '/assets/%2e%2e/server/index.js', '/assets/%zz']) {
    assert.equal((await request(app, url)).status, 404, url);
  }
  assert.equal((await request(app, '/', {method: 'POST'})).status, 405);
});

test('the server routes HEAD and GET to the same Floodlight listing with byte-accurate lengths', async () => {
  const server = createServer();
  const handle = (req, res) => server.emit('request', req, res);
  for (const [route, status] of [['/games/floodlight-27/', 200], ['/unknown/', 404]]) {
    const get = await request(handle, route);
    const head = await request(handle, route, {method: 'HEAD'});
    assert.equal(get.status, status);
    assert.equal(head.status, status);
    assert.equal(head.body.length, 0);
    assert.deepEqual(head.headers, get.headers);
    assert.equal(head.headers['Content-Length'], get.body.length);
    assert.equal(head.headers['Content-Type'], 'text/html; charset=utf-8');
    assert.equal(head.headers['X-Content-Type-Options'], 'nosniff');
  }
});

test('the trailer supports metadata checks, byte ranges, seeking and invalid offsets', async () => {
  const url = base + 'media/trailer.webm';
  const head = await request(app, url, {method: 'HEAD'});
  assert.equal(head.body.length, 0);
  assert.equal(head.headers['Content-Type'], 'video/webm');
  const size = head.headers['Content-Length'];
  const range = value => request(app, url, {headers: {range: value}});
  const first = await range('bytes=0-3');
  assert.equal(first.status, 206);
  assert.equal(first.body.toString('hex'), '1a45dfa3');
  assert.equal(first.headers['Content-Range'], 'bytes 0-3/' + size);
  assert.deepEqual((await range('bytes=-17')).body, (await range('bytes=' + (size - 17) + '-')).body);
  assert.equal((await range('bytes=' + size + '-')).status, 416);
  assert.equal(byteRange('bytes=10-5', 20), null);
  assert.equal(byteRange('bytes=-0', 20), null);
  assert.deepEqual(byteRange('bytes=4-75', 10), {start: 4, end: 9});
});

test('unsatisfiable and unsupported ranges return the file size without streaming a body', async () => {
  const url = '/games/floodlight-27/media/trailer.webm';
  const head = await request(app, url, {method: 'HEAD', headers: {range: 'bytes=0-1'}});
  const size = head.headers['Content-Length'];
  assert.equal(head.status, 200);
  assert.ok(size > 2);
  for (const range of ['bytes=-', 'items=1-3', 'bytes=0-1,4-5', 'bytes=-0', 'bytes=8-3']) {
    const response = await request(app, url, {headers: {range}});
    assert.equal(response.status, 416, range);
    assert.equal(response.headers['Content-Range'], 'bytes */' + size);
    assert.equal(response.body.length, 0);
  }
  assert.equal(byteRange('bytes=0-', 0), null);
  assert.deepEqual(byteRange('bytes=-25', 10), {start: 0, end: 9});
});

test('new games are discovered without a route change and stay isolated', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'playdeck-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  fs.mkdirSync(path.join(root, 'public'));
  fs.writeFileSync(path.join(root, 'public', 'level.dat'), Buffer.from([0, 255]));
  const games = path.join(root, 'games');
  fs.mkdirSync(games);
  assert.equal((await request(createApp(root), '/')).status, 200);
  for (const id of ['second', 'first']) {
    const folder = path.join(games, id);
    fs.mkdirSync(path.join(folder, 'play'), {recursive: true});
    fs.mkdirSync(path.join(folder, 'media'));
    fs.writeFileSync(path.join(folder, 'play/index.html'), id);
    fs.writeFileSync(path.join(folder, 'media/card.jpg'), id);
    fs.writeFileSync(path.join(folder, 'game.json'), JSON.stringify({
      title: id + ' <demo>', summary: 'A & B', genres: ['Puzzle'], players: 'Two players',
      description: 'Instructions', cover: 'card.jpg',
      gallery: [{type: 'image', label: 'In play', src: 'card.jpg'}]
    }));
  }
  const catalog = createApp(root);
  const binary = await request(catalog, '/assets/level.dat');
  assert.equal(binary.headers['Content-Type'], 'application/octet-stream');
  assert.deepEqual([...binary.body], [0, 255]);
  const html = (await request(catalog, '/')).body.toString();
  assert.match(html, /first &lt;demo&gt;/);
  assert.match(html, /A &amp; B/);
  assert.doesNotMatch(html, /<demo>|Watch trailer/);
  assert.equal(html.match(/data-game="/g).length, 2);
  assert.ok(html.indexOf('data-game="first"') < html.indexOf('data-game="second"'));
  for (const id of ['first', 'second']) {
    const res = await request(catalog, '/games/' + id + '/play/');
    assert.equal(res.body.toString(), id);
  }
  fs.unlinkSync(path.join(games, 'first/media/card.jpg'));
  assert.equal((await request(catalog, '/games/first/media/card.jpg')).status, 404);
  assert.throws(() => loadCatalog(root), /first.*missing media\/card.jpg/);
});
