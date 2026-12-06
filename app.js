/* Morsel — calorie & carb tracker. Plain JS, no build step. Data lives in localStorage. */
(() => {
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const dkey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const kdate = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const r0 = n => Math.max(0, Math.round(+n || 0));
const fmt = n => r0(n).toLocaleString('en-US');
const clone = o => JSON.parse(JSON.stringify(o));
const okThumb = s => typeof s === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s) ? s : '';
const sum = (a, k) => a.reduce((s, x) => s + (+x[k] || 0), 0);
const pl = (n, one, many) => `${fmt(n)} ${n === 1 ? one : many}`;
const WD = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const P = 'morsel:';

const QUICK = [
  {name:'Latte, 300 ml', kcal:150, p:8, f:6, c:15},
  {name:'Banana, medium', kcal:105, p:1, f:0, c:27},
  {name:'Apple, medium', kcal:95, p:0, f:0, c:25},
  {name:'Greek yogurt 2%, 150 g', kcal:110, p:15, f:3, c:6},
  {name:'Boiled egg', kcal:78, p:6, f:5, c:1},
  {name:'Oatmeal, 40 g dry', kcal:150, p:5, f:3, c:27},
  {name:'Toast with butter', kcal:120, p:3, f:5, c:15},
  {name:'Mandarin', kcal:35, p:1, f:0, c:8},
  {name:'Cheese slice', kcal:70, p:5, f:6, c:0},
  {name:'Orange juice, 200 ml', kcal:90, p:1, f:0, c:21}];
const DEF = {name:'', sex:'f', age:30, height:168, weight:65, goal:2000, goalOff:1700, protein:100, auto:true, deficit:400,
  apiKey:'', model:'claude-haiku-5-5', snow:true, favs:clone(QUICK), seen:false};

/* ---------- storage ---------- */
const ls = {
  get(k){ try { return JSON.parse(localStorage.getItem(P + k)); } catch(e){ return null; } },
  set(k, v){ try { localStorage.setItem(P + k, JSON.stringify(v)); return true; } catch(e){ toast('Storage is full — export and trim old photos'); return false; } },
  keys(){ const out = []; try { for (let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); if (k && k.startsWith(P + 'day-')) out.push(k.slice(P.length + 4)); } } catch(e){} return out.sort(); }
};
let S = {...clone(DEF), ...(ls.get('settings') || {})};
if (!Array.isArray(S.favs)) S.favs = clone(QUICK);
const saveSet = () => ls.set('settings', S);
let today = dkey(new Date());
const okDay = d => d && typeof d.date === 'string' && Array.isArray(d.entries);
const blank = k => ({date:k, off:false, steps:0, entries:[]});
const getDay = k => { const d = ls.get('day-' + k); return okDay(d) ? d : blank(k); };
let day = getDay(today);
function saveD(d){ if (d.date === today) day = d; ls.set('day-' + d.date, d); }
const saveDay = () => saveD(day);

/* ---------- energy model ---------- */
const bmr = () => Math.round(10 * S.weight + 6.25 * S.height - 5 * S.age + (S.sex === 'm' ? 5 : -161));
const baseBurn = () => Math.round(bmr() * 1.1);                 // resting + digestion + light movement
const perStep = () => S.weight * 0.00057;                       // ≈0.04 kcal per step at 70 kg
const burnOf = d => Math.round(baseBurn() + perStep() * r0(d && d.steps) + (d && !d.off ? 120 : 0));
const floor = () => Math.max(1200, Math.round(bmr() * 0.85));
const stepGoal = d => { if (!S.auto || !d || !r0(d.steps)) return null; return Math.round(Math.min(3500, Math.max(floor(), burnOf(d) - S.deficit)) / 10) * 10; };
const goalOf = d => { const g = stepGoal(d); return g != null ? g : (d && d.off ? S.goalOff : S.goal); };

/* ---------- ring ---------- */
const N = 64;
function ring(eaten, goal){
  const lit = Math.min(N, Math.round(eaten / goal * N)), over = eaten > goal;
  let s = '<defs><filter id="tg" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs><g filter="url(#tg)">';
  for (let i = 0; i < N; i++){
    const a = -Math.PI / 2 + i / N * Math.PI * 2, on = i < lit, r1 = on ? 96 : 99, r2 = on ? 114 : 110, cs = Math.cos(a), sn = Math.sin(a);
    const col = on ? (over ? 'var(--hot)' : `color-mix(in srgb,var(--ink) ${100 - Math.round(i / N * 45)}%,#854F6C)`) : 'var(--hair)';
    s += `<line class="tick${on ? ' on' : ''}" x1="${(120+cs*r1).toFixed(1)}" y1="${(120+sn*r1).toFixed(1)}" x2="${(120+cs*r2).toFixed(1)}" y2="${(120+sn*r2).toFixed(1)}" style="stroke:${col};stroke-width:${on ? 3.4 : 2.4};stroke-linecap:round;${on ? `animation-delay:${((i*.11)%3.4).toFixed(2)}s` : ''}"/>`;
  }
  $('#ring').innerHTML = s + '</g>';
}

/* ---------- today ---------- */
const ICO = {
  plate:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/></svg>',
  flake:'<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 4l3 2 3-2M9 20l3-2 3 2"/></svg>',
  check:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
  x:'<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  user:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>'};
