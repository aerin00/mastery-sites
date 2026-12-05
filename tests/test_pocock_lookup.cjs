'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SITE_DIR = path.resolve(__dirname, '..', 'claude', 'pocock-skills-workflow');
const Lookup = require(path.join(SITE_DIR, 'assets', 'lookup.js'));

test('inventory has 35 unique entries across 6 chapters with valid metadata', () => {
  assert.equal(Lookup.CHAPTERS.length, 6);
  assert.equal(Lookup.ENTRIES.length, 35);
  const slugs = new Set(Lookup.ENTRIES.map(e => e.slug));
  assert.equal(slugs.size, 35);

  const chapterIds = new Set(Lookup.CHAPTERS.map(c => c.id));
  for (const entry of Lookup.ENTRIES) {
    assert.ok(chapterIds.has(entry.chapterId), `invalid chapterId on ${entry.slug}`);
    assert.ok(entry.term && entry.source && entry.shortMeaning && entry.body, `missing core fields on ${entry.slug}`);
    assert.ok(entry.primaryAction, `missing primaryAction on ${entry.slug}`);
    assert.ok(['copy', 'route'].includes(entry.primaryAction.kind), `invalid action kind on ${entry.slug}`);
    if (entry.primaryAction.kind === 'copy') {
      assert.ok(entry.primaryAction.text.length > 5, `empty copy text on ${entry.slug}`);
      assert.ok(['card', 'illustrative'].includes(entry.primaryAction.textOrigin), `missing textOrigin on ${entry.slug}`);
    } else {
      const targetFile = entry.primaryAction.href.split('#')[0];
      assert.ok(fs.existsSync(path.join(SITE_DIR, targetFile)), `missing target file ${targetFile} for ${entry.slug}`);
    }
    if (entry.mattLink) {
      const targetFile = entry.mattLink.href.split('#')[0];
      assert.ok(fs.existsSync(path.join(SITE_DIR, targetFile)), `missing mattLink file ${targetFile} for ${entry.slug}`);
    }
    if (entry.promptPair) {
      assert.ok(entry.promptPair.bad && entry.promptPair.good && entry.promptPair.source);
      assert.ok(['card', 'illustrative'].includes(entry.promptPair.origin));
    }
    if (entry.diagram) {
      assert.ok(Lookup.DIAGRAMS[entry.diagram], `missing diagram ${entry.diagram} for ${entry.slug}`);
    }
  }
});

test('all 4 opening suggestions, 7 kit-term mappings, and 5 Harness diagrams resolve', () => {
  assert.equal(Lookup.SUGGESTIONS.length, 4);
  for (const s of Lookup.SUGGESTIONS) {
    assert.ok(Lookup.getEntry(s.slug), `suggestion slug missing: ${s.slug}`);
    const top = Lookup.search(s.query)[0];
    assert.equal(top && top.slug, s.slug, `suggestion query "${s.query}" should rank ${s.slug} first`);
  }

  const termKeys = ['worktree', 'subagent', 'seam', 'monorepo', 'adr', 'two-way door', 'blast radius'];
  for (const key of termKeys) {
    const slug = Lookup.TERM_TO_SLUG[key];
    assert.ok(slug && Lookup.getEntry(slug), `missing term mapping for ${key}`);
  }

  const diagramIds = Object.keys(Lookup.DIAGRAMS);
  assert.equal(diagramIds.length, 5);
  const attached = new Set(Lookup.ENTRIES.map(e => e.diagram).filter(Boolean));
  for (const id of diagramIds) {
    assert.ok(attached.has(id), `diagram ${id} is not attached to any entry`);
    assert.ok(Lookup.DIAGRAMS[id].svg.includes('<svg'), `diagram ${id} missing svg`);
  }
});

