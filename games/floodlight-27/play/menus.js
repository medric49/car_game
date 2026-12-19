(() => {
  'use strict';
  const F = globalThis.FL;
  const $ = selector => document.querySelector(selector);
  const icon = name => `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const fold = text => text.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().trim();
  const sides = ['home','away'];
  const pick = F.teams.slice(0,2);
  const panel = $('#panel');
  let closeAction, opener;
  let map;

  function show(title, body, onClose=close, tools='') {
    closeAction = onClose;
    if (!panel.open) opener = document.activeElement;
    panel.innerHTML = `<div class="panel-head"><h2 id="panelTitle">${title}</h2>${tools}
      <button class="glass icon" aria-label="Close" id="dismiss">${icon('cross')}</button></div>${body}`;
    $('#dismiss').onclick = onClose;
    if (!panel.open) panel.showModal();
    panel.scrollTop = 0;
    (panel.querySelector('[autofocus], .primary') || $('#dismiss')).focus({preventScroll:true});
  }
  function close() {
    panel.close();
    panel.replaceChildren();
    opener?.focus({preventScroll:true});
  }
  panel.oncancel = event => {event.preventDefault(); closeAction();};

  const sections=['Buttons','Directions','Shortcuts','Moves','Goalkeeper'];
  const groups=[
    ['cross','circle','square','triangle','l1','r1','l2','r2','l3','r3'],
    ['up','left','down','right','rUp','rLeft','rDown','rRight','dUp','dLeft','dDown','dRight'],
    ['lock','power','slow','flick','skill','knock','camera','sound','plan1','plan2','plan3','plan4','plan5']
  ];
  const titles={
    cross:'X',circle:'Circle',square:'Square',triangle:'Triangle',l1:'L1',l2:'L2',r1:'R1',r2:'R2',l3:'L3',r3:'R3',
    up:'L ↑',left:'L ←',down:'L ↓',right:'L →',rUp:'R ↑',rLeft:'R ←',rDown:'R ↓',rRight:'R →',
    dUp:'D-pad ↑',dDown:'D-pad ↓',dLeft:'D-pad ←',dRight:'D-pad →'
  };
  const symbols={triangle:'△',square:'□',circle:'○',cross:'×'};
  function labels(map) {
    return {
      cross:'Short pass / contain',[map.shoot]:'Shoot / standing tackle',[map.lob]:'Cross / slide tackle',
      triangle:'Through ball / rush keeper',l1:'Trigger run / switch player',r1:'Finesse / teammate press',
      l2:'Shield / jockey & jostle',r2:'Sprint',l3:'Goalkeeper lock',r3:'Flick / move keeper',
      up:'Move up',left:'Move left',down:'Move down',right:'Move right',
      rUp:'Right stick up',rLeft:'Right stick left',rDown:'Right stick down',rRight:'Right stick right',
      dUp:'More attacking',dDown:'More defensive',dLeft:'Toggle width',dRight:'Team press',
      skill:'Skill modifier',knock:'Knock-on modifier',flick:'Flick up',slow:'Slow dribble / cancel kick',
      power:'Power shot modifier',lock:'Player lock',camera:'Camera',sound:'Sound',pause:'Pause',
      plan1:'All-out defence',plan2:'Defensive',plan3:'Balanced',plan4:'Attacking',plan5:'All-out attack'
    };
  }
  // Coordinates in the illustration are independent of the physical key layout.
  function pad(){
    const key=(id,x,y,body)=>`<g data-pad="${id}" transform="translate(${x} ${y})">${body}</g>`;
    const shoulder=(id,x,y)=>key(id,x,y,`<rect x="-30" y="-11" width="60" height="22" rx="8"/><text y="4">${titles[id]}</text>`);
    const stick=(id,x)=>key(id,x,149,`<circle class="rim" r="31"/><g class="cap"><circle r="24"/><circle r="18" fill="none"/><text y="5">${id[0].toUpperCase()}</text></g>`);
    const face=(id,x,y)=>key(id,x,y,`<circle r="14.5"/><text y="6" class="shape ${id}">${symbols[id]}</text>`);
    const dpad=(id,angle)=>key(id,92,98,`<g transform="rotate(${angle})"><path d="M-10 -29Q-10 -34 -5 -34H5Q10 -34 10 -29V-13L0 -4L-10 -13Z"/><path d="M-4 -21L0 -25L4 -21" stroke="currentColor" fill="none"/></g>`);
    return `<svg viewBox="0 0 400 240" class="gamepad" aria-hidden="true">
      <defs><linearGradient id="shell" x2=".2" y2="1"><stop stop-color="#516079"/><stop offset=".55" stop-color="#263549"/><stop offset="1" stop-color="#14202f"/></linearGradient></defs>
      ${shoulder('l2',91,15)}${shoulder('r2',309,15)}
      <path d="M105 38H295C341 34 362 53 375 117L389 194Q393 230 365 230Q351 230 334 211L287 160H113L66 211Q49 230 35 230Q7 230 11 194L25 117C38 53 59 34 105 38Z" fill="url(#shell)" stroke="#9babbd" stroke-width="1.4"/>
      <rect x="139" y="49" width="122" height="63" rx="12" fill="#1a2636" stroke="#65788f"/>
      <path d="M183 121h34" stroke="#c4ff4b" stroke-linecap="round" stroke-width="3"/>
      ${shoulder('l1',91,42)}${shoulder('r1',309,42)}
      ${dpad('dUp',0)}${dpad('dRight',90)}${dpad('dDown',180)}${dpad('dLeft',270)}
      ${face('triangle',308,70)}${face('circle',338,100)}${face('cross',308,130)}${face('square',278,100)}
      ${stick('l3',146)}${stick('r3',254)}
    </svg>`;
  }
  function guide(map,keeper){
    const key=id=>`<kbd>${map.key(id)}</kbd>`;
    const chord=(...ids)=>ids.map(key).join(' + ');
    const {shoot,lob}=map;
    const moves=keeper?[
      ['Lock / release goalkeeper',key('l3')],['Manual movement',key('r3')+' + L or R'],
      ['Cover far post','Hold '+key('r3')],['Rush out','Hold '+key('triangle')],['Cover centre','Tap '+key('triangle')+' twice'],
      ['Dive when locked','Flick R'],['Auto-position when locked','Hold '+key('l1')],
      ['Punch / catch',`${key(shoot)} / ${key(lob)}`],['Pick up',key('r1')],
      ['Throw / driven throw',`${key('cross')} / ${chord('r1','cross')}`],['Punt / driven punt',`${key(lob)} / ${chord('r1',lob)}`],
      ['Drop to feet',key('triangle')],['Defend a penalty','Flick R left or right'],['Camera',key('camera')]
    ]:[
      ['Sprint until the blue bar empties','Hold '+key('r2')],
      ['Shield the ball','Hold '+key('l2')],['Jostle alongside a runner','Hold '+key('l2')],
      ['Standing / slide tackle',`${key(shoot)} / ${key(lob)}`],
      ['Chip / finesse shot',`${chord('l1',shoot)} / ${chord('r1',shoot)}`],['Power shot',chord('power',shoot)],
      ['Fake shot',`${key(shoot)} then ${key('cross')}`],['Cancel charge',key('slow')],
      ['Driven pass',chord('r1','cross')],['Pass and go',chord('l1','cross')],['Lofted through ball',chord('l1','triangle')],
      ['Precision through ball',chord('r1','triangle')],['Flair shot',chord('l2',shoot)],
      ['Call teammate short','Tap '+key('r1')],['Controlled sprint','Hold '+key('r1')],['Speed burst',`${key('r1')} then ${key('r2')}`],
      ['Lock player / switch run',key('lock')+' then flick R'],['Call for ball',key('cross')+' off ball'],
      ['Flick up',key('flick')],['Body feint','Tap sideways'],['Ball roll','Hold sideways'],
      ['Stepover','Forward → side'],['Heel flick','Forward → back'],['Rainbow','Back → forward twice'],
      ['Roulette','Back → side → forward → other side'],['Elastico','Side → back → other side'],
      ['Knock on',key('knock')+' + flick R']
    ];
    return `<p class="guide-note">${keeper?'Lock the keeper to take over, or hold the movement button to position the keeper while defending.':
      'Hold a kick to charge it. Release to play the ball. Use the right stick for tricks, relative to the way your player faces.'}</p>
      <p class="guide-sticks">L &nbsp; ${map.move} &nbsp; · &nbsp; R &nbsp; ${map.stick}</p>
      ${moves.map(([what,how])=>`<div class="recipe"><span>${what}</span><strong>${how}</strong></div>`).join('')}`;
  }

  function customize(map,back){
    let current=0, capture=null, conflict=null, reset=false;
    const pressed=new Set(), listeners=new AbortController();
    const options={signal:listeners.signal};
    const choose=(field,values)=>values.map(([id,text])=>`<button data-${field}="${id}">${text}</button>`).join('');
    function exit(){
      listeners.abort();
      panel.classList.remove('mapping');
      back();
    }
    function dismiss(){
      if(capture || reset){stop();return;}
      exit();
    }
    panel.classList.add('mapping');
    show('Controls',`<div class="controls">
      <div class="pad-side">
        <div class="pad-options">
          <div><h3>Keyboard layout</h3><div class="tabs">${choose('layout',[['wasd','WASD'],['arrows','Arrows']])}</div></div>
          <div><h3>Controller scheme</h3><div class="tabs">${choose('scheme',[['classic','Classic'],['alternate','Alternate']])}</div></div>
        </div>
        <div class="preview">${pad()}<div id="testPad">Press a mapped key to test it</div></div>
      </div>
      <div class="key-side"><nav aria-label="Control groups">${sections.map((s,i)=>`<button data-section="${i}">${s}</button>`).join('')}</nav>
        <div id="assignments"></div></div></div>
      <footer class="control-footer"><div id="keyMessage" role="status"></div>
        <button id="restore" class="glass">Reset layout</button><button class="primary" id="done">Done</button></footer>`,dismiss);
    const content=$('#assignments'),status=$('#keyMessage');
    const description=id=>titles[id]||labels(map)[id];
    function updatePad(){
      for(const group of panel.querySelectorAll('[data-pad]')) group.classList.toggle('lit',pressed.has(group.dataset.pad));
      for(const [button,keys] of [['l3',['left','right','up','down']],['r3',['rLeft','rRight','rUp','rDown']]]){
        const [a,b,c,d]=keys.map(id=>Number(pressed.has(id)));
        const cap=panel.querySelector('[data-pad="'+button+'"] .cap');
        cap.setAttribute('transform',`translate(${7*(b-a)} ${7*(d-c)})`);
        cap.classList.toggle('lit',!!(a+b+c+d));
      }
      for(const row of content.querySelectorAll('[data-bind]')) row.classList.toggle('lit',pressed.has(row.dataset.bind));
      $('#testPad').textContent=pressed.size?[...pressed].map(id=>`${map.key(id)} · ${labels(map)[id]}`).join('   +   '):'Press a mapped key to test it';
    }
    function message(){
      status.textContent=map.saved?'Changes save automatically on this device.':'Settings apply until this page closes.';
      $('#restore').textContent='Reset layout';
      $('#restore').hidden=current>=groups.length;
      $('#done').textContent='Done';
    }
    function stop(){
      capture=conflict=null;reset=false;
      for(const row of content.querySelectorAll('.listening')){
        row.classList.remove('listening');row.querySelector('kbd').textContent=map.key(row.dataset.bind);
      }
      pressed.clear();updatePad();message();
    }
    function render(scroll=true){
      for(const field of ['layout','scheme','section']){
        for(const button of panel.querySelectorAll('[data-'+field+']')){
          button.setAttribute('aria-pressed',String(button.dataset[field]===String(field==='section'?current:map[field])));
        }
      }
      const names=labels(map);
      content.innerHTML=current<groups.length?groups[current].map(id=>`<button class="key-row" data-bind="${id}" aria-label="Change ${description(id)} key, ${names[id]}, ${map.key(id)}">
        ${titles[id]?`<b class="virtual ${id}">${symbols[id]||titles[id]}</b>`:''}
        <span>${names[id]}</span><kbd>${map.key(id)}</kbd></button>`).join(''):guide(map,current===4);
      if(scroll) content.scrollTop=0;
      stop();
    }
    function listen(id){
      stop();
      capture=id;
      const row=content.querySelector('[data-bind="'+id+'"]');
      row.classList.add('listening');
      row.querySelector('kbd').textContent='Press key';
      row.focus({preventScroll:true});
      status.textContent=`Press a new key for ${description(id)}. Esc cancels.`;
      $('#restore').hidden=true;$('#done').textContent='Cancel';
    }
    function apply(code){
      const id=capture,old=map.key(id);
      const swapped=map.button(code);
      map.assign(id,code);render(false);
      content.querySelector('[data-bind="'+id+'"]').focus({preventScroll:true});
      status.textContent=map.saved ? `${description(id)} now uses ${map.key(id)}${swapped&&swapped!==id?`. ${description(swapped)} uses ${old}`:''}.` : 'Changed for this session only.';
    }
    function keydown(e){
      if(e.code==='Escape') return; // native dialog cancel
      if(e.metaKey || e.altKey || e.code==='Tab') return;
      if(capture && !conflict){
        e.preventDefault();
        if(e.repeat) return;
        if(!F.validKey(e.code)){
          status.textContent='Choose a letter, number, arrow, modifier or function key.';return;
        }
        const other=map.button(e.code);
        if(other && other!==capture){
          conflict=e.code;
          status.textContent=`Swap ${description(other)} (${map.key(other)}) and ${description(capture)} (${map.key(capture)})?`;
          $('#restore').hidden=false;$('#restore').textContent='Cancel';$('#done').textContent='Swap keys';
          $('#done').focus({preventScroll:true});
        } else apply(e.code);
        return;
      }
      const id=map.button(e.code);
      if(!id || reset || conflict) return;
      // The primary button starts focused. Testing R3 (Space) must not close the editor.
      if(e.code!=='Enter') e.preventDefault();
      if(!e.repeat) {pressed.add(id);updatePad();}
    }
    panel.addEventListener('click',e=>{
      const button=e.target.closest('button');
      if(!button || !panel.contains(button)) return;
      const {layout,scheme,section,bind}=button.dataset;
      if(bind) return listen(bind);
      if(layout || scheme){
        map.select(layout||map.layout,scheme||map.scheme);
        render(false);
      } else if(section!=null){current=Number(section);render();}
    },options);
    $('#done').onclick=()=>{
      if(conflict) return apply(conflict);
      if(reset) {map.reset();render();return;}
      dismiss();
    };
    $('#restore').onclick=()=>{
      if(conflict || reset) return stop();
      reset=true;
      status.textContent='Restore the default keys for this keyboard layout?';
      $('#restore').textContent='Cancel';$('#done').textContent='Reset keys';
    };
    panel.addEventListener('keydown',keydown,options);
    panel.addEventListener('keyup',e=>{if(pressed.delete(map.button(e.code))) updatePad();},options);
    window.addEventListener('blur',()=>{pressed.clear();updatePad();},options);
    render();
  }

  function help(back=close) {
    customize(map,back);
  }


  // Schemes use the same slot order as Match. Each preview shows the phase of
  // play the user is editing. Coordinates are illustrative, in pitch metres.
  const plans={
    buildUp:{
      balanced:['Mix forward runs with nearby passing options.',[[29,10],[24,26],[24,42],[29,58],[48,17],[39,34],[48,51],[68,9],[71,34],[68,59]],[[5,57,22],[9,80,30]]],
      short:['Come closer to the ball to form passing triangles.',[[31,10],[25,27],[26,42],[32,56],[47,18],[41,31],[48,46],[57,11],[62,30],[59,55]],[[5,6],[6,9],[9,5],[6,7],[7,9]]],
      counter:['Break forward as soon as your team wins the ball.',[[26,12],[20,26],[20,42],[26,56],[43,16],[34,34],[42,50],[58,11],[62,34],[58,57]],[[8,84,16],[9,90,32],[10,84,52]]],
      fast:['Push midfielders and fullbacks up to join the attack.',[[42,8],[32,25],[32,43],[42,60],[57,20],[44,34],[57,48],[69,11],[73,34],[69,57]],[[1,60,7],[4,60,61],[5,72,24],[7,72,44],[9,88,34]]],
      slow:['Keep support behind the ball and advance patiently.',[[25,12],[18,26],[18,42],[25,56],[41,19],[32,34],[41,49],[58,11],[60,34],[58,57]],[[5,6],[6,2],[6,3],[3,4],[4,7]]]
    },
    defence:{
      balanced:['Hold a back four and shift across with the ball.',[[32,12],[29,26],[29,42],[32,56],[47,18],[41,34],[47,50],[60,9],[64,34],[60,59]],[]],
      high:['Press higher up the pitch, leaving space behind.',[[47,10],[45,26],[45,42],[47,58],[60,18],[56,34],[60,50],[73,12],[78,34],[73,56]],[[8,83,17],[9,86,29],[10,83,50]]],
      deep:['Stay narrow and bring the wingers back to protect the box.',[[19,16],[16,28],[16,40],[19,52],[30,23],[26,34],[30,45],[33,10],[48,34],[33,58]],[]],
      role:['Fullbacks track wide runs. A midfielder screens the centre.',[[32,9],[26,27],[26,41],[32,59],[46,20],[37,34],[46,48],[58,12],[63,34],[58,56]],[[1,42,9],[4,42,59],[2,34,24],[3,34,44]]]
    }
  };
  const styleKey='floodlight.tactics.v1';
  let chosen=F.teamStyles();
  try { chosen=F.teamStyles(JSON.parse(localStorage.getItem(styleKey))); } catch {}
  const shortName={deep:'Deep',role:'Role coverage',fast:'Fast',slow:'Slow',short:'Short passes'};
  function planLabel() {
    $('#tactics b').textContent=Object.keys(F.styles).map(phase=>shortName[chosen[phase]]||F.styles[phase][chosen[phase]]).join(' · ');
  }
  function tactics(match,back=close) {
    const draft={...(match?.styles??chosen)};
    const team=match?.teams[0]??pick[0];
    const sheet=match?.players??team.squad;
    const phases={buildUp:'Build-up style',defence:'Defensive style'};
    let phase='buildUp';
    function exit(){panel.classList.remove('planning');back();}
    panel.classList.add('planning');
    show('Team tactics',`<div class="tactics-body">
      <div class="plan-side">
        <div class="plan-team">${F.badge(team)}<b>${team.name}</b><span>${sheet.slice(0,11).some(p=>p.red)?'Short-handed':'4-3-3'}</span></div>
        <svg class="pitch-plan" role="img" aria-label="Team shape attacking to the right" viewBox="-4 -4 113 76">
          <defs>
            <pattern id="bands" width="21" height="68" patternUnits="userSpaceOnUse"><rect width="10.5" height="68" fill="#d5ffe5" opacity=".045"/></pattern>
            <marker id="run" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="3.4" markerHeight="3.4" orient="auto"><path d="M0 0L6 3L0 6Z" fill="#c4ff4b"/></marker>
          </defs>
          <rect width="105" height="68" fill="url(#bands)"/>
          <g stroke="#bcebdd" stroke-width=".43" fill="none" opacity=".58">
            <rect width="105" height="68"/><path d="M52.5 0v68"/><circle cx="52.5" cy="34" r="9.15"/>
            ${['','translate(105 0) scale(-1 1)'].map(transform=>`<g transform="${transform}">
              <path d="M0 14H16.5V54H0M0 24.8H5.5V43.2H0M0 30.3H-2.2V37.7H0M16.5 26.7Q23.9 34 16.5 41.3"/>
              <circle cx="11" cy="34" r=".5"/></g>`).join('')}
          </g>
          <g id="shape"></g>
        </svg>
        <div class="plan-legend"><i></i> Your team <b></b><span></span></div>
      </div>
      <div class="plan-choices">
        <div class="tabs">${Object.entries(phases).map(([key,label])=>`<button data-phase="${key}">${label}</button>`).join('')}</div>
        <div id="styleList"></div>
      </div>
    </div>
    <footer class="plan-actions"><div>${Object.entries(phases).map(([key,title])=>`<span>${title}<b id="choice-${key}"></b></span>`).join('')}</div>
      <button class="primary" id="applyPlan">Apply tactics ${icon('tick')}</button></footer>`,exit);

    function drawShape(){
      const id=draft[phase], [,outfield,arrows]=plans[phase][id];
      const points=[[5.5,34],...outfield];
      const defending=phase==='defence';
      const line=points.slice(1,5).filter((_,i)=>!sheet[i+1].red);
      let svg=defending?`<polyline points="${line.join(' ')}" stroke="#c4ff4b" stroke-width=".65" stroke-dasharray="1.7 1.5" fill="none"/>`:'';
      svg+=arrows.map(([from,x,z])=>{
        const pass=z==null;
        if(sheet[from].red || (pass && sheet[x].red)) return '';
        return `<line x1="${points[from][0]}" y1="${points[from][1]}" x2="${pass?points[x][0]:x}" y2="${pass?points[x][1]:z}"
          stroke="#c4ff4b" stroke-width="${pass?.58:.92}" ${pass?'stroke-dasharray="1.7 1.3"':'marker-end="url(#run)"'}/>`;
      }).join('');
      svg+=points.map(([x,y],i)=>sheet[i].red?'':`<g transform="translate(${x} ${y})"><circle r="3.35" fill="${i?'#eff8ff':'#fcd873'}" stroke="#132536" stroke-width=".45"/>
        <text y="1.14" text-anchor="middle" font-size="3.35" font-weight="850" fill="#071421">${sheet[i].number}</text></g>`).join('');
      $('#shape').innerHTML=svg;
      $('.plan-legend span').textContent=defending?'Defensive line':id==='slow'||id==='short'?'Passing options':'Forward runs';
      for(const key of Object.keys(phases)) $('#choice-'+key).textContent=F.styles[key][draft[key]];
      for(const item of panel.querySelectorAll('[data-style]'))item.setAttribute('aria-pressed',item.dataset.style===id);
    }
    function render() {
      for (const tab of panel.querySelectorAll('[data-phase]')) tab.setAttribute('aria-pressed',tab.dataset.phase===phase);
      $('#styleList').innerHTML=Object.entries(F.styles[phase]).map(([id,title])=>
        `<button class="style-option" data-style="${id}"><span><b>${title}</b><small>${plans[phase][id][0]}</small></span>${icon('tick')}</button>`).join('');
      $('#styleList').scrollTop=0;
      drawShape();
    }
    for(const button of panel.querySelectorAll('[data-phase]')) button.onclick=()=>{phase=button.dataset.phase;render();};
    $('#styleList').onclick=e=>{
      const option=e.target.closest('[data-style]');
      if(!option) return;
      draft[phase]=option.dataset.style;
      drawShape();
    };
    $('#applyPlan').onclick=()=>{
      chosen=F.teamStyles(draft);
      match?.setStyles(chosen);
      try { localStorage.setItem(styleKey,JSON.stringify(chosen)); } catch {}
      planLabel();
      exit();
    };
    render();
  }
  function shirt(team, number) {
    return `<span class="jersey"></span><span class="kit-mark"></span>
      <span class="crest">${F.badge(team)}</span><span class="number">${number}</span>`;
  }
  function kitStyle(color) {
    const [r,g,b] = color.slice(1).match(/../g).map(hex=>parseInt(hex,16));
    const ink = .3*r+.59*g+.11*b > 160 ? '#091326' : '#fff';
    return `--kit:${color};--ink:${ink}`;
  }
  function drawTeams() {
    const kits = F.kits(...pick);
    pick.forEach((t,i) => {
      const side = sides[i], root = $('#'+side);
      const color = kits[i].primary;
      const cycle = (direction,label) => `<button class="cycle glass icon ${direction}" aria-label="${label} ${side} team">${icon('left')}</button>`;
      root.innerHTML = `<div class="pilot">${icon(i?'ai':'user')}${i?'Away · CPU':'Home · You'}</div>
        <div class="shirts">${cycle('prev','Previous')}
          <button class="choose" aria-label="Choose ${side} team" style="${kitStyle(color)}">
            ${shirt(t,10)}
          </button>${cycle('next','Next')}</div>
        <button class="team-name">${t.name} ${icon('down')}</button>
        <button class="squad">${icon('people')} Squad <i>·</i> <b>OVR ${t.rating}</b></button>`;
      root.querySelector('.choose').onclick = root.querySelector('.team-name').onclick = () => picker(i);
      root.querySelector('.squad').onclick = () => squad(i);
      for (const direction of ['prev','next']) {
        root.querySelector('.'+direction).onclick = () => {
          let index = F.teams.indexOf(t);
          do {
            index = (index + (direction==='prev'?-1:1) + F.teams.length) % F.teams.length;
          } while (F.teams[index]===pick[1-i]);
          pick[i] = F.teams[index];
          drawTeams();
          root.querySelector('.'+direction).focus({preventScroll:true});
        };
      }
    });
  }
  function picker(side) {
    let kind = pick[side].kind;
    show(side?'Choose opponent':'Choose your team',`
      <div class="tabs"><button data-kind="club">Clubs</button><button data-kind="country">Countries</button></div>
      <label class="search">${icon('search')}<input type="search" placeholder="Search teams" aria-label="Search teams" autofocus></label>
      <div id="results"></div>`);
    const results = $('#results'), search = $('.search input');
    function list() {
      for (const tab of panel.querySelectorAll('[data-kind]')) tab.setAttribute('aria-pressed',tab.dataset.kind===kind);
      const query = fold(search.value);
      results.innerHTML = F.teams.map((t,index) => {
        if (t.kind!==kind || !fold(`${t.name} ${t.code} ${t.region}`).includes(query)) return '';
        const unavailable = pick[1-side]===t;
        return `<button class="row" data-index="${index}" aria-pressed="${pick[side]===t}" ${unavailable?'disabled':''}>
          ${F.badge(t)}<span>${t.name}<small>${unavailable?'Already selected':t.region}</small></span><b>${t.rating}</b></button>`;
      }).join('') || '<p>No matching teams.</p>';
      results.scrollTop = 0;
    }
    search.oninput = list;
    for (const tab of panel.querySelectorAll('[data-kind]')) tab.onclick = () => {
      kind = tab.dataset.kind; search.value = ''; list();
    };
    results.onclick = e => {
      const item = e.target.closest('[data-index]');
      if (!item || item.disabled) return;
      pick[side] = F.teams[Number(item.dataset.index)];
      close();
      drawTeams();
      $('#'+sides[side]+' .choose').focus({preventScroll:true});
    };
    list();
  }

  function showProfile(sheet, index, back, focus) {
    const {team,side,players,kits} = sheet;
    const p = players[index], assigned = p.assignedPosition;
    const kit = (assigned || p.position)==='GK' ? F.keeperKit(sheet,side) : kits[side];
    const status = p.red?'Sent off':index>=11?'Substitute':p.stamina!=null?'On the pitch':'Starting XI';
    const category = p.primaryPosition===F.positions[p.position].name ? '' : p.primaryPosition+' · ';
    const position = code => `<b>${code}</b> ${F.positions[code].name}`;
    const group = ({code,name,fields}) => `
      <section class="rating-group" data-group="${code}">
        <h3><small>${code}</small> ${name}<b>${p.ratings[code]}</b></h3>
        <div class="meter"><i style="width:${p.ratings[code]}%"></i></div>
        <dl>${Object.entries(fields).map(([key,label])=>
          `<div><dt>${label}</dt><dd data-attribute="${key}">${p.attributes[key]}</dd></div>`).join('')}</dl>
      </section>`;
    const [pace,...others] = F.attributeGroups;
    panel.classList.add('profile');
    show(p.name,`<div class="profile-grid">
      <div class="player-overview"><section class="player-card" style="${kitStyle(kit.primary)}">
        <div class="player-kit">${shirt(team,p.number)}</div>
        <div class="overall"><b>${p.rating}</b> OVR</div>
        <strong>${team.name}</strong>
        <div class="player-position">${position(p.position)}</div>
        <small>${category}${status}</small>
        ${assigned && assigned!==p.position?`<div class="assignment">Playing at ${position(assigned)}</div>`:''}
      </section>${group(pace)}</div>${others.map(group).join('')}</div>`,()=>{
        panel.classList.remove('profile');
        back(index);
      },`<div class="browse-players">
        <button class="glass icon" id="prevPlayer" aria-label="Previous player">${icon('left')}</button>
        <span>${index+1} / ${players.length}</span>
        <button class="glass icon" id="nextPlayer" aria-label="Next player">${icon('left')}</button>
      </div>`);
    $('#dismiss').setAttribute('aria-label','Back to squad');
    $('#dismiss').innerHTML=icon('left')+'<span>Squad</span>';
    for (const [id,step] of [['prevPlayer',-1],['nextPlayer',1]]) {
      $('#'+id).onclick = () => showProfile(sheet,(index+step+players.length)%players.length,back,id);
    }
    if (focus) $('#'+focus).focus({preventScroll:true});
  }

  function squad(side, m=null, back=close, outgoing=null) {
    const t = m?.teams[side] ?? pick[side], changes = m?.canSub(side);
    const starters = m ? m.players.filter(p=>p.team===side) : t.squad.slice(0,11);
    const bench = m ? m.bench[side] : t.squad.slice(11);
    function roster(title, players, type) {
      const first = type==='out';
      return `<section><h3>${title}</h3><div class="roster">${players.map((p,i) => {
        const slot = p.assignedPosition || p.position;
        const label = [`View ${p.name}`,F.positions[slot].name,`${p.rating} overall`];
        if (p.red || p.yellow) label.push(p.red?'Sent off':'Yellow card');
        const fitness = p.stamina!=null && !p.red;
        const stamina = fitness && Math.round(p.stamina*100), sprint = fitness && Math.round(p.sprintEnergy*100);
        if (fitness) label.push(`${stamina}% stamina`,`${sprint}% sprint`);
        return `<div class="squad-row">
          <button class="row" data-profile="${first?i:starters.length+i}" aria-label="${label.join(', ')}">
            <em>${slot}</em><small>${p.number}</small><span>${p.name}</span>
            ${p.red?'<small class="red">Off</small>':p.yellow?'<small class="yellow">YC</small>':''}
            ${fitness?`<small class="readings"><span>${stamina}%</span><span>${sprint}%</span></small>`:''}
            <b>${p.rating}</b>${icon('left')}
          </button>
          ${changes && !p.red?`<button class="sub-action" data-${type}="${i}" aria-label="Sub ${type} ${p.name}"
            ${first?`aria-pressed="${outgoing===i}"`:outgoing==null?'disabled':''}>Sub ${type}</button>`:''}
        </div>`;
      }).join('')}</div></section>`;
    }
    const tip = outgoing!=null?`Choose a replacement for ${starters[outgoing].name}.`:
      changes?'Choose Sub out, then Sub in.':
      m?.phase==='play'?'Make substitutions at a stoppage or half-time.':'No substitutions available.';
    panel.classList.add('lineup');
    show(F.badge(t)+t.name,`
      ${m?`<p>${m.subs[side]} / ${m.subLimit} substitutions used. ${tip}</p>`:''}
      <div class="squad-note">Select a player to view ratings.
        ${m?'<div class="readings"><span>Stamina</span><span>Sprint</span></div>':''}</div>
      <div class="squad-lists">${roster(m?'On the pitch':'Starting XI',starters,'out')}${roster('Substitutes',bench,'in')}</div>`,
      ()=>{panel.classList.remove('lineup');back();});
    for (const button of panel.querySelectorAll('[data-profile]')) button.onclick = () => {
      const index=Number(button.dataset.profile), scroll=panel.scrollTop;
      panel.classList.remove('lineup');
      const sheet = {team:t,side,kits:m?.kits??F.kits(...pick),players:[...starters,...bench]};
      showProfile(sheet,index,current=>{
        squad(side,m,back,outgoing);
        if (index===current) panel.scrollTop=scroll;
        panel.querySelector(`[data-profile="${current}"]`).focus({preventScroll:index===current});
      });
    };
    for (const button of panel.querySelectorAll('[data-out]')) button.onclick = () => {
      squad(side,m,back,Number(button.dataset.out));
      panel.querySelector('[data-in]').focus();
    };
    for (const button of panel.querySelectorAll('[data-in]')) button.onclick = () => {
      if (outgoing!=null && m.substitute(side,starters[outgoing].id,Number(button.dataset.in))) squad(side,m,back);
    };
  }
  function init(keymap) {
    map=keymap;
    for (const id of ['level','duration']) {
      const select = $('#'+id);
      select.onchange = () => { $('#'+id+'Label').textContent = select.selectedOptions[0].textContent; };
      select.onchange();
    }
    $('#help').onclick = () => help();
    $('#tactics').onclick = () => tactics();
    planLabel();
    $('#swap').onclick = () => { pick.reverse(); drawTeams(); };
    if (location.protocol==='file:') $('#back').hidden = true;
    drawTeams();
  }
  F.menu = {init, show, close, panel, help, squad, pick, icon, tactics, get styles(){return chosen;}};
})();
