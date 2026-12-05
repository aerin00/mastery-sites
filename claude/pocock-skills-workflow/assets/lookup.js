(function (root) {
  'use strict';

  const CHAPTERS = [
    {
      id: 'start',
      number: '01',
      title: 'Start & shape work',
      summary: 'New ideas, foggy scope, sharper prompts, and UI polish.'
    },
    {
      id: 'context',
      number: '02',
      title: 'Pack the context',
      summary: 'Keep the facts, decisions, and handoff notes a chat needs.'
    },
    {
      id: 'harness',
      number: '03',
      title: 'Equip the session',
      summary: 'See how instruction files, tools, worktrees, and seams work.'
    },
    {
      id: 'failures',
      number: '04',
      title: 'Unblock a bad run',
      summary: 'Stalled replies, bugs, unrelated edits, and false-green tests.'
    },
    {
      id: 'verification',
      number: '05',
      title: 'Check & review',
      summary: 'Code review discipline, regression tests, and merge danger.'
    },
    {
      id: 'models',
      number: '06',
      title: 'Models & parallel work',
      summary: 'Effort, speed, billing meters, subagents, and thin slices.'
    }
  ];

  const SUGGESTIONS = [
    { label: 'Starting a new idea', query: 'new idea', slug: 'new-idea' },
    { label: 'Fact-check & cite sources', query: 'fact check', slug: 'verify-sources' },
    { label: 'Fix ugly AI UI', query: 'ugly ui', slug: 'ui-polish' },
    { label: 'Agent forgets or drifts', query: 'forgets', slug: 'context-rot' }
  ];

  const FALLBACK_CHIPS = [
    { label: 'Starting a new idea', slug: 'new-idea' },
    { label: 'Debugging a bug', slug: 'stubborn-bug' },
    { label: 'Agent stopped or confusing', slug: 'agent-stalled' }
  ];

  const TERM_TO_SLUG = {
    worktree: 'git-worktree',
    subagent: 'subagent',
    seam: 'seam',
    monorepo: 'monorepo',
    adr: 'adr',
    'two-way door': 'two-way-door',
    'blast radius': 'blast-radius'
  };

  const DIAGRAMS = {
    'harness-layers': {
      title: 'Three layers of engineering',
      source: 'Harness Engineering · card 1/5',
      caption: 'The model is the brain. The harness is everything wrapped around it.',
      unverified: 'The original card notes an unverified claim that an OpenAI team shipped a product in five months with no hand-written code.',
      svg: `<svg viewBox="0 0 380 154" role="img" aria-label="Nested boxes: Harness engineering around Context engineering around Prompt engineering around the model.">
        <rect x="6" y="6" width="368" height="142" rx="10" fill="var(--surface-code)" stroke="var(--reset)" stroke-width="1.8"/>
        <text x="18" y="27" fill="var(--reset)" font-size="12" font-weight="700" font-family="var(--font-sans)">Harness engineering</text>
        <text x="148" y="27" fill="var(--ink-2)" font-size="11" font-family="var(--font-sans)">tools, loop, permissions, checks</text>
        <rect x="18" y="38" width="344" height="98" rx="8" fill="var(--surface)" stroke="var(--hairline-strong)" stroke-width="1.4"/>
        <text x="30" y="58" fill="var(--ink)" font-size="12" font-weight="600" font-family="var(--font-sans)">Context engineering</text>
        <text x="160" y="58" fill="var(--ink-2)" font-size="11" font-family="var(--font-sans)">what the model sees each step</text>
        <rect x="30" y="69" width="320" height="55" rx="7" fill="var(--surface-recessed)" stroke="var(--hairline-strong)" stroke-width="1.2"/>
        <text x="42" y="92" fill="var(--ink)" font-size="12" font-weight="600" font-family="var(--font-sans)">Prompt engineering</text>
        <text x="42" y="109" fill="var(--ink-2)" font-size="11" font-family="var(--font-sans)">one clear instruction</text>
        <rect x="242" y="81" width="96" height="31" rx="6" fill="var(--spine)"/>
        <text x="290" y="101" text-anchor="middle" fill="var(--bg)" font-size="12" font-weight="600" font-family="var(--font-sans)">The model</text>
      </svg>`
    },
    'agents-map': {
      title: 'AGENTS.md is a map, not a manual',
      source: 'Harness Engineering · card 2/5',
      caption: 'Keep the always-loaded file short and point to deeper files opened only when needed.',
      unverified: 'The original card notes an unverified claim that OpenAI kept AGENTS.md to about 100 lines.',
      svg: `<svg viewBox="0 0 380 144" role="img" aria-label="AGENTS.md pointing to four smaller docs opened only when the task needs them.">
        <rect x="8" y="24" width="128" height="96" rx="8" fill="var(--surface-code)" stroke="var(--reset)" stroke-width="1.6"/>
        <text x="20" y="46" fill="var(--reset)" font-size="12" font-weight="700" font-family="var(--font-mono)">AGENTS.md</text>
        <text x="20" y="66" fill="var(--ink-2)" font-size="11" font-family="var(--font-sans)">Short pointers:</text>
        <text x="20" y="83" fill="var(--ink-2)" font-size="11" font-family="var(--font-sans)">• where docs live</text>
        <text x="20" y="99" fill="var(--ink-2)" font-size="11" font-family="var(--font-sans)">• how to run checks</text>
        <path d="M136 72 L176 26 M136 72 L176 58 M136 72 L176 90 M136 72 L176 120" stroke="var(--spine)" stroke-width="1.6" fill="none"/>
        <rect x="178" y="12" width="194" height="24" rx="5" fill="var(--surface)" stroke="var(--hairline-strong)"/>
        <text x="188" y="28" fill="var(--ink)" font-size="11" font-family="var(--font-mono)">docs/agents/*.md</text>
        <rect x="178" y="44" width="194" height="24" rx="5" fill="var(--surface)" stroke="var(--hairline-strong)"/>
        <text x="188" y="60" fill="var(--ink)" font-size="11" font-family="var(--font-mono)">GLOSSARY.md · docs/adr/</text>
        <rect x="178" y="76" width="194" height="24" rx="5" fill="var(--surface)" stroke="var(--hairline-strong)"/>
        <text x="188" y="92" fill="var(--ink)" font-size="11" font-family="var(--font-mono)">CODING_STANDARDS.md</text>
        <rect x="178" y="108" width="194" height="24" rx="5" fill="var(--surface)" stroke="var(--hairline-strong)"/>
        <text x="188" y="124" fill="var(--ink)" font-size="11" font-family="var(--font-mono)">skills/.../SKILL.md</text>
      </svg>`
    },
    'tool-permissions': {
      title: 'Permissions set the blast radius',
      source: 'Harness Engineering · card 3/5',
      caption: 'Allow safe reads freely, pause for a human on risky actions, and block secrets.',
      svg: `<svg viewBox="0 0 380 108" role="img" aria-label="Three permission tiers: Always allowed, Ask a human first, and Never.">
        <rect x="6" y="10" width="116" height="88" rx="8" fill="var(--surface)" stroke="var(--good)" stroke-width="1.6"/>
        <text x="16" y="31" fill="var(--good)" font-size="11" font-weight="700" font-family="var(--font-sans)">Always allowed</text>
        <text x="16" y="53" fill="var(--ink-2)" font-size="11" font-family="var(--font-sans)">Read &amp; search files</text>
        <text x="16" y="71" fill="var(--ink-2)" font-size="11" font-family="var(--font-sans)">Run tests &amp; linters</text>
        <rect x="132" y="10" width="116" height="88" rx="8" fill="var(--surface-code)" stroke="var(--reset)" stroke-width="1.6"/>
        <text x="142" y="31" fill="var(--reset)" font-size="11" font-weight="700" font-family="var(--font-sans)">Ask human first</text>
        <text x="142" y="53" fill="var(--ink-2)" font-size="11" font-family="var(--font-sans)">Push, deploy, install</text>
        <text x="142" y="71" fill="var(--ink-2)" font-size="11" font-family="var(--font-sans)">Send mail, spend $</text>
        <rect x="258" y="10" width="116" height="88" rx="8" fill="var(--surface)" stroke="var(--bad)" stroke-width="1.6"/>
        <text x="268" y="31" fill="var(--bad)" font-size="11" font-weight="700" font-family="var(--font-sans)">Never</text>
        <text x="268" y="53" fill="var(--ink-2)" font-size="11" font-family="var(--font-sans)">Touch prod data</text>
        <text x="268" y="71" fill="var(--ink-2)" font-size="11" font-family="var(--font-sans)">Read raw secrets</text>
      </svg>`
    },
    'guides-sensors': {
      title: 'Guides before, sensors after',
      source: 'Harness Engineering · card 4/5',
      caption: 'Guides steer the agent before edits; automated sensors catch mistakes right after.',
      svg: `<svg viewBox="0 0 380 116" role="img" aria-label="Loop diagram: Guides before, Agent acts, Sensors after, failures loop back to Agent, passing reaches Done.">
        <rect x="6" y="18" width="90" height="46" rx="7" fill="var(--surface)" stroke="var(--hairline-strong)" stroke-width="1.4"/>
        <text x="51" y="38" text-anchor="middle" fill="var(--ink)" font-size="11" font-weight="700" font-family="var(--font-sans)">Guides</text>
        <text x="51" y="54" text-anchor="middle" fill="var(--ink-2)" font-size="10" font-family="var(--font-sans)">rules, examples</text>
        <path d="M96 41 H116" stroke="var(--spine)" stroke-width="1.8" fill="none"/>
        <rect x="118" y="18" width="88" height="46" rx="7" fill="var(--spine)"/>
        <text x="162" y="38" text-anchor="middle" fill="var(--bg)" font-size="11" font-weight="700" font-family="var(--font-sans)">Agent acts</text>
        <text x="162" y="54" text-anchor="middle" fill="var(--bg)" font-size="10" font-family="var(--font-sans)">edits &amp; runs</text>
        <path d="M206 41 H226" stroke="var(--spine)" stroke-width="1.8" fill="none"/>
        <rect x="228" y="18" width="88" height="46" rx="7" fill="var(--surface)" stroke="var(--hairline-strong)" stroke-width="1.4"/>
        <text x="272" y="38" text-anchor="middle" fill="var(--ink)" font-size="11" font-weight="700" font-family="var(--font-sans)">Sensors</text>
        <text x="272" y="54" text-anchor="middle" fill="var(--ink-2)" font-size="10" font-family="var(--font-sans)">tests, lint</text>
        <path d="M316 41 H332" stroke="var(--spine)" stroke-width="1.8" fill="none"/>
        <rect x="334" y="24" width="40" height="34" rx="7" fill="var(--good-bg)" stroke="var(--good)" stroke-width="1.4"/>
        <text x="354" y="45" text-anchor="middle" fill="var(--good)" font-size="11" font-weight="700" font-family="var(--font-sans)">Done</text>
        <path d="M272 64 V88 H162 V68" stroke="var(--reset)" stroke-width="1.8" fill="none"/>
        <path d="M157 73 L162 66 L167 73" stroke="var(--reset)" stroke-width="1.8" fill="none"/>
        <text x="217" y="104" text-anchor="middle" fill="var(--reset)" font-size="11" font-family="var(--font-sans)">failures feed back to the agent</text>
      </svg>`
    },
    'shift-notes': {
      title: 'Leave notes for the next shift',
      source: 'Harness Engineering · card 5/5',
      caption: 'Every fresh window starts blank. Keep progress, git commits, and failing-first checklists on disk.',
      unverified: 'The original card notes an unverified claim that Anthropic’s example app tracked over 200 features in a JSON checklist.',
      svg: `<svg viewBox="0 0 380 108" role="img" aria-label="Session 1 writes notes, commits, and checklist on disk across a fresh-window boundary for Session 2 to read and verify.">
        <rect x="6" y="16" width="156" height="76" rx="8" fill="var(--surface)" stroke="var(--hairline-strong)" stroke-width="1.4"/>
        <text x="18" y="36" fill="var(--ink)" font-size="11" font-weight="700" font-family="var(--font-sans)">Session 1 · Leave notes</text>
        <text x="18" y="55" fill="var(--ink-2)" font-size="10.5" font-family="var(--font-sans)">• progress + git commit</text>
        <text x="18" y="72" fill="var(--ink-2)" font-size="10.5" font-family="var(--font-sans)">• checklist (starts failing)</text>
        <path d="M190 12 V96" stroke="var(--reset)" stroke-width="2" stroke-dasharray="4 4"/>
        <text x="190" y="105" text-anchor="middle" fill="var(--reset)" font-size="10" font-family="var(--font-mono)">fresh chat</text>
        <rect x="218" y="16" width="156" height="76" rx="8" fill="var(--surface-code)" stroke="var(--spine)" stroke-width="1.6"/>
        <text x="230" y="36" fill="var(--spine)" font-size="11" font-weight="700" font-family="var(--font-sans)">Session 2 · Resume</text>
        <text x="230" y="55" fill="var(--ink-2)" font-size="10.5" font-family="var(--font-sans)">• read notes &amp; git log</text>
        <text x="230" y="72" fill="var(--ink-2)" font-size="10.5" font-family="var(--font-sans)">• test &amp; finish one slice</text>
      </svg>`
    }
  };

  const ENTRIES = [
    // 01 · Start & shape work (6)
    {
      slug: 'new-idea',
      chapterId: 'start',
      term: 'Starting a new idea',
      plainLabel: 'Pick the right first command before writing code',
      source: 'Matt v1.3.2 · workflow guide',
      shortMeaning: 'No project folder yet? Start with /grill-me. Clear feature in a repo? Start with /grill-with-docs. Too big for one chat? Start with /wayfinder.',
      body: 'Do not ask an agent to build the whole app from a rough sentence. Shape the smallest working [[tracer-bullet|tracer bullet]] and agree on [[acceptance-criteria|acceptance criteria]] first. If the job fits in one chat, run `/implement` right after grilling; otherwise write a spec and tickets, clear the chat, and build fresh.',
      promptPair: {
        bad: 'build the full app',
        good: 'build the smallest version that tests one assumption: will people pay for this?',
        origin: 'card',
        source: 'coding-vocab · useful-features/HYtws3wbEAA32vJ.png'
      },
      aliases: ['new idea', 'brand new idea', 'new app idea', 'start a feature', 'new project', 'build something', 'where to start', 'where do i start', 'foggy idea', 'too big', 'no repo', 'mvp', 'keep it simple', '/grill-me', '/grill-with-docs', '/wayfinder'],
      symptoms: ['i have a new idea', 'starting from scratch', 'too big for one chat', 'where do i begin', 'where do i start', 'new feature', 'new app', 'new app idea', 'keep it simple'],
      mattLink: { label: 'Matt v1.3.2 · Compare No repo, Small job, and Foggy idea in Paths', href: 'paths.html#group=shaping' },
      primaryAction: {
        kind: 'route',
        label: 'Build a New Feature prompt in Composer',
        href: 'composer.html#situation=feature'
      }
    },
    {
      slug: 'returning-to-project',
      chapterId: 'start',
      term: 'Coming back to an old project',
      plainLabel: 'Sync, catch up, run checks, and fix drift before building',
      source: 'Site’s suggested route + Harness 5/5',
      shortMeaning: 'Follow four steps in order before adding anything new: pull latest updates, read recent commits and rules, run the existing checks, and fix broken tests or drift first.',
      body: 'Every fresh chat starts with amnesia—and after weeks away, so do you. Pull remote updates, read `AGENTS.md` and recent history, and verify existing checks pass before editing. If something fails, run `/diagnosing-bugs` to lock in a [[regression-test|regression test]]. Once everything is green, clear the cleanup chat (see [[fresh-session-handoff|fresh-session notes]]) and plan the next change.',
      promptPair: {
        bad: 'let’s add a new feature to this project I haven’t touched in months',
        good: 'before changing any files: check git status and recent commits, read AGENTS.md, run the existing checks, and report anything broken or out of date',
        origin: 'illustrative',
        source: 'Site’s suggested route · Harness 5/5'
      },
      diagram: 'shift-notes',
      aliases: ['coming back', 'old project', 'returning', 'return to project', 'been away', 'months away', 'get up to speed', 'catch up', 'reentry', 'restart project', 'resume project', 'pick up where i left off'],
      symptoms: ['coming back to an old project', 'came back after months', 'havent touched in months', 'how do i start it up again', 'get back up to speed', 'forgot where i left off', 'returning after time away'],
      mattLink: { label: 'Matt v1.3.2 · Watch an existing-repo rescue in Legacy', href: 'legacy.html#step=0' },
      primaryAction: {
        kind: 'copy',
        label: 'Copy restart & catch-up prompt',
        text: 'Before changing any files: check git status and recent commits, read AGENTS.md and any status notes, run the existing checks, and report anything broken or out of date before we plan new work.',
        textOrigin: 'illustrative'
      }
    },
    {
      slug: 'vague-prompt',
      chapterId: 'start',
      term: 'Sharpening a vague prompt',
      plainLabel: 'Tell the agent who it is for, what counts as done, and what to skip',
      source: 'coding-vocab · useful-features',
      shortMeaning: 'Replace broad wishes (“add reports”) with who needs it, what done looks like, and what stays out of scope.',
      body: 'With coding agents, every extra feature is one prompt away, so vague requests invite bloat. Pair a plain user story with [[acceptance-criteria|acceptance criteria]] and explicitly cut extras that do not serve the main job.',
      promptPair: {
        bad: 'add a reports feature',
        good: 'as a freelancer, I want a monthly income summary, so I can file taxes',
        origin: 'card',
        source: 'coding-vocab · useful-features/HYtwqAyagAAjh6b.png'
      },
      aliases: ['vague prompt', 'better prompt', 'prompt', 'prompting', 'user story', 'requirements', 'scope', 'feature creep', 'write a spec', 'just one feature'],
      symptoms: ['agent builds the wrong thing', 'how to prompt', 'rewrite prompt', 'too many features', 'prompt is too vague', 'just one feature'],
      mattLink: { label: 'Matt v1.3.2 · /grill-with-docs interviews out vague scope', href: 'index.html#skill=grill-with-docs' },
      primaryAction: {
        kind: 'copy',
        label: 'Copy sharper prompt template',
        text: 'As a <user>, I want <one specific outcome>, so I can <reason>. Acceptance criteria: <exact pass/fail cases>. Leave everything else out of this change.',
        textOrigin: 'illustrative'
      }
    },
    {
      slug: 'ui-polish',
      chapterId: 'start',
      term: 'Fixing ugly AI UI',
      plainLabel: 'Replace “make it look clean” with specific layout rules',
      source: 'coding-vocab · stop-ugly-ui',
      shortMeaning: 'AI gives every element equal weight and spreads color everywhere unless you specify hierarchy, spacing, and restraint.',
      body: 'Instead of asking for a “modern” or “clean” screen, name one visual rule at a time: one headline and one primary button, generous whitespace, a single accent color for actions, and a helpful [[empty-state|empty state]] with clear [[information-scent|button labels]].',
      promptPair: {
        bad: 'make it look clean',
        good: 'one clear visual hierarchy: one headline, one primary button, everything else quieter',
        origin: 'card',
        source: 'coding-vocab · stop-ugly-ui/visual-hierarchy.png'
      },
      aliases: ['ugly ui', 'looks ugly', 'ui', 'design', 'layout', 'visual hierarchy', 'whitespace', 'spacing', 'styling', 'css', 'frontend', 'one accent color', 'restraint', 'contrast ratio', 'hard to read'],
      symptoms: ['make it look clean', 'make it look modern', 'looks ai-made', 'looks ugly', 'too cluttered', 'screen looks cluttered', 'too colorful', 'hard to read', 'low contrast'],
      mattLink: { label: 'Matt v1.3.2 · Compare layout options live with /prototype', href: 'index.html#skill=prototype' },
      primaryAction: {
        kind: 'copy',
        label: 'Copy prompt line',
        text: 'one clear visual hierarchy: one headline, one primary button, everything else quieter',
        textOrigin: 'card'
      }
    },
    {
      slug: 'acceptance-criteria',
      chapterId: 'start',
      term: 'Acceptance criteria',
      plainLabel: 'Exact conditions that count as done',
      source: 'coding-vocab · useful-features',
      shortMeaning: 'Concrete, testable conditions a feature must satisfy before anyone calls it finished.',
      body: 'Ask an agent for “working login” and it stops at the happy path. Naming the edge cases up front turns “done” into checks a [[regression-test|test]] can actually run.',
      promptPair: {
        bad: 'make login work',
        good: 'acceptance criteria: wrong password shows an error, 5 failures lock the account for 10 minutes',
        origin: 'card',
        source: 'coding-vocab · useful-features/HYtwqowa8AAa65p.png'
      },
      aliases: ['done criteria', 'definition of done', 'edge cases', 'checklist'],
      symptoms: ['stopped at happy path', 'agent says it works', 'vague ticket'],
      mattLink: { label: 'Matt v1.3.2 · /to-tickets slices verifiable work', href: 'index.html#skill=to-tickets' },
      primaryAction: {
        kind: 'copy',
        label: 'Copy prompt line',
        text: 'acceptance criteria: wrong password shows an error, 5 failures lock the account for 10 minutes',
        textOrigin: 'card'
      }
    },
    {
      slug: 'empty-state',
      chapterId: 'start',
      term: 'Empty state',
      plainLabel: 'What a screen shows before any data exists',
      source: 'coding-vocab · stop-ugly-ui',
      shortMeaning: 'The first-visit screen shown when a list, inbox, or dashboard has zero items yet.',
      body: 'Agents design the populated dashboard and forget that every new user meets the empty screen first. Explain what belongs here and offer one clear next action.',
      promptPair: {
        bad: 'build the dashboard',
        good: 'design the empty state: explain what goes here, plus one action to start',
        origin: 'card',
        source: 'coding-vocab · stop-ugly-ui/empty-state.png'
      },
      aliases: ['blank screen', 'zero data state', 'first visit screen', 'onboarding'],
      symptoms: ['blank white page', 'looks broken when empty', 'no data yet'],
      mattLink: { label: 'Matt v1.3.2 · Try layouts live with /prototype', href: 'index.html#skill=prototype' },
      primaryAction: {
        kind: 'copy',
        label: 'Copy prompt line',
        text: 'design the empty state: explain what goes here, plus one action to start',
        textOrigin: 'card'
      }
    },
    {
      slug: 'information-scent',
      chapterId: 'start',
      term: 'Information scent',
      plainLabel: 'How clearly a label promises what comes next',
      source: 'coding-vocab · poteto-words',
      shortMeaning: 'How strongly a link, heading, or button label signals the exact outcome a reader wants.',
      body: 'People click what looks closest to their goal, not what the author meant. “Returns & refunds” beats “Solutions,” and a completed timer saying “Click Next” matches its “Next” button instead of contradicting it.',
      promptPair: {
        bad: 'make the navigation and buttons clearer',
        good: 'give every link and button strong information scent: name the exact destination or action that happens on click',
        origin: 'illustrative',
        source: 'Adapted from coding-vocab · poteto-words/information-scent.png'
      },
      aliases: ['vague labels', 'button wording', 'confusing buttons', 'navigation clarity', 'confusing menu', 'labels'],
      symptoms: ['users click wrong button', 'confusing buttons', 'vague menu labels', 'label does not match button'],
      mattLink: { label: 'Working example · Pomodoro timer controls', href: 'pomodoro.html#step=7' },
      primaryAction: {
        kind: 'copy',
        label: 'Copy prompt line',
        text: 'Give every link, status line, and button strong information scent: name the exact destination or action that happens on click.',
        textOrigin: 'illustrative'
      }
    },

    // 02 · Pack the context (4)
    {
      slug: 'context-window',
      chapterId: 'context',
      term: 'Context window',
      plainLabel: 'What the model can see right now',
      source: 'Burn Room',
      shortMeaning: 'The total instructions, files, tool outputs, and chat history a model can use in one turn.',
      body: 'An error message you pasted an hour ago may no longer travel sharply with the prompt. Everything in the thread competes for space, which leads to [[context-rot|context rot]]. Save settled decisions on disk before starting a [[fresh-session-handoff|fresh session]].',
      aliases: ['window', 'context', 'smart zone', '150k', 'token limit', 'hit my limit', 'compaction', '/clear', '/compact'],
      symptoms: ['lost earlier message', 'chat too long', 'hit token limit', 'hit my limit', 'window full', 'when to clear'],
      mattLink: { label: 'Matt v1.3.2 · Context window hygiene on Atlas', href: 'index.html#hygiene=1' },
      primaryAction: {
        kind: 'route',
        label: 'Open context window hygiene',
        href: 'index.html#hygiene=1'
      }
    },
    {
      slug: 'context-rot',
      chapterId: 'context',
      term: 'Context rot',
      plainLabel: 'Long chat drowning out current facts',
      source: 'Burn Room',
      shortMeaning: 'Accumulated conversation makes the facts that still matter harder for the model to use.',
      body: 'You corrected the filename twice, yet the next edit still uses its old name. Old drafts sit beside the current one inside the [[context-window|context window]]. At a stopping point, check whether to carry on, clear, or open a [[fresh-session-handoff|fresh session]].',
      aliases: ['rot', 'drift', 'stale context', 'long chat', 'going in circles'],
      symptoms: ['forgets', 'forgets an old correction', 'forgot', 'forgetting', 'keeps using old instructions', 'loses rules', 'old filename', 'agent forgets', 'going in circles', 'repeating the same mistake'],
      mattLink: { label: 'Matt v1.3.2 · Stopping-point ladder in Paths', href: 'paths.html#path=context-full' },
      primaryAction: {
        kind: 'route',
        label: 'Open Matt’s long-chat decision',
        href: 'paths.html#path=context-full'
      }
    },
    {
      slug: 'fresh-session-handoff',
      chapterId: 'context',
      term: 'Fresh-session handoff',
      plainLabel: 'Notes that survive a fresh chat',
      source: 'Burn Room',
      shortMeaning: 'A compact restart note lets a brand-new chat continue real work without re-guessing.',
      body: 'A fresh chat opens and starts diagnosing the bug you already fixed. Hand it the changed files, last verified check, open question, and next step. Use `/handoff` only when work moves to another tool, folder, colleague, or side task.',
      diagram: 'shift-notes',
      aliases: ['handoff', '/handoff', 'fresh chat', 'session amnesia', 'shift notes', 'features.json', 'baton', 'keep track across chats', 'move to another chat'],
      symptoms: ['amnesia', 'new chat repeats work', 'starts from scratch', 'moving to another tool', 'move to another chat', 'keep track across chats', 'remember across chats', 'switch tools'],
      mattLink: { label: 'Matt v1.3.2 · /handoff & stopping-point ladder', href: 'composer.html#situation=handoff' },
      primaryAction: {
        kind: 'route',
        label: 'Open /handoff in Composer',
        href: 'composer.html#situation=handoff'
      }
    },
    {
      slug: 'adr',
      chapterId: 'context',
      term: 'ADR',
      plainLabel: 'Architecture decision record',
      source: 'Site definition',
      shortMeaning: 'A short note saved in the repo explaining one hard-to-undo decision and why it was made.',
      body: 'Two weeks later an agent suggests reversing a choice because the chat that settled it is gone. Keeping one short note under `docs/adr/` gives every [[fresh-session-handoff|fresh session]] the reason without keeping the old chat open.',
      aliases: ['adrs', 'architecture decision record', 'decision record', 'docs/adr'],
      symptoms: ['why did we decide', 'reversing a decision', 'hard to undo'],
      mattLink: { label: 'Matt v1.3.2 · /grill-with-docs writes ADRs', href: 'index.html#skill=grill-with-docs' },
      primaryAction: {
        kind: 'route',
        label: 'View starter ADR in Composer',
        href: 'composer.html#file=adr'
      }
    },

    // 03 · Equip the session (7)
    {
      slug: 'agent-harness',
      chapterId: 'harness',
      term: 'Agent harness',
      plainLabel: 'Everything wrapped around the model',
      source: 'Burn Room',
      shortMeaning: 'The instructions, tools, loop, permissions, and checks surrounding the AI model.',
      body: 'The same model can shine in one workspace and flop in another. When a run goes wrong, check [[instruction-file-precedence|which instructions loaded]], what [[os-sandbox|permissions]] blocked it, and which check can catch the mistake permanently.',
      diagram: 'harness-layers',
      aliases: ['harness', 'harness engineering', 'claude code', 'codex', 'setup', 'setup repo', '/setup-matt-pocock-skills'],
      symptoms: ['same model worse results', 'can only suggest diffs', 'missing tools', 'set up a repo'],
      mattLink: { label: 'Matt v1.3.2 · /retro upgrades the harness', href: 'index.html#skill=retro' },
      primaryAction: {
        kind: 'route',
        label: 'See /retro on Atlas',
        href: 'index.html#skill=retro'
      }
    },
    {
      slug: 'instruction-file-precedence',
      chapterId: 'harness',
      term: 'Instruction file precedence',
      plainLabel: 'Which instruction files the tool loads first',
      source: 'Burn Room',
      shortMeaning: 'Each coding tool has rules for which AGENTS.md, CLAUDE.md, or GEMINI.md files apply.',
      body: 'A nested package uses a different test command, yet the agent keeps running the root one. Check which files the [[agent-harness|harness]] loads for that folder, and keep root files short pointers rather than bloated manuals.',
      diagram: 'agents-map',
      aliases: ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md', 'project instructions', 'precedence', 'ignored rules', 'remember my rules'],
      symptoms: ['ignores AGENTS.md', 'remember my rules', 'follow my rules', 'wrong test command', 'nested package', 'giant AGENTS.md'],
      mattLink: { label: 'Matt v1.3.2 · Lean AGENTS.md in Craft Lab', href: 'craft.html#case=agents' },
      primaryAction: {
        kind: 'route',
        label: 'Compare AGENTS.md in Craft Lab',
        href: 'craft.html#case=agents'
      }
    },
    {
      slug: 'git-worktree',
      chapterId: 'harness',
      term: 'Git worktree',
      plainLabel: 'A separate folder on its own branch',
      source: 'Burn Room',
      shortMeaning: 'A second working copy of the same repository on its own branch so parallel work stays isolated.',
      body: 'Two agents edit the same file at once and overwrite each other’s half-written changes. Giving each [[subagent|subagent]] its own worktree keeps edits apart until branches are merged and reviewed.',
      aliases: ['worktree', 'worktrees', 'parallel branch'],
      symptoms: ['overwrote my files', 'parallel agents clash', 'two agents same file'],
      mattLink: { label: 'Matt v1.3.2 · /implement-spec builds in worktrees', href: 'index.html#skill=implement-spec' },
      primaryAction: {
        kind: 'route',
        label: 'See /implement-spec on Atlas',
        href: 'index.html#skill=implement-spec'
      }
    },
    {
      slug: 'os-sandbox',
      chapterId: 'harness',
      term: 'OS sandbox',
      plainLabel: 'Operating-system fence around tool calls',
      source: 'Burn Room',
      shortMeaning: 'System-level limits controlling which folders, commands, or networks an agent tool can touch.',
      body: 'A file is readable but saving fails, or a command stops with permission denied. Inspect the writable folder list and exact error from the [[agent-harness|harness]]. A more confident prompt cannot expand an OS permission.',
      diagram: 'tool-permissions',
      aliases: ['sandbox', 'bwrap', 'permissions', 'writable dir'],
      symptoms: ['permission denied', 'cannot write file', 'read-only filesystem', 'blocked command', 'bwrap'],
      mattLink: { label: 'Matt v1.3.2 · /wizard scripts human-only steps', href: 'index.html#skill=wizard' },
      primaryAction: {
        kind: 'copy',
        label: 'Copy diagnosis prompt',
        text: 'Quote the exact tool error and writable directory before retrying; do not work around a sandbox permission boundary.',
        textOrigin: 'illustrative'
      }
    },
    {
      slug: 'monorepo',
      chapterId: 'harness',
      term: 'Monorepo',
      plainLabel: 'One repository holding several packages',
      source: 'Site definition',
      shortMeaning: 'A single Git repository that contains multiple apps or packages side by side.',
      body: 'In a monorepo, one word like “Account” can mean three different things across packages. Map one `GLOSSARY.md` per package through `GLOSSARY-MAP.md` so each session loads only the words it needs.',
      aliases: ['monorepos', 'multi-package', 'GLOSSARY-MAP.md'],
      symptoms: ['same word means different things', 'multiple packages', 'one repo many apps'],
      mattLink: { label: 'Matt v1.3.2 · Monorepo setup in Legacy', href: 'legacy.html#step=0' },
      primaryAction: {
        kind: 'route',
        label: 'See monorepo setup in Legacy',
        href: 'legacy.html#step=0'
      }
    },
    {
      slug: 'seam',
      chapterId: 'harness',
      term: 'Seam',
      plainLabel: 'A clean socket for tests',
      source: 'coding-vocab · prod-vocab',
      shortMeaning: 'A public boundary where you can swap one part—like a clock or payment client—for a test double.',
      body: 'Without seams, code calls live services directly and forces brittle tests that fake half the runtime. A narrow seam lets a [[deep-module|deep module]] be driven cleanly by a [[regression-test|regression test]].',
      promptPair: {
        bad: 'add tests for checkout',
        good: 'add a seam so the payment client can be swapped for a fake in tests',
        origin: 'card',
        source: 'coding-vocab · prod-vocab/HYoUS2zacAA-dWX.png'
      },
      aliases: ['seams', 'test boundary', 'injectable clock', 'fake dependency'],
      symptoms: ['cannot unit test', 'mocks 6 globals', 'calls real api in tests', 'untestable file'],
      mattLink: { label: 'Matt v1.3.2 · Seam extraction in Legacy', href: 'legacy.html#step=3' },
      primaryAction: {
        kind: 'copy',
        label: 'Copy prompt line',
        text: 'add a seam so the payment client can be swapped for a fake in tests',
        textOrigin: 'card'
      }
    },
    {
      slug: 'deep-module',
      chapterId: 'harness',
      term: 'Deep module',
      plainLabel: 'Small interface, heavy work hidden inside',
      source: 'coding-vocab · prod-vocab',
      shortMeaning: 'A module with one small, clear entry point that hides complicated logic behind it.',
      body: 'Agents often split work into twenty shallow wrappers you have to trace one by one. Asking for a deep module with a testable [[seam|seam]] keeps callers simple and rules enforced in one place.',
      promptPair: {
        bad: 'refactor this code',
        good: 'make this a deep module: one small public function, all the complexity inside',
        origin: 'card',
        source: 'coding-vocab · prod-vocab/HYoUR9xbQAEzY0k.png'
      },
      aliases: ['deep modules', 'shallow wrappers', 'narrow interface', 'refactor', 'architecture', 'clean up code', 'keep it simple'],
      symptoms: ['too many tiny files', 'brittle code', 'tangled module', 'shallow abstraction', 'hard to change'],
      mattLink: { label: 'Matt v1.3.2 · /codebase-design in Craft Lab', href: 'craft.html#case=modules' },
      primaryAction: {
        kind: 'copy',
        label: 'Copy prompt line',
        text: 'make this a deep module: one small public function, all the complexity inside',
        textOrigin: 'card'
      }
    },

    // 04 · Unblock a bad run (6)
    {
      slug: 'stubborn-bug',
      chapterId: 'failures',
      term: 'Debugging a stubborn bug',
      plainLabel: 'Get one failing command before editing code',
      source: 'Matt v1.3.2 · workflow guide',
      shortMeaning: 'Do not let an agent guess and patch—first build one command that reproduces the exact bug every time.',
      body: 'Shotgun fixes waste context and mask the real cause. Run `/diagnosing-bugs` to isolate a repeatable red check, verify it catches the bug via a [[negative-control|negative control]], fix it, and lock in a [[regression-test|regression test]] behind a clean [[seam|seam]].',
      aliases: ['bug', 'bugs', 'fix a bug', 'debug', 'debugging', 'crash', 'broken', 'flaky', 'error', '/diagnosing-bugs', '/triage'],
      symptoms: ['something is broken', 'not working', 'intermittent failure', 'agent keeps guessing', 'hard bug', 'going in circles'],
      mattLink: { label: 'Matt v1.3.2 · Watch a live bug rescue in Legacy', href: 'legacy.html#step=2' },
      primaryAction: {
        kind: 'route',
        label: 'Build a Stubborn Bug prompt in Composer',
        href: 'composer.html#situation=bug'
      }
    },
    {
      slug: 'agent-stalled',
      chapterId: 'failures',
      term: 'Agent stopped or reply is confusing',
      plainLabel: 'Check whether to nudge, decide yourself, or hit /wait-what',
      source: 'Burn Room + Matt v1.3.2',
      shortMeaning: 'If the reply makes no sense, type /wait-what. If the agent paused mid-checklist, check whether the open step is safe to continue or needs your approval.',
      body: 'An agent often ends a turn with “Would you like me to continue?” Safe local checks can resume by naming the exact unfinished item; risky actions like pushing, deleting, or deploying belong to you (check [[os-sandbox|permission tiers]]). Still unsure which skill fits? Ask `/ask-matt`.',
      aliases: ['stalled', 'stopped early', 'stopped halfway', 'stuck', 'confused', 'confusing', 'jargon', 'plain english', 'talk in plain english', 'too technical', 'keeps asking me', 'summary stall', '/wait-what', '/ask-matt', 'approval'],
      symptoms: ['would you like me to continue', 'stopped halfway', 'keeps asking me', 'talk in plain english', 'too technical', 'reply makes no sense', 'too dense', 'not sure what to do next', 'lost', 'push to main'],
      mattLink: { label: 'Matt v1.3.2 · Stuck or confusing route in Paths', href: 'paths.html#path=agent-confusing' },
      primaryAction: {
        kind: 'copy',
        label: 'Copy plain-English reset',
        text: '/wait-what Explain your last reply in plain English using our project terms, and name the single open step waiting on me.',
        textOrigin: 'illustrative'
      }
    },
    {
      slug: 'drive-by-cleanup',
      chapterId: 'failures',
      term: 'Drive-by cleanup',
      plainLabel: 'Unasked-for edits mixed into a fix',
      source: 'Burn Room',
      shortMeaning: 'Unrequested tidying gets mixed into a narrowly scoped change, making review harder.',
      body: 'A one-line fix arrives alongside renamed helpers in a dozen unrelated files. Reviewing behavior now means untangling two jobs. Keep the [[blast-radius|blast radius]] tight by naming allowed files before editing.',
      promptPair: {
        bad: 'fix the billing bug',
        good: 'keep the blast radius small: only touch the billing module',
        origin: 'card',
        source: 'coding-vocab · prod-vocab/HYoUYYuaQAAwWlZ.png'
      },
      aliases: ['scope creep', 'unrelated edits', 'extra changes', 'changed too many files'],
      symptoms: ['touched unrelated files', 'changed too many files', 'edited too many files', 'refactored everything', '40 files changed', 'noisy diff'],
      mattLink: { label: 'Matt v1.3.2 · /pr names Merge Danger', href: 'index.html#skill=pr' },
      primaryAction: {
        kind: 'copy',
        label: 'Copy prompt line',
        text: 'keep the blast radius small: only touch the billing module',
        textOrigin: 'card'
      }
    },
    {
      slug: 'tautological-check',
      chapterId: 'failures',
      term: 'Tautological check',
      plainLabel: 'A test that grades itself with its own answer',
      source: 'Burn Room',
      shortMeaning: 'A check derives its expected result from the same code it tests, so it passes even when broken.',
      body: 'A broken calculation still turns green because both sides call the patched function. Write the expected answer independently, then verify with a [[negative-control|negative control]] that the check actually fails on broken code.',
      aliases: ['always green', 'circular test', 'self-verifying test', 'weak test'],
      symptoms: ['always passes', 'never fails', 'constant output', 'passes when broken'],
      mattLink: { label: 'Matt v1.3.2 · Red-before-green in /tdd', href: 'index.html#skill=tdd' },
      primaryAction: {
        kind: 'copy',
        label: 'Copy check question',
        text: 'Show one concrete input where this check fails against broken code before passing on the fix.',
        textOrigin: 'illustrative'
      }
    },
    {
      slug: 'vacuously-true',
      chapterId: 'failures',
      term: 'Vacuously true',
      plainLabel: '“All passed” when nothing actually ran',
      source: 'coding-vocab · poteto-words',
      shortMeaning: 'A claim about every item in an empty group is technically true while proving nothing.',
      body: 'A test runner prints green because zero tests matched the pattern, or logs show zero errors while logging was off. Unlike a [[tautological-check|tautological check]], nothing ran at all—always ask how many checks executed.',
      aliases: ['empty test suite', '0 tests ran', 'false green'],
      symptoms: ['zero tests ran', '0 tests ran', 'all tests passed but nothing ran', 'no tests matched'],
      mattLink: { label: 'Matt v1.3.2 · /diagnosing-bugs requires a failing repro', href: 'index.html#skill=diagnosing-bugs' },
      primaryAction: {
        kind: 'copy',
        label: 'Copy check question',
        text: 'Which tests were discovered and executed, and will this command fail if it discovers zero tests?',
        textOrigin: 'illustrative'
      }
    },
    {
      slug: 'blast-radius',
      chapterId: 'failures',
      term: 'Blast radius',
      plainLabel: 'What could break if this change is wrong',
      source: 'coding-vocab · prod-vocab',
      shortMeaning: 'How many users, files, or systems can be affected if a change goes wrong.',
      body: 'Every extra file edited adds risk—especially when [[drive-by-cleanup|drive-by cleanup]] sneaks in. Pair blast radius with whether the change is a [[two-way-door|two-way door]] before merging.',
      promptPair: {
        bad: 'fix the billing bug',
        good: 'keep the blast radius small: only touch the billing module',
        origin: 'card',
        source: 'coding-vocab · prod-vocab/HYoUYYuaQAAwWlZ.png'
      },
      aliases: ['merge danger', 'impact scope', 'what could break'],
      symptoms: ['risky merge', 'how far could this break', 'production impact'],
      mattLink: { label: 'Matt v1.3.2 · Merge Danger in /pr', href: 'craft.html#case=pr&pin=good-3' },
      primaryAction: {
        kind: 'route',
        label: 'Inspect /pr Merge Danger',
        href: 'craft.html#case=pr&pin=good-3'
      }
    },

    // 05 · Check & review (6)
    {
      slug: 'verify-sources',
      chapterId: 'verification',
      term: 'Verify sources & stop hallucinating',
      plainLabel: 'Make the agent read primary sources instead of guessing',
      source: 'Burn Room + Matt v1.3.2',
      shortMeaning: 'A confident answer with no checked source can be invented. Run /research to read primary docs and write a cited brief.',
      body: 'An agent quotes a study, flag, or note that does not exist in your files or official docs. Ask for the exact file or URL and the quoted line—just like a [[regression-test|check]] proves code works. Mark anything uncheckable as unverified instead of filling gaps by guessing.',
      promptPair: {
        bad: 'summarize this topic and include supporting stats',
        good: 'read the primary source directly; quote the exact line and link the source for every claim, and mark anything you cannot verify as unverified',
        origin: 'illustrative',
        source: 'Burn Room + Matt /research'
      },
      aliases: ['fact check', 'fact-check', 'cite sources', 'sources', 'citations', 'grounding', 'hallucination', 'hallucinating', 'hallucinate', 'research', '/research', 'verify sources', 'sourced decision memo', 'primary sources'],
      symptoms: ['making things up', 'made up', 'invented', 'fake citation', 'fact check', 'cite sources', 'hallucinating', 'is this true', 'verify claims'],
      mattLink: { label: 'Matt v1.3.2 · /research writes a cited Markdown brief', href: 'index.html#skill=research' },
      primaryAction: {
        kind: 'copy',
        label: 'Copy fact-check prompt',
        text: 'Read the primary source directly. For every claim, quote the exact line and link the source; mark anything you cannot verify as unverified.',
        textOrigin: 'illustrative'
      }
    },
    {
      slug: 'code-review-loop',
      chapterId: 'verification',
      term: 'Reviewing and shipping a PR',
      plainLabel: 'Fix cited findings once, then open a short picture-first PR',
      source: 'Matt v1.3.2 · workflow guide',
      shortMeaning: 'Review on two separate axes—repo standards and the spec—fix findings that cite a rule or spec line once, then stop and ship.',
      body: 'Chasing an empty review report loops forever because each fix adds new lines to review. When opening the PR, skip verbose changelogs: show one small picture, before-and-after evidence, its [[two-way-door|reversibility]], and its [[blast-radius|blast radius]].',
      aliases: ['code review', 'review', 'pr', 'pull request', 'ship', 'merge', 'diff', 'safe to publish', 'ready to deploy', 'publish', 'deploy', '/code-review', '/pr'],
      symptoms: ['review found issues', 'how to write a pr', 'ready to ship', 'safe to publish', 'ready to deploy', 'should i re-run review'],
      mattLink: { label: 'Matt v1.3.2 · Compare weak vs strong PRs in Craft Lab', href: 'craft.html#case=pr' },
      primaryAction: {
        kind: 'route',
        label: 'See Review findings route in Paths',
        href: 'paths.html#path=review-dirty'
      }
    },
    {
      slug: 'regression-test',
      chapterId: 'verification',
      term: 'Regression test',
      plainLabel: 'A check that keeps a fixed bug from returning',
      source: 'Burn Room',
      shortMeaning: 'An automated check capturing a real past failure so later edits cannot reintroduce it.',
      body: 'A fix works today, then a later edit breaks the edge case again. Capture the exact failing input behind a clean [[seam|seam]] and confirm it fails first so it is not a [[tautological-check|tautological check]].',
      diagram: 'guides-sensors',
      aliases: ['regression', 'lock in fix', 'sensors vs guides', 'feedback loop', 'test', 'tests', 'tdd', 'how do i test this'],
      symptoms: ['same bug came back', 'broke again later', 'keep it fixed', 'how do i test this', 'how to test'],
      mattLink: { label: 'Matt v1.3.2 · Late-wake check in Pomodoro', href: 'pomodoro.html#step=6' },
      primaryAction: {
        kind: 'route',
        label: 'See late-wake review in Pomodoro',
        href: 'pomodoro.html#step=6'
      }
    },
    {
      slug: 'negative-control',
      chapterId: 'verification',
      term: 'Negative control',
      plainLabel: 'A known-bad input proving a test can fail',
      source: 'Burn Room',
      shortMeaning: 'Running a check against broken code or a bad input to prove the check can actually catch faults.',
      body: 'A test passes on both the new patch and yesterday’s broken code. Run the old bug through the check first so you know it distinguishes working behavior from a failure before trusting it as a [[regression-test|regression test]].',
      aliases: ['known-bad test', 'mutant check', 'prove test can fail', 'consensus trap', 'is it actually fixed'],
      symptoms: ['can this test actually fail', 'is it actually fixed', 'actually fixed', 'really fixed', 'red before green', 'all reviewers agree'],
      mattLink: { label: 'Matt v1.3.2 · Red → green in /tdd', href: 'index.html#skill=tdd' },
      primaryAction: {
        kind: 'copy',
        label: 'Copy check question',
        text: 'What single input or broken condition makes this check fail, and what ordinary case must still pass?',
        textOrigin: 'illustrative'
      }
    },
    {
      slug: 'idempotent',
      chapterId: 'verification',
      term: 'Idempotent',
      plainLabel: 'Safe to run twice with the same result',
      source: 'coding-vocab · prod-vocab',
      shortMeaning: 'Doing an operation twice—such as retrying a webhook—produces the exact same effect as doing it once.',
      body: 'Networks drop and clients retry. Without idempotency, a duplicate event charges a customer twice. Lock the rule in one place and guard it with a [[regression-test|regression test]].',
      promptPair: {
        bad: 'handle errors in the payment endpoint',
        good: 'make the payment endpoint idempotent with an idempotency key',
        origin: 'card',
        source: 'coding-vocab · prod-vocab/HYoU_iXbwAEjFn0.png'
      },
      aliases: ['idempotency', 'safe to retry', 'duplicate webhook'],
      symptoms: ['charged twice', 'duplicate event', 'retry creates duplicate'],
      mattLink: { label: 'Matt v1.3.2 · Double-charge rescue in Legacy', href: 'legacy.html#step=2' },
      primaryAction: {
        kind: 'copy',
        label: 'Copy prompt line',
        text: 'make the payment endpoint idempotent with an idempotency key',
        textOrigin: 'card'
      }
    },
    {
      slug: 'two-way-door',
      chapterId: 'verification',
      term: 'Two-way door',
      plainLabel: 'A change that is cheap to undo',
      source: 'Site definition',
      shortMeaning: 'A reversible change you can back out safely; a one-way door is costly or irreversible.',
      body: 'Naming whether a pull request is a two-way or one-way door—alongside its [[blast-radius|blast radius]]—tells human reviewers how carefully to scrutinize rollback steps before merging.',
      aliases: ['one-way door', 'reversible change', 'rollback', 'merge danger', 'can i undo this'],
      symptoms: ['hard to undo', 'can i undo this', 'can we revert', 'migration rollback'],
      mattLink: { label: 'Matt v1.3.2 · /pr Merge Danger in Legacy', href: 'legacy.html#step=7' },
      primaryAction: {
        kind: 'route',
        label: 'See /pr rollback example in Legacy',
        href: 'legacy.html#step=7'
      }
    },

    // 06 · Models & parallel work (5)
    {
      slug: 'effort-and-speed',
      chapterId: 'models',
      term: 'Effort & speed',
      plainLabel: 'Thinking time and reply speed',
      source: 'Burn Room',
      shortMeaning: 'Effort budgets reasoning work. Speed sets how fast replies stream.',
      body: 'The answer arrived sooner but missed the same edge case. Raising speed alone buys quicker output, not deeper thinking. Check [[plan-allowance-vs-paid-credits|which meter moves]] before repeating a fast run.',
      aliases: ['effort', 'speed', 'thinking time', 'reasoning effort', 'effort levels', 'speed tiers'],
      symptoms: ['fast missed edge case', 'shallow answer', 'quick but wrong'],
      mattLink: { label: 'Think through branches with /grill-with-docs', href: 'index.html#skill=grill-with-docs' },
      primaryAction: {
        kind: 'copy',
        label: 'Copy check prompt',
        text: 'Slow down and compare the competing edge cases before editing code, then verify the chosen behavior with a runnable check.',
        textOrigin: 'illustrative'
      }
    },
    {
      slug: 'plan-allowance-vs-paid-credits',
      chapterId: 'models',
      term: 'Plan allowance vs paid credits',
      plainLabel: 'Included use and extra charges',
      source: 'Burn Room',
      shortMeaning: 'Included subscription usage and separately billed credits move on different meters.',
      body: 'Your plan still shows time left, yet a credit balance fell. Fast tiers or extra modes can draw separate charges even inside an allowance window. Check your billing meter for the chosen [[effort-and-speed|speed]] before launching parallel runs.',
      aliases: ['paid credits', 'billing', 'quota', 'allowance', '/fast billing', 'costing too much'],
      symptoms: ['charged extra', 'costing too much', 'spending too much', 'too expensive', 'credit balance fell', '/fast billing', 'unexpected usage charge'],
      mattLink: { label: 'Keep always-loaded text lean with /writing-for-agents', href: 'index.html#skill=writing-for-agents' },
      primaryAction: {
        kind: 'copy',
        label: 'Copy pre-run check',
        text: 'Before launching parallel or fast runs, confirm whether this setting draws from included plan allowance or separate paid credits.',
        textOrigin: 'illustrative'
      }
    },
    {
      slug: 'subagent',
      chapterId: 'models',
      term: 'Subagent',
      plainLabel: 'A helper agent with its own empty chat',
      source: 'Burn Room',
      shortMeaning: 'A delegated worker that starts in a fresh context window, finishes one scoped job, and reports back.',
      body: 'Delegation keeps your main [[context-window|context window]] clean when the agent can handle a bounded task without you. Give parallel workers separate [[git-worktree|worktrees]] so they never collide.',
      aliases: ['subagents', 'helper agent', 'delegation', 'fresh worker', 'parallel'],
      symptoms: ['keep main chat clean', 'delegate side task', 'parallel worker'],
      mattLink: { label: 'Matt v1.3.2 · Subagent rung on Paths ladder', href: 'paths.html#path=context-full' },
      primaryAction: {
        kind: 'route',
        label: 'See Subagent on Paths ladder',
        href: 'paths.html#path=context-full'
      }
    },
    {
      slug: 'tracer-bullet',
      chapterId: 'models',
      term: 'Tracer bullet',
      plainLabel: 'The thinnest working path end to end',
      source: 'coding-vocab · prod-vocab',
      shortMeaning: 'A thin vertical slice connecting UI, logic, and storage early so every piece proves it fits.',
      body: 'Agents love building whole horizontal layers (all tables, then all services, then all UI) that clash at integration. Slicing thin end-to-end tickets with clear [[acceptance-criteria|acceptance criteria]] lets you demo each step early.',
      promptPair: {
        bad: 'build the checkout feature',
        good: 'build a tracer bullet: one request from the button to the database and back, nothing else',
        origin: 'card',
        source: 'coding-vocab · prod-vocab/HYoUQ53aoAAfcEY.png'
      },
      aliases: ['vertical slice', 'thin slice', 'end to end slice', 'tickets', '/to-tickets'],
      symptoms: ['layer by layer tickets', 'half-built layers', 'nothing testable end to end'],
      mattLink: { label: 'Matt v1.3.2 · Thin slices in Craft Lab', href: 'craft.html#case=tickets&pin=good-1' },
      primaryAction: {
        kind: 'copy',
        label: 'Copy prompt line',
        text: 'build a tracer bullet: one request from the button to the database and back, nothing else',
        textOrigin: 'card'
      }
    },
    {
      slug: 'default-effect',
      chapterId: 'models',
      term: 'Default effect',
      plainLabel: 'Most people keep whatever starts selected',
      source: 'coding-vocab · addicting-apps',
      shortMeaning: 'Because people rarely change pre-selected options, the default setting acts as the real decision.',
      body: 'Leaving destructive or external actions off by default—and keeping risky moves behind a human confirmation—uses human inertia for safety instead of surprise.',
      promptPair: {
        bad: 'add settings toggles for notifications and deploys',
        good: 'leave risky or external actions off by default so the safest choice is already selected',
        origin: 'illustrative',
        source: 'Adapted from coding-vocab · addicting-apps/HYrKq_baYAAaDXh.jpg'
      },
      aliases: ['safe defaults', 'opt-in', 'pre-selected'],
      symptoms: ['users keep default', 'dangerous default', 'auto-enabled'],
      mattLink: { label: 'Matt v1.3.2 · Confirm before applying in /triage', href: 'index.html#skill=triage' },
      primaryAction: {
        kind: 'copy',
        label: 'Copy prompt line',
        text: 'Leave risky or external actions off by default so the safest choice is already selected.',
        textOrigin: 'illustrative'
      }
    }
  ];

  const STOP_WORDS = new Set([
    'a', 'an', 'and', 'are', 'as', 'at', 'be', 'but', 'by', 'can', 'do', 'for',
    'from', 'how', 'i', 'if', 'in', 'into', 'is', 'it', 'me', 'my', 'of', 'on',
    'or', 'should', 'so', 'that', 'the', 'this', 'to', 'we', 'what', 'when',
    'where', 'which', 'who', 'why', 'with', 'you', 'your'
  ]);

  const bySlug = new Map(ENTRIES.map(entry => [entry.slug, entry]));

  function getEntry(slug) {
    return typeof slug === 'string' ? bySlug.get(slug) : undefined;
  }

  function parseProse(prose, currentSlug) {
    const segments = [];
    const seen = new Set();
    let start = 0;
    let opening = 0;
    let depth = 0;
    const regex = /\[\[|\]\]/g;
    let match;
    while ((match = regex.exec(prose)) !== null) {
      if (match[0] === '[[') {
        if (depth === 0) opening = match.index;
        depth++;
        continue;
      }
      if (depth === 0) continue;
      depth--;
      if (depth > 0) continue;
      const raw = prose.slice(opening + 2, match.index);
      const fields = /^([a-z0-9]+(?:-[a-z0-9]+)*)(?:\|([^[\]|\r\n]+))?$/u.exec(raw);
      if (!fields) continue;
      if (opening > start) segments.push({ kind: 'text', text: prose.slice(start, opening) });
      const slug = fields[1];
      const alias = fields[2];
      const entry = getEntry(slug);
      const label = alias || (entry && entry.term) || slug;
      if (entry && slug !== currentSlug && !seen.has(slug)) {
        segments.push({ kind: 'link', slug, label });
        seen.add(slug);
      } else {
        segments.push({ kind: 'text', text: label });
      }
      start = match.index + 2;
    }
    if (start < prose.length) segments.push({ kind: 'text', text: prose.slice(start) });
    return segments;
  }

  function plainBody(entry) {
    return parseProse(entry.body, entry.slug)
      .map(part => (part.kind === 'link' ? part.label : part.text))
      .join('');
  }

  function normalize(text) {
    return String(text || '')
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
      .trim();
  }

  function stem(token) {
    if (token.length >= 6 && token.endsWith('ing')) return token.slice(0, -3);
    if (token.length >= 5 && token.endsWith('ed')) return token.slice(0, -2);
    if (token.length >= 5 && token.endsWith('es')) return token.slice(0, -2);
    if (token.length >= 4 && token.endsWith('s') && !token.endsWith('ss')) return token.slice(0, -1);
    return token;
  }

  const searchIndex = ENTRIES.map(entry => ({
    entry,
    names: [entry.slug, entry.term, entry.plainLabel || '', ...(entry.aliases || [])].map(normalize).filter(Boolean),
    symptoms: (entry.symptoms || []).map(normalize).filter(Boolean),
    prose: normalize(
      entry.shortMeaning + ' ' + plainBody(entry) + ' ' +
      (entry.promptPair ? entry.promptPair.bad + ' ' + entry.promptPair.good : '')
    )
  }));

  function tokenMatches(haystack, token) {
    if (haystack.includes(token)) return true;
    const s = stem(token);
    return s !== token && haystack.includes(s);
  }

  function scoreItem(item, phrase, tokens) {
    let score = 0;
    const exactPhrase = item.names.includes(phrase) || item.symptoms.includes(phrase);
    if (item.names.includes(phrase)) score += 120;
    if (item.symptoms.includes(phrase)) score += 90;
    if (!exactPhrase) {
      if (item.names.some(name => name.includes(phrase))) score += 35;
      if (item.symptoms.some(line => line.includes(phrase))) score += 30;
    }
    let matchedCount = 0;
    for (const token of tokens) {
      if (item.names.some(name => tokenMatches(name, token))) {
        score += 10;
        matchedCount++;
      } else if (item.symptoms.some(line => tokenMatches(line, token))) {
        score += 6;
        matchedCount++;
      } else if (tokenMatches(item.prose, token)) {
        score += 2;
        matchedCount++;
      }
    }
    if (exactPhrase) matchedCount = tokens.length;
    return { score, matchedCount };
  }

  function search(query, chapterId) {
    const candidates = chapterId
      ? searchIndex.filter(item => item.entry.chapterId === chapterId)
      : searchIndex;
    const raw = String(query || '').trim();
    if (!raw) return candidates.map(item => item.entry);
    const phrase = normalize(raw);
    if (!phrase) return [];

    const allTokens = Array.from(new Set(phrase.split(' ')));
    const meaningful = allTokens.filter(t => !STOP_WORDS.has(t));
    const tokens = meaningful.length ? meaningful : allTokens;

    const exact = [];
    const partial = [];
    for (const item of candidates) {
      const { score, matchedCount } = scoreItem(item, phrase, tokens);
      if (matchedCount === tokens.length && score > 0) {
        exact.push({ entry: item.entry, score });
      } else if (tokens.length > 1 && matchedCount > 0 && score >= 6) {
        partial.push({ entry: item.entry, score: score + matchedCount * 4 });
      }
    }
    const chosen = exact.length ? exact : partial;
    chosen.sort((a, b) => b.score - a.score);
    return chosen.map(item => item.entry);
  }

  const api = {
    CHAPTERS,
    SUGGESTIONS,
    FALLBACK_CHIPS,
    TERM_TO_SLUG,
    DIAGRAMS,
    ENTRIES,
    getEntry,
    parseProse,
    normalize,
    search
  };

  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.KitLookupData = api;
})(typeof window !== 'undefined' ? window : globalThis);
