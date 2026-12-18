'use strict';
const symbols = {
  discover: '<circle cx="12" cy="12" r="9.5"/><path d="m16 8-2.5 5.5L8 16l2.5-5.5Z"/>',
  saved: '<path d="M6 4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21l-6-4-6 4Z"/>',
  search: '<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>',
  arrow: '<path d="M4 12h16m-7-7 7 7-7 7"/>',
  back: '<path d="M20 12H4m7-7-7 7 7 7"/>',
  play: '<path fill="currentColor" d="M6 4a1 1 0 0 1 1.5-.9l13 8a1 1 0 0 1 0 1.8l-13 8A1 1 0 0 1 6 20Z"/>',
  person: '<circle cx="12" cy="7" r="4"/><path d="M4.5 21v-1.5a6 6 0 0 1 6-6h3a6 6 0 0 1 6 6V21Z"/>',
  gamepad: '<path d="M8 5h8c3 0 4 2 5 6l1 5c.6 3-2.3 4.4-4 2.7L15 16H9l-3 2.7c-1.7 1.7-4.6.3-4-2.7l1-5c1-4 2-6 5-6Z"/><path d="M6 10.5h4M8 8.5v4m7-1h.1m2.4-2h.1"/>',
  spark: '<path fill="currentColor" stroke="none" d="M10 2c1.2 7 2.6 8.5 9 10-6.4 1.5-7.8 3-9 10-1.4-7-2.8-8.5-9-10 6.2-1.5 7.6-3 9-10Zm9-2q.6 4 5 5-4.4.8-5 5-.7-4.2-5-5 4.3-1 5-5Z"/>',
  list: '<path d="M8 5h13M8 12h13M8 19h13M3 5h.2M3 12h.2M3 19h.2"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  close: '<path d="m6 6 12 12m0-12L6 18"/>',
  expand: '<path d="M9 3H3v6m12-6h6v6M9 21H3v-6m12 6h6v-6"/>',
  keyboard: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h.1m3.9 0h.1m3.9 0h.1m3.9 0h.1M6 12h.1m3.9 0h.1m3.9 0h.1m3.9 0h.1M8 15h8"/>'
};

function icon(name) {
  return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round">' + symbols[name] + '</svg>';
}

const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');

function layout(title, body, base, saved = false) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#0e0f12">
  <title>${escape(title)} · Playdeck</title>
  <link rel="icon" href="${base}assets/mark.svg">
  <link rel="stylesheet" href="${base}assets/store.css">
  <script src="${base}assets/store.js" defer></script>
</head>
<body>
  <header class="top"><div class="shell bar">
    <a class="brand" href="${base}"><img src="${base}assets/mark.svg" alt="" width="41" height="38">Playdeck</a>
    <nav aria-label="Main">
      <a href="${base}" ${saved ? '' : 'aria-current="page"'}>${icon('discover')}Discover</a>
      <a href="${base}saved/" ${saved ? 'aria-current="page"' : ''}>${icon('saved')}Saved</a>
    </nav>
    <form class="search" role="search" action="${base}${saved ? 'saved/' : ''}">
      ${icon('search')}<input type="search" aria-label="Search games" placeholder="Search games" name="q" autocomplete="off"><kbd>/</kbd>
    </form>
  </div></header>
  <main class="shell">${body}</main>
  <dialog aria-label="Media viewer">
    <form method="dialog"><button class="square" aria-label="Close viewer">${icon('close')}</button></form>
    <div id="viewer"></div>
  </dialog>
