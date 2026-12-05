/* MADD-Q v7 · Motores de cálculo (funciones puras, verificables) */
'use strict';

const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');

/* ---------- Reconocimiento de síntomas en texto libre ---------- */
function detectSymptoms(text, domain) {
  const t = norm(text);
  const found = [];
  if (!t.trim()) return found;
  for (const [id, s] of Object.entries(SYMPTOMS)) {
    if (s.d !== domain) continue;
    if (s.kw.some(k => t.includes(norm(k)))) found.push(id);
  }
  return found;
}

/* ---------- Motor bayesiano ingenuo con aprendizaje Beta ----------
   P(f | síntomas, pruebas) ∝ P(f) · Π P(s|f) · Π P(prueba|f)
   P(f): (1 + casos confirmados de f) / Σ   (Laplace)
   P(s|f): (base·K + veces que s apareció en casos confirmados de f) / (K + casos de f)
   Síntoma no asociado a la falla: EPS. Pruebas: sensibilidad/especificidad SENS/SPEC supuestas. */
const ENGINE = { K: 4, EPS: 0.08, SENS: 0.97, SPEC: 0.97 };

function likelihood(f, sym, learn) {
  const base = f.s[sym] ?? ENGINE.EPS;
  const L = learn[f.id];
  if (!L || !L.n) return base;
  return (base * ENGINE.K + (L.s[sym] || 0)) / (ENGINE.K + L.n);
}

function testFactor(f, test, state) {
  const inSet = test.faults.includes(f.id);
  if (state === 'ok')    return inSet ? 1 - ENGINE.SENS : ENGINE.SPEC;
  if (state === 'falla') return inSet ? ENGINE.SENS : 1 - ENGINE.SPEC;
  return 1;
}

function entropy(ps) { return -ps.reduce((a, p) => a + (p > 0 ? p * Math.log2(p) : 0), 0); }

function posterior(faults, symptoms, testStates, tests, learn) {
  const logs = faults.map(f => {
    let lp = Math.log(1 + ((learn[f.id] && learn[f.id].n) || 0));
    for (const s of symptoms) lp += Math.log(likelihood(f, s, learn));
    for (const t of tests) { const st = testStates[t.id]; if (st) lp += Math.log(testFactor(f, t, st)); }
    return lp;
  });
  const m = Math.max(...logs);
  const ex = logs.map(l => Math.exp(l - m));
  const Z = ex.reduce((a, b) => a + b, 0);
  return ex.map(e => e / Z);
}

function diagnose({ domain, symptoms, testStates, learn, customFaults }) {
  const faults = FAULTS.concat(customFaults || []).filter(f => f.d === domain);
  const tests = (TESTS[domain] || []).concat((customFaults || []).filter(f => f.d === domain && f.testId).map(f => ({ id: f.testId, label: 'Prueba OK: ' + f.prueba, faults: [f.id] })));
  if (!symptoms.length) return { ranked: [], tests, H: null, next: null };
  const post = posterior(faults, symptoms, testStates, tests, learn);
  const ranked = faults.map((f, i) => ({
    f, p: post[i],
    matched: symptoms.filter(s => (f.s[s] ?? 0) > 0),
    ruledOut: tests.some(t => testStates[t.id] === 'ok' && t.faults.includes(f.id)),
    confirmedByTest: tests.some(t => testStates[t.id] === 'falla' && t.faults.includes(f.id))
  })).sort((a, b) => b.p - a.p);
  const H = entropy(post);
  // Siguiente mejor prueba: máxima ganancia de información esperada
  let next = null;
  for (const t of tests) {
    if (testStates[t.id]) continue;
    const pFail = faults.reduce((a, f, i) => a + post[i] * (t.faults.includes(f.id) ? ENGINE.SENS : 1 - ENGINE.SPEC), 0);
    const pf = posterior(faults, symptoms, { ...testStates, [t.id]: 'falla' }, tests, learn);
    const po = posterior(faults, symptoms, { ...testStates, [t.id]: 'ok' }, tests, learn);
    const gain = H - (pFail * entropy(pf) + (1 - pFail) * entropy(po));
    if (!next || gain > next.gain) next = { test: t, gain, pFail };
  }
  return { ranked, tests, H, Hmax: Math.log2(faults.length), next };
}

