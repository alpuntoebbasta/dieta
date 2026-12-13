'use strict';

const DAYS = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì'];
const SHORT = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven'];
const MEALS = [
  { key: 'colazione', label: 'Colazione' },
  { key: 'spuntino1', label: 'Spuntino mattina' },
  { key: 'pranzo', label: 'Pranzo' },
  { key: 'spuntino2', label: 'Spuntino pomeriggio' },
  { key: 'cena', label: 'Cena' }
];
const TITLES = { oggi: 'Oggi', settimana: 'Settimana', spesa: 'Spesa', cucina: 'Cucina', ricette: 'Ricette', settings: 'Impostazioni' };
const FILTERS = ['Tutte', 'Pranzo/Cena', 'Colazione', 'Spuntino', 'Congelabili'];

const state = {
  cfg: loadJSON('cfg', { url: '', token: '' }),
  data: loadJSON('data', null),
  day: null,
  view: 'oggi',
  filter: 'Tutte'
};

const $ = (sel, root = document) => root.querySelector(sel);

// ---------- utilità ----------

function loadJSON(key, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return v == null ? fallback : v;
  } catch (e) {
    return fallback;
  }
}

function saveJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* spazio esaurito */ }
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

function nice(n) {
  return n == null ? '—' : Number(n).toLocaleString('it-IT', { maximumFractionDigits: 1 });
}

function setStatus(text, kind = '') {
  const el = $('#status');
  el.textContent = text;
  el.className = 'status ' + kind;
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function todayIndex() {
  const d = new Date().getDay(); // 0 domenica … 6 sabato
  return d >= 1 && d <= 5 ? d - 1 : -1;
}

function recipe(name) {
  if (!state.data || !name) return null;
  return state.data.ricette.find((r) => r.nome === name) || null;
}

// Moltiplica le quantità di un elenco di ingredienti per il numero di porzioni.
function scaleIngredients(text, n) {
  if (n === 1) return text;
  return text.replace(/½|\d+(?:[.,]\d+)?/g, (m, offset, whole) => {
    if (whole[offset + m.length] === '%') return m;
    const v = m === '½' ? 0.5 : Number(m.replace(',', '.'));
    return nice(Math.round(v * n * 10) / 10);
  });
}

// ---------- rete ----------

async function call(payload) {
  if (!state.cfg.url || !state.cfg.token) throw new Error('config');
  const res = await fetch(state.cfg.url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(Object.assign({}, payload, { token: state.cfg.token }))
  });
  return res.json();
}

async function loadData() {
  setStatus('Aggiorno…');
  try {
    const r = await call({ action: 'data' });
    if (!r.ok) throw new Error(r.error);
    state.data = r.data;
    saveJSON('data', r.data);
    setStatus('');
  } catch (e) {
    if (e.message === 'config') { showView('settings'); setStatus('Configura lo script', 'warn'); return; }
    setStatus(state.data ? 'Offline: dati salvati' : 'Errore: ' + e.message, state.data ? 'warn' : 'error');
  }
  updateQueueInfo();
  render();
}

// Le spunte della spesa fatte senza rete partono appena torna la connessione.
async function flushQueue() {
  const q = loadJSON('queue', []);
  if (!q.length || !navigator.onLine) return;
  const remaining = [];
  for (const item of q) {
    try {
      const r = await call(item);
      if (!r.ok) setStatus('Errore: ' + r.error, 'error');
    } catch (e) {
      if (e instanceof TypeError) remaining.push(item);
    }
  }
  saveJSON('queue', remaining);
  updateQueueInfo();
}

function updateQueueInfo() {
  const n = loadJSON('queue', []).length;
  $('#queue-info').textContent = n ? `${n} spunte in attesa di rete.` : '';
  if (n) setStatus(`${n} in attesa di rete`, 'warn');
}

// ---------- Oggi ----------