const tm = e => { const t = new Date(e.t); return `${pad(t.getHours())}:${pad(t.getMinutes())}`; };
let open = null, dOpen = null, favEdit = false, tgt = null;
function entryHtml(e, o){
  const th = okThumb(e.thumb), single = (e.items || []).length === 1 && e.items[0].name === e.title;
  return `<div class="card ent"><button data-e="${esc(e.id)}" aria-expanded="${o}">
   ${th ? `<img class="th" src="${th}" alt="">` : `<span class="th">${ICO.plate}</span>`}
   <span class="et"><b>${esc(e.title)}</b><span>${esc(e.meal ? e.meal + ' · ' : '')}${tm(e)}</span></span>
   <span class="ek"><b class="n">${fmt(e.kcal)}</b><span>C ${fmt(e.c)}</span></span></button>
   ${o ? `<div class="det">${single ? '' : (e.items || []).map(i => `<div class="rw"><span>${esc(i.name)}${i.g ? ` · ${fmt(i.g)}&nbsp;g` : ''}</span><b>${fmt(i.kcal)} kcal</b></div>`).join('')}
    <div class="m">Protein ${fmt(e.p)}&nbsp;g · fat ${fmt(e.f)}&nbsp;g · carbs ${fmt(e.c)}&nbsp;g</div>
    <div class="two"><button class="btn" data-fav="${esc(e.id)}">Save to quick</button><button class="btn" data-del="${esc(e.id)}" style="color:var(--hot)">Delete</button></div></div>` : ''}</div>`;
}
function render(){
  const E = day.entries, k = sum(E, 'kcal'), g = goalOf(day), d = new Date(), h = d.getHours();
  $('#dateL').textContent = d.toLocaleDateString('en-US', {weekday:'long', month:'long', day:'numeric'});
  $('#hiL').textContent = h < 5 ? 'Good night,' : h < 12 ? 'Good morning,' : h < 18 ? 'Good afternoon,' : 'Good evening,';
  $('#nameL').textContent = S.name || 'there';
  $('#avB').innerHTML = S.name ? esc(S.name.trim()[0].toUpperCase()) : ICO.user;
  document.querySelectorAll('#hero .seg button').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.off === '1') === !!day.off)));
  ring(k, g); $('#hero').classList.toggle('over', k > g);
  $('#eaten').textContent = r0(k);
  $('#ofL').textContent = `of ${fmt(g)} kcal${stepGoal(day) != null ? ' · by steps' : ''}`;
  $('#leftL').textContent = !E.length ? 'the day is ahead' : k > g ? `+${fmt(k - g)} over goal` : `${fmt(g - k)} left`;
  $('#cV').innerHTML = `${fmt(sum(E, 'c'))}<small>g</small>`;
  const last = E[E.length - 1]; $('#cSub').textContent = last ? `last: ${fmt(last.c)} g` : 'today';
  const p = sum(E, 'p'); $('#pV').innerHTML = `${fmt(p)}<small>g</small>`; $('#pB').style.width = Math.min(100, p / S.protein * 100) + '%';
  $('#fV').innerHTML = `${fmt(sum(E, 'f'))}<small>g</small>`;
  renderSteps(); renderWeek();
  $('#chips').innerHTML = S.favs.map((f, i) => `<button class="chip" data-q="${i}"><b>${esc(f.name)}</b><span>${fmt(f.kcal)} kcal · C ${fmt(f.c)} g</span></button>`).join('') || '<span class="note">Add items in Quick</span>';
  $('#cntL').textContent = E.length ? pl(E.length, 'entry', 'entries') : '';
  $('#feed').innerHTML = E.length ? E.slice().reverse().map(e => entryHtml(e, open === e.id)).join('')
    : `<div class="card empty">${ICO.flake}<span>Nothing yet. Snap your first plate<br>or tap a quick item.</span></div>`;
}
function renderSteps(){
  const s = r0(day.steps), sg = stepGoal(day), src = day.stepsSrc === 'iphone' ? 'from iPhone' : 'entered';
  $('#stV').textContent = s ? fmt(s) : '—'; $('#stB').style.width = Math.min(100, s / 100) + '%';
  $('#stS').textContent = s ? (sg != null ? `${src} · goal → ${fmt(sg)} kcal` : `${src} · ≈ ${fmt(s * perStep())} kcal walking`)
    : (S.auto ? 'add steps and the goal will adapt' : 'goal 10,000');
}
function renderWeek(){
  const d = new Date(), dow = (d.getDay() + 6) % 7, mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() - dow);
  let ok = 0, logged = 0, h = '';
  for (let i = 0; i < 7; i++){
    const x = new Date(mon); x.setDate(mon.getDate() + i);
    const k = dkey(x), dd = k === today ? day : getDay(k), E = dd.entries, kc = sum(E, 'kcal'), fu = k > today, hit = E.length && kc <= goalOf(dd);
    let cls = 'dd'; if (fu) cls += ' fu'; else if (E.length){ logged++; if (hit){ cls += ' ok'; ok++; } else cls += ' ov'; } if (k === today) cls += ' now';
    h += `<div><div class="${cls}">${hit && !fu ? ICO.check : x.getDate()}</div><span>${['Mo','Tu','We','Th','Fr','Sa','Su'][i]}</span></div>`;
  }
  $('#days').innerHTML = h; $('#wkL').textContent = logged ? `${ok} of ${logged} on target` : '';
}

