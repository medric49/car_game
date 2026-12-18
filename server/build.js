'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {createSite} = require('./index');

function normalizeBase(base = '/car_game/') {
  if (typeof base !== 'string') throw new TypeError('SITE_BASE must be a path');
  const value = base.endsWith('/') ? base : base + '/';
  if (!base || !/^\/(?:[A-Za-z0-9_.-]+\/)*$/.test(value) ||
      value.split('/').some(part => part === '.' || part === '..')) {
    throw new Error('Invalid SITE_BASE. Use / or a path such as /car_game/');
  }
  return value;
}

function build({root = path.resolve(__dirname, '..'), base} = {}) {
  base = normalizeBase(base);
  const {files, html, missing} = createSite(root, base);
  const output = path.resolve(root, 'dist');
  const previous = fs.lstatSync(output, {throwIfNoEntry: false});
  if (previous && !previous.isDirectory()) throw new Error('Expected dist to be a directory');

  // Finish the new export before replacing the previous one. Deleted games and
  // assets then disappear on rebuild without ever copying the repository itself.
  const stage = fs.mkdtempSync(path.join(root, '.dist-'));
  function destination(url) {
    const file = path.join(stage, decodeURIComponent(url.slice(base.length)));
    fs.mkdirSync(path.dirname(file), {recursive: true});
    return file;
  }
  try {
    for (const [url, source] of files) {
      // The server also registers play/ as an alias of play/index.html.
      if (!url.endsWith('/')) fs.copyFileSync(source, destination(url));
    }
    for (const [url, page] of html) {
      fs.writeFileSync(destination(url + 'index.html'), page);
    }
    fs.writeFileSync(path.join(stage, '404.html'), missing);
    fs.writeFileSync(path.join(stage, '.nojekyll'), '');
    if (previous) fs.rmSync(output, {recursive: true});
    fs.renameSync(stage, output);
  } finally {
    fs.rmSync(stage, {recursive: true, force: true});
  }
  return output;
}

if (require.main === module) {
  const output = build({base: process.env.SITE_BASE});
  console.log('Built Playdeck in ' + output);
}

module.exports = {build, normalizeBase};
