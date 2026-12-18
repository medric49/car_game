'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {loadCatalog} = require('../server/catalog');
const {createSite} = require('../server');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'playdeck-catalog-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  const folder = path.join(root, 'games', 'test-game');
  fs.mkdirSync(path.join(root, 'public'));
  fs.mkdirSync(path.join(folder, 'play'), {recursive: true});
  fs.mkdirSync(path.join(folder, 'media'));
  fs.writeFileSync(path.join(folder, 'play/index.html'), 'Launch');
  fs.writeFileSync(path.join(folder, 'media/card.webp'), 'Image');
  const image = {type: 'image', label: 'First frame', src: 'card.webp'};
  const manifest = {
    title: 'Demo', summary: 'Demo summary', description: 'Gameplay',
    players: 'Solo', genres: ['Puzzle'], gallery: [image], cover: image.src
  };
  function write(fields = {}) {
    fs.writeFileSync(path.join(folder, 'game.json'), JSON.stringify({...manifest, ...fields}));
  }
  write();
  return {root, folder, write, image};
}

test('a malformed manifest identifies the game and the field to correct', t => {
  const {root, folder, write, image} = fixture(t);
  for (const [fields, reason] of [
    [{title: ' '}, 'missing title'], [{players: 1}, 'missing players'],
    [{summary: null}, 'missing summary'], [{description: []}, 'missing description'],
    [{genres: []}, 'invalid genres'], [{genres: ['Puzzle', '']}, 'invalid genres'],
    [{featured: 'yes'}, 'invalid featured flag'], [{details: false}, 'invalid details'],
    [{controls: [['Move']]}, 'invalid controls'], [{controls: [['Jump', 5]]}, 'invalid controls'],
    [{gallery: []}, 'add at least one gallery item'],
    [{gallery: [null]}, 'invalid gallery item'],
    [{gallery: [{...image, label: ' '}]}, 'invalid gallery item'],
    [{gallery: [{...image, type: 'video'}]}, 'invalid media filename'],
    [{cover: '../card.webp'}, 'invalid media filename'],
    [{logo: 'absent.svg'}, 'missing media/absent.svg']
  ]) {
    write(fields);
    assert.throws(() => loadCatalog(root), {message: 'test-game/game.json: ' + reason});
  }
  write();
  fs.unlinkSync(path.join(folder, 'play/index.html'));
  assert.throws(() => loadCatalog(root), /missing play\/index.html/);
  fs.renameSync(folder, path.join(root, 'games', 'Invalid Name'));
  assert.throws(() => loadCatalog(root), /lowercase, hyphenated folder name/);
});

test('nested assets are URL-encoded once and links, hidden files and unfinished games stay private', t => {
  const {root, folder} = fixture(t);
  fs.mkdirSync(path.join(root, 'games/draft'));
  fs.mkdirSync(path.join(folder, 'play/art'));
  const asset = path.join(folder, 'play/art/ball #1%.bin');
  fs.writeFileSync(asset, 'Asset');
  fs.writeFileSync(path.join(folder, 'play/art/.hidden'), 'Private');
  fs.symlinkSync(path.join(folder, 'media'), path.join(folder, 'play/link'), 'junction');
  const {games, files} = loadCatalog(root, '/test/');
  assert.deepEqual(games.map(game => game.id), ['test-game']);
  assert.equal(games[0].card, games[0].cover);
  assert.equal(games[0].gallery[0].poster, games[0].cover);
  const play = '/test/games/test-game/play/';
  assert.equal(files.get(play), files.get(play + 'index.html'));
  assert.equal(files.get(play + 'art/ball%20%231%25.bin'), asset);
  assert.equal(files.has(play + 'link/card.webp'), false);
  assert.equal(files.has(play + 'art/.hidden'), false);
  fs.rmSync(path.join(folder, 'media'), {recursive: true});
  assert.throws(() => loadCatalog(root), /Missing directory .*media/);
});

test('the first video can be featured after a still and all displayed metadata stays plain text', t => {
  const {root, folder, write, image} = fixture(t);
  fs.writeFileSync(path.join(folder, 'media/demo.webm'), 'Video');
  const video = {type: 'video', src: 'demo.webm', label: 'Watch "this"', poster: image.src};
  write({gallery: [image, video], details: "It's <local>", controls: [['Look & aim', '<left>']]});
  const {html} = createSite(root, '/preview/');
  const detail = html.get('/preview/games/test-game/');
  assert.match(html.get('/preview/'), /data-video="\/preview\/games\/test-game\/media\/demo.webm"/);
  assert.doesNotMatch(html.get('/preview/saved/'), /class="feature"/);
  assert.match(detail, /aria-label="Watch &quot;this&quot;" hidden/);
  assert.match(detail, /It&#39;s &lt;local&gt;/);
  assert.match(detail, /Look &amp; aim/);
  assert.match(detail, /&lt;left&gt;/);
});
