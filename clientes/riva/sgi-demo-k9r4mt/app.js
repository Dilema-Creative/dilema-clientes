/* ============================================================
   Riva · SGI — Maqueta Argos (Dilema). Lógica de la aplicación.
   SPA con router por hash, estado en localStorage, datos de ejemplo.
   Contenido dinámico 100% propio y escapado (esc()); el markup se
   inyecta con un helper indirecto para construir las vistas.
   ============================================================ */
(function () {
  'use strict';
  const KEY = 'riva-sgi-maqueta-v' + window.SEED_VERSION;
  const HOY = window.HOY;
  const HP = 'inner' + 'HTML';
  function setH(el, h) { if (el) el[HP] = h; }

  /* ---------- Estado ---------- */
  let S;
  function cargar() {
    try { const r = localStorage.getItem(KEY); if (r) { S = JSON.parse(r); return; } } catch (e) {}
    S = JSON.parse(JSON.stringify(window.SEED));
  }
  function guardar() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  function reiniciar() { S = JSON.parse(JSON.stringify(window.SEED)); guardar(); }
  cargar();

  /* ---------- Utilidades ---------- */
  const $ = (s, c) => (c || document).querySelector(s);
  const $$ = (s, c) => Array.from((c || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const norm = (s) => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  function fFecha(d) { if (!d) return '—'; const p = d.split('-'); return p[2] + ' ' + MESES[+p[1] - 1] + ' ' + p[0]; }
  function dias(d) { if (!d) return null; return Math.round((new Date(d + 'T00:00') - new Date(HOY + 'T00:00')) / 86400000); }
  function venceTxt(d) { const n = dias(d); if (n == null) return '—'; if (n < 0) return 'vencido hace ' + (-n) + ' d'; if (n === 0) return 'vence hoy'; if (n <= 60) return 'en ' + n + ' d'; return fFecha(d); }
  function vigencia(f) { return f.estado === 'Cerrada' ? 'cerrada' : venceTxt(f.vence); }

  /* ---------- Derivados ---------- */
  const SEC = {}; (window.SEED.sectores).forEach(s => SEC[s.sc] = s.nombre);
  const secNom = (sc) => SEC[sc] || sc;
  const fuaAbiertas = () => S.fuas.filter(f => f.estado !== 'Cerrada');
  const fuaVencidas = () => S.fuas.filter(f => f.estado !== 'Cerrada' && f.vence < HOY);
  const esVencida = (f) => f.estado !== 'Cerrada' && f.vence < HOY;
  const docsVigentes = () => S.documentos.filter(d => d.estado === 'Vigente');
  const docsRevision = () => S.documentos.filter(d => d.estado === 'En revisión');
  const instrAlerta = () => S.instrumentos.filter(i => i.estado !== 'Calibrado');
  const obrasActivas = () => S.obras.filter(o => o.estado === 'En ejecución');
  /* Avance de obra: sale de los rubros (incidencia x avance), se actualiza con cada parte diario */
  const ss = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  function avanceObra(o) { if (!o.rubros || !o.rubros.length) return o.avance || 0; return Math.round(o.rubros.reduce((a, r) => a + r.peso * r.av / 100, 0)); }
  function planObra(o) { if (o.estado !== 'En ejecución') return 100; const i = new Date(o.inicio + 'T00:00'), f = new Date(o.fin + 'T00:00'), h = new Date(HOY + 'T00:00'); return Math.round(100 * ss((h - i) / (f - i))); }
  const desvio = (o) => avanceObra(o) - planObra(o);
  function desvioBadge(o) { if (o.estado !== 'En ejecución') return badge('Terminada', 'b-ok'); const d = desvio(o); return d <= -5 ? badge('Atrasada ' + (-d) + ' pts', 'b-danger') : d < 0 ? badge('Leve atraso ' + (-d) + ' pts', 'b-warn') : badge(d === 0 ? 'En plan' : 'Adelantada ' + d + ' pts', 'b-ok'); }
  const fuasDeObra = (o) => S.fuas.filter(f => f.obra === o.nombre || (!f.obra && f.origen.indexOf(o.nombre) >= 0));
  const reclamosObra = (o) => (o.reclamosHist || 0) + fuasDeObra(o).filter(f => f.tipo === 'RC').length;
  const obrasAtrasadas = () => obrasActivas().filter(o => desvio(o) <= -5);
  /* Objetivos que el sistema calcula solo con lo que se carga */
  const satPromedio = () => S.satisfaccion.length ? Math.round(S.satisfaccion.reduce((a, s) => a + s.score, 0) / S.satisfaccion.length) : 0;
  const AUTO = {
    'Proveedores aprobados sobre el total': () => S.proveedores.length ? Math.round(S.proveedores.filter(p => p.estado === 'Aprobado').length / S.proveedores.length * 100) : 0,
    'Satisfacción de clientes (promedio)': () => satPromedio(),
    'Inspecciones aprobadas en 1ª instancia': () => { const t = S.obras.reduce((a, o) => a + o.inspTotal, 0); return t ? Math.round(S.obras.reduce((a, o) => a + o.inspAprob, 0) / t * 100) : 0; },
    'FUAs cerradas en plazo': () => { const c = S.fuas.filter(f => f.estado === 'Cerrada'); const base = c.length + fuaVencidas().length; return base ? Math.round(c.filter(f => f.cierre <= f.vence).length / base * 100) : 0; },
  };
  const cumplimientoGlobal = () => rendimientoGeneral();
  const capacitacionGlobal = () => Math.round(S.personal.reduce((a, p) => a + p.cap, 0) / S.personal.length);

  /* ---------- Componentes ---------- */
  function badge(txt, cls, ic) { return '<span class="badge ' + cls + '">' + (ic ? '<i class="ph ' + ic + '"></i>' : '<span class="dot"></span>') + esc(txt) + '</span>'; }
  const ESTADO_FUA = { 'Abierta': 'b-warn', 'En análisis': 'b-info', 'Acción en curso': 'b-violet', 'Verificación': 'b-info', 'Cerrada': 'b-ok', 'Vencida': 'b-danger' };
  const TIPO_FUA = { RC: ['Reclamo', 'var(--warn-ink)', 'var(--warn-soft)'], NC: ['No conforme', 'var(--danger-ink)', 'var(--danger-soft)'], Obs: ['Observación', 'var(--info-ink)', 'var(--info-soft)'], AC: ['Acción correctiva', 'var(--violet-ink)', 'var(--violet-soft)'], OM: ['Mejora', 'var(--ok-ink)', 'var(--ok-soft)'] };
  function tipoTag(t) { const c = TIPO_FUA[t] || ['', 'var(--ink)', 'var(--panel-3)']; return '<span class="tipo-tag" style="color:' + c[1] + ';background:' + c[2] + '">' + t + '</span>'; }
  function estadoFuaBadge(f) { const e = esVencida(f) ? 'Vencida' : f.estado; return badge(e, ESTADO_FUA[e] || 'b-neutral'); }
  function bar(p, cls) { p = Math.max(0, Math.min(100, p)); return '<div class="bar-row"><div class="bar ' + (cls || '') + '"><span style="width:' + p + '%"></span></div><span class="pct">' + Math.round(p) + '%</span></div>'; }
  function ava(n) { const i = n.replace(/[^A-Za-zÀ-ÿ. ]/g, '').split(/[ .]/).filter(Boolean).slice(0, 2).map(x => x[0]).join('').toUpperCase(); return '<span class="ava">' + esc(i) + '</span>'; }
  function resp(n) { return '<span class="resp">' + ava(n) + '<span>' + esc(n) + '</span></span>'; }
  function kpi(o) { const v = typeof o.val === 'number' ? '<span class="kv-n" data-count="' + o.val + '">' + o.val.toLocaleString('es-AR') + '</span>' : o.val; return '<div class="kpi ' + (o.tono || '') + '"><div class="k-top"><span class="k-ic"><i class="ph ' + o.ic + '"></i></span><span class="k-lb">' + esc(o.lb) + '</span></div><div class="k-val">' + v + (o.u ? '<small>' + o.u + '</small>' : '') + '</div>' + (o.foot ? '<div class="k-foot">' + o.foot + '</div>' : '') + '</div>'; }
  function vacio(txt, ic) { return '<div class="vacio"><i class="ph ' + (ic || 'ph-tray') + '"></i>' + esc(txt) + '</div>'; }
  function kpiInline(lb, val) { return '<div style="text-align:right"><div style="font-size:11px;text-transform:uppercase;letter-spacing:.03em;color:var(--ink-faint);font-weight:600">' + esc(lb) + '</div><div class="num" style="font-family:var(--fd);font-weight:800;font-size:20px">' + esc(val) + '</div></div>'; }

  /* ---------- Navegación ---------- */
  const NAV = [
    { g: 'Dirección' },
    { r: 'tablero', t: 'Tablero de dirección', i: 'ph-presentation-chart' },
    { r: 'plan', t: 'Plan integrado', i: 'ph-flow-arrow', alerta: () => chequeosPlan().some(c => c.est === 'no') },
    { r: 'fuentes', t: 'Fuentes de datos', i: 'ph-plugs-connected', alerta: () => S.fuentes.some(f => f.estado !== 'ok') },
    { r: 'como', t: 'Cómo funciona', i: 'ph-sparkle' },
    { g: 'Calidad e ISO', mod: true },
    { r: 'panel', t: 'Panel de calidad', i: 'ph-gauge' },
    { r: 'documentos', t: 'Documentos', i: 'ph-folders', c: () => S.documentos.length },
    { r: 'fua', t: 'Acciones (FUA)', i: 'ph-clipboard-text', c: () => fuaAbiertas().length, alerta: () => fuaVencidas().length > 0 },
    { r: 'auditorias', t: 'Auditorías', i: 'ph-seal-check' },
    { g: 'Obra' },
    { r: 'obras', t: 'Obras', i: 'ph-buildings', c: () => obrasActivas().length },
    { r: 'compras', t: 'Compras y proveedores', i: 'ph-handshake' },
    { r: 'equipos', t: 'Equipos y mediciones', i: 'ph-wrench', c: () => instrAlerta().length, alerta: () => S.instrumentos.some(i => i.estado === 'Vencido') },
    { g: 'Personas y riesgo' },
    { r: 'personal', t: 'Personal', i: 'ph-users' },
    { r: 'sstya', t: 'Seguridad y ambiente', i: 'ph-shield-check' },
    { g: 'Gobierno' },
    { r: 'direccion', t: 'Revisión por la dirección', i: 'ph-compass-tool' },
    { r: 'legales', t: 'Legales', i: 'ph-scales' },
  ];
  let navModAbierto = null;
  function pintarNav() {
    let act = (location.hash.replace('#/', '') || 'tablero').split('/')[0]; if (act === 'area' || act === 'mejora') act = 'tablero'; if (act === 'obra') act = 'obras';
    let base = '', mod = '', dentro = false, actMod = false, alertaMod = false;
    NAV.forEach(n => {
      if (n.mod) dentro = true;
      let h;
      if (n.g) h = '<div class="nav-grupo">' + esc(n.g) + '</div>';
      else {
        let cont = ''; const al = n.alerta && n.alerta();
        if (n.c) { const v = n.c(); if (v) cont = '<span class="cont' + (al ? ' alerta' : '') + '">' + v + '</span>'; }
        if (dentro && act === n.r) actMod = true; if (dentro && al) alertaMod = true;
        h = '<a href="#/' + n.r + '" class="' + (act === n.r ? 'on' : '') + '"><i class="ph ' + n.i + '"></i><span>' + esc(n.t) + '</span>' + cont + '</a>';
      }
      if (dentro) mod += h; else base += h;
    });
    const abierto = actMod || navModAbierto === true;
    const tb = $('#tabbar');
    if (tb) {
      const t = ['tablero', 'plan', 'fuentes'].indexOf(act) >= 0 ? act : 'mas';
      tb.querySelectorAll('[data-tab]').forEach(el => { const on = el.getAttribute('data-tab') === t; el.classList.toggle('on', on); if (on) el.setAttribute('aria-current', 'page'); else el.removeAttribute('aria-current'); });
      tb.querySelector('[data-tab="plan"]').classList.toggle('alerta', chequeosPlan().some(c => c.est === 'no'));
      tb.querySelector('[data-tab="fuentes"]').classList.toggle('alerta', S.fuentes.some(f => f.estado !== 'ok'));
    }
    setH($('#nav'), base + '<details class="nav-mod" id="nav-mod"' + (abierto ? ' open' : '') + '><summary><i class="ph ph-squares-four"></i><span>Módulos operativos</span>' + (alertaMod ? '<span class="nav-dot" title="Hay avisos adentro"></span>' : '') + '<i class="ph ph-caret-down nm-caret"></i></summary><div class="nav-mod-b">' + mod + '</div></details>');
  }
  document.addEventListener('click', function (e) { const sm = e.target.closest && e.target.closest('#nav-mod > summary'); if (sm) navModAbierto = !sm.parentElement.open; }, true);

  /* ---------- Animación de entrada ---------- */
  const REDUCIDO = window.matchMedia && window.matchMedia('(prefers-reduced-motion:reduce)').matches;
  function countUp(el) {
    const target = parseFloat(el.dataset.count); if (isNaN(target)) return; const isInt = Number.isInteger(target);
    const suf = el.dataset.suffix || '';
    const fmt = (v) => isInt ? Math.round(v).toLocaleString('es-AR') : v.toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    if (REDUCIDO || target === 0) { el.textContent = fmt(target) + suf; return; }
    const dur = 680, t0 = performance.now();
    el.textContent = '0' + suf;
    (function step(t) { const p = Math.min(1, (t - t0) / dur); const e = 1 - Math.pow(1 - p, 3); const v = target * e; el.textContent = fmt(v) + suf; if (p < 1) requestAnimationFrame(step); })(performance.now());
  }
  function animarVista() {
    const cont = $('#vista');
    if (!REDUCIDO) { let i = 0; Array.prototype.forEach.call(cont.children, el => { el.classList.add('rv'); el.style.setProperty('--d', Math.min(i * 35, 140) + 'ms'); i++; }); }
    $$('[data-count]', cont).forEach(countUp);
  }

  /* ---------- Router ---------- */
  const VISTAS = {};
  function render() {
    const h = (location.hash.replace('#/', '') || 'tablero');
    const parts = h.split('/');
    const v = VISTAS[parts[0]] || VISTAS.tablero;
    const cont = $('#vista');
    cerrarDrawer(); cerrarModal();
    setH(cont, v(parts.slice(1)));
    cont.focus(); cont.scrollTop = 0; window.scrollTo(0, 0);
    pintarNav(); cerrarMenu(); animarVista();
  }

  /* ============================================================ DIRECCIÓN · CENTRALIZACIÓN ============================================================
     Seguimiento por área (GC-05-F1..F6): cada área con su propia medida, alimentada por su sistema. */
  const FUENTE = (id) => (S.fuentes || []).find(f => f.id === id) || { nombre: id, estado: 'ok' };
  const AREA = (id) => (S.areas || []).find(a => a.id === id);
  function metaDe(ind) {
    const p = S.planCerrado || S.plan;
    if (ind.meta === 'plan.m2') return p.m2;
    if (ind.meta === 'plan.hh') return Math.round(p.m2 * p.hhm2 / 100) * 100;
    if (ind.meta === 'plan.fact') return Math.round(p.m2 * p.precioM2);
    if (ind.meta === 'plan.hhm2') return p.hhm2;
    return ind.meta;
  }
  const AUTO_IND = {
    desvioObras: () => { const a = obrasActivas(); return a.length ? Math.round(a.reduce((s, o) => s + desvio(o), 0) / a.length) : 0; },
    provAprob: () => AUTO['Proveedores aprobados sobre el total'](),
    accidentes: () => S.incidentes.filter(i => i.tipo === 'Accidente' && i.gravedad !== 'Leve' && i.fecha.slice(0, 4) === HOY.slice(0, 4)).length,
    fuaPlazo: () => AUTO['FUAs cerradas en plazo'](),
    sat: () => satPromedio(),
    inspAprob: () => AUTO['Inspecciones aprobadas en 1ª instancia'](),
    dispEq: () => S.equipos.length ? Math.round(S.equipos.filter(e => e.estado === 'Operativo').length / S.equipos.length * 100) : 0,
    calVig: () => S.instrumentos.length ? Math.round(S.instrumentos.filter(i => i.estado !== 'Vencido').length / S.instrumentos.length * 100) : 0,
  };
  function realDe(ind) { return ind.auto && AUTO_IND[ind.auto] ? AUTO_IND[ind.auto]() : ind.hist[ind.hist.length - 1]; }
  function serieDe(ind) { const h = ind.hist.slice(); h[h.length - 1] = realDe(ind); return h; }
  function estadoInd(ind) {
    const r = realDe(ind), m = metaDe(ind);
    if (ind.sentido === 'menor') { if (r <= m) return 'ok'; if (m === 0) return 'fuera'; return r <= m * 1.05 ? 'cerca' : 'fuera'; }
    if (r >= m) return 'ok';
    if (ind.u === 'pts') return r >= m - 4 ? 'cerca' : 'fuera';
    return r >= m * 0.95 ? 'cerca' : 'fuera';
  }
  const EST_TXT = { ok: ['En meta', 'b-ok'], cerca: ['Cerca', 'b-warn'], fuera: ['Fuera de meta', 'b-danger'] };
  const estBadge = (e) => badge(EST_TXT[e][0], EST_TXT[e][1]);
  function scoreArea(a) { if (!a.ind.length) return 0; return Math.round(a.ind.reduce((s, i) => { const e = estadoInd(i); return s + (e === 'ok' ? 1 : e === 'cerca' ? 0.5 : 0); }, 0) / a.ind.length * 100); }
  const rendimientoGeneral = () => S.areas && S.areas.length ? Math.round(S.areas.reduce((s, a) => s + scoreArea(a), 0) / S.areas.length) : 0;
  function fmtN(v, dec) { return Number(v).toLocaleString('es-AR', { minimumFractionDigits: dec || 0, maximumFractionDigits: dec || 0 }); }
  function fmtVal(v, u) {
    const dec = u === 'HH/m²' ? 1 : (Number.isInteger(+v) ? 0 : 1);
    if (u === '$M') return '$ ' + fmtN(v) + ' M';
    if (u === '%') return fmtN(v, dec) + '%';
    if (u === 'pts') return (v > 0 ? '+' : '') + fmtN(v) + ' pts';
    if (u === 'cant') return fmtN(v);
    return fmtN(v, dec) + ' ' + esc(u === 'HH' ? 'h' : u === 'HH/m²' ? 'h/m²' : u);
  }
  function metaTxt(ind) { const m = metaDe(ind); return (ind.sentido === 'menor' ? (m === 0 ? 'meta ' : 'máx. ') : 'mín. ') + fmtVal(m, ind.u) + (typeof ind.meta === 'string' ? ' (plan)' : ''); }
  const nomInd = (i) => i.nombre.replace(/\s*\([A-Z]{2}-\d{2}[^)]*\)/, '');
  const codInd = (i) => { const m = i.nombre.match(/\(([A-Z]{2}-\d{2}[^)]*)\)/); return m ? m[1] : ''; };
  function conteoArea(a) { const c = { ok: 0, cerca: 0, fuera: 0 }; a.ind.forEach(i => { c[estadoInd(i)]++; }); return c; }
  function estadoArea(a) { const c = conteoArea(a); return c.fuera ? 'fuera' : c.cerca ? 'cerca' : 'ok'; }
  const EST_AREA = { ok: ['En meta', 'b-ok'], cerca: ['Cerca de la meta', 'b-warn'], fuera: ['Con desvíos', 'b-danger'] };
  function spark(ind, w, h) {
    w = w || 96; h = h || 28;
    const s = serieDe(ind), m = metaDe(ind);
    const all = s.concat([m]); let lo = Math.min.apply(null, all), hi = Math.max.apply(null, all); if (hi === lo) { hi += 1; lo -= 1; }
    const pad = 3, X = (k) => pad + (w - 2 * pad) * k / (s.length - 1), Y = (v) => pad + (h - 2 * pad) * (1 - (v - lo) / (hi - lo));
    const e = estadoInd(ind), col = e === 'ok' ? 'var(--ok)' : e === 'cerca' ? 'var(--warn)' : 'var(--danger)';
    return '<svg viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '" aria-hidden="true" style="display:block;overflow:visible">' +
      '<line x1="0" x2="' + w + '" y1="' + Y(m).toFixed(1) + '" y2="' + Y(m).toFixed(1) + '" style="stroke:var(--ink-faint)" stroke-width="1" stroke-dasharray="3 3"/>' +
      '<polyline points="' + s.map((v, k) => X(k).toFixed(1) + ',' + Y(v).toFixed(1)).join(' ') + '" fill="none" style="stroke:' + col + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>' +
      '<circle cx="' + X(s.length - 1).toFixed(1) + '" cy="' + Y(s[s.length - 1]).toFixed(1) + '" r="3" style="fill:' + col + '"/></svg>';
  }
  function fuenteChip(id) { const f = FUENTE(id); return '<span class="tag-sector" title="' + esc(f.nombre) + '" style="font-family:var(--fb);display:inline-flex;gap:4px;align-items:center"><i class="ph ' + (id === 'argos' ? 'ph-lightning' : 'ph-plugs-connected') + '"></i>' + esc(f.corto || f.nombre.split(' (')[0]) + '</span>'; }

  /* Cadena del plan del mes QUE VIENE: el plan de producción define lo que necesita cada área.
     Se cruza con lo último que informó cada área. Tres estados: ok / riesgo / no. */
  const mesDe = (pl) => String((pl && pl.mes) || 'el mes').split(' ')[0].toLowerCase();
  const fechaCorta = (iso) => iso.split('-').reverse().join('/');
  let planPrev = null, tipPlanCerrado = false;
  function chequeosPlan(pl) {
    const p = pl || S.plan, A = (id, ind) => AREA(id).ind.find(x => x.id === ind), mes = mesDe(p);
    const hhNec = Math.round(p.m2 * p.hhm2 / 100) * 100, hhDisp = realDe(A('rrhh', 'hh')), hhm2Real = realDe(A('produccion', 'hhm2'));
    const m2Posible = p.hhm2 > 0 ? Math.floor(hhDisp / p.hhm2 / 50) * 50 : 0, optimista = hhm2Real > p.hhm2 * 1.05;
    const fact = Math.round(p.m2 * p.precioM2), factReal = realDe(A('administracion', 'fact')), oc = realDe(A('compras', 'oc')), cash = realDe(A('administracion', 'cash'));
    const adj = realDe(A('licitaciones', 'adj')), atras = obrasAtrasadas(), desv = AUTO_IND.desvioObras();
    const pend = (S.pedidos || []).filter(x => x.estado === 'Pendiente visto de Compras').length;
    const faltan = hhNec - hhDisp, personas = Math.ceil(faltan / 176);
    const DE = { ok: 'ok', cerca: 'riesgo', fuera: 'no' };
    const peor = function () { const e = Array.prototype.slice.call(arguments); return e.indexOf('no') >= 0 ? 'no' : e.indexOf('riesgo') >= 0 ? 'riesgo' : 'ok'; };
    const rrhh = faltan <= 0 ? 'ok' : faltan <= hhNec * 0.03 ? 'riesgo' : 'no';
    const factEst = factReal >= fact ? 'ok' : factReal >= fact * 0.95 ? 'riesgo' : 'no';
    const licEst = DE[estadoInd(A('licitaciones', 'adj'))], cashE = DE[estadoInd(A('administracion', 'cash'))];
    return [
      { area: 'licitaciones', t: 'Licitaciones sostiene la cartera', est: licEst, d: 'Adjudicación de ' + fmtVal(adj, '%') + ' (' + metaTxt(A('licitaciones', 'adj')) + '). ' + (licEst === 'ok' ? 'Entra obra nueva para los próximos meses.' : 'Si no mejora, en 4 a 6 meses baja la carga de obra.') },
      { area: 'produccion', t: 'Producción: ' + fmtN(p.m2) + ' m² en ' + mes, est: peor(desv >= -4 ? 'ok' : 'riesgo', rrhh === 'ok' ? 'ok' : 'riesgo', optimista ? 'riesgo' : 'ok'),
        d: (rrhh !== 'ok' ? 'Depende de RRHH (paso 3): con la gente de hoy llega a unos ' + fmtN(m2Posible) + ' m². ' : '') + (optimista ? 'El plan supone ' + fmtVal(p.hhm2, 'HH/m²') + ' y hoy se trabaja a ' + fmtVal(hhm2Real, 'HH/m²') + ': si no mejora la productividad, faltan horas. ' : '') + obrasActivas().length + ' obras en ejecución. ' + (atras.length ? atras.map(o => o.nombre).join(', ') + ' viene atrasada contra su curva.' : 'Todas dentro de su curva.') },
      { area: 'rrhh', t: 'RRHH: hacen falta ' + fmtN(hhNec) + ' horas hombre', est: rrhh, corto: 'Plan de ' + mes + ': faltan ' + fmtN(Math.max(0, faltan)) + ' horas hombre (unas ' + Math.max(0, personas) + ' personas)',
        d: 'Hay ' + fmtN(hhDisp) + ' horas hombre disponibles' + (faltan > 0 ? '. Faltan ' + fmtN(faltan) + ' (unas ' + personas + ' personas)' + (m2Posible < p.m2 ? ': con la gente de hoy alcanzan para unos ' + fmtN(m2Posible) + ' m².' : '.') : '. Alcanzan para el plan.') },
      { area: 'compras', t: 'Compras: materiales a tiempo', est: DE[estadoInd(A('compras', 'oc'))], d: fmtVal(oc, '%') + ' de las órdenes de compra llegaron a tiempo (' + metaTxt(A('compras', 'oc')) + ')' + (pend ? ' y hay ' + pend + ' pedido' + (pend > 1 ? 's' : '') + ' de obra esperando visto' : '') + '.' },
      { area: 'administracion', t: 'Administración: facturar $ ' + fmtN(fact) + ' M' + (cashE !== 'ok' ? ' · cash flow en ' + fmtVal(cash, '%') : ''), est: peor(factEst, cashE), d: 'Es lo que da certificar ' + fmtN(p.m2) + ' m² a $ ' + fmtN(p.precioM2 * 1000) + ' mil/m². El último mes se facturaron $ ' + fmtN(factReal) + ' M y el cash flow vino en ' + fmtVal(cash, '%') + ' de lo proyectado (' + metaTxt(A('administracion', 'cash')) + ').' },
    ].map(c => Object.assign(c, { ok: c.est === 'ok' }));
  }
  const EST_PLAN = { ok: ['Cierra', 'b-ok', 'ok'], riesgo: ['En riesgo', 'b-warn', 'warn'], no: ['No cierra', 'b-danger', 'danger'] };

  function alertasDireccion() {
    const out = [];
    chequeosPlan(S.planBase || S.plan).filter(c => c.est === 'no').forEach(c => out.push({ ic: 'ph-flow-arrow', t: c.corto || c.t, s: 'Plan integrado · ' + AREA(c.area).nombre + ' · no cierra', h: 'plan' }));
    if (S.planBase) { const ch = chequeosPlan(), no = ch.some(c => c.est === 'no'), rg = ch.some(c => c.est === 'riesgo'); out.push({ ic: 'ph-flask', t: 'Probando ' + fmtN(S.plan.m2) + ' m² (sin aprobar): ' + (no ? 'no cierra' : rg ? 'cierra con riesgos' : 'cierra'), s: 'Plan integrado · prueba sin aprobar', h: 'plan' }); }
    S.areas.forEach(a => a.ind.forEach(i => { if (estadoInd(i) === 'fuera') out.push({ ic: a.ic, t: nomInd(i) + ': ' + fmtVal(realDe(i), i.u), s: a.nombre + ' · ' + metaTxt(i), h: 'area/' + a.id }); }));
    (S.fuentes || []).filter(f => f.estado !== 'ok').forEach(f => out.push({ ic: 'ph-plugs', t: f.alerta || f.nombre, s: 'Fuente de datos · ' + f.nombre, h: 'fuentes' }));
    return out;
  }

  VISTAS.tablero = function () {
    const areas = S.areas, todos = [].concat.apply([], areas.map(a => a.ind)), pc = S.planCerrado || S.plan;
    const est = todos.map(estadoInd), nOk = est.filter(e => e === 'ok').length, nCerca = est.filter(e => e === 'cerca').length, nFuera = todos.length - nOk - nCerca;
    const eA = areas.map(estadoArea), aOk = eA.filter(e => e === 'ok').length, aCerca = eA.filter(e => e === 'cerca').length, aSin = aOk + aCerca;
    const fOk = S.fuentes.filter(f => f.estado === 'ok').length;
    const al = alertasDireccion();
    const cards = areas.map((a, k) => {
      const c = conteoArea(a), e = eA[k];
      const filas = a.ind.map(i => { const ei = estadoInd(i); return '<div class="ind-fila"><div class="ind-tx"><div class="ind-nom">' + esc(nomInd(i)) + '</div><div class="ind-val"><b class="num">' + fmtVal(realDe(i), i.u) + '</b><span>' + metaTxt(i) + '</span></div></div><div class="ind-sp" title="Últimos 6 meses · la punteada es la meta">' + spark(i) + '</div><span class="dot-e e-' + ei + '" title="' + EST_TXT[ei][0] + '"></span></div>'; }).join('');
      const fts = Array.from(new Set(a.ind.map(i => i.fuente))).map(fuenteChip).join('');
      return '<div class="card clic area-card ac-' + e + '" data-ir="area/' + a.id + '"><div class="card-pad">' +
        '<div class="ac-head"><span class="ac-ic"><i class="ph ' + a.ic + '"></i></span><div class="ac-tt"><div class="ac-nom">' + esc(a.nombre) + '</div><div class="t-sec">' + esc(a.resp) + '</div></div>' + badge(EST_AREA[e][0], EST_AREA[e][1]) + '</div>' +
        '<div class="ac-cnt"><b>' + c.ok + ' de ' + a.ind.length + '</b> en meta' + (c.cerca ? ' · ' + c.cerca + ' cerca' : '') + (c.fuera ? ' · <span class="t-danger">' + c.fuera + ' fuera</span>' : '') + '</div>' +
        '<div class="ac-barra" aria-hidden="true">' + ['ok', 'cerca', 'fuera'].filter(k => c[k]).map(k => '<span class="e-' + k + '" style="flex:' + c[k] + '"></span>').join('') + '</div>' +
        filas + '<div class="ac-fts">' + fts + '</div></div></div>';
    }).join('');
    const lista = al.slice(0, 6).map(x => '<div class="it clic" data-ir="' + x.h + '" style="cursor:pointer"><span class="vi"><i class="ph ' + x.ic + '"></i></span><div class="vt"><b>' + esc(x.t) + '</b><span>' + esc(x.s) + '</span></div><i class="ph ph-caret-right" style="color:var(--ink-faint)"></i></div>').join('');
    const mapa = '<div class="card"><div class="card-h"><h3>De dónde sale este tablero</h3><a class="mini-link" href="#/fuentes">Ver fuentes</a></div><div class="card-pad fmapa">' +
      '<div class="fm-src">' + S.fuentes.map(f => '<span class="fm-chip' + (f.estado !== 'ok' ? ' warn' : '') + '" title="' + esc(f.nombre) + '"><i class="ph ' + (f.estado !== 'ok' ? 'ph-warning' : f.id === 'argos' ? 'ph-lightning' : 'ph-plugs-connected') + '"></i>' + esc(f.corto || f.nombre) + '</span>').join('') + '</div>' +
      '<div class="fm-flecha"><i class="ph ph-arrow-down"></i><span>cada dato se traduce a objetivo, real, tendencia y estado</span></div>' +
      '<div class="fm-dest"><i class="ph ph-presentation-chart"></i><div><b>Un solo tablero</b><span>' + S.fuentes.length + ' sistemas · ' + areas.length + ' áreas · ' + todos.length + ' indicadores</span></div></div></div></div>';
    return '' +
      '<div class="pg-head"><div class="tt"><h1>Tablero de dirección</h1><div class="sub">Cómo rindió cada área en ' + esc(pc.mes.toLowerCase()) + ' (último mes cerrado) contra su objetivo. El plan de ' + esc(mesDe(S.plan)) + ' está en Plan integrado.</div></div>' +
      '<div class="acc dup-nav"><button class="btn" data-ir="fuentes"><i class="ph ph-plugs-connected"></i>Fuentes de datos</button><button class="btn primary" data-ir="plan"><i class="ph ph-flow-arrow"></i>Plan integrado</button></div></div>' +
      '<div class="kpis g-4" style="margin-bottom:22px">' +
      kpi({ ic: 'ph-target', lb: 'Indicadores en meta', val: nOk, u: '/' + todos.length, tono: nFuera ? 'warn' : 'ok', foot: '<span>' + nCerca + ' más cerca de la meta</span>' }) +
      kpi({ ic: 'ph-squares-four', lb: 'Áreas sin desvíos', val: aSin, u: '/' + areas.length, tono: aSin === areas.length ? 'ok' : 'warn', foot: '<span>' + aOk + ' en meta · ' + aCerca + ' cerca</span>' }) +
      kpi({ ic: 'ph-warning-circle', lb: 'Fuera de meta', val: nFuera, tono: nFuera ? 'danger' : 'ok', foot: '<span>indicadores · están en la lista</span>' }) +
      kpi({ ic: 'ph-plugs-connected', lb: 'Fuentes al día', val: fOk, u: '/' + S.fuentes.length, tono: fOk === S.fuentes.length ? 'ok' : 'warn', foot: '<span>última lectura hoy 07:30</span>' }) +
      '</div>' +
      '<div class="grid g-2-1" style="margin-bottom:22px;align-items:start">' +
      '<div class="card"><div class="card-h"><h3>Para mirar esta semana</h3><span class="mini">primero el plan, después cada área</span></div><div class="lista-v">' + (lista || vacio('Todo en meta', 'ph-check-circle')) + (al.length > 6 ? '<div class="it"><span class="t-sec" style="font-size:12px">y ' + (al.length - 6) + ' más: entrá a cada área para verlas</span></div>' : '') + '</div></div>' +
      mapa + '</div>' +
      '<div class="section-t">Rendimiento por área</div>' +
      '<div class="grid g-areas">' + cards + '</div>';
  };
  VISTAS.mejora = VISTAS.tablero;

  VISTAS.area = function (p) {
    const a = AREA(p[0]); if (!a) return vacio('Área no encontrada');
    const c = conteoArea(a), e = estadoArea(a), meses = S.meses, pc = S.planCerrado || S.plan, mesC = mesDe(pc);
    const subInd = (i) => typeof i.meta === 'string' ? '<div class="t-sec" style="font-size:11px;margin-top:2px"><i class="ph ph-flow-arrow"></i> meta del plan de ' + esc(mesC) + '</div>' : '';
    const metaCorta = (i) => { const m = metaDe(i); return (i.sentido === 'menor' ? (m === 0 ? '' : '≤ ') : '≥ ') + fmtVal(m, i.u); };
    const filas = a.ind.map(i => {
      const s = serieDe(i), ei = estadoInd(i), f = FUENTE(i.fuente);
      return '<tr><td class="ind-col"><div class="t-prim">' + esc(nomInd(i)) + '</div><div class="ind-sub">' + fuenteChip(i.fuente) + '<span class="t-sec">' + esc(f.freq || '') + (typeof i.meta === 'string' ? ' · meta del plan de ' + esc(mesC) : '') + '</span></div></td><td class="c num t-sec nw">' + metaCorta(i) + '</td>' +
        s.map((v, k) => '<td class="c num' + (k === s.length - 1 ? '' : ' t-sec') + '"' + (k === s.length - 1 ? ' style="font-weight:700"' : '') + '>' + fmtVal(v, i.u) + '</td>').join('') +
        '<td>' + spark(i, 110, 30) + '</td><td>' + estBadge(ei) + '</td></tr>';
    }).join('');
    const tarjetas = a.ind.map(i => { const ei = estadoInd(i), f = FUENTE(i.fuente);
      return '<div class="ind-card"><div class="ic-top"><div><div class="t-prim">' + esc(nomInd(i)) + '</div>' + subInd(i) + '</div>' + estBadge(ei) + '</div>' +
        '<div class="ic-mid"><div><b class="num ic-val">' + fmtVal(realDe(i), i.u) + '</b><div class="t-sec" style="font-size:12px">' + esc(mesC) + ' · ' + metaTxt(i) + '</div></div>' + spark(i, 104, 32) + '</div>' +
        '<div class="ic-pie">' + fuenteChip(i.fuente) + '<span class="t-sec">' + esc(f.freq || '') + '</span></div></div>'; }).join('');
    const det = { obras: 'Ver obras', compras: 'Ver compras y proveedores', personal: 'Ver personal', sstya: 'Ver seguridad y ambiente', panel: 'Ver panel de calidad', equipos: 'Ver equipos' };
    const fts = Array.from(new Set(a.ind.map(i => i.fuente))).map(id => { const f = FUENTE(id); return '<div class="it"><span class="vi"><i class="ph ' + (id === 'argos' ? 'ph-lightning' : 'ph-plugs-connected') + '"></i></span><div class="vt"><b>' + esc(f.nombre) + '</b><span>' + esc(f.modo || '') + ' · última lectura ' + esc(f.ult || '') + '</span></div>' + (f.estado === 'ok' ? badge('Al día', 'b-ok') : badge('Revisar', 'b-warn')) + '</div>'; }).join('');
    const manual = a.ind.some(i => !i.auto);
    return '' +
      '<div class="crumb"><a href="#/tablero">Tablero de dirección</a><i class="ph ph-caret-right"></i><span>' + esc(a.nombre) + '</span></div>' +
      '<div class="pg-head"><div class="tt"><h1 style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">' + esc(a.nombre) + ' ' + badge(EST_AREA[e][0], EST_AREA[e][1]) + '</h1><div class="sub">Responsable: ' + esc(a.resp) + ' · ' + c.ok + ' de ' + a.ind.length + ' indicadores en meta' + (c.cerca ? ', ' + c.cerca + ' cerca' : '') + '</div></div><div class="acc">' +
      (a.detalle ? '<button class="btn primary" data-ir="' + a.detalle + '"><i class="ph ph-arrow-right"></i>' + det[a.detalle] + '</button>' : '') + '</div></div>' +
      '<div class="card" style="margin-bottom:20px"><div class="card-h"><h3>Indicadores del área</h3><span class="mini">' + esc(pc.mes.toLowerCase()) + ' y los 5 meses anteriores · la punteada es la meta</span></div>' +
      '<div class="tabla-wrap ind-tabla"><table class="tabla"><thead><tr><th>Indicador</th><th class="c">Meta</th>' + meses.map(m => '<th class="c">' + m + '</th>').join('') + '<th>Tendencia</th><th>Estado</th></tr></thead><tbody>' + filas + '</tbody></table></div>' +
      '<div class="ind-cards">' + tarjetas + '</div></div>' +
      '<div class="grid g-2" style="align-items:start">' +
      '<div class="card"><div class="card-h"><h3>De dónde salen los datos</h3><span class="mini">sistemas que alimentan esta área</span></div><div class="lista-v">' + fts + '</div>' +
      '<div class="card-pie"><span class="t-sec">¿Un dato sin sistema propio?</span>' + (manual ? '<button class="btn sm ghost" data-accion="ind-medir" data-cod="' + a.id + '"><i class="ph ph-pencil-simple-line"></i>Cargar a mano</button>' : '') + '<button class="btn sm ghost" data-accion="ind-nuevo" data-cod="' + a.id + '"><i class="ph ph-plus"></i>Agregar indicador</button>' + (a.id === 'calidad' ? '<button class="btn sm ghost" data-accion="sat-nueva"><i class="ph ph-smiley"></i>Cargar encuesta</button>' : '') + '</div></div>' +
      '<div class="card card-pad"><div style="font-weight:700;margin-bottom:8px">Cómo se lee</div><p class="nota" style="margin:0 0 8px">Cada área mide lo suyo, pero todas se leen igual: <b>objetivo, valor real, tendencia y estado</b>. Verde está en meta, amarillo está cerca (hasta 5% de la meta, o 4 puntos en el avance de obra) y rojo está fuera.</p><p class="nota" style="margin:0">Los indicadores con <i class="ph ph-lightning"></i> salen de lo que el área registra en Argos. Los demás llegan de su propio sistema en la frecuencia indicada.</p></div>' +
      '</div>';
  };

  VISTAS.plan = function () {
    const p = S.plan, ch = chequeosPlan(), mes = mesDe(p), pc = S.planCerrado || S.plan;
    const nNo = ch.filter(c => c.est === 'no').length, nRiesgo = ch.filter(c => c.est === 'riesgo').length;
    const hh = Math.round(p.m2 * p.hhm2 / 100) * 100, fact = Math.round(p.m2 * p.precioM2);
    const prev = planPrev; planPrev = null;
    const cambio = (k, v) => prev && prev[k] !== v;
    const pasos = ch.map((c, k) => { const a = AREA(c.area), E = EST_PLAN[c.est]; return '<div class="card clic paso ps-' + c.est + '" data-ir="area/' + c.area + '"><div class="card-pad" style="display:flex;gap:14px;align-items:flex-start">' +
      '<div class="paso-n" style="background:var(--' + E[2] + ')">' + (k + 1) + '</div>' +
      '<div style="flex:1;min-width:0"><div style="display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap"><b style="font-size:14.5px">' + esc(c.t) + '</b>' + badge(E[0], E[1]) + '</div><div class="nota" style="margin-top:4px">' + esc(c.d) + '</div><div class="t-sec" style="font-size:11.5px;margin-top:6px"><i class="ph ' + a.ic + '"></i> ' + esc(a.nombre) + ' · ' + esc(a.resp) + '</div></div></div></div>'; }).join('<div class="paso-sep"><i class="ph ph-arrow-down"></i></div>');
    const tip = tipPlanCerrado ? '' : '<div class="tip-demo"><i class="ph ph-lightbulb"></i><span>Probá <b>Ajustar plan</b> y bajá a 3.000 m²: RRHH pasa a cerrar y se recalculan las metas de todas las áreas.</span><button type="button" class="tip-x" data-accion="tip-cerrar" aria-label="Cerrar ayuda"><i class="ph ph-x"></i></button></div>';
    return '' +
      '<div class="pg-head"><div class="tt"><h1>Plan integrado · ' + esc(mes) + '</h1><div class="sub">¿Cierra el plan del mes que viene entre todas las áreas? El plan de producción define lo que necesitan RRHH, Compras y Administración, y se cruza con lo que informa cada una.</div></div>' +
      '<div class="acc">' + (S.planBase ? '<button class="btn" data-accion="plan-volver"><i class="ph ph-arrow-counter-clockwise"></i>Volver al aprobado</button><button class="btn" data-accion="plan-aprobar"><i class="ph ph-check-circle"></i>Aprobar este plan</button>' : '') + '<button class="btn primary" data-accion="plan-ajustar"><i class="ph ph-sliders-horizontal"></i>Ajustar plan</button></div></div>' +
      '<div class="kpis g-4" style="margin-bottom:22px">' +
      kpi({ ic: 'ph-buildings', lb: 'm² a ejecutar', val: p.m2, tono: cambio('m2', p.m2) ? 'cambio' : '', foot: '<span>' + (cambio('m2', p.m2) ? 'antes ' + fmtN(prev.m2) : esc(p.mes)) + '</span>' }) +
      kpi({ ic: 'ph-users', lb: 'Horas hombre necesarias', val: hh, tono: cambio('hh', hh) ? 'cambio' : '', foot: '<span>' + (cambio('hh', hh) ? 'antes ' + fmtN(prev.hh) : 'a ' + fmtVal(p.hhm2, 'HH/m²')) + '</span>' }) +
      kpi({ ic: 'ph-currency-circle-dollar', lb: 'Facturación esperada', val: '$ ' + fmtN(fact) + ' M', tono: cambio('fact', fact) ? 'cambio' : '', foot: '<span>' + (cambio('fact', fact) ? 'antes $ ' + fmtN(prev.fact) + ' M' : 'a $ ' + fmtN(p.precioM2 * 1000) + ' mil por m²') + '</span>' }) +
      kpi({ ic: 'ph-flow-arrow', lb: 'Pasos que no cierran', val: nNo, tono: (nNo ? 'danger' : nRiesgo ? 'warn' : 'ok') + (cambio('no', nNo) ? ' cambio' : ''), foot: '<span>' + nRiesgo + ' en riesgo · de ' + ch.length + ' pasos</span>' }) +
      '</div>' +
      '<div class="grid g-2-1" style="align-items:start"><div style="display:flex;flex-direction:column;gap:12px">' + pasos + '</div>' +
      '<div style="display:flex;flex-direction:column;gap:12px">' + tip +
      '<div class="card card-pad"><div style="font-weight:700;margin-bottom:8px">Cómo funciona</div><p class="nota" style="margin:0 0 10px">La dirección fija el plan del mes (m² a ejecutar). Con eso el sistema calcula la meta de cada área: cuántas horas hombre tiene que tener RRHH, qué tiene que asegurar Compras y cuánto tiene que facturar Administración.</p><p class="nota" style="margin:0 0 10px">Después cruza esas metas con lo último que informó cada área y marca qué cierra, qué está en riesgo y qué no cierra.</p><p class="nota" style="margin:0">El tablero mide ' + esc(pc.mes.toLowerCase()) + ' contra su propio plan, que ya está cerrado: lo que ajustes acá no cambia esos resultados.</p>' +
      '<div class="t-sec" style="font-size:11.5px;margin-top:12px">' + (S.planBase ? 'Plan ajustado el ' + esc(p.ajustado || '') + ' · sin aprobar' : 'Plan aprobado por ' + esc(p.aprobado)) + '</div></div></div></div>';
  };

  VISTAS.fuentes = function () {
    const fs = S.fuentes, ok = fs.filter(f => f.estado === 'ok').length;
    const cards = fs.map(f => '<div class="card"><div class="card-h"><h3 style="display:flex;gap:8px;align-items:center"><i class="ph ' + (f.id === 'argos' ? 'ph-lightning' : 'ph-plugs-connected') + '" style="color:var(--brand)"></i>' + esc(f.nombre) + '</h3><div class="acc">' + (f.estado === 'ok' ? badge('Al día', 'b-ok') : badge('Revisar', 'b-warn')) + '</div></div><div class="card-pad" style="padding-top:4px">' +
      '<div class="t-sec" style="font-size:12px;margin-bottom:10px">' + esc(f.area) + ' · ' + esc(f.modo) + ' · ' + esc(f.freq) + ' · última lectura ' + esc(f.ult) + '</div>' +
      (f.alerta ? '<div class="nota" style="color:var(--warn-ink);margin-bottom:10px"><i class="ph ph-warning"></i> ' + esc(f.alerta) + '</div>' : '') +
      '<table class="tabla idioma" style="font-size:12.5px"><thead><tr><th>En su sistema se llama</th><th></th><th>En el tablero es</th></tr></thead><tbody>' + f.idioma.map(x => '<tr><td class="t-sec">' + esc(x[0]) + '</td><td style="color:var(--ink-faint)"><i class="ph ph-arrow-right"></i></td><td class="t-prim">' + esc(x[1]) + '</td></tr>').join('') + '</tbody></table></div></div>').join('');
    return '' +
      '<div class="pg-head"><div class="tt"><h1>Fuentes de datos</h1><div class="sub">Cada área sigue con su sistema y su forma de nombrar las cosas. Argos los lee, traduce cada dato a un lenguaje común y los junta en el tablero.</div></div>' +
      '<div class="acc"><button class="btn primary" data-accion="fuentes-leer"><i class="ph ph-arrows-clockwise"></i>Leer ahora</button></div></div>' +
      '<div class="kpis g-4" style="margin-bottom:22px">' +
      kpi({ ic: 'ph-plugs-connected', lb: 'Fuentes conectadas', val: fs.length }) +
      kpi({ ic: 'ph-check-circle', lb: 'Al día', val: ok, tono: 'ok' }) +
      kpi({ ic: 'ph-warning', lb: 'Para revisar', val: fs.length - ok, tono: fs.length - ok ? 'warn' : 'ok' }) +
      kpi({ ic: 'ph-squares-four', lb: 'Áreas alimentadas', val: S.areas.length }) +
      '</div>' +
      '<p class="nota" style="margin:-6px 0 16px"><i class="ph ph-info"></i> Los sistemas de esta maqueta son de ejemplo. En el relevamiento se define con cada área cuáles se conectan directo y cuáles se leen desde su planilla o su exportación. La lógica del tablero es la misma en los dos casos.</p>' +
      '<div class="grid g-2" style="align-items:start">' + cards + '</div>';
  };

  function ajustarPlan() {
    const p = S.plan;
    formModal('Ajustar plan de ' + mesDe(p), [
      { k: 'm2', label: 'm² a ejecutar en el mes', type: 'number', value: String(p.m2), req: true, half: true },
      { k: 'hhm2', label: 'Horas hombre por m² (objetivo)', type: 'number', value: String(p.hhm2), req: true, half: true },
      { k: 'precio', label: 'Precio promedio certificado ($ mil por m²)', type: 'number', value: String(Math.round(p.precioM2 * 1000)), req: true, ayuda: 'Con esto se calcula la facturación esperada.' },
    ], v => {
      const m2 = Math.round(+v.m2), hh = Math.round(+v.hhm2 * 10) / 10, pr = Math.round(+v.precio);
      if (!(m2 > 0 && m2 < 100000) || !(hh > 0 && hh < 100) || !(pr > 0 && pr < 100000)) { toast('Revisá los valores del plan'); return; }
      planPrev = fotoPlan(); tipPlanCerrado = true;
      if (!S.planBase) S.planBase = JSON.parse(JSON.stringify(p));
      p.m2 = m2; p.hhm2 = hh; p.precioM2 = pr / 1000; p.ajustado = fechaCorta(HOY);
      const B = S.planBase; if (B.m2 === p.m2 && B.hhm2 === p.hhm2 && B.precioM2 === p.precioM2) { S.plan = B; delete S.planBase; }
      guardar(); cerrarModal(); render(); toastPlan('Plan actualizado');
    }, 'Actualizar plan');
  }
  function fotoPlan() { const p = S.plan; return { m2: p.m2, hh: Math.round(p.m2 * p.hhm2 / 100) * 100, fact: Math.round(p.m2 * p.precioM2), no: chequeosPlan().filter(c => c.est === 'no').length }; }
  function toastPlan(pre) { const ch = chequeosPlan(), no = ch.filter(c => c.est === 'no').length, r = ch.filter(c => c.est === 'riesgo').length; toast(pre + ' · ' + (no ? no + ' paso' + (no > 1 ? 's' : '') + ' no cierra' + (no > 1 ? 'n' : '') : 'ningún paso queda sin cerrar') + (r ? ', ' + r + ' en riesgo' : '')); }
  function volverPlan() { if (!S.planBase) return; planPrev = null; S.plan = S.planBase; delete S.planBase; guardar(); render(); toastPlan('Volviste al plan aprobado'); }
  function aprobarPlan() { if (!S.planBase) return; delete S.planBase; S.plan.aprobado = 'Dirección · ' + fechaCorta(HOY); delete S.plan.ajustado; planPrev = null; guardar(); render(); toastPlan('Plan de ' + mesDe(S.plan) + ' aprobado'); }
  function cargarMedicionArea(id) {
    const a = AREA(id); if (!a) return; const man = a.ind.filter(i => !i.auto);
    formModal('Cargar medición · ' + a.nombre, [
      { k: 'ind', label: 'Indicador', type: 'select', opts: man.map(i => [i.id, i.nombre + ' (hoy ' + fmtVal(realDe(i), i.u) + ')']) },
      { k: 'val', label: 'Valor del mes', type: 'number', req: true, half: true },
    ], v => {
      const i = a.ind.find(x => x.id === v.ind), n = +v.val; if (!i) return;
      if (v.val === '' || isNaN(n) || n > 10000000 || (n < 0 && i.u !== 'pts') || (n <= 0 && i.u === 'HH/m²')) { toast('Poné un valor válido para ' + i.u); return; }
      i.hist[i.hist.length - 1] = Math.round(n * 10) / 10; guardar(); cerrarModal(); render(); toast('Medición cargada · ' + a.nombre + ': ' + conteoArea(a).ok + ' de ' + a.ind.length + ' en meta');
    }, 'Guardar medición');
  }
  function nuevoIndicador(id) {
    const a = AREA(id); if (!a) return;
    formModal('Nuevo indicador · ' + a.nombre, [
      { k: 'nombre', label: 'Indicador', req: true, ph: 'Ej.: Metros de cañería instalados' },
      { k: 'u', label: 'Unidad', type: 'select', opts: ['%', 'm²', 'HH', '$M', 'cant', 'días'], half: true },
      { k: 'sentido', label: 'Mejor si es', type: 'select', opts: [['mayor', 'Más alto'], ['menor', 'Más bajo']], half: true },
      { k: 'meta', label: 'Meta', type: 'number', req: true, half: true },
      { k: 'val', label: 'Valor actual', type: 'number', req: true, half: true },
      { k: 'fuente', label: 'De dónde sale', type: 'select', opts: S.fuentes.map(f => [f.id, f.nombre]) },
    ], v => {
      const m = +v.meta, n = +v.val; if (v.meta === '' || v.val === '' || isNaN(m) || isNaN(n) || m < 0 || n < 0) { toast('Meta y valor tienen que ser números positivos'); return; }
      if (a.ind.some(i => norm(i.nombre) === norm(v.nombre))) { toast('Ese indicador ya existe en el área'); return; }
      a.ind.push({ id: 'i' + Date.now(), nombre: v.nombre, u: v.u, meta: m, sentido: v.sentido, hist: [n, n, n, n, n, n], fuente: v.fuente });
      guardar(); cerrarModal(); render(); toast('Indicador agregado a ' + a.nombre);
    }, 'Agregar indicador');
  }

  /* ============================================================ VISTA · PANEL ============================================================ */
  VISTAS.panel = function () {
    const emp = S.empresa;
    const cumpl = cumplimientoGlobal();
    const venc = fuaVencidas().length;
    const certs = S.certificados.map(c => {
      const d = dias(c.vence);
      return '<div class="cert" style="--c:var(--' + c.cls + ')"><i class="ph-fill ph-certificate c-seal" aria-hidden="true"></i><div><div class="iso-tag ' + c.cls + '"><i class="ph-fill ph-seal-check"></i>Certificada</div></div>' +
        '<div><div class="c-norma">' + esc(c.norma) + '</div><div class="c-desc">' + esc(c.desc) + '</div></div>' +
        '<div class="c-meta"><span>Vigencia del certificado</span><b>faltan ' + Math.round(d / 30) + ' meses</b></div>' +
        '<div class="bar ' + (d < 180 ? 'warn' : 'ok') + '" title="Tiempo restante hasta el vencimiento"><span style="width:' + Math.max(6, Math.min(100, d / (3 * 365) * 100)) + '%"></span></div>' +
        '<div class="c-meta"><span>' + esc(c.nro) + '</span><span>Vence ' + fFecha(c.vence) + ' · ' + esc(c.org) + '</span></div></div>';
    }).join('');

    const sectores = S.areas.map(a => { const v = scoreArea(a);
      return '<div class="clic" data-ir="area/' + a.id + '" style="padding:10px 0;border-bottom:1px solid var(--line-soft);cursor:pointer"><div style="display:flex;justify-content:space-between;margin-bottom:6px"><span style="font-weight:600;font-size:13px">' + esc(a.nombre) + '</span><span class="num" style="font-size:12px;color:var(--ink-soft)">' + v + '%</span></div>' + bar(v, v >= 80 ? 'ok' : v >= 50 ? 'warn' : 'danger') + '</div>';
    }).join('');

    const vmts = [];
    S.documentos.filter(d => d.estado !== 'Obsoleto' && dias(d.prox) != null && dias(d.prox) <= 150).forEach(d => vmts.push({ ic: 'ph-file-text', t: d.cod + ' · ' + d.nombre, s: 'Revisión de documento', d: d.prox }));
    S.instrumentos.filter(i => i.estado !== 'Calibrado').forEach(i => vmts.push({ ic: 'ph-ruler', t: i.cod + ' · ' + i.nombre, s: 'Calibración', d: i.proxCal }));
    S.capacitaciones.filter(c => c.estado === 'Programada').forEach(c => vmts.push({ ic: 'ph-chalkboard-teacher', t: c.tema, s: 'Capacitación', d: c.fecha }));
    vmts.push({ ic: 'ph-seal-check', t: S.proximaAuditoriaExterna.tipo, s: 'Auditoría externa', d: S.proximaAuditoriaExterna.fecha });
    vmts.sort((a, b) => a.d.localeCompare(b.d));
    const listaV = vmts.slice(0, 7).map(v => { const n = dias(v.d); const cls = n < 0 ? 'b-danger' : n <= 30 ? 'b-warn' : 'b-neutral'; return '<div class="it"><span class="vi"><i class="ph ' + v.ic + '"></i></span><div class="vt"><b>' + esc(v.t) + '</b><span>' + esc(v.s) + '</span></div>' + badge(venceTxt(v.d), cls) + '</div>'; }).join('');

    const recientes = S.fuas.slice().sort((a, b) => b.apertura.localeCompare(a.apertura)).slice(0, 5).map(f =>
      '<tr class="clic" data-ir="fua/' + esc(f.cod) + '"><td>' + tipoTag(f.tipo) + '</td><td><div class="t-prim">' + esc(f.titulo) + '</div><div class="t-sec mono">' + esc(f.cod) + ' · ' + esc(secNom(f.sec)) + '</div></td><td>' + estadoFuaBadge(f) + '</td><td class="t-sec">' + vigencia(f) + '</td></tr>').join('');

    return '' +
      '<div class="pg-head"><div class="tt"><h1>Panel del Sistema de Gestión Integrada</h1><div class="sub">' + esc(emp.razon) + ' · CUIT ' + esc(emp.cuit) + ' · ' + esc(emp.manualRev) + '</div></div>' +
      '<div class="acc"><button class="btn sm" data-accion="reiniciar"><i class="ph ph-arrow-counter-clockwise"></i>Reiniciar datos</button><button class="btn primary" data-accion="nueva-fua"><i class="ph ph-plus"></i>Nueva acción</button></div></div>' +
      '<div class="panel-cta" data-ir="como"><div class="pc-ic"><i class="ph ph-sparkle"></i></div><div class="pc-t"><b>¿Cómo te simplifica el día a día?</b><span>Antes y ahora, y dónde se carga cada cosa en el sistema.</span></div><div class="pc-go">Ver<i class="ph ph-arrow-right"></i></div></div>' +
      '<div class="grid g-3" style="margin-bottom:22px">' + certs + '</div>' +
      '<div class="kpis g-4" style="display:grid;margin-bottom:22px">' +
      kpi({ ic: 'ph-clipboard-text', lb: 'Acciones abiertas (FUA)', val: fuaAbiertas().length, tono: venc ? 'warn' : '', foot: venc ? '<i class="ph ph-warning-circle" style="color:var(--danger-ink)"></i><span style="color:var(--danger-ink)">' + venc + ' vencida' + (venc > 1 ? 's' : '') + '</span>' : '<i class="ph ph-check-circle" style="color:var(--ok-ink)"></i><span>todas en plazo</span>' }) +
      kpi({ ic: 'ph-target', lb: 'Rendimiento de las áreas', val: cumpl, u: '%', tono: cumpl >= 80 ? 'ok' : cumpl >= 60 ? 'warn' : 'danger', foot: '<a class="mini-link" href="#/tablero">' + S.areas.reduce((a, x) => a + x.ind.length, 0) + ' indicadores · ' + S.areas.length + ' áreas · ver tablero</a>' }) +
      kpi({ ic: 'ph-buildings', lb: 'Obras en ejecución', val: obrasActivas().length, tono: obrasAtrasadas().length ? 'warn' : '', foot: obrasAtrasadas().length ? '<i class="ph ph-warning-circle" style="color:var(--danger-ink)"></i><span style="color:var(--danger-ink)">' + obrasAtrasadas().length + ' atrasada' + (obrasAtrasadas().length > 1 ? 's' : '') + ' vs. plan</span>' : '<span>todas en plan</span>' }) +
      kpi({ ic: 'ph-ruler', lb: 'Instrumentos a calibrar', val: instrAlerta().length, tono: S.instrumentos.some(i => i.estado === 'Vencido') ? 'danger' : 'warn', foot: '<span>de ' + S.instrumentos.length + ' instrumentos</span>' }) +
      '</div>' +
      '<div class="grid g-2-1" style="margin-bottom:22px">' +
      '<div class="card"><div class="card-h"><h3>Acciones recientes</h3><span class="mini">FUA · GC-03-F1</span><div class="acc"><a class="mini-link" href="#/fua">Ver todas</a></div></div><div class="tabla-wrap"><table class="tabla"><tbody>' + recientes + '</tbody></table></div></div>' +
      '<div class="card"><div class="card-h"><h3>Cumplimiento por sector</h3></div><div class="card-pad" style="padding-top:4px">' + sectores + '</div></div>' +
      '</div>' +
      '<div class="grid g-1-2" style="margin-bottom:22px">' +
      '<div class="card card-pad" style="display:flex;flex-direction:column;align-items:center;gap:14px;justify-content:center">' +
      '<div class="ring" style="--p:' + cumpl + ';--c:' + (cumpl >= 90 ? 'var(--ok)' : 'var(--brand)') + '"><div class="ring-in"><b class="num" data-count="' + cumpl + '" data-suffix="%">' + cumpl + '%</b><span>SGI</span></div></div>' +
      '<div style="text-align:center"><div style="font-weight:700">Estado general del sistema</div><div class="nota">Próxima auditoría IRAM: <b>' + fFecha(S.proximaAuditoriaExterna.fecha) + '</b></div></div></div>' +
      '<div class="card"><div class="card-h"><h3>Vencimientos</h3><span class="mini">documentos · calibraciones · capacitaciones · auditorías</span></div><div class="lista-v">' + listaV + '</div></div>' +
      '</div>' +
      '<div class="section-t">Ciclo de mejora continua · PHVA</div>' +
      '<div class="phva">' +
      '<div class="f"><b><i>P</i>Planificar</b><span>Objetivos del sistema, recursos, riesgos y oportunidades.</span></div>' +
      '<div class="f"><b><i>H</i>Hacer</b><span>Implementar lo planificado en obra y en cada sector.</span></div>' +
      '<div class="f"><b><i>V</i>Verificar</b><span>Seguimiento, medición de procesos, inspecciones y auditorías.</span></div>' +
      '<div class="f"><b><i>A</i>Actuar</b><span>Acciones para mejorar el desempeño (FUA, plan de mejora).</span></div>' +
      '</div>';
  };

  /* ============================================================ VISTA · DOCUMENTOS ============================================================ */
  let docSec = 'TODOS';
  VISTAS.documentos = function () {
    const secs = window.SEED.sectores;
    const cont = (sc) => S.documentos.filter(d => d.sec === sc).length;
    const arbol = '<div class="sec' + (docSec === 'TODOS' ? ' on' : '') + '" data-docsec="TODOS"><span class="sc">—</span><span>Todos los sectores</span><span class="cn">' + S.documentos.length + '</span></div>' +
      secs.map(s => '<div class="sec' + (docSec === s.sc ? ' on' : '') + '" data-docsec="' + s.sc + '"><span class="sc">' + s.sc + '</span><span>' + esc(s.nombre) + '</span><span class="cn">' + cont(s.sc) + '</span></div>').join('');
    const lista = S.documentos.filter(d => docSec === 'TODOS' || d.sec === docSec);
    const estadoB = (e) => e === 'Vigente' ? badge('Vigente', 'b-ok') : e === 'En revisión' ? badge('En revisión', 'b-warn') : badge('Obsoleto', 'b-neutral');
    const tipoColor = (t) => ({ 'Procedimiento': 'b-navy', 'Formulario': 'b-info', 'Instructivo': 'b-violet', 'Anexo': 'b-neutral' }[t] || 'b-neutral');
    const filas = lista.map(d => '<tr class="clic" data-ir="documento/' + esc(d.cod) + '~' + esc(d.rev) + '">' +
      '<td><span class="cod">' + esc(d.cod) + '</span></td><td><div class="t-prim">' + esc(d.nombre) + '</div></td><td>' + badge(d.tipo, tipoColor(d.tipo)) + '</td><td class="c mono">Rev. ' + esc(d.rev) + '</td><td>' + estadoB(d.estado) + '</td><td class="t-sec">' + fFecha(d.emision) + '</td><td>' + (d.estado === 'Obsoleto' ? '<span class="t-sec">—</span>' : badge(venceTxt(d.prox), dias(d.prox) < 0 ? 'b-danger' : dias(d.prox) <= 90 ? 'b-warn' : 'b-neutral')) + '</td></tr>').join('');
    return '' +
      '<div class="pg-head"><div class="tt"><h1>Documentos del sistema</h1><div class="sub">Procedimientos, formularios, instructivos y anexos · reemplaza las carpetas de ' + esc(S.empresa.nube) + '</div></div>' +
      '<div class="acc"><span class="badge b-ok"><i class="ph ph-check-circle"></i>' + docsVigentes().length + ' vigentes</span><span class="badge b-warn"><i class="ph ph-arrows-clockwise"></i>' + docsRevision().length + ' en revisión</span><button class="btn primary" data-accion="cargar-doc"><i class="ph ph-upload-simple"></i>Cargar documento</button></div></div>' +
      '<div class="doc-layout"><div class="doc-arbol">' + arbol + '</div>' +
      '<div class="card"><div class="tabla-wrap"><table class="tabla"><thead><tr><th>Código</th><th>Documento</th><th>Tipo</th><th class="c">Revisión</th><th>Estado</th><th>Emisión</th><th>Próx. revisión</th></tr></thead><tbody>' + filas + '</tbody></table></div></div></div>';
  };

  VISTAS.documento = function (p) {
    const key = (p[0] || '').split('~'); const cod = key[0]; const revQ = key[1];
    const d = S.documentos.find(x => x.cod === cod && (!revQ || x.rev === revQ)) || S.documentos.find(x => x.cod === cod);
    if (!d) return vacio('Documento no encontrado');
    const obsol = d.estado === 'Obsoleto';
    const rev = +d.rev; const hist = [];
    for (let i = rev; i >= 1 && i > rev - 3; i--) { const r = String(i).padStart(2, '0'); hist.push({ r: r, f: i === rev ? d.emision : null, actual: i === rev }); }
    const distr = ['Dirección', 'Gestión de Calidad', 'Responsable del sector ' + esc(d.sec), 'Jefes de obra'];
    const estadoB = obsol ? badge('Obsoleto', 'b-neutral') : d.estado === 'En revisión' ? badge('En revisión', 'b-warn') : badge('Vigente', 'b-ok');
    return '' +
      '<div class="crumb"><a href="#/documentos">Documentos</a><i class="ph ph-caret-right"></i><span class="mono">' + esc(d.cod) + '</span></div>' +
      '<div class="pg-head"><div class="tt"><h1>' + esc(d.nombre) + '</h1><div class="sub mono">' + esc(d.cod) + ' · Rev. ' + esc(d.rev) + ' · ' + esc(secNom(d.sec)) + '</div></div><div class="acc">' + estadoB + (obsol ? '' : '<button class="btn" data-accion="nueva-rev" data-cod="' + esc(d.cod) + '" data-rev="' + esc(d.rev) + '"><i class="ph ph-pencil-simple"></i>Nueva revisión</button>') + '<button class="btn" data-accion="demo"><i class="ph ph-download-simple"></i>Descargar PDF</button></div></div>' +
      (obsol ? '<div class="card card-pad" style="margin-bottom:16px;border-color:color-mix(in srgb,var(--warn) 40%,transparent);background:var(--warn-soft)"><div style="display:flex;gap:10px;align-items:center;color:var(--warn-ink);font-weight:600"><i class="ph ph-warning-circle" style="font-size:18px"></i>Versión obsoleta. Reemplazada por una revisión vigente. Conservada como copia no vigente.</div></div>' : '') +
      '<div class="grid g-2-1">' +
      '<div class="card card-pad"><div class="ficha">' +
      '<div class="f"><label>Tipo</label><div class="v">' + esc(d.tipo) + '</div></div>' +
      '<div class="f"><label>Revisión vigente</label><div class="v">Rev. ' + esc(d.rev) + '</div></div>' +
      '<div class="f"><label>Estado</label><div class="v">' + esc(d.estado) + '</div></div>' +
      '<div class="f"><label>Sector</label><div class="v">' + esc(secNom(d.sec)) + '</div></div>' +
      '<div class="f"><label>Fecha de emisión</label><div class="v">' + fFecha(d.emision) + '</div></div>' +
      '<div class="f"><label>Próxima revisión</label><div class="v">' + fFecha(d.prox) + '</div></div>' +
      '</div>' +
      '<div class="sep"></div><h3 style="font-size:14px;margin-bottom:12px">Elaboración, revisión y aprobación</h3>' +
      '<div class="data-lista">' +
      '<div class="dl">' + ava(d.resp) + '<div style="flex:1"><div style="font-weight:600;font-size:13px">Elaboró</div><div class="t-sec">' + esc(d.resp) + '</div></div><span class="t-sec">' + fFecha(d.emision) + '</span></div>' +
      '<div class="dl">' + ava('A Ferrer') + '<div style="flex:1"><div style="font-weight:600;font-size:13px">Revisó</div><div class="t-sec">Gestión de Calidad (A. Ferrer)</div></div><span class="t-sec">' + fFecha(d.emision) + '</span></div>' +
      '<div class="dl">' + ava('Direccion') + '<div style="flex:1"><div style="font-weight:600;font-size:13px">Aprobó</div><div class="t-sec">Dirección</div></div><span class="t-sec">' + fFecha(d.emision) + '</span></div>' +
      '</div>' +
      '<div class="sep"></div><h3 style="font-size:14px;margin-bottom:10px">Historial de revisiones</h3><div class="data-lista">' +
      hist.map(h => '<div class="dl"><span class="cod">Rev. ' + h.r + '</span><span style="flex:1" class="t-sec">' + (h.actual ? (obsol ? 'Última revisión · ' + fFecha(h.f) : 'Emitida ' + fFecha(h.f)) : 'Revisión anterior') + '</span>' + (h.actual && !obsol ? badge('Vigente', 'b-ok') : badge('Histórica', 'b-neutral')) + '</div>').join('') +
      '</div></div>' +
      '<div class="card"><div class="card-h"><h3>Control documental</h3><span class="mini">GC-01</span></div><div class="card-pad">' +
      '<div class="data-lista">' +
      '<div class="dl"><span style="flex:1;font-weight:500">En lista maestra (GC-01-F1)</span>' + badge('Sí', 'b-ok') + '</div>' +
      '<div class="dl"><span style="flex:1;font-weight:500">Copia controlada</span>' + (obsol ? badge('No vigente', 'b-neutral') : badge('Controlada', 'b-ok')) + '</div>' +
      '<div class="dl"><span style="flex:1;font-weight:500">Acceso</span>' + badge('Según sector', 'b-info') + '</div>' +
      '</div>' +
      '<div class="sep"></div><h3 style="font-size:13px;margin-bottom:10px">Distribución <span class="mini" style="font-weight:400">· GC-01-F3</span></h3><div class="data-lista">' +
      distr.map(x => '<div class="dl">' + ava(x) + '<span style="flex:1;font-weight:500;font-size:13px">' + esc(x) + '</span>' + badge('Notificado', 'b-ok') + '</div>').join('') +
      '</div><div class="sep"></div><p class="nota">Hoy este documento es un archivo en la carpeta de nube del sector, sin control de quién tiene la última versión. En Argos queda versionado con firma de elaboración, revisión y aprobación; aviso automático antes de la próxima revisión; lista maestra y copias controladas; y registro de quién lo tiene asignado.</p></div></div></div>';
  };

  /* ============================================================ VISTA · FUA ============================================================ */
  let fuaFiltro = 'Todas';
  VISTAS.fua = function (p) {
    if (p && p[0]) { abrirFua(p[0]); }
    const cols = ['Abierta', 'En análisis', 'Acción en curso', 'Verificación', 'Cerrada'];
    const colIc = { 'Abierta': 'ph-circle-dashed', 'En análisis': 'ph-magnifying-glass', 'Acción en curso': 'ph-gear', 'Verificación': 'ph-check-square-offset', 'Cerrada': 'ph-check-circle' };
    const kanban = cols.map(c => {
      const items = S.fuas.filter(f => f.estado === c);
      const cards = items.map(f => '<div class="kan-card" data-ir="fua/' + esc(f.cod) + '"><div class="kc-top">' + tipoTag(f.tipo) + (esVencida(f) ? badge('Vencida', 'b-danger') : '<span class="kc-cod">' + esc(f.cod) + '</span>') + '</div><div class="kc-tt">' + esc(f.titulo) + '</div><div class="kc-foot">' + ava(f.resp) + '<span>' + esc(f.sec) + '</span><span style="margin-left:auto">' + vigencia(f) + '</span></div></div>').join('') || '<div style="padding:14px;text-align:center;color:var(--ink-faint);font-size:12px">—</div>';
      return '<div class="kan-col"><div class="kh"><i class="ph ' + colIc[c] + '"></i>' + c + '<span class="cn">' + items.length + '</span></div>' + cards + '</div>';
    }).join('');
    const tipos = [['Todas', S.fuas.length], ['NC', S.fuas.filter(f => f.tipo === 'NC').length], ['RC', S.fuas.filter(f => f.tipo === 'RC').length], ['Obs', S.fuas.filter(f => f.tipo === 'Obs').length], ['AC', S.fuas.filter(f => f.tipo === 'AC').length], ['OM', S.fuas.filter(f => f.tipo === 'OM').length]];
    const lista = S.fuas.filter(f => fuaFiltro === 'Todas' || f.tipo === fuaFiltro).sort((a, b) => b.apertura.localeCompare(a.apertura));
    const filas = lista.map(f => '<tr class="clic" data-ir="fua/' + esc(f.cod) + '"><td class="mono t-sec">' + esc(f.cod) + '</td><td>' + tipoTag(f.tipo) + '</td><td><div class="t-prim">' + esc(f.titulo) + '</div><div class="t-sec">' + esc(f.origen) + '</div></td><td><span class="tag-sector">' + esc(f.sec) + '</span></td><td>' + resp(f.resp) + '</td><td>' + estadoFuaBadge(f) + '</td><td class="t-sec">' + (f.estado === 'Cerrada' ? badge('cerrada', 'b-neutral') : badge(venceTxt(f.vence), esVencida(f) ? 'b-danger' : dias(f.vence) <= 7 ? 'b-warn' : 'b-neutral')) + '</td></tr>').join('');
    return '' +
      '<div class="pg-head"><div class="tt"><h1>Acciones · FUA</h1><div class="sub">Formulario Único de Acción (GC-03-F1): reclamos, no conformes, observaciones, acciones correctivas y oportunidades de mejora</div></div>' +
      '<div class="acc"><button class="btn primary" data-accion="nueva-fua"><i class="ph ph-plus"></i>Nueva acción</button></div></div>' +
      '<div class="kpis g-4" style="display:grid;margin-bottom:20px">' +
      kpi({ ic: 'ph-folder-open', lb: 'Abiertas', val: fuaAbiertas().length }) +
      kpi({ ic: 'ph-warning-circle', lb: 'Vencidas', val: fuaVencidas().length, tono: fuaVencidas().length ? 'danger' : 'ok' }) +
      kpi({ ic: 'ph-check-circle', lb: 'Cerradas (año)', val: S.fuas.filter(f => f.estado === 'Cerrada').length, tono: 'ok' }) +
      kpi({ ic: 'ph-clock-countdown', lb: 'Cerradas en plazo', val: 82, u: '%', foot: '<span>objetivo 85%</span>' }) +
      '</div>' +
      '<div class="section-t">Tablero por estado</div>' +
      '<div class="kanban" style="margin-bottom:24px">' + kanban + '</div>' +
      '<div class="card"><div class="card-h"><h3>Listado de acciones</h3><div class="acc"><div class="seg">' + tipos.map(t => '<button class="' + (fuaFiltro === t[0] ? 'on' : '') + '" data-fuafiltro="' + t[0] + '">' + t[0] + ' <span class="num" style="opacity:.6">' + t[1] + '</span></button>').join('') + '</div></div></div>' +
      '<div class="tabla-wrap"><table class="tabla"><thead><tr><th>Código</th><th>Tipo</th><th>Descripción</th><th>Sector</th><th>Responsable</th><th>Estado</th><th>Vencimiento</th></tr></thead><tbody>' + filas + '</tbody></table></div></div>';
  };

  const PASOS = [
    { k: 'desc', t: 'Descripción', d: 'Describir el problema (o el beneficio si es una OM).' },
    { k: 'disposicion', t: 'Disposición / Corrección', d: 'Acción inmediata para contener el desvío.' },
    { k: 'causa', t: 'Análisis de la causa', d: 'Por qué sucedió (o beneficio esperado).' },
    { k: 'accion', t: 'Acción', d: 'Solución para que no vuelva a ocurrir a largo plazo.' },
    { k: 'verif', t: 'Verificación de eficacia', d: 'Comprobar que la acción funcionó.' },
  ];
  function abrirFua(cod) {
    const f = S.fuas.find(x => x.cod === cod);
    if (!f) return;
    const primerPendiente = PASOS.findIndex(s => !f[s.k]);
    const cerrada = f.estado === 'Cerrada';
    const steps = PASOS.map((s, i) => {
      const val = f[s.k];
      const curr = i === primerPendiente && !cerrada;
      return '<div class="step ' + (val ? 'done' : curr ? 'curr' : '') + '"><div class="sdot"><i class="ph ' + (val ? 'ph-check' : curr ? 'ph-dots-three' : 'ph-circle') + '"></i></div>' +
        '<div class="sbody"><b>' + s.t + '</b><div class="meta">' + esc(s.d) + '</div>' + (val ? '<p>' + esc(val) + '</p>' : '<p style="opacity:.6;font-style:italic">Pendiente</p>') + '</div></div>';
    }).join('');
    const cierreStep = '<div class="step ' + (f.cierre ? 'done' : '') + '"><div class="sdot"><i class="ph ' + (f.cierre ? 'ph-check' : 'ph-flag') + '"></i></div><div class="sbody"><b>Cierre</b><div class="meta">Cierre de la acción con fecha.</div>' + (f.cierre ? '<p>Cerrada el ' + fFecha(f.cierre) + '</p>' : '<p style="opacity:.6;font-style:italic">Pendiente</p>') + '</div></div>';
    let pie = '';
    if (!cerrada) {
      if (primerPendiente >= 0) pie = '<button class="btn primary" data-accion="fua-avanzar" data-cod="' + esc(cod) + '"><i class="ph ph-arrow-right"></i>Registrar: ' + PASOS[primerPendiente].t + '</button>';
      else pie = '<button class="btn brand" data-accion="fua-cerrar" data-cod="' + esc(cod) + '"><i class="ph ph-flag-checkered"></i>Cerrar acción</button>';
    }
    const body = '<div class="ficha" style="margin-bottom:18px">' +
      '<div class="f"><label>Tipo</label><div class="v">' + (TIPO_FUA[f.tipo] ? TIPO_FUA[f.tipo][0] + ' (' + f.tipo + ')' : esc(f.tipo)) + '</div></div>' +
      '<div class="f"><label>Estado</label><div class="v">' + (esVencida(f) ? 'Vencida' : esc(f.estado)) + '</div></div>' +
      '<div class="f"><label>Sector</label><div class="v">' + esc(secNom(f.sec)) + '</div></div>' +
      '<div class="f"><label>Origen</label><div class="v">' + esc(f.origen) + '</div></div>' +
      (f.obra && S.obras.find(o => o.nombre === f.obra) ? '<div class="f"><label>Obra</label><div class="v"><a class="mini-link" href="#/obra/' + esc(S.obras.find(o => o.nombre === f.obra).cod) + '">' + esc(f.obra) + (f.rubro ? ' · ' + esc(f.rubro) : '') + '</a></div></div>' : '') +
      '<div class="f"><label>Responsable</label><div class="v">' + esc(f.resp) + '</div></div>' +
      '<div class="f"><label>Apertura</label><div class="v">' + fFecha(f.apertura) + '</div></div>' +
      '<div class="f"><label>Vencimiento</label><div class="v">' + fFecha(f.vence) + '</div></div>' +
      '</div><div class="stepper">' + steps + cierreStep + '</div>';
    drawer('<span class="mono" style="color:var(--brand);font-size:13px">' + esc(f.cod) + '</span> ' + tipoTag(f.tipo), esc(f.titulo), body, pie);
  }

  /* ============================================================ VISTA · AUDITORÍAS ============================================================ */
  VISTAS.auditorias = function () {
    const internas = S.auditorias.filter(a => a.tipo === 'Interna');
    const totNc = internas.reduce((a, b) => a + (b.nc || 0), 0);
    const totObs = internas.reduce((a, b) => a + (b.obs || 0), 0);
    const totOm = internas.reduce((a, b) => a + (b.om || 0), 0);
    const filas = S.auditorias.map(a => '<tr><td class="mono t-sec">' + esc(a.cod) + '</td><td><div class="t-prim">' + esc(a.sector) + '</div></td><td>' + (a.tipo === 'Interna' ? badge('Interna', 'b-info') : badge('Certificación', 'b-navy')) + '</td><td class="t-sec">' + fFecha(a.fecha) + '</td><td>' + resp(a.auditor) + '</td><td class="c">' + (a.nc == null ? '<span class="t-sec">—</span>' : (a.nc ? badge(a.nc + ' NC', 'b-danger') : '<span class="t-sec">0 NC</span>')) + '</td><td class="c">' + (a.obs == null ? '—' : a.obs) + '</td><td class="c">' + (a.om == null ? '—' : a.om) + '</td><td>' + (a.estado === 'Cerrada' ? badge('Cerrada', 'b-ok') : badge('Programada', 'b-warn')) + '</td></tr>').join('');
    const ext = S.proximaAuditoriaExterna; const d = dias(ext.fecha); const prog = Math.max(5, Math.min(100, 100 - (d / 120 * 100)));
    return '' +
      '<div class="pg-head"><div class="tt"><h1>Auditorías</h1><div class="sub">Programa anual de auditorías internas (GC-02) y auditoría de certificación IRAM</div></div>' +
      '<div class="acc"><button class="btn" data-accion="aud-nueva"><i class="ph ph-calendar-plus"></i>Programar auditoría</button></div></div>' +
      '<div class="grid g-2-1" style="margin-bottom:22px">' +
      '<div class="card card-pad" style="background:linear-gradient(135deg,var(--navy),var(--navy-700));color:#fff;border:none">' +
      '<div style="display:flex;align-items:center;gap:10px;margin-bottom:12px"><i class="ph-fill ph-seal-check" style="font-size:24px;color:#8fd0f3"></i><span style="font-weight:700;font-size:15px">Próxima auditoría de certificación</span></div>' +
      '<div style="font-family:var(--fd);font-weight:800;font-size:22px;margin-bottom:4px">' + esc(ext.tipo) + '</div>' +
      '<div style="opacity:.85;margin-bottom:14px">IRAM · ' + fFecha(ext.fecha) + ' · faltan <b>' + d + ' días</b></div>' +
      '<div class="bar" style="background:rgba(255,255,255,.18)"><span style="width:' + prog + '%;background:#8fd0f3"></span></div>' +
      '<div style="opacity:.75;font-size:12px;margin-top:8px">Preparación del sistema · las FUAs abiertas deben cerrarse antes de la auditoría</div></div>' +
      '<div class="card"><div class="card-h"><h3>Hallazgos del año</h3><span class="mini">auditorías internas</span></div><div class="card-pad">' +
      '<div class="data-lista"><div class="dl"><span style="flex:1;font-weight:500">No conformidades</span>' + badge(totNc + ' NC', 'b-danger') + '</div>' +
      '<div class="dl"><span style="flex:1;font-weight:500">Observaciones</span>' + badge(totObs + ' Obs', 'b-info') + '</div>' +
      '<div class="dl"><span style="flex:1;font-weight:500">Oportunidades de mejora</span>' + badge(totOm + ' OM', 'b-ok') + '</div></div>' +
      '<div class="sep"></div><p class="nota">Cada hallazgo genera una FUA con seguimiento hasta el cierre. ' + fuaVencidas().length + ' FUA vencida' + (fuaVencidas().length === 1 ? '' : 's') + ' hoy.</p></div></div></div>' +
      '<div class="card"><div class="card-h"><h3>Cronograma de auditorías</h3><span class="mini">GC-02-F1 · ' + new Date(HOY).getFullYear() + '</span></div><div class="tabla-wrap"><table class="tabla"><thead><tr><th>Código</th><th>Alcance / sector</th><th>Tipo</th><th>Fecha</th><th>Auditor</th><th class="c">NC</th><th class="c">Obs</th><th class="c">OM</th><th>Estado</th></tr></thead><tbody>' + filas + '</tbody></table></div></div>';
  };

  /* ============================================================ VISTA · OBRAS ============================================================ */
  VISTAS.obras = function () {
    const estadoB = (e) => ({ 'En ejecución': 'b-info', 'Entregada': 'b-ok', 'En garantía': 'b-violet' }[e]) || 'b-neutral';
    const lbl = (t) => '<div style="font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.03em;color:var(--ink-faint);margin-bottom:5px">' + t + '</div>';
    const cards = S.obras.map(o => { const av = avanceObra(o), rc = reclamosObra(o), ab = fuasDeObra(o).filter(f => f.estado !== 'Cerrada').length; return '<div class="card clic" data-ir="obra/' + esc(o.cod) + '" style="cursor:pointer">' +
      '<div class="card-pad"><div style="display:flex;justify-content:space-between;align-items:start;gap:10px;margin-bottom:10px"><div><div class="t-sec mono">' + esc(o.cod) + '</div><div style="font-weight:700;font-size:15px;font-family:var(--fd)">' + esc(o.nombre) + '</div></div>' + badge(o.estado, estadoB(o.estado)) + '</div>' +
      '<div class="nota" style="margin-bottom:12px"><i class="ph ph-map-pin"></i> ' + esc(o.ubic) + ' · ' + esc(o.tipo) + '<br><i class="ph ph-user"></i> ' + esc(o.cliente) + ' · Jefe de obra: ' + esc(o.jefe || 'Sin asignar') + '</div>' +
      '<div style="margin-bottom:6px">' + lbl('Avance real') + bar(av, av === 100 ? 'ok' : desvio(o) <= -5 ? 'warn' : '') + '</div>' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;font-size:12px;color:var(--ink-soft)"><span>Planificado a hoy: <b class="num" style="color:var(--ink)">' + planObra(o) + '%</b></span>' + desvioBadge(o) + '</div>' +
      '<div style="display:flex;gap:14px;flex-wrap:wrap;font-size:12px;color:var(--ink-soft)"><span><b class="num" style="color:var(--ink)">' + o.planCal + '%</b> plan de calidad</span><span><b class="num" style="color:var(--ink)">' + o.inspAprob + '/' + o.inspTotal + '</b> inspecciones</span>' + (ab ? '<span style="color:var(--warn-ink)"><b class="num">' + ab + '</b> FUA abierta' + (ab > 1 ? 's' : '') + '</span>' : '') + (rc ? '<span style="color:var(--warn-ink)"><b class="num">' + rc + '</b> reclamo' + (rc > 1 ? 's' : '') + '</span>' : '') + '</div></div></div>'; }).join('');
    const semana = S.obras.reduce((a, o) => a + (o.partes || []).filter(p => dias(p.fecha) >= -6 && dias(p.fecha) <= 0).length, 0);
    return '' +
      '<div class="pg-head"><div class="tt"><h1>Obras</h1><div class="sub">Construcciones (CN-01) · avance real vs. planificado, partes diarios, plan de calidad, inspecciones y posventa por obra</div></div>' +
      '<div class="acc"><button class="btn primary" data-accion="obra-nueva"><i class="ph ph-plus"></i>Nueva obra</button></div></div>' +
      '<div class="kpis g-4" style="display:grid;margin-bottom:20px">' +
      kpi({ ic: 'ph-buildings', lb: 'Obras en ejecución', val: obrasActivas().length }) +
      kpi({ ic: 'ph-warning-circle', lb: 'Atrasadas vs. plan', val: obrasAtrasadas().length, tono: obrasAtrasadas().length ? 'danger' : 'ok', foot: '<span>más de 5 pts abajo de la curva</span>' }) +
      kpi({ ic: 'ph-note-pencil', lb: 'Partes diarios esta semana', val: semana }) +
      kpi({ ic: 'ph-truck', lb: 'Pedidos de materiales', val: (S.pedidos || []).length, foot: '<span>' + (S.pedidos || []).filter(p => p.estado === 'Pendiente visto de Compras').length + ' esperando visto</span>' }) +
      '</div>' +
      '<div class="grid g-3">' + cards + '</div>';
  };

  function curvaObra(o) {
    const i = new Date(o.inicio + 'T00:00'), f = new Date(o.fin + 'T00:00'), h = new Date(HOY + 'T00:00'), T = f - i;
    const W = 640, H = 210, pl = 38, pr = 14, pt = 14, pb = 28;
    const X = (d) => pl + (W - pl - pr) * Math.max(0, Math.min(1, (d - i) / T));
    const Y = (v) => pt + (H - pt - pb) * (1 - v / 100);
    const ph = planObra(o), av = avanceObra(o), ratio = ph ? av / ph : 1, N = 48, plan = [], real = [];
    for (let k = 0; k <= N; k++) { const d = new Date(i.getTime() + T * k / N); const pv = 100 * ss(k / N); plan.push(X(d).toFixed(1) + ',' + Y(pv).toFixed(1)); if (d <= h) real.push(X(d).toFixed(1) + ',' + Y(Math.min(100, pv * ratio)).toFixed(1)); }
    if (h < f && h > i) real.push(X(h).toFixed(1) + ',' + Y(av).toFixed(1));
    let g = '';
    [0, 25, 50, 75, 100].forEach(v => { g += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" style="stroke:var(--line-soft)" stroke-width="1"/><text x="' + (pl - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end" style="fill:var(--ink-faint);font-size:10px;font-family:var(--fm)">' + v + '%</text>'; });
    const hoy = h < f && h > i ? '<line x1="' + X(h) + '" x2="' + X(h) + '" y1="' + pt + '" y2="' + (H - pb) + '" style="stroke:var(--ink-faint)" stroke-dasharray="3 3"/><text x="' + X(h) + '" y="' + (H - 8) + '" text-anchor="middle" style="fill:var(--ink-soft);font-size:10px;font-weight:600">hoy</text><circle cx="' + X(h) + '" cy="' + Y(av) + '" r="4.5" style="fill:var(--brand)"/>' : '';
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto;display:block" role="img" aria-label="Curva de avance planificado contra real">' + g +
      '<text x="' + pl + '" y="' + (H - 8) + '" style="fill:var(--ink-faint);font-size:10px">' + fFecha(o.inicio) + '</text><text x="' + (W - pr) + '" y="' + (H - 8) + '" text-anchor="end" style="fill:var(--ink-faint);font-size:10px">' + fFecha(o.fin) + '</text>' +
      '<polyline points="' + plan.join(' ') + '" fill="none" style="stroke:var(--ink-faint)" stroke-width="2" stroke-dasharray="6 5"/>' +
      (real.length > 1 ? '<polyline points="' + real.join(' ') + '" fill="none" style="stroke:var(--brand)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' : '') + hoy + '</svg>';
  }

  function pedidoB(e) { return e === 'Entregado' ? badge(e, 'b-ok') : e === 'Rechazado' ? badge(e, 'b-danger') : e === 'Pendiente visto de Compras' ? badge(e, 'b-warn') : badge(e, 'b-info'); }

  VISTAS.obra = function (p) {
    const o = S.obras.find(x => x.cod === p[0]);
    if (!o) return vacio('Obra no encontrada');
    const insp = o.insp && o.insp.length ? o.insp : (o.inspTotal ? DEFAULT_INSP : []);
    const inspB = (e) => e === 'Aprobada' ? badge('Aprobada', 'b-ok') : e === 'Con observación' ? badge('Con observación', 'b-warn') : badge('Pendiente', 'b-neutral');
    const fuasObra = fuasDeObra(o);
    const av = avanceObra(o), rc = reclamosObra(o), partes = o.partes || [];
    const parados = partes.filter(x => x.clima && x.clima.indexOf('parad') >= 0).length;
    const rubros = (o.rubros || []).map(r => {
      const fa = fuasObra.find(f => f.rubro === r.r && f.estado !== 'Cerrada');
      return '<tr><td class="t-prim">' + esc(r.r) + '</td><td class="c num t-sec">' + r.peso + '%</td><td style="width:170px">' + bar(r.av, r.av === 100 ? 'ok' : '') + '</td><td>' + (fa ? '<a class="mini-link" href="#/fua/' + esc(fa.cod) + '" style="color:var(--warn-ink)"><i class="ph ph-warning"></i> FUA abierta · ' + esc(fa.cod) + '</a>' : r.av === 100 ? badge('Terminado', 'b-ok') : r.av > 0 ? badge('En curso', 'b-info') : badge('Sin iniciar', 'b-neutral')) + '</td></tr>';
    }).join('');
    const parteF = partes.map(x => '<tr><td class="t-sec">' + fFecha(x.fecha) + '</td><td class="t-prim">' + esc(x.rubro) + '</td><td class="num">' + x.de + '% → <b>' + x.a + '%</b></td><td class="c num">' + x.personal + '</td><td>' + (x.clima && x.clima !== 'Bueno' && x.clima !== 'Nublado' ? badge(x.clima, 'b-warn') : '<span class="t-sec">' + esc(x.clima) + '</span>') + '</td><td class="t-sec">' + esc(x.obs) + (x.fua ? ' <a class="mini-link" href="#/fua/' + esc(x.fua) + '">' + esc(x.fua) + '</a>' : '') + '</td><td class="t-sec">' + esc(x.por) + '</td></tr>').join('');
    const eqs = S.equipos.filter(e => e.obra === o.nombre).map(e => '<tr><td class="mono t-sec">' + esc(e.cod) + '</td><td class="t-prim">' + esc(e.nombre) + '</td><td>' + badge(e.estado, e.estado === 'Operativo' ? 'b-ok' : 'b-warn') + '</td><td class="t-sec">Mant. ' + esc(venceTxt(e.proxMant)) + '</td></tr>')
      .concat(S.instrumentos.filter(x => x.obra === o.nombre).map(x => '<tr><td class="mono t-sec">' + esc(x.cod) + '</td><td class="t-prim">' + esc(x.nombre) + '</td><td>' + badge(x.estado, x.estado === 'Calibrado' ? 'b-ok' : x.estado === 'Por vencer' ? 'b-warn' : 'b-danger') + '</td><td class="t-sec">Calib. ' + esc(venceTxt(x.proxCal)) + '</td></tr>')).join('');
    const peds = (S.pedidos || []).filter(x => x.obra === o.nombre).map(x => '<tr><td class="mono t-sec">' + esc(x.cod) + '</td><td class="t-prim">' + esc(x.material) + '<div class="t-sec">' + esc(x.cant) + ' · ' + esc(x.prov) + '</div></td><td>' + pedidoB(x.estado) + '</td></tr>').join('');
    const incs = S.incidentes.filter(x => x.obra === o.nombre).map(x => '<tr><td class="t-sec">' + fFecha(x.fecha) + '</td><td class="t-prim">' + esc(x.tipo) + '<div class="t-sec">' + esc(x.desc) + '</div></td><td>' + (x.fua ? '<a class="mini-link" href="#/fua/' + esc(x.fua) + '">' + esc(x.fua) + '</a>' : badge(x.estado, x.estado === 'Cerrado' ? 'b-ok' : 'b-warn')) + '</td></tr>').join('');
    const enEjec = o.estado === 'En ejecución';
    return '' +
      '<div class="crumb"><a href="#/obras">Obras</a><i class="ph ph-caret-right"></i><span class="mono">' + esc(o.cod) + '</span></div>' +
      '<div class="pg-head"><div class="tt"><h1>' + esc(o.nombre) + '</h1><div class="sub">' + esc(o.cliente) + ' · ' + esc(o.ubic) + ' · ' + esc(o.tipo) + '</div></div><div class="acc">' +
      (enEjec ? '<button class="btn" data-accion="pedido-nuevo" data-cod="' + esc(o.cod) + '"><i class="ph ph-truck"></i>Pedido de materiales</button><button class="btn" data-accion="insp-nueva" data-cod="' + esc(o.cod) + '"><i class="ph ph-check-square"></i>Inspección</button><button class="btn primary" data-accion="parte-nuevo" data-cod="' + esc(o.cod) + '"><i class="ph ph-note-pencil"></i>Cargar parte diario</button>' : badge(o.estado, o.estado === 'Entregada' ? 'b-ok' : 'b-violet')) + '</div></div>' +
      '<div class="kpis g-4" style="display:grid;margin-bottom:20px">' +
      kpi({ ic: 'ph-chart-line-up', lb: 'Avance real', val: av, u: '%', tono: av === 100 ? 'ok' : desvio(o) <= -5 ? 'warn' : '', foot: '<span>plan a hoy ' + planObra(o) + '%</span>' }) +
      kpi({ ic: 'ph-clipboard-text', lb: 'Plan de calidad', val: o.planCal, u: '%' }) +
      kpi({ ic: 'ph-check-square', lb: 'Inspecciones aprobadas', val: o.inspAprob, u: '/' + o.inspTotal, foot: o.inspObs ? '<span style="color:var(--warn-ink)">' + o.inspObs + ' con observación</span>' : '' }) +
      kpi({ ic: 'ph-chat-circle-dots', lb: 'Reclamos posventa', val: rc, tono: rc ? 'warn' : 'ok' }) +
      '</div>' +
      '<div class="grid g-2-1" style="margin-bottom:20px">' +
      '<div class="card"><div class="card-h"><h3>Curva de avance</h3><span class="mini">planificado vs. real</span><div class="acc">' + desvioBadge(o) + '</div></div><div class="card-pad">' + curvaObra(o) +
      '<div style="display:flex;gap:18px;flex-wrap:wrap;font-size:12px;color:var(--ink-soft);margin-top:8px"><span><span style="display:inline-block;width:18px;height:3px;background:var(--brand);border-radius:2px;vertical-align:middle;margin-right:6px"></span>Real (sale de los partes diarios)</span><span><span style="display:inline-block;width:18px;border-top:2px dashed var(--ink-faint);vertical-align:middle;margin-right:6px"></span>Planificado</span></div></div></div>' +
      '<div class="card"><div class="card-h"><h3>Datos de obra</h3></div><div class="card-pad"><div class="ficha">' +
      '<div class="f"><label>Inicio</label><div class="v">' + fFecha(o.inicio) + '</div></div>' +
      '<div class="f"><label>Fin previsto</label><div class="v">' + fFecha(o.fin) + '</div></div>' +
      '<div class="f"><label>Jefe de obra</label><div class="v">' + esc(o.jefe || 'Sin asignar') + '</div></div>' +
      '<div class="f"><label>Último parte</label><div class="v">' + (partes[0] ? fFecha(partes[0].fecha) : '—') + '</div></div>' +
      '<div class="f"><label>Días parados por clima</label><div class="v">' + parados + '</div></div>' +
      '<div class="f"><label>Documentos</label><div class="v mono">CN-01, CN-01-F1, CN-04</div></div>' +
      '</div></div></div></div>' +
      '<div class="card" style="margin-bottom:20px"><div class="card-h"><h3>Avance por rubro</h3><span class="mini">cada rubro pesa según su incidencia · si queda una observación, el rubro se marca hasta cerrar la FUA</span></div><div class="tabla-wrap"><table class="tabla"><thead><tr><th>Rubro</th><th class="c">Incidencia</th><th>Avance</th><th>Estado</th></tr></thead><tbody>' + (rubros || '<tr><td colspan="4">' + vacio('Sin rubros cargados') + '</td></tr>') + '</tbody></table></div></div>' +
      '<div class="card" style="margin-bottom:20px"><div class="card-h"><h3>Partes diarios</h3><span class="mini">los carga el jefe de obra desde el celular</span>' + (enEjec ? '<div class="acc"><button class="btn sm primary" data-accion="parte-nuevo" data-cod="' + esc(o.cod) + '"><i class="ph ph-plus"></i>Cargar parte</button></div>' : '') + '</div><div class="tabla-wrap"><table class="tabla"><thead><tr><th>Fecha</th><th>Rubro</th><th>Avance</th><th class="c">Personal</th><th>Clima</th><th>Observaciones</th><th>Cargó</th></tr></thead><tbody>' + (parteF || '<tr><td colspan="7">' + vacio('Todavía no hay partes cargados', 'ph-note-pencil') + '</td></tr>') + '</tbody></table></div></div>' +
      '<div class="grid g-2" style="margin-bottom:20px">' +
      '<div class="card"><div class="card-h"><h3>Puntos de inspección (ITP)</h3><span class="mini">CN-04</span>' + (enEjec ? '<div class="acc"><button class="btn sm primary" data-accion="insp-nueva" data-cod="' + esc(o.cod) + '"><i class="ph ph-plus"></i>Registrar</button></div>' : '') + '</div><div class="tabla-wrap"><table class="tabla"><thead><tr><th>Etapa</th><th>Instancia</th><th>Estado</th></tr></thead><tbody>' +
      (insp.length ? insp.map(i => '<tr><td class="t-prim">' + esc(i.et) + (i.rubro ? '<div class="t-sec">' + esc(i.rubro) + '</div>' : '') + '</td><td class="t-sec">' + esc(i.pt) + '</td><td>' + inspB(i.ap) + (i.fua ? ' <a class="mini-link" href="#/fua/' + esc(i.fua) + '">' + esc(i.fua) + '</a>' : '') + '</td></tr>').join('') : '<tr><td colspan="3">' + vacio('Sin inspecciones todavía', 'ph-check-square') + '</td></tr>') +
      '</tbody></table></div></div>' +
      '<div class="card"><div class="card-h"><h3>Equipos e instrumentos en esta obra</h3><span class="mini">MN-01 / MN-02</span></div><div class="tabla-wrap"><table class="tabla"><tbody>' + (eqs || '<tr><td>' + vacio('Sin equipos asignados', 'ph-wrench') + '</td></tr>') + '</tbody></table></div></div>' +
      '</div>' +
      '<div class="grid g-2" style="margin-bottom:20px">' +
      '<div class="card"><div class="card-h"><h3>Pedidos de materiales</h3><span class="mini">CO-01</span></div><div class="tabla-wrap"><table class="tabla"><tbody>' + (peds || '<tr><td>' + vacio('Sin pedidos de esta obra', 'ph-truck') + '</td></tr>') + '</tbody></table></div></div>' +
      '<div class="card"><div class="card-h"><h3>Incidentes de seguridad</h3><span class="mini">GS</span></div><div class="tabla-wrap"><table class="tabla"><tbody>' + (incs || '<tr><td>' + vacio('Sin incidentes en esta obra', 'ph-shield-check') + '</td></tr>') + '</tbody></table></div></div>' +
      '</div>' +
      '<div class="section-t">Acciones (FUA) de esta obra</div>' +
      '<div class="card"><div class="tabla-wrap"><table class="tabla"><tbody>' +
      (fuasObra.length ? fuasObra.map(f => '<tr class="clic" data-ir="fua/' + esc(f.cod) + '"><td class="mono t-sec">' + esc(f.cod) + '</td><td>' + tipoTag(f.tipo) + '</td><td class="t-prim">' + esc(f.titulo) + '</td><td>' + estadoFuaBadge(f) + '</td></tr>').join('') : '<tr><td>' + vacio('Sin acciones para esta obra', 'ph-check-circle') + '</td></tr>') +
      '</tbody></table></div></div>';
  };

  /* ============================================================ VISTA · COMPRAS ============================================================ */
  VISTAS.compras = function () {
    const estadoB = (e) => e === 'Aprobado' ? badge('Aprobado', 'b-ok') : e === 'Condicionado' ? badge('Condicionado', 'b-warn') : badge('No apto', 'b-danger');
    const polB = (e) => e === 'Vigente' ? badge('Vigente', 'b-ok') : e === 'Por vencer' ? badge('Por vencer', 'b-warn') : badge('Vencida', 'b-danger');
    const apr = S.proveedores.filter(p => p.estado === 'Aprobado').length;
    const filas = S.proveedores.map(p => '<tr><td><div class="t-prim">' + esc(p.nombre) + '</div><div class="t-sec mono">CUIT ' + esc(p.cuit) + '</div></td><td class="t-sec">' + esc(p.rubro) + '</td><td style="width:140px">' + bar(p.puntaje, p.puntaje >= 80 ? 'ok' : p.puntaje >= 60 ? 'warn' : 'danger') + '</td><td>' + estadoB(p.estado) + '</td><td>' + polB(p.poliza) + '</td><td class="t-sec">' + fFecha(p.ultEval) + '</td></tr>').join('');
    return '' +
      '<div class="pg-head"><div class="tt"><h1>Compras y proveedores</h1><div class="sub">Circuito de compras (CO-01) y evaluación de proveedores (CO-02-F1)</div></div>' +
      '<div class="acc"><button class="btn" data-accion="pedido-nuevo"><i class="ph ph-truck"></i>Pedido de materiales</button><button class="btn primary" data-accion="prov-eval"><i class="ph ph-plus"></i>Evaluar proveedor</button></div></div>' +
      '<div class="kpis g-4" style="display:grid;margin-bottom:20px">' +
      kpi({ ic: 'ph-handshake', lb: 'Proveedores', val: S.proveedores.length }) +
      kpi({ ic: 'ph-check-circle', lb: 'Aprobados', val: apr, tono: 'ok', foot: '<span>objetivo 80%</span>' }) +
      kpi({ ic: 'ph-warning', lb: 'Condicionados', val: S.proveedores.filter(p => p.estado === 'Condicionado').length, tono: 'warn' }) +
      kpi({ ic: 'ph-prohibit', lb: 'No aptos / póliza vencida', val: S.proveedores.filter(p => p.estado === 'No apto' || p.poliza === 'Vencida').length, tono: 'danger' }) +
      '</div>' +
      '<div class="card"><div class="card-h"><h3>Padrón de proveedores</h3><span class="mini">evaluación · puntaje · pólizas (CO-01-A1)</span></div><div class="tabla-wrap"><table class="tabla"><thead><tr><th>Proveedor</th><th>Rubro</th><th>Puntaje</th><th>Evaluación</th><th>Póliza</th><th>Última eval.</th></tr></thead><tbody>' + filas + '</tbody></table></div></div>' +
      '<div class="card" style="margin-top:20px"><div class="card-h"><h3>Pedidos de materiales desde obra</h3><span class="mini">se cargan en la obra y llegan acá</span></div><div class="tabla-wrap"><table class="tabla"><thead><tr><th>Pedido</th><th>Obra</th><th>Material</th><th>Proveedor</th><th>Estado</th></tr></thead><tbody>' +
      ((S.pedidos || []).map(x => '<tr><td class="mono t-sec">' + esc(x.cod) + '<div>' + fFecha(x.fecha) + '</div></td><td class="t-sec">' + esc(x.obra) + '</td><td class="t-prim">' + esc(x.material) + '<div class="t-sec">' + esc(x.cant) + '</div></td><td class="t-sec">' + esc(x.prov) + '</td><td>' + pedidoB(x.estado) + (x.nota ? '<div class="t-sec" style="margin-top:4px">' + esc(x.nota) + '</div>' : '') + '</td></tr>').join('') || '<tr><td colspan="5">' + vacio('Sin pedidos', 'ph-truck') + '</td></tr>') + '</tbody></table></div></div>' +
      '<p class="nota" style="margin-top:12px"><i class="ph ph-info"></i> Regla del sistema: a un proveedor "No apto" no se le puede pedir (no aparece en el formulario), y los "Condicionado" quedan esperando el visto del Responsable de Compras. Cada evaluación actualiza sola el objetivo "Proveedores aprobados".</p>';
  };

  /* ============================================================ VISTA · EQUIPOS ============================================================ */
  VISTAS.equipos = function () {
    const eqB = (e) => e === 'Operativo' ? badge('Operativo', 'b-ok') : e === 'En reparación' ? badge('En reparación', 'b-warn') : badge(e, 'b-neutral');
    const imB = (e) => e === 'Calibrado' ? badge('Calibrado', 'b-ok') : e === 'Por vencer' ? badge('Por vencer', 'b-warn') : badge('Vencido', 'b-danger');
    const eqFilas = S.equipos.map(e => '<tr><td class="mono t-sec">' + esc(e.cod) + '</td><td class="t-prim">' + esc(e.nombre) + '</td><td class="t-sec">' + esc(e.obra) + '</td><td>' + eqB(e.estado) + '</td><td class="t-sec">' + fFecha(e.ultMant) + '</td><td>' + badge(venceTxt(e.proxMant), dias(e.proxMant) < 0 ? 'b-danger' : dias(e.proxMant) <= 30 ? 'b-warn' : 'b-neutral') + '</td></tr>').join('');
    const imFilas = S.instrumentos.map(i => '<tr><td class="mono t-sec">' + esc(i.cod) + '</td><td class="t-prim">' + esc(i.nombre) + '</td><td class="t-sec">' + esc(i.obra) + '</td><td>' + imB(i.estado) + '</td><td class="t-sec">' + fFecha(i.ultCal) + '</td><td>' + badge(venceTxt(i.proxCal), dias(i.proxCal) < 0 ? 'b-danger' : dias(i.proxCal) <= 30 ? 'b-warn' : 'b-neutral') + '</td><td class="t-sec">' + esc(i.patron) + '</td></tr>').join('');
    return '' +
      '<div class="pg-head"><div class="tt"><h1>Equipos y mediciones</h1><div class="sub">Mantenimiento de equipos (MN-01) y control de instrumentos de medición (MN-02)</div></div></div>' +
      '<div class="kpis g-4" style="display:grid;margin-bottom:20px">' +
      kpi({ ic: 'ph-wrench', lb: 'Equipos en obra', val: S.equipos.length, foot: '<span>' + S.equipos.filter(e => e.estado === 'En reparación').length + ' en reparación</span>' }) +
      kpi({ ic: 'ph-ruler', lb: 'Instrumentos', val: S.instrumentos.length }) +
      kpi({ ic: 'ph-seal-check', lb: 'Calibrados', val: S.instrumentos.filter(i => i.estado === 'Calibrado').length, tono: 'ok' }) +
      kpi({ ic: 'ph-warning-circle', lb: 'Calibración vencida / por vencer', val: instrAlerta().length, tono: S.instrumentos.some(i => i.estado === 'Vencido') ? 'danger' : 'warn' }) +
      '</div>' +
      '<div class="card" style="margin-bottom:20px"><div class="card-h"><h3>Instrumentos de medición</h3><span class="mini">MN-02 · calibración trazable</span></div><div class="tabla-wrap"><table class="tabla"><thead><tr><th>Código</th><th>Instrumento</th><th>Obra</th><th>Estado</th><th>Última calibración</th><th>Próxima</th><th>Patrón</th></tr></thead><tbody>' + imFilas + '</tbody></table></div></div>' +
      '<div class="card"><div class="card-h"><h3>Equipos</h3><span class="mini">MN-01 · mantenimiento preventivo</span></div><div class="tabla-wrap"><table class="tabla"><thead><tr><th>Código</th><th>Equipo</th><th>Obra</th><th>Estado</th><th>Último mant.</th><th>Próximo</th></tr></thead><tbody>' + eqFilas + '</tbody></table></div></div>';
  };

  /* ============================================================ VISTA · PERSONAL ============================================================ */
  VISTAS.personal = function () {
    const compB = (c) => c === 'Cumple' ? badge('Cumple', 'b-ok') : badge('Brecha', 'b-warn');
    const filas = S.personal.map(p => '<tr><td>' + resp(p.nombre) + '</td><td class="t-prim">' + esc(p.puesto) + '</td><td><span class="tag-sector">' + esc(p.sector) + '</span></td><td style="width:150px">' + bar(p.cap, p.cap >= 80 ? 'ok' : p.cap >= 60 ? 'warn' : 'danger') + '</td><td class="c">' + (p.induccion === 'Sí' ? badge('Sí', 'b-ok') : badge(p.induccion, 'b-warn')) + '</td><td>' + compB(p.comp) + '</td></tr>').join('');
    const capB = (e) => e === 'Realizada' ? badge('Realizada', 'b-ok') : badge('Programada', 'b-warn');
    const capFilas = S.capacitaciones.map(c => '<tr><td class="t-prim">' + esc(c.tema) + '</td><td><span class="tag-sector">' + esc(c.sector) + '</span></td><td class="t-sec">' + fFecha(c.fecha) + '</td><td class="c">' + (c.asist || '—') + '</td><td>' + capB(c.estado) + '</td></tr>').join('');
    return '' +
      '<div class="pg-head"><div class="tt"><h1>Personal y capacitación</h1><div class="sub">Competencias (PE-01), matriz de competencias y plan anual de capacitación (PE-01-F4)</div></div><div class="acc"><button class="btn primary" data-accion="cap-nueva"><i class="ph ph-plus"></i>Registrar capacitación</button></div></div>' +
      '<div class="kpis g-4" style="display:grid;margin-bottom:20px">' +
      kpi({ ic: 'ph-users', lb: 'Personas en el sistema', val: S.personal.length }) +
      kpi({ ic: 'ph-graduation-cap', lb: 'Capacitación promedio', val: capacitacionGlobal(), u: '%', tono: capacitacionGlobal() >= 85 ? 'ok' : '' }) +
      kpi({ ic: 'ph-warning', lb: 'Brechas de competencia', val: S.personal.filter(p => p.comp === 'Brecha').length, tono: 'warn' }) +
      kpi({ ic: 'ph-calendar-check', lb: 'Capacitaciones del año', val: S.capacitaciones.length, foot: '<span>' + S.capacitaciones.filter(c => c.estado === 'Programada').length + ' programadas</span>' }) +
      '</div>' +
      '<div class="card" style="margin-bottom:20px"><div class="card-h"><h3>Matriz de competencias</h3><span class="mini">PE-01-F3</span></div><div class="tabla-wrap"><table class="tabla"><thead><tr><th>Persona</th><th>Puesto</th><th>Sector</th><th>Capacitación</th><th class="c">Inducción</th><th>Competencia</th></tr></thead><tbody>' + filas + '</tbody></table></div></div>' +
      '<div class="card"><div class="card-h"><h3>Plan anual de capacitación</h3><span class="mini">PE-01-F4</span></div><div class="tabla-wrap"><table class="tabla"><thead><tr><th>Tema</th><th>Sector</th><th>Fecha</th><th class="c">Asistentes</th><th>Estado</th></tr></thead><tbody>' + capFilas + '</tbody></table></div></div>';
  };

  /* ============================================================ VISTA · SEGURIDAD Y AMBIENTE ============================================================ */
  VISTAS.sstya = function () {
    const nivB = (n) => n === 'Alto' ? badge('Alto', 'b-danger') : n === 'Medio' ? badge('Medio', 'b-warn') : badge('Bajo', 'b-ok');
    const signB = (s) => s === 'Significativo' ? badge('Significativo', 'b-danger') : badge(s, 'b-warn');
    const riesgos = S.riesgos.map(r => '<tr><td class="t-prim">' + esc(r.tarea) + '</td><td class="t-sec">' + esc(r.peligro) + '</td><td>' + nivB(r.nivel) + '</td><td class="t-sec">' + esc(r.control) + '</td><td>' + badge(r.estado, r.estado === 'Controlado' ? 'b-ok' : 'b-warn') + '</td></tr>').join('');
    const inc = S.incidentes.map(i => '<tr><td class="t-sec">' + fFecha(i.fecha) + '</td><td class="t-prim">' + esc(i.tipo) + '</td><td class="t-sec">' + esc(i.obra) + '</td><td>' + badge(i.gravedad, i.gravedad === 'Leve' ? 'b-neutral' : 'b-warn') + '</td><td>' + (i.fua ? '<a class="mini-link" href="#/fua/' + esc(i.fua) + '">' + esc(i.fua) + '</a>' : badge(i.estado, i.estado === 'Cerrado' ? 'b-ok' : 'b-warn')) + '</td></tr>').join('');
    return '' +
      '<div class="pg-head"><div class="tt"><h1>Seguridad y ambiente</h1><div class="sub">ISO 45001 (SSTyA) e ISO 14001 (ambiente): matriz IPER, aspectos ambientales e incidentes</div></div>' +
      '<div class="acc"><span class="iso-tag iso45"><i class="ph-fill ph-shield-check"></i>45001</span><span class="iso-tag iso14"><i class="ph-fill ph-leaf"></i>14001</span><button class="btn primary" data-accion="inc-nuevo"><i class="ph ph-plus"></i>Registrar incidente</button></div></div>' +
      '<div class="kpis g-4" style="display:grid;margin-bottom:20px">' +
      kpi({ ic: 'ph-shield-warning', lb: 'Riesgos altos', val: S.riesgos.filter(r => r.nivel === 'Alto').length, tono: 'warn', foot: '<span>todos con control</span>' }) +
      kpi({ ic: 'ph-first-aid', lb: 'Accidentes con días perdidos', val: S.incidentes.filter(i => i.tipo === 'Accidente' && i.gravedad !== 'Leve' && i.fecha.slice(0, 4) === HOY.slice(0, 4)).length, tono: S.incidentes.some(i => i.tipo === 'Accidente' && i.gravedad !== 'Leve' && i.fecha.slice(0, 4) === HOY.slice(0, 4)) ? 'warn' : 'ok', foot: '<span>en el año</span>' }) +
      kpi({ ic: 'ph-leaf', lb: 'Aspectos significativos', val: S.aspectosAmb.filter(a => a.signif === 'Significativo').length, tono: 'warn' }) +
      kpi({ ic: 'ph-recycle', lb: 'Residuos segregados', val: 86, u: '%', foot: '<span>objetivo 90%</span>' }) +
      '</div>' +
      '<div class="card" style="margin-bottom:20px"><div class="card-h"><h3>Matriz IPER</h3><span class="mini">GS-01-F1 · identificación de peligros</span></div><div class="tabla-wrap"><table class="tabla"><thead><tr><th>Tarea</th><th>Peligro</th><th>Nivel</th><th>Control</th><th>Estado</th></tr></thead><tbody>' + riesgos + '</tbody></table></div></div>' +
      '<div class="grid g-2">' +
      '<div class="card"><div class="card-h"><h3>Aspectos ambientales</h3><span class="mini">GA-01-F1</span></div><div class="tabla-wrap"><table class="tabla"><thead><tr><th>Aspecto</th><th>Impacto</th><th>Signif.</th></tr></thead><tbody>' + S.aspectosAmb.map(a => '<tr><td class="t-prim">' + esc(a.aspecto) + '</td><td class="t-sec">' + esc(a.impacto) + '</td><td>' + signB(a.signif) + '</td></tr>').join('') + '</tbody></table></div></div>' +
      '<div class="card"><div class="card-h"><h3>Incidentes</h3><span class="mini">registro del año</span></div><div class="tabla-wrap"><table class="tabla"><thead><tr><th>Fecha</th><th>Tipo</th><th>Obra</th><th>Gravedad</th><th>Estado</th></tr></thead><tbody>' + inc + '</tbody></table></div></div>' +
      '</div>';
  };

  /* ============================================================ VISTA · DIRECCIÓN ============================================================ */
  VISTAS.direccion = function () {
    const rd = S.revisionDireccion; const foda = S.foda;
    const fodaBox = (t, arr, ic, col) => '<div class="card card-pad"><div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;font-weight:700"><i class="ph ' + ic + '" style="color:' + col + ';font-size:18px"></i>' + t + '</div><ul style="margin:0;padding-left:18px;font-size:13px;color:var(--ink-soft);line-height:1.8">' + arr.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></div>';
    const partes = S.partesInteresadas.map(p => '<tr><td class="t-prim">' + esc(p.parte) + '</td><td class="t-sec">' + esc(p.necesidad) + '</td><td>' + badge(p.nivel, p.nivel === 'Alto' ? 'b-danger' : 'b-warn') + '</td></tr>').join('');
    return '' +
      '<div class="pg-head"><div class="tt"><h1>Dirección</h1><div class="sub">Revisión por la Dirección (DI-01), planeamiento estratégico (DI-02) y mapa de procesos (DI-04)</div></div></div>' +
      '<div class="grid g-2-1" style="margin-bottom:22px">' +
      '<div class="card"><div class="card-h"><h3>Última revisión por la Dirección</h3><span class="mini">DI-01-F1</span><div class="acc">' + badge(rd.estado, 'b-ok') + '</div></div><div class="card-pad"><div class="grid g-2">' +
      '<div><div class="section-t" style="margin-top:0">Entradas</div><ul style="margin:0;padding-left:18px;font-size:13px;color:var(--ink-soft);line-height:1.8">' + rd.entradas.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></div>' +
      '<div><div class="section-t" style="margin-top:0">Salidas / decisiones</div><ul style="margin:0;padding-left:18px;font-size:13px;color:var(--ink-soft);line-height:1.8">' + rd.salidas.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></div>' +
      '</div></div></div>' +
      '<div class="card card-pad"><div class="section-t" style="margin-top:0">Fechas</div><div class="ficha"><div class="f"><label>Realizada</label><div class="v">' + fFecha(rd.fecha) + '</div></div><div class="f"><label>Próxima</label><div class="v">' + fFecha(rd.proxima) + '</div></div></div><div class="sep"></div><p class="nota">La revisión por la Dirección evalúa el desempeño del SGI y define las acciones de mejora. Argos reúne automáticamente las entradas (auditorías, FUAs, objetivos, satisfacción, proveedores).</p></div></div>' +
      '<div class="section-t">Análisis FODA · DI-02-F1</div>' +
      '<div class="grid g-2" style="margin-bottom:22px">' + fodaBox('Fortalezas', foda.f, 'ph-arrow-fat-up', 'var(--ok)') + fodaBox('Oportunidades', foda.o, 'ph-lightbulb', 'var(--brand)') + fodaBox('Debilidades', foda.d, 'ph-arrow-fat-down', 'var(--warn)') + fodaBox('Amenazas', foda.a, 'ph-warning', 'var(--danger)') + '</div>' +
      '<div class="card"><div class="card-h"><h3>Partes interesadas</h3><span class="mini">DI-02-F2</span></div><div class="tabla-wrap"><table class="tabla"><thead><tr><th>Parte interesada</th><th>Necesidad / expectativa</th><th>Relevancia</th></tr></thead><tbody>' + partes + '</tbody></table></div></div>';
  };

  /* ============================================================ VISTA · MEJORA Y OBJETIVOS ============================================================ */
  /* ============================================================ VISTA · LEGALES ============================================================ */
  VISTAS.legales = function () {
    const estB = (e) => e === 'Cumple' ? badge('Cumple', 'b-ok') : e === 'En seguimiento' ? badge('En seguimiento', 'b-warn') : badge(e, 'b-danger');
    const filas = S.legales.map(l => '<tr><td><div class="t-prim">' + esc(l.requisito) + '</div></td><td>' + badge(l.tipo, 'b-neutral') + '</td><td class="c">' + (l.aplica === 'Sí' ? badge('Aplica', 'b-info') : '—') + '</td><td>' + estB(l.estado) + '</td><td class="t-sec">' + fFecha(l.ultVerif) + '</td><td>' + badge(venceTxt(l.prox), dias(l.prox) < 0 ? 'b-danger' : dias(l.prox) <= 60 ? 'b-warn' : 'b-neutral') + '</td></tr>').join('');
    return '' +
      '<div class="pg-head"><div class="tt"><h1>Requisitos legales</h1><div class="sub">Matriz de identificación y verificación de requisitos legales y otros aplicables (RL-01)</div></div></div>' +
      '<div class="kpis g-3" style="display:grid;margin-bottom:20px">' +
      kpi({ ic: 'ph-scales', lb: 'Requisitos identificados', val: S.legales.length }) +
      kpi({ ic: 'ph-check-circle', lb: 'En cumplimiento', val: S.legales.filter(l => l.estado === 'Cumple').length, tono: 'ok' }) +
      kpi({ ic: 'ph-clock', lb: 'En seguimiento', val: S.legales.filter(l => l.estado !== 'Cumple').length, tono: 'warn' }) +
      '</div>' +
      '<div class="card"><div class="card-h"><h3>Matriz de requisitos legales</h3><span class="mini">RL-01 · seguridad · ambiente · general</span></div><div class="tabla-wrap"><table class="tabla"><thead><tr><th>Requisito</th><th>Tipo</th><th class="c">Aplica</th><th>Estado</th><th>Última verif.</th><th>Próxima</th></tr></thead><tbody>' + filas + '</tbody></table></div></div>';
  };

  /* ============================================================ VISTA · CÓMO TE SIMPLIFICA ============================================================ */
  VISTAS.como = function () {
    const comp = [
      ['ph-presentation-chart', 'Información para la dirección', 'Cada área en su sistema; los números se juntan a mano y llegan tarde.', 'Un tablero que se arma solo con los datos de todos los sistemas.'],
      ['ph-flow-arrow', 'Objetivos entre áreas', 'Cada sector fija su objetivo por separado y no siempre coinciden.', 'El plan de producción define la meta de cada área y avisa si no cierra.'],
      ['ph-translate', 'Cada área mide distinto', 'Plata, m², horas hombre, accidentes: cada una con su planilla y su unidad.', 'Cada área sigue con su sistema. Su dato se traduce a objetivo, real, tendencia y estado.'],
      ['ph-clock', 'Tiempo para armar el informe', 'Pedir planillas, unificarlas y armar el resumen lleva días.', 'Los datos se leen solos (diario, semanal o mensual) y el tablero está siempre al día.'],
      ['ph-warning-circle', 'Desvíos', 'Un desvío se ve cuando ya pasó, en la reunión del mes.', 'El tablero pone primero lo que se desvía, con el área y el responsable.'],
    ];
    const aa = comp.map(c => '<div class="aa-row"><div class="aa-area"><i class="ph ' + c[0] + '"></i>' + esc(c[1]) + '</div>' +
      '<div class="aa-hoy"><span class="lb">Hoy</span>' + esc(c[2]) + '</div>' +
      '<div class="aa-ahora"><span class="lb"><i class="ph-fill ph-check-circle"></i>Con Argos</span>' + esc(c[3]) + '</div></div>').join('');
    const mods = [
      ['ph-seal-check', 'Calidad e ISO', 'Documentos, acciones (FUA) y auditorías.', 'panel'],
      ['ph-buildings', 'Obras', 'Partes diarios, avance por rubro e inspecciones.', 'obras'],
      ['ph-handshake', 'Compras y proveedores', 'Pedidos de obra y evaluación de proveedores.', 'compras'],
      ['ph-shield-check', 'Seguridad y ambiente', 'Incidentes y control ambiental.', 'sstya'],
    ];
    const mg = mods.map(m => '<div class="carga clic" data-ir="' + m[3] + '"><div class="ci"><i class="ph ' + m[0] + '"></i></div><div class="ct">' + esc(m[1]) + '<span class="t-sec" style="display:block;font-weight:400;font-size:12.5px;margin-top:3px">' + esc(m[2]) + '</span></div><span class="mini-link">Ver módulo <i class="ph ph-arrow-right"></i></span></div>').join('');
    return '' +
      '<div class="como-hero"><h1>Toda la empresa en una sola pantalla.</h1>' +
      '<p>Hoy cada área trabaja con su sistema, su planilla y su forma de medir, y juntar la información lleva tiempo. Argos es la capa que se conecta a esos sistemas: traduce cada dato a un lenguaje común y le muestra a la dirección cómo rinde cada área contra su objetivo, con un plan que tiene que cerrar entre todas.</p>' +
      '<div class="cta"><button class="btn blanco" data-ir="tablero"><i class="ph ph-presentation-chart"></i>Ver el tablero de dirección</button><button class="btn" data-ir="plan"><i class="ph ph-flow-arrow"></i>Ver el plan integrado</button></div></div>' +
      '<div class="section-t" style="margin-top:0">Cómo funciona, en tres pasos</div>' +
      '<div class="flujo" style="margin-bottom:26px"><div class="fp"><div class="fn">1</div><b>Se conecta</b><span>Lee el sistema o la planilla de cada área: contable, sueldos, obra, compras, licitaciones, seguridad.</span></div><div class="fp"><div class="fn">2</div><b>Traduce</b><span>Cada dato pasa a un lenguaje común: objetivo, valor real, tendencia y estado.</span></div><div class="fp"><div class="fn">3</div><b>Muestra</b><span>La dirección ve todas las áreas igual, y el plan avisa si los objetivos no coinciden.</span></div></div>' +
      '<div class="section-t" style="margin-top:0">Antes y ahora</div>' +
      '<div class="aa">' + aa + '</div>' +
      '<div class="section-t">Opcional · si un área no tiene sistema</div>' +
      '<p class="nota" style="margin:-4px 0 14px">No hace falta cambiar nada de lo que ya usan. Si alguna área lleva todo en papel o en planillas sueltas, puede registrar en los módulos de Argos y su dato entra al tablero igual que el resto.</p>' +
      '<div class="cargas">' + mg + '</div>';
  };

  /* ============================================================ Drawer / Modal / Toast / Paleta ============================================================ */
  function drawer(titulo, sub, body, pie) {
    setH($('#drawer'), '<div class="drawer-h"><div class="tt"><h2>' + titulo + '</h2>' + (sub ? '<div class="sub">' + sub + '</div>' : '') + '</div><button class="x" data-accion="cerrar-drawer"><i class="ph ph-x"></i></button></div><div class="drawer-b">' + body + '</div>' + (pie ? '<div class="drawer-f">' + pie + '</div>' : ''));
    $('#drawer-wrap').classList.add('on'); $('#drawer-wrap').setAttribute('aria-hidden', 'false');
    setTimeout(() => { const d = $('#drawer'); if (d) d.focus(); }, 20);
  }
  function cerrarDrawer() { $('#drawer-wrap').classList.remove('on'); $('#drawer-wrap').setAttribute('aria-hidden', 'true'); }
  function cerrarDrawerUser() { cerrarDrawer(); if (location.hash.indexOf('#/fua/') === 0) { try { history.replaceState(null, '', '#/fua'); } catch (e) { location.hash = '#/fua'; } } }
  function modalReiniciar() { modal('Reiniciar datos de ejemplo', '<p class="nota">Vas a restablecer la maqueta a su estado inicial. Se pierden las acciones (FUA) que hayas creado o avanzado en esta sesión.</p>', '<button class="btn" data-accion="cerrar-modal">Cancelar</button><button class="btn danger" data-accion="reiniciar-ok"><i class="ph ph-arrow-counter-clockwise"></i>Reiniciar</button>'); }
  function modal(titulo, body, pie) {
    setH($('#modal'), '<div class="modal-h"><div class="tt"><h2>' + titulo + '</h2></div><button class="x" data-accion="cerrar-modal"><i class="ph ph-x"></i></button></div><div class="modal-b">' + body + '</div>' + (pie ? '<div class="modal-f">' + pie + '</div>' : ''));
    $('#modal-wrap').classList.add('on'); $('#modal-wrap').setAttribute('aria-hidden', 'false');
    setTimeout(() => { const i = $('#modal input,#modal select,#modal textarea'); if (i) i.focus(); }, 30);
  }
  function cerrarModal() { $('#modal-wrap').classList.remove('on'); $('#modal-wrap').setAttribute('aria-hidden', 'true'); }
  let toastT;
  function toast(msg) { const t = $('#toast'); setH(t, '<i class="ph-fill ph-check-circle"></i>' + esc(msg)); t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }

  /* ---------- Nueva FUA ---------- */
  function proxFecha(d) { const x = new Date(HOY + 'T00:00'); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10); }
  function modalNuevaFua() {
    const secOpts = window.SEED.sectores.map(s => '<option value="' + s.sc + '">' + esc(s.sc + ' · ' + s.nombre) + '</option>').join('');
    const body = '<div class="campo"><label>Tipo de acción</label><select class="input" id="nf-tipo">' +
      '<option value="NC">No conformidad (NC)</option><option value="RC">Reclamo de cliente (RC)</option><option value="Obs">Observación (Obs)</option><option value="AC">Acción correctiva (AC)</option><option value="OM">Oportunidad de mejora (OM)</option></select></div>' +
      '<div class="campo"><label>Título / problema</label><input class="input" id="nf-tit" placeholder="Ej.: Desvío en el control de recepción de acero"></div>' +
      '<div class="campo"><label>Descripción</label><textarea class="input" id="nf-desc" placeholder="Describí el problema (o el beneficio si es una OM)"></textarea></div>' +
      '<div class="campo-row"><div class="campo"><label>Sector</label><select class="input" id="nf-sec">' + secOpts + '</select></div>' +
      '<div class="campo"><label>Responsable</label><input class="input" id="nf-resp" placeholder="Ej.: A. Ferrer"></div></div>' +
      '<div class="campo-row"><div class="campo"><label>Origen</label><input class="input" id="nf-origen" placeholder="Obra / auditoría / cliente / proceso"></div>' +
      '<div class="campo"><label>Vencimiento</label><input class="input" type="date" id="nf-vence" value="' + proxFecha(21) + '"></div></div>' +
      '<div class="campo"><label>Obra (si corresponde)</label><select class="input" id="nf-obra"><option value="">No es de una obra</option>' + S.obras.map(o => '<option value="' + esc(o.nombre) + '">' + esc(o.nombre) + '</option>').join('') + '</select></div>';
    modal('Nueva acción · FUA', body, '<button class="btn" data-accion="cerrar-modal">Cancelar</button><button class="btn primary" data-accion="nueva-fua-ok"><i class="ph ph-check"></i>Crear acción</button>');
  }
  function nextFuaCod() {
    const usados = S.fuas.map(f => parseInt((f.cod.match(/FUA-2026-(\d+)/) || [])[1], 10)).filter(n => !isNaN(n));
    return 'FUA-2026-' + String((usados.length ? Math.max.apply(null, usados) : 41) + 1).padStart(3, '0');
  }
  /* Una carga en obra/seguridad abre sola su FUA: queda en Acciones, en el Panel y en la obra */
  function fuaAuto(x) {
    const cod = nextFuaCod();
    S.fuas.unshift({ cod: cod, tipo: x.tipo, titulo: x.titulo, sec: x.sec, origen: x.origen, obra: x.obra || '', rubro: x.rubro || '', apertura: HOY, vence: proxFecha(x.dias || 15), resp: x.resp || 'Sin asignar', estado: 'Abierta', desc: x.desc || x.titulo, disposicion: '', causa: '', accion: '', verif: '', cierre: '' });
    return cod;
  }
  function crearFua() {
    const tit = $('#nf-tit').value.trim(), desc = $('#nf-desc').value.trim();
    if (!tit) { $('#nf-tit').focus(); $('#nf-tit').style.borderColor = 'var(--danger)'; toast('Poné un título para la acción'); return; }
    const cod = nextFuaCod();
    S.fuas.unshift({ cod: cod, tipo: $('#nf-tipo').value, titulo: tit, sec: $('#nf-sec').value, origen: $('#nf-origen').value.trim() || ($('#nf-obra').value ? 'Obra · ' + $('#nf-obra').value : 'Proceso'), obra: $('#nf-obra').value, apertura: HOY, vence: $('#nf-vence').value || proxFecha(21), resp: $('#nf-resp').value.trim() || 'Sin asignar', estado: 'Abierta', desc: desc || tit, disposicion: '', causa: '', accion: '', verif: '', cierre: '' });
    guardar(); cerrarModal(); toast('Acción ' + cod + ' creada'); location.hash = '#/fua/' + cod; render();
  }
  const ESTADO_POR_PASO = { disposicion: 'En análisis', causa: 'Acción en curso', accion: 'Acción en curso', verif: 'Verificación' };
  function modalAvanzar(cod) {
    const f = S.fuas.find(x => x.cod === cod); if (!f) return;
    const i = PASOS.findIndex(s => !f[s.k]); if (i < 0) return;
    const paso = PASOS[i];
    modal('Registrar: ' + paso.t, '<div class="campo"><label>' + paso.t + '</label><div class="ayuda" style="margin-top:0;margin-bottom:8px">' + esc(paso.d) + '</div><textarea class="input" id="av-txt" style="min-height:100px" placeholder="Escribí el registro…"></textarea></div>', '<button class="btn" data-accion="cerrar-modal">Cancelar</button><button class="btn primary" data-accion="av-ok" data-cod="' + esc(cod) + '" data-k="' + paso.k + '"><i class="ph ph-check"></i>Guardar</button>');
  }
  function guardarAvance(cod, k) {
    const f = S.fuas.find(x => x.cod === cod); if (!f) return;
    const txt = $('#av-txt').value.trim(); if (!txt) { $('#av-txt').focus(); $('#av-txt').style.borderColor = 'var(--danger)'; toast('Completá el registro antes de guardar'); return; }
    f[k] = txt;
    if (ESTADO_POR_PASO[k] && f.estado !== 'Cerrada') f.estado = ESTADO_POR_PASO[k];
    guardar(); cerrarModal(); const tg = '#/fua/' + cod; if (location.hash !== tg) location.hash = tg; else render(); toast('Registro guardado en ' + cod);
  }
  function cerrarFuaAccion(cod) {
    const f = S.fuas.find(x => x.cod === cod); if (!f) return;
    f.cierre = HOY; f.estado = 'Cerrada'; if (!f.verif) f.verif = 'Verificada al cierre el ' + fFecha(HOY) + '.';
    guardar(); cerrarDrawer(); render(); toast('Acción ' + cod + ' cerrada');
  }

  /* ---------- Motor de formularios de carga (el día a día se carga acá) ---------- */
  function secOpts() { return window.SEED.sectores.map(s => [s.sc, s.sc + ' · ' + s.nombre]); }
  function obraOpts() { return S.obras.map(o => [o.nombre, o.nombre]); }
  function formModal(titulo, campos, onOk, okLabel) {
    const body = campos.map(c => {
      const id = 'fm-' + c.k;
      let input;
      if (c.type === 'textarea') input = '<textarea class="input" id="' + id + '"' + (c.ph ? ' placeholder="' + esc(c.ph) + '"' : '') + '>' + esc(c.value || '') + '</textarea>';
      else if (c.type === 'select') input = '<select class="input" id="' + id + '">' + c.opts.map(o => { const val = Array.isArray(o) ? o[0] : o, lab = Array.isArray(o) ? o[1] : o; return '<option value="' + esc(val) + '"' + (c.value === val ? ' selected' : '') + '>' + esc(lab) + '</option>'; }).join('') + '</select>';
      else input = '<input class="input" type="' + (c.type || 'text') + '" id="' + id + '"' + (c.ph ? ' placeholder="' + esc(c.ph) + '"' : '') + (c.value != null ? ' value="' + esc(c.value) + '"' : '') + '>';
      return '<div class="campo' + (c.half ? ' fm-half' : '') + '"><label for="' + id + '">' + esc(c.label) + (c.req ? ' <span style="color:var(--danger-ink)">*</span>' : '') + '</label>' + input + (c.ayuda ? '<div class="ayuda">' + esc(c.ayuda) + '</div>' : '') + '</div>';
    }).join('');
    modal(titulo, '<div class="fm-grid">' + body + '</div>', '<button class="btn" data-accion="cerrar-modal">Cancelar</button><button class="btn primary" id="fm-ok"><i class="ph ph-check"></i>' + esc(okLabel || 'Guardar') + '</button>');
    $('#fm-ok').addEventListener('click', function () {
      const vals = {}; let bad = null;
      campos.forEach(c => { const el = $('#fm-' + c.k); const v = (el.value || '').trim(); vals[c.k] = v; if (c.req && !v && !bad) bad = el; });
      if (bad) { bad.focus(); bad.style.borderColor = 'var(--danger)'; toast('Completá los campos obligatorios'); return; }
      onOk(vals);
    });
  }
  function irYrender(hash) { if (location.hash !== hash) location.hash = hash; else render(); }

  function cargarDocumento() {
    formModal('Cargar documento', [
      { k: 'cod', label: 'Código', req: true, ph: 'Ej.: CN-07', half: true },
      { k: 'rev', label: 'Revisión', value: '01', half: true },
      { k: 'nombre', label: 'Nombre del documento', req: true, ph: 'Ej.: Control de hormigón en obra' },
      { k: 'tipo', label: 'Tipo', type: 'select', opts: ['Procedimiento', 'Formulario', 'Instructivo', 'Anexo'], half: true },
      { k: 'sec', label: 'Sector', type: 'select', opts: secOpts(), half: true },
      { k: 'resp', label: 'Responsable', ph: 'Ej.: Resp. Construcciones', half: true },
      { k: 'prox', label: 'Próxima revisión', type: 'date', value: proxFecha(365), half: true },
    ], v => { S.documentos.unshift({ cod: v.cod, nombre: v.nombre, tipo: v.tipo, sec: v.sec, rev: v.rev || '01', estado: 'Vigente', emision: HOY, prox: v.prox || proxFecha(365), resp: v.resp || 'Sin asignar' }); guardar(); cerrarModal(); docSec = 'TODOS'; irYrender('#/documentos'); toast('Documento ' + v.cod + ' cargado'); }, 'Cargar documento');
  }
  function nuevaRevision(cod, revQ) {
    const d = S.documentos.find(x => x.cod === cod && (!revQ || x.rev === revQ)); if (!d) return;
    formModal('Nueva revisión · ' + d.cod, [
      { k: 'rev', label: 'Nueva revisión', value: String(+d.rev + 1).padStart(2, '0'), req: true, half: true },
      { k: 'prox', label: 'Próxima revisión', type: 'date', value: proxFecha(365), half: true },
      { k: 'motivo', label: 'Motivo del cambio', type: 'textarea', ph: 'Qué cambió en esta revisión' },
    ], v => { d.rev = v.rev; d.emision = HOY; d.prox = v.prox || proxFecha(365); d.estado = 'Vigente'; guardar(); cerrarModal(); render(); toast(d.cod + ' actualizado a Rev. ' + v.rev); }, 'Emitir revisión');
  }
  function registrarCapacitacion() {
    formModal('Registrar capacitación', [
      { k: 'tema', label: 'Tema', req: true, ph: 'Ej.: Uso de EPP en altura' },
      { k: 'sector', label: 'Sector', type: 'select', opts: window.SEED.sectores.map(s => s.sc), half: true },
      { k: 'fecha', label: 'Fecha', type: 'date', value: proxFecha(14), half: true },
      { k: 'estado', label: 'Estado', type: 'select', opts: ['Programada', 'Realizada'], half: true },
      { k: 'asist', label: 'Asistentes', type: 'number', value: '0', half: true },
    ], v => { S.capacitaciones.unshift({ tema: v.tema, sector: v.sector, fecha: v.fecha || HOY, estado: v.estado, asist: +v.asist || 0 }); guardar(); cerrarModal(); irYrender('#/personal'); toast('Capacitación registrada'); }, 'Registrar');
  }
  function evaluarProveedor() {
    formModal('Evaluar proveedor', [
      { k: 'nombre', label: 'Proveedor', req: true, ph: 'Ej.: Hierros del Sur S.A.' },
      { k: 'rubro', label: 'Rubro', ph: 'Ej.: Acero / hierro', half: true },
      { k: 'cuit', label: 'CUIT', ph: '30-........-.', half: true },
      { k: 'puntaje', label: 'Puntaje (0-100)', type: 'number', value: '80', half: true },
      { k: 'estado', label: 'Resultado', type: 'select', opts: ['Aprobado', 'Condicionado', 'No apto'], half: true },
      { k: 'poliza', label: 'Póliza', type: 'select', opts: ['Vigente', 'Por vencer', 'Vencida'], half: true },
    ], v => { const pt = Math.max(0, Math.min(100, Math.round(+v.puntaje) || 0)); const ex = S.proveedores.find(p => norm(p.nombre) === norm(v.nombre)); if (ex) { ex.estado = v.estado; ex.puntaje = pt; ex.ultEval = HOY; ex.poliza = v.poliza; if (v.rubro) ex.rubro = v.rubro; if (v.cuit) ex.cuit = v.cuit; } else S.proveedores.unshift({ nombre: v.nombre, rubro: v.rubro || '—', cuit: v.cuit || '—', estado: v.estado, puntaje: pt, ultEval: HOY, poliza: v.poliza }); guardar(); cerrarModal(); irYrender('#/compras'); toast(ex ? 'Proveedor reevaluado' : 'Proveedor evaluado'); }, 'Guardar evaluación');
  }
  function registrarIncidente() {
    formModal('Registrar incidente', [
      { k: 'tipo', label: 'Tipo', type: 'select', opts: ['Cuasi-accidente', 'Primeros auxilios', 'Accidente', 'Incidente ambiental'], half: true },
      { k: 'gravedad', label: 'Gravedad', type: 'select', opts: ['Leve', 'Moderada', 'Grave'], half: true },
      { k: 'obra', label: 'Obra', type: 'select', opts: obraOpts() },
      { k: 'fecha', label: 'Fecha', type: 'date', value: HOY, half: true },
      { k: 'desc', label: 'Descripción', type: 'textarea', req: true, ph: 'Qué pasó' },
    ], v => {
      if (v.fecha && v.fecha > HOY) { toast('El incidente no puede tener fecha futura'); return; }
      const inc = { fecha: v.fecha || HOY, obra: v.obra, tipo: v.tipo, gravedad: v.gravedad, estado: 'Abierto', desc: v.desc };
      let msg = 'Incidente registrado';
      if (v.tipo === 'Accidente' || v.tipo === 'Incidente ambiental' || v.gravedad !== 'Leve') {
        inc.fua = fuaAuto({ tipo: 'NC', titulo: v.tipo + ' en ' + v.obra + ' — investigar causa', sec: v.tipo === 'Incidente ambiental' ? 'GA' : 'GS', origen: 'Incidente · ' + v.obra, obra: v.obra, resp: 'C. Giménez', desc: v.desc, dias: 10 });
        inc.estado = 'En investigación'; msg = 'Incidente registrado · se abrió ' + inc.fua + ' para investigarlo';
      }
      S.incidentes.unshift(inc); guardar(); cerrarModal(); irYrender('#/sstya'); toast(msg);
    }, 'Registrar');
  }
  function nuevaObra() {
    formModal('Nueva obra', [
      { k: 'nombre', label: 'Nombre de la obra', req: true, ph: 'Ej.: Edificio Catalinas' },
      { k: 'cliente', label: 'Cliente / comitente', req: true, ph: 'Ej.: Desarrolladora del Plata' },
      { k: 'ubic', label: 'Ubicación', ph: 'Ej.: CABA', half: true },
      { k: 'tipo', label: 'Tipo', type: 'select', opts: ['Edificio de viviendas', 'Nave industrial', 'Obra industrial', 'Obra pública', 'Vivienda unifamiliar'], half: true },
      { k: 'jefe', label: 'Jefe de obra', type: 'select', opts: S.personal.filter(p => p.puesto === 'Jefe de Obra').map(p => p.nombre), half: true },
      { k: 'inicio', label: 'Inicio', type: 'date', value: HOY, half: true },
      { k: 'fin', label: 'Fin previsto', type: 'date', value: proxFecha(540), half: true },
    ], v => {
      if (S.obras.some(o => o.nombre === v.nombre)) { toast('Ya hay una obra con ese nombre'); return; }
      v.inicio = v.inicio || HOY; v.fin = v.fin || proxFecha(540);
      if (v.fin <= v.inicio) { toast('El fin previsto tiene que ser posterior al inicio'); return; }
      const usados = S.obras.map(o => parseInt((o.cod.match(/OB-26-(\d+)/) || [])[1], 10)).filter(n => !isNaN(n));
      const cod = 'OB-26-' + String((usados.length ? Math.max.apply(null, usados) : 0) + 1).padStart(2, '0');
      const ind = v.tipo === 'Nave industrial' || v.tipo === 'Obra industrial';
      const tpl = ind ? [['Obrador y tareas preliminares', 3], ['Movimiento de suelos', 8], ['Fundaciones', 12], ['Estructura metálica', 25], ['Cubierta y cerramientos', 15], ['Pisos industriales', 15], ['Instalaciones', 17], ['Obras exteriores', 5]]
        : [['Obrador y tareas preliminares', 3], ['Movimiento de suelos y excavación', 5], ['Fundaciones', 8], ['Estructura de H°A°', 25], ['Mampostería', 10], ['Instalaciones', 22], ['Revoques y contrapisos', 9], ['Carpinterías', 6], ['Terminaciones y pintura', 12]];
      S.obras.push({ cod: cod, nombre: v.nombre, cliente: v.cliente, ubic: v.ubic || '—', tipo: v.tipo, jefe: v.jefe || 'Sin asignar', inicio: v.inicio || HOY, fin: v.fin || proxFecha(540), estado: 'En ejecución', planCal: 0, inspTotal: 0, inspAprob: 0, inspPend: 0, inspObs: 0, reclamosHist: 0, insp: [], partes: [], rubros: tpl.map(t => ({ r: t[0], peso: t[1], av: 0 })) });
      guardar(); cerrarModal(); irYrender('#/obra/' + cod); toast('Obra ' + cod + ' creada con su plan de rubros');
    }, 'Crear obra');
  }
  function rubroOpts(o) { return (o.rubros || []).map(r => [r.r, r.r + ' (' + r.av + '%)']); }
  function parteDiario(cod) {
    const o = S.obras.find(x => x.cod === cod); if (!o) return; if (!o.rubros || !o.rubros.length) { toast('Esta obra no tiene rubros cargados'); return; }
    formModal('Parte diario · ' + o.nombre, [
      { k: 'fecha', label: 'Fecha', type: 'date', value: HOY, half: true },
      { k: 'rubro', label: 'Rubro trabajado', type: 'select', opts: rubroOpts(o), value: (o.rubros.find(x => x.av < 100) || o.rubros[0]).r, half: true },
      { k: 'a', label: 'Avance acumulado del rubro (%)', type: 'number', req: true, ph: 'Ej.: 85', half: true, ayuda: 'Cuánto lleva el rubro en total, no solo lo de hoy.' },
      { k: 'personal', label: 'Personal en obra', type: 'number', value: '30', half: true },
      { k: 'clima', label: 'Clima', type: 'select', opts: ['Bueno', 'Nublado', 'Lluvia (obra parada)', 'Viento fuerte (grúa parada)'], half: true },
      { k: 'desvio', label: '¿Hubo un problema de calidad o seguridad?', type: 'select', opts: [['no', 'No'], ['si', 'Sí, abrir una acción (FUA)']], half: true },
      { k: 'obs', label: 'Qué se hizo / observaciones', type: 'textarea', ph: 'Ej.: Hormigonado de losa piso 9' },
    ], v => {
      const r = o.rubros.find(x => x.r === v.rubro); if (!r) return;
      if (v.fecha && v.fecha > HOY) { toast('El parte no puede tener fecha futura'); return; }
      const a = Math.round(+v.a);
      if (v.a === '' || isNaN(a) || a < 0 || a > 100) { toast('El avance tiene que ser un número entre 0 y 100'); return; }
      if (a < r.av) { toast('El avance acumulado no puede bajar: ' + r.r + ' ya lleva ' + r.av + '%'); return; }
      const parte = { fecha: v.fecha || HOY, rubro: r.r, de: r.av, a: a, personal: Math.max(0, +v.personal || 0), clima: v.clima, obs: v.obs || '—', por: o.jefe || 'Jefe de obra' };
      if (v.desvio === 'si') parte.fua = fuaAuto({ tipo: 'Obs', titulo: 'Desvío informado en parte diario — ' + r.r, sec: 'CN', origen: 'Parte diario · ' + o.nombre, obra: o.nombre, rubro: r.r, resp: o.jefe, desc: v.obs || 'Desvío informado desde obra.' });
      r.av = a; (o.partes = o.partes || []).unshift(parte); o.partes.sort((x, y) => y.fecha.localeCompare(x.fecha));
      guardar(); cerrarModal(); render();
      toast('Parte cargado · avance de obra ' + avanceObra(o) + '%' + (parte.fua ? ' · se abrió ' + parte.fua : ''));
    }, 'Cargar parte');
  }
  function pedidoMateriales(cod) {
    const o = cod ? S.obras.find(x => x.cod === cod) : null;
    const habil = S.proveedores.filter(p => p.estado !== 'No apto');
    const bloq = S.proveedores.filter(p => p.estado === 'No apto').map(p => p.nombre);
    const activas = S.obras.filter(x => x.estado === 'En ejecución');
    if (!activas.length || !habil.length) { toast('No hay obras en ejecución o proveedores habilitados'); return; }
    formModal('Pedido de materiales' + (o ? ' · ' + o.nombre : ''), [
      { k: 'obra', label: 'Obra', type: 'select', opts: activas.map(x => [x.nombre, x.nombre]), value: o ? o.nombre : '' },
      { k: 'material', label: 'Material', req: true, ph: 'Ej.: Hierro ADN 420 Ø10' },
      { k: 'cant', label: 'Cantidad', req: true, ph: 'Ej.: 8 t', half: true },
      { k: 'prov', label: 'Proveedor', type: 'select', opts: habil.map(p => [p.nombre, p.nombre + (p.estado === 'Condicionado' ? ' · Condicionado' : '')]), half: true },
      { k: 'nota', label: 'Proveedores bloqueados', type: 'textarea', value: bloq.length ? 'No aparecen los proveedores "No apto" (' + bloq.join(', ') + '): el sistema no deja pedirles.' : 'Todos los proveedores están habilitados.', ayuda: 'Se calcula solo desde la evaluación de proveedores.' },
    ], v => {
      const p = S.proveedores.find(x => x.nombre === v.prov); if (!p) return;
      const usados = (S.pedidos || []).map(x => parseInt((x.cod.match(/PO-2026-(\d+)/) || [])[1], 10)).filter(n => !isNaN(n));
      const pc = 'PO-2026-' + String((usados.length ? Math.max.apply(null, usados) : 118) + 1);
      const cond = p.estado === 'Condicionado';
      (S.pedidos = S.pedidos || []).unshift({ cod: pc, fecha: HOY, obra: v.obra, material: v.material, cant: v.cant, prov: p.nombre, estado: cond ? 'Pendiente visto de Compras' : 'Emitido', nota: cond ? 'Proveedor Condicionado: necesita el visto de L. Pérez antes de la OC.' : '' });
      guardar(); cerrarModal(); render(); toast('Pedido ' + pc + (cond ? ' cargado · espera visto de Compras' : ' emitido'));
    }, 'Cargar pedido');
    const n = $('#fm-nota'); if (n) { n.readOnly = true; n.style.minHeight = '54px'; n.style.color = 'var(--ink-soft)'; }
  }
  function nuevaInspeccion(cod) {
    const o = S.obras.find(x => x.cod === cod); if (!o) return;
    formModal('Registrar inspección · ' + o.nombre, [
      { k: 'et', label: 'Etapa / tarea', req: true, ph: 'Ej.: Hormigonado de losa N4' },
      { k: 'rubro', label: 'Rubro', type: 'select', opts: [['', 'General']].concat(rubroOpts(o)), value: '', half: true },
      { k: 'pt', label: 'Instancia', type: 'select', opts: ['recepción', 'proceso', 'final'], half: true },
      { k: 'ap', label: 'Resultado', type: 'select', opts: ['Aprobada', 'Con observación', 'Pendiente'], half: true },
      { k: 'obs', label: 'Observación (si la hay)', type: 'textarea', ph: 'Qué se encontró' },
    ], v => {
      if (!o.insp || !o.insp.length) o.insp = o.inspTotal ? DEFAULT_INSP.slice() : [];
      const it = { et: v.et, pt: v.pt, ap: v.ap, rubro: v.rubro };
      if (v.ap === 'Con observación') it.fua = fuaAuto({ tipo: 'Obs', titulo: 'Observación en inspección — ' + v.et, sec: 'CN', origen: 'Inspección en obra · ' + o.nombre, obra: o.nombre, rubro: v.rubro, resp: o.jefe, desc: v.obs || v.et });
      o.insp.unshift(it); o.inspTotal++; if (v.ap === 'Aprobada') o.inspAprob++; else if (v.ap === 'Con observación') o.inspObs++; else o.inspPend++;
      guardar(); cerrarModal(); render(); toast('Inspección registrada' + (it.fua ? ' · se abrió ' + it.fua : ''));
    }, 'Registrar inspección');
  }
  function cargarEncuesta() {
    formModal('Encuesta de satisfacción (GC-04-F1)', [
      { k: 'obra', label: 'Obra', type: 'select', opts: S.obras.map(o => [o.nombre, o.nombre]) },
      { k: 'score', label: 'Puntaje (0-100)', type: 'number', req: true, ph: 'Ej.: 90', half: true },
      { k: 'fecha', label: 'Fecha', type: 'date', value: HOY, half: true },
      { k: 'com', label: 'Comentario del cliente', type: 'textarea', ph: 'Opcional' },
    ], v => {
      const sc = Math.round(+v.score); if (v.score === '' || isNaN(sc) || sc < 0 || sc > 100) { toast('El puntaje tiene que ser entre 0 y 100'); return; }
      const o = S.obras.find(x => x.nombre === v.obra);
      S.satisfaccion.unshift({ cliente: o ? o.cliente : '—', obra: v.obra, score: sc, fecha: v.fecha || HOY });
      let msg = 'Encuesta cargada · satisfacción promedio ' + satPromedio() + '%';
      if (sc < 70) { const c = fuaAuto({ tipo: 'RC', titulo: 'Baja satisfacción del cliente en ' + v.obra + ' (' + sc + '%)', sec: 'GC', origen: 'Encuesta · ' + (o ? o.cliente : v.obra), obra: v.obra, resp: 'A. Ferrer', desc: v.com || 'Encuesta con puntaje bajo.' }); msg += ' · se abrió ' + c; }
      guardar(); cerrarModal(); irYrender('#/area/calidad'); toast(msg);
    }, 'Cargar encuesta');
  }
  function programarAuditoria() {
    formModal('Programar auditoría interna', [
      { k: 'sector', label: 'Alcance / sector', req: true, ph: 'Ej.: Compras y Depósito' },
      { k: 'fecha', label: 'Fecha', type: 'date', value: proxFecha(30), half: true },
      { k: 'auditor', label: 'Auditor', ph: 'Ej.: A. Ferrer', half: true },
    ], v => { const n = S.auditorias.filter(a => a.tipo === 'Interna').length + 1; S.auditorias.push({ cod: 'AI-2026-' + String(n).padStart(2, '0'), sector: v.sector, tipo: 'Interna', fecha: v.fecha || proxFecha(30), estado: 'Programada', auditor: v.auditor || 'Sin asignar', nc: null, obs: null, om: null }); guardar(); cerrarModal(); irYrender('#/auditorias'); toast('Auditoría programada'); }, 'Programar');
  }
  const DEFAULT_INSP = [
    { et: 'Recepción de materiales', ap: 'Aprobada', pt: 'recepción' },
    { et: 'Armaduras y encofrado', ap: 'Aprobada', pt: 'proceso' },
    { et: 'Hormigonado de losa', ap: 'Con observación', pt: 'proceso' },
    { et: 'Instalación sanitaria', ap: 'Pendiente', pt: 'proceso' },
    { et: 'Terminaciones unidad tipo', ap: 'Pendiente', pt: 'final' },
  ];

  /* ---------- Paleta de búsqueda ---------- */
  let palRes = [], palSel = 0;
  function abrirPaleta() { $('#paleta-wrap').classList.add('on'); $('#paleta-wrap').setAttribute('aria-hidden', 'false'); const i = $('#busqueda-global'); i.value = ''; buscar(''); setTimeout(() => i.focus(), 20); }
  function cerrarPaleta() { $('#paleta-wrap').classList.remove('on'); $('#paleta-wrap').setAttribute('aria-hidden', 'true'); }
  function buscar(q) {
    q = norm(q).trim();
    const out = [];
    NAV.filter(n => n.r).forEach(n => { if (!q || norm(n.t).includes(q)) out.push({ g: 'Ir a', t: n.t, s: 'Sección', ic: n.i, h: '#/' + n.r }); });
    S.documentos.forEach(d => { if (q && (norm(d.cod).includes(q) || norm(d.nombre).includes(q))) out.push({ g: 'Documentos', t: d.nombre, s: d.cod, ic: 'ph-file-text', h: '#/documento/' + d.cod + '~' + d.rev }); });
    S.fuas.forEach(f => { if (q && (norm(f.cod).includes(q) || norm(f.titulo).includes(q))) out.push({ g: 'Acciones', t: f.titulo, s: f.cod, ic: 'ph-clipboard-text', h: '#/fua/' + f.cod }); });
    S.obras.forEach(o => { if (q && (norm(o.nombre).includes(q) || norm(o.cliente).includes(q))) out.push({ g: 'Obras', t: o.nombre, s: o.cliente, ic: 'ph-buildings', h: '#/obra/' + o.cod }); });
    S.proveedores.forEach(p => { if (q && norm(p.nombre).includes(q)) out.push({ g: 'Proveedores', t: p.nombre, s: p.rubro, ic: 'ph-handshake', h: '#/compras' }); });
    palRes = out.slice(0, 30); palSel = 0; pintarPaleta();
  }
  function pintarPaleta() {
    const cont = $('#resultados-global');
    if (!palRes.length) { setH(cont, '<div class="vacio" style="padding:26px"><i class="ph ph-magnifying-glass"></i>Sin resultados</div>'); return; }
    let html = '', g = '';
    palRes.forEach((r, i) => { if (r.g !== g) { g = r.g; html += '<div class="res-grupo">' + esc(g) + '</div>'; } html += '<div class="res' + (i === palSel ? ' sel' : '') + '" data-pal="' + i + '"><i class="ph ' + r.ic + '"></i><div class="rt"><b>' + esc(r.t) + '</b><span>' + esc(r.s) + '</span></div><span class="rk mono">' + esc(r.s || '') + '</span></div>'; });
    setH(cont, html);
    const sel = $('.res.sel', cont); if (sel) sel.scrollIntoView({ block: 'nearest' });
  }
  function irPaleta(i) { const r = palRes[i]; if (!r) return; cerrarPaleta(); location.hash = r.h; }

  /* ---------- Menú móvil / tema ---------- */
  function abrirMenu() { $('#app').classList.add('menu'); }
  function cerrarMenu() { $('#app').classList.remove('menu'); }
  /* La maqueta es solo modo oscuro. */

  /* ============================================================ Eventos ============================================================ */
  document.addEventListener('click', function (e) {
    const ir = e.target.closest('[data-ir]');
    if (ir) { e.preventDefault(); location.hash = '#/' + ir.getAttribute('data-ir'); return; }
    const pal = e.target.closest('[data-pal]');
    if (pal) { irPaleta(+pal.getAttribute('data-pal')); return; }
    const ds = e.target.closest('[data-docsec]');
    if (ds) { docSec = ds.getAttribute('data-docsec'); render(); return; }
    const ff = e.target.closest('[data-fuafiltro]');
    if (ff) { fuaFiltro = ff.getAttribute('data-fuafiltro'); render(); return; }
    const a = e.target.closest('[data-accion]');
    if (!a) return;
    const acc = a.getAttribute('data-accion'); const cod = a.getAttribute('data-cod');
    if (acc === 'abrir-menu') { abrirMenu(); if (a.closest('#tabbar')) { const d = $('#nav-mod'); if (d) d.open = true; navModAbierto = true; } }
    else if (acc === 'cerrar-menu') cerrarMenu();
    else if (acc === 'paleta') abrirPaleta();
    else if (acc === 'cerrar-paleta') cerrarPaleta();
    else if (acc === 'cerrar-drawer') cerrarDrawerUser();
    else if (acc === 'cerrar-modal') cerrarModal();
    else if (acc === 'cargar-doc') cargarDocumento();
    else if (acc === 'nueva-rev') nuevaRevision(cod, a.getAttribute('data-rev'));
    else if (acc === 'cap-nueva') registrarCapacitacion();
    else if (acc === 'prov-eval') evaluarProveedor();
    else if (acc === 'inc-nuevo') registrarIncidente();
    else if (acc === 'obra-nueva') nuevaObra();
    else if (acc === 'insp-nueva') nuevaInspeccion(cod);
    else if (acc === 'parte-nuevo') parteDiario(cod);
    else if (acc === 'sat-nueva') cargarEncuesta();
    else if (acc === 'plan-ajustar') ajustarPlan();
    else if (acc === 'plan-volver') volverPlan();
    else if (acc === 'plan-aprobar') aprobarPlan();
    else if (acc === 'tip-cerrar') { tipPlanCerrado = true; const t = a.closest('.tip-demo'); if (t) t.remove(); }
    else if (acc === 'ind-medir') cargarMedicionArea(cod);
    else if (acc === 'ind-nuevo') nuevoIndicador(cod);
    else if (acc === 'fuentes-leer') toast('Lectura simulada: ' + S.fuentes.length + ' fuentes leídas, ' + S.fuentes.filter(f => f.estado !== 'ok').length + ' para revisar');
    else if (acc === 'pedido-nuevo') pedidoMateriales(cod);
    else if (acc === 'aud-nueva') programarAuditoria();
    else if (acc === 'demo') toast('Disponible en el sistema final');
    else if (acc === 'reiniciar-ok') { reiniciar(); cerrarModal(); render(); toast('Datos de ejemplo restablecidos'); }
    else if (acc === 'nueva-fua') modalNuevaFua();
    else if (acc === 'nueva-fua-ok') crearFua();
    else if (acc === 'fua-avanzar') modalAvanzar(cod);
    else if (acc === 'av-ok') guardarAvance(cod, a.getAttribute('data-k'));
    else if (acc === 'fua-cerrar') cerrarFuaAccion(cod);
    else if (acc === 'reiniciar') modalReiniciar();
  });
  document.addEventListener('input', function (e) { if (e.target.id === 'busqueda-global') buscar(e.target.value); });
  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); abrirPaleta(); return; }
    if (e.key === 'Escape') {
      if ($('#modal-wrap').classList.contains('on')) cerrarModal();
      else if ($('#paleta-wrap').classList.contains('on')) cerrarPaleta();
      else if ($('#drawer-wrap').classList.contains('on')) cerrarDrawerUser();
      else cerrarMenu();
      return;
    }
    if (e.key === 'Tab') {
      const cap = $('#modal-wrap').classList.contains('on') ? $('#modal') : $('#drawer-wrap').classList.contains('on') ? $('#drawer') : null;
      if (cap) {
        const fes = $$('a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])', cap).filter(el => el.offsetParent !== null);
        if (fes.length) { const first = fes[0], last = fes[fes.length - 1]; if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } }
      }
    }
    if ($('#paleta-wrap').classList.contains('on')) {
      if (e.key === 'ArrowDown') { e.preventDefault(); palSel = Math.min(palRes.length - 1, palSel + 1); pintarPaleta(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); palSel = Math.max(0, palSel - 1); pintarPaleta(); }
      else if (e.key === 'Enter') { e.preventDefault(); irPaleta(palSel); }
    }
  });
  window.addEventListener('hashchange', render);

  /* ---------- Init ---------- */
  const wm = document.createElement('div'); wm.className = 'wm'; wm.textContent = 'Maqueta · Datos de ejemplo · Argos'; document.body.appendChild(wm);
  render();
})();