/* ---------- Calculadoras ---------- */
const CU_RHO20 = 1.724e-8;   // Ω·m, cobre recocido a 20 °C
const CU_ALPHA = 0.00393;    // 1/°C

function ohm({ V, I, R, P }) {
  const n = [V, I, R, P].filter(x => Number.isFinite(x)).length;
  if (n < 2) return null;
  if (Number.isFinite(V) && Number.isFinite(I)) { R = V / I; P = V * I; }
  else if (Number.isFinite(V) && Number.isFinite(R)) { I = V / R; P = V * V / R; }
  else if (Number.isFinite(V) && Number.isFinite(P)) { I = P / V; R = V * V / P; }
  else if (Number.isFinite(I) && Number.isFinite(R)) { V = I * R; P = I * I * R; }
  else if (Number.isFinite(I) && Number.isFinite(P)) { V = P / I; R = P / (I * I); }
  else if (Number.isFinite(R) && Number.isFinite(P)) { I = Math.sqrt(P / R); V = Math.sqrt(P * R); }
  return { V, I, R, P };
}

function wireResistance(mm2, meters, tempC = 20) {
  return CU_RHO20 * (1 + CU_ALPHA * (tempC - 20)) * meters / (mm2 * 1e-6);
}

function voltageDrop({ amps, lengthOneWay, mm2, systemV, tempC = 20, roundTrip = true, limitPct = 3 }) {
  const L = roundTrip ? 2 * lengthOneWay : lengthOneWay;
  const R = wireResistance(mm2, L, tempC);
  const drop = amps * R;
  const pct = 100 * drop / systemV;
  // calibre mínimo que cumple el límite
  let suggest = null;
  for (let i = AWG.length - 1; i >= 0; i--) {
    const d = amps * wireResistance(AWG[i][1], L, tempC);
    if (100 * d / systemV <= limitPct) { suggest = AWG[i]; break; }
  }
  return { R, drop, pct, ok: pct <= limitPct, suggest, watts: amps * amps * R };
}

/* Voltaje en reposo → estado de carga (12 V plomo-ácido inundada, ~26.7 °C; tabla BCI) */
const SOC_TABLE = [[11.89, 0], [12.06, 25], [12.24, 50], [12.45, 75], [12.65, 100]];
function batterySOC(v, nominal = 12) {
  const x = v * 12 / nominal;
  if (x <= SOC_TABLE[0][0]) return 0;
  if (x >= SOC_TABLE[SOC_TABLE.length - 1][0]) return 100;
  for (let i = 1; i < SOC_TABLE.length; i++) {
    const [v1, s1] = SOC_TABLE[i - 1], [v2, s2] = SOC_TABLE[i];
    if (x <= v2) return s1 + (s2 - s1) * (x - v1) / (v2 - v1);
  }
  return 100;
}
/* Prueba de carga a ½ CCA, 15 s: voltaje mínimo según temperatura (12 V) */
const LOAD_TABLE = [[-18, 8.5], [-7, 8.9], [-1, 9.1], [10, 9.4], [21, 9.6]];
function loadTestMin(tempC) {
  if (tempC >= 21) return 9.6;
  if (tempC <= -18) return 8.5;
  for (let i = 1; i < LOAD_TABLE.length; i++) {
    const [t1, v1] = LOAD_TABLE[i - 1], [t2, v2] = LOAD_TABLE[i];
    if (tempC <= t2) return v1 + (v2 - v1) * (tempC - t1) / (t2 - t1);
  }
  return 9.6;
}
function parasiticHours(ah, mA, toPct = 50) { return (ah * (toPct / 100)) / (mA / 1000); }

