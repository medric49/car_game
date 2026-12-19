'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');
require('../play/teams.js');
const {teams, kits, badge} = globalThis.FL;
const hex = /^#[0-9a-f]{6}$/;
const unique = values => new Set(values).size;

test('the roster has original clubs, named clubs, and distinct national teams on six continents', () => {
  const clubs = teams.filter(t => t.kind === 'club');
  const countries = teams.filter(t => t.kind === 'country');
  assert.ok(clubs.filter(t => !t.realClub).length >= 48);
  assert.ok(clubs.filter(t => t.realClub).length >= 24);
  assert.ok(countries.length >= 64);
  assert.equal(unique(countries.map(t => t.region)), 6);
  for (const nation of ['Canada','France','Gabon']) assert.ok(countries.some(t => t.name === nation));
  for (const name of ['Barcelona','Liverpool','Bayern Munich','Paris Saint-Germain','AC Milan']) {
    assert.ok(clubs.some(t => t.name === name && t.realClub));
  }
  for (const key of ['id','code','name']) assert.equal(unique(teams.map(t => t[key])), teams.length, key);
  for (const t of teams) {
    assert.match(t.id,/^[a-z0-9]+(-[a-z0-9]+)*$/);
    assert.match(t.code,/^[A-Z0-9]{3}$/);
    assert.ok(t.region && t.rating > 0 && t.rating < 100);
  }
});

test('every XI and bench has a complete, repeatable fictional squad', () => {
  const context = vm.createContext({});
  for (const file of ['ratings','teams']) {
    vm.runInContext(readFileSync(require.resolve('../play/'+file+'.js'), 'utf8'),context);
  }
  assert.equal(JSON.stringify(context.FL.teams) === JSON.stringify(teams), true);
  const all = teams.flatMap(team => team.squad);
  assert.equal(unique(all.map(p => p.name)), all.length);
  for (const t of teams) {
    assert.equal(t.squad.length, 23);
    assert.deepEqual(t.squad.slice(0,11).map(p=>p.role), 'GK DF DF DF DF MF MF MF FW FW FW'.split(' '));
    assert.equal(unique(t.squad.slice(11).map(p=>p.role)), 4);
    assert.equal(unique(t.squad.map(p=>p.number)), t.squad.length);
    for (const p of t.squad) {
      assert.ok(Number.isInteger(p.number) && p.number > 0 && p.number < 100);
      assert.ok(Number.isInteger(p.rating) && p.rating > 0 && p.rating < 100);
      assert.match(p.name,/^\S+ .+/);
      assert.match(p.skin,hex);
      assert.match(p.hair,hex);
    }
  }
});

test('each possible pairing resolves visually distinct shirts without altering club colours', () => {
  function distance(a,b) {
    return Math.hypot(...[1,3,5].map(i => parseInt(a.slice(i,i+2),16) - parseInt(b.slice(i,i+2),16)));
  }
  const before = teams.map(t => [t.primary,t.secondary,t.shorts]);
  for (const home of teams) for (const away of teams) {
    const [a,b] = kits(home,away);
    assert.equal(a.primary,home.primary);
    for (const color of [a.primary,a.secondary,a.shorts,b.primary,b.secondary,b.shorts]) assert.match(color,hex);
    assert.ok(distance(a.primary,b.primary) > 140, home.code+' / '+away.code);
  }
  assert.deepEqual(teams.map(t => [t.primary,t.secondary,t.shorts]),before);
});

test('badges render inline with independent clipping and no external references', () => {
  const ids = new Set();
  for (const team of [...teams,...teams]) {
    const svg = badge(team);
    assert.match(svg,/viewBox="0 0 100 112"/);
    assert.ok(svg.includes('>'+team.code+'</text>'));
    assert.doesNotMatch(svg,/undefined|NaN|<script|href=|url\(https?:/);
    const id = svg.match(/<clipPath id="([^"]+)"/)[1];
    assert.ok(!ids.has(id) && svg.includes('url(#'+id+')'));
    ids.add(id);
  }
});
