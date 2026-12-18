'use strict';
const fs = require('node:fs');
const path = require('node:path');

const isText = value => typeof value === 'string' && value.trim() !== '';
const isDirectory = dir => fs.lstatSync(dir, {throwIfNoEntry: false})?.isDirectory();

// Build an explicit list of publishable files. No request path becomes a disk path.
function publish(files, dir, prefix) {
  if (!isDirectory(dir)) throw new Error('Missing directory ' + dir);
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    if (entry.name.startsWith('.')) continue;
    const file = path.join(dir, entry.name);
    const url = prefix + encodeURIComponent(entry.name);
    if (entry.isDirectory()) publish(files, file, url + '/');
    if (entry.isFile()) files.set(url, file);
  }
}

function loadGame(folder, id, files, siteBase) {
  const base = siteBase + 'games/' + id + '/';
  const game = JSON.parse(fs.readFileSync(path.join(folder, 'game.json'), 'utf8'));
  function check(condition, message) {
    if (!condition) throw new Error(id + '/game.json: ' + message);
  }
  check(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id), 'use a lowercase, hyphenated folder name');
  for (const field of ['title', 'players', 'summary', 'description']) {
    check(isText(game[field]), 'missing ' + field);
  }
  check(Array.isArray(game.genres) && game.genres.length && game.genres.every(isText), 'invalid genres');
  check(game.featured === undefined || typeof game.featured === 'boolean', 'invalid featured flag');
  check(game.details === undefined || isText(game.details), 'invalid details');
  const controls = game.controls ?? [];
  check(Array.isArray(controls) && controls.every(pair =>
    Array.isArray(pair) && pair.length === 2 && pair.every(isText)), 'invalid controls');

  publish(files, path.join(folder, 'play'), base + 'play/');
  publish(files, path.join(folder, 'media'), base + 'media/');
  const index = files.get(base + 'play/index.html');
  check(index, 'missing play/index.html');
  files.set(base + 'play/', index);

  function media(name) {
    check(isText(name) && /^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/.test(name), 'invalid media filename');
    const url = base + 'media/' + name;
    check(files.has(url), 'missing media/' + name);
    return url;
  }
  check(Array.isArray(game.gallery) && game.gallery.length, 'add at least one gallery item');
  const gallery = game.gallery.map(item => {
    check(['image', 'video'].includes(item?.type) && isText(item.label), 'invalid gallery item');
    const src = media(item.src);
    return {type: item.type, src, label: item.label, poster: item.type === 'video' ? media(item.poster) : src};
  });
  return {
    ...game, id, base, controls, gallery,
    cover: media(game.cover), card: media(game.card || game.cover),
    logo: game.logo ? media(game.logo) : null
  };
}

function loadCatalog(root, siteBase = '/') {
  const files = new Map();
  publish(files, path.join(root, 'public'), siteBase + 'assets/');
  const games = [];
  const dir = path.join(root, 'games');
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    const folder = path.join(dir, entry.name);
    if (!fs.lstatSync(path.join(folder, 'game.json'), {throwIfNoEntry: false})?.isFile()) continue;
    games.push(loadGame(folder, entry.name, files, siteBase));
  }
  games.sort((a, b) => a.title.localeCompare(b.title, 'en'));
  return {games, files};
}

module.exports = {loadCatalog, publish};
