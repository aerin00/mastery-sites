'use strict';
const byId = id => document.getElementById(id);
const timerStory = 'tokens' in chapters[0];
const cut = chapters.findIndex(c => c.isReset || c.tone === 'reset');
const phases = timerStory ? [['Setup',0,0],['Plan',1,3],['Build',4,6],['Ship',7,8]]
                          : [['Setup',0,0],['Plan',1,4],['Build',5,6],['Ship',7,7]];
const amounts = chapters.map(c => c.tokens ?? Number(c.ctx.match(/(\d+)k/)[1]));
const ceiling = Math.max(...amounts);
const readStep = () => {
  const n = Kit.state.get('step');
  return n !== null && /^\d+$/.test(n) && Number(n) < chapters.length ? Number(n) : 0;
};
const esc = s => String(s).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
const fig = s => '<span data-fig="illustrative">'+esc(s)+'</span>';
const k = n => n ? n+'k' : '0';
function stationLines(name, limit) {
  const lines = [''];
  for (const part of name.match(/[^- ]+(?:-| )?/g)) {
    const last = lines.length - 1;
    if (lines[last] && (lines[last] + part).trimEnd().length > limit) lines.push(part);
    else lines[last] += part;
  }
  return lines;
}
function drawing(phone) {
  const width = phone ? 320 : 1080;
  const height = phone ? chapters.length*44+142 : 296;
  const time = i => phone ? 28+i*44+(i>=cut ? 52 : 0)+phases.filter(p=>p[1]<=i).length*18 : 60+i*(width-120)/(chapters.length-1);
  const xy = (t,v) => phone ? [161+v/ceiling*110,t] : [t,144-v/ceiling*90];
  const point = (t,v) => xy(t,v).join(' ');
  const rail = i => xy(time(i),0);
  const line = (d,cls='gridline') => '<path class="'+cls+'" d="'+d+'"/>';
  const label = (x,y,s,cls='axis',anchor='middle',attrs='') => '<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" class="'+cls+'" '+attrs+'>'+s+'</text>';
  let body = '';
  for (const level of [0,ceiling/2,ceiling]) body+=line('M'+point(time(0),level)+' L'+point(time(chapters.length-1),level));
  phases.forEach(([name,a,b])=>{
    if(phone) body+=label(5,time(a)-26,name.toUpperCase(),'phase','start');
    else {
      body+=line('M'+(time(a)-36)+' 241H'+(time(b)+36));
      body+=label((time(a)+time(b))/2,235,name.toUpperCase(),'phase');
    }
  });
  for (let i=0;i<chapters.length;i++) {
    const t=time(i), prev=i ? time(i-1) : t-(phone?13:26);
    const start=i ? amounts[i-1] : 0;
    const knee=i===cut ? (timerStory?t:t-(t-prev)*.5) : t-(t-prev)*.43;
    const coords=[[prev,start],[knee,start],[knee,i===cut?0:amounts[i]]];
    if(i===cut && !timerStory) coords.push([t,0],[t,amounts[i]]);
    else coords.push([t,amounts[i]]);
    const trace='M'+coords.map(([x,v])=>point(x,v)).join(' L');
    body+='<g data-segment="'+i+'">'+line(trace+' L'+point(t,0)+' L'+point(prev,0)+' Z','wash')+line(trace,'kit-edge trace')+line('M'+point(prev,0)+' L'+point(t,0),'rail trace')+'</g>';
    if(i===cut) {
      body+=line('M'+point(knee,0)+' L'+point(knee,ceiling*(phone?1.11:1.28)),'kit-cut');
      if (!phone) body+=label(knee,19,'CLEAR CHAT','cut-label');
      else if (!timerStory) body+=label(165,knee-5,'CLEAR CHAT','cut-label','start');
    }
  }
  phases.forEach(([name,a,b])=>{
    body+='<g data-group="'+name+'">';
    for(let i=a;i<=b;i++) {
      const c=chapters[i], t=time(i), [x,y]=rail(i), [vx,vy]=xy(t,amounts[i]);
      const id='tipStep'+i;
      body+='<g role="button" tabindex="0" data-station="'+i+'" data-tip-html="'+id+'" aria-label="'+esc(c.cmd+' · '+c.title)+'">';
      body+=phone ? '<rect class="hit" x="0" y="'+(y-20)+'" width="320" height="40"/>' : '<rect class="hit" x="'+(x-50)+'" y="29" width="100" height="158"/>';
      body+='<circle class="halo" cx="'+x+'" cy="'+y+'" r="12"/><circle class="kit-node" cx="'+x+'" cy="'+y+'" r="6"/>';
      const lines=stationLines(c.station,phone?18:14);
      if(c.singleCommand) lines.push(c.singleCommand.split(' ')[0]);
      const labelX=phone?5:x;
      const top=phone?y+5-(lines.length-1)*8:y+32;
      const spans=lines.map((part,n)=>'<tspan x="'+labelX+'" dy="'+(n?16:0)+'">'+esc(part)+'</tspan>').join('');
      body+=label(labelX,top,spans,'station',phone?'start':'middle');
      body+=label(phone?vx+13:vx,phone?vy+4:vy-10,k(amounts[i]),'reading',phone?'start':'middle','data-fig="illustrative"');
      body+='</g>';
    }
    body+='</g>';
  });
  const cutX=timerStory?time(cut):(time(cut-1)+time(cut))/2;
  const jumpX=phone?5:cutX-67;
  const jumpY=phone?(time(cut-1)+time(cut))/2-29:-38;
  body+='<foreignObject x="'+jumpX+'" y="'+jumpY+'" width="134" height="41"><button xmlns="http://www.w3.org/1999/xhtml" class="kit-btn" type="button" data-cut-jump style="width:100%;height:40px;border-color:var(--reset)">Jump to the cut</button></foreignObject>';
  return '<svg data-diagram="session-context" data-layout="'+(phone?'phone':'wide')+'" viewBox="0 '+(phone?0:-44)+' '+width+' '+height+'" role="img" aria-label="Context used at each step, in tokens. The dashed orange cut clears the chat.">'+body+'</svg>';
}
byId('timeline').innerHTML=chapters.map((c,i)=>'<template id="tipStep'+i+'"><b>'+esc(c.cmd)+'</b><br>'+esc(c.action)+' · '+fig(k(amounts[i])+' tokens')+'</template>').join('')+drawing(false)+drawing(true);