test('all 30 builder phrases and core technical queries rank expected entries first', () => {
  const cases = [
    ['new app idea', 'new-idea'],
    ['too big', 'new-idea'],
    ['where do i start', 'new-idea'],
    ['keep it simple', 'new-idea'],
    ['just one feature', 'vague-prompt'],
    ['fact check', 'verify-sources'],
    ['cite sources', 'verify-sources'],
    ['making things up', 'verify-sources'],
    ['hallucinating', 'verify-sources'],
    ['remember my rules', 'instruction-file-precedence'],
    ['keep track across chats', 'fresh-session-handoff'],
    ['move to another chat', 'fresh-session-handoff'],
    ['looks ugly', 'ui-polish'],
    ['too cluttered', 'ui-polish'],
    ['blank screen', 'empty-state'],
    ['confusing buttons', 'information-scent'],
    ['hard to read', 'ui-polish'],
    ['talk in plain english', 'agent-stalled'],
    ['too technical', 'agent-stalled'],
    ['stopped halfway', 'agent-stalled'],
    ['keeps asking me', 'agent-stalled'],
    ['changed too many files', 'drive-by-cleanup'],
    ['going in circles', 'context-rot'],
    ['hit my limit', 'context-window'],
    ['costing too much', 'plan-allowance-vs-paid-credits'],
    ['is it actually fixed', 'negative-control'],
    ['how do i test this', 'regression-test'],
    ['safe to publish', 'code-review-loop'],
    ['can i undo this', 'two-way-door'],
    ['ready to deploy', 'code-review-loop'],
    ['new idea', 'new-idea'],
    ['how do i start a new idea', 'new-idea'],
    ['coming back to an old project', 'returning-to-project'],
    ['old project', 'returning-to-project'],
    ['been away', 'returning-to-project'],
    ['get up to speed', 'returning-to-project'],
    ['forgot where i left off', 'returning-to-project'],
    ['how do i start it up again', 'returning-to-project'],
    ['fix a bug', 'stubborn-bug'],
    ['make it look clean', 'ui-polish'],
    ['better prompt', 'vague-prompt'],
    ['review', 'code-review-loop'],
    ['stuck', 'agent-stalled'],
    ['forgets', 'context-rot'],
    ['forgets an old correction', 'context-rot'],
    ['always passes', 'tautological-check'],
    ['zero tests ran', 'vacuously-true'],
    ['touched unrelated files', 'drive-by-cleanup'],
    ['permission denied', 'os-sandbox'],
    ['charged extra', 'plan-allowance-vs-paid-credits'],
    ['AGENTS.md', 'instruction-file-precedence'],
    ['idempotency', 'idempotent'],
    ['worktree', 'git-worktree']
  ];
  for (const [query, expected] of cases) {
    const results = Lookup.search(query);
    assert.ok(results.length > 0, `expected results for "${query}"`);
    assert.equal(results[0].slug, expected, `query "${query}" returned ${results[0].slug} instead of ${expected}`);
  }
  assert.deepEqual(Lookup.search('zxq-unmatched-symptom'), []);
});

test('parseProse links only first occurrence, blocks self-links, and softens unknown slugs', () => {
  const parts = Lookup.parseProse(
    'See [[seam|a seam]], then [[seam|another seam]], [[context-rot|self]], and [[missing-slug|plain]].',
    'context-rot'
  );
  const links = parts.filter(p => p.kind === 'link');
  assert.equal(links.length, 1);
  assert.equal(links[0].slug, 'seam');
  assert.equal(links[0].label, 'a seam');
  const fullText = parts.map(p => (p.kind === 'link' ? p.label : p.text)).join('');
  assert.equal(fullText, 'See a seam, then another seam, self, and plain.');
});

test('pomodoro.html real tickPomo stays silent past 60s overdue and aligns COMPLETED/Next labels', () => {
  const html = fs.readFileSync(path.join(SITE_DIR, 'pomodoro.html'), 'utf8');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  const mainScript = scripts.find(s => s.includes('function tickPomo()'));
  assert.ok(mainScript, 'could not locate inline timer script in pomodoro.html');

  const elements = {
    pomoTime: { textContent: '' },
    pomoState: { textContent: '' },
    pomoArc: { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } },
    pomoStart: { textContent: '', onclick: null },
    pomoReset: { onclick: null },
    pomoFast: { classList: { toggle() {} }, onclick: null }
  };

  let fakeNow = 1_700_000_000_000;
  let chimeCalls = 0;
  let queuedRaf = null;

  class FakeDate extends Date {
    static now() { return fakeNow; }
  }

  const sandbox = {
    Date: FakeDate,
    Math,
    String,
    Object,
    Array,
    document: { getElementById: id => elements[id] || null },
    window: {
      AudioContext: function () {
        chimeCalls += 1;
        return {
          currentTime: 0,
          destination: {},
          createOscillator: () => ({
            type: '',
            frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
            connect() {},
            start() {},
            stop() {}
          }),
          createGain: () => ({
            gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
            connect() {}
          })
        };
      }
    },
    requestAnimationFrame: fn => { queuedRaf = fn; return 1; },
    cancelAnimationFrame: () => { queuedRaf = null; }
  };

  vm.runInNewContext(mainScript + '\nthis.__pomo = pomo;', sandbox);

  function runScenario(overdueMs) {
    chimeCalls = 0;
    queuedRaf = null;
    fakeNow = 1_700_000_000_000;
    sandbox.bindPomo();
    elements.pomoReset.onclick();
    elements.pomoStart.onclick();
    fakeNow = sandbox.__pomo.endsAt + overdueMs;
    assert.ok(typeof queuedRaf === 'function', 'expected scheduled animation frame');
    queuedRaf();
    return {
      status: sandbox.__pomo.status,
      timeText: elements.pomoTime.textContent,
      stateText: elements.pomoState.textContent,
      buttonText: elements.pomoStart.textContent,
      chimeCalls
    };
  }

  const onTime = runScenario(0);
  assert.equal(onTime.status, 'completed');
  assert.equal(onTime.timeText, '00:00');
  assert.equal(onTime.stateText, 'COMPLETED · CLICK NEXT');
  assert.equal(onTime.buttonText, 'Next');
  assert.equal(onTime.chimeCalls, 1);

  assert.equal(runScenario(60_000).chimeCalls, 1, 'exact 60s cutoff should still chime');
  assert.equal(runScenario(60_001).chimeCalls, 0, '60s + 1ms overdue must stay silent');
  assert.equal(runScenario(3 * 3_600_000).chimeCalls, 0, '3 hours late must stay silent');
});
