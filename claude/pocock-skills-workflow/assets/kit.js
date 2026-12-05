(() => {
  'use strict';

  const root = document.documentElement;
  const themeKey = 'pocock-atlas-theme';
  const factsURL = new URL('facts.json', document.currentScript.src);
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

  window.Kit = {state, facts, copy, ladder};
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
      if (target(e)) show(target(e));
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
    // Plain-word definitions for terms the pages cannot avoid. One visible use of each term carries a tooltip.
    const TERMS = [
      ['worktree', /\bworktrees?\b/i, 'Worktree: a second copy of the project folder on its own branch, so agents working side by side do not overwrite each other\'s files. Clashes can still appear when the branches are merged.'],
      ['subagent', /\bsubagents?\b/i, 'Subagent: a helper agent that starts with an empty chat, does one job and reports back.'],
      ['seam', /\bseams?\b/i, 'Seam: the public boundary where a test can drive a piece of code without reaching inside it.'],
      ['monorepo', /\bmonorepos?\b/i, 'Monorepo: one repository that holds several packages or apps.'],
      ['adr', /\bADRs?\b/, 'ADR (architecture decision record): a short note on one hard-to-undo decision and why it was made.'],
      ['two-way door', /\btwo-way door\b/i, 'Two-way door: a change that is cheap to reverse. A one-way door is not.'],
      ['blast radius', /\bblast radius\b/i, 'Blast radius: what could break if the change is wrong.']
    ];
    const termSkip = 'script,style,svg,pre,code,button,a,summary,select,textarea,input,h1,nav,header,[data-tip],[data-tip-html],[data-copy],[data-test="prompt"],.kit-tooltip';
    const shown = el => {
      for (let d = el.closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) if (!d.open) return false;
      return el.checkVisibility ? el.checkVisibility({visibilityProperty: true}) : el.getClientRects().length > 0;
    };
    let termTimer;
    function defineTerms() {
      const scopes = [document.querySelector('main') || document.body, ...document.querySelectorAll('dialog[open]')];
      for (const scope of scopes) for (const [key, pattern, definition] of TERMS) {
        if ([...scope.querySelectorAll('.kit-term[data-term="' + key + '"]')].some(shown)) continue;
        const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {acceptNode: node =>
          pattern.test(node.data) && node.parentElement && !node.parentElement.closest(termSkip) && shown(node.parentElement)
            ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT});
        const node = walker.nextNode();
        if (!node) continue;
        const match = node.data.match(pattern);
        const word = node.splitText(match.index);
        word.splitText(match[0].length);
        const span = document.createElement('span');
        span.className = 'kit-term';
        span.dataset.term = key;
        span.dataset.tip = definition;
        word.replaceWith(span);
        span.append(word);
      }
    }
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
