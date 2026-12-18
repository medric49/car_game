'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.resolve(root,file),'utf8');

test('startup is self-contained and every guide link resolves in this checkout',()=>{
  const html=read('play/index.html');
  assert.doesNotMatch(html,/(?:src|href)="(?:https?:)?\/\//);
  assert.doesNotMatch(read('play/style.css'),/@import|url\(/);
  for(const [,file] of html.matchAll(/(?:src|href)="([^"]+)"/g)){
    assert.ok(fs.statSync(path.resolve(root,'play',file)).isFile(),file);
  }
  const guides=fs.readdirSync(path.join(root,'docs')).filter(f=>f.endsWith('.md'));
  for(const file of ['README.md',...guides.map(f=>'docs/'+f)]){
    for(const [,target] of read(file).matchAll(/\]\(([^)]+)\)/g)){
      if(/^https?:/.test(target))continue;
      const linked=path.resolve(root,path.dirname(file),target.split('#')[0]);
      assert.ok(fs.existsSync(linked),file+' links to '+target);
    }
  }
});

test('the player guide matches every race setting, vehicle rating and song',()=>{
  for(const script of ['tracks','sim','audio'])require('../play/src/'+script+'.js');
  const guide=read('README.md');
  for(const track of Racer.tracks)assert.ok(guide.includes(track.name),track.name);
  for(const song of Racer.songs)assert.ok(guide.includes(song.name),song.name);
  for(const car of Racer.cars){
    const fields=[car.name,car.speed,car.accel,car.grip,car.brake,car.stability];
    assert.ok(guide.includes('| '+fields.join(' | ')+' |'),car.name);
  }
});
