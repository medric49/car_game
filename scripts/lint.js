'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');

// Keep local validation available without installing development packages.
let checked = 0;
function check(file) {
  const content = fs.readFileSync(file, 'utf8');
  if (/^([<=>]{7})( |$)/m.test(content)) throw new Error(file + ' has an unresolved merge conflict');
  if (/[ \t]+$/m.test(content)) throw new Error(file + ' contains trailing whitespace');
  if (/\.[cm]?js$/.test(file)) execFileSync(process.execPath, ['--check', file], {stdio: 'inherit'});
  if (file.endsWith('.json')) {
    try { JSON.parse(content); }
    catch (error) { throw new Error(file + ' — ' + error.message); }
  }
  checked++;
}

function checkDirectory(dir) {
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) checkDirectory(file);
    if (entry.isFile() && /\.(?:[cm]?js|json|css|html|ya?ml)$/.test(file)) check(file);
  }
}

check('package.json');
for (const dir of ['.github/workflows', 'games', 'public', 'server', 'scripts', 'tests']) checkDirectory(dir);
console.log('Checked ' + checked + ' files.');