/* ---------- history ---------- */
function allDays(){
  const ks = ls.keys(); const first = ks.length ? (ks[0] < today ? ks[0] : today) : today;
  const start = kdate(first), min = new Date(); min.setDate(min.getDate() - 89);
  const out = []; for (let d = start < min ? min : start; dkey(d) <= today; d.setDate(d.getDate() + 1)){ const k = dkey(d); out.push({k, d:new Date(d), day:k === today ? day : getDay(k)}); }
  return out;
}
const dayName = k => k === today ? 'today' : (d => `${MON[d.getMonth()]} ${d.getDate()}`)(kdate(k));
function renderHist(){
  const A = allDays(), L = A.filter(x => x.day.entries.length && x.k !== today);
  const n = L.length, av = f => n ? fmt(L.reduce((s, x) => s + sum(x.day.entries, f), 0) / n) : '—';
  $('#aK').textContent = av('kcal'); $('#aC').textContent = av('c'); $('#aP').textContent = av('p');
  $('#aG').textContent = n ? `${L.filter(x => sum(x.day.entries, 'kcal') <= goalOf(x.day)).length}/${n}` : '—';
  $('#hSub').textContent = `${pl(A.filter(x => x.day.entries.length).length, 'day', 'days')} logged · last 90 days`;
  $('#caps').innerHTML = A.map(x => { const E = x.day.entries, kc = sum(E, 'kcal'), g = goalOf(x.day), pc = Math.round(kc / g * 100), hgt = Math.min(100, pc);
    return `<button class="cp${x.k === today ? ' now' : ''}${dOpen === x.k ? ' sel' : ''}" data-cap="${x.k}" aria-label="${MON[x.d.getMonth()]} ${x.d.getDate()}: ${fmt(kc)} kcal"><div class="tube">${E.length ? `<em style="bottom:calc(${hgt}% + 6px)">${pc}%</em><i class="${kc > g ? 'ov' : ''}${x.day.off ? ' off' : ''}" style="height:${Math.max(8, hgt)}%"></i>` : ''}</div><b>${x.d.getDate()}</b><span>${WD[x.d.getDay()]}</span></button>`; }).join('');
  const cs = $('#caps'); requestAnimationFrame(() => { cs.scrollLeft = cs.scrollWidth; });
  $('#dCnt').textContent = pl(A.length, 'day', 'days');
  $('#dlist').innerHTML = A.slice().reverse().map(x => { const E = x.day.entries, kc = sum(E, 'kcal'), g = goalOf(x.day), o = dOpen === x.k;
    return `<div class="card dy" id="d-${x.k}"><button data-day="${x.k}" aria-expanded="${o}"><span class="dn"><b>${x.d.getDate()}</b><span>${x.k === today ? 'today' : WD[x.d.getDay()]}</span></span>
     <span class="dm"><b class="n">${E.length ? fmt(kc) + ' kcal' : 'no entries'}</b><span>${E.length ? `C ${fmt(sum(E, 'c'))} · P ${fmt(sum(E, 'p'))} · F ${fmt(sum(E, 'f'))} · ` : ''}${x.day.off ? 'rest' : 'active'}${x.day.steps ? ' · ' + fmt(x.day.steps) + ' steps' : ''}</span></span>
     ${E.length ? `<span class="pc${kc > g ? ' ov' : ''}">${Math.round(kc / g * 100)}%</span>` : '<span></span>'}</button>
     ${o ? `<div class="det">${E.map(e => `<div class="rw hr"><span>${esc(e.title)}</span><b>${fmt(e.kcal)} · C ${fmt(e.c)}</b><button class="xs" data-hdel="${x.k}|${esc(e.id)}" aria-label="Delete ${esc(e.title)}">${ICO.x}</button></div>`).join('') || '<div class="m">Nothing logged this day</div>'}
      <div class="two"><button class="btn" data-hsteps="${x.k}">${x.day.steps ? fmt(x.day.steps) + ' steps' : 'Add steps'}</button><button class="btn pri" data-hadd="${x.k}">+ Add food</button></div></div>` : ''}</div>`; }).join('');
}
const rh = () => { if (!$('#v-hist').hidden) renderHist(); };
$('#caps').addEventListener('click', e => { const b = e.target.closest('[data-cap]'); if (!b) return; dOpen = b.dataset.cap; renderHist(); const el = document.getElementById('d-' + dOpen); if (el) el.scrollIntoView({behavior:'smooth', block:'center'}); });
$('#dlist').addEventListener('click', e => {
  const a = e.target.closest('[data-hadd]'); if (a){ captureView(a.dataset.hadd); return; }
  const st = e.target.closest('[data-hsteps]'); if (st){ stepsView(st.dataset.hsteps); return; }
  const dl = e.target.closest('[data-hdel]');
  if (dl){ const [k, id] = dl.dataset.hdel.split('|'); const d = k === today ? day : getDay(k), i = d.entries.findIndex(x => x.id === id); if (i < 0) return;
    const [x] = d.entries.splice(i, 1); saveD(d); renderHist(); render(); toast(`Deleted · ${dayName(k)}`, () => { d.entries.splice(i, 0, x); saveD(d); renderHist(); render(); }); return; }
  const b = e.target.closest('[data-day]'); if (!b) return; dOpen = dOpen === b.dataset.day ? null : b.dataset.day; renderHist();
});

/* ---------- quick & settings ---------- */
function renderFav(){
  $('#favEd').textContent = favEdit ? 'Done' : 'Edit';
  $('#qg').innerHTML = S.favs.length ? S.favs.map((f, i) => `<button class="card qt" data-q="${i}"><b>${esc(f.name)}</b><span class="k n">${fmt(f.kcal)}<small>kcal</small><em>C ${fmt(f.c)}</em></span>${favEdit ? `<span class="rm" aria-hidden="true">${ICO.x}</span>` : ''}</button>`).join('') : '<div class="card empty">The list is empty</div>';
}
$('#favEd').addEventListener('click', () => { favEdit = !favEdit; renderFav(); });
$('#qg').addEventListener('click', e => { const b = e.target.closest('[data-q]'); if (!b) return; const i = +b.dataset.q;
  if (favEdit){ const [x] = S.favs.splice(i, 1); saveSet(); renderFav(); render(); toast('Removed', () => { S.favs.splice(i, 0, x); saveSet(); renderFav(); render(); }); return; }
  quickAdd(S.favs[i]); });