function renderOggi() {
  const t = todayIndex();
  if (state.day == null) state.day = t >= 0 ? t : 0;
  const chips = $('#day-chips');
  chips.innerHTML = '';
  SHORT.forEach((label, i) => {
    const b = document.createElement('button');
    b.className = 'chip' + (i === state.day ? ' active' : '') + (i === t ? ' today' : '');
    b.textContent = label;
    b.addEventListener('click', () => { state.day = i; renderOggi(); });
    chips.appendChild(b);
  });

  const banner = $('#day-banner');
  const day = state.data.menu[state.day];
  const notes = [];
  if (t < 0) notes.push('Oggi è weekend: pasti liberi, con una porzione di proteine a ogni pasto. Qui sotto il menu della settimana.');
  if (day && day.daDove) notes.push('Da dove: ' + esc(day.daDove));
  banner.innerHTML = notes.map((n) => `<div class="banner">${n}</div>`).join('');

  const box = $('#day-meals');
  if (!day) { box.innerHTML = '<p class="muted">Il menu di questo giorno non c\'è ancora.</p>'; return; }
  box.innerHTML = `<div class="totals"><span>${esc(day.giorno)}</span><span>${nice(day.kcal)} kcal · ${nice(day.proteine)} g proteine</span></div>`;
  MEALS.forEach((m) => {
    const name = day[m.key];
    const r = recipe(name);
    const el = document.createElement('details');
    el.className = 'card meal';
    el.innerHTML = `<summary>
        <div class="meal-label">${m.label}</div>
        <div class="meal-name">${esc(name || '—')}</div>
        <div class="meal-macros">${r ? `${nice(r.kcal)} kcal · ${nice(r.proteine)} g proteine` : ''}</div>
      </summary>
      <div class="meal-body">${r ? `
        <h3>Ingredienti</h3><p>${esc(r.ingredienti)}</p>
        <h3>Come si fa</h3><p>${esc(r.come)}</p>
        ${r.note ? `<h3>Note</h3><p>${esc(r.note)}</p>` : ''}` : '<p class="muted">Ricetta non trovata nella scheda Ricette.</p>'}
      </div>`;
    box.appendChild(el);
  });
}

// ---------- Settimana ----------

function renderSettimana() {
  const box = $('#week');
  box.innerHTML = '';
  state.data.menu.forEach((d, i) => {
    const el = document.createElement('article');
    el.className = 'card week-day';
    el.innerHTML = `<h2>${esc(d.giorno)}<span>${nice(d.kcal)} kcal · ${nice(d.proteine)} g</span></h2>
      <div class="week-row"><b>Pranzo</b> ${esc(d.pranzo)}</div>
      <div class="week-row"><b>Cena</b> ${esc(d.cena)}</div>
      <div class="week-small">Colazione: ${esc(d.colazione)} · Spuntini: ${esc(d.spuntino1)}, ${esc(d.spuntino2)}</div>
      ${d.daDove ? `<div class="week-small">Da dove: ${esc(d.daDove)}</div>` : ''}`;
    el.addEventListener('click', () => { state.day = i; showView('oggi'); });
    box.appendChild(el);
  });
  const extra = document.createElement('p');
  extra.className = 'muted';
  extra.textContent = 'Sabato e domenica: pasti liberi, con una porzione di proteine a ogni pasto.';
  box.appendChild(extra);
}

// ---------- Spesa ----------

function renderSpesa() {
  const items = state.data.spesa;
  const withBox = items.filter((x) => x.haCasella);
  const done = withBox.filter((x) => x.preso).length;
  $('#shop-progress').textContent = `${done} su ${withBox.length} presi`;
  const hide = $('#hide-done').checked;
  const queued = new Set(loadJSON('queue', []).filter((q) => q.action === 'toggleSpesa').map((q) => q.row));
  const box = $('#shop');
  box.innerHTML = '';
  items.forEach((it) => {
    if (!it.haCasella) {
      const h = document.createElement('div');
      h.className = 'shop-group';
      h.textContent = it.prodotto;
      box.appendChild(h);
      return;
    }
    if (hide && it.preso) return;
    const el = document.createElement('label');
    el.className = 'card shop-item' + (it.preso ? ' done' : '') + (queued.has(it.row) ? ' queued' : '');
    el.innerHTML = `<input type="checkbox" ${it.preso ? 'checked' : ''}>
      <div class="what"><div class="name">${esc(it.prodotto)}</div>
      <div class="qty">${esc(it.quantita)}${it.per ? ' · ' + esc(it.per) : ''}</div></div>`;
    $('input', el).addEventListener('change', async (e) => {
      it.preso = e.target.checked;
      saveJSON('data', state.data);
      const payload = { action: 'toggleSpesa', row: it.row, prodotto: it.prodotto, preso: it.preso, id: uid() };
      // Una spunta più recente sulla stessa riga sostituisce quella in coda.
      const q = loadJSON('queue', []).filter((x) => !(x.action === 'toggleSpesa' && x.row === it.row));
      try {
        const r = await call(payload);
        if (!r.ok) setStatus('Errore: ' + r.error, 'error');
        saveJSON('queue', q);
      } catch (err) {
        if (err instanceof TypeError) { q.push(payload); saveJSON('queue', q); }
        else setStatus('Risposta non valida dallo script', 'error');
      }
      updateQueueInfo();
      renderSpesa();
    });
    box.appendChild(el);
  });
}

