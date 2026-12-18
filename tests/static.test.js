'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {build, normalizeBase} = require('../server/build');

function project(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'playdeck-static-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  for (const dir of ['public', 'games']) {
    fs.cpSync(path.join(__dirname, '..', dir), path.join(root, dir), {recursive: true});
  }
  return root;
}

for (const base of ['/car_game/', '/']) {
  test('static navigation and assets work under ' + base, t => {
    const root = project(t);
    const dist = build({root, base});
    const site = new URL(base, 'https://example.org');
    const fileFor = route => path.join(dist, route && !route.endsWith('/') ? route : route + 'index.html');

    // Resolve links as a browser would, including requests to nested missing pages.
    function page(route, request = route) {
      const html = fs.readFileSync(fileFor(route), 'utf8');
      const address = new URL(request, site);
      const destinations = [];
      for (const [, ref] of html.matchAll(/(?:href|src|poster|data-video|action)="([^"#]+)"/g)) {
        const url = new URL(ref, address);
        assert.equal(url.origin, site.origin, ref);
        assert.ok(url.pathname.startsWith(base), ref + ' escapes ' + base);
        const target = decodeURIComponent(url.pathname.slice(base.length));
        assert.ok(fs.statSync(fileFor(target)).isFile(), route + ' → ' + ref);
        destinations.push(target);
      }
      return {html, destinations};
    }

    const home = page('');
    const saved = page('saved/');
    assert.ok(home.destinations.includes('saved/'));
    assert.ok(saved.destinations.includes(''));
    assert.ok(page('404.html', 'some/missing/path').destinations.includes(''));
    for (const slug of ['apex-shift', 'floodlight-27']) {
      const game = 'games/' + slug + '/';
      assert.ok(home.destinations.includes(game));
      assert.ok(saved.destinations.includes(game));
      const detail = page(game);
      assert.ok(detail.destinations.includes(''));
      assert.ok(detail.destinations.includes(game + 'play/'));
      assert.match(page(game + 'play/').html, /<canvas /);
    }
  });
}

test('a rebuild removes stale files and excludes private and development files', t => {
  const root = project(t);
  fs.writeFileSync(path.join(root, 'public', '.private'), 'hidden');
  const dist = build({root});
  fs.writeFileSync(path.join(dist, 'obsolete.html'), 'old content');
  build({root});
  for (const file of ['obsolete.html', 'assets/.private', 'games/apex-shift/game.json',
    'games/apex-shift/docs', 'games/floodlight-27/tests', 'games/floodlight-27/README.md']) {
    assert.equal(fs.existsSync(path.join(dist, file)), false, file);
  }
});

test('site base defaults to the project path and rejects ambiguous or external URLs', () => {
  assert.equal(normalizeBase(), '/car_game/');
  assert.equal(normalizeBase('/preview'), '/preview/');
  for (const base of ['', null, 42, '//example.org/', '/../', '/a/./b/', '/a?b/', '/a#b/']) {
    assert.throws(() => normalizeBase(base), /SITE_BASE/);
  }
});

test('a failed copy removes staging files and preserves the previous export', t => {
  const root = project(t);
  const dist = build({root});
  const index = path.join(dist, 'index.html');
  const original = fs.readFileSync(index, 'utf8');
  t.mock.method(fs, 'copyFileSync', () => { throw new Error('Disk full'); });
  assert.throws(() => build({root, base: '/preview/'}), /Disk full/);
  assert.equal(fs.readFileSync(index, 'utf8'), original);
  assert.deepEqual(fs.readdirSync(root).filter(file => file.startsWith('.dist-')), []);
});

test('a non-directory at the export path is never overwritten', t => {
  const root = project(t);
  const file = path.join(root, 'dist');
  fs.writeFileSync(file, 'Keep me');
  assert.throws(() => build({root}), /Expected dist to be a directory/);
  assert.equal(fs.readFileSync(file, 'utf8'), 'Keep me');
});
