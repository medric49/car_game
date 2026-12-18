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
  const bar = $('#charge i'), shirt = $('#footballer strong'), name = $('#footballer span'), energy = $('#footballer i');
  const kind = $('#restart b'), instructions = $('#restart span');
  function init(m) {
    [left,right].forEach((el,i)=>{
      el.textContent=m.teams[i].code;
      el.style.setProperty('--team',m.kits[i].primary);
    });
    shirt.style.background=m.kits[0].primary;
    $('#hud').classList.toggle('mobile',touch);
  }
  function draw(m,renderer,camera,controls) {
    text(cam,views[camera]);
    text(nodes.goals,m.score.join(' – '));
    text(nodes.clock,`${pad(m.clock/60)}:${pad(m.clock%60)}${m.added?' +'+m.added:''}`);
    const p=m.players[m.selected], r=m.restart;
    text(shirt,String(p.number));
    text(name,p.name);
    energy.style.transform=`scaleX(${p.stamina})`;
    const pt=renderer.screen(p.x,2.78,p.z);
    nodes.nameplate.hidden=!pt || camera==='close' || camera==='end';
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
        !own?r.kind==='penalty'?'Hold left or right to dive':'Opponent to restart':
        r.kind==='kickoff'?touch?'Tap Pass to start':'Press J to pass':
        (touch?'Stick to aim':'← → Aim   ↑ ↓ Height')+'  ·  '+aim+'  ·  '+
          (r.kind==='penalty'?(touch?'Shoot':'K Shoot'):r.kind==='throw'?(touch?'Pass':'J Throw'):
          r.kind==='corner'?(touch?'Long':'I Cross'):(touch?'Pass or shoot':'J Pass   K Shoot'));
      text(instructions,tip);
    } else if (!touch) {
      const owner=m.players[m.ball.owner];
      text(nodes.hint,owner?.team===1?'Q  Switch     Space  Tackle     X  Slide':
        owner && owner.id!==p.id?'H  Call for ball     Q  Switch':'J  Pass     L  Through     K  Shoot     E  Stepover');
    }
    radar(m);
  }
  F.hud={views,init,draw,touch};
})();