// ---------- Cucina ----------

function fromFreezer(daDove, meal) {
  const t = (daDove || '').toLowerCase();
  if (/tutto[^,;]*freezer/.test(t)) return true;
  if (meal === 'pranzo' && /pranzo[^,;]*freezer/.test(t)) return true;
  if (meal === 'cena' && /cena[^,;]*freezer/.test(t)) return true;
  return false;
}

// Dal menu ricava cosa cucinare nel weekend: un passo per ricetta, con le porzioni totali.
function buildPreps() {
  const map = new Map();
  state.data.menu.forEach((d, dayIdx) => {
    MEALS.forEach((m) => {
      const r = recipe(d[m.key]);
      if (!r || r.frigo == null) return; // senza giorni di frigo = si prepara al momento
      if (!map.has(r.nome)) map.set(r.nome, { r, porzioni: 0, freezer: 0, giorni: [], troppo: [] });
      const p = map.get(r.nome);
      p.porzioni++;
      p.giorni.push(SHORT[dayIdx]);
      const freezer = r.congelabile && fromFreezer(d.daDove, m.key);
      if (freezer) p.freezer++;
      // Cucinando domenica, lunedì è il giorno 1 di frigo.
      else if (dayIdx + 1 > r.frigo) p.troppo.push(DAYS[dayIdx]);
    });
  });
  const isOven = (r) => /forno|°C/i.test(r.come);
  return [...map.values()].sort((a, b) => {
    if (isOven(a.r) !== isOven(b.r)) return isOven(a.r) ? -1 : 1;
    return (b.r.tempo || 0) - (a.r.tempo || 0);
  });
}

// Se il foglio ha la scheda Preparazione, il piano scritto lì ha la precedenza sul calcolo automatico.
function renderPiano() {
  const plan = state.data.preparazione;
  $('#prep-intro').textContent = 'Il piano della settimana dalla scheda Preparazione del foglio. Spunta ogni passo quando è fatto.';
  const box = $('#preps');
  box.innerHTML = '';
  plan.forEach((p, i) => {
    const el = document.createElement('article');
    el.className = 'card prep' + (p.fatto ? ' done' : '');
    el.innerHTML = `<div class="prep-head">
        <div class="prep-num">${i + 1}</div>
        <div class="prep-title"><div class="meal-label">${esc(p.quando)}</div><h2>${esc(p.cosa)}</h2>
          ${p.tempo ? `<div class="meta">Tempo: ${esc(p.tempo)}</div>` : ''}</div>
        <input type="checkbox" class="prep-done" aria-label="Fatto" ${p.fatto ? 'checked' : ''}>
      </div>
      ${p.porzioni ? `<h3>Porzioni</h3><p>${esc(p.porzioni)}</p>` : ''}
      ${p.come ? `<h3>Come fare</h3><p>${esc(p.come)}</p>` : ''}`;
    $('.prep-done', el).addEventListener('change', async (e) => {
      p.fatto = e.target.checked;
      el.classList.toggle('done', p.fatto);
      saveJSON('data', state.data);
      const payload = { action: 'togglePrep', row: p.row, cosa: p.cosa, fatto: p.fatto, id: uid() };
      try {
        const r = await call(payload);
        if (!r.ok) setStatus('Errore: ' + r.error, 'error');
      } catch (err) {
        if (err instanceof TypeError) {
          const q = loadJSON('queue', []).filter((x) => !(x.action === 'togglePrep' && x.row === p.row));
          q.push(payload);
          saveJSON('queue', q);
          updateQueueInfo();
        } else setStatus('Risposta non valida dallo script', 'error');
      }
    });
    box.appendChild(el);
  });
  const note = document.createElement('p');
  note.className = 'muted';
  note.textContent = 'Ingredienti e procedimento di ogni piatto sono nella scheda Ricette.';
  box.appendChild(note);
}