function renderSet(){
  $('#sN').value = S.name; $('#sAge').value = S.age; $('#sH').value = S.height; $('#sW').value = S.weight;
  document.querySelectorAll('#sSex button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.sex === S.sex)));
  $('#sG').value = S.goal; $('#sO').value = S.goalOff; $('#sP').value = S.protein; $('#sD').value = S.deficit; $('#sA').checked = !!S.auto;
  $('#sK').value = S.apiKey; $('#sM').value = S.model; $('#sSn').checked = !!S.snow;
  $('#bmrL').textContent = `Resting burn (Mifflin–St Jeor): ${fmt(bmr())} kcal. Base daily burn without steps: ${fmt(baseBurn())} kcal.`;
  $('#formL').textContent = `Burn ≈ ${fmt(baseBurn())} kcal + ${(perStep() * 1000).toFixed(0)} kcal per 1,000 steps + 120 kcal on active days. Goal = burn − deficit, never below ${fmt(floor())} kcal. Until the day's steps are known, the fixed goals above apply.`;
  let bytes = 0; try { for (let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); if (k.startsWith(P)) bytes += (localStorage.getItem(k) || '').length; } } catch(e){}
  $('#dataL').textContent = `${pl(ls.keys().length, 'day', 'days')} stored · ${(bytes / 1024).toFixed(0)} KB in this browser. Nothing is sent anywhere except photos and descriptions you ask the AI to estimate.`;
}
[['#sAge','age',10,110],['#sH','height',100,250],['#sW','weight',25,300],['#sG','goal',800,6000],['#sO','goalOff',800,6000],['#sP','protein',10,400],['#sD','deficit',0,1500]].forEach(([s, k, lo, hi]) =>
  $(s).addEventListener('change', e => { const v = +e.target.value; if (!(v >= lo && v <= hi)){ e.target.value = S[k]; toast(`Allowed: ${lo}–${hi}`); return; } S[k] = k === 'weight' ? Math.round(v * 10) / 10 : Math.round(v); saveSet(); render(); renderSet(); toast('Saved'); }));
$('#sN').addEventListener('change', e => { S.name = e.target.value.trim().slice(0, 30); saveSet(); render(); });
$('#sSex').addEventListener('click', e => { const b = e.target.closest('[data-sex]'); if (!b) return; S.sex = b.dataset.sex; saveSet(); renderSet(); render(); });
$('#sA').addEventListener('change', e => { S.auto = e.target.checked; saveSet(); render(); renderSet(); });
$('#sSn').addEventListener('change', e => { S.snow = e.target.checked; saveSet(); startSnow(); });
$('#sK').addEventListener('change', e => { S.apiKey = e.target.value.trim(); saveSet(); toast(S.apiKey ? 'API key saved on this device' : 'API key removed'); });
$('#sM').addEventListener('change', e => { S.model = e.target.value.trim() || DEF.model; saveSet(); renderSet(); });
$('#suggB').addEventListener('click', () => {
  const act = Math.round((baseBurn() + perStep() * 9000 + 120 - S.deficit) / 10) * 10, rest = Math.round((baseBurn() + perStep() * 4000 - S.deficit) / 10) * 10;
  const oldG = S.goal, oldO = S.goalOff; S.goal = Math.max(floor(), act); S.goalOff = Math.max(floor(), rest); S.protein = Math.round(S.weight * 1.5);
  saveSet(); renderSet(); render(); toast(`Active ${fmt(S.goal)} · rest ${fmt(S.goalOff)} kcal`, () => { S.goal = oldG; S.goalOff = oldO; saveSet(); renderSet(); render(); });
});
$('#expB').addEventListener('click', () => {
  const data = {app:'morsel', version:1, exported:new Date().toISOString(), settings:{...S, apiKey:''}, days:ls.keys().map(k => ls.get('day-' + k))};
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], {type:'application/json'}));
  a.download = `morsel-${today}.json`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
});
$('#impIn').addEventListener('change', async e => {
  const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
  try { const j = JSON.parse(await f.text()); if (j.app !== 'morsel' || !Array.isArray(j.days)) throw 0;
    let n = 0; j.days.forEach(d => { if (okDay(d) && /^\d{4}-\d{2}-\d{2}$/.test(d.date)){ ls.set('day-' + d.date, d); n++; } });
    if (j.settings && typeof j.settings === 'object'){ const key = S.apiKey; S = {...clone(DEF), ...j.settings, apiKey:key}; saveSet(); }
    day = getDay(today); render(); renderSet(); toast(`Imported ${pl(n, 'day', 'days')}`);
  } catch(err){ toast('That file is not a Morsel export'); }
});
$('#rstB').addEventListener('click', () => show('Erase all data?', '<p class="tip">This deletes every day, quick item, goal and your API key from this browser. Export first if you want a backup.</p>',
  '<div class="two"><button class="btn" data-close>Cancel</button><button class="btn pri" id="rstGo" style="background:var(--hot);color:#fff">Erase</button></div>'));