function chargingCheck(v, nominal = 12) {
  const lo = nominal === 24 ? 27.0 : 13.5, hi = nominal === 24 ? 29.6 : 14.8;
  return { lo, hi, state: v < lo ? 'bajo' : v > hi ? 'alto' : 'ok' };
}

/* NEMA MG-1: desbalance = desviación máx. del promedio / promedio × 100; reducción de carga por curva */
const DERATE = [[0, 1], [1, 1], [2, 0.95], [3, 0.88], [4, 0.82], [5, 0.75]];
function unbalance(a, b, c) {
  const avg = (a + b + c) / 3;
  const dev = Math.max(Math.abs(a - avg), Math.abs(b - avg), Math.abs(c - avg));
  return { avg, dev, pct: 100 * dev / avg };
}
function nemaDerate(pct) {
  if (pct > 5) return null;
  for (let i = 1; i < DERATE.length; i++) {
    const [p1, f1] = DERATE[i - 1], [p2, f2] = DERATE[i];
    if (pct <= p2) return f1 + (f2 - f1) * (pct - p1) / (p2 - p1);
  }
  return 0.75;
}
function threePhasePower(V, I, pf) { const kw = Math.sqrt(3) * V * I * pf / 1000; return { kw, hp: kw / 0.746, kva: Math.sqrt(3) * V * I / 1000 }; }
function motorCurrent(hp, V, eff, pf, phases = 3) {
  const watts = hp * 746 / eff;
  return phases === 3 ? watts / (Math.sqrt(3) * V * pf) : watts / (V * pf);
}

/* IEEE 43-2013: corrección a 40 °C (Kt aproximado, se duplica cada 10 °C), mínimos e índice de polarización */
function insulation({ r1, r10, tempC, type, kv, thermalClass }) {
  const kt = Math.pow(0.5, (40 - tempC) / 10);
  const r1_40 = r1 * kt;
  const min = type === 'form' ? 100 : type === 'random' ? 5 : (kv + 1);
  const pi = Number.isFinite(r10) && r1 > 0 ? r10 / r1 : null;
  const piMin = thermalClass === 'A' ? 1.5 : 2.0;
  const piApplies = r1 <= 5000;
  return { kt, r1_40, min, okIR: r1_40 >= min, pi, piMin, piApplies, okPI: pi == null || !piApplies ? null : pi >= piMin };
}

function resistanceImbalance(a, b, c) {
  const avg = (a + b + c) / 3, mx = Math.max(a, b, c), mn = Math.min(a, b, c);
  return { avg, pct: 100 * Math.max(mx - avg, avg - mn) / avg, spreadPct: 100 * (mx - mn) / avg };
}

/* OBD-II */
function decodeDTC(code) {
  const c = String(code || '').trim().toUpperCase();
  if (!/^[PCBU][0-3][0-9A-F]{3}$/.test(c)) return { valid: false };
  const sys = c[0], d2 = c[1], d3 = c[2];
  let origin;
  if (sys === 'P') origin = d2 === '0' || d2 === '2' ? 'Genérico SAE (igual en todas las marcas)' : d2 === '1' ? 'Específico del fabricante' : 'P3xxx: mixto (P3000–P33FF fabricante, P3400–P3FFF SAE)';
  else origin = d2 === '0' || d2 === '3' ? 'Genérico SAE' : 'Específico del fabricante';
  return { valid: true, code: c, system: DTC_SYSTEM[sys], origin, sub: sys === 'P' && (d2 === '0' || d2 === '1' || d2 === '2') ? DTC_P_SUB[d3] : null, desc: DTC[c] || null };
}

if (typeof module !== 'undefined') module.exports = { detectSymptoms, diagnose, posterior, entropy, ohm, voltageDrop, wireResistance, batterySOC, loadTestMin, parasiticHours, chargingCheck, unbalance, nemaDerate, threePhasePower, motorCurrent, insulation, resistanceImbalance, decodeDTC, ENGINE };
