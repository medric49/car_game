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
  const controls = [
    ['Move / aim','WASD or arrows'],['Sprint','Shift'],['Switch player','Q'],
    ['Short / long pass','J / I'],['Through / lofted through','L / O'],
    ['Shoot / chip','K / U'],['Call for ball / trigger run','H'],
    ['Stepover / ball roll / feint','E / R / F'],['Tackle / slide','Space / X'],
    ['Camera / sound / pause','C / M / Esc']
  ];

  function show(title, body, onClose=close) {
    closeAction = onClose;
    if (!panel.open) opener = document.activeElement;
    panel.innerHTML = `<div class="panel-head"><h2 id="panelTitle">${title}</h2>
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

  function help(back=close) {
    show('Controls',`<dl class="controls">${controls.map(([label,keys]) =>
      `<div><dt>${label}</dt><dd>${keys}</dd></div>`).join('')}</dl>
      <p>Hold a pass or shot to build power. Release to kick. Use Q to move off the ball, then H to request a pass. With the ball, H sends a teammate forward.</p>
      <p>At set pieces, aim left or right and adjust height with up or down. Use C to change view. When facing a penalty, hold left or right to dive.</p>
      <p>On touchscreens, steer with the left stick and hold the action buttons on the right. Landscape gives the widest view.</p>`, back);
  }

  function drawTeams() {
    const kits = F.kits(...pick);
    pick.forEach((t,i) => {
      const side = sides[i], root = $('#'+side);
      const color = kits[i].primary;
      const [r,g,b] = color.slice(1).match(/../g).map(hex=>parseInt(hex,16));
      const ink = .3*r+.59*g+.11*b > 160 ? '#091326' : '#fff';
      const cycle = (direction,label) => `<button class="cycle glass icon ${direction}" aria-label="${label} ${side} team">${icon('left')}</button>`;
      root.innerHTML = `<div class="pilot">${icon(i?'ai':'user')}${i?'Away · CPU':'Home · You'}</div>
        <div class="shirts">${cycle('prev','Previous')}
          <button class="choose" aria-label="Choose ${side} team" style="--kit:${color};--ink:${ink}">
            <span class="jersey"></span><span class="kit-mark"></span>
            <span class="crest">${F.badge(t)}</span><span class="number">10</span>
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

  function squad(side, m=null, back=close, outgoing=null) {
    const t = pick[side], changes = m?.canSub(side);
    const starters = m ? m.players.filter(p=>p.team===side) : t.squad.slice(0,11);
    const bench = m ? m.bench[side] : t.squad.slice(11);
    function roster(title, players, type) {
      return `<h3>${title}</h3><div class="roster">${players.map((p,i) => {
        const item = `<em>${p.role}</em><span>${p.number} &nbsp;${p.name}</span>
          ${p.red?'<small class="red">Off</small>':p.yellow?'<small class="yellow">YC</small>':''}
          ${p.stamina!=null?`<small>${Math.round(p.stamina*100)}%</small>`:''}<b>${p.rating}</b>`;
        return changes && !p.red ? `<button class="row" data-${type}="${i}" ${outgoing===i && type==='out'?'aria-pressed="true"':''}
          ${type==='in' && outgoing==null?'disabled':''}>${item}</button>` : `<div class="row">${item}</div>`;
      }).join('')}</div>`;
    }
    const tip = outgoing!=null?`Choose a replacement for ${starters[outgoing].name}.`:
      changes?'Select a player on the pitch, then a substitute.':
      m?.phase==='play'?'Make substitutions at a stoppage or half-time.':'No substitutions available.';
    show(t.name, (m?`<p>${m.subs[side]} / ${m.subLimit} substitutions used. ${tip}</p>`:'') +
      roster(m?'On the pitch':'Starting XI',starters,'out') + roster('Substitutes',bench,'in'),back);
    for (const button of panel.querySelectorAll('[data-out]')) button.onclick = () => {
      squad(side,m,back,Number(button.dataset.out));
      panel.querySelector('[data-in]').focus();
    };
    for (const button of panel.querySelectorAll('[data-in]')) button.onclick = () => {
      if (outgoing!=null && m.substitute(side,starters[outgoing].id,Number(button.dataset.in))) squad(side,m,back);
    };
  }
  function init() {
    for (const id of ['level','duration']) {
      const select = $('#'+id);
      select.onchange = () => { $('#'+id+'Label').textContent = select.selectedOptions[0].textContent; };
      select.onchange();
    }
    $('#help').onclick = () => help();
    $('#swap').onclick = () => { pick.reverse(); drawTeams(); };
    if (location.protocol==='file:') $('#back').hidden = true;
    drawTeams();
  }
  F.menu = {init, show, close, panel, help, squad, pick, icon};
})();