function selectStep(i) {
  if(i>=0 && i<chapters.length) Kit.state.set({step:i,track:null});
}
byId('timeline').addEventListener('click',e=>{
  if(e.target.closest('[data-cut-jump]')) { selectStep(cut-1); return; }
  const hit=e.target.closest('[data-station]');
  if(hit) selectStep(Number(hit.dataset.station));
});
document.addEventListener('keydown',e=>{
  const hit=e.target.closest('[data-station]');
  if(hit && ['Enter',' '].includes(e.key)){e.preventDefault();selectStep(Number(hit.dataset.station));}
  if(e.altKey || e.ctrlKey || e.metaKey) return;
  if(e.key==='ArrowRight' || e.key==='ArrowLeft'){e.preventDefault();selectStep(readStep()+(e.key==='ArrowRight'?1:-1));}
});
byId('prev').onclick=()=>selectStep(readStep()-1);
byId('next').onclick=()=>selectStep(readStep()+1);
byId('treeLink').onclick=e=>{
  e.preventDefault();
  byId('repository').open=true;
  byId('repository').querySelector('summary').focus();
};
function savedFiles(i) {
  const c=chapters[i];
  if (i===chapters.length-1) return (c.files?.map(f=>f.path) || c.paths).join(' · ');
  if (!timerStory) return i>=4?'GLOSSARY-MAP.md · setup-stripe-local.sh':i===3?'GLOSSARY-MAP.md · billing/GLOSSARY.md':i===2?'webhook-race.test.ts · docs/agents/':'AGENTS.md · docs/agents/';
  if (i===0) return 'AGENTS.md · docs/agents/';
  if (i===1) return 'GLOSSARY.md · docs/adr/';
  const spec=chapters[2].files.find(f=>f.path.endsWith('/spec.md')).path;
  return ['GLOSSARY.md',spec,...(i>=3?['T1–T4']:[])].join(' · ');
}
function fileTree(i) {
  const root=new Map();
  for(const c of chapters.slice(0,i+1)){
    const files=c.files?.map(f=>f.path) || c.paths;
    for(const path of files){
      if(path.endsWith('/01..04') || path.startsWith('PR #')) continue;
      let branch=root;
      for(const name of path.split('/').filter(Boolean)){
        if(!branch.has(name)) branch.set(name,new Map());
        branch=branch.get(name);
      }
    }
  }
  function tree(map){
    return '<ul data-group="directory">'+Array.from(map,([name,kids])=>'<li>'+(kids.size?'<details><summary>'+esc(name)+'/</summary>'+tree(kids)+'</details>':esc(name))+'</li>').join('')+'</ul>';
  }
  const loose=new Map(),directories=new Map();
  for(const [name,children] of root) (children.size?directories:loose).set(name,children);
  byId('files').innerHTML=(directories.size?tree(directories):'')+(loose.size?tree(loose):'');
}
function health(i){
  // Each point represents an observation. Do not infer a new file size or a count of resolved incidents.
  const series=[
    ['Billing file size',[[0,0],[1,0],[2,0]],'Billing file size'],
    ['Webhook tests',[[0,0],[1,0],[2,1],[5,2]],'Webhook tests'],
    ['Open incidents',[[0,2],[1,1]],'Open incidents'],
    ['Agent docs',[[0,0],[7,0]],'Agent docs']
  ];
  byId('health').innerHTML=series.map(([name,observations,key])=>{
    const values=observations.map(([step,level])=>{
      const chapter=chapters[step];
      const value=chapter.health.find(h=>h.k===key)?.v || chapter.health.find(h=>h.k===(key==='Agent docs'?'AGENTS.md':'Race repro')).v;
      return {step,level,value};
    });
    const latest=values.filter(o=>o.step<=i).at(-1);
    const pos=o=>(4+o.step*13)+','+(23-o.level*8);
    const points=values.map((o,n)=>(n?'<path class="trend '+(o.step>i?'ahead':'')+'" d="M'+pos(values[n-1])+' L'+pos(o)+'"/>':'')+'<circle class="trend-dot '+(o.step>i?'ahead':'')+'" cx="'+(4+o.step*13)+'" cy="'+(23-o.level*8)+'" r="2.7"/>').join('');
    return '<div data-tip="'+esc('Last report at or before this step. Dots mark recorded observations. '+(name==='Open incidents'?'Triage sorts reports by readiness.':name==='Billing file size'?'Later chapters give no new total.':''))+'"><small>'+name+'</small><svg viewBox="0 0 100 31" aria-hidden="true">'+points+'</svg><b>'+(/\d/.test(latest.value)?fig(latest.value):esc(latest.value))+'</b></div>';
  }).join('');
}
const quantities=/(?<![\w.#/:-])(?:~?\d[\d,]*(?:[–-]\d+)?(?:\/\d+)?(?:k(?: tokens)?\b|m\b|%|[- ](?:line|cycle|file|second|phase)\b|\s+(?:seconds?|hours?|cycles?|branches|tickets?|globals?|wasted tool calls|Pomodoro tickets|LOC|tests?|tokens?|commands?|raw|ready|RED repro)\b))/gi;
function markFigures(root, pattern=quantities, skip='pre,code,[data-fig]'){
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  const nodes=[];
  while(walker.nextNode()) if(!walker.currentNode.parentElement.closest(skip)) nodes.push(walker.currentNode);
  for(const node of nodes){
    const s=node.textContent, matches=[...s.matchAll(pattern)];
    if(!matches.length) continue;
    const frag=document.createDocumentFragment();
    let end=0;
    for(const m of matches){
      const tag=document.createElement('span');
      tag.dataset.fig='illustrative';
      tag.textContent=m[0];
      frag.append(s.slice(end,m.index),tag);
      end=m.index+m[0].length;
    }
    frag.append(s.slice(end));
    node.replaceWith(frag);
  }
}
let lastWalkKey = null;
function render(){
  const i=readStep(), c=chapters[i];
  const walkKey=i+'|'+(Kit.state.get('track')||'');
  if(walkKey===lastWalkKey) return;
  lastWalkKey=walkKey;
  for(const g of document.querySelectorAll('[data-segment]')) g.classList.toggle('future',Number(g.dataset.segment)>i);
  for(const g of document.querySelectorAll('[data-station]')){
    const n=Number(g.dataset.station);
    g.classList.toggle('done',n<=i);
    g.classList.toggle('is-selected',n===i);
    g.setAttribute('aria-pressed',String(n===i));
  }
  byId('chapter').textContent=phases.find(p=>i>=p[1] && i<=p[2])[0]+'  /  Step '+(i+1)+' of '+chapters.length;
  byId('stepTitle').textContent=timerStory && i===3?'Turn the timer spec into tickets':!timerStory && i===4?'Set up Stripe for local tests':c.title;
  // Copy feedback belongs to this chapter even if the reader moves on immediately.
  const command=byId('command').cloneNode(false);
  byId('command').replaceWith(command);
  const typed = c.singleCommand && Kit.state.get('track')==='single' ? c.singleCommand : c.cmd;
  // A step the reader may not need to type (the build already ran it) says so on its label.
  const typeLabel=document.querySelector('.flow small');
  if(typeLabel) typeLabel.textContent=c.typeLabel||'You type';
  command.innerHTML='<code>'+esc(typed)+'</code> ⧉';
  command.setAttribute('aria-label','Copy '+typed);
  command.onclick=()=>Kit.copy(typed,command);
  byId('action').textContent=c.action;
  byId('outcome').textContent=c.outcome;
  byId('saved').textContent=savedFiles(i);
  byId('why').textContent=(byId('stepTitle').textContent===c.title?'':c.title+'. ')+c.why;
  byId('context').textContent=[c.phaseTag||c.pill,c.session||'',c.ctxCaption||c.ctx].filter(Boolean).join(' · ');
  const record=byId('record');
  if(timerStory){
    buildMode=Kit.state.get('track')==='single'?'single':'parallel';
    record.innerHTML=c.renderBody(buildMode);
    if(c.files.length) record.insertAdjacentHTML('beforeend','<p class="artifacts">'+c.files.map(f=>'<code>'+esc(f.path)+'</code> '+esc(f.state)).join(' · ')+'</p>');
    bindPomo();
  }else{
    record.innerHTML=c.body+'<dl class="metrics" data-group="chapter readings">'+c.health.map(h=>'<div><dt>'+esc(h.k)+'</dt><dd>'+(/\d/.test(h.v)?fig(h.v):esc(h.v))+'</dd></div>').join('')+'</dl>';
    health(i);
  }
  byId('sceneName').textContent=c.isReset?'Why clear here?':timerStory&&i===7?'Pull request and working timer':'Session record · '+c.station;
  if(Kit.state.get('track')) byId('scene').open=true;
  byId('prev').disabled=i===0;
  const next=byId('next');
  next.disabled=i===chapters.length-1;
  next.classList.toggle('kit-btn-primary',i===cut-1);
  next.textContent=i===cut-1?'Clear the chat →':'Next →';
  fileTree(i);
  [record,byId('stepTitle'),byId('why'),byId('context')].forEach(el=>markFigures(el));
  if(c.cmd.startsWith('/pr')) markFigures(record.querySelector('pre'),/\b(?:3h|25\/25|00:00|2 charges|1 charge)\b/g,'[data-fig]');
}
window.setBuildMode=mode=>Kit.state.set({step:readStep(),track:mode});
Kit.state.onChange(render);
render();
