(() => {
  'use strict';
  const F=globalThis.FL;
  const $ = selector => document.querySelector(selector);
  const views = {broadcast:'Broadcast',wide:'Wide',end:'End line',close:'Close'};
  const kinds = {kickoff:'Kick-off',throw:'Throw-in',corner:'Corner',penalty:'Penalty',free:'Free kick',
    indirect:'Indirect free kick',goalKick:'Goal kick',drop:'Dropped ball'};
  const touch = matchMedia('(any-pointer: coarse)').matches || navigator.maxTouchPoints>0;
  const map = $('#map').getContext('2d');
  const pad = n => String(Math.floor(n)).padStart(2,'0');
  function text(el,value) {
    if (el.textContent!==value) el.textContent=value;
  }
  function radar(m) {
    map.clearRect(0,0,408,264);
    map.strokeStyle='#fff9';
    map.lineWidth=2;
    map.beginPath();
    map.rect(12,8,384,248);
    map.rect(12,58,60,148);
    map.rect(336,58,60,148);
    map.moveTo(204,8); map.lineTo(204,256);
    map.moveTo(237,132); map.arc(204,132,33,0,Math.PI*2);
    map.stroke();
    function dot(p,r,color,edge) {
      map.beginPath();
      map.arc(204+p.x*3.65,132+p.z*3.65,r,0,2*Math.PI);
      map.fillStyle=color; map.fill(); map.strokeStyle=edge; map.stroke();
    }
    for (const p of m.players) if (!p.red) {
      const active=p.id===m.selected;
      dot(p,active?9:6,m.kits[p.team].primary,active?'#c4ff4b':'#fff');
    }
    dot(m.ball,6,'#fff','#000');
  }
  const nodes = Object.fromEntries(['clock','goals','nameplate','charge','footballer','event','hint','restart']
    .map(id=>[id,$('#'+id)]));
  const left = $('#left'), right = $('#right'), cam = $('#camera span');
  const bar = $('#charge i'), shirt = $('#footballer strong'), name = $('#footballer span');
  const vitals = Array.from(document.querySelectorAll('#footballer .vitals'),row=>({
    fill:row.querySelector('i'), value:row.querySelector('output')
  }));
  const gauges = $('#gauges');
  let playerBars;
  function fitness(m,renderer) {
    const selected=m.players[m.selected];
    [selected.stamina,selected.sprintEnergy].forEach((amount,index)=>{
      const pct=Math.round(amount*100);
      vitals[index].fill.style.transform='scaleX('+amount+')';
      text(vitals[index].value,pct+'%');
    });
    nodes.footballer.classList.toggle('low',selected.stamina<.25);
    nodes.footballer.classList.toggle('spent',selected.exhausted);
    const width=window.innerWidth, height=window.innerHeight;
    // Place the controlled player first. Stack nearby opponents' bars above
    // the name and reserve instead of merging them during shoulder contact.
    const visible=[];
    for (const p of m.players) {
      const gauge=playerBars[p.id],root=gauge.root;
      const active=p.id===m.selected;
      const point=!p.red && renderer.screen(p.x,active?2.63:2.06,p.z);
      if (!point || point[0]<0 || point[0]>=width || point[1]<0 || point[1]>=height) {
        if(!root.hidden) root.hidden=true;
        continue;
      }
      if(root.hidden) root.hidden=false;
      gauge.x=Math.round(point[0]);
      gauge.y=Math.round(point[1]);
      gauge.active=active;
      gauge.halfWidth=active ? Math.min(30,Math.max(16,width*.015)) : Math.min(20,Math.max(9,width*.00975));
      visible.push(gauge);
      root.classList.toggle('selected',active);
      root.classList.toggle('running',p.sprinting);
      root.classList.toggle('low',p.stamina<.25);
      root.classList.toggle('spent',p.exhausted);
      gauge.energy.style.transform='scaleX('+p.stamina+')';
      gauge.reserve.style.transform='scaleX('+p.sprintEnergy+')';
    }
    visible.sort((a,b)=>Number(b.active)-Number(a.active)||b.y-a.y);
    for(let i=0;i<visible.length;i++) {
      const gauge=visible[i];
      for(let j=0;j<i;j++){
        const other=visible[j];
        const label=other.active && !nodes.nameplate.hidden && !touch;
        if(Math.abs(gauge.x-other.x)>gauge.halfWidth+(label?38:other.halfWidth)+1)continue;
        const top=other.y-(label?37:other.active?11:9);
        if(gauge.y>top && gauge.y<other.y+9) gauge.y=top;
      }
      gauge.root.style.transform='translate3d('+gauge.x+'px,'+gauge.y+'px,0) translate(-50%,-100%)';
    }
  }
  const kind = $('#restart b'), instructions = $('#restart span');
  const decision=$('#decision'), headline=$('#decision b'), detail=$('#decision span');
  function incident(m) {
    const s=m.scene;
    const goal=s.kind==='goal', team=goal?m.scoringTeam:s.team;
    const scorer=m.players[m.scorer];
    const title=goal ? (scorer.team===team?'Goal':'Own goal') : kinds[s.kind] || m.notice;
    text(headline,title+(team==null?'':' · '+m.teams[team].code));
    const note=goal ? scorer.name : m.notice===title ? '' : m.notice;
    text(detail,note);
    decision.dataset.card=/Red ·|Second yellow ·/.test(note)?'red':/Yellow ·/.test(note)?'yellow':'';
    // A late tackle should connect before the decision appears.
    decision.style.opacity=Math.min(1,Math.max(0,(s.elapsed-(s.contact || .06))*8));
  }
  function init(m) {
    [left,right].forEach((el,i)=>{
      el.textContent=m.teams[i].code;
      el.style.setProperty('--team',m.kits[i].primary);
    });
    shirt.style.background=m.kits[0].primary;
    playerBars=m.players.map(()=>{
      const root=document.createElement('div');
      root.className='gauge';
      root.innerHTML='<div class="meter"><i></i></div><div class="meter sprint"><i></i></div>';
      return {root,energy:root.firstChild.firstChild,reserve:root.lastChild.firstChild};
    });
    gauges.replaceChildren(...playerBars.map(entry=>entry.root));
    $('#hud').classList.toggle('mobile',touch);
  }
  function draw(m,renderer,camera,controls) {
    const map=controls.map, key=id=>map.key(id);
    const pass=key('cross'), shoot=key(map.shoot), cross=key(map.lob), through=key('triangle');
    const keeper=m.keeper;
    text(cam,views[camera]);
    text(nodes.goals,m.score.join(' – '));
    text(nodes.clock,`${pad(m.clock/60)}:${pad(m.clock%60)}${m.added?' +'+m.added:''}`);
    const watching=!!(m.scene || m.delivery);
    $('#hud').classList.toggle('watching',watching);
    $('#hud').classList.toggle('saving',!!m.delivery && m.restart.kind==='penalty' && m.restart.team===1);
    $('#camera').disabled=watching;
    decision.hidden=!m.scene;
    if(watching) {
      nodes.restart.hidden=nodes.charge.hidden=nodes.hint.hidden=nodes.nameplate.hidden=true;
      text(nodes.event,'');
      if(m.scene) incident(m);
      return;
    }
    const p=m.players[m.selected], r=m.restart;
    if(touch) text($('#touchKeys [data-key="l2"]'),m.players[m.ball.owner]?.team===1?'Jostle':'Shield');
    text(shirt,String(p.number));
    text(name,(m.playerLock?'🔒 ':'')+p.assignedPosition+' · '+p.name);
    const pt=renderer.screen(p.x,2.78,p.z);
    nodes.nameplate.hidden=!pt || camera==='close' || camera==='end';
    fitness(m,renderer);
    if (!nodes.nameplate.hidden) {
      text(nodes.nameplate,p.name.split(' ').at(-1));
      nodes.nameplate.style.left=`${pt[0]}px`;
      nodes.nameplate.style.top=`${pt[1]}px`;
    }
    const power=controls.charge?.power;
    nodes.charge.hidden=!power;
    if (power) bar.style.transform=`scaleX(${power})`;
    text(nodes.event,m.notice && m.notice!==kinds[r?.kind]?m.notice:'');
    nodes.restart.hidden=!r;
    nodes.hint.hidden=!!r;
    if (r) {
      const own = r.team===0;
      const timer = r.countdown ? ` · ${r.countdown}s` : '';
      text(kind,`${kinds[r.kind]} · ${m.teams[r.team].code}${timer}`);
      const aim = `Height ${Math.round(controls.lift*100)}%`;
      const tip = r.kind==='drop'?'Ball in play on contact with the ground':
        !own?r.kind==='penalty'?(touch?'Steer to dive':key('rLeft')+' / '+key('rRight')+' Dive'):'Opponent to restart':
        r.kind==='kickoff'?touch?'Tap Pass to start':'Press '+pass+' to pass':
        (touch?'Stick to aim':key('left')+' '+key('right')+' Aim   '+key('up')+' '+key('down')+' Height')+'  ·  '+aim+'  ·  '+
          (r.kind==='penalty'?(touch?'Shoot':shoot+' Shoot'):r.kind==='throw'?(touch?'Pass':pass+' Throw'):
          r.kind==='corner'?(touch?'Long':cross+' Cross'):r.kind==='goalKick'?(touch?'Long':cross+' Long pass'):
          (touch?'Pass or shoot':pass+' Pass   '+shoot+' Shoot'));
      text(instructions,tip);
    } else if (!touch) {
      const owner=m.players[m.ball.owner];
      text(nodes.hint,keeper.mode==='ball' && owner?.held?
        pass+'  Throw     '+cross+'  Punt     '+through+'  Drop':
        keeper.locked?key('l1')+'  Auto     '+key('rLeft')+' '+key('rRight')+'  Dive     '+key('l3')+'  Exit GK':
        keeper.mode==='move'?'Manual keeper · '+key('r3')+' + move':
        keeper.mode==='rush'?'Keeper rushing · Release '+through+' to recover':
        p.duelPose==='stumble'?'Off balance':
        p.duelPose==='jostle'?shoot+'  Tackle     '+key('l2')+'  Keep jostling':
        p.duelPose==='brace'?key('l2')+'  Shield     '+pass+'  Pass':
        p.exhausted?(p.sprintEnergy>0?'Sprint recovering':'Release '+key('r2')+' to recover sprint'):
        owner?.team===1?key('l2')+'  Jostle     '+shoot+'  Tackle     '+cross+'  Slide':
        owner && owner.id!==p.id?pass+'  Call for ball     '+key('lock')+'  Player lock':
        pass+'  Pass     '+through+'  Through     '+shoot+'  Shoot     '+key('r2')+'  Sprint');
    }
    radar(m);
  }
  F.hud={views,init,draw,touch};
})();
