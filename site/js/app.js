/* MADD-Q v7 · Interfaz. Sin dependencias externas; todo local. */
'use strict';
const APP_VERSION = '8.1.0';

/* Integraciones opcionales: apagadas hasta que Raúl dé dominio y cuentas reales. */
const CONFIG = { sentryDsn: '', analyticsDomain: '' };

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, d = 2) => Number.isFinite(n) ? n.toLocaleString('es-MX', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—';
const money = (n) => Number.isFinite(n) ? n.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' }) : '—';
const num = (v) => { const x = parseFloat(String(v).replace(',', '.')); return Number.isFinite(x) ? x : NaN; };

/* ---------- Almacenamiento local (IndexedDB con respaldo en localStorage) ---------- */
const Store = (() => {
  const DB = 'maddq', OS = 'kv';
  let dbp = null;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      if (!('indexedDB' in window)) return rej(new Error('sin IndexedDB'));
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(OS);
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  async function get(k) {
    try { const db = await open(); return await new Promise((res, rej) => { const q = db.transaction(OS).objectStore(OS).get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); }
    catch { const v = localStorage.getItem('maddq:' + k); return v ? JSON.parse(v) : undefined; }
  }
  async function set(k, v) {
    try { const db = await open(); await new Promise((res, rej) => { const tx = db.transaction(OS, 'readwrite'); tx.objectStore(OS).put(v, k); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); return 'IndexedDB'; }
    catch { localStorage.setItem('maddq:' + k, JSON.stringify(v)); return 'localStorage'; }
  }
  async function clear() { try { const db = await open(); await new Promise(res => { const tx = db.transaction(OS, 'readwrite'); tx.objectStore(OS).clear(); tx.oncomplete = res; }); } catch {} Object.keys(localStorage).filter(k => k.startsWith('maddq:')).forEach(k => localStorage.removeItem(k)); }
  return { get, set, clear };
})();

const DEFAULT_STATE = () => ({
  v: 7,
  config: { taller: 'Taller Eléctrico Mecánico Muñoz', direccion: '', telefono: '', correo: '', tecnico: '', iva: 16, contraste: false },
  learn: {}, cases: [], customFaults: [], equipos: [], dictamenes: [], folioSeq: 0,
  draft: null
});
let S = DEFAULT_STATE();
let UI = { domain: 'electrico', symptoms: new Set(), autoSymptoms: new Set(), tests: {}, last: null };
let saveTimer = null;
function save() { clearTimeout(saveTimer); saveTimer = setTimeout(async () => { S.backend = await Store.set('state', S); }, 250); }

/* ---------- Toasts ---------- */
function toast(msg, type = '') { const box = $('#toasts'); while (box.children.length >= 3) box.firstChild.remove(); const t = document.createElement('div'); t.className = 'toast ' + type; t.textContent = msg; box.appendChild(t); setTimeout(() => t.remove(), 3600); }

/* ---------- Navegación ---------- */
const VIEWS = ['diagnostico', 'codigos', 'herramientas', 'equipos', 'dictamen', 'ajustes'];
function route() {
  const v = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'diagnostico';
  VIEWS.forEach(x => { $('#view-' + x).hidden = x !== v; });
  $$('#tabs a, #bottomnav a').forEach(a => a.classList.toggle('on', a.dataset.view === v));
  if (v === 'dictamen') renderDictamen();
  if (v === 'equipos') renderEquipos();
  if (v === 'ajustes') renderAjustes();
  window.scrollTo({ top: 0 });
}
function buildBottomNav() { $('#bottomnav').innerHTML = $('#tabs').innerHTML; }

/* ================= DIAGNÓSTICO ================= */
function allFaults() { return FAULTS.concat(S.customFaults); }
function renderDomains() {
  $('#domains').innerHTML = DOMAINS.map(d => `<button type="button" role="tab" data-d="${d.id}" class="${d.id === UI.domain ? 'on' : ''}" aria-selected="${d.id === UI.domain}"><span class="ic">${d.icon}</span>${esc(d.label)}</button>`).join('');
}
function renderChips() {
  const ids = Object.keys(SYMPTOMS).filter(id => SYMPTOMS[id].d === UI.domain);
  $('#chips').innerHTML = ids.map(id => `<button type="button" class="chip ${UI.symptoms.has(id) ? 'on' : ''} ${UI.autoSymptoms.has(id) ? 'auto' : ''}" data-s="${id}">${esc(SYMPTOMS[id].label)}</button>`).join('');
  $('#examples').innerHTML = (EXAMPLES[UI.domain] || []).map((e, i) => `<button type="button" data-ex="${i}">▸ ${esc(e)}</button>`).join('');
}
function currentTests() {
  return (TESTS[UI.domain] || []).concat(S.customFaults.filter(f => f.d === UI.domain && f.testId).map(f => ({ id: f.testId, label: 'Prueba OK: ' + f.prueba, faults: [f.id] })));
}
function renderTests() {
  $('#tests').innerHTML = currentTests().map(t => {
    const st = UI.tests[t.id] || '';
    return `<div class="test"><div class="tl">${esc(t.label)}</div><div class="tri" data-t="${t.id}">
      <button type="button" data-v="" class="${st === '' ? 'on' : ''}">—</button>
      <button type="button" data-v="ok" class="${st === 'ok' ? 'on' : ''}">OK</button>
      <button type="button" data-v="falla" class="${st === 'falla' ? 'on' : ''}">Falla</button></div></div>`;
  }).join('');
}
function setDomain(d) {
  UI.domain = d; UI.symptoms.clear(); UI.autoSymptoms.clear(); UI.tests = {};
  renderDomains(); renderChips(); renderTests();
  if ($('#sintoma').value.trim()) syncTextSymptoms();
  runDiagnosis(true);
}
function syncTextSymptoms() {
  const found = detectSymptoms($('#sintoma').value, UI.domain);
  UI.autoSymptoms.forEach(s => { if (!found.includes(s)) UI.symptoms.delete(s); });
  UI.autoSymptoms = new Set(found);
  found.forEach(s => UI.symptoms.add(s));
  renderChips();
}
function runDiagnosis(silent = false, sync = true) {
  if (sync) syncTextSymptoms();
  const symptoms = [...UI.symptoms];
  const r = diagnose({ domain: UI.domain, symptoms, testStates: UI.tests, learn: S.learn, customFaults: S.customFaults });
  UI.last = { ...r, symptoms, domain: UI.domain, equipo: $('#equipo').value.trim(), texto: $('#sintoma').value.trim(), tests: { ...UI.tests } };
  if (!symptoms.length) {
    $('#results').innerHTML = `<div class="empty"><img src="assets/img/sello_160.png" alt="" width="72" height="72"><p>${$('#sintoma').value.trim() ? 'No reconocí síntomas en el texto. Marque los síntomas abajo de la descripción o use otras palabras.' : 'Describa la falla o marque síntomas y presione <b>Diagnosticar</b>.'}</p></div>`;
    $('#next-test').innerHTML = ''; $('#entropy').textContent = 'Incertidumbre —';
    if (!silent && $('#sintoma').value.trim()) toast('No reconocí síntomas; márquelos a mano.', 'warn');
    return;
  }
  const pct = r.Hmax > 0 ? Math.round(100 * r.H / r.Hmax) : 0;
  $('#entropy').textContent = `Incertidumbre ${fmt(r.H, 2)} bits · ${pct}%`;
  $('#next-test').innerHTML = r.next && r.next.gain > 0.01 ? `<div class="next">Siguiente mejor prueba: <b>${esc(r.next.test.label)}</b><br><span class="muted">Reduce la incertidumbre en ~${fmt(r.next.gain, 2)} bits en promedio (ganancia de información).</span></div>` : '';
  const shown = r.ranked.filter(x => x.p >= 0.005 || x.ruledOut).slice(0, 8);
  $('#results').innerHTML = shown.map((x, i) => `
    <article class="hyp ${i === 0 && !x.ruledOut ? 'top' : ''} ${x.ruledOut ? 'out' : ''}">
      <div class="hyp-h"><div><div class="hyp-sub">${esc(x.f.sub)}${x.f.custom ? ' · del taller' : ''}</div>
        <div class="hyp-name">${esc(x.f.name)}${x.ruledOut ? '<span class="tag ok">Descartada por prueba</span>' : ''}${x.confirmedByTest ? '<span class="tag bad">Prueba con falla</span>' : ''}${(S.learn[x.f.id]?.n) ? `<span class="tag info">${S.learn[x.f.id].n} caso(s) del taller</span>` : ''}</div></div>
        <div class="hyp-p">${fmt(x.p * 100, 1)}%</div></div>
      <div class="bar"><i style="width:${Math.max(1, x.p * 100).toFixed(1)}%"></i></div>
      <dl>
        <dt>Coincide</dt><dd>${x.matched.length ? x.matched.map(s => esc(SYMPTOMS[s]?.label || s)).join(' · ') : '<span class="muted">ningún síntoma marcado</span>'}</dd>
        <dt>Prueba</dt><dd>${esc(x.f.prueba)}</dd>
        <dt>Acción</dt><dd>${esc(x.f.accion)}</dd>
      </dl>
      <div class="actions"><button class="btn sm gold" data-confirm="${x.f.id}" type="button">✓ Confirmar falla</button><button class="btn sm ghost" data-todic="${x.f.id}" type="button">Al dictamen</button></div>
    </article>`).join('');
}
function confirmFault(id) {
  const f = allFaults().find(x => x.id === id); if (!f || !UI.last) return;
  const L = S.learn[id] || (S.learn[id] = { n: 0, s: {} });
  L.n++; UI.last.symptoms.forEach(s => { L.s[s] = (L.s[s] || 0) + 1; });
  S.cases.unshift({ fecha: new Date().toISOString(), faultId: id, faultName: f.name, domain: UI.domain, equipo: UI.last.equipo, texto: UI.last.texto, symptoms: UI.last.symptoms });
  save(); updateKPIs(); runDiagnosis(true);
  toast('Caso confirmado. El motor aprendió de este diagnóstico.', 'ok');
}
function updateKPIs() { $('#kpi-cases').textContent = S.cases.length; $('#kpi-faults').textContent = allFaults().length; }

/* Dictado por voz (si el navegador lo permite) */
let rec = null;
function toggleVoice() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return toast('Este navegador no permite dictado. Use el micrófono del teclado.', 'warn');
  if (rec) { rec.stop(); return; }
  rec = new SR(); rec.lang = 'es-MX'; rec.interimResults = false;
  rec.onresult = (e) => { const t = [...e.results].map(r => r[0].transcript).join(' '); const ta = $('#sintoma'); ta.value = (ta.value ? ta.value + ', ' : '') + t; runDiagnosis(); };
  rec.onend = () => { rec = null; $('#btn-voice').textContent = '🎙 Dictar'; };
  rec.onerror = () => toast('No se pudo usar el micrófono.', 'warn');
  rec.start(); $('#btn-voice').textContent = '■ Detener';
}

/* Enseñar falla nueva */
function openTeach() {
  const ids = Object.keys(SYMPTOMS).filter(id => SYMPTOMS[id].d === UI.domain);
  $('#teach-chips').innerHTML = ids.map(id => `<button type="button" class="chip ${UI.symptoms.has(id) ? 'on' : ''}" data-s="${id}">${esc(SYMPTOMS[id].label)}</button>`).join('');
  $('#teach-form').reset(); $('#dlg-teach').showModal();
}
function saveTeach() {
  const fd = new FormData($('#teach-form'));
  const sel = $$('#teach-chips .chip.on').map(b => b.dataset.s);
  if (!sel.length) { toast('Marque al menos un síntoma.', 'warn'); return false; }
  const id = 'TALLER_' + Date.now().toString(36).toUpperCase();
  const s = {}; sel.forEach(x => s[x] = 0.8);
  S.customFaults.push({ id, d: UI.domain, sub: fd.get('sub').trim(), name: fd.get('name').trim(), s, prueba: fd.get('prueba').trim(), accion: fd.get('accion').trim(), custom: true, testId: 'TT_' + id });
  save(); updateKPIs(); renderTests(); runDiagnosis(true); toast('Falla guardada en el catálogo del taller.', 'ok'); return true;
}

/* ================= CÓDIGOS ================= */
function renderDTC() {
  const c = $('#dtc-in').value.trim();
  if (!c) { $('#dtc-out').innerHTML = ''; return; }
  const r = decodeDTC(c);
  if (!r.valid) { $('#dtc-out').innerHTML = c.length >= 5 ? `<div class="res warn">Formato no válido. Debe ser letra P, C, B o U seguida de 4 caracteres (ej. P0301).</div>` : ''; return; }
  $('#dtc-out').innerHTML = `<div class="res ${r.desc ? 'ok' : ''}"><div class="big">${esc(r.code)}</div>
    <div>${r.desc ? `<b>${esc(r.desc)}</b>` : '<span class="muted">No está en la tabla local de códigos genéricos. Consulte el manual del fabricante.</span>'}</div>
    <div class="k" style="margin-top:.4rem">Sistema: ${esc(r.system)} · ${esc(r.origin)}${r.sub ? ' · Grupo: ' + esc(r.sub) : ''}</div>
    <div class="actions"><button class="btn sm ghost" type="button" data-addmed="${esc('Código ' + r.code + (r.desc ? ': ' + r.desc : ''))}">Al dictamen</button></div></div>`;
}
function renderDTCList() {
  const q = norm($('#dtc-search').value);
  const rows = Object.entries(DTC).filter(([k, v]) => !q || norm(k + ' ' + v).includes(q)).slice(0, 80);
  $('#dtc-list').innerHTML = rows.map(([k, v]) => `<button type="button" data-code="${k}"><b>${k}</b><span>${esc(v)}</span></button>`).join('') || '<p class="muted">Sin resultados.</p>';
}
function renderFMI() {
  const f = parseInt($('#fmi-in').value, 10), spn = $('#spn-in').value.trim();
  if (!Number.isFinite(f)) { $('#fmi-out').innerHTML = ''; return; }
  const txt = f >= 0 && f <= 21 ? FMI[f] : f === 31 ? 'Condición existe / no disponible' : f >= 22 && f <= 30 ? 'Reservado por SAE' : null;
  $('#fmi-out').innerHTML = txt ? `<div class="res ok"><div class="big">${spn ? 'SPN ' + esc(spn) + ' · ' : ''}FMI ${f}</div><div><b>${esc(txt)}</b></div>
    <div class="actions"><button class="btn sm ghost" type="button" data-addmed="${esc((spn ? 'SPN ' + spn + ' ' : '') + 'FMI ' + f + ': ' + txt)}">Al dictamen</button></div></div>` : `<div class="res warn">El FMI va de 0 a 31.</div>`;
}

/* ================= HERRAMIENTAS ================= */
const TOOLS = [
  { id: 'ohm', title: 'Ley de Ohm y potencia', sub: 'Escriba dos valores cualesquiera.', fields: [['V', 'Voltaje (V)'], ['I', 'Corriente (A)'], ['R', 'Resistencia (Ω)'], ['P', 'Potencia (W)']],
    ref: 'V = I·R · P = V·I',
    calc(v) { const r = ohm({ V: num(v.V), I: num(v.I), R: num(v.R), P: num(v.P) }); if (!r) return null;
      const line = `Ohm: V=${fmt(r.V)} V, I=${fmt(r.I, 3)} A, R=${fmt(r.R, 3)} Ω, P=${fmt(r.P)} W`;
      return { cls: 'ok', html: `<div class="grid-in"><div><span class="k">Voltaje</span><div class="big">${fmt(r.V)} V</div></div><div><span class="k">Corriente</span><div class="big">${fmt(r.I, 3)} A</div></div><div><span class="k">Resistencia</span><div class="big">${fmt(r.R, 3)} Ω</div></div><div><span class="k">Potencia</span><div class="big">${fmt(r.P)} W</div></div></div>`, line }; } },
  { id: 'vd', title: 'Caída de tensión en cable', sub: 'Cobre. Considera ida y vuelta si el retorno es por cable.', fields: [['amps', 'Corriente (A)'], ['len', 'Longitud de ida (m)'], ['awg', 'Calibre', 'awg'], ['sys', 'Sistema (V)', 'sel:12,24,127,220,440'], ['temp', 'Temperatura del cable (°C)', '', '20'], ['lim', 'Límite (%)', 'sel:3,10'], ['rt', 'Retorno', 'sel:Por cable (×2),Por chasis (×1)']],
    ref: 'R = ρ·L/A, ρCu(20 °C) = 1.724×10⁻⁸ Ω·m, α = 0.00393/°C. Guía común: 3% circuitos críticos, 10% no críticos.',
    calc(v) { const a = num(v.amps), L = num(v.len), mm2 = num(v.awg), sys = num(v.sys); if (![a, L, mm2, sys].every(Number.isFinite)) return null;
      const r = voltageDrop({ amps: a, lengthOneWay: L, mm2, systemV: sys, tempC: Number.isFinite(num(v.temp)) ? num(v.temp) : 20, roundTrip: !String(v.rt).includes('chasis'), limitPct: num(v.lim) });
      const awg = AWG.find(x => x[1] === mm2);
      const line = `Caída de tensión: ${fmt(r.drop, 3)} V (${fmt(r.pct, 2)}%) con ${fmt(a, 1)} A en ${fmt(L, 1)} m calibre ${awg ? awg[0] + ' AWG' : fmt(mm2) + ' mm²'} → ${r.ok ? 'dentro' : 'fuera'} del límite ${v.lim}%`;
      return { cls: r.ok ? 'ok' : 'bad', html: `<div class="big">${fmt(r.drop, 3)} V · ${fmt(r.pct, 2)}%</div><div>${r.ok ? '✓ Dentro del límite' : '✗ Excede el límite'} de ${esc(v.lim)}% · Resistencia ${fmt(r.R * 1000, 2)} mΩ · Pérdida ${fmt(r.watts, 1)} W</div><div class="k">${r.suggest ? `Calibre mínimo que cumple: <b>${r.suggest[0]} AWG</b> (${r.suggest[1]} mm²)` : 'Ningún calibre de la tabla cumple; acorte el tramo o use cable en paralelo.'}</div>`, line }; } },
  { id: 'bat', title: 'Batería: carga y prueba', sub: 'Plomo-ácido. Mida en reposo (≥2 h sin cargar ni arrancar).', fields: [['nom', 'Sistema', 'sel:12,24'], ['ocv', 'Voltaje en reposo (V)'], ['load', 'Voltaje a ½ CCA, 15 s (V) — opcional'], ['temp', 'Temperatura batería (°C)', '', '25'], ['ah', 'Capacidad (Ah) — opcional'], ['ma', 'Consumo en reposo (mA) — opcional']],
    ref: 'Tabla BCI a ~26.7 °C (12.65 V = 100%, 12.24 V = 50%, 11.89 V = 0%). Prueba de carga: mín. 9.6 V a ≥21 °C (por batería de 12 V). Baterías AGM leen algo más alto.',
    calc(v) { const nom = num(v.nom), ocv = num(v.ocv); if (!Number.isFinite(ocv)) return null;
      const soc = batterySOC(ocv, nom); let html = `<div class="big">${fmt(soc, 0)}% de carga</div><div>${soc >= 75 ? '✓ Carga suficiente para probar' : '⚠ Recargar antes de la prueba de carga'}</div>`;
      let cls = soc >= 75 ? 'ok' : 'warn', line = `Batería: ${fmt(ocv)} V en reposo ≈ ${fmt(soc, 0)}% de carga`;
      const lv = num(v.load), t = Number.isFinite(num(v.temp)) ? num(v.temp) : 25;
      if (Number.isFinite(lv)) { const min = loadTestMin(t) * nom / 12; const ok = lv >= min; cls = ok ? cls : 'bad';
        html += `<div style="margin-top:.4rem">Prueba de carga: ${fmt(lv)} V vs mínimo ${fmt(min)} V a ${fmt(t, 0)} °C → <b>${ok ? 'PASA' : 'NO PASA'}</b></div>`; line += `; prueba de carga ${fmt(lv)} V (mín. ${fmt(min)} V) ${ok ? 'pasa' : 'no pasa'}`; }
      const ah = num(v.ah), ma = num(v.ma);
      if (Number.isFinite(ah) && Number.isFinite(ma) && ma > 0) { const h = parasiticHours(ah, ma, 50); html += `<div class="k" style="margin-top:.4rem">Con ${fmt(ma, 0)} mA en reposo, una batería de ${fmt(ah, 0)} Ah llega a 50% en ~${fmt(h / 24, 1)} días (estimado ideal; con batería usada o frío es menos).</div>`; line += `; consumo en reposo ${fmt(ma, 0)} mA (~${fmt(h / 24, 1)} días a 50%)`; }
      return { cls, html, line }; } },
  { id: 'chg', title: 'Sistema de carga (alternador)', sub: 'Motor a ~2000 rpm. Mida en bornes de la batería.', fields: [['nom', 'Sistema', 'sel:12,24'], ['v0', 'Sin consumidores (V)'], ['v1', 'Con luces, A/C y ventilador (V)']],
    ref: 'Rango típico de referencia 13.5–14.8 V (12 V) / 27.0–29.6 V (24 V). Confirme con el fabricante; algunos sistemas con carga inteligente varían.',
    calc(v) { const nom = num(v.nom), v0 = num(v.v0), v1 = num(v.v1); if (!Number.isFinite(v0)) return null;
      const c0 = chargingCheck(v0, nom); let bad = c0.state !== 'ok';
      let html = `<div class="big">${fmt(v0)} V</div><div>Sin consumidores: <b>${c0.state === 'ok' ? 'en rango' : c0.state === 'bajo' ? 'BAJO (no carga suficiente)' : 'ALTO (sobrecarga, revisar regulador)'}</b> · rango ${c0.lo}–${c0.hi} V</div>`;
      let line = `Carga: ${fmt(v0)} V sin consumidores (${c0.state})`;
      if (Number.isFinite(v1)) { const c1 = chargingCheck(v1, nom); bad = bad || c1.state !== 'ok'; html += `<div>Con consumidores: ${fmt(v1)} V → <b>${c1.state === 'ok' ? 'en rango' : c1.state.toUpperCase()}</b> (caída ${fmt(v0 - v1)} V)</div>`; line += `, ${fmt(v1)} V con consumidores (${c1.state})`; }
      return { cls: bad ? 'bad' : 'ok', html, line }; } },
  { id: 'tri', title: 'Motor trifásico: desbalance', sub: 'Voltajes entre fases (y corrientes, opcional).', fields: [['a', 'V L1-L2'], ['b', 'V L2-L3'], ['c', 'V L3-L1'], ['ia', 'I L1 (A) — opcional'], ['ib', 'I L2 (A)'], ['ic', 'I L3 (A)']],
    ref: 'NEMA MG-1: desbalance = desviación máx. del promedio / promedio × 100. Hasta 1% sin reducción; arriba de 5% no operar sin consultar al fabricante. Factores de la curva (aprox.): 2% → 0.95, 3% → 0.88, 4% → 0.82, 5% → 0.75.',
    calc(v) { const a = num(v.a), b = num(v.b), c = num(v.c); if (![a, b, c].every(Number.isFinite)) return null;
      const u = unbalance(a, b, c), d = nemaDerate(u.pct);
      const cls = u.pct <= 1 ? 'ok' : u.pct <= 5 ? 'warn' : 'bad';
      let html = `<div class="big">${fmt(u.pct, 2)}% desbalance</div><div>Promedio ${fmt(u.avg, 1)} V · desviación máx. ${fmt(u.dev, 1)} V</div><div>${u.pct <= 1 ? '✓ Sin reducción de carga' : d ? `⚠ Operar a máx. <b>${fmt(d * 100, 1)}%</b> de la potencia de placa (curva NEMA)` : '✗ Más de 5%: no operar, corregir alimentación'}</div>`;
      let line = `Trifásico: ${fmt(a, 0)}/${fmt(b, 0)}/${fmt(c, 0)} V → desbalance ${fmt(u.pct, 2)}%${d && u.pct > 1 ? `, operar a ≤${fmt(d * 100, 1)}% de placa` : ''}`;
      const ia = num(v.ia), ib = num(v.ib), ic = num(v.ic);
      if ([ia, ib, ic].every(Number.isFinite)) { const ui = unbalance(ia, ib, ic); html += `<div style="margin-top:.4rem">Desbalance de corriente: <b>${fmt(ui.pct, 1)}%</b> (promedio ${fmt(ui.avg, 1)} A). Suele ser varias veces mayor que el de voltaje; si rota con las fases de alimentación, la causa es la red; si se queda en la misma terminal, es el motor.</div>`; line += `; corriente ${fmt(ia, 1)}/${fmt(ib, 1)}/${fmt(ic, 1)} A (desbalance ${fmt(ui.pct, 1)}%)`; }
      return { cls, html, line }; } },
  { id: 'pwr', title: 'Potencia y corriente de motor', sub: 'Trifásico o monofásico.', fields: [['ph', 'Fases', 'sel:3,1'], ['V', 'Voltaje (V)'], ['I', 'Corriente medida (A) — para potencia'], ['pf', 'Factor de potencia', '', '0.85'], ['hp', 'HP de placa — para corriente esperada'], ['eff', 'Eficiencia', '', '0.88']],
    ref: 'P = √3·V·I·FP (3φ) · P = V·I·FP (1φ). I = HP·746 / (η·√3·V·FP). Para protecciones use siempre la corriente de placa.',
    calc(v) { const ph = num(v.ph), V = num(v.V), I = num(v.I), pf = num(v.pf), hp = num(v.hp), eff = num(v.eff); if (!Number.isFinite(V)) return null;
      let html = '', line = '';
      if (Number.isFinite(I) && Number.isFinite(pf)) { const kw = ph === 3 ? threePhasePower(V, I, pf).kw : V * I * pf / 1000; html += `<div class="big">${fmt(kw, 2)} kW · ${fmt(kw / 0.746, 2)} HP eléctricos</div>`; line += `Potencia: ${fmt(kw, 2)} kW con ${fmt(I, 1)} A a ${fmt(V, 0)} V`; }
      if (Number.isFinite(hp) && Number.isFinite(eff) && Number.isFinite(pf)) { const ie = motorCurrent(hp, V, eff, pf, ph); html += `<div>Corriente esperada a plena carga: <b>${fmt(ie, 1)} A</b>${Number.isFinite(I) ? ` · medida ${fmt(100 * I / ie, 0)}% de la esperada` : ''}</div>`; line += (line ? '; ' : '') + `corriente esperada ${fmt(ie, 1)} A para ${fmt(hp, 1)} HP`; }
      return html ? { cls: 'ok', html, line } : null; } },
  { id: 'meg', title: 'Aislamiento (Megger) · IEEE 43', sub: 'Lectura a 1 min y 10 min, devanado completo.', fields: [['r1', 'R a 1 min (MΩ)'], ['r10', 'R a 10 min (MΩ) — opcional'], ['t', 'Temperatura del devanado (°C)', '', '25'], ['type', 'Tipo de devanado', 'sel:Alambre (aleatorio) o < 1 kV,Bobina preformada > 1 kV (post-1970),Anterior a 1970 / campo'], ['kv', 'Voltaje nominal (kV)', '', '0.44'], ['cls', 'Clase térmica', 'sel:F,B,H,A']],
    ref: 'IEEE 43-2013: mínimos a 1 min corregidos a 40 °C: 5 MΩ (aleatorio / < 1 kV), 100 MΩ (preformado post-1970), kV+1 (antiguos). IP mínimo 2.0 (clase B o superior), 1.5 (clase A); no aplica si R1 > 5000 MΩ. Corrección aprox.: la resistencia se reduce a la mitad por cada 10 °C.',
    calc(v) { const r1 = num(v.r1); if (!Number.isFinite(r1)) return null;
      const type = String(v.type).startsWith('Alambre') ? 'random' : String(v.type).startsWith('Bobina') ? 'form' : 'old';
      const r = insulation({ r1, r10: num(v.r10), tempC: Number.isFinite(num(v.t)) ? num(v.t) : 25, type, kv: num(v.kv) || 0, thermalClass: v.cls });
      const bad = !r.okIR || r.okPI === false;
      let html = `<div class="big">${fmt(r.r1_40, 1)} MΩ a 40 °C</div><div>Mínimo: ${fmt(r.min, 1)} MΩ → <b>${r.okIR ? 'ACEPTABLE' : 'BAJO: secar/limpiar y repetir; no aplicar alto voltaje'}</b></div>`;
      let line = `Megger: ${fmt(r1, 1)} MΩ a ${v.t} °C (${fmt(r.r1_40, 1)} MΩ a 40 °C, mín. ${fmt(r.min, 1)}) ${r.okIR ? 'aceptable' : 'bajo'}`;
      if (r.pi != null) { html += `<div>Índice de polarización: <b>${fmt(r.pi, 2)}</b> ${!r.piApplies ? '(no aplica: R1 > 5000 MΩ)' : r.okPI ? `✓ ≥ ${r.piMin}` : `✗ < ${r.piMin}, aislamiento húmedo o contaminado`}</div>`; line += `; IP ${fmt(r.pi, 2)}`; }
      return { cls: bad ? 'bad' : 'ok', html, line }; } },
  { id: 'res', title: 'Resistencia de devanados', sub: 'Mida entre terminales con micro-ohmímetro, a la misma temperatura.', fields: [['a', 'R T1-T2 (Ω)'], ['b', 'R T2-T3 (Ω)'], ['c', 'R T3-T1 (Ω)']],
    ref: 'Compare contra mediciones anteriores del mismo motor o de uno igual. Una lectura claramente distinta indica espiras en corto, conexión floja o bobina abierta.',
    calc(v) { const a = num(v.a), b = num(v.b), c = num(v.c); if (![a, b, c].every(Number.isFinite)) return null;
      const r = resistanceImbalance(a, b, c);
      return { cls: r.pct < 2 ? 'ok' : 'warn', html: `<div class="big">${fmt(r.pct, 2)}% desviación</div><div>Promedio ${fmt(r.avg, 4)} Ω · diferencia máx-mín ${fmt(r.spreadPct, 2)}%</div>`, line: `Resistencia devanados: ${a}/${b}/${c} Ω → desviación ${fmt(r.pct, 2)}% del promedio` }; } }
];
function fieldHTML(tid, [k, label, type = '', def = '']) {
  const id = `f-${tid}-${k}`;
  if (type === 'awg') return `<label class="field"><span>${label}</span><select id="${id}" data-k="${k}">${AWG.map(([g, mm]) => `<option value="${mm}" ${g === '10' ? 'selected' : ''}>${g} AWG · ${mm} mm²</option>`).join('')}</select></label>`;
  if (type.startsWith('sel:')) return `<label class="field"><span>${label}</span><select id="${id}" data-k="${k}">${type.slice(4).split(',').map(o => `<option>${esc(o)}</option>`).join('')}</select></label>`;
  return `<label class="field"><span>${label}</span><input id="${id}" data-k="${k}" inputmode="decimal" value="${esc(def)}" autocomplete="off"></label>`;
}
function renderTools() {
  $('#tools').innerHTML = TOOLS.map(t => `<form class="card tool" data-tool="${t.id}" novalidate><h2>${esc(t.title)}</h2><p class="tsub">${esc(t.sub)}</p>
    <div class="grid-in">${t.fields.map(f => fieldHTML(t.id, f)).join('')}</div><div class="out" data-out></div><p class="ref">${esc(t.ref)}</p></form>`).join('');
  $$('#tools form').forEach(f => { f.addEventListener('input', () => calcTool(f)); f.addEventListener('submit', e => e.preventDefault()); });
}
function calcTool(form) {
  const t = TOOLS.find(x => x.id === form.dataset.tool); const v = {};
  $$('[data-k]', form).forEach(i => v[i.dataset.k] = i.value);
  let r = null; try { r = t.calc(v); } catch (e) { console.warn(e); }
  const out = $('[data-out]', form);
  out.innerHTML = r ? `<div class="res ${r.cls}">${r.html}<div class="actions"><button class="btn sm ghost" type="button" data-addmed="${esc(r.line)}">Al dictamen</button></div></div>` : '';
}
function addToDictamen(line) {
  const d = draft(); d.medic = (d.medic ? d.medic.trimEnd() + '\n' : '') + '• ' + line; save();
  toast('Agregado a «Pruebas y mediciones» del dictamen.', 'ok');
}

/* ================= EQUIPOS ================= */
function renderEquipos() {
  $('#eq-list').innerHTML = S.equipos.length ? S.equipos.map((e, i) => {
    let st = '';
    if (Number.isFinite(e.intervalo) && e.intervalo > 0 && Number.isFinite(e.ultimo)) {
      const prox = e.ultimo + e.intervalo, falta = prox - e.lectura;
      st = falta <= 0 ? `<span class="tag bad">Servicio vencido por ${fmt(-falta, 0)} ${e.unidad}</span>` : falta <= e.intervalo * 0.1 ? `<span class="tag" style="background:rgba(240,180,41,.15);color:var(--warn)">Próximo en ${fmt(falta, 0)} ${e.unidad}</span>` : `<span class="tag ok">Próximo a ${fmt(prox, 0)} ${e.unidad}</span>`;
    }
    return `<div class="item"><div><b>${esc(e.equipo)}</b> ${st}<div class="meta">${esc(e.cliente)}${e.tel ? ' · ' + esc(e.tel) : ''}${e.serie ? ' · ' + esc(e.serie) : ''} · lectura ${fmt(e.lectura, 0)} ${e.unidad}${e.notas ? ' · ' + esc(e.notas) : ''}</div></div>
      <div class="r"><button class="btn sm ghost" data-eqdic="${i}" type="button">Dictamen</button><button class="btn sm ghost" data-eqsvc="${i}" type="button" title="Registrar servicio hecho hoy">Servicio hecho</button><button class="btn sm danger" data-eqdel="${i}" type="button" aria-label="Eliminar">✕</button></div></div>`;
  }).join('') : '<p class="muted">Aún no hay equipos.</p>';
  $('#case-list').innerHTML = S.cases.length ? S.cases.slice(0, 50).map(c => `<div class="item"><div><b>${esc(c.faultName)}</b><div class="meta">${new Date(c.fecha).toLocaleString('es-MX')} · ${esc(c.equipo || 'sin equipo')} · ${esc(DOMAINS.find(d => d.id === c.domain)?.label || '')}</div><div class="meta">${esc(c.texto || c.symptoms.map(s => SYMPTOMS[s]?.label).join(', '))}</div></div></div>`).join('') : '<p class="muted">Confirme diagnósticos para que el motor aprenda del taller.</p>';
}

/* ================= DICTAMEN ================= */
function newFolio() { S.folioSeq++; const d = new Date(); return `MQ-${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(S.folioSeq).padStart(3, '0')}`; }
function today() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function draft() { if (!S.draft) { S.draft = { folio: newFolio(), fecha: today(), cliente: '', tel: '', equipo: '', serie: '', sintoma: '', diag: '', medic: '', concl: '', lines: [{ c: '', q: 1, p: 0 }], iva: true, garantia: '' }; save(); } return S.draft; }
const DIC_FIELDS = ['folio', 'fecha', 'cliente', 'tel', 'equipo', 'serie', 'sintoma', 'diag', 'medic', 'concl', 'garantia'];
function renderDictamen() {
  const d = draft();
  DIC_FIELDS.forEach(k => { const el = $('#dic-' + k); if (el && document.activeElement !== el) el.value = d[k] || ''; });
  $('#dic-iva').checked = !!d.iva;
  $('#quote').innerHTML = `<div class="qline lbl"><span>Concepto</span><span>Cant.</span><span>P. unitario</span><span></span></div>` + d.lines.map((l, i) => `<div class="qline" data-i="${i}"><input data-q="c" value="${esc(l.c)}" placeholder="Refacción o mano de obra"><input data-q="q" inputmode="decimal" value="${esc(l.q)}"><input data-q="p" inputmode="decimal" value="${esc(l.p)}"><button type="button" data-qdel="${i}" aria-label="Quitar">✕</button></div>`).join('');
  renderPaper();
  $('#dic-list').innerHTML = S.dictamenes.length ? S.dictamenes.map((x, i) => `<div class="item"><div><b>${esc(x.folio)}</b> · ${esc(x.cliente || 'sin cliente')}<div class="meta">${esc(x.fecha)} · ${esc(x.equipo)} · ${money(totals(x).total)}</div></div><div class="r"><button class="btn sm ghost" data-dicopen="${i}" type="button">Abrir</button><button class="btn sm danger" data-dicdel="${i}" type="button" aria-label="Eliminar">✕</button></div></div>`).join('') : '<p class="muted">Sin dictámenes guardados.</p>';
}
function totals(d) { const sub = d.lines.reduce((a, l) => a + (num(l.q) || 0) * (num(l.p) || 0), 0); const ivaP = num(S.config.iva) || 0; const iva = d.iva ? sub * ivaP / 100 : 0; return { sub, iva, total: sub + iva, ivaP }; }
function paperHTML(d) {
  const c = S.config, t = totals(d);
  const lines = d.lines.filter(l => l.c || num(l.p));
  return `<div class="paper">
    <div class="ph"><img src="assets/img/sello_160.png" alt=""><div><div class="t1">${esc(c.taller || 'Taller')}</div><div class="t2">${esc(c.direccion || '')}${c.direccion && (c.telefono || c.correo) ? ' · ' : ''}${esc(c.telefono || '')}${c.telefono && c.correo ? ' · ' : ''}${esc(c.correo || '')}</div><div class="t2">Dictamen técnico · MADD-Q · RMV Séptimo Ángel</div></div>
      <div class="fol">Folio<b>${esc(d.folio)}</b>${esc(d.fecha ? new Date(d.fecha + 'T12:00').toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' }) : '')}</div></div>
    <div class="kv"><div><span>Cliente:</span> ${esc(d.cliente)}</div><div><span>Teléfono:</span> ${esc(d.tel)}</div><div><span>Equipo:</span> ${esc(d.equipo)}</div><div><span>Serie / placas / lectura:</span> ${esc(d.serie)}</div></div>
    <h4>Falla reportada</h4><pre>${esc(d.sintoma)}</pre>
    <h4>Diagnóstico</h4><pre>${esc(d.diag)}</pre>
    <h4>Pruebas y mediciones</h4><pre>${esc(d.medic)}</pre>
    <h4>Conclusión y trabajo recomendado</h4><pre>${esc(d.concl)}</pre>
    ${lines.length ? `<h4>Cotización</h4><table><thead><tr><th>Concepto</th><th class="n">Cant.</th><th class="n">P. unit.</th><th class="n">Importe</th></tr></thead><tbody>
      ${lines.map(l => `<tr><td>${esc(l.c)}</td><td class="n">${fmt(num(l.q) || 0, 0)}</td><td class="n">${money(num(l.p) || 0)}</td><td class="n">${money((num(l.q) || 0) * (num(l.p) || 0))}</td></tr>`).join('')}
      <tr class="tot"><td colspan="3" class="n">Subtotal</td><td class="n">${money(t.sub)}</td></tr>
      ${d.iva ? `<tr class="tot"><td colspan="3" class="n">IVA ${fmt(t.ivaP, 0)}%</td><td class="n">${money(t.iva)}</td></tr>` : ''}
      <tr class="tot"><td colspan="3" class="n">Total</td><td class="n">${money(t.total)}</td></tr></tbody></table>` : ''}
    ${d.garantia ? `<p style="font-size:11px;margin-top:.5rem">${esc(d.garantia)}</p>` : ''}
    <div class="foot"><div>Técnico responsable<br><b>${esc(c.tecnico || '')}</b></div><div>Cliente<br><b>${esc(d.cliente || '')}</b></div></div>
    <p class="legal">Diagnóstico elaborado con apoyo del motor MADD-Q y verificado por el técnico con las pruebas descritas. Los porcentajes del motor son orientativos para ordenar pruebas.</p></div>`;
}
function renderPaper() { $('#paper').innerHTML = paperHTML(draft()).replace(/^<div class="paper">|<\/div>$/g, ''); }
function diagToDictamen(id) {
  const d = draft(), L = UI.last; if (!L) return;
  const f = allFaults().find(x => x.id === id);
  const top = L.ranked.filter(x => !x.ruledOut).slice(0, 3).map(x => `${x.f.name} (${fmt(x.p * 100, 0)}%)`).join('; ');
  d.equipo = d.equipo || L.equipo; d.sintoma = L.texto || L.symptoms.map(s => SYMPTOMS[s].label).join(', ');
  d.diag = `Falla probable: ${f.name} (${f.sub}).\nHipótesis consideradas: ${top}.`;
  const tl = currentTests().filter(t => L.tests[t.id]).map(t => `• ${t.label}: ${L.tests[t.id] === 'ok' ? 'OK' : 'con falla'}`);
  if (tl.length) d.medic = (d.medic ? d.medic.trimEnd() + '\n' : '') + tl.join('\n');
  d.concl = d.concl || `Prueba de confirmación: ${f.prueba}\nTrabajo recomendado: ${f.accion}`;
  save(); location.hash = '#dictamen'; toast('Diagnóstico pasado al dictamen.', 'ok');
}
function printDictamen() { $('#print-root').innerHTML = paperHTML(draft()); setTimeout(() => window.print(), 50); }
function saveDictamen() {
  const d = draft(); const i = S.dictamenes.findIndex(x => x.folio === d.folio);
  const copy = JSON.parse(JSON.stringify(d)); if (i >= 0) S.dictamenes[i] = copy; else S.dictamenes.unshift(copy);
  save(); renderDictamen(); toast('Dictamen ' + d.folio + ' guardado.', 'ok');
}

/* ================= AJUSTES ================= */
function applyContrast() { document.body.classList.toggle('hc', !!S.config.contraste); if (window.MADDQ_NODES) window.MADDQ_NODES.setEnabled(!S.config.contraste); }
async function renderAjustes() {
  const f = $('#cfg-form'); Object.entries(S.config).forEach(([k, v]) => { const el = f.elements[k]; if (!el) return; if (el.type === 'checkbox') el.checked = !!v; else el.value = v ?? ''; });
  let info = `Guardado en: ${S.backend || 'IndexedDB'} · ${S.cases.length} casos · ${S.dictamenes.length} dictámenes · ${S.equipos.length} equipos.`;
  if (navigator.storage?.estimate) { try { const e = await navigator.storage.estimate(); info += ` Uso: ${fmt((e.usage || 0) / 1024, 0)} KB.`; } catch {} }
  $('#storage-info').textContent = info;
  $('#about').innerHTML = `<p><b>MADD-Q v${APP_VERSION}</b> · Motor Algorítmico de Diagnóstico y Dictamen. Marca: RMV · Séptimo Ángel. Acceso protegido.</p>
   <p>Cómo decide el motor:</p><ul>
    <li><b>Bayes ingenuo</b>: combina síntomas y pruebas; cada falla tiene pesos de partida que se ajustan con los casos que el taller confirma (aprendizaje Beta).</li>
    <li><b>Siguiente mejor prueba</b>: elige la prueba que más reduce la incertidumbre (ganancia de información de Shannon).</li>
    <li>Supone una falla principal a la vez; los pesos de partida son criterio de taller, no estadísticas publicadas.</li></ul>
   <p>Referencias de las calculadoras: IEEE 43-2013 (aislamiento), NEMA MG-1 (desbalance), tabla BCI de estado de carga, SAE J2012 (OBD-II), SAE J1939 (FMI).</p>
   <p>Funciona sin internet una vez abierta en el equipo. Los datos del taller (casos, equipos, dictámenes) se quedan en este dispositivo; sólo el registro de solicitudes y la administración usan el servidor del taller. No hay analítica ni monitoreo.</p>
   ${S.config.correo ? `<p>Comentarios: <a href="mailto:${esc(S.config.correo)}?subject=${encodeURIComponent('MADD-Q comentarios')}">${esc(S.config.correo)}</a></p>` : ''}`;
}
function exportBackup() {
  const blob = new Blob([JSON.stringify({ app: 'MADD-Q', version: APP_VERSION, exportado: new Date().toISOString(), state: S }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `maddq-respaldo-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
async function importBackup(file) {
  try { const j = JSON.parse(await file.text()); const st = j.state || j; if (!st.config || !Array.isArray(st.cases)) throw new Error('formato');
    S = Object.assign(DEFAULT_STATE(), st); save(); applyContrast(); updateKPIs(); renderAjustes(); setDomain(UI.domain); toast('Respaldo importado.', 'ok'); }
  catch { toast('El archivo no es un respaldo válido de MADD-Q.', 'bad'); }
}

/* ================= PWA ================= */
function registerSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  navigator.serviceWorker.register('sw.js').then(reg => {
    reg.addEventListener('updatefound', () => { const nw = reg.installing; nw?.addEventListener('statechange', () => { if (nw.state === 'installed' && navigator.serviceWorker.controller) showUpdate(nw); }); });
  }).catch(e => console.warn('SW', e));
  let reloaded = false; navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded && window.__maddqUpdating) { reloaded = true; location.reload(); } });
}
function showUpdate(worker) {
  const b = document.createElement('div'); b.className = 'update'; b.innerHTML = 'Hay una versión nueva <button type="button">Actualizar</button>';
  b.querySelector('button').onclick = () => { window.__maddqUpdating = true; worker.postMessage('skipWaiting'); };
  document.body.appendChild(b);
}
function netStatus() { const on = navigator.onLine; $('#net').classList.toggle('off', !on); $('#net b').textContent = on ? 'EN LÍNEA' : 'SIN RED · OK'; }

/* ================= Eventos ================= */
function bind() {
  window.addEventListener('hashchange', route);
  window.addEventListener('online', netStatus); window.addEventListener('offline', netStatus);
  $('#domains').addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (b) setDomain(b.dataset.d); });
  $('#chips').addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (!b) return; const s = b.dataset.s;
    if (UI.symptoms.has(s)) { UI.symptoms.delete(s); UI.autoSymptoms.delete(s); } else UI.symptoms.add(s);
    runDiagnosisNoSync(); renderChips(); });
  $('#examples').addEventListener('click', e => { const b = e.target.closest('[data-ex]'); if (!b) return; $('#sintoma').value = EXAMPLES[UI.domain][+b.dataset.ex]; runDiagnosis(); });
  $('#tests').addEventListener('click', e => { const b = e.target.closest('.tri button'); if (!b) return; const t = b.parentElement.dataset.t; if (b.dataset.v) UI.tests[t] = b.dataset.v; else delete UI.tests[t]; renderTests(); runDiagnosisNoSync(); });
  let deb; $('#sintoma').addEventListener('input', () => { clearTimeout(deb); deb = setTimeout(() => runDiagnosis(true), 400); });
  $('#btn-diag').addEventListener('click', () => { runDiagnosis(); if (window.innerWidth < 900) $('.results-card').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  $('#btn-clear').addEventListener('click', () => { $('#sintoma').value = ''; $('#equipo').value = ''; setDomain(UI.domain); });
  $('#btn-voice').addEventListener('click', toggleVoice);
  $('#btn-teach').addEventListener('click', openTeach);
  $('#teach-chips').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) b.classList.toggle('on'); });
  $('#teach-form').addEventListener('submit', e => { if (e.submitter?.value === 'cancel') return; if (!$('#teach-form').reportValidity() || !saveTeach()) e.preventDefault(); });
  $('#results').addEventListener('click', e => { const c = e.target.closest('[data-confirm]'); if (c) return confirmFault(c.dataset.confirm); const d = e.target.closest('[data-todic]'); if (d) diagToDictamen(d.dataset.todic); });
  document.addEventListener('click', e => { const a = e.target.closest('[data-addmed]'); if (a) addToDictamen(a.dataset.addmed); });
  // Códigos
  $('#dtc-in').addEventListener('input', renderDTC); $('#dtc-search').addEventListener('input', renderDTCList);
  $('#dtc-list').addEventListener('click', e => { const b = e.target.closest('[data-code]'); if (b) { $('#dtc-in').value = b.dataset.code; renderDTC(); $('#dtc-in').scrollIntoView({ block: 'center', behavior: 'smooth' }); } });
  $('#fmi-in').addEventListener('input', renderFMI); $('#spn-in').addEventListener('input', renderFMI);
  // Equipos
  $('#eq-form').addEventListener('submit', e => { e.preventDefault(); const f = new FormData(e.target);
    S.equipos.unshift({ cliente: f.get('cliente').trim(), tel: f.get('tel').trim(), equipo: f.get('equipo').trim(), serie: f.get('serie').trim(), unidad: f.get('unidad'), lectura: num(f.get('lectura')), ultimo: num(f.get('ultimo')), intervalo: num(f.get('intervalo')), notas: f.get('notas').trim() });
    e.target.reset(); save(); renderEquipos(); fillEquipoList(); toast('Equipo guardado.', 'ok'); });
  $('#eq-list').addEventListener('click', e => {
    const del = e.target.closest('[data-eqdel]'), svc = e.target.closest('[data-eqsvc]'), dic = e.target.closest('[data-eqdic]');
    if (del && confirm('¿Eliminar este equipo?')) { S.equipos.splice(+del.dataset.eqdel, 1); save(); renderEquipos(); }
    if (svc) { const x = S.equipos[+svc.dataset.eqsvc]; const v = prompt('Lectura actual (' + x.unidad + ') al hacer el servicio:', x.lectura); if (v !== null && Number.isFinite(num(v))) { x.lectura = num(v); x.ultimo = num(v); save(); renderEquipos(); } }
    if (dic) { const x = S.equipos[+dic.dataset.eqdic]; const d = draft(); Object.assign(d, { cliente: x.cliente, tel: x.tel, equipo: x.equipo, serie: [x.serie, Number.isFinite(x.lectura) ? fmt(x.lectura, 0) + ' ' + x.unidad : ''].filter(Boolean).join(' · ') }); save(); location.hash = '#dictamen'; }
  });
  // Dictamen
  DIC_FIELDS.forEach(k => $('#dic-' + k)?.addEventListener('input', e => { draft()[k] = e.target.value; save(); renderPaper(); }));
  $('#dic-iva').addEventListener('change', e => { draft().iva = e.target.checked; save(); renderPaper(); });
  $('#quote').addEventListener('input', e => { const i = e.target.closest('.qline')?.dataset.i; if (i == null) return; draft().lines[+i][e.target.dataset.q] = e.target.value; save(); renderPaper(); });
  $('#quote').addEventListener('click', e => { const b = e.target.closest('[data-qdel]'); if (!b) return; const d = draft(); d.lines.splice(+b.dataset.qdel, 1); if (!d.lines.length) d.lines.push({ c: '', q: 1, p: 0 }); save(); renderDictamen(); });
  $('#btn-add-line').addEventListener('click', () => { draft().lines.push({ c: '', q: 1, p: 0 }); save(); renderDictamen(); });
  $('#btn-print').addEventListener('click', printDictamen);
  $('#btn-save-dic').addEventListener('click', saveDictamen);
  $('#btn-new-dic').addEventListener('click', () => { S.draft = null; draft(); renderDictamen(); toast('Nuevo dictamen ' + S.draft.folio); });
  $('#dic-list').addEventListener('click', e => { const o = e.target.closest('[data-dicopen]'), d = e.target.closest('[data-dicdel]');
    if (o) { S.draft = JSON.parse(JSON.stringify(S.dictamenes[+o.dataset.dicopen])); save(); renderDictamen(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    if (d && confirm('¿Eliminar este dictamen guardado?')) { S.dictamenes.splice(+d.dataset.dicdel, 1); save(); renderDictamen(); } });
  // Ajustes
  $('#cfg-form').addEventListener('submit', e => { e.preventDefault(); const f = e.target;
    ['taller', 'direccion', 'telefono', 'correo', 'tecnico'].forEach(k => S.config[k] = f.elements[k].value.trim());
    S.config.iva = num(f.elements.iva.value); if (!Number.isFinite(S.config.iva)) S.config.iva = 16;
    S.config.contraste = f.elements.contraste.checked; applyContrast(); save(); renderAjustes(); toast('Ajustes guardados.', 'ok'); });
  $('#btn-export').addEventListener('click', exportBackup);
  $('#imp').addEventListener('change', e => { const f = e.target.files[0]; if (f) importBackup(f); e.target.value = ''; });
  $('#btn-reset').addEventListener('click', async () => { if (!confirm('Esto borra casos, equipos, dictámenes y ajustes de ESTE dispositivo. ¿Exportó un respaldo?')) return; await Store.clear(); S = DEFAULT_STATE(); applyContrast(); updateKPIs(); setDomain(UI.domain); renderAjustes(); toast('Datos locales borrados.'); });
}
function runDiagnosisNoSync() { runDiagnosis(true, false); }
function fillEquipoList() { $('#equipos-list').innerHTML = S.equipos.map(e => `<option value="${esc(e.equipo)}">`).join(''); }

/* ================= Inicio ================= */
(async function init() {
  buildBottomNav(); bind();
  try { const st = await Store.get('state'); if (st && st.config) S = Object.assign(DEFAULT_STATE(), st, { config: Object.assign(DEFAULT_STATE().config, st.config) }); } catch (e) { console.warn(e); }
  applyContrast(); updateKPIs(); renderDomains(); renderChips(); renderTests(); renderTools(); renderDTCList();
  $('#fmi-list').innerHTML = FMI.map(x => `<li>${esc(x)}</li>`).join('') + '<li value="31">Condición existe / no disponible</li>';
  fillEquipoList(); netStatus(); route();
  document.documentElement.dataset.ready = '1';
  registerSW();
})();
