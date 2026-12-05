(() => {
  'use strict';

  const root = document.documentElement;
  const themeKey = 'pocock-atlas-theme';
  const scriptBase = document.currentScript?.src || location.href;
  const factsURL = new URL('facts.json', scriptBase);
  const lookupURL = new URL('lookup.js', scriptBase);
  let saved;
  try { saved = localStorage.getItem(themeKey); } catch { /* Private browsing. */ }
  root.dataset.theme = saved === 'obsidian' ? saved : 'paper';

  const readHash = () => new URLSearchParams(location.hash.slice(1));
  const changes = new EventTarget();
  const notify = () => changes.dispatchEvent(new Event('change'));
  window.addEventListener('hashchange', notify);
  const state = {
    get(key) { return readHash().get(key); },
    set(patch) {
      const params = readHash();
      for (const [key, value] of Object.entries(patch)) {
        if (value === null) params.delete(key);
        else params.set(key, value);
      }
      const url = new URL(location.href);
      url.hash = params.toString();
      history.replaceState(history.state, '', url);
      notify();
    },
    onChange(fn) {
      changes.addEventListener('change', fn);
      return () => changes.removeEventListener('change', fn);
    }
  };

  let factsPromise;
  function facts() {
    if (!factsPromise) {
      factsPromise = fetch(factsURL).then(response => {
        if (!response.ok) throw new Error('Could not load the repository snapshot');
        return response.json();
      }).catch(error => { factsPromise = null; throw error; });
    }
    return factsPromise;
  }

  const copying = new WeakMap();
  async function copy(text, button) {
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      const input = document.createElement('textarea');
      input.value = text;
      input.style.cssText = 'position:fixed;left:-10000px;top:0';
      const previous = document.activeElement;
      document.body.append(input);
      input.select();
      try { ok = document.execCommand('copy'); } catch { /* Clipboard unavailable. */ }
      input.remove();
      previous?.focus({preventScroll: true});
    }
    if (button) {
      const prior = copying.get(button);
      clearTimeout(prior?.timer);
      const children = prior?.children || Array.from(button.childNodes);
      button.textContent = ok ? 'Copied' : 'Copy failed';
      const timer = setTimeout(() => {
        button.replaceChildren(...children);
        copying.delete(button);
      }, 1400);
      copying.set(button, {children, timer});
    }
    return ok;
  }

  // Fixed editorial copy shared by Atlas, Paths and Composer.
  const boundaryChoices = {
    "caption": "Ask at a stopping point, top to bottom. The first yes wins.",
    "foot": "In the middle of a step? Carry on, or pass the rest to subagents.",
    "source": {
      "label": "Phase boundaries",
      "url": "https://github.com/mattpocock/skills/blob/v1.3.2/skills/engineering/ask-matt/PHASE-BOUNDARIES.md"
    },
    "rungs": [
      {
        "rung": "carry-on",
        "name": "Carry on",
        "when": "The next step needs this chat or fits in it, and the limit is not close",
        "detail": "Staying costs nothing and loses nothing, so rule it out first. The model stays sharp to about 150k tokens. Near that, do not push on: ask the next question."
      },
      {
        "rung": "clear",
        "name": "/clear",
        "when": "Nothing here matters for what comes next",
        "detail": "The cheapest move: it hands back the whole chat. Clear a chat you still needed and the reasons behind your work go with it."
      },
      {
        "rung": "handoff",
        "name": "/handoff",
        "when": "The work is moving: another tool, folder, colleague or side task",
        "detail": "Writes a note file that travels. Point the new chat at the file. If nothing is moving, you do not need it."
      },
      {
        "rung": "subagent",
        "name": "Subagent",
        "when": "The agent can do the next job without you",
        "detail": "Send a tightly scoped job, such as a review, to a helper with its own fresh chat. This chat stays untouched."
      },
      {
        "rung": "compact",
        "name": "/compact",
        "when": "None of the above",
        "detail": "The default, and the last to reach for. Tell it what to keep, for example: /compact we're going to QA this area."
      }
    ]
  };
  let ladderCount = 0;
  function ladder(target) {
    const el = typeof target === 'string' ? document.querySelector(target) : target;
    const {caption, foot, source, rungs} = boundaryChoices;
    const tipId = 'kit-ladder-room-' + ++ladderCount;
    const drawing = document.createElement('figure');
    drawing.className = 'kit-ladder';
    drawing.dataset.test = drawing.dataset.kit = 'ladder';
    drawing.innerHTML = `<figcaption>${caption}</figcaption><ol></ol>
      <p>${foot}</p><a class="kit-source" target="_blank" rel="noopener" href="${source.url}">${source.label}<span class="kit-source-mark" aria-hidden="true">↗</span></a>`;
    const list = drawing.querySelector('ol');
    for (const {rung, name, when, detail} of rungs) {
      const row = document.createElement('li');
      row.dataset.rung = rung;
      row.dataset.tip = detail;
      row.tabIndex = 0;
      const fallback = rung === 'compact';
      const tag = name.startsWith('/') ? 'code' : 'strong';
      row.innerHTML = `<span class="kit-ladder-when">${when}</span>
        <span class="kit-ladder-branch">${fallback ? '' : 'yes'}</span>
        <${tag} class="kit-ladder-option">${name}</${tag}>`;
      if (!fallback) row.insertAdjacentHTML('beforeend', '<span class="kit-ladder-no">no</span>');
      if (rung === 'carry-on') {
        row.dataset.tipHtml = tipId;
        const template = document.createElement('template');
        template.id = tipId;
        template.innerHTML = detail.replace('about 150k tokens',
          `<a data-fig="sourced" data-src="${source.url}" href="${source.url}" target="_blank" rel="noopener" style="color:inherit">about 150k tokens</a>`);
        drawing.append(template);
      }
      list.append(row);
    }
    el.replaceChildren(drawing);
    return el;
  }

  let lookupPromise;
  function loadLookupData() {
    if (window.KitLookupData) return Promise.resolve(window.KitLookupData);
    if (!lookupPromise) {
      lookupPromise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = lookupURL.href;
        script.onload = () => window.KitLookupData ? resolve(window.KitLookupData) : reject(new Error('Lookup data unavailable'));
        script.onerror = () => { lookupPromise = null; reject(new Error('Could not load lookup catalog')); };
        document.head.append(script);
      });
    }
    return lookupPromise;
  }

  let lookupController = null;
  const lookup = {
    open(slug = 'search', invokerEl = null, isTouch = false) {
      if (lookupController) lookupController.open(slug, invokerEl, isTouch);
      else state.set({ lookup: slug || 'search' });
    },
    close() {
      if (lookupController) lookupController.close();
      else state.set({ lookup: null });
    },
    data: loadLookupData
  };

  window.Kit = {state, facts, copy, ladder, lookup};
  document.addEventListener('DOMContentLoaded', () => {
    const themeSelector = '[data-test="theme"]';
    function labelTheme(el) {
      const next = root.dataset.theme === 'paper' ? 'Obsidian' : 'Paper';
      el.setAttribute('aria-label', 'Switch to ' + next + ' theme');
      if (el.textContent !== next) el.textContent = next;
    }
    const nav = document.querySelector('[data-kit="site-nav"]');
    const menu = document.querySelector('.kit-menu');
    if (nav) {
      const filename = location.pathname.split('/').pop();
      const current = filename.includes('.') ? filename : 'index.html';
      for (const link of nav.querySelectorAll('a')) {
        if (new URL(link.href).pathname.split('/').pop() === current) {
          link.setAttribute('aria-current', 'page');
          if (menu) menu.textContent = link.textContent;
        } else link.removeAttribute('aria-current');
      }
      menu?.setAttribute('aria-label', 'Pages menu, ' + (nav.querySelector('[aria-current]')?.textContent || 'all pages'));
      menu?.addEventListener('click', () => menu.setAttribute('aria-expanded', String(menu.getAttribute('aria-expanded') !== 'true')));
    }
    root.classList.add('kit-ready');

    const tipSelector = '[data-tip],[data-tip-html]';
    const exampleTip = 'Example figure from an illustrative scenario.';
    const tip = document.createElement('div');
    tip.className = 'kit-tooltip';
    tip.id = 'kit-tooltip';
    tip.setAttribute('role', 'tooltip');
    tip.hidden = true;
    document.body.append(tip);
    let owner;
    let closeTimer;
    function hide() {
      clearTimeout(closeTimer);
      if (owner) {
        const ids = (owner.getAttribute('aria-describedby') || '').split(/\s+/).filter(id => id && id !== tip.id);
        if (ids.length) owner.setAttribute('aria-describedby', ids.join(' '));
        else owner.removeAttribute('aria-describedby');
      }
      owner = null;
      tip.hidden = true;
    }
    function position() {
      if (!owner) return;
      const r = owner.getBoundingClientRect();
      if (!owner.isConnected || (!r.width && !r.height) || r.bottom <= 0 || r.top >= innerHeight) return hide();
      const w = tip.offsetWidth, h = tip.offsetHeight;
      const x = Math.max(8, Math.min(r.left + (r.width - w) / 2, innerWidth - w - 8));
      const y = r.bottom + 8 + h > innerHeight - 8 ? r.top - h - 8 : r.bottom + 8;
      tip.style.left = x + 'px';
      tip.style.top = Math.max(8, Math.min(y, innerHeight - h - 8)) + 'px';
    }
    function show(el) {
      clearTimeout(closeTimer);
      if (!el) return;
      if (owner === el) return position();
      hide();
      const template = document.getElementById(el.dataset.tipHtml);
      if (template instanceof HTMLTemplateElement) tip.replaceChildren(template.content.cloneNode(true));
      else tip.textContent = el.dataset.tip || '';
      if (el.dataset.fig === 'illustrative' && !tip.textContent.includes(exampleTip)) tip.append(' ' + exampleTip);
      if (!tip.textContent.trim()) return;
      const tipHost = el.closest?.('dialog[open]') || document.body;
      if (tip.parentElement !== tipHost) tipHost.append(tip);
      owner = el;
      const ids = (el.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
      el.setAttribute('aria-describedby', [...new Set([...ids, tip.id])].join(' '));
      tip.hidden = false;
      position();
    }
    const target = e => e.target.closest?.(tipSelector);
    document.addEventListener('pointerover', e => {
      if (e.pointerType === 'touch') return;
      if (tip.contains(e.target)) clearTimeout(closeTimer);
      else if (target(e)) show(target(e));
    });
    document.addEventListener('pointerout', e => {
      if (e.pointerType === 'touch' || !owner || owner.contains(e.relatedTarget) || tip.contains(e.relatedTarget)) return;
      if (owner.contains(document.activeElement)) return;
      if (owner.contains(e.target) || tip.contains(e.target)) closeTimer = setTimeout(hide, 130);
    });
    document.addEventListener('focusin', e => {
      if (e.target.matches('.kit-shot-mark:focus-visible')) {
        const frame = e.target.closest('.kit-shot-frame');
        if (frame && frame.scrollWidth > frame.clientWidth) {
          e.target.scrollIntoView({block: 'nearest', inline: 'nearest'});
        }
      }
      if (target(e)) show(target(e));
      if (menu && !menu.contains(e.target) && !nav?.contains(e.target)) menu.setAttribute('aria-expanded', 'false');
    });
    document.addEventListener('focusout', e => { if (owner?.contains(e.target) && !owner.contains(e.relatedTarget)) hide(); });
    document.addEventListener('pointerdown', e => {
      if (!target(e) && !tip.contains(e.target)) hide();
      if (menu && !menu.contains(e.target) && !nav?.contains(e.target)) menu.setAttribute('aria-expanded','false');
    });
    document.addEventListener('click', e => {
      const btn = e.target.closest?.(themeSelector);
      if (btn) {
        root.dataset.theme = root.dataset.theme === 'paper' ? 'obsidian' : 'paper';
        try { localStorage.setItem(themeKey, root.dataset.theme); } catch { /* Theme still applies. */ }
        document.querySelectorAll(themeSelector).forEach(labelTheme);
      }
      if (target(e) && !e.target.closest?.('.kit-term[data-lookup-slug]')) show(target(e));
    });
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      if (owner) hide();
      else if (menu?.getAttribute('aria-expanded') === 'true') {
        menu.setAttribute('aria-expanded','false');
        menu.focus();
      }
    });
    window.addEventListener('scroll', position, {capture: true, passive: true});
    window.addEventListener('resize', position);

    const svgNS = 'http://www.w3.org/2000/svg';
    const markByFigure = new WeakMap();
    function sourceMark(el) {
      if (!/^https?:\/\//i.test(el.dataset.src || '')) return;
      let link = markByFigure.get(el);
      if (!link?.isConnected) {
        if (el.namespaceURI === svgNS) {
          link = document.createElementNS(svgNS, 'a');
          const mark = document.createElementNS(svgNS, 'tspan');
          mark.setAttribute('fill', 'var(--spine)');
          mark.textContent = ' ↗';
          link.append(mark);
          const label = el.matches('text,tspan') ? el : el.querySelector('text');
          if (!label) return;
          label.append(link);
        } else {
          link = document.createElement('a');
          link.textContent = '↗';
          const interactive = el.closest('a,button');
          if (interactive) interactive.after(link);
          else el.append(link);
        }
        link.classList.add('kit-source-mark');
        link.setAttribute('aria-label', 'Source for ' + el.textContent.replace(/\s*↗$/, ''));
        link.setAttribute('target','_blank');
        link.setAttribute('rel','noopener');
        markByFigure.set(el, link);
      }
      link.setAttribute('href', el.dataset.src);
    }
    async function fillFact(el) {
      const key = el.dataset.fact;
      try {
        const data = await facts();
        const field = key.split('.').reduce((obj, part) => obj?.[part], data);
        if (!field?.source || field.value == null || !el.isConnected || el.dataset.fact !== key) return;
        let value = field.value;
        if (typeof value === 'number') value = value.toLocaleString('en-US');
        else if (key.endsWith('_at')) value = new Date(value).toLocaleDateString('en-US', {timeZone:'UTC',month:'short',day:'numeric',year:'numeric'});
        el.textContent = value;
        el.dataset.src = field.source;
        el.dataset.fig = 'sourced';
        sourceMark(el);
      } catch { /* Keep the page author's fallback when the snapshot is unavailable. */ }
    }
    const features = [tipSelector, themeSelector, '[data-fig]', '[data-fact]'].join(',');
    function enhance(el, attribute) {
      if (el.closest('.kit-tooltip')) return;
      if (el.matches(themeSelector)) labelTheme(el);
      if (el.hasAttribute('data-fact') && (!attribute || attribute === 'data-fact')) fillFact(el);
      if (el.dataset.fig === 'sourced') sourceMark(el);
      if (el.dataset.fig === 'illustrative' && !el.matches(tipSelector)) el.dataset.tip = exampleTip;
      if (el.matches(tipSelector) && !el.matches('a[href],button,input,select,textarea,summary,[tabindex]')) el.setAttribute('tabindex','0');
    }
    function scan(el) {
      if (el.matches(features)) enhance(el);
      el.querySelectorAll(features).forEach(node => enhance(node));
    }
    // Plain-word definitions for terms the pages cannot avoid. One visible use of each term carries a tooltip and opens Look up.
    const TERMS = [
      ['worktree', /\bworktrees?\b/i, 'Worktree: a second copy of the project folder on its own branch, so agents working side by side do not overwrite each other\'s files. Clashes can still appear when the branches are merged.', 'git-worktree'],
      ['subagent', /\bsubagents?\b/i, 'Subagent: a helper agent that starts with an empty chat, does one job and reports back.', 'subagent'],
      ['seam', /\bseams?\b/i, 'Seam: the public boundary where a test can drive a piece of code without reaching inside it.', 'seam'],
      ['monorepo', /\bmonorepos?\b/i, 'Monorepo: one repository that holds several packages or apps.', 'monorepo'],
      ['adr', /\bADRs?\b/, 'ADR (architecture decision record): a short note on one hard-to-undo decision and why it was made.', 'adr'],
      ['two-way door', /\btwo-way door\b/i, 'Two-way door: a change that is cheap to reverse. A one-way door is not.', 'two-way-door'],
      ['blast radius', /\bblast radius\b/i, 'Blast radius: what could break if the change is wrong.', 'blast-radius']
    ];
    const termSkip = 'script,style,svg,pre,code,button,a,summary,select,textarea,input,h1,nav,header,[data-tip],[data-tip-html],[data-copy],[data-test="prompt"],.kit-tooltip,.kit-lookup-dialog';
    const shown = el => {
      for (let d = el.closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) if (!d.open) return false;
      return el.checkVisibility ? el.checkVisibility({visibilityProperty: true}) : el.getClientRects().length > 0;
    };
    let termTimer;
    function defineTerms() {
      const scopes = [document.querySelector('main') || document.body, ...document.querySelectorAll('dialog[open]:not(.kit-lookup-dialog)')];
      for (const scope of scopes) for (const [key, pattern, definition, slug] of TERMS) {
        if ([...scope.querySelectorAll('.kit-term[data-term="' + key + '"]')].some(shown)) continue;
        const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {acceptNode: node =>
          pattern.test(node.data) && node.parentElement && !node.parentElement.closest(termSkip) && shown(node.parentElement)
            ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT});
        const node = walker.nextNode();
        if (!node) continue;
        const match = node.data.match(pattern);
        const word = node.splitText(match.index);
        word.splitText(match[0].length);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'kit-term';
        btn.dataset.term = key;
        btn.dataset.lookupSlug = slug;
        btn.dataset.tip = definition;
        word.replaceWith(btn);
        btn.append(word);
      }
    }

    // Cross-page "Look up" desk drawer
    function initLookup() {
      const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
      const tools = document.querySelector('[data-kit="page-tools"]');
      let triggerBtn = null;
      if (tools && !tools.querySelector('[data-kit="lookup-open"]')) {
        triggerBtn = document.createElement('button');
        triggerBtn.type = 'button';
        triggerBtn.className = 'kit-btn kit-lookup-trigger';
        triggerBtn.dataset.kit = 'lookup-open';
        triggerBtn.dataset.test = 'lookup';
        triggerBtn.setAttribute('aria-haspopup', 'dialog');
        triggerBtn.setAttribute('aria-label', 'Look up a term or symptom (?)');
        triggerBtn.title = 'Look up a term or symptom (?)';
        triggerBtn.innerHTML = '<span class="kit-lookup-short" aria-hidden="true">?</span><span class="kit-lookup-label">Look up</span>';
        const themeBtn = tools.querySelector('[data-test="theme"]');
        if (themeBtn) themeBtn.before(triggerBtn);
        else tools.append(triggerBtn);
      } else {
        triggerBtn = document.querySelector('[data-kit="lookup-open"]');
      }

      const dialog = document.createElement('dialog');
      dialog.className = 'kit-lookup-dialog';
      dialog.dataset.kit = 'lookup-dialog';
      dialog.dataset.test = 'lookup-dialog';
      dialog.setAttribute('aria-labelledby', 'kit-lookup-heading');
      dialog.innerHTML = `<div class="kit-lookup-shell">
        <div class="kit-lookup-head">
          <button type="button" class="kit-btn" id="kit-lookup-back" hidden>← Back</button>
          <h2 id="kit-lookup-heading" tabindex="-1">Look up</h2>
          <button type="button" class="kit-btn" id="kit-lookup-close">Close</button>
        </div>
        <div class="kit-lookup-body" id="kit-lookup-body"></div>
      </div>`;
      document.body.append(dialog);

      const backBtn = dialog.querySelector('#kit-lookup-back');
      const heading = dialog.querySelector('#kit-lookup-heading');
      const closeBtn = dialog.querySelector('#kit-lookup-close');
      const body = dialog.querySelector('#kit-lookup-body');

      let trail = [];
      let queryText = '';
      let activeChapter = null;
      let showAllHits = false;
      let invoker = null;
      let launchTouch = false;
      let lastMode = '';

      function recordInvoker(el) {
        if (!el || dialog.contains(el)) return;
        const termKey = el.dataset?.term || null;
        const inDialog = !!el.closest?.('dialog[open]:not(.kit-lookup-dialog)');
        invoker = { el, termKey, inDialog };
      }

      function restoreFocus() {
        const target = invoker;
        invoker = null;
        if (target?.el?.isConnected && shown(target.el)) {
          target.el.focus({ preventScroll: true });
          return;
        }
        if (target?.termKey) {
          defineTerms();
          const scope = target.inDialog
            ? document.querySelector('dialog[open]:not(.kit-lookup-dialog)')
            : document.querySelector('main') || document.body;
          const replacement = scope && [...scope.querySelectorAll('.kit-term[data-term="' + target.termKey + '"]')].find(shown);
          if (replacement) {
            replacement.focus({ preventScroll: true });
            return;
          }
        }
        triggerBtn?.focus({ preventScroll: true });
      }

      function currentPageFile() {
        const name = location.pathname.split('/').pop();
        return name && name.includes('.') ? name : 'index.html';
      }

      function navigateRoute(href) {
        const url = new URL(href, location.href);
        const destFile = url.pathname.split('/').pop() || 'index.html';
        if (destFile === currentPageFile()) {
          const params = new URLSearchParams(url.hash.slice(1));
          const patch = { lookup: null };
          for (const [k, v] of params.entries()) patch[k] = v;
          if (dialog.open) dialog.close();
          state.set(patch);
          return true;
        }
        return false;
      }

      function renderSearchResults(data, container) {
        const q = queryText.trim();
        if (!q) {
          const chapButtons = data.CHAPTERS.map(c => {
            const count = data.search('', c.id).length;
            return `<button type="button" class="kit-lookup-chapter-btn" data-lookup-chapter="${esc(c.id)}"><small>${esc(c.number)} · ${count}</small><strong>${esc(c.title)}</strong></button>`;
          }).join('');
          const chapterSection = activeChapter
            ? (() => {
                const ch = data.CHAPTERS.find(c => c.id === activeChapter);
                const list = data.search('', activeChapter);
                return `<div class="kit-lookup-section">
                  <div class="kit-lookup-section-head">
                    <p class="kit-lookup-kicker">${esc(ch.number + ' · ' + ch.title)}</p>
                    <button type="button" class="kit-btn" data-lookup-chapter="">All topics</button>
                  </div>
                  <p>${esc(ch.summary)}</p>
                  <div class="kit-lookup-results" data-group="chapter-entries">${list.map(entry =>
                    `<button type="button" class="kit-lookup-hit" data-lookup-open="${esc(entry.slug)}">
                      <span class="kit-lookup-hit-top"><strong>${esc(entry.term)}</strong><span class="kit-lookup-badge">${esc(entry.source)}</span></span>
                      <span>${esc(entry.shortMeaning)}</span>
                    </button>`
                  ).join('')}</div>
                </div>`;
              })()
            : `<div class="kit-lookup-section">
                <p class="kit-lookup-kicker">Browse by topic (${data.ENTRIES.length} entries)</p>
                <div class="kit-lookup-chapters-grid" data-group="lookup-chapters">${chapButtons}</div>
              </div>`;

          container.innerHTML = `<p class="kit-lookup-kicker">Common starting points</p>
            <div class="kit-lookup-suggestions" data-group="lookup-suggestions">${data.SUGGESTIONS.map(s =>
              `<button type="button" class="kit-lookup-chip" data-lookup-open="${esc(s.slug)}">${esc(s.label)}</button>`
            ).join('')}</div>
            ${chapterSection}`;
          return;
        }

        const hits = data.search(q);
        if (!hits.length) {
          const fallbacks = (data.FALLBACK_CHIPS || []).map(c =>
            `<button type="button" class="kit-lookup-chip" data-lookup-open="${esc(c.slug)}">${esc(c.label)}</button>`
          ).join('');
          container.innerHTML = `<p class="kit-lookup-empty">No direct match for “${esc(q)}”. Try a shorter word (like <code>new idea</code>, <code>bug</code>, <code>ui</code>, or <code>forgets</code>), pick a starting point, or <a class="kit-source" data-lookup-route href="index.html#skill=ask-matt">ask /ask-matt</a>.</p>
            <div class="kit-lookup-suggestions" data-group="lookup-fallbacks">${fallbacks}</div>`;
          return;
        }
        const visible = showAllHits ? hits : hits.slice(0, 4);
        const moreBtn = !showAllHits && hits.length > 4
          ? `<button type="button" class="kit-btn" data-lookup-more>Show all ${hits.length} matches</button>`
          : '';
        container.innerHTML = `<p class="kit-lookup-kicker">${hits.length} ${hits.length === 1 ? 'match' : 'matches'}</p>
          <div class="kit-lookup-results" data-group="lookup-results">${visible.map(entry =>
            `<button type="button" class="kit-lookup-hit" data-lookup-open="${esc(entry.slug)}">
              <span class="kit-lookup-hit-top"><strong>${esc(entry.term)}</strong><span class="kit-lookup-badge">${esc(entry.source)}</span></span>
              <span>${esc(entry.shortMeaning)}</span>
            </button>`
          ).join('')}</div>${moreBtn}`;
      }

      function renderSearchView(data, unknownSlug) {
        heading.textContent = 'Look up';
        backBtn.hidden = true;
        const notice = unknownSlug
          ? `<p class="kit-lookup-notice">No entry matched “${esc(unknownSlug)}”. Search or pick a starting point below.</p>`
          : '';
        if (lastMode !== 'search' || unknownSlug) {
          body.innerHTML = `${notice}
            <p class="kit-lookup-intro">Search a situation, an agent hiccup, or a coding term.</p>
            <div class="kit-lookup-search">
              <label for="kit-lookup-input">What are you doing or stuck on?</label>
              <input id="kit-lookup-input" data-test="lookup-search" type="search" autocomplete="off" spellcheck="false" placeholder="Try: new idea, fact check, ui, forgets…" value="${esc(queryText)}">
            </div>
            <div id="kit-lookup-results-region"></div>`;
          const input = body.querySelector('#kit-lookup-input');
          input.addEventListener('input', () => {
            queryText = input.value;
            showAllHits = false;
            renderSearchResults(data, body.querySelector('#kit-lookup-results-region'));
          });
          lastMode = 'search';
        }
        renderSearchResults(data, body.querySelector('#kit-lookup-results-region'));
      }

      function renderEntryView(data, entry) {
        const chapter = data.CHAPTERS.find(c => c.id === entry.chapterId);
        heading.textContent = entry.term;
        backBtn.hidden = false;
        backBtn.textContent = trail.length ? '← Back' : '← Search';
        lastMode = 'entry:' + entry.slug;

        const proseHtml = data.parseProse(entry.body, entry.slug).map(seg =>
          seg.kind === 'link'
            ? `<button type="button" class="kit-lookup-crosslink" data-lookup-cross="${esc(seg.slug)}">${esc(seg.label)}</button>`
            : esc(seg.text).replace(/`([^`]+)`/g, '<code>$1</code>')
        ).join('');

        const pairHtml = entry.promptPair ? (() => {
          const isCard = entry.promptPair.origin === 'card';
          const badge = isCard
            ? `<span class="kit-lookup-badge">${esc(entry.promptPair.source)}</span>`
            : `<span class="kit-lookup-badge" data-tone="illustrative" data-fig="illustrative">Illustrative · ${esc(entry.promptPair.source)}</span>`;
          return `<section class="kit-lookup-section">
            <div class="kit-lookup-section-head"><p class="kit-lookup-kicker">Instead of / Say this</p>${badge}</div>
            <div class="kit-lookup-pair">
              <div class="kit-lookup-pair-box" data-side="bad"><small>Instead of</small><p>“${esc(entry.promptPair.bad)}”</p></div>
              <div class="kit-lookup-pair-box" data-side="good"><small>Say this</small><p>“${esc(entry.promptPair.good)}”</p></div>
            </div>
          </section>`;
        })() : '';

        const action = entry.primaryAction;
        const actionHtml = action.kind === 'copy'
          ? `<section class="kit-lookup-section">
              <div class="kit-lookup-section-head">
                <p class="kit-lookup-kicker">Next step</p>
                <span class="kit-lookup-badge"${action.textOrigin === 'illustrative' ? ' data-tone="illustrative" data-fig="illustrative"' : ''}>${action.textOrigin === 'card' ? 'From card' : 'Illustrative prompt'}</span>
              </div>
              <div class="kit-lookup-action-row">
                <button type="button" class="kit-btn kit-btn-primary" data-lookup-copy>${esc(action.label)}</button>
                <p class="kit-lookup-copy-preview">${esc(action.text)}</p>
              </div>
            </section>`
          : `<section class="kit-lookup-section">
              <div class="kit-lookup-section-head">
                <p class="kit-lookup-kicker">Next step</p>
                <span class="kit-lookup-badge" data-tone="matt">Matt v1.3.2</span>
              </div>
              <div class="kit-lookup-action-row">
                <a class="kit-btn kit-btn-primary" data-lookup-route href="${esc(action.href)}">${esc(action.label)}</a>
              </div>
            </section>`;

        const showSecondaryLink = entry.mattLink && (action.kind !== 'route' || entry.mattLink.href !== action.href);
        const mattHtml = showSecondaryLink
          ? `<section class="kit-lookup-section">
              <div class="kit-lookup-section-head">
                <p class="kit-lookup-kicker">Where in the workflow</p>
                ${entry.mattLink.label.startsWith('Matt') ? '<span class="kit-lookup-badge" data-tone="matt">Matt v1.3.2</span>' : ''}
              </div>
              <p><a class="kit-source" data-lookup-route href="${esc(entry.mattLink.href)}">${esc(entry.mattLink.label)}</a></p>
            </section>`
          : '';

        const diagramObj = entry.diagram && data.DIAGRAMS[entry.diagram];
        const diagramHtml = diagramObj
          ? `<details class="kit-toggle kit-lookup-diagram">
              <summary>See the model · ${esc(diagramObj.title)}</summary>
              <div class="kit-lookup-section-head" style="margin:6px 0 8px"><span class="kit-lookup-badge">${esc(diagramObj.source)}</span></div>
              <figure style="margin:0">${diagramObj.svg}<figcaption>${esc(diagramObj.caption)}</figcaption></figure>
              ${diagramObj.unverified ? `<details class="kit-toggle" data-kit="unverified-note"><summary>Unverified card note</summary><p style="margin:0;font-size:13px">${esc(diagramObj.unverified)}</p></details>` : ''}
            </details>`
          : '';

        body.innerHTML = `<article class="kit-lookup-card" data-entry-slug="${esc(entry.slug)}">
          <div class="kit-lookup-meta">
            <span class="kit-lookup-badge">${esc(chapter ? chapter.number + ' · ' + chapter.title : '')}</span>
            <span class="kit-lookup-badge">${esc(entry.source)}</span>
          </div>
          ${entry.plainLabel ? `<p class="kit-lookup-plain">${esc(entry.plainLabel)}</p>` : ''}
          <section class="kit-lookup-section">
            <p class="kit-lookup-lead">${esc(entry.shortMeaning)}</p>
            <p>${proseHtml}</p>
          </section>
          ${pairHtml}
          ${actionHtml}
          ${mattHtml}
          ${diagramHtml}
        </article>`;

        const copyBtn = body.querySelector('[data-lookup-copy]');
        if (copyBtn) copyBtn.onclick = () => copy(action.text, copyBtn);
        body.scrollTop = 0;
      }

      async function renderLookup() {
        const slug = state.get('lookup');
        if (!slug) {
          if (dialog.open) {
            dialog.close();
            lastMode = '';
            trail = [];
            activeChapter = null;
            restoreFocus();
          }
          return;
        }
        hide();
        const wasOpen = dialog.open;
        if (!wasOpen) dialog.showModal();
        let data;
        try {
          data = await loadLookupData();
        } catch {
          heading.textContent = 'Look up';
          backBtn.hidden = true;
          body.innerHTML = '<p class="kit-lookup-empty">Could not load the lookup catalog.</p>';
          if (!wasOpen) heading.focus({ preventScroll: true });
          return;
        }
        if (!state.get('lookup')) return;
        if (slug === 'search') {
          renderSearchView(data, null);
          if (!wasOpen) {
            const input = body.querySelector('#kit-lookup-input');
            if (!launchTouch && input) input.focus({ preventScroll: true });
            else heading.focus({ preventScroll: true });
          }
        } else {
          const entry = data.getEntry(slug);
          if (entry) {
            renderEntryView(data, entry);
            heading.focus({ preventScroll: true });
          } else {
            renderSearchView(data, slug);
            heading.focus({ preventScroll: true });
          }
        }
        launchTouch = false;
      }

      function openLookup(slug = 'search', invokerEl = null, isTouch = false) {
        if (!dialog.open) {
          recordInvoker(invokerEl || document.activeElement);
          launchTouch = !!isTouch;
          trail = [];
          activeChapter = null;
          showAllHits = false;
        }
        state.set({ lookup: slug || 'search' });
      }

      function closeLookup() {
        if (!state.get('lookup') && !dialog.open) return;
        state.set({ lookup: null });
      }

      lookupController = { open: openLookup, close: closeLookup };

      triggerBtn?.addEventListener('click', e => openLookup('search', triggerBtn, e.pointerType === 'touch'));
      closeBtn.addEventListener('click', closeLookup);
      backBtn.addEventListener('click', () => {
        if (trail.length) {
          const prev = trail.pop();
          state.set({ lookup: prev });
        } else {
          state.set({ lookup: 'search' });
        }
      });
      dialog.addEventListener('cancel', e => { e.preventDefault(); closeLookup(); });
      dialog.addEventListener('click', e => {
        if (e.target === dialog) closeLookup();
      });
      body.addEventListener('click', e => {
        const openHit = e.target.closest('[data-lookup-open]');
        if (openHit) {
          trail = [];
          state.set({ lookup: openHit.dataset.lookupOpen });
          return;
        }
        const cross = e.target.closest('[data-lookup-cross]');
        if (cross) {
          const current = state.get('lookup');
          if (current && current !== 'search') trail.push(current);
          state.set({ lookup: cross.dataset.lookupCross });
          return;
        }
        const chapBtn = e.target.closest('[data-lookup-chapter]');
        if (chapBtn) {
          activeChapter = chapBtn.dataset.lookupChapter || null;
          loadLookupData().then(data => renderSearchResults(data, body.querySelector('#kit-lookup-results-region')));
          return;
        }
        const moreBtn = e.target.closest('[data-lookup-more]');
        if (moreBtn) {
          showAllHits = true;
          loadLookupData().then(data => renderSearchResults(data, body.querySelector('#kit-lookup-results-region')));
          return;
        }
        const routeLink = e.target.closest('[data-lookup-route]');
        if (routeLink && navigateRoute(routeLink.getAttribute('href'))) {
          e.preventDefault();
        }
      });

      document.addEventListener('click', e => {
        const termBtn = e.target.closest?.('.kit-term[data-lookup-slug]');
        if (termBtn) {
          e.preventDefault();
          hide();
          openLookup(termBtn.dataset.lookupSlug, termBtn, e.pointerType === 'touch');
        }
      });

      document.addEventListener('keydown', e => {
        if (dialog.open) {
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            closeLookup();
            return;
          }
          if (e.key !== 'Tab') e.stopPropagation();
          return;
        }
        if (e.key === '?' && !e.ctrlKey && !e.altKey && !e.metaKey && !e.repeat && !e.isComposing) {
          if (e.target?.closest?.('input,textarea,select,[contenteditable=""],[contenteditable="true"]')) return;
          e.preventDefault();
          openLookup('search', document.activeElement, false);
        }
      }, true);

      state.onChange(renderLookup);
      if (state.get('lookup')) renderLookup();
    }
    initLookup();
    const queueTerms = () => { clearTimeout(termTimer); termTimer = setTimeout(defineTerms, 80); };
    document.addEventListener('toggle', queueTerms, true);
    scan(document.body);
    queueTerms();
    new MutationObserver(records => {
      if (records.some(record => record.type === 'childList')) queueTerms();
      for (const record of records) {
        if (record.type === 'attributes') enhance(record.target, record.attributeName);
        else for (const node of record.addedNodes) if (node.nodeType === 1) scan(node);
      }
      if (owner && !owner.isConnected) hide();
    }).observe(document.body, {childList: true, subtree: true, attributes: true, attributeFilter: ['data-fact','data-fig','data-src','data-tip','data-tip-html','data-test']});
  }, {once: true});
})();
