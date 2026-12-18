'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const {createRequire} = require('node:module');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

function project(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'playdeck-cli-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  for (const dir of ['games', 'public', 'server', 'scripts', 'tests', '.github/workflows']) {
    fs.mkdirSync(path.join(root, dir), {recursive: true});
  }
  fs.writeFileSync(path.join(root, 'package.json'), '{}');
  return root;
}

// Run the command as the entry point with an isolated environment. Resolve its
// imports normally but point its catalog and build output at the test project.
function run(root, command, env) {
  const filename = require.resolve('../server/' + command);
  const localRequire = createRequire(filename);
  const entry = {exports: {}};
  localRequire.main = entry;
  const process = {env}, stdout = [], stderr = [];
  vm.runInNewContext(fs.readFileSync(filename, 'utf8'), {
    module: entry, require: localRequire, __dirname: path.join(root, 'server'), process,
    console: {log: line => stdout.push(line), error: line => stderr.push(line)}
  }, {filename});
  return {stdout, stderr, process};
}

test('start honors the host and port, reports the actual bound port and exits on listen errors', t => {
  const root = project(t);
  const calls = [];
  t.mock.method(http.Server.prototype, 'listen', function (port, host, callback) {
    calls.push([port, host]);
    if (port === 3000) return this.emit('error', new Error('Address in use'));
    this.address = () => ({port: 4201});
    callback();
  });
  const success = run(root, 'index', {HOST: 'localhost', PORT: '0'});
  assert.match(success.stdout[0], /http:\/\/localhost:4201\//);
  assert.deepEqual(success.stderr, []);
  const failure = run(root, 'index', {});
  assert.deepEqual(calls, [[0, 'localhost'], [3000, '127.0.0.1']]);
  assert.equal(failure.process.exitCode, 1);
  assert.match(failure.stderr[0], /Address in use/);
  assert.deepEqual(failure.stdout, []);
});

test('build uses SITE_BASE for an empty library and rejects invalid paths before replacing it', t => {
  const root = project(t);
  const {stdout} = run(root, 'build', {SITE_BASE: '/test/preview'});
  const dist = path.join(root, 'dist');
  assert.ok(stdout[0].includes(dist));
  const index = path.join(dist, 'index.html');
  const html = fs.readFileSync(index, 'utf8');
  assert.match(html, /href="\/test\/preview\/saved\/"/);
  assert.doesNotMatch(html, /class="feature"/);
  assert.throws(() => run(root, 'build', {SITE_BASE: '//bad/'}), /SITE_BASE/);
  assert.equal(fs.readFileSync(index, 'utf8'), html);
});

test('lint checks nested source files and ignores dependencies and hidden files', t => {
  const cwd = project(t);
  const script = require.resolve('../scripts/lint');
  const lint = () => spawnSync(process.execPath, [script], {cwd, encoding: 'utf8'});
  const game = path.join(cwd, 'games/example');
  fs.mkdirSync(path.join(game, 'node_modules'), {recursive: true});
  fs.writeFileSync(path.join(game, 'node_modules/broken.js'), 'const ;');
  fs.writeFileSync(path.join(game, '.hidden.json'), '{');
  fs.writeFileSync(path.join(game, 'play.js'), 'const ready = true;');
  const valid = lint();
  assert.equal(valid.status, 0, valid.stderr);
  assert.match(valid.stdout, /Checked 2 files/);
  for (const [file, source, reason] of [
    ['style.css', 'body {} \n', /trailing whitespace/],
    ['index.html', '<<<<<<< HEAD\n', /unresolved merge conflict/],
    ['game.json', '{', /game\.json/],
    ['menu.js', 'const ;', /SyntaxError/]
  ]) {
    const target = path.join(game, file);
    fs.writeFileSync(target, source);
    const result = lint();
    assert.equal(result.status, 1, file);
    assert.match(result.stderr, reason);
    fs.unlinkSync(target);
  }
});