function renderCucina() {
  if (state.data.preparazione && state.data.preparazione.length) { renderPiano(); return; }
  const preps = buildPreps();
  const weekKey = 'prep_' + state.data.menu.map((d) => d.pranzo + d.cena).join('|');
  const done = loadJSON(weekKey, {});
  $('#prep-intro').textContent = preps.length
    ? 'In ordine: prima quello che va in forno, così cuoce mentre prepari il resto sui fornelli. Spunta ogni piatto quando è porzionato.'
    : 'Nessuna preparazione per questo menu.';
  const box = $('#preps');
  box.innerHTML = '';
  preps.forEach((p, i) => {
    const r = p.r;
    const el = document.createElement('article');
    el.className = 'card prep' + (done[r.nome] ? ' done' : '');
    const frigo = p.porzioni - p.freezer;
    const storage = [frigo ? `${frigo} in frigo` : '', p.freezer ? `${p.freezer} in freezer` : ''].filter(Boolean).join(', ');
    const ingredienti = r.ingredienti.split(/,\s+/).map((x) => `<li>${esc(scaleIngredients(x, p.porzioni))}</li>`).join('');
    el.innerHTML = `<div class="prep-head">
        <div class="prep-num">${i + 1}</div>
        <div class="prep-title"><h2>${esc(r.nome)}</h2>
          <div class="meta">${p.porzioni} ${p.porzioni === 1 ? 'porzione' : 'porzioni'} (${p.giorni.join(', ')}) · ${storage}${r.tempo ? ` · ${r.tempo} min` : ''}</div>
          <div class="meta">${conservation(r)}</div></div>
        <input type="checkbox" class="prep-done" aria-label="Fatto" ${done[r.nome] ? 'checked' : ''}>
      </div>
      ${p.troppo.length ? `<div class="warn">Si conserva ${r.frigo} giorni in frigo: la porzione di ${p.troppo.join(' e ')} preparala la sera prima.</div>` : ''}
      <h3>Ingredienti per ${p.porzioni} ${p.porzioni === 1 ? 'porzione' : 'porzioni'}</h3><ul>${ingredienti}</ul>
      <h3>Come si fa</h3><p>${esc(r.come)}</p>
      ${r.note ? `<h3>Note</h3><p>${esc(r.note)}</p>` : ''}`;
    $('.prep-done', el).addEventListener('change', (e) => {
      done[r.nome] = e.target.checked;
      saveJSON(weekKey, done);
      el.classList.toggle('done', e.target.checked);
    });
    box.appendChild(el);
  });
}

// ---------- Ricette ----------

function conservation(r) {
  const frigo = r.frigo != null ? `Frigo: ${r.frigo} ${r.frigo === 1 ? 'giorno' : 'giorni'}` : 'Da preparare al momento';
  return `${frigo} · ${r.congelabile ? 'Congelabile' : 'Non congelabile'}`;
}