/* ---------- toast & add ---------- */
let tTimer, undoFn = null;
function toast(msg, undo){ $('#tT').textContent = msg; undoFn = undo || null; $('#tB').hidden = !undo; $('#toast').classList.add('on'); clearTimeout(tTimer); tTimer = setTimeout(() => $('#toast').classList.remove('on'), undo ? 5000 : 2600); }
$('#tB').addEventListener('click', () => { if (undoFn) undoFn(); undoFn = null; $('#toast').classList.remove('on'); });
const mealOf = t => { const h = new Date(t).getHours(); return h < 11 ? 'Breakfast' : h < 16 ? 'Lunch' : h < 21 ? 'Dinner' : 'Snack'; };
function addEntry(e){
  const k = tgt || today, d = k === today ? day : getDay(k);
  e.id = e.id || Math.random().toString(36).slice(2, 10);
  if (!e.t) e.t = k === today ? Date.now() : kdate(k).getTime() + (13 * 60 + d.entries.length * 7) * 60000;
  e.meal = e.meal || mealOf(e.t);
  ['kcal','p','f','c'].forEach(f => e[f] = r0(e[f]));
  d.entries.push(e); saveD(d); render(); rh(); if (navigator.vibrate) navigator.vibrate(8);
  toast(`${k === today ? '' : dayName(k) + ': '}+${fmt(e.kcal)} kcal · C ${fmt(e.c)} g`, () => { d.entries = d.entries.filter(x => x.id !== e.id); saveD(d); render(); rh(); });
}
const quickAdd = f => { if (f) addEntry({title:f.name, items:[{name:f.name, g:0, kcal:f.kcal, p:f.p, f:f.f, c:f.c}], kcal:f.kcal, p:f.p, f:f.f, c:f.c}); };

