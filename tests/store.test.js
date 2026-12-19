'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const filename = require.resolve('../public/store.js');
const script = new vm.Script(fs.readFileSync(filename, 'utf8'), {filename});

// Exercise the shipped event handlers in isolation. Chromium covers the actual
// markup, CSS, keyboard events and media playback.
function button(dataset = {}) {
  return {
    dataset,
    setAttribute(name, value) { this[name] = String(value); },
    click() { this.onclick(); },
    focus() { this.focused = true; },
    blur() { this.focused = false; }
  };
}

class Video {
  play() { return Promise.reject(new Error('Autoplay blocked')); }
  pause() { this.paused = true; }
}

function openPage({saved = false, detail = false, query = '', storage = new Map()} = {}) {
  const events = {};
  const listen = (name, fn) => { events[name] = fn; };
  const search = button();
  const form = {elements: {q: search}};
  const dialog = {
    showModal() { this.open = true; },
    close() { this.open = false; this.onclose(); }
  };
  const viewer = {
    replaceChildren(media) { this.media = media; },
    querySelector() { return this.media instanceof Video ? this.media : null; }
  };
  const games = [
    button({game: 'apex-shift', keywords: 'Apex Shift Racing'}),
    button({game: 'floodlight-27', keywords: 'Floodlight 27 Football'})
  ];
  const saves = games.map(card => button({save: card.dataset.game}));
  const views = ['grid', 'list'].map(view => button({view}));
  const image = {src: 'goal.webp', cloneNode() { return {src: this.src}; }};
  const slides = [new Video(), {querySelector: () => image}];
  const thumbs = slides.map(() => button());
  const nodes = {
    '.search': form, dialog, '#viewer': viewer, '#count': {}, '.empty': {}, '.empty h3': {},
    '#library': detail ? null : {dataset: {saved: String(saved)}},
    '.feature': saved || detail ? null : {}, '.cards': {dataset: {layout: 'grid'}},
    '[data-video]': saved || detail ? null : button({video: 'highlights.webm'})
  };
  const groups = {
    '[data-save]': detail ? saves.slice(1) : saves, '[data-game]': games, '[data-view]': views,
    '.strip button': detail ? thumbs : [], '.stage > *': detail ? slides : [],
    '.enlarge': detail ? [slides[1]] : []
  };
  const location = {pathname: saved ? '/car_game/saved/' : '/car_game/', search: query};
  script.runInNewContext({
    URLSearchParams, location, HTMLVideoElement: Video, window: {addEventListener: listen},
    document: {
      querySelector: key => nodes[key], querySelectorAll: key => groups[key] || [],
      addEventListener: listen, createElement: () => new Video()
    },
    localStorage: storage && {getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value)},
    history: {replaceState(state, title, url) { location.url = url; }}
  });
  return {games, saves, views, search, form, dialog, viewer, slides, thumbs, image, nodes, events, location};
}

test('search restores a shared URL, matches genres and preserves the hosting prefix', () => {
  const {search, games, nodes, location} = openPage({query: '?q=+FOOTball+'});
  assert.equal(search.value, ' FOOTball ');
  assert.deepEqual(games.map(card => card.hidden), [true, false]);
  assert.equal(nodes['#count'].textContent, 1);
  assert.ok(nodes['.feature'].hidden);
  search.value = 'a & b';
  search.oninput();
  assert.equal(location.url, '/car_game/?q=a%20%26%20b');
  assert.equal(nodes['.empty'].hidden, false);
  assert.equal(nodes['.empty h3'].textContent, 'No matching games');
  search.value = '';
  search.oninput();
  assert.equal(location.url, '/car_game/');
  assert.equal(nodes['#count'].textContent, 2);
  assert.equal(nodes['.feature'].hidden, false);
});

test('saved games and layout survive navigation and refresh on storage and page restore events', () => {
  const storage = new Map([['playdeck.view', 'unknown']]);
  const home = openPage({storage});
  assert.equal(home.nodes['.cards'].dataset.layout, 'grid');
  home.views[1].click();
  home.saves[0].click();
  const saved = openPage({storage, saved: true});
  assert.equal(saved.nodes['.cards'].dataset.layout, 'list');
  assert.deepEqual(saved.views.map(b => b['aria-pressed']), ['false', 'true']);
  assert.deepEqual(saved.games.map(b => b.hidden), [false, true]);
  openPage({storage, detail: true}).saves[1].click();
  saved.events.storage();
  assert.equal(saved.saves[1]['aria-pressed'], 'true');
  saved.search.value = 'racing';
  saved.search.oninput();
  assert.equal(saved.location.url, '/car_game/saved/?q=racing');
  home.saves[0].click();
  saved.events.pageshow();
  assert.equal(saved.nodes['#count'].textContent, 0);
  assert.equal(saved.nodes['.empty h3'].textContent, 'No matching games');
});

test('a page can still toggle a bookmark when storage is unavailable', () => {
  const {saves, nodes} = openPage({saved: true, storage: null});
  assert.equal(nodes['.empty h3'].textContent, 'No saved games yet');
  saves[0].click();
  assert.equal(saves[0].title, 'Remove from saved games');
  assert.equal(nodes['#count'].textContent, 1);
  saves[0].click();
  assert.equal(saves[0]['aria-pressed'], 'false');
  assert.equal(nodes['#count'].textContent, 0);
});

test('slash focuses search outside the viewer and form submission keeps the page', () => {
  const {events, search, form, dialog} = openPage();
  let prevented = 0;
  const slash = {key: '/', preventDefault() { prevented++; }};
  for (const options of [{ctrlKey: true}, {metaKey: true}, {target: search}, {key: 'a'}]) {
    events.keydown({...slash, ...options});
  }
  dialog.showModal();
  events.keydown(slash);
  assert.equal(prevented, 0);
  dialog.close();
  events.keydown(slash);
  assert.ok(search.focused);
  form.onsubmit(slash);
  assert.equal(prevented, 2);
  assert.equal(search.focused, false);
});

test('a blocked trailer retains native controls and pauses on backdrop dismissal', async () => {
  const {nodes, dialog, viewer} = openPage();
  nodes['[data-video]'].click();
  await Promise.resolve();
  const video = viewer.media;
  assert.equal(video.src, 'highlights.webm');
  assert.ok(video.controls && video.playsInline);
  dialog.onclick({target: video});
  assert.ok(dialog.open);
  dialog.onclick({target: dialog});
  assert.ok(video.paused);
  assert.equal(viewer.media, undefined);
});

test('gallery arrows wrap, move focus, pause hidden video and preserve the original image', () => {
  const {slides, thumbs, image, dialog, viewer} = openPage({detail: true});
  const previous = {key: 'ArrowLeft', preventDefault() {}};
  thumbs[0].onkeydown({key: 'Tab', preventDefault: assert.fail});
  thumbs[0].onkeydown(previous);
  assert.ok(thumbs[1].focused && slides[0].paused && slides[0].hidden);
  assert.equal(thumbs[1]['aria-pressed'], 'true');
  slides[1].onclick();
  assert.notEqual(viewer.media, image);
  assert.equal(viewer.media.src, image.src);
  dialog.close();
  assert.equal(viewer.media, undefined);
  thumbs[1].onkeydown({...previous, key: 'ArrowRight'});
  assert.ok(thumbs[0].focused && slides[1].hidden);
  assert.equal(slides[0].hidden, false);
});