function renderRicette() {
  const chips = $('#recipe-filters');
  chips.innerHTML = '';
  FILTERS.forEach((f) => {
    const b = document.createElement('button');
    b.className = 'chip' + (f === state.filter ? ' active' : '');
    b.textContent = f === 'Pranzo/Cena' ? 'Pranzi e cene' : f === 'Spuntino' ? 'Spuntini' : f;
    b.addEventListener('click', () => { state.filter = f; renderRicette(); });
    chips.appendChild(b);
  });

  const q = $('#recipe-search').value.trim().toLowerCase();
  const inMenu = new Set();
  state.data.menu.forEach((d) => MEALS.forEach((m) => inMenu.add(d[m.key])));
  const list = state.data.ricette.filter((r) => {
    if (state.filter === 'Congelabili' && !r.congelabile) return false;
    if (!['Tutte', 'Congelabili'].includes(state.filter) && r.pasto !== state.filter) return false;
    if (q && !(r.nome + ' ' + r.ingredienti + ' ' + r.proteina).toLowerCase().includes(q)) return false;
    return true;
  });

  const box = $('#recipes');
  box.innerHTML = list.length ? '' : '<p class="muted">Nessuna ricetta trovata.</p>';
  list.forEach((r) => {
    const el = document.createElement('details');
    el.className = 'card meal';
    const tags = [
      inMenu.has(r.nome) ? '<span class="tag on">In menu</span>' : '',
      r.congelabile ? '<span class="tag">Congelabile</span>' : '<span class="tag off">Non congelabile</span>',
      r.voto != null ? `<span class="tag">Voto ${nice(r.voto)}</span>` : (r.provato ? '' : '<span class="tag off">Da provare</span>')
    ].join('');
    const ing = r.ingredienti.split(/,\s+/).map((x) => `<li>${esc(x)}</li>`).join('');
    el.innerHTML = `<summary>
        <div class="meal-label">${esc(r.pasto)}${r.proteina ? ' · ' + esc(r.proteina) : ''}</div>
        <div class="meal-name">${esc(r.nome)}</div>
        <div class="meal-macros">${nice(r.kcal)} kcal · ${nice(r.proteine)} g proteine${r.tempo ? ` · ${r.tempo} min` : ''}</div>
        <div class="tags">${tags}</div>
      </summary>
      <div class="meal-body">
        <h3>Ingredienti per 1 porzione</h3><ul>${ing}</ul>
        <h3>Come si fa</h3><p>${esc(r.come)}</p>
        <h3>Conservazione</h3><p>${conservation(r)}${r.congelabile ? '. Scongela in frigo la sera prima.' : '.'}</p>
        ${r.note ? `<h3>Note</h3><p>${esc(r.note)}</p>` : ''}
        ${r.costo != null ? `<h3>Costo stimato</h3><p>${nice(r.costo)} € a porzione</p>` : ''}
      </div>`;
    box.appendChild(el);
  });
}

// ---------- navigazione e avvio ----------

function render() {
  if (!state.data) return;
  if (state.view === 'oggi') renderOggi();
  if (state.view === 'settimana') renderSettimana();
  if (state.view === 'spesa') renderSpesa();
  if (state.view === 'cucina') renderCucina();
  if (state.view === 'ricette') renderRicette();
}

function showView(name) {
  state.view = name;
  document.querySelectorAll('.view').forEach((v) => { v.hidden = v.id !== 'view-' + name; });
  document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('active', b.dataset.view === name));
  $('#title').textContent = TITLES[name];
  render();
}

function init() {
  document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => showView(b.dataset.view)));
  $('#open-settings').addEventListener('click', () => showView('settings'));
  $('#hide-done').addEventListener('change', renderSpesa);
  $('#recipe-search').addEventListener('input', renderRicette);
  $('#reload').addEventListener('click', () => { loadData(); showView('oggi'); });

  $('#cfg-url').value = state.cfg.url;
  $('#cfg-token').value = state.cfg.token;
  $('#save-cfg').addEventListener('click', async () => {
    const url = $('#cfg-url').value.trim();
    const token = $('#cfg-token').value.trim();
    if (!url) { setStatus('Manca l\'indirizzo dello script', 'error'); return; }
    if (!token) { setStatus('Manca la chiave segreta', 'error'); return; }
    if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(url)) {
      setStatus('L\'indirizzo deve iniziare con https://script.google.com e finire con /exec', 'error');
      return;
    }
    state.cfg = { url, token };
    saveJSON('cfg', state.cfg);
    try {
      const r = await call({ action: 'data' });
      if (!r.ok) throw new Error(r.error);
      state.data = r.data;
      saveJSON('data', r.data);
      setStatus('Collegato al foglio', 'ok');
      showView('oggi');
    } catch (e) {
      setStatus('Non riesco a collegarmi: ' + e.message, 'error');
    }
  });

  window.addEventListener('online', flushQueue);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { flushQueue(); loadData(); }
  });

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

  if (!state.cfg.url || !state.cfg.token) { showView('settings'); setStatus('Configura lo script', 'warn'); return; }
  showView('oggi');
  flushQueue().then(loadData);
}

document.addEventListener('DOMContentLoaded', init);