/* ---------- sheet ---------- */
const dlg = $('#dlg'), sb = $('#sb'), sf = $('#sf');
let draft = null, stepsK = null;
function show(title, body, foot = ''){ $('#shT').textContent = title; sb.innerHTML = body; sf.innerHTML = foot; sb.scrollTop = 0; if (!dlg.open){ dlg.showModal(); document.body.classList.add('lock'); } }
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
dlg.addEventListener('close', () => { tgt = null; document.body.classList.remove('lock'); if (draft && draft.url) URL.revokeObjectURL(draft.url); draft = null; dlg.style.transform = ''; });
const vv = window.visualViewport;
if (vv){ const fit = () => { const kb = Math.max(0, innerHeight - vv.height - vv.offsetTop); dlg.style.transform = kb > 40 ? `translateY(${-kb}px)` : ''; document.documentElement.style.setProperty('--vvh', (vv.height - 12) + 'px'); }; vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); }
const mealsHtml = m => `<div><span class="fl">Meal</span><div class="meals" id="mls">${['Breakfast','Lunch','Snack','Dinner'].map(x => `<button data-m="${x}" aria-pressed="${x === m}">${x}</button>`).join('')}</div></div>`;
const AR = '<svg class="ar" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M7 17 17 7M9 7h8v8"/></svg>';
function captureView(k){
  draft = {}; tgt = typeof k === 'string' && k !== today ? k : null;
  show(tgt ? `Add to ${dayName(tgt)}` : 'Add food', `<div class="stack"><div class="capg">
   <label class="cap hi" for="camIn"><span class="ci"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.4"/></svg></span><div><b>Camera</b><span>snap the plate</span></div>${AR}</label>
   <label class="cap" for="galIn"><span class="ci"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="m3 16 5-5 5 5 3-3 5 5"/></svg></span><div><b>Library</b><span>photo or label</span></div>${AR}</label>
   <button class="cap" data-act="text"><span class="ci"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg></span><div><b>Describe</b><span>in your own words</span></div>${AR}</button>
   <button class="cap" data-act="man"><span class="ci"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></span><div><b>Manual</b><span>type the numbers</span></div>${AR}</button>
  </div><div><span class="fl">Quick add</span><div class="chips" style="margin:0 -18px;padding:2px 18px 4px">${S.favs.map((f, i) => `<button class="chip" data-q="${i}"><b>${esc(f.name)}</b><span>${fmt(f.kcal)} kcal · C ${fmt(f.c)} g</span></button>`).join('')}</div></div></div>`);
}
async function prep(file){
  const url = URL.createObjectURL(file);
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
  const fit = m => { const k = Math.min(1, m / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c; };
  return {url, b64:fit(1280).toDataURL('image/jpeg', .85).split(',')[1], thumb:fit(160).toDataURL('image/jpeg', .6)};
}
async function onFile(ev){
  const f = ev.target.files && ev.target.files[0]; ev.target.value = ''; if (!f) return;
  try { draft = {...await prep(f), meal:mealOf(Date.now())}; } catch(e){ toast('Could not open that photo'); return; }
  show('New photo', `<div class="stack"><img class="pv" src="${draft.url}" alt="Food photo">
   <div><label class="fl" for="nt">A hint for accuracy (optional)</label><textarea id="nt" rows="2" placeholder="“skin on”, “half portion”, “oat milk”"></textarea></div></div>`,
   `<button class="btn pri" id="go" style="width:100%">Estimate calories</button>`);
}
const PROMPT = (txt, photo) => `You estimate nutrition for a food diary. The user's daily goal is about ${fmt(goalOf(day))} kcal with ${fmt(S.protein)} g protein, and accurate CARBOHYDRATE estimates matter most to them.
${photo ? 'The photo shows food they are about to eat or just ate. Identify each item separately and estimate the portion weight in grams from visual cues: plate size, cutlery, hands, packaging. If a nutrition label is visible, use it.' : 'They described what they ate.'}
${txt ? `Their note: "${txt}".` : ''}
Account for oil, sauces, sugar and poultry skin. Numbers are for the whole stated portion, as integers.
Reply with ONLY JSON, no prose and no markdown:
{"title":"short meal name, 2–4 words","items":[{"name":"food","grams":120,"kcal":0,"p":0,"f":0,"c":0}],"tip":"one short sentence: what to clarify for accuracy, or a useful note","confidence":"low|medium|high"}
If there is no food, return "items":[] and explain in tip.`;
function parse(t){
  const a = t.indexOf('{'), b = t.lastIndexOf('}'); if (a < 0 || b < a) throw {message:'Could not read the answer. Try again.'};
  const o = JSON.parse(t.slice(a, b + 1));
  const items = (Array.isArray(o.items) ? o.items : []).slice(0, 14).map(i => { const x = {name:String(i.name || 'Food').slice(0, 60), g:r0(i.grams), kcal:r0(i.kcal), p:r0(i.p), f:r0(i.f), c:r0(i.c)}; x.b = {...x}; return x; });
  return {title:String(o.title || 'Meal').slice(0, 50), items, tip:String(o.tip || '').slice(0, 240), conf:String(o.confidence || '').slice(0, 12)};
}
async function estimate(txt, b64){
  if (!S.apiKey) throw {code:'nokey'};
  const content = []; if (b64) content.push({type:'image', source:{type:'base64', media_type:'image/jpeg', data:b64}});
  content.push({type:'text', text:PROMPT(txt, !!b64)});
  const r = await fetch('https://api.anthropic.com/v1/messages', {method:'POST', headers:{'content-type':'application/json', 'x-api-key':S.apiKey, 'anthropic-version':'2023-06-01', 'anthropic-dangerous-direct-browser-access':'true'},
    body:JSON.stringify({model:S.model || DEF.model, max_tokens:1024, messages:[{role:'user', content}]})});
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw {message:(j.error && j.error.message) || `API error ${r.status}`, status:r.status};
  return parse(((j.content || []).find(c => c.type === 'text') || {}).text || '');
}
async function run(txt){
  show('Estimating…', `<div class="load">${draft.url ? `<img class="pv" src="${draft.url}" alt="">` : ''}${ICO.flake}<div>${draft.url ? 'Looking at your plate' : 'Reading your description'}…</div></div>`);
  try { draft.res = await estimate(txt, draft.b64); resultView(); }
  catch(e){
    if (e && e.code === 'nokey'){ show('Add an API key', '<p class="tip">AI estimates use your own Anthropic API key. Add it in Settings → AI estimates. You can still log food manually or with quick items.</p>', '<div class="two"><button class="btn" data-act="man">Enter manually</button><button class="btn pri" id="toSet">Open Settings</button></div>'); return; }
    const m = e && e.status === 401 ? 'The API key was rejected. Check it in Settings.' : e && e.status === 429 ? 'Too many requests — wait a minute.' : (e && e.message) || 'Something went wrong. Check your connection.';
    show('That didn’t work', `<p class="tip">${esc(m)}</p>`, '<div class="two"><button class="btn" data-close>Close</button><button class="btn pri" data-act="man">Enter manually</button></div>');
  }
}
const totals = it => ({kcal:sum(it, 'kcal'), p:sum(it, 'p'), f:sum(it, 'f'), c:sum(it, 'c')});
function resultView(){
  const R = draft.res, T = totals(R.items);
  show(R.title, `<div class="stack">
   <div class="res-h">${draft.thumb ? `<img src="${draft.thumb}" alt="">` : ''}<div><div class="k n" id="rk">${fmt(T.kcal)} <small style="font-size:15px;font-weight:600;color:var(--muted)">kcal</small></div><div class="m" id="rm">P ${fmt(T.p)} · F ${fmt(T.f)} · <b>C ${fmt(T.c)} g</b></div></div></div>
   ${R.items.length ? `<div><span class="fl">Items — adjust grams if needed</span><div class="its">${R.items.map((i, n) => `<div class="it"><div><b>${esc(i.name)}</b><span id="is${n}">${fmt(i.kcal)} kcal · C ${fmt(i.c)} g</span></div><div class="gw"><input type="number" inputmode="numeric" aria-label="Grams: ${esc(i.name)}" data-g="${n}" value="${i.g || ''}"></div><button class="x" data-rm="${n}" aria-label="Remove">${ICO.x}</button></div>`).join('')}</div></div>` : ''}
   ${R.tip ? `<p class="tip">${esc(R.tip)}${R.conf ? ` <span>Confidence: ${esc(R.conf)}.</span>` : ''}</p>` : ''}
   ${mealsHtml(draft.meal)}</div>`,
   `<button class="btn pri" id="save" style="width:100%" ${R.items.length ? '' : 'disabled'}>Add to diary</button>`);
}
function updTotals(){ const T = totals(draft.res.items); $('#rk').firstChild.textContent = fmt(T.kcal) + ' '; $('#rm').innerHTML = `P ${fmt(T.p)} · F ${fmt(T.f)} · <b>C ${fmt(T.c)} g</b>`; }
function textView(){
  draft = {meal:mealOf(Date.now())};
  show('What did you eat?', '<div class="stack"><textarea id="nt" rows="4" placeholder="e.g. a bowl of chicken soup and a slice of rye bread"></textarea></div>', '<button class="btn pri" id="go" style="width:100%">Estimate</button>');
  setTimeout(() => { const t = $('#nt'); if (t) t.focus(); }, 250);
}
function manView(){
  draft = {meal:mealOf(Date.now())};
  show('Manual entry', `<div class="stack"><div><label class="fl" for="mn">Name</label><input type="text" id="mn" placeholder="Optional"></div>
   <div class="four"><div><label for="mk">Kcal</label><input type="number" inputmode="numeric" id="mk"></div><div><label for="mc">Carbs</label><input type="number" inputmode="numeric" id="mc"></div><div><label for="mp">Protein</label><input type="number" inputmode="numeric" id="mp"></div><div><label for="mf">Fat</label><input type="number" inputmode="numeric" id="mf"></div></div>
   ${mealsHtml(draft.meal)}</div>`, '<button class="btn pri" id="msave" style="width:100%">Add</button>');
}
function stepsView(k){
  stepsK = k || today; const d = stepsK === today ? day : getDay(stepsK);
  show(`Steps · ${dayName(stepsK)}`, `<div class="stack"><div><label class="fl" for="stIn">Steps for the day</label><input type="number" inputmode="numeric" id="stIn" value="${r0(d.steps) || ''}" placeholder="e.g. 9,000"></div><p class="tip">${S.auto ? 'The calorie goal for this day will adapt to your steps. ' : ''}You can skip typing: set up the iPhone sync once and steps arrive on their own.</p></div>`,
   '<div class="two"><button class="btn" id="hkGo">From iPhone</button><button class="btn pri" id="stSave">Save</button></div>');
  setTimeout(() => { const t = $('#stIn'); if (t) t.focus(); }, 250);
}
const appUrl = () => location.origin + location.pathname;
function helpView(){
  show('Steps from iPhone', `<div class="stack"><p class="tip">Web apps can't read Apple Health directly. A Shortcut does it: once a day it reads your steps and opens Morsel with a link that already carries the number. Set it up once.</p>
   <ol class="hk">
    <li>Open <b>Shortcuts</b>, tap <b>+</b>, name it “Morsel steps”.</li>
    <li>Add <b>Find Health Samples</b>: type <b>Steps</b>, start date <b>is today</b>.</li>
    <li>Add <b>Calculate Statistics</b> → <b>Sum</b>, then <b>Round Number</b>.</li>
    <li>Add <b>Format Date</b>: current date, format <b>Custom</b> → <b>yyyyMMdd</b>.</li>
    <li>Add <b>Text</b>: paste the link below, then insert “Formatted Date”, a hyphen, and “Rounded Number”.</li>
    <li>Add <b>Open URLs</b> with that text. Run it once and allow Health access.</li>
    <li>In <b>Automation</b> → <b>Time of Day</b> → e.g. 21:30 daily → <b>Run Immediately</b> → pick the shortcut.</li>
   </ol>
   <div><span class="fl">Link for step 5</span><code class="url">${esc(appUrl())}#steps-</code></div>
   <p class="tip">The result looks like <span>…#steps-20261206-12345</span>. When Morsel opens with it, the steps are saved to that day.</p></div>`,
   '<button class="btn pri" id="hkCopy" style="width:100%">Copy link</button>');
}
dlg.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.hasAttribute('data-close')){ dlg.close(); return; }
  if (t.dataset.act === 'text'){ textView(); return; } if (t.dataset.act === 'man'){ manView(); return; }
  if (t.dataset.q != null){ quickAdd(S.favs[+t.dataset.q]); dlg.close(); return; }
  if (t.id === 'toSet'){ dlg.close(); go('set'); setTimeout(() => $('#sK').focus(), 300); return; }
  if (t.id === 'rstGo'){ ls.keys().forEach(k => { try { localStorage.removeItem(P + 'day-' + k); } catch(err){} }); try { localStorage.removeItem(P + 'settings'); } catch(err){}
    S = clone(DEF); day = blank(today); dlg.close(); render(); renderSet(); toast('All data erased'); return; }
  if (t.id === 'hkGo'){ helpView(); return; }
  if (t.id === 'hkCopy'){ const u = appUrl() + '#steps-'; (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(() => toast('Link copied'), () => toast('Select the link and copy it')); return; }
  if (t.id === 'stSave'){ const v = r0(($('#stIn') || {}).value), d = stepsK === today ? day : getDay(stepsK); d.steps = v; d.stepsSrc = v ? 'manual' : ''; saveD(d); render(); rh(); dlg.close();
    const sg = stepGoal(d); toast(v ? `${fmt(v)} steps${sg != null ? ` → goal ${fmt(sg)} kcal` : ''}` : 'Steps cleared'); return; }
  if (!draft) return;
  if (t.id === 'go'){ const v = (($('#nt') || {}).value || '').trim().slice(0, 300); if (!draft.b64 && !v){ $('#nt').focus(); return; } run(v); }
  else if (t.dataset.m){ draft.meal = t.dataset.m; sb.querySelectorAll('#mls button').forEach(b => b.setAttribute('aria-pressed', String(b === t))); }
  else if (t.dataset.rm != null){ draft.res.items.splice(+t.dataset.rm, 1); resultView(); }
  else if (t.id === 'save'){ const it = draft.res.items.map(({b, ...x}) => x), T = totals(it); addEntry({title:draft.res.title, items:it, ...T, meal:draft.meal, thumb:draft.thumb || ''}); dlg.close(); }
  else if (t.id === 'msave'){ const k = r0($('#mk').value); if (!k){ $('#mk').focus(); return; } const name = ($('#mn').value || '').trim().slice(0, 50) || 'Untitled';
    const x = {name, g:0, kcal:k, p:r0($('#mp').value), f:r0($('#mf').value), c:r0($('#mc').value)}; addEntry({title:name, items:[x], kcal:x.kcal, p:x.p, f:x.f, c:x.c, meal:draft.meal}); dlg.close(); }
});
sb.addEventListener('input', e => {
  const n = e.target.dataset.g; if (n == null || !draft || !draft.res) return; const i = draft.res.items[+n], g = r0(e.target.value);
  i.g = g; if (i.b.g && g){ const k = g / i.b.g; ['kcal','p','f','c'].forEach(f => i[f] = r0(i.b[f] * k)); }
  $('#is' + n).textContent = `${fmt(i.kcal)} kcal · C ${fmt(i.c)} g`; updTotals();
});
$('#camIn').addEventListener('change', onFile); $('#galIn').addEventListener('change', onFile);
$('#aiText').addEventListener('click', textView);