</body></html>`;
}

function bookmark(game) {
  return `<button class="square save" data-save="${game.id}" aria-label="Save ${escape(game.title)}" title="Save game" aria-pressed="false">${icon('saved')}</button>`;
}

function meta(game) {
  return `<div class="meta"><span>${icon('gamepad')}${game.genres.map(escape).join(' · ')}</span><span>${icon('person')}${escape(game.players)}</span></div>`;
}

function feature(game) {
  const video = game.gallery.find(item => item.type === 'video');
  const title = escape(game.title);
  return `<section class="feature" aria-label="Featured game">
    <img class="art" src="${game.cover}" alt="" fetchpriority="high">
    <div class="feature-copy">
      <div class="kicker">${icon('spark')} Featured game</div>
      <h1>${game.logo ? `<img src="${game.logo}" alt="${title}">` : title}</h1>
      ${meta(game)}
      <div class="actions">
        <a class="button primary stretched" href="${game.base}" aria-label="View game, ${title}">View game ${icon('arrow')}</a>
        ${video ? `<button class="button trailer" data-video="${video.src}" aria-haspopup="dialog">${icon('play')} Watch trailer</button>` : ''}
      </div>
    </div>
  </section>`;
}

function card(game) {
  return `<article class="card" data-game="${game.id}" data-keywords="${escape([game.title, ...game.genres, game.players].join(' '))}">
    <img class="cover" src="${game.card}" alt="" loading="lazy">
    <div class="card-copy">
      <h3><a class="stretched" href="${game.base}">${escape(game.title)}</a></h3>
      ${meta(game)}
      <p>${escape(game.summary)}</p>
    </div>
    ${bookmark(game)}
    <span class="open">${icon('arrow')}</span>
  </article>`;
}

function library(games, saved = false, base = '/') {
  const featured = games.find(game => game.featured) || games[0];
  const heading = saved ? 'Saved games' : 'All games';
  return layout(saved ? 'Saved games' : 'Discover', `
    ${!saved && featured ? feature(featured) : ''}
    <section id="library" data-saved="${saved}">
      <div class="toolbar">
        <h2>${heading}</h2><span id="count" aria-live="polite">${games.length}</span>
        <div class="view" role="group" aria-label="Card layout">
          ${['grid', 'list'].map(mode => `<button data-view="${mode}" aria-label="${mode === 'grid' ? 'Grid' : 'List'} view">${icon(mode)}</button>`).join('')}
        </div>
      </div>
      <div class="cards" data-layout="${games.length === 1 ? 'list' : 'grid'}">${games.map(card).join('')}</div>
      <div class="empty" hidden>
        ${icon(saved ? 'saved' : 'search')}<h3></h3>
        <a class="button secondary" href="${base}">Browse games</a>
      </div>
    </section>`, base, saved);
}

function gallery(game) {
  return `<section class="gallery" aria-label="Game media">
    <div class="stage">
      ${game.gallery.map((item, i) => item.type === 'video'
        ? `<video controls playsinline preload="none" poster="${item.poster}" src="${item.src}" aria-label="${escape(item.label)}" ${i ? 'hidden' : ''}></video>`
        : `<button class="enlarge" ${i ? 'hidden' : ''} aria-haspopup="dialog"><img src="${item.src}" alt="${escape(item.label)}"><span>${icon('expand')}</span></button>`).join('')}
    </div>
    <div class="strip">
      ${game.gallery.map((item, i) => `<button aria-label="${escape(item.label)}" aria-pressed="${i === 0}">
        <img src="${item.poster}" alt="">${item.type === 'video' ? icon('play') : ''}
      </button>`).join('')}
    </div>
  </section>`;
}

function detail(game, base = '/') {
  return layout(game.title, `
    <a href="${base}" class="back">${icon('back')} All games</a>
    <div class="detail">
      ${gallery(game)}
      <div class="sidebar">
      <section class="overview">
        <h1>${escape(game.title)}</h1>
        ${meta(game)}
        <p>${escape(game.summary)}</p>
        <div class="actions">
          <a class="button primary start" href="${game.base}play/">${icon('play')} Start</a>
          ${bookmark(game)}
        </div>
      </section>
      ${game.controls.length ? `<section class="controls">
        <h2>${icon('keyboard')} Controls</h2>
        <dl>${game.controls.map(([action, key]) => `<div><dt>${escape(action)}</dt><dd><kbd>${escape(key)}</kbd></dd></div>`).join('')}</dl>
      </section>` : ''}
      </div>
      <section class="about">
        <h2>About the game</h2>
        <p>${escape(game.description)}</p>
        ${game.details ? `<p>${escape(game.details)}</p>` : ''}
      </section>
    </div>`, base);
}

function missing(base = '/') {
  return layout('Page not found', `<div class="empty"><h1>Page not found</h1><a class="button primary" href="${base}">Browse games</a></div>`, base);
}

module.exports = {library, detail, missing};
