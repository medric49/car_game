(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const all = selector => [...document.querySelectorAll(selector)];
  const memory = new Map();
  function read(key) {
    try { return localStorage.getItem('playdeck.' + key); }
    catch { return memory.get(key); }
  }
  function write(key, value) {
    memory.set(key, value);
    try { localStorage.setItem('playdeck.' + key, value); }
    catch { /* Browsing and launching still work if storage is disabled. */ }
  }

  const form = $('.search');
  const search = form.elements.q;
  const library = $('#library');
  const saved = id => read('saved.' + id) === '1';
  function refresh() {
    for (const button of all('[data-save]')) {
      const active = saved(button.dataset.save);
      button.setAttribute('aria-pressed', active);
      button.title = active ? 'Remove from saved games' : 'Save game';
    }
    if (!library) return;
    const query = search.value.trim().toLowerCase();
    const savedOnly = library.dataset.saved === 'true';
    const feature = $('.feature');
    if (feature) feature.hidden = !!query;
    let count = 0;
    for (const card of all('[data-game]')) {
      card.hidden = (savedOnly && !saved(card.dataset.game)) ||
        !card.dataset.keywords.toLowerCase().includes(query);
      if (!card.hidden) count++;
    }
    $('#count').textContent = count;
    $('.empty').hidden = count !== 0;
    $('.empty h3').textContent = query ? 'No matching games' : savedOnly ? 'No saved games yet' : 'No games available';
  }

  for (const button of all('[data-save]')) {
    button.onclick = () => {
      const id = button.dataset.save;
      write('saved.' + id, saved(id) ? '0' : '1');
      refresh();
    };
  }
  if (library) {
    const cards = $('.cards');
    function layout(mode) {
      cards.dataset.layout = mode;
      for (const button of all('[data-view]')) {
        button.setAttribute('aria-pressed', button.dataset.view === mode);
      }
    }
    for (const button of all('[data-view]')) {
      button.onclick = () => {
        layout(button.dataset.view);
        write('view', button.dataset.view);
      };
    }
    const preference = read('view');
    layout(['grid', 'list'].includes(preference) ? preference : cards.dataset.layout);
    search.value = new URLSearchParams(location.search).get('q') || '';
    search.oninput = () => {
      const query = search.value ? '?q=' + encodeURIComponent(search.value) : '';
      history.replaceState(null, '', location.pathname + query);
      refresh();
    };
    form.onsubmit = event => { event.preventDefault(); search.blur(); };
  }
  refresh();
  window.addEventListener('pageshow', refresh);
  window.addEventListener('storage', refresh);

  const dialog = $('dialog');
  const viewer = $('#viewer');
  function show(media) {
    viewer.replaceChildren(media);
    dialog.showModal();
  }
  dialog.onclose = () => {
    viewer.querySelector('video')?.pause();
    viewer.replaceChildren();
  };
  dialog.onclick = event => { if (event.target === dialog) dialog.close(); };
  const trailer = $('[data-video]');
  if (trailer) trailer.onclick = () => {
    const video = document.createElement('video');
    video.controls = true;
    video.playsInline = true;
    video.src = trailer.dataset.video;
    show(video);
    video.play().catch(() => { /* Native controls remain available. */ });
  };
  for (const button of all('.enlarge')) {
    button.onclick = () => show(button.querySelector('img').cloneNode());
  }

  const thumbs = all('.strip button');
  const slides = all('.stage > *');
  thumbs.forEach((button, index) => {
    button.onclick = () => {
      slides.forEach((slide, i) => {
        if (i !== index && slide instanceof HTMLVideoElement) slide.pause();
        slide.hidden = i !== index;
        thumbs[i].setAttribute('aria-pressed', i === index);
      });
    };
    button.onkeydown = event => {
      if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      const step = event.key === 'ArrowLeft' ? -1 : 1;
      const next = thumbs[(index + step + thumbs.length) % thumbs.length];
      next.click();
      next.focus();
    };
  });
  document.addEventListener('keydown', event => {
    if (event.key === '/' && !event.ctrlKey && !event.metaKey && !dialog.open && event.target !== search) {
      event.preventDefault();
      search.focus();
    }
  });
})();