/* ---------- steps via link ---------- */
function readHash(){
  const m = /^#steps-(\d{4})(\d{2})(\d{2})-(\d{1,6})$/.exec(location.hash || ''); if (!m) return;
  try { history.replaceState(null, '', location.pathname + location.search); } catch(e){}
  const k = `${m[1]}-${m[2]}-${m[3]}`, v = +m[4]; if (k > today || k < '2000-01-01') return;
  const d = k === today ? day : getDay(k); d.steps = v; d.stepsSrc = 'iphone'; saveD(d); render(); rh();
  const sg = stepGoal(d); toast(`${fmt(v)} steps · ${dayName(k)}${sg != null ? ` → goal ${fmt(sg)}` : ''}`);
}
addEventListener('hashchange', readHash);

/* ---------- feed & navigation ---------- */
$('#chips').addEventListener('click', e => { const b = e.target.closest('[data-q]'); if (b) quickAdd(S.favs[+b.dataset.q]); });
$('#feed').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.e){ open = open === b.dataset.e ? null : b.dataset.e; render(); }
  else if (b.dataset.del){ const i = day.entries.findIndex(x => x.id === b.dataset.del); if (i < 0) return; const [x] = day.entries.splice(i, 1); open = null; saveDay(); render(); toast('Deleted', () => { day.entries.splice(i, 0, x); saveDay(); render(); }); }
  else if (b.dataset.fav){ const x = day.entries.find(x => x.id === b.dataset.fav); if (!x) return; if (S.favs.some(f => f.name === x.title)){ toast('Already in quick'); return; }
    S.favs.unshift({name:x.title, kcal:x.kcal, p:x.p, f:x.f, c:x.c}); S.favs = S.favs.slice(0, 24); saveSet(); render(); toast('Saved to quick'); }
});
document.querySelector('#hero .seg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const off = b.dataset.off === '1'; if (off === !!day.off) return; day.off = off; saveDay(); render(); });
function go(t){
  document.querySelectorAll('nav.nv [data-tab]').forEach(x => x.setAttribute('aria-current', String(x.dataset.tab === t)));
  ['today','hist','fav','set'].forEach(v => $('#v-' + v).hidden = v !== t);
  if (t === 'hist') renderHist(); if (t === 'fav') renderFav(); if (t === 'set') renderSet(); window.scrollTo({top:0});
}
document.querySelectorAll('nav.nv [data-tab]').forEach(b => b.addEventListener('click', () => go(b.dataset.tab)));
$('#fab').addEventListener('click', () => captureView());
$('#avB').addEventListener('click', () => go('set'));
$('#stBtn').addEventListener('click', () => stepsView(today)); $('#hkBtn').addEventListener('click', helpView);
const topEl = $('#top'); addEventListener('scroll', () => topEl.classList.toggle('sc', scrollY > 30), {passive:true});

/* ---------- snow (Dec–Feb) ---------- */
const cv = $('#snow'), cx = cv.getContext('2d'), RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
let W = 0, H = 0, raf = 0, fl = [];
const size = () => { const r = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * r; cv.height = H * r; cx.setTransform(r, 0, 0, r, 0, 0); };
new ResizeObserver(size).observe(document.documentElement); size();
const winter = () => [11, 0, 1].includes(new Date().getMonth());
const isDark = () => matchMedia('(prefers-color-scheme: dark)').matches;
function snow(){
  cx.clearRect(0, 0, W, H); cx.fillStyle = isDark() ? 'rgba(251,228,216,.5)' : 'rgba(133,79,108,.35)';
  for (const f of fl){ f.y += f.s; f.w += .01; f.x += Math.sin(f.w) * .3; if (f.y > H + 5){ f.y = -5; f.x = Math.random() * W; } cx.beginPath(); cx.arc(f.x, f.y, f.r, 0, 7); cx.fill(); }
  raf = fl.length && !document.hidden ? requestAnimationFrame(snow) : 0;
}
function startSnow(){
  fl = S.snow && winter() && !RM ? Array.from({length:Math.round(Math.min(55, W / 8))}, () => ({x:Math.random() * W, y:Math.random() * H, r:.6 + Math.random() * 1.8, s:.18 + Math.random() * .5, w:Math.random() * 6})) : [];
  cx.clearRect(0, 0, W, H); if (fl.length && !raf) raf = requestAnimationFrame(snow);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return; if (fl.length && !raf) raf = requestAnimationFrame(snow);
  const k = dkey(new Date()); if (k !== today){ today = k; open = null; day = getDay(today); render(); }
});

/* ---------- start ---------- */
render(); startSnow(); readHash();
if (!S.seen){ S.seen = true; saveSet();
  show('Welcome to Morsel', `<div class="stack"><p class="tip">Log meals with a photo, a sentence, or one tap. Everything stays in this browser.</p>
   <ol class="hk"><li><b>Settings</b> → add your profile and tap <b>Suggest goals</b>.</li><li>Add an <b>Anthropic API key</b> to unlock photo estimates.</li><li>On iPhone: Share → <b>Add to Home Screen</b>.</li></ol></div>`,
   '<div class="two"><button class="btn" data-close>Later</button><button class="btn pri" id="toSet">Set up</button></div>');
}
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
