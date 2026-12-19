(() => {
  'use strict';
  const F=globalThis.FL;
  const {panel,show,close,icon,pick}=F.menu;
  const $ = selector => document.querySelector(selector);
  const sound=new F.StadiumSound(), input=new F.Controls();
  const cameras=Object.keys(F.hud.views);
  const special=new Set(['penalty','free','indirect','corner','goalKick','throw']);
  let match, renderer, strike, camera='broadcast', playCamera=camera;
  let last=0, remainder=0, request=0, sequence, setPiece;
  const field=$('#field');

  function soundButton() {
    const label=sound.muted?'Unmute':'Mute';
    for (const button of document.querySelectorAll('#sound,#pauseSound')) {
      button.setAttribute('aria-label',label+' audio');
      button.innerHTML=icon(sound.muted?'mute':'audio')+(button.id==='sound'?'':label);
    }
  }
  function toggleSound() {
    sound.unlock(); sound.mute(); soundButton();
  }
  function resetInput() {
    input.reset();
    $('#stick i').style.transform='';
    document.querySelectorAll('#touchKeys .active').forEach(b=>b.classList.remove('active'));
  }
  function prepare() {
    const r=match.restart;
    if (r!==input.restart) {
      const previous=input.restart;
      input.prepare(match);
      if (r) {
        strike=null;
        resetInput();
        if (special.has(r.kind)) camera='close';
        else camera=playCamera;
        if (r.kind==='kickoff') sound.cue('whistle');
      } else if (special.has(previous?.kind) && match.phase==='play' &&
          (!match.keeper.locked || match.penalty)) {
        strike={...previous,y:.11,time:match.time};
      } else camera=playCamera;
    }
    if (!r) setPiece=null;
    else if (setPiece?.view.restart!==r || setPiece.taker!==r.taker) setPiece=new F.SetPiece(match);
    if (strike && match.phase!=='goal' && (match.ball.owner!=null ||
        match.time-strike.time>1.65 || match.releasedAt>strike.time)) {
      strike=null;
      camera=playCamera;
    }
  }
  function changeCamera() {
    if (!match || panel.open || sequence) return;
    strike=null;
    camera=cameras[(cameras.indexOf(camera)+1)%cameras.length];
    if (!special.has(match.restart?.kind)) playCamera=camera;
    paint();
  }
  function paint() {
    const aim=input.aim();
    const view=sequence?.view || setPiece?.ready(match,aim) || match;
    const incoming=setPiece?.fade && !sequence;
    field.style.opacity=sequence?.opacity ?? (incoming ? Math.min(1,.12+view.restart.elapsed*5) : 1);
    renderer.draw(view,{camera,strike,clean:!!sequence,...aim});
    F.hud.draw(view,renderer,camera,input);
  }
  function facingPenalty() {
    const r=sequence?.view.restart;
    return r?.kind==='penalty' && r.team===1;
  }
  function visibility(playing) {
    field.hidden=$('#hud').hidden=!playing;
    $('#setup').hidden=playing;
  }
  function setup() {
    cancelAnimationFrame(request);
    sound.set(0); resetInput(); match=null;
    input.restart=strike=setPiece=sequence=null;
    close(); visibility(false); $('#start').focus({preventScroll:true});
  }
  function start() {
    sound.unlock();
    if (panel.open) close();
    cancelAnimationFrame(request);
    visibility(true);
    try {
      renderer ??= new F.Renderer(field);
      match = new F.Match({home:pick[0],away:pick[1],styles:F.menu.styles,level:Number($('#level').value),
        minutes:Number($('#duration').value),seed:Math.floor(Math.random()*4294967296)});
      camera=playCamera='broadcast';
      sequence=setPiece=strike=input.restart=null;
      match.rules.onStop=(kind,reason,incident)=>{
        // A foul on the last tick may be followed by the final whistle.
        // Preserve the original collision rather than a second, reset view.
        sequence??=new F.Stoppage(match,kind,reason,incident);
      };
      F.hud.init(match);
      resume();
    } catch (error) {
      setup();
      console.error(error);
      show('Unable to start','<p id="problem"></p>');
      $('#problem').textContent=error.message;
    }
  }
  function resume() {
    if (panel.open) close();
    if (!sequence) {
      if (match.phase==='halftime' || match.phase==='goal') match.advance();
      if (match.phase==='halftime' || match.phase==='fulltime') return summary();
      prepare();
    }
    resetInput();
    sound.set(sequence?.view.scene?.kind==='goal'?1.65:.36);
    paint();
    last=performance.now(); remainder=0;
    cancelAnimationFrame(request);
    request=requestAnimationFrame(frame);
  }
  function frame(now) {
    if (!match || panel.open) return;
    const dt=Math.min(.15,Math.max(0,(now-last)/1000));
    last=now;
    remainder+=dt;
    while (remainder>=1/60) {
      remainder-=1/60;
      if (sequence) {
        // Let the keeper choose a side right up to the taker's final step.
        if (facingPenalty()) {
          const {keeperZ}=input.sample(sequence.view,renderer.basis);
          if (keeperZ) match.penalty.saveSide=Math.sign(keeperZ);
        }
        const finished=sequence.step(1/60);
        const s=sequence.view.scene;
        if (s && s.elapsed>=sequence.whistle) {
          sound.cue('whistle');
          sequence.whistle=Infinity;
        }
        if (!finished) continue;
        if (sequence.view.delivery) sound.cue('kick');
        if (match.phase!=='restart' && match.phase!=='play') {
          sequence.opacity=1;
          paint();
          sequence=null;
          summary();
          return;
        }
        sequence=null;
        resetInput();
        prepare();
        continue;
      }
      const kick=match.releasedAt;
      match.step(input.sample(match,renderer.basis));
      if (sequence) {
        resetInput();
        sequence.view.scene.team=match.restart?.team;
        if (match.phase==='goal') {
          sound.set(1.65);
          sound.cue('goal');
        }
      } else if (setPiece && !match.restart && setPiece.duration) {
        sequence=setPiece;
        sequence.release(match);
        resetInput();
      } else {
        if (kick!==match.releasedAt) sound.cue('kick');
        prepare();
      }
    }
    paint();
    request=requestAnimationFrame(frame);
  }

  function summary() {
    if (!match) return;
    cancelAnimationFrame(request);
    resetInput(); sound.set(.06);
    const m=match, [a,b]=m.teams, [x,y]=m.stats;
    const final=!sequence && m.phase==='fulltime', goal=!sequence && m.phase==='goal', half=!sequence && m.phase==='halftime';
    const winner=m.score[0]===m.score[1]?'Draw':m.score[0]>m.score[1]?'Victory':'Defeat';
    const title=m.abandoned?'Match abandoned':final?'Full-time · '+winner:goal?'Goal!':half?'Half-time':'Match paused';
    const share=Math.round(100*x.possession/(x.possession+y.possession || 1));
    const stats=[['Possession',x.possession+y.possession?share+'%':'—',x.possession+y.possession?(100-share)+'%':'—'],
      ['Shots',x.shots,y.shots],['Passes',x.passes,y.passes],['Corners',x.corners,y.corners],['Fouls',x.fouls,y.fouls],
      ['Offsides',x.offsides||0,y.offsides||0],['Substitutions',...m.subs]];
    if (x.yellow || y.yellow || x.red || y.red) stats.push(['Yellow / red cards',
      (x.yellow||0)+' / '+(x.red||0),(y.yellow||0)+' / '+(y.red||0)]);
    const proceed=final?start:resume;
    const next=final?'Rematch':half?'Second half':goal?'Continue':'Resume';
    show(title,`<div class="result"><span>${F.badge(a)}${a.name}</span><b>${m.score.join(' – ')}</b>
        <span>${F.badge(b)}${b.name}</span></div>
      ${goal?`<p class="scorer">${m.notice}</p>`:''}
      <div class="stats">${stats.map(([label,l,r])=>`<div><b>${l}</b>${label}<b>${r}</b></div>`).join('')}</div>
      <div class="actions">
        <button class="primary" id="resume">${next}${icon('arrow')}</button>
        ${final?'':`<button class="glass" id="subs">Squad</button>
          <button class="glass" id="adjust">${icon('plan')} Team tactics</button>`}
        <button class="glass" id="exit">Team selection</button>
        ${final?'':`<button class="glass" id="commands">${icon('pad')} Controls</button>
        <button class="glass" id="pauseSound"></button>`}
      </div>`,final?setup:proceed);
    $('#resume').onclick=proceed;
    $('#exit').onclick=setup;
    if (!final) {
      $('#commands').onclick=()=>F.menu.help(summary);
      $('#adjust').onclick=()=>F.menu.tactics(m,summary);
      $('#subs').onclick=()=>F.menu.squad(0,m,summary);
      $('#pauseSound').onclick=toggleSound;
      soundButton();
    }
  }

  function pause() {
    if (match && !panel.open) summary();
  }
  function keyboard(e) {
    if (panel.open || e.metaKey || e.altKey) return;
    const button=input.map.button(e.code);
    if (!button || !match && button!=='sound') return;
    if (e.ctrlKey && !e.code.startsWith('Control') && !e.code.startsWith('Arrow') &&
        !input.held('knock')) return;
    e.preventDefault();
    if (e.repeat) return;
    if (button==='sound') toggleSound();
    else if (button==='camera') changeCamera();
    else if (button==='pause') pause();
    else if (!sequence || facingPenalty()) input.press(e.code,sequence?.view || match);
  }

  function touchControls() {
    const stick=$('#stick'), thumb=$('#stick i');
    let pointer;
    function steer(e) {
      if (e.pointerId!==pointer) return;
      const box=stick.getBoundingClientRect(), radius=box.width*.32;
      const x=e.clientX-box.left-box.width/2, y=e.clientY-box.top-box.height/2;
      const scale=Math.max(radius,Math.hypot(x,y));
      input.stick=[x/scale,y/scale];
      thumb.style.transform=`translate(${radius*x/scale}px,${radius*y/scale}px)`;
    }
    stick.onpointerdown=e=>{
      if (pointer!=null) return;
      pointer=e.pointerId; stick.setPointerCapture(pointer); steer(e);
    };
    stick.onpointermove=steer;
    stick.onlostpointercapture=e=>{
      if (pointer===e.pointerId) {pointer=null; input.stick=[0,0]; thumb.style.transform='';}
    };
    const buttons={switch:'Switch',call:'Call',sprint:'Sprint',slide:'Slide',tackle:'Tackle',l2:'Shield',
      skill:'Step',roll:'Roll',feint:'Feint',chip:'Chip',lob:'Loft',long:'Long',through:'Deep',
      short:'Pass',shoot:'Shoot'};
    for (const [command,label] of Object.entries(buttons)) {
      const button=document.createElement('button');
      button.textContent=label;
      button.dataset.key=command;
      button.onpointerdown=e=>{
        button.setPointerCapture(e.pointerId);
        button.classList.add('active'); input.down(e.pointerId,command);
      };
      button.onpointerup=e=>input.up(e.pointerId);
      button.onlostpointercapture=e=>{button.classList.remove('active');input.up(e.pointerId,true);};
      $('#touchKeys').append(button);
    }
  }
  F.menu.init(input.map);
  soundButton();
  if (F.hud.touch) touchControls();
  $('#start').onclick=start;
  $('#camera').onclick=changeCamera;
  $('#pause').onclick=pause;
  $('#sound').onclick=toggleSound;
  addEventListener('keydown',keyboard);
  addEventListener('keyup',e=>input.release(e.code,sequence?.view || match,panel.open));
  addEventListener('blur',pause);
  document.addEventListener('visibilitychange',()=>{if (document.hidden) pause();});
  field.addEventListener('webglcontextlost',e=>{
    e.preventDefault(); pause(); renderer=null;
  });
  field.addEventListener('webglcontextrestored',()=>{
    renderer=new F.Renderer(field);
    if (match) paint();
  });
})();
