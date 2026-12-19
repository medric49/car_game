'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../play/teams.js');
const {teams,positions,attributeGroups,ability,playerProfile} = globalThis.FL;
const players = teams.flatMap(t=>t.squad);

test('each squad covers all twelve positions with a 4-3-3 starting XI and wide midfield substitutes',()=>{
  const groups = [
    ['Forward','FW','ST RW LW'],
    ['Midfielder','MF','CAM CM CDM RM LM'],
    ['Defender','DF','CB RB LB'],
    ['Goalkeeper','GK','GK']
  ];
  for (const [primary,role,codes] of groups) for (const code of codes.split(' ')) {
    assert.equal(positions[code].primary,primary);
    assert.equal(positions[code].role,role);
    assert.ok(positions[code].name);
  }
  const codes = new Set(Object.keys(positions));
  assert.equal(codes.size,12);
  for (const {squad} of teams) {
    const lineup = squad.map(p=>p.position);
    assert.deepEqual(lineup.slice(0,11),'GK LB CB CB RB CM CDM CAM LW ST RW'.split(' '));
    assert.deepEqual(new Set(lineup),codes);
    assert.ok(['GK','LM','RM'].every(code=>lineup.slice(11).includes(code)));
    for (const p of squad) {
      assert.equal(p.primaryPosition,positions[p.position].primary);
      assert.equal(p.role,positions[p.position].role);
    }
  }
});

test('every player has 34 integer skills and seven headline ratings rounded from their own skills',()=>{
  const fields = {
    PAC:'acceleration sprintSpeed',
    SHO:'finishing longShots penalties positioning shotPower volleys',
    PAS:'crossing curve freeKicks longPassing shortPassing vision',
    DRI:'agility balance reactions ballControl dribbling composure',
    DEF:'defensiveAwareness heading interceptions standingTackle slidingTackle',
    PHY:'aggression jumping stamina strength',
    GK:'diving handling kicking gkPositioning reflexes'
  };
  assert.deepEqual(attributeGroups.map(g=>g.code),Object.keys(fields));
  for (const group of attributeGroups) {
    assert.deepEqual(Object.keys(group.fields),fields[group.code].split(' '));
    assert.ok(group.name && Object.values(group.fields).every(label=>label.length));
  }
  for (const p of players) {
    assert.equal(Object.keys(p.attributes).length,34);
    assert.equal(Object.keys(p.ratings).length,7);
    for (const {code,fields} of attributeGroups) {
      const values = Object.keys(fields).map(key=>p.attributes[key]);
      assert.ok(values.every(n=>Number.isInteger(n) && n>=0 && n<=100),p.name+' '+code);
      assert.equal(p.ratings[code],Math.round(values.reduce((sum,n)=>sum+n,0)/values.length));
    }
  }
});

test('position specialities hold across squads and players at the same overall vary individually',()=>{
  assert.equal(new Set(players.map(p=>JSON.stringify(p.attributes))).size,players.length);
  const at = code => players.filter(p=>p.position===code);
  const mean = (position,key) => {
    const group = at(position);
    return group.reduce((total,p)=>total+p.attributes[key],0)/group.length;
  };
  for (const [specialist,other,skill] of [
    ['ST','CM','finishing'], ['ST','CB','composure'], ['CAM','ST','vision'],
    ['CM','LW','shortPassing'], ['CDM','CAM','interceptions'], ['CB','CM','defensiveAwareness'],
    ['LB','CB','stamina'], ['RB','CB','stamina'], ['LM','LW','stamina'], ['RM','RW','stamina'],
    ['LW','ST','acceleration'], ['RW','ST','acceleration'], ['GK','CB','gkPositioning']
  ]) assert.ok(mean(specialist,skill)>mean(other,skill)+5,specialist+' '+skill);
  for (const wing of ['LW','RW']) {
    assert.ok(mean(wing,'sprintSpeed')>mean('CB','sprintSpeed')+10);
    assert.ok(mean('CB','defensiveAwareness')>mean(wing,'defensiveAwareness')+30);
  }
  for (const code of Object.keys(positions)) {
    const peers = at(code).filter(p=>p.rating===78);
    assert.ok(new Set(peers.map(p=>p.ratings.PAC)).size>=3,code+' needs distinct pace profiles');
  }
});

test('the same seed reproduces a profile and higher overall improves skills within a position',()=>{
  for (const code of Object.keys(positions)) {
    const lower = playerProfile(code,70,0);
    const higher = playerProfile(code,85,0);
    assert.deepEqual(playerProfile(code,70,0),lower);
    for (const key of Object.keys(lower.attributes)) {
      assert.ok(higher.attributes[key]>=lower.attributes[key],code+' '+key);
    }
    const headline = code==='GK' ? 'GK' : 'PAC';
    assert.ok(higher.ratings[headline]>lower.ratings[headline]);
  }
});

test('ability normalises skills, respects zero, and uses neutral values for missing data',()=>{
  const p = {attributes:{finishing:0,vision:83,stamina:100,curve:-2,agility:102,handling:NaN}};
  assert.equal(ability(p,'finishing'),0);
  assert.equal(ability(p,'vision'),.83);
  assert.equal(ability(p,'stamina'),1);
  assert.equal(ability(p,'curve'),0);
  assert.equal(ability(p,'agility'),1);
  assert.equal(ability(p,'handling'),.75);
  assert.equal(ability(p,'kicking'),.75);
  assert.equal(ability({},'vision'),.75);
});

test('sharing skills with starters and substitutes cannot change roster values or match fitness',()=>{
  for (const member of teams[0].squad) {
    const player = {...member,stamina:.3};
    assert.equal(Reflect.set(player.attributes,'stamina',0),false);
    assert.equal(Reflect.set(player.ratings,'PHY',0),false);
    assert.equal(ability(player,'stamina'),member.attributes.stamina/100);
    assert.equal(player.stamina,.3);
    assert.equal(member.stamina,undefined);
  }
});
