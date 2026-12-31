/* Maqueta Argos para Momo Arquitectura.
   Navegable, con base propia en el navegador (localStorage, se conserva al recargar).
   Todos los cálculos salen de motor.js. Eventos por delegación (data-accion), sin handlers inline, todo texto escapado. */
(function () {
  'use strict';
  const M = window.Motor;

  /* ================= utilidades ================= */
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const setHTML = (el, html) => el.replaceChildren(document.createRange().createContextualFragment(html));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const r2 = M.r2;
  const fmt = (n, mon) => { const v = Number(n || 0); const s = Math.abs(Math.round(v)).toLocaleString('es-AR'); return (v < -0.5 ? '-' : '') + (mon === 'USD' ? 'USD ' : '$ ') + s; };
  const fmtM = (n, mon) => { const v = Number(n || 0); const p = mon === 'USD' ? 'USD ' : '$ '; if (Math.abs(v) >= 1e6) return (v < 0 ? '-' : '') + p + (Math.abs(v) / 1e6).toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' M'; return fmt(v, mon); };
  const pct = (n) => Number(n || 0).toLocaleString('es-AR', { maximumFractionDigits: 2 }) + '%';
  const fFecha = (iso) => { if (!iso) return ''; const d = new Date(iso.length === 10 ? iso + 'T12:00:00' : iso); return d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit' }); };
  const fLarga = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' });
  const fRel = (ts) => { const d = Math.round((Date.now() - new Date(ts)) / 864e5); if (d <= 0) return 'hoy'; if (d === 1) return 'ayer'; if (d < 30) return 'hace ' + d + ' días'; return fFecha(ts.slice(0, 10)); };
  const sinAcentos = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const coincide = (txt, q) => { if (!q) return true; const t = sinAcentos(txt); return sinAcentos(q).split(/\s+/).filter(Boolean).every((w) => t.includes(w)); };
  const NUM_RE = /^-?(\d{1,3}(\.\d{3})*|\d+)(,\d{1,2})?$/;
  const parseNum = (s) => { if (typeof s === 'number') return s; const t = String(s || '').replace(/\$|\s|USD/g, ''); if (!t || !NUM_RE.test(t)) return NaN; return Number(t.replace(/\./g, '').replace(',', '.')); };
  const fmtInput = (n) => (n === '' || n == null || !Number.isFinite(Number(n))) ? '' : Number(n).toLocaleString('es-AR', { maximumFractionDigits: 2 });
  const cuitFmt = (c) => { const d = String(c || '').replace(/\D/g, ''); return d.length === 11 ? d.slice(0, 2) + '-' + d.slice(2, 10) + '-' + d.slice(10) : d; };
  const iniciales = (u) => u ? u.nombre.slice(0, 2).toUpperCase() : '?';
  const hoy = M.hoyISO;
  const esMovil = () => window.matchMedia('(max-width: 640px)').matches;

  /* ================= base ================= */
  const KEY = 'momo-argos-maqueta-v5';
  let DB;
  function normalizar(db) {
    db.config.baseCAC = db.config.baseCAC || '2026-03';
    db.certificados.forEach((c) => { if (!c.estado) c.estado = 'emitido'; c.ed = (c.ed || []).map((e) => Object.assign({ mo: 0, mat: e.precio || 0 }, e)); });
    db.permisos = db.permisos || JSON.parse(JSON.stringify(PERM_DEF)); ['adm', 'arq'].forEach((pf) => { if (db.permisos[pf]) db.permisos[pf].accesos = 0; });
    (db.caja || []).forEach((c) => { if (c.obra && !c.imputa && c.tipo === 'gasto') c.imputa = c.obra; if (c.tipo === 'reposicion' && !c.origen) c.origen = 'estudio'; });
    db.obras.forEach((o) => { if (o.honorarios != null) { db.presupuestos.filter((p) => p.obra === o.id && p.honorarios === undefined).forEach((p) => { p.honorarios = o.honorarios; }); delete o.honorarios; } }); db.seguros = db.seguros || []; db.solicitudesSeguro = db.solicitudesSeguro || [];
    db.equipo.forEach((u) => { if (u.activo == null) u.activo = true; });
    db.config.dolar = db.config.dolar || { compra: 0, venta: db.config.tcRef || 0, fecha: '', fuente: 'Banco Nación' }; db.config.productor = db.config.productor || { nombre: '', mail: '', tel: '' }; db.config.drive = db.config.drive || 'Momo / Sistema';
    db.presupuestos.forEach((p) => p.items.forEach((i) => { if (i.iibb == null) i.iibb = 0; if (i.interno == null) i.interno = i.costo ? r2((i.venta / i.costo - 1) * 100) : 0; }));
    ['clientes', 'proveedores'].forEach((k) => db[k].forEach((x) => { if (x.archivado == null) x.archivado = false; }));
    db.facturasCompra = db.facturasCompra || []; db.notasCredito = db.notasCredito || []; db.arcaRecibidos = db.arcaRecibidos || []; db.padron = db.padron || {}; db.cuentas = db.cuentas || []; db.costosObra = db.costosObra || []; db.aDefinir = db.aDefinir || [];
    const fe = [];
    db.obras.forEach((o) => { if (o.anticipo && o.anticipo.fecha && o.anticipo.comp && o.anticipo.comp !== 'sin' && !o.anticipo.fe) fe.push({ f: o.anticipo.fecha, l: o.anticipo.comp, set: (x) => { o.anticipo.fe = x; } }); });
    db.certificados.forEach((c) => { if (c.estado === 'emitido' && c.aprobado && c.comp && c.comp !== 'sin' && !c.fe) fe.push({ f: c.aprobado.fecha || c.aprobado.ts.slice(0, 10), l: c.comp, set: (x) => { c.fe = x; } }); });
    fe.sort((a, b) => a.f.localeCompare(b.f)).forEach((x) => x.set(nuevoFE(db, x.l, x.f)));
    return db;
  }
  /* lo ya emitido no cambia si después se aprueba otra versión del presupuesto */
  function congelar() {
    DB.obras.forEach((o) => { if (o.anticipo && o.anticipo.fecha && !o.anticipo.importes) M.congelarAnticipo(o.id); });
    DB.certificados.forEach((c) => { if (c.estado === 'emitido' && c.honPct == null) { const p = M.presAprobado(c.obra); if (p) { c.pres = p.id; c.honPct = M.honCalc(p); } } });
  }
  function cargar() {
    try { const s = localStorage.getItem(KEY); if (s) { const d = JSON.parse(s); if (d && d.version === 1) { DB = normalizar(d); M.usar(DB); congelar(); return; } } } catch (e) { /* base nueva */ }
    DB = normalizar(window.MOMO_SEED()); M.usar(DB); M.resolverAutos(); congelar(); guardar();
  }
  function guardar() { try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) { toast('No se pudo guardar en este navegador.', 'warning'); } }
  const nid = (p) => p + (++DB.contadores.id);
  const creado = () => ({ por: yo().id, ts: new Date().toISOString(), fecha: hoy() });
  function log(txt, obra, sin) { const l = { ts: new Date().toISOString(), por: yo().id, txt, obra: obra || '' }; if (sin) l.sin = true; DB.auditoria.unshift(l); DB.auditoria = DB.auditoria.slice(0, 200); }

  /* ================= perfiles ================= */
  /* permisos por perfil: los editan los socios en Configuración > Equipo y accesos (se guardan en la base) */
  const PERM_DEF = {
    socio: { plata: 1, saldos: 1, teso: 1, costos: 1, editarPres: 1, aprobar: 1, emitir: 1, margen: 1, sin: 1, caja: 1, seguros: 1, archivar: 1, config: 1, accesos: 1 },
    adm: { plata: 1, saldos: 0, teso: 1, costos: 1, editarPres: 1, aprobar: 0, emitir: 1, margen: 0, sin: 0, caja: 1, seguros: 1, archivar: 1, config: 1, accesos: 0 },
    arq: { plata: 0, saldos: 0, teso: 0, costos: 0, editarPres: 0, aprobar: 0, emitir: 0, margen: 0, sin: 0, caja: 1, seguros: 1, archivar: 0, config: 0, accesos: 0 }
  };
  const PERM_FILAS = [['plata', 'Cobros, pagos y cheques (ver y cargar)'], ['saldos', 'Ver saldos de bancos y efectivo'], ['teso', 'Tesorería y facturación'], ['costos', 'Presupuestos: ver costos y proveedores'], ['editarPres', 'Presupuestos: editar borradores'], ['aprobar', 'Presupuestos: aprobar (congela el contrato)'], ['emitir', 'Certificados: emitir y registrar la aprobación del cliente'], ['margen', 'Márgenes y ganancia'], ['sin', 'Cuenta B (sin factura)'], ['caja', 'Caja chica'], ['seguros', 'Seguros'], ['archivar', 'Archivar y desarchivar clientes y proveedores'], ['config', 'Configuración'], ['accesos', 'Dar y sacar accesos']];
  const PERFIL_TXT = { socio: 'Socio', adm: 'Administración', arq: 'Arquitecto' };
  const UI = { usuario: 'u1', obras: { estado: 'curso', q: '' }, clientes: { tab: 'activos', q: '' }, proveedores: { tab: 'activos', q: '', rubro: '' }, tareas: { vista: 'todas', obra: '' }, teso: { cheques: 'cartera', anulados: false, cuenta: '' }, certDraft: null };
  try { const u = localStorage.getItem('momo-usuario'); if (u) UI.usuario = u; } catch (e) { /* nada */ }
  const activos = () => DB.equipo.filter((u) => u.activo !== false);
  const yo = () => { const u = M.usuario(UI.usuario); return u && u.activo !== false ? u : (activos().find((x) => x.perfil === 'socio') || DB.equipo[0]); };
  const perfil = () => yo().perfil;
  const puede = (k) => !!(((DB && DB.permisos) || PERM_DEF)[perfil()] || {})[k];

  /* quien no ve plata tampoco la lee en el historial */
  const actividadVisible = (l) => { if (!puede('sin')) l = l.filter((x) => !x.sin && !/cuenta B|sin factura/i.test(x.txt)); return puede('plata') ? l : l.filter((x) => !/cobro|pago|cheque|\$|USD|gasto|caja|certificado N° \d+ \(/i.test(x.txt)); };

  /* totales en pesos y en dólares: lado a lado si hay dos, uno solo alineado a la derecha si hay uno */
  const bloquesTotales = (bloques, enCard) => { const b = bloques.filter(Boolean).map((x) => enCard ? '<div class="card"><div class="card-b">' + x + '</div></div>' : '<div>' + x + '</div>'); return '<div class="totales' + (b.length === 1 ? ' uno' : '') + '">' + b.join('') + '</div>'; };

  /* ================= piezas visuales ================= */
  const ic = (n, cls) => '<i class="ph ph-' + n + (cls ? ' ' + cls : '') + '" aria-hidden="true"></i>';
  const badge = (txt, cls, icono) => '<span class="badge ' + (cls || '') + '">' + (icono ? ic(icono) : '') + esc(txt) + '</span>';
  const monTag = (mon) => mon === 'USD' ? '<span class="mon">USD</span>' : '';
  const barra = (p) => '<div class="avance"><div class="barra" data-w="' + Math.min(100, Math.max(0, p)) + '"></div><span class="p">' + Math.round(p) + '%</span></div>';
  const persona = (uid) => { const u = M.usuario(uid); return u ? '<span class="persona"><span class="av">' + esc(iniciales(u)) + '</span>' + esc(u.nombre) + '</span>' : '<span class="tenue">Sin asignar</span>'; };
  const doble = (o, fn) => { const f = fn || fmt; const a = []; if (o.ARS || !o.USD) a.push(f(o.ARS, 'ARS')); if (o.USD) a.push(f(o.USD, 'USD')); return a.join(' · '); };
  const ESTADO_OBRA = { presupuesto: ['Presupuestando', ''], curso: ['En curso', 'b-info'], terminada: ['Terminada', 'b-ok'], archivada: ['Archivada', ''] };
  const estadoObra = (o) => badge(ESTADO_OBRA[o.estado][0], ESTADO_OBRA[o.estado][1]);
  const ESTADO_CARGO = { Cobrado: 'b-ok', Parcial: 'b-warn', Pendiente: 'b-info' };
  const compTxt = (c) => c === 'sin' ? 'Sin factura' : c ? 'Factura ' + c : '';
  const vacio = (icono, txt, extra) => '<div class="vacio-estado">' + ic(icono) + '<div>' + esc(txt) + '</div>' + (extra || '') + '</div>';
  const certNombre = (c) => 'Certificado N° ' + c.num;
  const ctaNombre = (c) => c === 'B' ? 'Cuenta B · sin factura' : 'Cuenta A · con factura';
  const punto = (n) => '<i class="cc-dot cc-' + (n || 0) + '" aria-hidden="true"></i>';
  const carpetaObra = (o) => 'Obras / ' + o.num + ' ' + o.nombre;
  const btnDrive = (ruta, txt) => '<button type="button" class="btn sm" data-accion="drive" data-ruta="' + esc(ruta) + '">' + ic('google-drive-logo') + esc(txt || 'Guardar en Drive') + '</button>';
  const compDeCargo = (id) => { const cg = M.cargo(id); if (cg) return cg.comp; const ce = M.cert(id); return ce ? ce.comp : ''; };
  function aDrive(ruta) { log('Guardó en Drive: ' + ruta, '', /Cuenta B/.test(ruta)); guardar(); toast('Guardado en Drive: ' + DB.config.drive + ' / ' + ruta + '. En la maqueta es simulado.', 'google-drive-logo'); }
  const cifraH = (l, v, s, cls) => '<div class="cifra' + (cls ? ' ' + cls : '') + '"><div class="l">' + esc(l) + '</div><div class="v">' + v + '</div><div class="s">' + esc(s) + '</div></div>';

  /* ================= navegación ================= */
  function ruta() { const h = (location.hash || '#/inicio').replace(/^#\/?/, ''); const partes = h.split('/').filter(Boolean); return partes.length ? partes : ['inicio']; }
  function pintarNav() {
    const r = ruta()[0];
    const vencidas = DB.tareas.filter((t) => t.resp === UI.usuario && t.col !== 'hecha' && t.vence && M.dias(t.vence) < 0).length;
    const chq = DB.cheques.filter((c) => c.tipo === 'tercero' && c.estado === 'cartera' && M.dias(c.pago) <= 7).length;
    const item = (href, icono, txt, activo, cuenta) => '<a href="#/' + href + '"' + (activo ? ' aria-current="page"' : '') + '>' + ic(icono) + '<span>' + txt + '</span>' + (cuenta ? '<span class="cuenta">' + cuenta + '</span>' : '') + '</a>';
    let h = '<div class="nav-grupo">' + item('inicio', 'house', 'Inicio', r === 'inicio') + item('obras', 'buildings', 'Obras', r === 'obras' || r === 'obra') + item('tareas', 'kanban', 'Tareas', r === 'tareas', vencidas) + '</div>';
    h += '<div class="nav-grupo"><h3>Contactos</h3>' + item('clientes', 'users-three', 'Clientes', r === 'clientes') + item('proveedores', 'toolbox', 'Proveedores', r === 'proveedores') + '</div>';
    if (puede('teso') || puede('config') || puede('caja') || puede('seguros')) {
      h += '<div class="nav-grupo"><h3>Administración</h3>';
      if (puede('teso')) h += item('tesoreria', 'bank', 'Tesorería', r === 'tesoreria', chq);
      if (puede('teso')) h += item('facturacion', 'receipt', 'Facturación', r === 'facturacion', DB.arcaRecibidos.filter((x) => !M.facturaDuplicada(x.prov, x.tipo, x.numero)).length);
      if (puede('caja')) h += item('caja', 'wallet', 'Caja chica', r === 'caja');
      if (puede('seguros')) h += item('seguros', 'shield-check', 'Seguros', r === 'seguros', DB.seguros.filter((x) => !x.baja && !x.reemplazo && ['vencido', 'porvencer'].includes(M.estadoSeguro(x).k)).length);
      if (puede('config')) h += item('config', 'gear-six', 'Configuración', r === 'config');
      h += '</div>';
    }
    setHTML($('#nav'), h);
    const tb = (href, icono, txt, activo, cuenta) => '<a href="#/' + href + '"' + (activo ? ' aria-current="page"' : '') + '>' + ic(icono) + '<span>' + txt + '</span>' + (cuenta ? '<b>' + cuenta + '</b>' : '') + '</a>';
    setHTML($('#tabbar'), tb('inicio', 'house', 'Inicio', r === 'inicio') + tb('obras', 'buildings', 'Obras', r === 'obras' || r === 'obra') + tb('tareas', 'kanban', 'Tareas', r === 'tareas', vencidas) + (puede('teso') ? tb('tesoreria', 'bank', 'Tesorería', r === 'tesoreria', chq) : tb('clientes', 'users-three', 'Contactos', r === 'clientes' || r === 'proveedores')));
    const u = yo();
    setHTML($('#yo'), '<span class="av grande">' + esc(iniciales(u)) + '</span><span class="yo-txt"><b>' + esc(u.nombre) + '</b><span>' + esc(PERFIL_TXT[u.perfil]) + '</span></span><label class="yo-sel"><span class="sr-only">Ver como</span><select class="input" id="ver-como-2">' + activos().map((x) => '<option value="' + x.id + '"' + (x.id === UI.usuario ? ' selected' : '') + '>' + esc(x.nombre + ' · ' + PERFIL_TXT[x.perfil]) + '</option>').join('') + '</select></label>');
  }
  function migas(arr) {
    const tm = $('#titulo-movil'); if (tm) tm.textContent = arr[arr.length - 1][0];
    setHTML($('#migas'), arr.length < 2 ? '' : arr.map((m, i) => i === arr.length - 1 ? '<b>' + esc(m[0]) + '</b>' : '<a href="' + m[1] + '">' + esc(m[0]) + '</a>' + ic('caret-right')).join(''));
  }
  function pintarVerComo() {
    setHTML($('#ver-como'), activos().map((u) => '<option value="' + u.id + '"' + (u.id === UI.usuario ? ' selected' : '') + '>' + esc(u.nombre + ' · ' + PERFIL_TXT[u.perfil]) + '</option>').join(''));
  }

  function render(animar) {
    const p = ruta();
    const vistas = { inicio: vInicio, obras: vObras, obra: vObra, tareas: vTareas, clientes: vClientes, proveedores: vProveedores, tesoreria: vTesoreria, facturacion: vFacturacion, caja: vCaja, seguros: vSeguros, config: vConfig };
    let V = vistas[p[0]] || vInicio;
    if (((p[0] === 'tesoreria' || p[0] === 'facturacion') && !puede('teso')) || (p[0] === 'config' && !puede('config')) || (p[0] === 'caja' && !puede('caja')) || (p[0] === 'seguros' && !puede('seguros'))) V = vInicio;
    if (p[0] === 'obra' && !M.obra(p[1])) V = vObras;
    const html = V(p);
    setHTML($('#vista'), '<div class="' + (animar ? 'entra' : '') + '">' + html + '</div>');
    pintarNav();
    despuesDePintar();
    if (animar) window.scrollTo(0, 0);
  }
  function despuesDePintar() {
    const frac = (v) => Math.min(100, Math.max(0, Number(v) || 0)) / 100;
    $$('[data-w]').forEach((e) => e.style.setProperty('--w', frac(e.dataset.w)));
    $$('[data-w2]').forEach((e) => e.style.setProperty('--w2', frac(e.dataset.w2)));
    $$('[data-stagger]').forEach((c) => Array.from(c.children).forEach((ch, i) => ch.style.setProperty('--i', Math.min(i, 10))));
    $$('img[data-foto]').forEach((im) => {
      if (im.complete && im.naturalWidth) { im.classList.add('lista'); return; }
      im.addEventListener('load', () => im.classList.add('lista'), { once: true });
      im.addEventListener('error', () => im.closest('.oc-foto, .obra-hero') && im.closest('.oc-foto, .obra-hero').classList.add('sin-foto'), { once: true });
    });
    etiquetarTablas(document);
    if ($('.kanban')) montarKanban();
    if ($('#grafico-flujo')) montarGrafico();
  }
  /* En celular cada fila de tabla se ve como una ficha: cada celda lleva el nombre de su columna */
  function etiquetarTablas(raiz) {
    $$('.tabla-wrap table', raiz).forEach((t) => {
      if (t.closest('.doc')) return;
      const cab = $$('thead th', t).map((th) => th.textContent.trim());
      $$('tbody tr, tfoot tr', t).forEach((tr) => { let col = 0; Array.from(tr.children).forEach((td) => { if (!td.hasAttribute('data-label')) td.setAttribute('data-label', td.colSpan > 1 ? '' : (cab[col] || '')); col += td.colSpan || 1; }); });
    });
  }
  /* ================= toast, modal, drawer ================= */
  let tToast;
  function toast(msg, icono) { const t = $('#toast'); setHTML(t, ic(icono || 'check-circle') + '<span>' + esc(msg) + '</span>'); t.classList.add('visible'); clearTimeout(tToast); tToast = setTimeout(() => t.classList.remove('visible'), 3200); }
  let ultimoFoco = null;
  function abrirDrawer(html) {
    const w = $('#drawer-wrap'); if (!w.classList.contains('abierto')) ultimoFoco = document.activeElement;
    setHTML($('#drawer'), html); w.classList.add('abierto'); w.setAttribute('aria-hidden', 'false');
    $('#drawer').scrollTop = 0; $('#drawer').focus({ preventScroll: true }); despuesDePintar(); etiquetarTablas($('#drawer'));
  }
  function cerrarDrawer() { const w = $('#drawer-wrap'); w.classList.remove('abierto'); w.setAttribute('aria-hidden', 'true'); if (ultimoFoco && ultimoFoco.focus) ultimoFoco.focus({ preventScroll: true }); }
  function abrirModal(html, alMontar, ancho) {
    const m = $('#modal'); m.classList.toggle('ancho', !!ancho); setHTML(m, html);
    const w = $('#modal-wrap'); w.classList.add('abierto'); w.setAttribute('aria-hidden', 'false');
    $$('input.monto', m).forEach(campoMonto);
    if (alMontar) alMontar(m);
    if (!esMovil()) { const f = $('input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea', m); if (f) f.focus(); }
  }
  function cerrarModal() { const w = $('#modal-wrap'); w.classList.remove('abierto'); w.setAttribute('aria-hidden', 'true'); }
  const cabModal = (t) => '<div class="m-h"><h2>' + esc(t) + '</h2><button type="button" class="btn icon ghost cerrar" data-accion="cerrar-modal" aria-label="Cerrar">' + ic('x') + '</button></div>';
  function mostrarErrores(m, errores) {
    const box = $('.aviso-errores', m);
    if (!errores.length) { if (box) box.remove(); return true; }
    const html = '<div class="aviso-errores" role="alert">Falta cargar o corregir: ' + errores.map(esc).join(', ') + '.</div>';
    if (box) box.replaceWith(document.createRange().createContextualFragment(html)); else $('.m-b', m).prepend(document.createRange().createContextualFragment(html));
    return false;
  }
  function confirmar(titulo, texto, botonTxt, alOk, peligro) {
    abrirModal(cabModal(titulo) + '<div class="m-b"><p>' + esc(texto) + '</p></div><div class="m-f"><button type="button" class="btn" data-accion="cerrar-modal">Cancelar</button><button type="button" class="btn ' + (peligro ? 'peligro' : 'primary') + '" id="m-ok">' + esc(botonTxt) + '</button></div>', (m) => {
      $('#m-ok', m).addEventListener('click', () => { cerrarModal(); alOk(); });
    });
  }
  function campoMonto(input) {
    input.addEventListener('focusout', () => {
      if (input.value.trim() === '') { input.classList.remove('invalido'); return; }
      const v = parseNum(input.value);
      if (Number.isFinite(v)) { input.value = fmtInput(v); input.classList.remove('invalido'); } else input.classList.add('invalido');
    });
  }
  const val = (m, sel) => { const e = $(sel, m); return e ? e.value.trim() : ''; };
  const num = (m, sel) => parseNum(val(m, sel));
  const opciones = (lista, sel, vacioTxt) => (vacioTxt != null ? '<option value="">' + esc(vacioTxt) + '</option>' : '') + lista.map((o) => '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(sel) ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('');

  /* ================= alertas (inicio) ================= */
  function alertas() {
    const a = []; const verSin = puede('sin'); const mesActual = hoy().slice(0, 7);
    if (puede('plata')) {
      DB.cheques.filter((c) => c.tipo === 'tercero' && c.estado === 'cartera').forEach((c) => {
        const d = M.dias(c.pago); if (d > 7) return;
        a.push({ n: d < 0 ? 'bad' : 'warn', i: 'money', t: (d < 0 ? 'Cheque vencido sin depositar' : 'Depositar cheque ' + c.banco + ' N° ' + c.numero), s: fmt(c.importe) + ' de ' + c.librador + (d < 0 ? ' · venció hace ' + (-d) + ' días' : d === 0 ? ' · vence hoy' : ' · se puede depositar en ' + d + ' días'), href: '#/tesoreria/cheques', b: 'Ver cheques' });
      });
      DB.cheques.filter((c) => c.tipo === 'propio' && M.estadoCheque(c) === 'emitido' && M.dias(c.pago) <= 7).forEach((c) => {
        a.push({ n: 'warn', i: 'bank', t: 'Cheque propio N° ' + c.numero + ' debita en ' + M.dias(c.pago) + ' días', s: fmt(c.importe) + ' en ' + c.banco + '. Que haya fondos ese día.', href: '#/tesoreria/cheques', b: 'Ver' });
      });
    }
    if (puede('emitir')) DB.certificados.filter((c) => c.estado === 'emitido' && !c.aprobado).forEach((c) => {
      const o = M.obra(c.obra); if (!o) return; const env = c.enviado ? -M.dias(c.enviado.ts.slice(0, 10)) : null;
      a.push(env == null
        ? { n: 'warn', i: 'paper-plane-tilt', t: o.nombre + ': certificado N° ' + c.num + ' emitido, falta mandarlo al cliente', s: 'Los 4 documentos (certificado, economías y demasías, ajuste CAC y orden de pago) están listos.', href: '#/obra/' + o.id + '/certificados', b: 'Ver' }
        : { n: env > 7 ? 'warn' : '', i: 'paper-plane-tilt', t: o.nombre + ': certificado N° ' + c.num + ' espera la aprobación del cliente', s: 'Enviado ' + (env <= 0 ? 'hoy' : 'hace ' + env + (env === 1 ? ' día' : ' días')) + '. Cuando lo aprueben se factura o pasa a la cuenta B.', href: '#/obra/' + o.id + '/certificados', b: 'Ver' });
    });
    DB.obras.filter((o) => o.estado === 'curso').forEach((o) => {
      const b = M.borradorDe(o.id);
      if (b && puede('emitir')) a.push({ n: 'warn', i: 'file-text', t: o.nombre + ': certificado N° ' + b.num + ' para revisar', s: 'Lo cargó ' + (M.usuario(b.creado.por) || {}).nombre + '. Revisá el avance y emitilo.', href: '#/obra/' + o.id + '/certificado/' + b.id, b: 'Revisar' });
      const delMes = M.certsDe(o.id).some((c) => c.fecha.slice(0, 7) === mesActual);
      if (!b && !delMes && M.presAprobado(o.id)) a.push({ n: '', i: 'calendar-blank', t: o.nombre + ': falta el certificado de ' + M.mesTxt(mesActual).split(' ')[0], s: 'Último: ' + (M.certsDe(o.id).slice(-1)[0] ? 'N° ' + M.certsDe(o.id).slice(-1)[0].num + ' del ' + fFecha(M.certsDe(o.id).slice(-1)[0].fecha) : 'ninguno todavía'), href: '#/obra/' + o.id + '/certificado/nuevo', b: 'Cargar avance' });
    });
    if (puede('plata')) {
      DB.obras.forEach((o) => M.cargos(o.id).filter((c) => verSin || c.comp !== 'sin').forEach((c) => {
        const e = M.estadoCargo(c); const d = -M.dias(c.fecha);
        if (e.estado !== 'Cobrado' && d > 10) a.push({ n: d > 30 ? 'bad' : 'warn', i: 'hand-coins', t: (M.cliente(o.cliente) || {}).razon + ' debe ' + doble({ ARS: Math.max(0, e.saldo.ARS), USD: Math.max(0, e.saldo.USD) }), s: c.nombre + ' de ' + o.nombre + (verSin ? ' · ' + ctaNombre(M.ctaDe(c)) : '') + ' · ' + (c.tipo === 'anticipo' ? 'emitido' : 'aprobado') + ' hace ' + d + ' días', href: '#/obra/' + o.id + '/cuenta', b: 'Ver cuenta' });
      }));
      let aPagar = 0, nObras = 0; DB.obras.filter((o) => o.estado === 'curso').forEach((o) => { const r = M.resumen(o.id, verSin); if (r.aPagar.ARS > 0) { aPagar += r.aPagar.ARS; nObras++; } });
      if (aPagar > 0) a.push({ n: '', i: 'toolbox', t: 'Proveedores con avance certificado sin pagar: ' + fmt(aPagar), s: 'En ' + nObras + (nObras === 1 ? ' obra' : ' obras') + '. Sale del avance de cada certificado contra lo pagado.', href: '#/obras', b: 'Ver obras' });
    }
    if (puede('config')) {
      const mesAnt = M.mesAnterior(hoy());
      if (!M.indice(mesAnt)) a.push({ n: 'bad', i: 'chart-line-up', t: 'Falta el índice CAC de ' + M.mesTxt(mesAnt), s: 'Sin el índice no se pueden emitir certificados con ajuste.', href: '#/config/cac', b: 'Cargar' });
      else if (!M.indice(hoy().slice(0, 7))) a.push({ n: '', i: 'chart-line-up', t: 'Índice CAC de ' + M.mesTxt(hoy().slice(0, 7)) + ' todavía sin cargar', s: 'Se usa para los certificados del mes que viene. Cargalo cuando se publique.', href: '#/config/cac', b: 'Cargar' });
    }
    DB.presupuestos.filter((p) => p.estado === 'borrador').forEach((p) => { const o = M.obra(p.obra); a.push({ n: '', i: 'list-checks', t: 'Presupuesto de ' + o.nombre + ' en borrador', s: 'Versión ' + p.version + ' · ' + p.items.length + ' ítems' + (puede('aprobar') ? '. Revisalo y aprobalo para arrancar la obra.' : '. Lo aprueba un socio.'), href: '#/obra/' + o.id + '/presupuesto', b: 'Abrir' }); });
    /* las tareas no van acá: tienen su propia tarjeta en Inicio (Mis tareas pendientes) */
    if (puede('seguros')) DB.seguros.filter((s) => !s.baja && !s.reemplazo).forEach((s) => {
      const e = M.estadoSeguro(s); const pedido = DB.solicitudesSeguro.some((q) => q.estado === 'enviada' && q.tipo === s.tipo && (q.obra || '') === (s.obra || ''));
      if (e.k === 'vencido') a.push({ n: 'bad', i: 'shield-warning', t: 'Seguro vencido: ' + s.desc, s: s.aseguradora + ' · póliza ' + s.poliza + ' · ' + e.txt.toLowerCase() + (pedido ? ' · la renovación ya se le pidió al productor' : ''), href: '#/seguros', b: 'Ver' });
      else if (e.k === 'porvencer') a.push({ n: e.d <= 10 && !pedido ? 'warn' : '', i: 'shield-check', t: 'Seguro por vencer: ' + s.desc, s: e.txt + ' · ' + s.aseguradora + (pedido ? ' · renovación pedida' : ''), href: '#/seguros', b: 'Ver' });
    });
    if (puede('plata')) {
      const cuit = DB.clientes.filter((c) => !c.archivado && !c.cf && !M.cuitValido(c.cuit)).length + DB.proveedores.filter((p) => !p.archivado && !p.interno && !M.cuitValido(p.cuit)).length;
      if (cuit) a.push({ n: '', i: 'identification-card', t: cuit + ' contactos con CUIT a completar', s: 'No se pueden facturar ni pagar con retenciones hasta completarlo.', href: '#/proveedores', b: 'Completar' });
    }
    const orden = { bad: 0, warn: 1, '': 2 };
    return a.sort((x, y) => orden[x.n] - orden[y.n]);
  }

  /* ================= INICIO ================= */
  function vInicio() {
    migas([['Inicio', '#/inicio']]);
    const u = yo(); const h = new Date().getHours(); const saludo = h < 13 ? 'Buen día' : h < 20 ? 'Buenas tardes' : 'Buenas noches';
    const verSin = puede('sin');
    const curso = DB.obras.filter((o) => o.estado === 'curso');
    let kpis = '';
    if (puede('plata')) {
      const porCobrar = M.cero(), aPagar = M.cero(); DB.obras.forEach((o) => { const r = M.resumen(o.id, verSin); porCobrar.ARS += r.porCobrar.ARS; porCobrar.USD += r.porCobrar.USD; aPagar.ARS += r.aPagar.ARS; aPagar.USD += r.aPagar.USD; });
      const cartera = DB.cheques.filter((c) => c.tipo === 'tercero' && c.estado === 'cartera').sort((a, b) => a.pago.localeCompare(b.pago));
      const prox = cartera[0];
      kpis = '<div class="kpis" data-stagger>' +
        kpi('buildings', 'Obras en curso', String(curso.length), DB.obras.filter((o) => o.estado === 'presupuesto').length + ' presupuestando') +
        kpi('hand-coins', 'Por cobrar', fmtM(porCobrar.ARS), porCobrar.USD ? 'y ' + fmt(porCobrar.USD, 'USD') : 'de certificados y anticipos', false, true) +
        kpi('toolbox', 'A pagar', fmtM(aPagar.ARS), aPagar.USD ? 'a proveedores, y ' + fmt(aPagar.USD, 'USD') : 'a proveedores, por avance') +
        kpi('money', 'Cheques', fmtM(cartera.reduce((s, c) => s + c.importe, 0)), prox ? cartera.length + ' cheques · el próximo en ' + M.dias(prox.pago) + ' días' : 'sin cheques') + '</div>';
    } else {
      const mias = DB.tareas.filter((t) => t.resp === UI.usuario && t.col !== 'hecha');
      kpis = '<div class="kpis" data-stagger>' + kpi('buildings', 'Obras en curso', String(curso.length), 'a cargo del estudio') + kpi('list-checks', 'Mis tareas abiertas', String(mias.length), 'en todas las obras') + kpi('clock', 'Vencidas', String(mias.filter((t) => t.vence && M.dias(t.vence) < 0).length), 'para ponerse al día', mias.some((t) => t.vence && M.dias(t.vence) < 0)) + kpi('file-text', 'Certificados para revisar', String(DB.certificados.filter((c) => c.estado === 'borrador').length), 'cargados y sin emitir') + '</div>';
    }
    const al = alertas();
    const visibles = al.length > 6 && !UI.todosAvisos ? al.slice(0, 6) : al;
    const alHtml = al.length ? '<ul class="alertas">' + visibles.map((x) => '<li><span class="ic ' + x.n + '">' + ic(x.i) + '</span><div><div class="t">' + esc(x.t) + '</div><div class="s">' + esc(x.s) + '</div></div><a class="btn sm" href="' + x.href + '">' + esc(x.b) + '</a></li>').join('') + '</ul>' + (al.length > 6 ? '<button type="button" class="btn sm ghost ver-mas" data-accion="todos-avisos">' + (UI.todosAvisos ? 'Ver solo los más urgentes' : 'Ver los ' + al.length + ' avisos') + '</button>' : '') : vacio('check-circle', 'Nada pendiente para hoy.');
    const act = actividadVisible(DB.auditoria).slice(0, 5).map((x) => '<li><span class="av">' + esc(iniciales(M.usuario(x.por))) + '</span><div>' + esc(x.txt) + (x.obra && M.obra(x.obra) ? '<div class="tenue">' + esc(M.obra(x.obra).nombre) + '</div>' : '') + '</div><span class="cuando">' + fRel(x.ts) + '</span></li>').join('');
    const hoyTxt = new Date().toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
    return '<div class="encabezado"><div><h1>' + saludo + ', ' + esc(u.nombre) + '</h1><p>' + esc(hoyTxt.charAt(0).toUpperCase() + hoyTxt.slice(1)) + ' · ' + al.length + ' avisos para hoy</p></div></div>' + kpis +
      '<div class="grilla-2 parejo"><div class="pila">' + (puede('plata') ? '' : cardTareas()) + '<div class="card"><div class="card-h"><h2>Para hoy</h2><span class="sub">' + al.length + ' avisos</span></div><div class="card-b">' + alHtml + '</div></div>' + (puede('plata') ? cardTareas() : '') + '</div><div class="pila">' + (puede('plata') ? cardFlujo() : '') + '<div class="card"><div class="card-h"><h2>Actividad reciente</h2><span class="sub">Cada carga queda firmada</span></div><div class="card-b"><ul class="actividad">' + act + '</ul></div></div></div></div>';
  }
  /* tareas y reuniones abiertas de quien usa el sistema, la más urgente primero */
  function cardTareas() {
    const mias = DB.tareas.filter((t) => t.resp === UI.usuario && t.col !== 'hecha').sort((a, b) => (a.vence || '9').localeCompare(b.vence || '9') || (a.hora || '').localeCompare(b.hora || ''));
    const li = mias.slice(0, 6).map((t) => {
      const d = t.vence ? M.dias(t.vence) : null;
      const cuando = d == null ? 'sin fecha' : d < 0 ? 'venció hace ' + (-d) + (d === -1 ? ' día' : ' días') : d === 0 ? 'hoy' : d === 1 ? 'mañana' : fFecha(t.vence);
      const reu = t.tipo === 'reunion';
      return '<li><span class="ic ' + (d != null && d < 0 ? 'bad' : d === 0 ? 'warn' : '') + '">' + ic(reu ? 'calendar-dots' : 'check-square') + '</span><div><div class="t">' + esc(t.titulo) + '</div><div class="s">' + esc((reu ? 'Reunión · ' : '') + (t.obra && M.obra(t.obra) ? M.obra(t.obra).nombre : 'General') + ' · ' + cuando + (t.hora ? ' a las ' + t.hora : '') + (reu ? (t.cal ? ' · en el calendario' : ' · falta agendar') : '')) + '</div></div>' + (reu && !t.cal ? '<a class="btn sm" href="' + esc(urlCalendar(t)) + '" target="_blank" rel="noopener" data-accion="agendar" data-id="' + t.id + '">' + ic('calendar-plus') + 'Agendar</a>' : '<button type="button" class="btn sm" data-accion="editar-tarea" data-id="' + t.id + '">Abrir</button>') + '</li>';
    }).join('');
    return '<div class="card"><div class="card-h"><h2>Mis tareas pendientes</h2><span class="sub">' + mias.length + (mias.length === 1 ? ' abierta' : ' abiertas') + '</span><div class="der"><a class="btn sm ghost" href="#/tareas">Ver tablero</a></div></div><div class="card-b">' + (li ? '<ul class="alertas">' + li + '</ul>' + (mias.length > 6 ? '<p class="tenue m0">Y ' + (mias.length - 6) + ' más en el tablero.</p>' : '') : vacio('check-circle', 'No tenés tareas pendientes.')) + '</div></div>';
  }
  function cardFlujo() {
    const meses = M.flujoMensual(6, puede('sin'));
    const tc = meses.reduce((s, m) => s + m.cobros, 0), te = meses.reduce((s, m) => s + m.egresos, 0);
    const cuerpo = UI.grafTabla
      ? '<div class="tabla-wrap"><table><thead><tr><th>Mes</th><th class="num">Cobrado</th><th class="num">Egresos</th></tr></thead><tbody>' + meses.map((m) => '<tr><td>' + esc(M.mesTxt(m.mes)) + '</td><td class="num">' + fmt(m.cobros) + '</td><td class="num">' + fmt(m.egresos) + '</td></tr>').join('') + '</tbody></table></div>'
      : '<div class="grafico" id="grafico-flujo">' + graficoFlujo(meses) + '<div class="graf-tip" hidden></div></div>';
    return '<div class="card"><div class="card-h"><h2>Cobros y egresos</h2><span class="sub">Últimos 6 meses, en pesos</span><div class="der"><button class="btn sm ghost" data-accion="graf-tabla">' + (UI.grafTabla ? 'Ver gráfico' : 'Ver tabla') + '</button></div></div><div class="card-b"><div class="leyenda"><span><i class="sw sw-cob"></i>Cobrado <b>' + esc(fmtM(tc)) + '</b></span><span><i class="sw sw-egr"></i>Egresos <b>' + esc(fmtM(te)) + '</b></span></div>' + cuerpo + '</div></div>';
  }
  function graficoFlujo(meses) {
    const W = 520, H = 190, pl = 48, pr = 6, pt = 10, pb = 26; const ih = H - pt - pb, iw = W - pl - pr;
    const max = Math.max(1, ...meses.map((m) => Math.max(m.cobros, m.egresos)));
    const paso = Math.pow(10, Math.floor(Math.log10(max))); const tope = Math.ceil(max / paso) * paso;
    const y = (v) => pt + ih - (v / tope) * ih; const base = pt + ih;
    const gw = iw / meses.length; const bw = Math.min(16, gw / 3.2);
    const barra = (x, v, cls) => { if (v <= 0) return ''; const yy = y(v); const r = Math.min(4, base - yy); return '<path class="' + cls + '" d="M' + x.toFixed(1) + ' ' + base + 'V' + (yy + r).toFixed(1) + 'Q' + x.toFixed(1) + ' ' + yy.toFixed(1) + ' ' + (x + r).toFixed(1) + ' ' + yy.toFixed(1) + 'H' + (x + bw - r).toFixed(1) + 'Q' + (x + bw).toFixed(1) + ' ' + yy.toFixed(1) + ' ' + (x + bw).toFixed(1) + ' ' + (yy + r).toFixed(1) + 'V' + base + 'Z"/>'; };
    const grid = [0, 0.5, 1].map((k) => { const v = tope * k, yy = y(v); return '<line class="g-linea" x1="' + pl + '" x2="' + (W - pr) + '" y1="' + yy + '" y2="' + yy + '"/><text class="g-eje" x="' + (pl - 8) + '" y="' + (yy + 4) + '" text-anchor="end">' + esc(fmtM(v)) + '</text>'; }).join('');
    const cols = meses.map((m, i) => {
      const cx = pl + gw * i + gw / 2; const x1 = cx - bw - 1, x2 = cx + 1;
      const tip = '<b>' + esc(M.mesTxt(m.mes)) + '</b><span><i class="sw sw-cob"></i>Cobrado ' + esc(fmt(m.cobros)) + '</span><span><i class="sw sw-egr"></i>Egresos ' + esc(fmt(m.egresos)) + '</span>';
      return '<g class="col-mes" data-tip="' + esc(tip) + '"><rect class="g-hit" x="' + (pl + gw * i) + '" y="' + pt + '" width="' + gw + '" height="' + ih + '"/>' + barra(x1, m.cobros, 'g-cob') + barra(x2, m.egresos, 'g-egr') + '<text class="g-eje" x="' + cx + '" y="' + (H - 6) + '" text-anchor="middle">' + esc(M.mesTxt(m.mes).slice(0, 3)) + '</text></g>';
    }).join('');
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Cobros y egresos por mes">' + grid + '<g data-stagger>' + cols + '</g></svg>';
  }
  function montarGrafico() {
    const cont = $('#grafico-flujo'); const tip = $('.graf-tip', cont);
    cont.addEventListener('pointermove', (e) => {
      const z = e.target.closest('[data-tip]');
      $$('.col-mes', cont).forEach((c) => c.classList.toggle('activa', c === z));
      if (!z) { tip.hidden = true; return; }
      setHTML(tip, z.dataset.tip); tip.hidden = false;
      const r = cont.getBoundingClientRect(); tip.style.setProperty('--x', (e.clientX - r.left) + 'px'); tip.style.setProperty('--y', (e.clientY - r.top) + 'px');
    });
    cont.addEventListener('pointerleave', () => { tip.hidden = true; $$('.col-mes', cont).forEach((c) => c.classList.remove('activa')); });
  }
  const kpi = (icono, l, v, s, alerta, destacado) => '<div class="kpi' + (alerta ? ' alerta' : '') + (destacado ? ' destacado' : '') + '"><div class="k-l">' + ic(icono) + esc(l) + '</div><div class="k-v">' + esc(v) + '</div><div class="k-s">' + esc(s) + '</div></div>';

  /* ================= OBRAS ================= */
  function obraCard(o) {
    const r = M.resumen(o.id, puede('sin')); const cli = M.cliente(o.cliente) || {};
    const pie = puede('plata') && (r.porCobrar.ARS > 0.5 || r.porCobrar.USD > 0.5) ? '<span class="oc-dato">Por cobrar <b>' + esc(doble(r.porCobrar, fmtM)) + '</b></span>' : '<span class="oc-dato">' + ic('hard-hat') + esc((M.usuario(o.resp) || {}).nombre || '') + '</span>';
    return '<a class="obra-card" href="#/obra/' + o.id + '"><div class="oc-foto' + (o.foto ? '' : ' sin-foto') + '">' + (o.foto ? '<img data-foto src="' + esc(o.foto) + '" alt="" loading="lazy">' : '') + ic('buildings', 'oc-ph') + '</div><div class="oc-b"><div class="oc-t"><b>' + esc(o.nombre) + '</b><span class="nro">' + o.num + '</span></div><div class="oc-c">' + esc(cli.razon) + '</div>' +
      (r.aprobado ? barra(r.avance) : '<div class="oc-sin">' + esc(o.estado === 'archivada' ? (o.motivo || 'Archivada') : 'Presupuesto en preparación') + '</div>') +
      '<div class="oc-pie">' + estadoObra(o) + pie + '</div></div></a>';
  }
  function vObras() {
    migas([['Obras', '#/obras']]);
    const f = UI.obras; const verSin = puede('sin'); const vista = f.vista || 'tarjetas';
    const cuenta = (e) => DB.obras.filter((o) => e === 'todas' ? o.estado !== 'archivada' : o.estado === e).length;
    const lista = DB.obras.filter((o) => (f.estado === 'todas' ? o.estado !== 'archivada' : o.estado === f.estado) && coincide(o.nombre + ' ' + o.num + ' ' + (M.cliente(o.cliente) || {}).razon + ' ' + o.dir, f.q)).sort((a, b) => b.num - a.num);
    const seg = [['curso', 'En curso'], ['presupuesto', 'Presupuestando'], ['terminada', 'Terminadas'], ['todas', 'Todas'], ['archivada', 'Archivadas']].map(([k, t]) => '<button type="button" data-accion="f-obras" data-v="' + k + '" aria-pressed="' + (f.estado === k) + '">' + t + '<span class="cuenta">' + cuenta(k) + '</span></button>').join('');
    const verBtn = '<div class="segmentado"><button type="button" data-accion="vista-obras" data-v="tarjetas" aria-pressed="' + (vista === 'tarjetas') + '" aria-label="Ver en tarjetas">' + ic('squares-four') + '</button><button type="button" data-accion="vista-obras" data-v="lista" aria-pressed="' + (vista === 'lista') + '" aria-label="Ver en lista">' + ic('list') + '</button></div>';
    let cuerpo;
    if (!lista.length) cuerpo = '<div class="card">' + vacio('buildings', 'No hay obras con ese filtro.') + '</div>';
    else if (vista === 'tarjetas') cuerpo = '<div class="obras-grid" data-stagger>' + lista.map(obraCard).join('') + '</div>';
    else cuerpo = '<div class="tabla-wrap"><table><thead><tr><th>Obra</th><th>Estado</th><th>Avance</th><th class="num">Contrato</th>' + (puede('plata') ? '<th class="num">Por cobrar</th>' : '') + '<th>Responsable</th><th>Plazo</th></tr></thead><tbody>' + lista.map((o) => {
      const r = M.resumen(o.id, verSin);
      return '<tr class="clic" data-ir="#/obra/' + o.id + '"><td><span class="nro">' + o.num + '</span><b>' + esc(o.nombre) + '</b><span class="sec">' + esc((M.cliente(o.cliente) || {}).razon) + ' · ' + esc(o.dir) + '</span></td><td>' + estadoObra(o) + '</td><td>' + (r.aprobado ? barra(r.avance) : '<span class="tenue">Sin contrato</span>') + '</td><td class="num">' + doble({ ARS: r.pres.ARS.total, USD: r.pres.USD.total }, fmtM) + '</td>' + (puede('plata') ? '<td class="num">' + doble(r.porCobrar, fmtM) + '</td>' : '') + '<td>' + persona(o.resp) + '</td><td class="tenue">' + (o.inicio ? fFecha(o.inicio) : '') + (o.fin ? ' al ' + fFecha(o.fin) : '') + '</td></tr>';
    }).join('') + '</tbody></table></div>';
    return '<div class="encabezado"><div><h1>Obras</h1><p>Cada obra junta su presupuesto, certificados, proveedores, cuenta del cliente y documentos.</p></div><div class="acciones">' + (puede('editarPres') ? '<button class="btn primary" data-accion="nueva-obra">' + ic('plus') + 'Nueva obra</button>' : '') + '</div></div>' +
      '<div class="toolbar"><div class="filtros"><div class="segmentado">' + seg + '</div>' + verBtn + '</div><div class="acciones"><label class="buscar">' + ic('magnifying-glass') + '<input class="input" id="f-obras-q" placeholder="Buscar obra, cliente o dirección" value="' + esc(f.q) + '" aria-label="Buscar obras"></label></div></div>' + cuerpo;
  }
  /* ================= OBRA (ficha con pestañas) ================= */
  function vObra(p) {
    const o = M.obra(p[1]); const tab = p[2] || 'resumen';
    if (tab === 'certificado') return vCertEditor(o, p[3]);
    UI.certDraft = null;
    migas([['Obras', '#/obras'], [o.nombre, '#/obra/' + o.id]]);
    const cli = M.cliente(o.cliente); const r = M.resumen(o.id, puede('sin'));
    const tabs = [['resumen', 'Resumen', 'squares-four'], ['presupuesto', 'Presupuesto', 'list-checks'], ['certificados', 'Certificados', 'file-text', M.certsDe(o.id, true).filter((c) => puede('sin') || c.comp !== 'sin').length], ['proveedores', 'Proveedores', 'toolbox', 0, 'plata'], ['cuenta', 'Cuenta del cliente', 'hand-coins', 0, 'plata'], ['documentos', 'Documentos', 'files', DB.documentos.filter((d) => d.obra === o.id).length]]
      .filter((t) => !t[4] || puede(t[4]));
    const tabsHtml = '<nav class="tabs" aria-label="Secciones de la obra">' + tabs.map((t) => '<a href="#/obra/' + o.id + '/' + t[0] + '"' + (t[0] === tab ? ' aria-current="page"' : '') + '>' + ic(t[2]) + t[1] + (t[3] ? '<span class="cuenta">' + t[3] + '</span>' : '') + '</a>').join('') + '</nav>';
    const anillo = r.aprobado ? '<div class="anillo"><svg viewBox="0 0 64 64" aria-hidden="true"><circle class="an-fondo" cx="32" cy="32" r="27" pathLength="100"/><circle class="an-valor" cx="32" cy="32" r="27" pathLength="100" stroke-dasharray="100" stroke-dashoffset="' + (100 - Math.min(100, r.avance)).toFixed(1) + '"/></svg><span class="an-txt"><b>' + Math.round(r.avance) + '%</b>avance</span></div>' : '';
    const meta = '<a href="#/clientes" data-accion="ver-cliente" data-id="' + cli.id + '">' + ic('user') + esc(cli.razon) + '</a><span>' + ic('map-pin') + esc(o.dir) + '</span>' + (o.inicio ? '<span>' + ic('calendar-blank') + fFecha(o.inicio) + (o.fin ? ' al ' + fFecha(o.fin) : '') + '</span>' : '') + '<span>' + ic('hard-hat') + esc((M.usuario(o.resp) || {}).nombre || 'Sin responsable') + '</span>';
    const cab = '<header class="obra-hero' + (o.foto ? '' : ' sin-foto') + '">' + (o.foto ? '<img class="oh-img" data-foto src="' + esc(o.foto) + '" alt="">' : '') + '<div class="oh-scrim"></div>' +
      '<div class="oh-c"><div class="oh-txt"><div class="oh-top">' + esc(ESTADO_OBRA[o.estado][0]) + ' · Obra ' + o.num + (o.motivo && o.estado === 'archivada' ? ' · ' + esc(o.motivo) : '') + '</div><h1>' + esc(o.nombre) + '</h1><div class="oh-meta">' + meta + '</div></div>' + anillo + '</div>' +
      (puede('editarPres') ? '<button class="btn oh-editar" data-accion="editar-obra" data-id="' + o.id + '" aria-label="Editar obra">' + ic('pencil-simple') + '<span>Editar</span></button>' : '') + '</header>';
    const T = { resumen: tResumen, presupuesto: tPresupuesto, certificados: tCertificados, proveedores: tProveedores, cuenta: tCuenta, documentos: tDocs }[tab] || tResumen;
    return cab + tabsHtml + T(o);
  }
  function tResumen(o) {
    const verSin = puede('sin'); const r = M.resumen(o.id, verSin); const tot = { ARS: r.pres.ARS.total, USD: r.pres.USD.total };
    const cifra = (l, v, s) => '<div class="cifra"><div class="l">' + esc(l) + '</div><div class="v">' + v + '</div><div class="s">' + esc(s) + '</div></div>';
    const hon = M.honDe(M.presVigente(o.id));
    let cifras = cifra('Contrato con honorarios', esc(doble(tot)), (r.aprobado ? 'Presupuesto aprobado' : 'Presupuesto en borrador') + (hon == null ? ', honorarios sin definir' : ', honorarios ' + hon + '%') + (r.pres.ARS.directo ? '. Aparte, ' + fmt(r.pres.ARS.directo) + ' que el cliente paga directo' : '')) +
      cifra('Avance de obra', Math.round(r.avance) + '%', M.certsDe(o.id).length + ' certificados emitidos');
    if (puede('plata')) {
      cifras += cifra('Cobrado (con IVA)', esc(doble(r.cobrado)), 'Por cobrar: ' + doble(r.porCobrar)) +
        cifra('Costo pactado con proveedores', esc(doble(r.pactado)), 'Pagado: ' + doble(r.pagado)) +
        cifra('A pagar por avance', esc(doble(r.aPagar)), 'Lo certificado a cada proveedor menos lo pagado');
    }
    if (r.caja || puede('caja')) cifras += cifra('Gastos de caja chica', esc(fmt(r.caja)), 'Imputados a esta obra desde la caja del estudio');
    const rubros = M.avanceRubros(o.id);
    const rubHtml = rubros.length ? '<div class="tabla-wrap"><table><tbody>' + rubros.map((x) => '<tr><td><span class="nro">' + esc(M.rubro(x.rubro).num) + '</span>' + esc(M.rubro(x.rubro).nombre) + '</td><td class="num">' + barra(x.pct) + '</td></tr>').join('') + '</tbody></table></div>' : '<div class="card-b">' + vacio('list-checks', 'El avance aparece cuando el presupuesto está aprobado.') + '</div>';
    const act = actividadVisible(DB.auditoria.filter((x) => x.obra === o.id)).slice(0, 6).map((x) => '<li><span class="av">' + esc(iniciales(M.usuario(x.por))) + '</span><div>' + esc(x.txt) + '</div><span class="cuando">' + fRel(x.ts) + '</span></li>').join('');
    const pasos = [];
    const b = M.borradorDe(o.id);
    if (!M.presAprobado(o.id)) pasos.push(['list-checks', 'Terminar y aprobar el presupuesto', '#/obra/' + o.id + '/presupuesto']);
    else if (b) pasos.push(['file-text', 'Certificado N° ' + b.num + ' para revisar y emitir', '#/obra/' + o.id + '/certificado/' + b.id]);
    else if (o.estado === 'curso') pasos.push(['file-text', 'Cargar el avance del próximo certificado', '#/obra/' + o.id + '/certificado/nuevo']);
    if (puede('plata') && (r.porCobrar.ARS > 0 || r.porCobrar.USD > 0)) pasos.push(['hand-coins', 'Cobrar ' + doble(r.porCobrar), '#/obra/' + o.id + '/cuenta']);
    if (puede('plata') && (r.aPagar.ARS > 0 || r.aPagar.USD > 0)) pasos.push(['toolbox', 'Pagar a proveedores ' + doble(r.aPagar), '#/obra/' + o.id + '/proveedores']);
    const nTareas = DB.tareas.filter((t) => t.obra === o.id && t.col !== 'hecha').length;
    if (nTareas) pasos.push(['kanban', nTareas + (nTareas === 1 ? ' tarea abierta' : ' tareas abiertas') + ' de esta obra', '#/tareas', o.id]);
    const pasosHtml = pasos.length ? '<ul class="alertas">' + pasos.map((x) => '<li><span class="ic">' + ic(x[0]) + '</span><div class="t">' + esc(x[1]) + '</div><a class="btn sm" href="' + x[2] + '"' + (x[3] ? ' data-accion="tareas-obra" data-obra="' + x[3] + '"' : '') + '>Ir</a></li>').join('') + '</ul>' : vacio('check-circle', 'Obra al día.');
    return '<div class="resumen-grid">' + cifras + '</div>' + cardBalance(o) + '<div class="grilla-2"><div class="card"><div class="card-h"><h2>Avance por rubro</h2><span class="sub">Ponderado por el precio de cada ítem</span></div><div class="sp"></div>' + rubHtml + '</div><div class="pila"><div class="card"><div class="card-h"><h2>Próximos pasos</h2></div><div class="card-b">' + pasosHtml + '</div></div><div class="card"><div class="card-h"><h2>Actividad de la obra</h2></div><div class="card-b">' + (act ? '<ul class="actividad">' + act + '</ul>' : vacio('clock', 'Sin actividad todavía.')) + '</div></div></div></div>';
  }

  /* lo que en la planilla hay que cruzar a mano: lo previsto contra lo que pasó */
  function cardBalance(o) {
    if (!puede('margen')) return '';
    const b = M.balance(o.id, puede('sin')); if (!b) return '';
    const dif = (x) => { const r = Math.round(x); return r === 0 ? '<span class="tenue">Igual</span>' : (r > 0 ? '+' : '-') + fmt(Math.abs(r)); };
    const fila = (t, s, p, h, fuerte) => '<tr' + (fuerte ? ' class="fila-total"' : '') + '><td><b>' + esc(t) + '</b><span class="sec">' + esc(s) + '</span></td><td class="num">' + fmt(p) + '</td><td class="num"><b>' + fmt(h) + '</b></td><td class="num">' + dif(h - p) + '</td></tr>';
    const ind = (l, v, s) => '<div class="bal-dato"><span>' + esc(l) + '</span><b>' + esc(v) + '</b><small>' + esc(s) + '</small></div>';
    return '<div class="card balance"><div class="card-h"><h2>Cómo viene la obra</h2><span class="sub">Solo socios. Lo previsto al aprobar contra lo que pasó hasta hoy, en pesos</span></div>' +
      '<div class="tabla-wrap"><table><thead><tr><th>Concepto</th><th class="num">Previsto</th><th class="num">Hoy</th><th class="num">Diferencia</th></tr></thead><tbody>' +
      fila('Lo que se le cobra al cliente', 'Contrato con honorarios, más demasías, economías y ajuste CAC', b.ventaPrev, b.ventaHoy) +
      fila('Lo que cuesta la obra', 'Presupuesto, más demasías, costos sumados y caja chica', b.costoPrev, b.costoHoy) +
      fila('Lo que le queda a Momo', 'Sin IVA ni gastos del estudio', b.ganPrev, b.ganHoy, true) + '</tbody></table></div>' +
      '<div class="bal-datos">' + ind('Plata de la obra en mano', fmt(b.enMano), b.enMano >= 0 ? 'Cobrado menos pagado, con IVA' : 'Momo está poniendo plata en esta obra') + ind('Ganancia en demasías', fmt(b.ganED), 'Precio menos costo de cada una') + ind('Costos sumados en obra', fmt(b.extra + b.caja), 'Fuera del presupuesto, con caja chica') + ind('A definir con el cliente', fmt(b.aDefinir), 'Estimado, todavía sin precio') + '</div></div>';
  }

  /* ---------- presupuesto ---------- */
  function tablaPresupuesto(p, editable, conCostos) {
    const o = M.obra(p.obra); const t = M.totPres(p); const verMargen = puede('margen');
    const porRubro = DB.rubros.map((r) => ({ r, items: p.items.filter((i) => i.rubro === r.id) })).filter((x) => x.items.length);
    const cols = 7 + (conCostos ? 2 : 0) + (verMargen ? 1 : 0) + (editable ? 1 : 0);
    let filas = '';
    porRubro.forEach((x) => {
      const sub = x.items.reduce((s, i) => { if (!i.directo) s[i.mon] = (s[i.mon] || 0) + i.cant * i.venta; return s; }, {});
      filas += '<tr class="rubro"><td colspan="' + (cols - (editable ? 2 : 1)) + '"><span class="nro">' + esc(x.r.num) + '</span>' + esc(x.r.nombre) + '</td><td class="num">' + doble({ ARS: sub.ARS || 0, USD: sub.USD || 0 }) + '</td>' + (editable ? '<td></td>' : '') + '</tr>';
      x.items.forEach((i, k) => {
        const pv = M.prov(i.prov);
        const extra = (i.soloCosto ? ' ' + badge('Solo costo') : '') + (i.directo ? ' ' + badge('Lo paga el cliente directo', 'b-info') : '') + (conCostos && i.cotizaciones && i.cotizaciones.length ? ' <button type="button" class="chip-mini" data-accion="ver-cotiz" data-id="' + i.id + '">' + ic('scales') + i.cotizaciones.length + ' cotizaciones</button>' : '') + (i.nota ? '<span class="sec" title="' + esc(i.nota) + '">' + esc(i.nota) + '</span>' : '');
        filas += '<tr><td class="wrap"><span class="nro">' + esc(x.r.num + '.' + (k + 1)) + '</span>' + esc(i.desc) + monTag(i.mon) + extra + '</td><td>' + esc(i.unidad) + '</td><td class="num">' + fmtInput(i.cant) + '</td>' +
          (conCostos ? (i.directo ? '<td class="num tenue">-</td><td class="num tenue">-</td>' : '<td class="num">' + fmt(i.costo, i.mon) + '</td><td class="num">' + fmt(i.cant * i.costo, i.mon) + '</td>') : '') +
          '<td class="num">' + fmt(i.venta, i.mon) + '</td>' + (verMargen ? '<td class="num">' + (i.directo ? '<span class="tenue">-</span>' : pct(M.margenItem(i))) + '</td>' : '') +
          '<td>' + (conCostos ? (pv ? esc(pv.razon) : '<span class="badge b-warn">Sin proveedor</span>') : '') + '</td><td class="num">' + (p.estado === 'aprobado' ? barra(M.acumTotal(p.obra, i.id)) : '') + '</td><td class="num"><b>' + fmt(i.cant * i.venta, i.mon) + '</b></td>' +
          (editable ? '<td><div class="acc-fila"><button class="btn sm icon ghost" data-accion="editar-item" data-id="' + i.id + '" aria-label="Editar ítem">' + ic('pencil-simple') + '</button><button class="btn sm icon ghost" data-accion="quitar-item" data-id="' + i.id + '" aria-label="Quitar ítem">' + ic('trash') + '</button></div></td>' : '') + '</tr>';
      });
    });
    const tot = (k) => {
      if (!t[k].venta && !t[k].directo) return '';
      const hon = M.honDe(p);
      return '<div class="desglose">' + (conCostos ? '<span>Costo total</span><span class="r">' + fmt(t[k].costo, k) + '</span>' : '') + '<span>Subtotal de obra</span><span class="r">' + fmt(t[k].venta, k) + '</span><span>Honorarios ' + (hon == null ? 'sin definir' : hon + '%') + '</span><span class="r">' + fmt(t[k].hon, k) + '</span><span class="sep"></span><span class="total">Total ' + (k === 'USD' ? 'en dólares' : 'en pesos') + '</span><span class="r total">' + fmt(t[k].total, k) + '</span>' +
        (t[k].directo ? '<span>Pagos directos del cliente</span><span class="r">' + fmt(t[k].directo, k) + '</span><span>Total de la obra</span><span class="r">' + fmt(t[k].total + t[k].directo, k) + '</span><span class="nota">Lo que el cliente le paga directo al proveedor cuenta para la obra, pero no suma honorarios ni pasa por la caja de Momo.</span>' : '') + (verMargen ? '<span class="nota">Margen previsto ' + pct(t[k].total ? (t[k].total - t[k].costo) / t[k].total * 100 : 0) + ' (venta + honorarios contra costo)</span>' : '') + '</div>';
    };
    const head = '<tr><th>Ítem</th><th>Unidad</th><th class="num">Cant.</th>' + (conCostos ? '<th class="num">Costo unit.</th><th class="num">Costo total</th>' : '') + '<th class="num">Precio unit.</th>' + (verMargen ? '<th class="num">Margen</th>' : '') + '<th>' + (conCostos ? 'Proveedor' : '') + '</th><th class="num">' + (p.estado === 'aprobado' ? 'Avance' : '') + '</th><th class="num">Total</th>' + (editable ? '<th></th>' : '') + '</tr>';
    return { tabla: p.items.length ? '<div class="tabla-wrap"><table><thead>' + head + '</thead><tbody>' + filas + '</tbody></table></div>' : '<div class="card">' + vacio('list-checks', 'Todavía no hay ítems. Sumalos rubro por rubro.') + '</div>', totales: bloquesTotales([tot('ARS'), tot('USD')], true) };
  }
  function tPresupuesto(o) {
    const versiones = M.presDe(o.id);
    if (!versiones.length) return '<div class="card">' + vacio('list-checks', 'Esta obra todavía no tiene presupuesto.', puede('editarPres') ? '<p><button class="btn primary" data-accion="armar-presupuesto" data-id="' + o.id + '">' + ic('plus') + 'Armar presupuesto</button></p>' : '') + '</div>';
    const sel = UI.presVer && versiones.find((v) => v.id === UI.presVer && v.obra === o.id) ? versiones.find((v) => v.id === UI.presVer) : (M.presBorrador(o.id) || M.presAprobado(o.id) || versiones[versiones.length - 1]);
    const editable = sel.estado === 'borrador' && puede('editarPres');
    const chips = versiones.length > 1 ? '<div class="chips">' + versiones.map((v) => '<button type="button" class="chip" data-accion="ver-version" data-id="' + v.id + '" aria-pressed="' + (v.id === sel.id) + '">Versión ' + v.version + ' · ' + ({ aprobado: 'aprobada', borrador: 'borrador', reemplazado: 'reemplazada', rechazado: 'no aceptada' })[v.estado] + '</button>').join('') + '</div>' : '';
    const t = tablaPresupuesto(sel, editable, puede('costos'));
    let aviso = '';
    if (sel.estado === 'aprobado') aviso = '<div class="bloqueado">' + ic('lock-simple') + '<div><b>Contrato original, versión ' + sel.version + '.</b> Aprobado el ' + fFecha(sel.aprobado.ts.slice(0, 10)) + ' por ' + esc((M.usuario(sel.aprobado.por) || {}).nombre) + '. No se edita: los cambios entran como demasías y economías en cada certificado, o como una versión nueva.</div></div>';
    else if (sel.estado === 'rechazado') aviso = '<div class="bloqueado">' + ic('x-circle') + '<div><b>No aceptado por el cliente.</b> ' + esc(sel.rechazado.motivo || '') + ' · ' + fFecha(sel.rechazado.ts.slice(0, 10)) + '. Queda guardado: si vuelve, se arma una versión nueva desde acá.</div></div>';
    else if (sel.estado === 'reemplazado') aviso = '<div class="bloqueado">' + ic('clock-counter-clockwise') + '<div>Versión reemplazada. Queda guardada como historia.</div></div>';
    else {
      const sinProv = sel.items.filter((i) => !i.prov && !i.directo).length;
      aviso = '<div class="aviso info">' + ic('pencil-simple') + '<div><b>Borrador.</b> Se puede editar hasta que un socio lo apruebe. ' + (M.honDe(sel) == null ? '<b>Faltan definir los honorarios.</b> ' : '') + (sinProv && puede('costos') ? sinProv + ' ítems sin proveedor asignado.' : '') + '</div></div>';
    }
    const honV = M.honDe(sel);
    if (editable) aviso += '<div class="hon-ctrl"><label for="pr-hon">Honorarios de este presupuesto</label><span class="hon-in-w"><input class="input der hon-in" id="pr-hon" inputmode="decimal" value="' + (honV == null ? '' : fmtInput(honV)) + '" placeholder="Sin definir"><span>%</span></span><button type="button" class="btn sm" data-accion="guardar-hon" data-id="' + sel.id + '">Guardar</button><span class="ayuda">No hay un porcentaje fijo: se define en cada presupuesto.</span></div>';
    const acciones = '<div class="toolbar"><div class="filtros">' + chips + '</div><div class="acciones">' +
      '<button class="btn" data-accion="imprimir-pres" data-id="' + sel.id + '" data-importes="0">' + ic('printer') + 'Sin importes</button><button class="btn" data-accion="imprimir-pres" data-id="' + sel.id + '" data-importes="1">' + ic('printer') + 'Para el cliente</button>' + (puede('costos') ? '<button class="btn" data-accion="imprimir-pres" data-id="' + sel.id + '" data-importes="costos">' + ic('printer') + 'Planilla de costos</button>' : '') +
      (editable ? '<button class="btn" data-accion="nuevo-item" data-id="' + sel.id + '">' + ic('plus') + 'Agregar ítem</button>' : '') +
      (sel.estado === 'borrador' && puede('aprobar') && !M.presAprobado(o.id) ? '<button class="btn peligro" data-accion="rechazar-pres" data-id="' + sel.id + '">' + ic('x-circle') + 'No aceptado</button>' : '') +
      (sel.estado === 'rechazado' && puede('aprobar') ? '<button class="btn" data-accion="nueva-version" data-id="' + sel.id + '">' + ic('arrow-counter-clockwise') + 'Retomar con versión nueva</button>' : '') +
      (sel.estado === 'borrador' && puede('aprobar') ? '<button class="btn primary" data-accion="aprobar-pres" data-id="' + sel.id + '">' + ic('seal-check') + 'Aprobar presupuesto</button>' : '') +
      (sel.estado === 'aprobado' && puede('aprobar') && !M.presBorrador(o.id) ? '<button class="btn" data-accion="nueva-version" data-id="' + sel.id + '">' + ic('copy') + 'Nueva versión</button>' : '') +
      '</div></div>';
    return aviso + acciones + t.tabla + '<div class="sp"></div>' + t.totales + bloqueADefinir(o);
  }
  /* los rubros "EN DEMASIAS" de la planilla: se sabe que van, falta el precio */
  function bloqueADefinir(o) {
    const lista = M.aDefinirDe(o.id); const verCosto = puede('costos');
    if (!lista.length && !puede('editarPres')) return '';
    const filas = lista.map((a) => { const c = M.aDefinirCert(a.id); return '<tr><td class="wrap"><b>' + esc(a.desc) + '</b><span class="sec">' + esc(M.rubro(a.rubro).nombre) + '</span></td>' + (verCosto ? '<td>' + esc((M.prov(a.prov) || {}).razon || 'Sin asignar') + '</td><td class="num">' + fmt(a.estimado, a.mon) + '</td>' : '') + '<td>' + (c ? badge('Cobrado en certificado N° ' + c.num, 'b-ok') : badge('A definir', 'b-warn')) + '</td></tr>'; }).join('');
    return '<div class="sp"></div><div class="seccion-h"><h2>A definir con el cliente</h2>' + (puede('editarPres') ? '<button class="btn sm" data-accion="nuevo-adefinir" data-obra="' + o.id + '">' + ic('plus') + 'Agregar</button>' : '') + '</div><p class="tenue">Lo que se sabe que va a estar pero todavía no tiene precio. No entra al contrato ni al margen. Cuando el cliente elige, se pasa a demasía desde el certificado.</p>' +
      (filas ? '<div class="tabla-wrap"><table><thead><tr><th>Qué falta definir</th>' + (verCosto ? '<th>Proveedor</th><th class="num">Costo estimado</th>' : '') + '<th>Estado</th></tr></thead><tbody>' + filas + '</tbody></table></div>' : '');
  }
  function modalADefinir(obraId) {
    const provs = DB.proveedores.filter((p) => !p.archivado).map((p) => [p.id, p.razon]);
    abrirModal(cabModal('Agregar a definir') + '<div class="m-b"><div class="campo"><label for="ad-desc">Qué falta definir</label><input class="input" id="ad-desc" placeholder="Ej.: luminarias, griferías, mobiliario"></div><div class="fila-2"><div class="campo"><label for="ad-rubro">Rubro</label><select class="input" id="ad-rubro">' + opciones(DB.rubros.map((r) => [r.id, r.num + '. ' + r.nombre]), '') + '</select></div><div class="campo"><label for="ad-prov">Proveedor posible</label><select class="input" id="ad-prov">' + opciones(provs, '', 'Sin asignar') + '</select></div></div><div class="campo"><label for="ad-est">Costo estimado</label><input class="input der monto" id="ad-est" inputmode="decimal"></div></div><div class="m-f"><button class="btn" data-accion="cerrar-modal">Cancelar</button><button class="btn primary" id="ad-ok">Guardar</button></div>', (m) => {
      $('#ad-ok', m).addEventListener('click', () => {
        const err = []; const desc = val(m, '#ad-desc'), est = num(m, '#ad-est');
        if (!desc) err.push('qué falta definir'); if (!(est > 0)) err.push('costo estimado'); if (!mostrarErrores(m, err)) return;
        DB.aDefinir.push({ id: nid('ad'), obra: obraId, rubro: val(m, '#ad-rubro'), desc, estimado: est, prov: val(m, '#ad-prov'), mon: 'ARS' });
        log('Agregó a definir: ' + desc, obraId); guardar(); cerrarModal(); render(); toast('Queda a definir. No suma al contrato.');
      });
    });
  }

  /* ---------- certificados ---------- */
  function tCertificados(o) {
    const certs = M.certsDe(o.id, true).slice().reverse();
    const b = M.borradorDe(o.id); const ap = M.presAprobado(o.id);
    const nuevo = ap && !b && o.estado !== 'terminada' ? '<a class="btn primary" href="#/obra/' + o.id + '/certificado/nuevo">' + ic('plus') + 'Nuevo certificado</a>' : '';
    const verSin = puede('sin');
    if (!ap) return '<div class="card">' + vacio('file-text', 'Para certificar hace falta el presupuesto aprobado.', '<p><a class="btn" href="#/obra/' + o.id + '/presupuesto">Ir al presupuesto</a></p>') + '</div>';
    const filas = certs.filter((c) => verSin || c.comp !== 'sin').map((c) => {
      if (c.estado === 'borrador') return '<tr class="clic" data-ir="#/obra/' + o.id + '/certificado/' + c.id + '"><td><b>' + certNombre(c) + '</b></td><td>' + fFecha(c.fecha) + '</td><td colspan="' + (puede('plata') ? 5 : 2) + '"><span class="badge b-warn">' + ic('pencil-simple') + 'Borrador cargado por ' + esc((M.usuario(c.creado.por) || {}).nombre) + '</span></td><td><span class="btn sm">' + (puede('emitir') ? 'Revisar y emitir' : 'Seguir cargando') + '</span></td></tr>';
      const k = M.calcCert(c); const ini = '<tr class="clic" data-accion="ver-cert" data-id="' + c.id + '"><td><b>' + certNombre(c) + '</b></td><td>' + fFecha(c.fecha) + '</td><td>' + esc(M.mesTxt(c.mesCAC)) + '</td><td class="num">' + doble({ ARS: k.mon.ARS.basico, USD: k.mon.USD.basico }) + '</td>';
      if (!c.aprobado) return ini + (puede('plata') ? '<td class="num">' + fmt(k.mon.ARS.cac) + '</td><td class="num"><b>' + doble({ ARS: k.mon.ARS.subtotal, USD: k.mon.USD.subtotal }) + '</b><span class="sec">más IVA si se factura</span></td><td><span class="tenue">Al aprobar</span></td>' : '') + '<td>' + (c.enviado ? badge('Enviado · falta aprobación', 'b-info') : badge('Emitido · falta enviar', 'b-warn')) + '</td></tr>';
      const cargo = M.cargo(c.id); const e = M.estadoCargo(cargo);
      return ini + (puede('plata') ? '<td class="num">' + fmt(k.mon.ARS.cac) + '</td><td class="num"><b>' + doble({ ARS: k.mon.ARS.total, USD: k.mon.USD.total }) + '</b></td><td>' + esc(compTxt(c.comp)) + (verSin ? '<span class="sec">' + esc(ctaNombre(M.ctaDe(cargo))) + '</span>' : '') + '</td>' : '') + '<td>' + (puede('plata') ? badge(e.estado, ESTADO_CARGO[e.estado]) : badge('Aprobado', 'b-ok')) + '</td></tr>';
    }).join('');
    return '<div class="toolbar"><div class="filtros"><span class="suave">Al emitir se arman los 4 documentos para el cliente: certificado, economías y demasías, ajuste CAC y orden de pago. Cuando el cliente lo aprueba, se factura (cuenta A) o pasa a la cuenta B.</span></div><div class="acciones">' + nuevo + '</div></div>' +
      (filas ? '<div class="tabla-wrap"><table><thead><tr><th>Certificado</th><th>Fecha</th><th>Índice CAC</th><th class="num">Avance del mes</th>' + (puede('plata') ? '<th class="num">Ajuste CAC</th><th class="num">A cobrar</th><th>Comprobante</th>' : '') + '<th>Estado</th></tr></thead><tbody>' + filas + '</tbody></table></div>' : '<div class="card">' + vacio('file-text', 'Todavía no hay certificados.') + '</div>');
  }

  /* los 4 documentos que se le mandan al cliente con cada certificado (antes de la factura) */
  const DOCS_CERT = [['cert', '1. Certificado'], ['ed', '2. Economías y demasías'], ['cac', '3. Ajuste CAC'], ['op', '4. Orden de pago']];
  function docCab(c, titulo) {
    const o = M.obra(c.obra); const cli = M.cliente(o.cliente);
    return '<div class="doc-cab"><img class="logo" src="' + esc($('.brand .logo').getAttribute('src')) + '" alt="MOMO"><div><h3>' + esc(titulo) + ' · ' + esc(o.nombre) + '</h3><div class="s">' + esc(cli.razon) + (cli.cuit ? ' · CUIT ' + cuitFmt(cli.cuit) : '') + '</div><div class="s">' + esc(o.dir) + '</div></div><div class="der">' + fLarga(c.fecha) + '<br>Obra ' + o.num + ' · ' + certNombre(c) + (c.aprobado && c.comp ? '<br>' + esc(compTxt(c.comp)) + (c.fe ? ' N° ' + esc(c.fe.pv + '-' + c.fe.nro) + '<br><span class="mono">CAE ' + esc(c.fe.cae) + '</span>' : '') : '') + '</div></div>';
  }
  function docCert(c, conPlata, doc) {
    doc = doc || 'cert';
    const k = M.calcCert(c); const U = k.mon.USD;
    const mons = ['ARS'].concat(U.basico || U.dem || U.eco || U.directo ? ['USD'] : []);
    let cuerpo = '';
    if (doc === 'ed') {
      const ed = M.edValidas(c);
      cuerpo = ed.length ? '<table><thead><tr><th>Concepto</th><th class="num">Cant.</th><th class="num">Mano de obra</th><th class="num">Materiales</th>' + (conPlata ? '<th class="num">Importe</th>' : '') + '</tr></thead><tbody>' + ed.map((e) => '<tr><td>' + (e.tipo === 'demasia' ? 'Demasía: ' : 'Economía: ') + esc(e.desc) + monTag(e.mon) + '</td><td class="num">' + fmtInput(e.cant) + '</td><td class="num">' + fmt(e.mo, e.mon) + '</td><td class="num">' + fmt(e.mat, e.mon) + '</td>' + (conPlata ? '<td class="num">' + (e.tipo === 'demasia' ? '' : '-') + fmt(e.cant * e.precio, e.mon) + '</td>' : '') + '</tr>').join('') + '</tbody></table>' : '<p class="suave">Este certificado no tiene demasías ni economías.</p>';
      if (conPlata && ed.length) cuerpo += '<div class="sp"></div>' + bloquesTotales(mons.map((m) => { const x = k.mon[m]; if (!x.dem && !x.eco) return ''; return '<div class="desglose">' + (x.dem ? '<span>Demasías</span><span class="r">' + fmt(x.dem, m) + '</span><span>Honorarios ' + k.hon + '% sobre demasías</span><span class="r">' + fmt(x.honED, m) + '</span>' : '') + (x.eco ? '<span class="menos">Economías</span><span class="r menos">-' + fmt(x.eco, m) + '</span>' : '') + '<span class="sep"></span><span class="total">Total economías y demasías</span><span class="r total">' + fmt(x.ed, m) + '</span></div>'; }));
    } else if (doc === 'cac') {
      const x = k.mon.ARS; const base = M.indiceBase(); const idx = M.indice(c.mesCAC); const n = (v) => v == null ? '-' : fmtInput(v);
      cuerpo = '<table><thead><tr><th>Índice CAC</th><th class="num">Mano de obra</th><th class="num">Materiales</th></tr></thead><tbody><tr><td>Base: ' + esc(M.mesTxt(DB.config.baseCAC)) + '</td><td class="num">' + n(base && base.mo) + '</td><td class="num">' + n(base && base.mat) + '</td></tr><tr><td>Aplicado: ' + esc(M.mesTxt(c.mesCAC)) + '</td><td class="num">' + n(idx && idx.mo) + '</td><td class="num">' + n(idx && idx.mat) + '</td></tr><tr><td><b>Variación</b></td><td class="num"><b>' + pct(k.cac.pctMO) + '</b></td><td class="num"><b>' + pct(k.cac.pctMat) + '</b></td></tr></tbody></table>';
      if (conPlata) cuerpo += '<div class="sp"></div><div class="desglose"><span>Avance del mes en pesos</span><span class="r">' + fmt(x.basico) + '</span>' + (k.anticipoPct ? '<span class="menos">Parte anticipada (' + pct(k.anticipoPct) + '), no ajusta</span><span class="r menos">-' + fmt(r2(x.basico - x.cacBase)) + '</span>' : '') + '<span>Base que ajusta</span><span class="r">' + fmt(x.cacBase) + '</span><span>Mano de obra ' + k.split + '% × ' + pct(k.cac.pctMO) + '</span><span class="r">' + fmt(x.cacMO) + '</span><span>Materiales ' + (100 - k.split) + '% × ' + pct(k.cac.pctMat) + '</span><span class="r">' + fmt(x.cacMat) + '</span><span class="sep"></span><span class="total">Ajuste CAC</span><span class="r total">' + fmt(x.cac) + '</span><span class="nota">Lo anticipado se cobró por adelantado, así que no se ajusta. Tampoco ajustan las demasías, los pagos directos del cliente ni los ítems en dólares.</span></div>';
    } else if (doc === 'op') {
      cuerpo = conPlata ? bloquesTotales(mons.map((m) => {
        const x = k.mon[m]; if (!x.cert && !x.ed && !x.cac) return '';
        return '<div class="desglose"><span>1. Certificado (avance + honorarios ' + k.hon + '%)</span><span class="r">' + fmt(x.cert, m) + '</span><span>2. Economías y demasías</span><span class="r">' + fmt(x.ed, m) + '</span>' + (m === 'ARS' ? '<span>3. Ajuste CAC</span><span class="r">' + fmt(x.cac) + '</span>' : '') + (x.anticipo ? '<span class="menos">Descuento anticipo ' + pct(k.anticipoPct) + '</span><span class="r menos">-' + fmt(x.anticipo, m) + '</span>' : '') +
          '<span class="sep"></span>' + (x.iva ? '<span>Subtotal</span><span class="r">' + fmt(x.subtotal, m) + '</span><span>IVA ' + DB.config.iva + '%</span><span class="r">' + fmt(x.iva, m) + '</span>' : '') + '<span class="total">Total a pagar' + (m === 'USD' ? ' en dólares' : '') + '</span><span class="r total">' + fmt(x.total, m) + '</span>' +
          (!c.aprobado ? '<span class="nota">Más IVA ' + DB.config.iva + '% si se factura: se define cuando el cliente aprueba.</span>' : c.comp === 'sin' ? '<span class="nota">Sin factura.</span>' : '') + '</div>';
      })) : '<p class="suave">Los importes no se muestran en tu perfil.</p>';
      if (conPlata && (k.mon.ARS.directo || U.directo)) cuerpo += '<p class="tenue">Aparte, el cliente le paga directo al proveedor ' + esc(doble({ ARS: k.mon.ARS.directo, USD: U.directo })) + ': no pasa por Momo ni suma honorarios.</p>';
    } else {
      const pc = (c.pres && DB.presupuestos.find((x) => x.id === c.pres)) || M.presAprobado(c.obra); const nro = (it) => M.rubro(it.rubro).num + '.' + ((pc ? pc.items.filter((y) => y.rubro === it.rubro).findIndex((y) => y.id === it.id) : 0) + 1);
      const fila = (l) => '<tr><td>' + esc(nro(l.item)) + ' ' + esc(l.item.desc) + monTag(l.item.mon) + '</td><td class="num">' + pct(M.acumAnterior(c.obra, l.item.id, c.num)) + '</td><td class="num">' + pct(l.pct) + '</td><td class="num">' + pct(M.acumAnterior(c.obra, l.item.id, c.num) + l.pct) + '</td>' + (conPlata ? '<td class="num">' + fmt(l.imp, l.item.mon) + '</td>' : '') + '</tr>';
      const cab = '<thead><tr><th>Ítem</th><th class="num">Anterior</th><th class="num">Este mes</th><th class="num">Acumulado</th>' + (conPlata ? '<th class="num">Importe</th>' : '') + '</tr></thead>';
      const lin = k.lineas.filter((l) => !l.directo), dir = k.lineas.filter((l) => l.directo);
      cuerpo = lin.length ? '<table>' + cab + '<tbody>' + lin.map(fila).join('') + '</tbody></table>' : '<p class="suave">Sin avance de obra este mes.</p>';
      if (conPlata) cuerpo += '<div class="sp"></div>' + bloquesTotales(mons.map((m) => { const x = k.mon[m]; if (!x.basico) return ''; return '<div class="desglose"><span>Avance del mes</span><span class="r">' + fmt(x.basico, m) + '</span><span>Honorarios ' + k.hon + '%</span><span class="r">' + fmt(x.hon, m) + '</span><span class="sep"></span><span class="total">Certificado del mes' + (m === 'USD' ? ' en dólares' : '') + '</span><span class="r total">' + fmt(x.cert, m) + '</span></div>'; }));
      if (dir.length) cuerpo += '<div class="sp"></div><p><b>Pagos directos del cliente</b><br><span class="tenue">El cliente le paga directo al proveedor. Se certifica el avance para llevar la cuenta de la obra, pero no suma honorarios ni lo cobra Momo.</span></p><table>' + cab + '<tbody>' + dir.map(fila).join('') + '</tbody></table>';
    }
    const titulo = { cert: 'Certificado', ed: 'Economías y demasías', cac: 'Ajuste CAC', op: 'Orden de pago' }[doc] || 'Certificado';
    return '<div class="doc imprimible">' + docCab(c, titulo) + cuerpo + '</div>';
  }
  function verCert(id) {
    const c = M.cert(id); const o = M.obra(c.obra); const cli = M.cliente(o.cliente); const conPlata = puede('plata'); const doc = UI.certDoc || 'cert';
    const apr = M.certAprobado(c); const cargo = apr ? M.cargo(c.id) : null; const e = cargo ? M.estadoCargo(cargo) : null;
    const estado = c.estado === 'anulado' ? 'Anulado' : !apr ? (c.enviado ? 'Enviado el ' + fFecha(c.enviado.ts.slice(0, 10)) + ', falta la aprobación del cliente' : 'Emitido, falta mandarlo al cliente') : (conPlata ? e.estado + (puede('sin') ? ' · ' + ctaNombre(M.ctaDe(cargo)) : '') : 'Aprobado por el cliente');
    const tabs = '<div class="segmentado tabs-doc no-print" role="group" aria-label="Documentos del certificado">' + DOCS_CERT.map(([k2, t]) => '<button type="button" data-accion="cert-doc" data-id="' + c.id + '" data-doc="' + k2 + '" aria-pressed="' + (doc === k2) + '">' + t + '</button>').join('') + '</div>';
    let acc = '';
    if (!apr && c.estado === 'emitido' && puede('emitir')) {
      const k = M.calcCert(c); const asunto = certNombre(c) + ' · ' + o.nombre;
      const cuerpoMail = 'Hola, te mandamos el ' + certNombre(c) + ' de ' + o.nombre + ' con sus 4 documentos: certificado, economías y demasías, ajuste CAC y orden de pago.\n\nTotal de la orden de pago: ' + doble({ ARS: k.mon.ARS.subtotal, USD: k.mon.USD.subtotal }) + ', más IVA si corresponde.\n\nCuando lo apruebes, emitimos la factura.\n\nMomo';
      acc = '<a class="btn" href="' + esc('mailto:' + (cli.mail || '') + '?subject=' + encodeURIComponent(asunto) + '&body=' + encodeURIComponent(cuerpoMail)) + '" data-accion="enviar-cert" data-id="' + c.id + '">' + ic('paper-plane-tilt') + (c.enviado ? 'Reenviar al cliente' : 'Enviar al cliente') + '</a><button type="button" class="btn primary" data-accion="aprobar-cert" data-id="' + c.id + '">' + ic('seal-check') + 'Aprobado por el cliente</button>';
    }
    const cobros = apr ? M.cobrosDe(c.id).map((cb) => '<tr class="' + (M.cobroVale(cb) ? '' : 'anulado') + '"><td>' + '<span class="nw">' + punto((M.ctaCte(c.obra, M.ctaDe(cargo)).cargos.find((y) => y.id === c.id) || {}).color || 0) + fFecha(cb.fecha) + '</span>' + '</td><td>' + esc(medioTxt(cb)) + '</td><td class="num">' + fmt(cb.importe, cb.mon) + '</td></tr>').join('') : '';
    abrirDrawer('<div class="d-h"><div><h2>' + certNombre(c) + '</h2><div class="sub">' + esc(o.nombre) + ' · ' + esc(estado) + '</div></div><div class="der no-print"><button class="btn sm" data-accion="imprimir">' + ic('printer') + 'Imprimir</button><button class="btn sm icon ghost" data-accion="cerrar-drawer" aria-label="Cerrar">' + ic('x') + '</button></div></div><div class="d-b">' +
      (acc ? '<div class="aviso info no-print">' + ic('paper-plane-tilt') + '<div>Al cliente se le mandan los 4 documentos antes de la factura. Cuando lo aprueba, se factura y entra a la cuenta A, o entra sin factura a la cuenta B.</div></div><div class="toolbar no-print"><div class="filtros"></div><div class="acciones">' + acc + '</div></div>' : '') +
      tabs + docCert(c, conPlata, doc) +
      '<div class="toolbar no-print"><div class="filtros"></div><div class="acciones">' + btnDrive(carpetaObra(o) + ' / Certificados / ' + certNombre(c) + ' (4 documentos en PDF)') + '</div></div>' +
      (apr && conPlata ? '<div class="d-sec no-print"><h3>Cobros de este certificado</h3>' + (cobros ? '<div class="tabla-wrap"><table><tbody>' + cobros + '</tbody></table></div>' : '<p class="suave m0">Todavía sin cobros.</p>') + '<p class="suave">Debe: <b>' + doble({ ARS: Math.max(0, e.saldo.ARS), USD: Math.max(0, e.saldo.USD) }) + '</b></p></div>' : '') +
      (puede('aprobar') && c.estado === 'emitido' ? '<div class="toolbar no-print"><div class="acciones"><button class="btn peligro" data-accion="anular-cert" data-id="' + c.id + '">' + ic('prohibit') + 'Anular certificado</button></div></div>' : '') +
      '<p class="tenue no-print">Emitido el ' + fFecha((c.emitido || c.creado).ts.slice(0, 10)) + ' por ' + esc((M.usuario((c.emitido || c.creado).por) || {}).nombre) + (c.enviado ? '. Enviado el ' + fFecha(c.enviado.ts.slice(0, 10)) : '') + (c.aprobado ? '. Aprobado por el cliente el ' + fFecha(c.aprobado.ts.slice(0, 10)) + ' (lo registró ' + esc((M.usuario(c.aprobado.por) || {}).nombre || '') + ')' : '') + '.</p></div>');
  }

  /* ---------- editor de certificado ---------- */
  function vCertEditor(o, cid) {
    const ap = M.presAprobado(o.id);
    if (!ap) { location.hash = '#/obra/' + o.id + '/certificados'; return ''; }
    if (!UI.certDraft || UI.certDraft.obra !== o.id || (UI.certDraft.id || 'nuevo') !== cid) {
      const existente = cid !== 'nuevo' ? M.cert(cid) : M.borradorDe(o.id);
      if (existente && existente.estado === 'borrador') UI.certDraft = JSON.parse(JSON.stringify(existente));
      else if (existente && existente.estado === 'emitido') { location.hash = '#/obra/' + o.id + '/certificados'; return ''; }
      else { const n = M.certsDe(o.id).reduce((m, c) => Math.max(m, c.num), 0) + 1; UI.certDraft = { id: null, obra: o.id, num: n, fecha: hoy(), mesCAC: M.mesAnterior(hoy()), avances: {}, ed: [], estado: 'borrador' }; }
    }
    const d = UI.certDraft;
    migas([['Obras', '#/obras'], [o.nombre, '#/obra/' + o.id], ['Certificado N° ' + d.num, '']]);
    const verPlata = puede('plata');
    const porRubro = DB.rubros.map((r) => ({ r, items: ap.items.filter((i) => i.rubro === r.id) })).filter((x) => x.items.length && (UI.verCompletos || x.items.some((i) => M.acumAnterior(o.id, i.id, d.num) < 100)));
    let filas = ''; const completos = ap.items.filter((i) => M.acumAnterior(o.id, i.id, d.num) >= 100).length;
    porRubro.forEach((x) => {
      filas += '<tr class="rubro"><td colspan="' + (verPlata ? 6 : 4) + '"><span class="nro">' + esc(x.r.num) + '</span>' + esc(x.r.nombre) + '</td></tr>';
      x.items.forEach((i) => {
        const ant = M.acumAnterior(o.id, i.id, d.num); const v = Number(d.avances[i.id]) || 0; const lleno = ant >= 100;
        if (lleno && !UI.verCompletos) return;
        filas += '<tr data-fila="' + i.id + '"><td class="wrap">' + esc(i.desc) + monTag(i.mon) + (i.directo ? ' ' + badge('Lo paga el cliente directo', 'b-info') : '') + '<span class="sec">' + fmtInput(i.cant) + ' ' + esc(i.unidad) + '</span></td>' + (verPlata ? '<td class="num">' + fmt(i.cant * i.venta, i.mon) + '</td>' : '') +
          '<td class="num">' + pct(ant) + '</td><td class="num celda-in"><input class="input pct-in" data-pct="' + i.id + '" inputmode="decimal" value="' + (v ? fmtInput(v) : '') + '" placeholder="' + (lleno ? 'Completo' : '0') + '"' + (lleno ? ' disabled' : '') + ' aria-label="Avance de este mes, ' + esc(i.desc) + '"></td>' +
          '<td class="num" data-acum="' + i.id + '">' + barraAcum(ant, v) + '</td>' + (verPlata ? '<td class="num" data-imp="' + i.id + '">' + (v ? fmt(i.cant * i.venta * v / 100, i.mon) : '<span class="tenue">-</span>') + '</td>' : '') + '</tr>';
      });
    });
    const meses = Array.from(new Set(DB.indicesCAC.map((x) => x.mes).concat([M.mesAnterior(hoy()), hoy().slice(0, 7)]))).sort().reverse();
    const mesesOpt = meses.map((m) => [m, M.mesTxt(m) + (M.indice(m) ? '' : ' (sin índice cargado)')]);
    return '<div class="encabezado"><div><h1>Certificado N° ' + d.num + '</h1><p>' + esc(o.nombre) + ' · cargá el avance de este mes por ítem. El acumulado y la liquidación se calculan solos.</p></div><div class="acciones"><a class="btn" href="#/obra/' + o.id + '/certificados">Volver</a></div></div>' +
      '<div class="cert-layout"><div class="pila">' +
      '<div class="card"><div class="card-h"><h2>Datos</h2></div><div class="card-b"><div class="fila-3"><div class="campo"><label for="ce-fecha">Fecha del certificado</label><input class="input" type="date" id="ce-fecha" value="' + esc(d.fecha) + '"></div><div class="campo"><label for="ce-mes">Índice CAC a aplicar</label><select class="input" id="ce-mes">' + opciones(mesesOpt, d.mesCAC) + '</select><span class="ayuda">Por defecto, el del mes anterior.</span></div><div class="campo"><span class="lbl">Condiciones de la obra</span><span class="suave">Honorarios ' + (M.honDe(ap) == null ? 'sin definir' : M.honDe(ap) + '%') + ' · CAC ' + o.splitMO + '/' + (100 - o.splitMO) + ' · anticipo ' + (o.anticipo.fecha ? o.anticipo.pct + '%' : 'no') + '</span></div></div></div></div>' +
      '<div class="card"><div class="card-h"><h2>Avance del mes</h2><span class="sub">No deja pasar del 100% acumulado</span>' + (completos ? '<div class="der"><button class="btn sm ghost" data-accion="ver-completos">' + (UI.verCompletos ? 'Ocultar' : 'Mostrar') + ' ' + completos + ' ítems ya completos</button></div>' : '') + '</div><div class="sp"></div><div class="tabla-wrap"><table><thead><tr><th>Ítem</th>' + (verPlata ? '<th class="num">Total ítem</th>' : '') + '<th class="num">Anterior</th><th class="num">Este mes %</th><th class="num">Acumulado</th>' + (verPlata ? '<th class="num">Importe</th>' : '') + '</tr></thead><tbody>' + filas + '</tbody></table></div></div>' +
      '<div class="card" id="ce-ed">' + edHtml(d) + '</div>' +
      '</div><aside class="cert-panel" id="ce-panel">' + panelCert(d) + '</aside></div><div class="ce-barra" id="ce-barra">' + barraCert(d) + '</div>';
  }
  function barraAcum(ant, v) { const t = ant + v; return '<div class="avance"><div class="barra doble" data-w="' + Math.min(100, t) + '" data-w2="' + Math.min(100, ant) + '"></div><span class="p">' + (t > 100.0001 ? '<b class="tenue">' + Math.round(t) + '%</b>' : Math.round(t) + '%') + '</span></div>'; }
  function edHtml(d) {
    const pend = M.aDefinirDe(d.obra).filter((a) => !M.aDefinirCert(a.id) && !d.ed.some((e) => e.origen === a.id));
    const pendientes = pend.length ? '<div class="a-definir"><span>A definir con el cliente:</span>' + pend.map((a) => '<button type="button" class="chip" data-accion="pasar-demasia" data-id="' + a.id + '">' + ic('plus') + esc(a.desc) + '</button>').join('') + '</div>' : '';
    const provs = DB.proveedores.filter((p) => !p.archivado).map((p) => [p.id, p.razon]);
    const filas = d.ed.map((e, k) => {
      if (e.ok !== false) return '<div class="ed-ok" data-ed="' + k + '">' + badge(e.tipo === 'demasia' ? 'Demasía' : 'Economía', e.tipo === 'demasia' ? 'b-info' : 'b-ink') + '<div class="ed-txt"><b>' + esc(e.desc) + '</b><span class="sec">' + fmtInput(e.cant) + ' × ' + esc(fmt(e.precio, e.mon)) + ' (mano de obra ' + esc(fmt(e.mo, e.mon)) + ' + materiales ' + esc(fmt(e.mat, e.mon)) + ')' + (e.prov && puede('costos') ? ' · ' + esc((M.prov(e.prov) || {}).razon || '') : '') + '</span></div><b class="ed-imp">' + (e.tipo === 'demasia' ? '' : '-') + esc(fmt(e.precio * e.cant, e.mon)) + '</b><div class="acc-fila"><button type="button" class="btn sm ghost" data-accion="editar-ed" data-i="' + k + '">' + ic('pencil-simple') + 'Editar</button><button type="button" class="btn sm icon ghost" data-accion="quitar-ed" data-i="' + k + '" aria-label="Quitar renglón">' + ic('trash') + '</button></div></div>';
      return '<div class="ed-fila editando" data-ed="' + k + '"><div class="campo"><label>Tipo</label><select class="input" data-edc="tipo">' + opciones([['demasia', 'Demasía'], ['economia', 'Economía']], e.tipo) + '</select></div><div class="campo ed-desc"><label>Descripción</label><input class="input" data-edc="desc" value="' + esc(e.desc) + '" placeholder="Qué se agregó o qué no se hizo"></div><div class="campo"><label>Cant.</label><input class="input der" data-edc="cant" inputmode="decimal" value="' + fmtInput(e.cant) + '"></div><div class="campo"><label>Mano de obra</label><input class="input der" data-edc="mo" inputmode="decimal" value="' + fmtInput(e.mo) + '"></div><div class="campo"><label>Materiales</label><input class="input der" data-edc="mat" inputmode="decimal" value="' + fmtInput(e.mat) + '"></div>' +
        (puede('costos') ? '<div class="campo"><label>Costo Momo</label><input class="input der" data-edc="costo" inputmode="decimal" value="' + fmtInput(e.costo) + '"></div><div class="campo"><label>Proveedor</label><select class="input" data-edc="prov">' + opciones(provs, e.prov, 'Sin proveedor') + '</select></div>' : '<div></div><div></div>') +
        '<button class="btn icon ghost" data-accion="quitar-ed" data-i="' + k + '" aria-label="Quitar renglón">' + ic('x') + '</button><div class="ed-pie"><span class="ed-total" data-edtot="' + k + '">Precio unitario al cliente: <b>' + esc(fmt(e.precio, e.mon)) + '</b> · total ' + esc(fmt(e.precio * e.cant, e.mon)) + '</span><button type="button" class="btn sm primary" data-accion="guardar-ed" data-i="' + k + '">' + ic('check') + 'Guardar</button></div></div>';
    }).join('');
    return '<div class="card-h"><h2>Demasías y economías del mes</h2><span class="sub">Mano de obra y materiales por separado, como en la planilla. Cada renglón se confirma con Guardar.</span><div class="der"><button class="btn sm" data-accion="agregar-ed">' + ic('plus') + 'Agregar</button></div></div><div class="card-b">' + pendientes + (filas || '<p class="suave m0">Sin demasías ni economías este mes.</p>') + '</div>';
  }
  function panelCert(d) {
    const o = M.obra(d.obra); const k = M.calcCert(d); const err = M.erroresCert(d);
    let h = '<div class="card"><div class="card-h"><h2>Orden de pago al cliente</h2></div><div class="card-b">';
    if (k.cac.falta) h += '<div class="aviso bad">' + ic('warning') + '<div>No hay índice CAC cargado para ' + esc(M.mesTxt(d.mesCAC)) + '. Elegí otro mes o cargalo en Configuración. Sin índice no se emite (la planilla daba -100%).</div></div>';
    if (puede('plata')) {
      ['ARS', 'USD'].forEach((m) => {
        const x = k.mon[m]; if (!x.basico && !x.dem && !x.eco && m === 'USD') return;
        h += '<div class="desglose"><span>Avance del mes</span><span class="r">' + fmt(x.basico, m) + '</span><span>Honorarios ' + k.hon + '%</span><span class="r">' + fmt(x.hon, m) + '</span>' + (x.dem || x.eco ? '<span>Demasías − economías</span><span class="r">' + fmt(x.dem - x.eco, m) + '</span><span>Honorarios s/ demasías</span><span class="r">' + fmt(x.honED, m) + '</span>' : '') + (m === 'ARS' ? '<span>Ajuste CAC' + (k.anticipoPct ? ' (sin lo anticipado)' : '') + '</span><span class="r">' + (k.cac.falta ? '<span class="tenue">falta índice</span>' : fmt(x.cac)) + '</span>' : '') + (x.anticipo ? '<span class="menos">Anticipo ' + pct(k.anticipoPct) + '</span><span class="r menos">-' + fmt(x.anticipo, m) + '</span>' : '') + '<span class="sep"></span><span class="total">Neto ' + (m === 'USD' ? 'USD' : 'pesos') + '</span><span class="r total">' + fmt(x.subtotal, m) + '</span><span class="nota">Más IVA si se factura.' + (x.directo ? ' Aparte, ' + esc(fmt(x.directo, m)) + ' que el cliente paga directo (no suma honorarios).' : '') + '</span></div>' + (m === 'ARS' && (k.mon.USD.basico || k.mon.USD.dem) ? '<div class="sp"></div>' : '');
      });
    } else h += '<p class="suave m0">Cargás el avance y lo emite Administración o un socio. Los importes no se muestran en tu perfil.</p>';
    h += '</div>';
    if (err.length) h += '<div class="card-b"><div class="aviso warn">' + ic('info') + '<div>Para emitir falta: ' + err.map(esc).join('; ') + '.</div></div></div>';
    h += '<div class="m-f"><button class="btn" data-accion="guardar-cert">' + ic('floppy-disk') + 'Guardar borrador</button>' + (puede('emitir') ? '<button class="btn primary" data-accion="emitir-cert"' + (err.length ? ' disabled' : '') + '>' + ic('seal-check') + 'Emitir</button>' : '') + '</div></div>';
    if (puede('emitir')) h += '<p class="tenue">Al emitir se arman los 4 documentos para mandarle al cliente. Entra a su cuenta cuando lo aprueba.</p>';
    return h;
  }
  function barraCert(d) {
    const k = M.calcCert(d); const err = M.erroresCert(d);
    return '<div class="cb-txt"><span>' + (puede('plata') ? 'Neto del certificado' : 'Certificado N° ' + d.num) + '</span><b>' + (puede('plata') ? esc(doble({ ARS: k.mon.ARS.subtotal, USD: k.mon.USD.subtotal })) : (err.length ? 'Falta completar' : 'Listo para revisar')) + '</b></div><button class="btn icon" data-accion="guardar-cert" aria-label="Guardar borrador">' + ic('floppy-disk') + '</button>' + (puede('emitir') ? '<button class="btn primary" data-accion="emitir-cert"' + (err.length ? ' disabled' : '') + '>' + ic('seal-check') + 'Emitir</button>' : '');
  }
  function refrescarCert() {
    const d = UI.certDraft; if (!d) return;
    setHTML($('#ce-panel'), panelCert(d));
    const cb = $('#ce-barra'); if (cb) setHTML(cb, barraCert(d));
    const ap = M.presAprobado(d.obra);
    ap.items.forEach((i) => {
      const v = Number(d.avances[i.id]) || 0; const ant = M.acumAnterior(d.obra, i.id, d.num);
      const a = $('[data-acum="' + i.id + '"]'); if (a) setHTML(a, barraAcum(ant, v));
      const im = $('[data-imp="' + i.id + '"]'); if (im) setHTML(im, v ? esc(fmt(i.cant * i.venta * v / 100, i.mon)) : '<span class="tenue">-</span>');
      const inp = $('[data-pct="' + i.id + '"]'); if (inp) inp.classList.toggle('invalido', ant + v > 100.0001 || v < 0);
    });
    despuesDePintar();
  }
  function persistirCert(estado) {
    const d = UI.certDraft; const o = M.obra(d.obra);
    const datos = { obra: d.obra, num: d.num, fecha: d.fecha, mesCAC: d.mesCAC, avances: Object.fromEntries(Object.entries(d.avances).filter(([, v]) => Number(v) > 0)), ed: d.ed.map((e) => Object.assign({}, e)), estado };
    let c = d.id ? M.cert(d.id) : null;
    if (c) Object.assign(c, datos); else { c = Object.assign({ id: nid('ce'), creado: creado() }, datos); DB.certificados.push(c); }
    if (estado === 'emitido') { const pa = M.presAprobado(c.obra); if (pa) { c.pres = pa.id; c.honPct = M.honCalc(pa); } c.emitido = creado(); log('Emitió el certificado N° ' + c.num + ' con sus 4 documentos', o.id); }
    else log('Guardó el certificado N° ' + c.num + ' en borrador', o.id);
    guardar(); UI.certDraft = null; return c;
  }

  /* ---------- proveedores de la obra ---------- */
  function tProveedores(o) {
    const lista = M.provDeObra(o.id);
    const filas = lista.map((f) => { const p = M.prov(f.prov); return '<tr class="clic" data-accion="ver-ficha" data-obra="' + o.id + '" data-prov="' + f.prov + '"><td><b>' + esc(p.razon) + '</b>' + (p.interno ? ' <span class="badge">Propio</span>' : '') + '<span class="sec">' + esc(p.rubros.map((r) => M.rubro(r).nombre).join(', ')) + '</span></td><td class="num">' + doble(f.pactado) + '</td><td class="num">' + doble(f.devengado) + '</td><td class="num">' + (p.interno ? '<span class="tenue">Propio</span>' : (() => { const fa = M.facturadoProv(o.id, f.prov); return fa > f.devengado.ARS + 0.5 && fa > 0 ? '<span class="badge b-warn" title="Facturó más de lo certificado">' + fmt(fa) + '</span>' : fa ? fmt(fa) : '<span class="tenue">Sin facturas</span>'; })()) + '</td><td class="num">' + doble(f.pagado) + '</td><td class="num"><b>' + (f.aPagar.ARS > 0.5 || f.aPagar.USD > 0.5 ? doble({ ARS: Math.max(0, f.aPagar.ARS), USD: Math.max(0, f.aPagar.USD) }) : (f.aPagar.ARS < -0.5 || f.aPagar.USD < -0.5 ? '<span class="badge b-info">Adelantado ' + doble({ ARS: -Math.min(0, f.aPagar.ARS), USD: -Math.min(0, f.aPagar.USD) }) + '</span>' : '<span class="tenue">Al día</span>')) + '</b></td><td class="num">' + doble(f.resta) + '</td><td><button class="btn sm" data-accion="nuevo-pago" data-obra="' + o.id + '" data-prov="' + f.prov + '">' + ic('money') + 'Pagar</button></td></tr>'; }).join('');
    const pagos = M.pagosDe(o.id).filter((p) => UI.teso.anulados || !p.anulado).sort((a, b) => b.fecha.localeCompare(a.fecha)).map((p) => filaPago(p, false)).join('');
    return '<div class="aviso info">' + ic('info') + '<div><b>Cómo se lee:</b> lo pactado sale del presupuesto aprobado, más las demasías y los costos sumados. A pagar = certificado − pagado. Tocá un proveedor para ver su ficha, renglón por renglón.</div></div>' +
      '<div class="toolbar"><div class="filtros"></div><div class="acciones"><button class="btn primary" data-accion="sumar-costo" data-obra="' + o.id + '">' + ic('plus') + 'Sumar costo</button></div></div>' +
      '<div class="tabla-wrap"><table><thead><tr><th>Proveedor</th><th class="num">Pactado</th><th class="num">Certificado</th><th class="num">Facturado</th><th class="num">Pagado</th><th class="num">A pagar hoy</th><th class="num">Resta del contrato</th><th></th></tr></thead><tbody>' + (filas || '<tr><td colspan="8">' + vacio('toolbox', 'Asigná proveedores a los ítems del presupuesto.') + '</td></tr>') + '</tbody></table></div>' +
      '<div class="sp"></div><div class="toolbar"><div class="filtros"><b>Pagos de la obra</b></div><div class="acciones"><label class="check"><input type="checkbox" id="f-anulados"' + (UI.teso.anulados ? ' checked' : '') + '>Ver anulados</label></div></div>' +
      (pagos ? '<div class="tabla-wrap"><table><thead><tr><th>Fecha</th><th>Proveedor</th><th>Detalle</th><th>Medio</th><th class="num">Importe</th><th>Cargado por</th><th></th></tr></thead><tbody>' + pagos + '</tbody></table></div>' : '<div class="card">' + vacio('money', 'Sin pagos todavía.') + '</div>');
  }
  /* el bloque de la hoja PROVEEDORES: costos y pagos en orden, con el saldo que va quedando */
  function verFicha(obraId, provId) {
    const pv = M.prov(provId); const o = M.obra(obraId); const f = M.provDeObra(obraId).find((x) => x.prov === provId);
    const tabla = (mon) => {
      const l = M.fichaProv(obraId, provId, mon); if (!l.length) return '';
      return '<div class="tabla-wrap"><table><thead><tr><th>Fecha</th><th>Detalle</th><th class="num">Costo</th><th class="num">Pago</th><th class="num">Saldo' + (mon === 'USD' ? ' USD' : '') + '</th><th></th></tr></thead><tbody>' + l.map((x) => '<tr><td>' + fFecha(x.fecha) + '</td><td class="wrap">' + esc(x.txt) + (x.sub ? '<span class="sec">' + esc(x.sub) + '</span>' : '') + '</td><td class="num">' + (x.costo ? fmt(x.costo, mon) : '') + '</td><td class="num">' + (x.pago ? fmt(x.pago, mon) : '') + '</td><td class="num"><b>' + fmt(x.saldo, mon) + '</b></td><td>' + (x.costoId ? '<button class="btn sm ghost" data-accion="anular-costo" data-id="' + x.costoId + '">Anular</button>' : '') + '</td></tr>').join('') + '</tbody></table></div>';
    };
    abrirDrawer('<div class="d-h"><div><h2>' + esc(pv.razon) + '</h2><div class="sub">' + esc(o.nombre) + '</div></div><div class="der"><button class="btn sm icon ghost" data-accion="cerrar-drawer" aria-label="Cerrar">' + ic('x') + '</button></div></div><div class="d-b"><div class="desglose"><span>Pactado</span><span class="r">' + doble(f.pactado) + '</span><span>Certificado a la fecha</span><span class="r">' + doble(f.devengado) + '</span><span>Pagado</span><span class="r">' + doble(f.pagado) + '</span><span class="sep"></span><span class="total">Resta del contrato</span><span class="r total">' + doble(f.resta) + '</span></div>' + tabla('ARS') + tabla('USD') + '</div>');
  }
  function modalCosto(obraId) {
    const provs = DB.proveedores.filter((p) => !p.archivado).map((p) => [p.id, p.razon]);
    abrirModal(cabModal('Sumar costo') + '<div class="m-b"><p class="suave">Para lo que no estaba en un ítem del presupuesto: un arreglo con un contratista, una compra de materiales para varios rubros.</p><div class="fila-2"><div class="campo"><label for="cs-prov">Proveedor</label><select class="input" id="cs-prov">' + opciones(provs, '', 'Elegí') + '</select></div><div class="campo"><label for="cs-fecha">Fecha</label><input class="input" type="date" id="cs-fecha" value="' + hoy() + '"></div></div><div class="campo"><label for="cs-desc">Qué es</label><input class="input" id="cs-desc" placeholder="Ej.: arreglos en subsuelo"></div><div class="fila-2"><div class="campo"><label for="cs-imp">Importe</label><input class="input der monto" id="cs-imp" inputmode="decimal"></div><div class="campo"><label for="cs-mon">Moneda</label><select class="input" id="cs-mon">' + opciones([['ARS', 'Pesos'], ['USD', 'Dólares']], 'ARS') + '</select></div></div><div class="campo"><label for="cs-obs">Detalle (lo que antes iba en el comentario de la celda)</label><textarea class="input" id="cs-obs" rows="2" placeholder="Ej.: carpeta $ 170.000, demolición $ 220.000"></textarea></div></div><div class="m-f"><button class="btn" data-accion="cerrar-modal">Cancelar</button><button class="btn primary" id="cs-ok">Sumar costo</button></div>', (m) => {
      $('#cs-ok', m).addEventListener('click', () => {
        const err = []; const prov = val(m, '#cs-prov'), desc = val(m, '#cs-desc'), importe = num(m, '#cs-imp');
        if (!prov) err.push('proveedor'); if (!desc) err.push('qué es'); if (!(importe > 0)) err.push('importe'); if (!mostrarErrores(m, err)) return;
        DB.costosObra.push({ id: nid('cs'), obra: obraId, prov, fecha: val(m, '#cs-fecha'), desc, importe, mon: val(m, '#cs-mon'), obs: val(m, '#cs-obs'), creado: creado() });
        log('Sumó ' + fmt(importe, val(m, '#cs-mon')) + ' a ' + M.prov(prov).razon + ': ' + desc, obraId); guardar(); cerrarModal(); render(); toast('Costo sumado al proveedor y a la obra.');
      });
    });
  }
  const medioTxt = (x) => { const ch = x.cheque ? M.cheque(x.cheque) : null; const b = { transferencia: 'Transferencia', efectivo: 'Efectivo', cheque: 'Cheque', echeq: 'E-cheq', 'cheque-propio': 'Cheque propio', 'cheque-tercero': 'Endoso de cheque' }[x.medio] || x.medio; return b + (ch ? ' ' + ch.banco + ' N° ' + ch.numero + (ch.estado === 'rechazado' ? ' (rechazado)' : '') : x.banco ? ' ' + x.banco : ''); };
  function filaPago(p, conObra) {
    return '<tr class="' + (p.anulado ? 'anulado' : '') + '"><td>' + fFecha(p.fecha) + '</td>' + (conObra ? '<td>' + esc(M.obra(p.obra).nombre) + '</td>' : '') + '<td>' + esc(M.prov(p.prov).razon) + '</td><td class="trunc">' + esc(p.detalle || '') + '</td><td>' + esc(medioTxt(p)) + '</td><td class="num"><b>' + fmt(p.importe, p.mon) + '</b></td><td>' + persona(p.creado.por) + '<span class="sec">' + fFecha(p.creado.ts.slice(0, 10)) + '</span></td><td><div class="acc-fila">' + (p.anulado ? '<span class="badge">Anulado</span>' : '<button class="btn sm ghost" data-accion="ver-recibo" data-id="' + p.id + '">' + ic('receipt') + 'Recibo</button><button class="btn sm ghost" data-accion="anular-pago" data-id="' + p.id + '">Anular</button>') + '</div></td></tr>';
  }
  function verRecibo(id) {
    const p = DB.pagos.find((x) => x.id === id); const o = M.obra(p.obra); const pv = M.prov(p.prov);
    const f = M.provDeObra(o.id).find((x) => x.prov === p.prov);
    abrirDrawer('<div class="d-h"><div><h2>Orden de pago</h2><div class="sub">' + esc(pv.razon) + ' · ' + esc(o.nombre) + '</div></div><div class="der no-print">' + btnDrive(carpetaObra(o) + ' / Pagos a proveedores / ' + pv.razon + ' ' + p.fecha + '.pdf', 'Drive') + '<button class="btn sm" data-accion="imprimir">' + ic('printer') + 'Imprimir</button><button class="btn sm icon ghost" data-accion="cerrar-drawer" aria-label="Cerrar">' + ic('x') + '</button></div></div><div class="d-b"><div class="doc imprimible"><div class="doc-cab"><img class="logo" src="' + esc($('.brand .logo').getAttribute('src')) + '" alt="MOMO"><div><h3>Orden de pago N° ' + esc(p.id.replace(/\D/g, '').padStart(5, '0')) + '</h3><div class="s">' + esc(pv.razon) + (pv.cuit ? ' · CUIT ' + cuitFmt(pv.cuit) : '') + '</div><div class="s">' + esc(o.nombre) + ' · ' + esc(o.dir) + '</div></div><div class="der">' + fLarga(p.fecha) + '<br>Obra ' + o.num + '</div></div>' +
      '<dl class="kv"><dt>Concepto</dt><dd>' + esc(p.detalle || 'Pago a cuenta') + '</dd><dt>Medio</dt><dd>' + esc(medioTxt(p)) + '</dd>' + (pv.cbu ? '<dt>CBU</dt><dd class="mono">' + esc(pv.cbu) + '</dd>' : '') + '<dt>Importe</dt><dd><b>' + fmt(p.importe, p.mon) + '</b></dd></dl>' +
      (f ? '<div class="sp"></div><div class="desglose"><span>Pactado en la obra</span><span class="r">' + fmt(f.pactado[p.mon], p.mon) + '</span><span>Certificado a la fecha</span><span class="r">' + fmt(f.devengado[p.mon], p.mon) + '</span><span>Pagado (incluye este pago)</span><span class="r">' + fmt(f.pagado[p.mon], p.mon) + '</span><span class="sep"></span><span class="total">Resta del contrato</span><span class="r total">' + fmt(f.resta[p.mon], p.mon) + '</span></div>' : '') +
      '<div class="firmas"><span>Autorizó</span><span>Recibí conforme</span></div></div>' + (p.anulado ? '<div class="aviso bad">' + ic('prohibit') + '<div>Pago anulado.</div></div>' : '') + '</div>');
  }
  /* cuenta corriente del cliente: A = con factura, B = sin factura (solo quien puede ver lo sin factura).
     La deuda figura siempre: total de lo aprobado menos los pagos. Cada comprobante y sus pagos parciales llevan el mismo color */
  function tCuenta(o) {
    const verSin = puede('sin'); const cta = verSin && UI.cta === 'B' ? 'B' : 'A';
    const cc = M.ctaCte(o.id, cta); const debe = M.porCobrarCta(o.id, cta);
    const seg = verSin ? '<div class="segmentado" role="group" aria-label="Cuenta">' + ['A', 'B'].map((k) => { const s = M.porCobrarCta(o.id, k); return '<button type="button" data-accion="f-cta" data-v="' + k + '" aria-pressed="' + (cta === k) + '">' + ctaNombre(k) + (s.ARS > 0.5 || s.USD > 0.5 ? '<span class="cuenta">debe ' + esc(doble(s, fmtM)) + '</span>' : '') + '</button>'; }).join('') + '</div>' : '';
    const filas = cc.cargos.map((c) => { const e = M.estadoCargo(c); const sal = { ARS: Math.max(0, e.saldo.ARS), USD: Math.max(0, e.saldo.USD) }; return '<tr class="clic" ' + (c.tipo === 'certificado' ? 'data-accion="ver-cert" data-id="' + c.id + '"' : '') + '><td>' + punto(c.color) + '<b>' + esc(c.nombre) + '</b><span class="sec">' + (c.tipo === 'certificado' ? 'Aprobado el ' : 'Emitido el ') + fFecha(c.fecha) + '</span></td><td>' + (c.comp === 'sin' ? badge('Sin factura', 'b-ink') : esc(compTxt(c.comp))) + '</td><td class="num">' + doble(c.importes) + '</td><td class="num">' + doble(e.cobrado) + '</td><td class="num"><b>' + (e.estado === 'Cobrado' ? '-' : doble(sal)) + '</b></td><td>' + badge(e.estado, ESTADO_CARGO[e.estado]) + '</td><td>' + (e.estado !== 'Cobrado' ? '<button type="button" class="btn sm" data-accion="nuevo-cobro" data-obra="' + o.id + '" data-cargo="' + c.id + '">Cobrar</button>' : '') + '</td></tr>'; }).join('');
    const movs = (mon) => {
      const f = cc.filas.filter((y) => y.mon === mon); if (!f.length) return '';
      const dos = cc.filas.some((y) => y.mon === 'USD') && cc.filas.some((y) => y.mon === 'ARS');
      return '<div class="sp"></div>' + (dos ? '<div class="seccion-h"><h2>' + (mon === 'USD' ? 'Movimientos en dólares' : 'Movimientos en pesos') + '</h2></div>' : '') + '<div class="tabla-wrap"><table class="tabla-libro"><thead><tr><th>Fecha</th><th>Movimiento</th><th class="num">Debe</th><th class="num">Pagos</th><th class="num">Saldo ' + (mon === 'USD' ? 'USD' : '$') + '</th></tr></thead><tbody>' + f.map((y) => '<tr class="' + (y.cobro && !M.cobroVale(y.cobro) ? 'anulado' : '') + '"><td>' + '<span class="nw">' + punto(y.cargo.color) + fFecha(y.fecha) + '</span>' + '</td><td>' + (y.tipo === 'cargo' ? '<b>' + esc(y.cargo.nombre) + '</b> · ' + esc(compTxt(y.cargo.comp)) : 'Pago ' + esc(medioTxt(y.cobro)) + ' <span class="tenue">· a cuenta de ' + esc(y.cargo.nombre) + '</span>' + (y.cobro.anulado ? ' ' + badge('Anulado') : '')) + '</td><td class="num">' + (y.debe ? fmt(y.debe, mon) : '') + '</td><td class="num">' + (y.haber || (y.cobro && y.cobro.importe) ? fmt(y.cobro ? y.cobro.importe : y.haber, mon) : '') + '</td><td class="num"><b>' + fmt(y.saldo, mon) + '</b></td></tr>').join('') + '</tbody></table></div>';
    };
    return '<div class="toolbar"><div class="filtros">' + seg + '</div><div class="acciones">' + btnDrive(carpetaObra(o) + ' / ' + ctaNombre(cta) + '.xlsx') + '<button type="button" class="btn" data-accion="excel-cta" data-obra="' + o.id + '" data-cta="' + cta + '">' + ic('microsoft-excel-logo') + 'Excel</button><button class="btn primary" data-accion="nuevo-cobro" data-obra="' + o.id + '" data-cta="' + cta + '">' + ic('hand-coins') + 'Registrar cobro</button></div></div>' +
      '<div class="resumen-grid">' + cifraH('Total de la cuenta', esc(doble(cc.total)), cc.cargos.length + (cc.cargos.length === 1 ? ' comprobante aprobado' : ' comprobantes aprobados')) + cifraH('Pagos recibidos', esc(doble(cc.cobrado)), 'Parciales y totales') + cifraH('Debe', esc(doble(debe)), 'Total menos pagos') + '</div>' +
      (cta === 'B' ? '<p class="tenue">Cuenta B: lo que el cliente aprobó sin factura. La deuda figura igual hasta que se cobre.</p>' : '') +
      '<div class="tabla-wrap"><table><thead><tr><th>Comprobante</th><th>Tipo</th><th class="num">Total</th><th class="num">Pagado</th><th class="num">Debe</th><th>Estado</th><th></th></tr></thead><tbody>' + (filas || '<tr><td colspan="7">' + vacio('receipt', cta === 'B' ? 'Sin comprobantes sin factura.' : 'Sin comprobantes todavía. Los certificados entran cuando el cliente los aprueba.') + '</td></tr>') + '</tbody></table></div>' +
      (cc.cargos.length ? '<p class="tenue">Cada comprobante tiene un color, y sus pagos parciales el mismo: así se ve qué pago corresponde a qué certificado.</p>' : '') + movs('ARS') + movs('USD');
  }

  /* ---------- documentos de la obra ---------- */
  function tDocs(o) {
    const docs = DB.documentos.filter((d) => d.obra === o.id).sort((a, b) => b.fecha.localeCompare(a.fecha));
    const icono = { Plano: 'blueprint', Imagen: 'image', Trámite: 'stamp', 'Fotos de obra': 'images', Documento: 'file-text' };
    return '<div class="toolbar"><div class="filtros"><span class="suave">Planos, fotos de avance, trámites y documentación interna de la obra, en un solo lugar.</span></div><div class="acciones">' + btnDrive(carpetaObra(o) + ' / Documentos', 'Copiar a Drive') + '<button class="btn primary" data-accion="subir-doc" data-obra="' + o.id + '">' + ic('upload-simple') + 'Subir archivo</button></div></div>' +
      (docs.length ? '<div class="tabla-wrap"><table><thead><tr><th>Archivo</th><th>Tipo</th><th>Subido por</th><th>Fecha</th></tr></thead><tbody>' + docs.map((d) => '<tr><td>' + ic(icono[d.tipo] || 'file') + ' ' + esc(d.nombre) + '</td><td>' + esc(d.tipo) + '</td><td>' + persona(d.por) + '</td><td>' + fFecha(d.fecha) + '</td></tr>').join('') + '</tbody></table></div>' : '<div class="card">' + vacio('files', 'Sin documentos todavía.') + '</div>');
  }

  /* ================= TAREAS ================= */
  const COLS = [['pendiente', 'Pendiente'], ['curso', 'En curso'], ['revision', 'En revisión'], ['hecha', 'Hecha']];
  function kanban(lista) {
    return '<div class="kanban">' + COLS.map(([k, t], ci) => {
      const items = lista.filter((x) => x.col === k).sort((a, b) => (a.vence || '9').localeCompare(b.vence || '9'));
      return '<section class="k-col" data-col="' + k + '"><h3>' + t + '<span class="n">' + items.length + '</span></h3>' + items.map((x) => {
        const d = x.vence ? M.dias(x.vence) : null; const mal = d != null && d < 0 && k !== 'hecha';
        return '<article class="k-card" draggable="true" data-tarea="' + x.id + '"><div class="t">' + esc(x.titulo) + '</div><div class="o">' + esc(x.obra && M.obra(x.obra) ? M.obra(x.obra).nombre : 'General') + '</div>' + (x.tipo === 'reunion' ? '<div class="reu">' + ic('calendar-dots') + '<span>' + esc('Reunión' + (x.hora ? ' a las ' + x.hora : '') + (x.lugar ? ' · ' + x.lugar : '')) + '</span><a class="btn sm ghost" href="' + esc(urlCalendar(x)) + '" target="_blank" rel="noopener" data-accion="agendar" data-id="' + x.id + '">' + ic(x.cal ? 'arrow-square-out' : 'calendar-plus') + (x.cal ? 'En Calendar' : 'Agendar') + '</a></div>' : '') + '<div class="pie"><span class="av" title="' + esc((M.usuario(x.resp) || {}).nombre || '') + '">' + esc(iniciales(M.usuario(x.resp))) + '</span>' + (x.vence ? '<span class="vence' + (mal ? ' mal' : '') + '">' + ic('calendar-blank') + fFecha(x.vence) + '</span>' : '') + '<span class="mover">' + (ci > 0 ? '<button class="btn sm icon ghost" data-accion="mover-tarea" data-id="' + x.id + '" data-dir="-1" aria-label="Mover a la izquierda">' + ic('caret-left') + '</button>' : '') + (ci < 3 ? '<button class="btn sm icon ghost" data-accion="mover-tarea" data-id="' + x.id + '" data-dir="1" aria-label="Mover a la derecha">' + ic('caret-right') + '</button>' : '') + '<button class="btn sm icon ghost" data-accion="editar-tarea" data-id="' + x.id + '" aria-label="Editar tarea">' + ic('pencil-simple') + '</button></span></div></article>';
      }).join('') + '</section>';
    }).join('') + '</div>';
  }
  /* link a Google Calendar con la reunión armada (fecha, hora, lugar e invitados) */
  function urlCalendar(t) {
    const f = (t.vence || hoy()).replace(/-/g, ''); const hm = String(t.hora || '10:00').split(':').map(Number); const dur = Number(t.duracion) || 60;
    const ini = hm[0] * 60 + (hm[1] || 0); const fin = Math.min(ini + dur, 23 * 60 + 59); const hh = (mins) => String(Math.floor(mins / 60)).padStart(2, '0') + String(mins % 60).padStart(2, '0') + '00';
    const o = t.obra && M.obra(t.obra); const mails = (t.participantes || []).map((id) => (M.usuario(id) || {}).mail).filter(Boolean).concat(String(t.invitados || '').split(/[\s,;]+/).filter(Boolean)).join(',');
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(t.titulo) + '&dates=' + f + 'T' + hh(ini) + '/' + f + 'T' + hh(fin) + '&ctz=America/Argentina/Buenos_Aires&details=' + encodeURIComponent((o ? 'Obra: ' + o.nombre + '\n' : '') + 'Desde el sistema de Momo.') + (t.lugar ? '&location=' + encodeURIComponent(t.lugar) : '') + (mails ? '&add=' + encodeURIComponent(mails) : '');
  }
  function vTareas() {
    migas([['Tareas', '#/tareas']]);
    const f = UI.tareas;
    const lista = DB.tareas.filter((t) => (f.vista === 'todas' || t.resp === UI.usuario) && (!f.obra || t.obra === f.obra || (f.obra === 'general' && !t.obra)));
    const obrasOpt = [['', 'Todas las obras'], ['general', 'General (sin obra)']].concat(DB.obras.filter((o) => o.estado !== 'archivada').map((o) => [o.id, o.nombre]));
    return '<div class="encabezado"><div><h1>Tareas</h1><p>Como el Trello, pero cada tarjeta es de una obra y de una persona. Las reuniones se agendan en Google Calendar con un toque. Arrastrá para cambiar de columna.</p></div><div class="acciones"><button class="btn primary" data-accion="nueva-tarea" data-obra="' + (f.obra === 'general' ? '' : f.obra) + '">' + ic('plus') + 'Nueva tarea o reunión</button></div></div>' +
      '<div class="toolbar"><div class="filtros"><div class="segmentado"><button type="button" data-accion="f-tareas" data-v="todas" aria-pressed="' + (f.vista === 'todas') + '">Todas</button><button type="button" data-accion="f-tareas" data-v="mias" aria-pressed="' + (f.vista === 'mias') + '">Mis tareas</button></div><select class="input" id="f-tareas-obra" aria-label="Filtrar por obra">' + opciones(obrasOpt, f.obra) + '</select></div></div>' + kanban(lista);
  }
  function montarKanban() {
    $$('.k-card').forEach((c) => {
      c.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', c.dataset.tarea); c.classList.add('arrastrando'); });
      c.addEventListener('dragend', () => c.classList.remove('arrastrando'));
    });
    $$('.k-col').forEach((col) => {
      col.addEventListener('dragover', (e) => { e.preventDefault(); col.classList.add('sobre'); });
      col.addEventListener('dragleave', () => col.classList.remove('sobre'));
      col.addEventListener('drop', (e) => { e.preventDefault(); col.classList.remove('sobre'); moverTarea(e.dataTransfer.getData('text/plain'), col.dataset.col); });
    });
  }
  function moverTarea(id, col) {
    const t = DB.tareas.find((x) => x.id === id); if (!t || t.col === col) return;
    t.col = col; log('Movió "' + t.titulo + '" a ' + COLS.find((c) => c[0] === col)[1], t.obra); guardar(); render();
  }

  /* ================= CLIENTES ================= */
  function vClientes() {
    migas([['Clientes', '#/clientes']]);
    const f = UI.clientes; const verSin = puede('sin');
    const lista = DB.clientes.filter((c) => (f.tab === 'archivados') === !!c.archivado && coincide(c.razon + ' ' + c.cuit + ' ' + c.contacto, f.q)).sort((a, b) => a.razon.localeCompare(b.razon));
    const filas = lista.map((c) => {
      const obras = DB.obras.filter((o) => o.cliente === c.id); const deuda = M.cero(); obras.forEach((o) => { const s = M.porCobrar(o.id, verSin); deuda.ARS += s.ARS; deuda.USD += s.USD; });
      const cuitOk = c.cf || M.cuitValido(c.cuit);
      return '<tr class="clic" data-accion="ver-cliente" data-id="' + c.id + '"><td><b>' + esc(c.razon) + '</b><span class="sec">' + (c.cuit ? 'CUIT ' + cuitFmt(c.cuit) : 'Sin CUIT') + '</span></td><td>' + esc(c.iva) + '</td><td>' + esc(c.contacto) + '<span class="sec">' + esc(c.tel) + '</span></td><td class="num">' + obras.length + '</td>' + (puede('plata') ? '<td class="num">' + doble(deuda, fmtM) + '</td>' : '') + '<td><div class="acc-fila">' + (cuitOk ? '' : badge('CUIT a completar', 'b-warn', 'warning')) + (puede('archivar') ? '<button type="button" class="btn sm ghost" data-accion="archivar-cliente" data-id="' + c.id + '">' + ic(c.archivado ? 'arrow-counter-clockwise' : 'archive') + (c.archivado ? 'Desarchivar' : 'Archivar') + '</button>' : '') + '</div></td></tr>';
    }).join('');
    return '<div class="encabezado"><div><h1>Clientes</h1><p>CUIT validado al cargar. Los clientes viejos se archivan: dejan de aparecer pero conservan toda su historia.</p></div><div class="acciones"><button class="btn primary" data-accion="nuevo-cliente">' + ic('plus') + 'Nuevo cliente</button></div></div>' +
      '<div class="toolbar"><div class="filtros"><div class="segmentado"><button type="button" data-accion="f-clientes" data-v="activos" aria-pressed="' + (f.tab === 'activos') + '">Activos</button><button type="button" data-accion="f-clientes" data-v="archivados" aria-pressed="' + (f.tab === 'archivados') + '">Archivados<span class="cuenta">' + DB.clientes.filter((c) => c.archivado).length + '</span></button></div></div><div class="acciones"><label class="buscar">' + ic('magnifying-glass') + '<input class="input" id="f-clientes-q" placeholder="Buscar nombre, CUIT o contacto" value="' + esc(f.q) + '" aria-label="Buscar clientes"></label></div></div>' +
      (lista.length ? '<div class="tabla-wrap"><table><thead><tr><th>Cliente</th><th>Condición</th><th>Contacto</th><th class="num">Obras</th>' + (puede('plata') ? '<th class="num">Saldo</th>' : '') + '<th></th></tr></thead><tbody>' + filas + '</tbody></table></div>' : '<div class="card">' + vacio('users-three', f.tab === 'archivados' ? 'No hay clientes archivados.' : 'Sin resultados.') + '</div>');
  }
  function verCliente(id) {
    const c = M.cliente(id); const usos = M.usosCliente(id); const verSin = puede('sin');
    const cta = M.ctaCliente(id, verSin); const tot = { fac: M.cero(), cob: M.cero(), a: M.cero(), b: M.cero() };
    cta.forEach((x) => M.MON.forEach((k) => { tot.fac[k] += x.facturado[k]; tot.cob[k] += x.cobrado[k]; tot.a[k] += x.saldoA[k]; tot.b[k] += x.saldoB[k]; }));
    const pl = puede('plata');
    const tabla = cta.length ? '<div class="tabla-wrap"><table><thead><tr><th>Obra</th>' + (pl ? '<th class="num">Total</th><th class="num">Pagado</th><th class="num">Debe' + (verSin ? ' cuenta A' : '') + '</th>' + (verSin ? '<th class="num">Debe cuenta B</th>' : '') : '<th>Estado</th>') + '</tr></thead><tbody>' + cta.map((x) => '<tr class="clic" data-ir="#/obra/' + x.obra.id + (pl ? '/cuenta' : '') + '"><td><span class="nro">' + x.obra.num + '</span>' + esc(x.obra.nombre) + '</td>' + (pl ? '<td class="num">' + doble(x.facturado) + '</td><td class="num">' + doble(x.cobrado) + '</td><td class="num"><b>' + doble(x.saldoA) + '</b></td>' + (verSin ? '<td class="num"><b>' + doble(x.saldoB) + '</b></td>' : '') : '<td>' + estadoObra(x.obra) + '</td>') + '</tr>').join('') + '</tbody>' + (pl && cta.length > 1 ? '<tfoot><tr><td>Total del cliente</td><td class="num">' + doble(tot.fac) + '</td><td class="num">' + doble(tot.cob) + '</td><td class="num">' + doble(tot.a) + '</td>' + (verSin ? '<td class="num">' + doble(tot.b) + '</td>' : '') + '</tr></tfoot>' : '') + '</table></div>' : '<p class="suave m0">Sin obras.</p>';
    abrirDrawer('<div class="d-h"><div><h2>' + esc(c.razon) + '</h2><div class="sub">' + esc(c.iva) + (c.archivado ? ' · Archivado' : '') + '</div></div><div class="der"><button class="btn sm icon ghost" data-accion="cerrar-drawer" aria-label="Cerrar">' + ic('x') + '</button></div></div><div class="d-b">' +
      '<dl class="kv"><dt>CUIT</dt><dd>' + (c.cuit ? cuitFmt(c.cuit) + (M.cuitValido(c.cuit) ? '' : ' ' + badge('No válido', 'b-bad')) : (c.cf ? 'Consumidor final' : badge('A completar', 'b-warn'))) + '</dd><dt>Contacto</dt><dd>' + esc(c.contacto) + '</dd><dt>Teléfono</dt><dd>' + esc(c.tel || '-') + '</dd><dt>Mail</dt><dd>' + esc(c.mail || '-') + '</dd><dt>Dirección</dt><dd>' + esc(c.dir || '-') + '</dd></dl>' +
      '<div class="d-sec"><h3>' + (puede('plata') ? 'Cuenta corriente por obra' : 'Obras') + '</h3>' + tabla + '</div>' +
      '<div class="toolbar"><div class="acciones"><button class="btn" data-accion="editar-cliente" data-id="' + c.id + '">' + ic('pencil-simple') + 'Editar</button>' + (puede('archivar') ? '<button class="btn" data-accion="archivar-cliente" data-id="' + c.id + '">' + ic('archive') + (c.archivado ? 'Desarchivar' : 'Archivar') + '</button><button class="btn peligro" data-accion="borrar-cliente" data-id="' + c.id + '"' + (usos ? ' disabled title="Tiene obras: se archiva, no se borra"' : '') + '>' + ic('trash') + 'Eliminar</button>' : '') + '</div></div>' +
      (usos ? '<p class="tenue m0">Tiene ' + usos + (usos === 1 ? ' obra' : ' obras') + ': no se puede eliminar, solo archivar. Así nunca se pierde su historia.</p>' : '') + '</div>');
  }
  /* ================= PROVEEDORES ================= */
  function vProveedores() {
    migas([['Proveedores', '#/proveedores']]);
    const f = UI.proveedores;
    const lista = DB.proveedores.filter((p) => (f.tab === 'archivados') === !!p.archivado && (!f.rubro || p.rubros.includes(f.rubro)) && coincide(p.razon + ' ' + p.cuit + ' ' + p.contacto + ' ' + p.rubros.map((r) => M.rubro(r).nombre).join(' '), f.q)).sort((a, b) => a.razon.localeCompare(b.razon));
    const aPagar = (id) => { const s = M.cero(); DB.obras.forEach((o) => { const f2 = M.provDeObra(o.id).find((x) => x.prov === id); if (f2) { s.ARS += Math.max(0, f2.aPagar.ARS); s.USD += Math.max(0, f2.aPagar.USD); } }); return s; };
    const filas = lista.map((p) => {
      const cuitOk = p.interno || M.cuitValido(p.cuit);
      return '<tr class="clic" data-accion="ver-proveedor" data-id="' + p.id + '"><td><b>' + esc(p.razon) + '</b>' + (p.interno ? ' ' + badge('Propio') : '') + '<span class="sec">' + (p.cuit ? 'CUIT ' + cuitFmt(p.cuit) : p.interno ? 'Cuadrilla propia' : 'Sin CUIT') + '</span></td><td class="wrap">' + p.rubros.map((r) => badge(M.rubro(r).nombre)).join(' ') + '</td><td>' + esc(p.contacto) + '<span class="sec">' + esc(p.tel) + '</span></td>' + (puede('plata') ? '<td class="num">' + doble(aPagar(p.id), fmtM) + '</td>' : '') + '<td><div class="acc-fila">' + (cuitOk ? '' : badge('CUIT a completar', 'b-warn', 'warning')) + (puede('archivar') ? '<button type="button" class="btn sm ghost" data-accion="archivar-proveedor" data-id="' + p.id + '">' + ic(p.archivado ? 'arrow-counter-clockwise' : 'archive') + (p.archivado ? 'Desarchivar' : 'Archivar') + '</button>' : '') + '</div></td></tr>';
    }).join('');
    return '<div class="encabezado"><div><h1>Proveedores</h1><p>Cada proveedor con su rubro (no más "Ángel albañil" en el nombre) y CUIT validado.</p></div><div class="acciones"><button class="btn primary" data-accion="nuevo-proveedor">' + ic('plus') + 'Nuevo proveedor</button></div></div>' +
      '<div class="toolbar"><div class="filtros"><div class="segmentado"><button type="button" data-accion="f-prov" data-v="activos" aria-pressed="' + (f.tab === 'activos') + '">Activos</button><button type="button" data-accion="f-prov" data-v="archivados" aria-pressed="' + (f.tab === 'archivados') + '">Archivados<span class="cuenta">' + DB.proveedores.filter((c) => c.archivado).length + '</span></button></div><select class="input" id="f-prov-rubro" aria-label="Filtrar por rubro">' + opciones([['', 'Todos los rubros']].concat(DB.rubros.map((r) => [r.id, r.nombre])), f.rubro) + '</select></div><div class="acciones"><label class="buscar">' + ic('magnifying-glass') + '<input class="input" id="f-prov-q" placeholder="Buscar nombre, CUIT o rubro" value="' + esc(f.q) + '" aria-label="Buscar proveedores"></label></div></div>' +
      (lista.length ? '<div class="tabla-wrap"><table><thead><tr><th>Proveedor</th><th>Rubros</th><th>Contacto</th>' + (puede('plata') ? '<th class="num">A pagar</th>' : '') + '<th></th></tr></thead><tbody>' + filas + '</tbody></table></div>' : '<div class="card">' + vacio('toolbox', 'Sin resultados.') + '</div>');
  }
  function verProveedor(id) {
    const p = M.prov(id); const usos = M.usosProveedor(id);
    const obras = DB.obras.map((o) => ({ o, f: M.provDeObra(o.id).find((x) => x.prov === id) })).filter((x) => x.f);
    abrirDrawer('<div class="d-h"><div><h2>' + esc(p.razon) + '</h2><div class="sub">' + esc(p.rubros.map((r) => M.rubro(r).nombre).join(', ')) + (p.archivado ? ' · Archivado' : '') + '</div></div><div class="der"><button class="btn sm icon ghost" data-accion="cerrar-drawer" aria-label="Cerrar">' + ic('x') + '</button></div></div><div class="d-b">' +
      '<dl class="kv"><dt>CUIT</dt><dd>' + (p.interno ? 'Cuadrilla propia' : p.cuit ? cuitFmt(p.cuit) : badge('A completar', 'b-warn')) + '</dd><dt>Contacto</dt><dd>' + esc(p.contacto || '-') + '</dd><dt>Teléfono</dt><dd>' + esc(p.tel || '-') + '</dd><dt>CBU</dt><dd class="mono">' + esc(p.cbu || '-') + '</dd></dl>' +
      (puede('plata') ? '<div class="d-sec"><h3>Por obra</h3>' + (obras.length ? '<div class="tabla-wrap"><table><thead><tr><th>Obra</th><th class="num">Pactado</th><th class="num">Pagado</th><th class="num">A pagar</th></tr></thead><tbody>' + obras.map((x) => '<tr class="clic" data-ir="#/obra/' + x.o.id + '/proveedores"><td>' + esc(x.o.nombre) + '</td><td class="num">' + doble(x.f.pactado) + '</td><td class="num">' + doble(x.f.pagado) + '</td><td class="num">' + doble({ ARS: Math.max(0, x.f.aPagar.ARS), USD: Math.max(0, x.f.aPagar.USD) }) + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="suave m0">Sin obras asignadas.</p>') + '</div>' : '') +
      '<div class="toolbar"><div class="acciones"><button class="btn" data-accion="editar-proveedor" data-id="' + p.id + '">' + ic('pencil-simple') + 'Editar</button>' + (puede('archivar') ? '<button class="btn" data-accion="archivar-proveedor" data-id="' + p.id + '">' + ic('archive') + (p.archivado ? 'Desarchivar' : 'Archivar') + '</button><button class="btn peligro" data-accion="borrar-proveedor" data-id="' + p.id + '"' + (usos ? ' disabled' : '') + '>' + ic('trash') + 'Eliminar</button>' : '') + '</div></div>' +
      (usos ? '<p class="tenue m0">Aparece en ' + usos + ' ítems o pagos: se archiva, no se borra.</p>' : '') + '</div>');
  }

  /* ================= TESORERÍA ================= */
  function vTesoreria(p) {
    const verSaldos = puede('saldos'); let tab = p[1] || (verSaldos ? 'bancos' : 'cobros'); if (tab === 'bancos' && !verSaldos) tab = 'cobros'; migas([['Tesorería', '#/tesoreria']]);
    const verSin = puede('sin');
    const tabs = '<nav class="tabs">' + [['bancos', 'Bancos y efectivo', 'bank'], ['cobros', 'Cobros', 'hand-coins'], ['pagos', 'Pagos', 'money'], ['cheques', 'Cheques', 'money-wavy'], ['gastos', 'Gastos del estudio', 'storefront']].filter((t) => t[0] !== 'bancos' || verSaldos).map((t) => '<a href="#/tesoreria/' + t[0] + '"' + (t[0] === tab ? ' aria-current="page"' : '') + '>' + ic(t[2]) + t[1] + '</a>').join('') + '</nav>';
    let cuerpo = '';
    if (tab === 'bancos') {
      const ctas = M.bancos(); const total = ctas.reduce((s2, c) => s2 + c.saldo, 0);
      const cartera = DB.cheques.filter((c) => c.tipo === 'tercero' && c.estado === 'cartera').reduce((s2, c) => s2 + c.importe, 0);
      const elegida = ctas.find((c) => c.id === UI.teso.cuenta);
      cuerpo = '<div class="cuentas-grid" data-stagger>' + ctas.map((c) => '<button type="button" class="cuenta-card" data-accion="ver-cuenta" data-id="' + c.id + '" aria-pressed="' + (!!elegida && elegida.id === c.id) + '"><span class="cc-t">' + ic(c.tipo === 'caja' ? 'wallet' : 'bank') + esc(c.nombre) + '</span><span class="cc-n">' + esc(c.numero) + '</span><b class="cc-s">' + fmt(c.saldo) + '</b><span class="cc-m">' + (c.aDebitar ? 'Cheques propios por debitar: ' + fmt(c.aDebitar) : c.movs.length + ' movimientos') + '</span></button>').join('') + '<div class="cuenta-card total"><span class="cc-t">' + ic('coins') + 'Disponible total</span><span class="cc-n">Bancos más efectivo</span><b class="cc-s">' + fmt(total) + '</b><span class="cc-m">Más ' + fmt(cartera) + ' en cheques en cartera</span></div></div>' +
        (() => {
          const mv = []; ctas.filter((c) => !elegida || c === elegida).forEach((c) => c.movs.forEach((x) => mv.push(Object.assign({ cta: c.nombre }, x)))); mv.sort((a, b) => b.fecha.localeCompare(a.fecha));
          const lista = elegida ? mv : mv.slice(0, 12);
          return '<div class="seccion-h"><h2>' + (elegida ? 'Movimientos de ' + esc(elegida.nombre) : 'Últimos movimientos') + '</h2>' + (elegida ? '<button class="btn sm ghost" data-accion="ver-cuenta" data-id="' + elegida.id + '">Ver todas las cuentas</button>' : '') + '</div><div class="tabla-wrap"><table><thead><tr><th>Fecha</th><th>Movimiento</th>' + (elegida ? '' : '<th>Cuenta</th>') + '<th class="num">Entra</th><th class="num">Sale</th>' + (elegida ? '<th class="num">Saldo</th>' : '') + '</tr></thead><tbody>' + lista.map((x) => '<tr><td>' + fFecha(x.fecha) + '</td><td>' + esc(x.txt) + '</td>' + (elegida ? '' : '<td>' + esc(x.cta) + '</td>') + '<td class="num">' + (x.imp > 0 ? '<b>' + fmt(x.imp) + '</b>' : '') + '</td><td class="num">' + (x.imp < 0 ? fmt(-x.imp) : '') + '</td>' + (elegida ? '<td class="num"><b>' + fmt(x.saldo) + '</b></td>' : '') + '</tr>').join('') + '</tbody></table></div><p class="tenue">Cada saldo sale de los mismos cobros, pagos, cheques y gastos que ya se cargaron. Tocá una cuenta para ver solo sus movimientos.</p>';
        })();
    } else if (tab === 'cobros') {
      const lista = DB.cobros.filter((c) => (UI.teso.anulados || !c.anulado) && (verSin || compDeCargo(c.cargo) !== 'sin')).sort((a, b) => b.fecha.localeCompare(a.fecha));
      cuerpo = '<div class="toolbar"><div class="filtros"><label class="check"><input type="checkbox" id="f-anulados"' + (UI.teso.anulados ? ' checked' : '') + '>Ver anulados</label></div></div><div class="tabla-wrap"><table><thead><tr><th>Fecha</th><th>Obra</th><th>Comprobante</th><th>Medio</th><th class="num">Importe</th><th>Cargado por</th><th></th></tr></thead><tbody>' + lista.map((c) => { const cg = M.cargo(c.cargo); return '<tr class="' + (!M.cobroVale(c) ? 'anulado' : '') + '"><td>' + fFecha(c.fecha) + '</td><td>' + esc(M.obra(c.obra).nombre) + '</td><td>' + esc(cg ? cg.nombre : '') + '</td><td>' + esc(medioTxt(c)) + '</td><td class="num"><b>' + fmt(c.importe, c.mon) + '</b></td><td>' + persona(c.creado.por) + '</td><td>' + (c.anulado ? badge('Anulado') : '<button class="btn sm ghost" data-accion="anular-cobro" data-id="' + c.id + '">Anular</button>') + '</td></tr>'; }).join('') + '</tbody></table></div>';
    } else if (tab === 'pagos') {
      const lista = DB.pagos.filter((x) => UI.teso.anulados || !x.anulado).sort((a, b) => b.fecha.localeCompare(a.fecha));
      cuerpo = '<div class="toolbar"><div class="filtros"><label class="check"><input type="checkbox" id="f-anulados"' + (UI.teso.anulados ? ' checked' : '') + '>Ver anulados</label></div></div><div class="tabla-wrap"><table><thead><tr><th>Fecha</th><th>Obra</th><th>Proveedor</th><th>Detalle</th><th>Medio</th><th class="num">Importe</th><th>Cargado por</th><th></th></tr></thead><tbody>' + lista.map((x) => filaPago(x, true)).join('') + '</tbody></table></div>';
    } else if (tab === 'cheques') {
      const sec = UI.teso.cheques;
      const grupos = { cartera: (c) => c.tipo === 'tercero' && c.estado === 'cartera', depositados: (c) => c.tipo === 'tercero' && c.estado === 'depositado', endosados: (c) => c.tipo === 'tercero' && c.estado === 'endosado', propios: (c) => c.tipo === 'propio' && c.estado !== 'anulado', rechazados: (c) => c.estado === 'rechazado' };
      const nombres = { cartera: 'En cartera', depositados: 'Depositados', endosados: 'Endosados', propios: 'Propios emitidos', rechazados: 'Rechazados' };
      const seg = Object.keys(grupos).map((k) => { const l = DB.cheques.filter(grupos[k]); return '<button type="button" data-accion="f-cheques" data-v="' + k + '" aria-pressed="' + (sec === k) + '">' + nombres[k] + '<span class="cuenta">' + l.length + '</span></button>'; }).join('');
      const lista = DB.cheques.filter(grupos[sec]).sort((a, b) => a.pago.localeCompare(b.pago));
      const total = lista.reduce((s, c) => s + c.importe, 0);
      cuerpo = '<div class="toolbar"><div class="filtros"><div class="segmentado">' + seg + '</div></div><div class="acciones"><span class="suave">' + lista.length + ' cheques · <b>' + fmt(total) + '</b></span></div></div>' +
        (lista.length ? '<div class="tabla-wrap"><table><thead><tr><th>Cheque</th><th>' + (sec === 'propios' ? 'A la orden de' : 'Librador') + '</th><th>Emitido</th><th>Fecha de pago</th><th class="num">Importe</th><th>Estado</th><th></th></tr></thead><tbody>' + lista.map((c) => {
          const d = M.dias(c.pago); const est = M.estadoCheque(c);
          const venc = (est === 'cartera' || est === 'emitido') ? (d < 0 ? badge('Vencido hace ' + (-d) + ' d', 'b-bad') : d <= 7 ? badge('En ' + d + ' días', 'b-warn') : badge('En ' + d + ' días')) : badge({ depositado: 'Depositado', endosado: 'Endosado', rechazado: 'Rechazado', debitado: 'Debitado' }[est] || est, est === 'rechazado' ? 'b-bad' : 'b-ok');
          const pago = c.tipo === 'propio' ? DB.pagos.find((p) => p.cheque === c.id) : DB.pagos.find((p) => p.cheque === c.id);
          return '<tr><td><b>' + esc(c.banco) + '</b><span class="sec">N° ' + esc(c.numero) + '</span></td><td>' + esc(c.tipo === 'propio' && pago ? M.prov(pago.prov).razon : c.librador) + '</td><td>' + fFecha(c.emision) + '</td><td>' + fFecha(c.pago) + '</td><td class="num"><b>' + fmt(c.importe) + '</b></td><td>' + venc + '</td><td><div class="acc-fila">' + (est === 'cartera' ? '<button class="btn sm" data-accion="depositar-cheque" data-id="' + c.id + '">Depositar</button>' : '') + ((est === 'cartera' || est === 'depositado') ? '<button class="btn sm peligro" data-accion="rechazar-cheque" data-id="' + c.id + '">Rebotó</button>' : '') + '</div></td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="card">' + vacio('money-wavy', 'No hay cheques en esta sección.') + '</div>');
    } else {
      const lista = DB.gastos.filter((g) => UI.teso.anulados || !g.anulado).sort((a, b) => b.fecha.localeCompare(a.fecha));
      cuerpo = '<div class="toolbar"><div class="filtros"><span class="suave">Gastos a cargo de Momo, que no son de ninguna obra (alquiler, servicios, movilidad).</span></div><div class="acciones"><button class="btn primary" data-accion="nuevo-gasto">' + ic('plus') + 'Nuevo gasto</button></div></div><div class="tabla-wrap"><table><thead><tr><th>Fecha</th><th>Rubro</th><th>Concepto</th><th>Medio</th><th class="num">Importe</th><th>Cargado por</th></tr></thead><tbody>' + lista.map((g) => '<tr><td>' + fFecha(g.fecha) + '</td><td>' + badge(g.rubro) + '</td><td>' + esc(g.desc) + '</td><td>' + esc({ transferencia: 'Transferencia', efectivo: 'Efectivo', tarjeta: 'Tarjeta' }[g.medio] || g.medio) + '</td><td class="num"><b>' + fmt(g.importe) + '</b></td><td>' + persona(g.creado.por) + '</td></tr>').join('') + '</tbody></table></div>';
    }
    return '<div class="encabezado"><div><h1>Tesorería</h1><p>La plata de todas las obras junta. Cobros y pagos se cargan en cada obra y acá se ven sumados' + (verSaldos ? ', con bancos, cheques y gastos del estudio.' : '. Los saldos de los bancos los ven los socios.') + '</p></div><div class="acciones"><span class="badge" title="Cotización Banco Nación, se actualiza sola">' + ic('currency-dollar') + 'Dólar BNA ' + esc(fmt(DB.config.dolar.venta)) + '</span></div></div>' + tabs + cuerpo;
  }

  /* ================= FACTURACIÓN (ARCA simulado en la maqueta) ================= */
  function descargarCSV(nombre, cols, filas) {
    const linea = (arr) => arr.map((x) => { const s = typeof x === 'number' ? String(x).replace('.', ',') : String(x == null ? '' : x); return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(';');
    const csv = '﻿' + [linea(cols)].concat(filas.map(linea)).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = nombre + '.csv';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  const ESTADO_COMPRA = { Pagada: 'b-ok', Parcial: 'b-warn', Pendiente: 'b-bad', Anulada: '' };
  function vFacturacion(p) {
    const tab = p[1] || 'ventas';
    migas([['Facturación', '#/facturacion']]);
    const pendArca = DB.arcaRecibidos.filter((r) => !M.facturaDuplicada(r.prov, r.tipo, r.numero)).length;
    const tabs = '<nav class="tabs">' + [['ventas', 'Facturas emitidas', 'receipt'], ['compras', 'Facturas de proveedores', 'file-arrow-down', pendArca], ['iva', 'IVA del mes', 'percent']].map((t) => '<a href="#/facturacion/' + t[0] + '"' + (t[0] === tab ? ' aria-current="page"' : '') + '>' + ic(t[2]) + t[1] + (t[3] ? '<span class="cuenta">' + t[3] + '</span>' : '') + '</a>').join('') + '</nav>';
    let cuerpo = '';
    if (tab === 'ventas') {
      const v = M.ventas();
      const tot = v.filter((x) => x.mon === 'ARS').reduce((s, x) => s + x.total, 0);
      cuerpo = '<div class="aviso info">' + ic('seal-check') + '<div><b>Salen solas de los certificados y anticipos.</b> Al emitir un certificado con factura, el sistema pide el CAE a ARCA y numera el comprobante. Si se anula, emite la nota de crédito. En la maqueta, ARCA está simulado.</div></div>' +
        '<div class="toolbar"><div class="filtros"><span class="suave">' + v.length + ' comprobantes · <b>' + fmt(tot) + '</b> en pesos</span></div><div class="acciones"><button class="btn" data-accion="exportar-ventas">' + ic('microsoft-excel-logo') + 'Excel</button></div></div>' +
        (v.length ? '<div class="tabla-wrap"><table><thead><tr><th>Comprobante</th><th>Fecha</th><th>Cliente</th><th>Concepto</th><th class="num">Neto</th><th class="num">IVA</th><th class="num">Total</th><th>CAE</th><th>Cobro</th></tr></thead><tbody>' + v.map((x) => '<tr class="clic"' + (x.cargo && x.cargo.tipo === 'certificado' ? ' data-accion="ver-cert" data-id="' + x.cargo.id + '"' : ' data-ir="#/obra/' + x.obra.id + '/cuenta"') + '><td><b>' + esc(x.tipo) + '</b><span class="sec">' + esc(x.numero || 'sin numerar') + '</span></td><td>' + fFecha(x.fecha) + '</td><td>' + esc(x.cliente.razon) + '<span class="sec">' + (x.cliente.cuit ? 'CUIT ' + cuitFmt(x.cliente.cuit) : esc(x.cliente.iva)) + '</span></td><td>' + esc(x.cargo ? x.cargo.nombre : x.concepto || '') + '<span class="sec">' + esc(x.obra.nombre) + '</span></td><td class="num">' + fmt(x.neto, x.mon) + '</td><td class="num">' + fmt(x.iva, x.mon) + '</td><td class="num"><b>' + fmt(x.total, x.mon) + '</b></td><td><span class="mono">' + esc(x.cae) + '</span><span class="sec">Vence ' + (x.vto ? fFecha(x.vto) : '-') + '</span></td><td>' + badge(x.estado, ESTADO_CARGO[x.estado] || 'b-info') + '</td></tr>').join('') + '</tbody></table></div>' : '<div class="card">' + vacio('receipt', 'Todavía no hay facturas emitidas.') + '</div>');
    } else if (tab === 'compras') {
      const l = M.compras().filter((f) => UI.teso.anulados || f.estado !== 'Anulada');
      const pend = l.filter((f) => f.estado !== 'Anulada').reduce((s, f) => s + f.saldo, 0);
      cuerpo = (pendArca ? '<div class="aviso warn">' + ic('cloud-arrow-down') + '<div><b>Hay ' + pendArca + ' facturas de proveedores en ARCA que todavía no están cargadas.</b> El sistema las trae de "Mis Comprobantes" y solo falta decir a qué obra van.</div><button class="btn sm" data-accion="traer-arca">Traer de ARCA</button></div>' : '') +
        '<div class="toolbar"><div class="filtros"><span class="suave">' + l.length + ' facturas · a pagar <b>' + fmt(pend) + '</b></span><label class="check"><input type="checkbox" id="f-anulados"' + (UI.teso.anulados ? ' checked' : '') + '>Ver anuladas</label></div><div class="acciones"><button class="btn" data-accion="exportar-compras">' + ic('microsoft-excel-logo') + 'Excel</button><button class="btn primary" data-accion="nueva-compra">' + ic('plus') + 'Cargar factura</button></div></div>' +
        (l.length ? '<div class="tabla-wrap"><table><thead><tr><th>Proveedor</th><th>Comprobante</th><th>Fecha</th><th>Imputada a</th><th class="num">Neto</th><th class="num">IVA</th><th class="num">Total</th><th class="num">Saldo</th><th>Estado</th><th></th></tr></thead><tbody>' + l.map((f) => { const pv = M.prov(f.prov) || {}; return '<tr class="' + (f.anulada ? 'anulado' : '') + '"><td><b>' + esc(pv.razon) + '</b><span class="sec">' + (pv.cuit ? 'CUIT ' + cuitFmt(pv.cuit) : 'Sin CUIT') + '</span></td><td>Factura ' + esc(f.tipo) + '<span class="sec">' + esc(f.numero) + (f.origen === 'arca' ? ' · desde ARCA' : '') + '</span></td><td>' + fFecha(f.fecha) + '</td><td>' + (f.obra ? esc(M.obra(f.obra).nombre) : '<span class="tenue">Gasto del estudio</span>') + '<span class="sec">' + esc(f.desc || '') + '</span></td><td class="num">' + fmt(f.neto) + '</td><td class="num">' + fmt(f.iva + (f.perc || 0)) + '</td><td class="num"><b>' + fmt(f.total) + '</b></td><td class="num">' + (f.estado === 'Anulada' ? '-' : fmt(f.saldo)) + '</td><td>' + badge(f.estado, ESTADO_COMPRA[f.estado]) + '</td><td><div class="acc-fila">' + (f.anulada ? '' : '<button class="btn sm ghost" data-accion="anular-compra" data-id="' + f.id + '">Anular</button>') + '</div></td></tr>'; }).join('') + '</tbody></table></div>' : '<div class="card">' + vacio('file-arrow-down', 'Sin facturas de proveedores.') + '</div>');
    } else {
      const meses = M.ivaMensual();
      cuerpo = '<div class="aviso info">' + ic('percent') + '<div><b>Débito, crédito y saldo de cada mes, sin armar planillas.</b> Sale de las facturas emitidas y de las de proveedores cargadas. En el sistema real se exporta el Libro de IVA Digital para el estudio contable.</div></div>' +
        '<div class="toolbar"><div class="filtros"></div><div class="acciones"><button class="btn" data-accion="exportar-iva">' + ic('microsoft-excel-logo') + 'Excel</button><button class="btn" data-accion="libro-iva">' + ic('file-text') + 'Libro de IVA Digital</button></div></div>' +
        '<div class="tabla-wrap"><table><thead><tr><th>Mes</th><th class="num">Ventas netas</th><th class="num">IVA débito</th><th class="num">Compras netas</th><th class="num">IVA crédito</th><th class="num">Percepciones</th><th class="num">Saldo</th></tr></thead><tbody>' + meses.map((x) => '<tr><td><b>' + esc(M.mesTxt(x.mes)) + '</b></td><td class="num">' + fmt(x.ventasNeto) + '</td><td class="num">' + fmt(x.debito) + '</td><td class="num">' + fmt(x.comprasNeto) + '</td><td class="num">' + fmt(x.credito) + '</td><td class="num">' + fmt(x.perc) + '</td><td class="num"><b>' + fmt(Math.abs(x.saldo)) + '</b> ' + (x.saldo > 0.5 ? badge('A pagar', 'b-warn') : badge('A favor', 'b-ok')) + '</td></tr>').join('') + '</tbody></table></div>' +
        '<p class="tenue">Solo comprobantes con factura y en pesos. Lo facturado en dólares se convierte al tipo de cambio del día del comprobante en el sistema real.</p>';
    }
    return '<div class="encabezado"><div><h1>Facturación</h1><p>Lo que se le factura a los clientes, lo que facturan los proveedores y el IVA de cada mes, conectado con ARCA.</p></div></div>' + tabs + cuerpo;
  }
  function modalCompra() {
    const provs = DB.proveedores.filter((p) => !p.archivado && !p.interno).map((p) => [p.id, p.razon]);
    const obras = [['', 'Gasto del estudio (no es de una obra)']].concat(DB.obras.filter((o) => o.estado === 'curso' || o.estado === 'presupuesto').map((o) => [o.id, o.nombre]));
    abrirModal(cabModal('Cargar factura de proveedor') + '<div class="m-b">' +
      '<div class="fila-2"><div class="campo"><label for="fc-prov">Proveedor</label><select class="input" id="fc-prov">' + opciones(provs, '', 'Elegí') + '</select><span class="ayuda" id="fc-prov-msg"></span></div><div class="campo"><label for="fc-obra">Imputar a</label><select class="input" id="fc-obra">' + opciones(obras, 'o1') + '</select></div></div>' +
      '<div class="fila-3"><div class="campo"><label for="fc-tipo">Tipo</label><select class="input" id="fc-tipo">' + opciones([['A', 'Factura A'], ['B', 'Factura B'], ['C', 'Factura C']], 'A') + '</select></div><div class="campo"><label for="fc-num">Número</label><input class="input" id="fc-num" placeholder="0001-00001234" inputmode="numeric"></div><div class="campo"><label for="fc-fecha">Fecha</label><input class="input" type="date" id="fc-fecha" value="' + hoy() + '"></div></div>' +
      '<div class="campo"><label for="fc-desc">Detalle</label><input class="input" id="fc-desc" placeholder="Qué se compró o qué trabajo factura"></div>' +
      '<div class="fila-4"><div class="campo"><label for="fc-neto">Neto</label><input class="input der monto" id="fc-neto" inputmode="decimal"></div><div class="campo"><label for="fc-alic">IVA</label><select class="input" id="fc-alic">' + opciones([['21', '21%'], ['10.5', '10,5%'], ['27', '27%'], ['0', 'Exento']], '21') + '</select></div><div class="campo"><label for="fc-perc">Percepciones</label><input class="input der monto" id="fc-perc" inputmode="decimal" value="0"></div><div class="campo"><span class="lbl">Total</span><div class="total-modal"><b id="fc-total">-</b></div></div></div>' +
      '</div><div class="m-f"><button class="btn" data-accion="cerrar-modal">Cancelar</button><button class="btn primary" id="fc-ok">Guardar factura</button></div>', (m) => {
      const calc = () => { const c = val(m, '#fc-tipo') === 'C'; $('#fc-alic', m).disabled = c; if (c) $('#fc-alic', m).value = '0'; const n = num(m, '#fc-neto') || 0, al = Number(val(m, '#fc-alic')), pe = num(m, '#fc-perc') || 0; $('#fc-total', m).textContent = fmt(r2(n + n * al / 100 + pe)); };
      ['#fc-neto', '#fc-perc'].forEach((s) => $(s, m).addEventListener('input', calc)); ['#fc-tipo', '#fc-alic'].forEach((s) => $(s, m).addEventListener('change', calc)); calc();
      $('#fc-prov', m).addEventListener('change', () => { const p = M.prov(val(m, '#fc-prov')); $('#fc-prov-msg', m).className = p && M.cuitValido(p.cuit) ? 'ayuda' : 'error'; $('#fc-prov-msg', m).textContent = !p ? '' : M.cuitValido(p.cuit) ? 'CUIT ' + cuitFmt(p.cuit) : 'Sin CUIT válido: completalo para tomar el crédito de IVA.'; });
      $('#fc-num', m).addEventListener('focusout', () => { const d = val(m, '#fc-num').replace(/\D/g, ''); if (d.length >= 9 && d.length <= 13) $('#fc-num', m).value = d.slice(0, d.length - 8).padStart(4, '0').slice(-5) + '-' + d.slice(-8); });
      $('#fc-ok', m).addEventListener('click', () => {
        const err = []; const prov = val(m, '#fc-prov'), tipo = val(m, '#fc-tipo'), numero = val(m, '#fc-num'), neto = num(m, '#fc-neto'), perc = num(m, '#fc-perc') || 0;
        if (!prov) err.push('proveedor'); if (!/^\d{4,5}-\d{8}$/.test(numero)) err.push('número con el formato 0001-00001234'); if (!(neto > 0)) err.push('neto');
        if (prov && M.facturaDuplicada(prov, tipo, numero)) err.push('esa factura ya está cargada');
        if (!mostrarErrores(m, err)) return;
        const alic = tipo === 'C' ? 0 : Number(val(m, '#fc-alic')); const iva = r2(neto * alic / 100);
        DB.facturasCompra.push({ id: nid('fc'), prov, obra: val(m, '#fc-obra'), tipo, numero, fecha: val(m, '#fc-fecha'), neto, alic, iva, perc, total: r2(neto + iva + perc), desc: val(m, '#fc-desc'), origen: 'manual', creado: creado() });
        log('Cargó la factura ' + tipo + ' ' + numero + ' de ' + M.prov(prov).razon, val(m, '#fc-obra')); guardar(); cerrarModal(); render(); toast('Factura cargada. Ya suma al crédito de IVA del mes.');
      });
    }, true);
  }
  function modalArca() {
    const obras = [['', 'Gasto del estudio']].concat(DB.obras.filter((o) => o.estado === 'curso' || o.estado === 'presupuesto').map((o) => [o.id, o.nombre]));
    const filas = DB.arcaRecibidos.map((r) => { const dup = M.facturaDuplicada(r.prov, r.tipo, r.numero); const pv = M.prov(r.prov) || {}; return '<div class="arca-fila' + (dup ? ' ya' : '') + '"><label class="check"><input type="checkbox" data-arca="' + r.id + '"' + (dup ? ' disabled' : ' checked') + '><span><b>' + esc(pv.razon) + '</b><span class="sec">Factura ' + esc(r.tipo) + ' ' + esc(r.numero) + ' · ' + fFecha(r.fecha) + ' · ' + esc(r.desc) + '</span></span></label><b class="num">' + fmt(r.total) + '</b>' + (dup ? '<span class="badge">Ya cargada</span>' : '<select class="input" data-arca-obra="' + r.id + '">' + opciones(obras, r.sugerida) + '</select>') + '</div>'; }).join('');
    abrirModal(cabModal('Facturas recibidas en ARCA') + '<div class="m-b"><p class="suave">Estas facturas figuran en "Mis Comprobantes" a nombre de Momo. Elegí a qué obra va cada una y se cargan con todos sus datos, sin tipear. Las que ya están cargadas no se repiten.</p><div class="arca-lista">' + filas + '</div><p class="tenue">En la maqueta la lista es de ejemplo. En el sistema real se consulta a ARCA todos los días.</p></div><div class="m-f"><button class="btn" data-accion="cerrar-modal">Cancelar</button><button class="btn primary" id="ar-ok">' + ic('cloud-arrow-down') + 'Cargar seleccionadas</button></div>', (m) => {
      $('#ar-ok', m).addEventListener('click', () => {
        let n = 0;
        $$('[data-arca]', m).forEach((ch) => {
          if (!ch.checked || ch.disabled) return; const r = DB.arcaRecibidos.find((x) => x.id === ch.dataset.arca); if (M.facturaDuplicada(r.prov, r.tipo, r.numero)) return;
          const sel = $('[data-arca-obra="' + r.id + '"]', m);
          DB.facturasCompra.push({ id: nid('fc'), prov: r.prov, obra: sel ? sel.value : '', tipo: r.tipo, numero: r.numero, fecha: r.fecha, neto: r.neto, alic: r.alic, iva: r.iva, perc: r.perc, total: r.total, desc: r.desc, origen: 'arca', creado: creado() }); n++;
        });
        if (!n) { toast('No elegiste ninguna factura nueva.', 'info'); return; }
        log('Trajo ' + n + ' facturas de proveedores desde ARCA'); guardar(); cerrarModal(); render(); toast(n + (n === 1 ? ' factura cargada' : ' facturas cargadas') + ' desde ARCA.', 'cloud-arrow-down');
      });
    }, true);
  }
  /* número y CAE de un comprobante electrónico (simulado en la maqueta) */
  function nuevoFE(db, letra, fecha) {
    db.contadores.fe = db.contadores.fe || { A: 120, B: 40 };
    const n = ++db.contadores.fe[letra];
    const d = new Date((fecha || hoy()) + 'T12:00:00'); d.setDate(d.getDate() + 10);
    return { pv: '0003', nro: String(n).padStart(8, '0'), cae: '7' + String(4412093 + n * 7919).padStart(13, '0').slice(-13), vto: d.toISOString().slice(0, 10) };
  }
  function padron(cuit) {
    const d = String(cuit || '').replace(/\D/g, ''); if (!M.cuitValido(d)) return null;
    if (DB.padron[d]) return DB.padron[d];
    const c = DB.clientes.find((x) => x.cuit === d) || DB.proveedores.find((x) => x.cuit === d);
    return c ? { razon: c.razon, iva: c.iva || 'Responsable inscripto', dir: c.dir || '' } : null;
  }
  function consultarArca(m, pref) {
    const inp = $('#' + pref + '-cuit', m); const msg = $('#' + pref + '-cuit-msg', m); const b = $('#' + pref + '-arca', m);
    if (!M.cuitValido(inp.value)) { msg.className = 'error'; msg.textContent = 'Primero un CUIT válido.'; return; }
    b.disabled = true; setHTML(b, ic('circle-notch', 'gira') + 'Consultando');
    setTimeout(() => {
      b.disabled = false; setHTML(b, ic('magnifying-glass') + 'ARCA');
      const r = padron(inp.value);
      if (!r) { const ej = Object.keys(DB.padron)[0]; msg.className = 'ayuda'; msg.textContent = 'En la maqueta el padrón tiene pocos CUIT de ejemplo. Probá con ' + cuitFmt(ej) + '.'; return; }
      const razon = $('#' + pref + '-razon', m); if (razon) razon.value = r.razon;
      const iva = $('#' + pref + '-iva', m); if (iva) iva.value = r.iva;
      const dir = $('#' + pref + '-dir', m); if (dir && !dir.value) dir.value = r.dir;
      msg.className = 'ok-txt'; msg.textContent = 'Datos traídos del padrón de ARCA: ' + r.razon + ' · ' + r.iva + '.';
    }, 650);
  }

  /* ================= CONFIGURACIÓN ================= */
  function vConfig(p) {
    const tab = p[1] || 'cac'; migas([['Configuración', '#/config']]);
    const tabs = '<nav class="tabs">' + [['cac', 'Índices CAC', 'chart-line-up'], ['rubros', 'Rubros', 'list-numbers'], ['equipo', 'Equipo y accesos', 'users'], ['general', 'Dólar y valores', 'sliders-horizontal']].map((t) => '<a href="#/config/' + t[0] + '"' + (t[0] === tab ? ' aria-current="page"' : '') + '>' + ic(t[2]) + t[1] + '</a>').join('') + '</nav>';
    let c = '';
    if (tab === 'cac') {
      const base = M.indiceBase(); const lista = DB.indicesCAC.slice().sort((a, b) => b.mes.localeCompare(a.mes));
      const falta = !M.indice(M.mesAnterior(hoy()));
      c = (falta ? '<div class="aviso bad">' + ic('warning') + '<div>Falta el índice de ' + esc(M.mesTxt(M.mesAnterior(hoy()))) + '.</div></div>' : '') +
        '<div class="toolbar"><div class="filtros"><span class="suave">Se cargan una vez por mes y valen para todas las obras. Base de ajuste: ' + esc(M.mesTxt(base.mes)) + '.</span></div><div class="acciones"><button class="btn primary" data-accion="nuevo-indice">' + ic('plus') + 'Cargar índice del mes</button></div></div>' +
        '<div class="tabla-wrap"><table><thead><tr><th>Mes</th><th class="num">Mano de obra</th><th class="num">Variación MO</th><th class="num">Materiales</th><th class="num">Variación materiales</th></tr></thead><tbody>' + lista.map((x) => '<tr><td><b>' + esc(M.mesTxt(x.mes)) + '</b>' + (x.mes === base.mes ? ' ' + badge('Base') : '') + '</td><td class="num">' + fmtInput(x.mo) + '</td><td class="num">' + pct((x.mo / base.mo - 1) * 100) + '</td><td class="num">' + fmtInput(x.mat) + '</td><td class="num">' + pct((x.mat / base.mat - 1) * 100) + '</td></tr>').join('') + '</tbody></table></div>';
    } else if (tab === 'rubros') {
      c = '<div class="toolbar"><div class="filtros"><span class="suave">La plantilla de rubros de la planilla de obra. Cada presupuesto nuevo arranca con esta lista.</span></div><div class="acciones"><button class="btn primary" data-accion="nuevo-rubro">' + ic('plus') + 'Agregar rubro</button></div></div><div class="tabla-wrap"><table><thead><tr><th>N°</th><th>Rubro</th><th class="num">Ítems en presupuestos</th><th class="num">Proveedores</th></tr></thead><tbody>' + DB.rubros.map((r) => '<tr><td>' + esc(r.num) + '</td><td>' + esc(r.nombre) + '</td><td class="num">' + DB.presupuestos.reduce((s, p) => s + p.items.filter((i) => i.rubro === r.id).length, 0) + '</td><td class="num">' + DB.proveedores.filter((p) => p.rubros.includes(r.id)).length + '</td></tr>').join('') + '</tbody></table></div>';
    } else if (tab === 'equipo') {
      const edit = puede('accesos'); const P = DB.permisos; const perfs = ['socio', 'adm', 'arq'];
      const celda = (pf, k, l) => { const fijo = !edit || (pf === 'socio' && (k === 'accesos' || k === 'config')) || (pf !== 'socio' && k === 'accesos'); return '<td class="perm"><input type="checkbox" data-perm="' + pf + '|' + k + '"' + (P[pf][k] ? ' checked' : '') + (fijo ? ' disabled' : '') + ' aria-label="' + esc(PERFIL_TXT[pf] + ': ' + l) + '"></td>'; };
      const gente = DB.equipo.map((u) => {
        const act = u.activo !== false; const yoMismo = u.id === yo().id;
        return '<tr class="' + (act ? '' : 'anulado') + '"><td>' + persona(u.id) + '</td><td>' + (edit && !yoMismo ? '<select class="input" data-perfil-de="' + u.id + '" aria-label="Perfil de ' + esc(u.nombre) + '">' + opciones(perfs.map((pf) => [pf, PERFIL_TXT[pf]]), u.perfil) + '</select>' : badge(PERFIL_TXT[u.perfil])) + '</td><td>' + esc(u.mail) + '</td><td>' + (act ? badge('Con acceso', 'b-ok') : badge('Sin acceso', 'b-bad')) + '</td><td>' + (yoMismo ? '<span class="tenue">Vos</span>' : edit ? '<button type="button" class="btn sm' + (act ? ' peligro' : '') + '" data-accion="acceso-persona" data-id="' + u.id + '">' + (act ? 'Sacar acceso' : 'Devolver acceso') + '</button>' : '') + '</td></tr>';
      }).join('');
      c = '<div class="aviso info">' + ic('shield-check') + '<div>' + (edit ? 'Los socios dan y sacan accesos: cada casilla aplica a todo el perfil al instante. ' : 'Los accesos los manejan los socios. ') + 'Un usuario por persona, así cada carga queda firmada. En el sistema final los permisos se controlan también en el servidor.</div></div>' +
        '<div class="seccion-h"><h2>Personas</h2>' + (edit ? '<button class="btn sm" data-accion="nueva-persona">' + ic('plus') + 'Agregar persona</button>' : '') + '</div><div class="tabla-wrap"><table><thead><tr><th>Persona</th><th>Perfil</th><th>Mail</th><th>Acceso</th><th></th></tr></thead><tbody>' + gente + '</tbody></table></div>' +
        '<div class="sp"></div><div class="seccion-h"><h2>Qué puede hacer cada perfil</h2></div><div class="tabla-wrap"><table class="tabla-perm"><thead><tr><th>Puede</th>' + perfs.map((pf) => '<th class="perm">' + esc(PERFIL_TXT[pf]) + '</th>').join('') + '</tr></thead><tbody>' + PERM_FILAS.map(([k, l]) => '<tr><td>' + esc(l) + '</td>' + perfs.map((pf) => celda(pf, k, l)).join('') + '</tr>').join('') + '<tr><td>Tareas, reuniones y carga de avance</td>' + perfs.map(() => '<td class="perm">' + ic('check') + '</td>').join('') + '</tr></tbody></table></div>';
    } else {
      const g = DB.config; const d = g.dolar; let cuando = '-';
      try { if (d.fecha) cuando = new Date(d.fecha).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (er) { /* nada */ }
      c = '<div class="card"><div class="card-h"><h2>Dólar</h2><span class="sub">Se actualiza solo con la cotización del Banco Nación</span><div class="der"><button class="btn sm" data-accion="actualizar-dolar">' + ic('arrows-clockwise') + 'Actualizar ahora</button></div></div><div class="card-b"><div class="dolar-box"><div><span class="l">Vendedor (el que usa el sistema)</span><b>' + esc(fmt(d.venta)) + '</b></div><div><span class="l">Comprador</span><b>' + (d.compra ? esc(fmt(d.compra)) : '-') + '</b></div><div><span class="l">Actualizado</span><b>' + esc(cuando) + '</b></div></div><p class="tenue m0">Se usa para ponderar el avance y como referencia. Los importes en dólares nunca se suman a pesos.</p></div></div><div class="sp"></div>' +
        '<div class="card"><div class="card-h"><h2>Valores por defecto</h2></div><div class="card-b"><div class="fila-2"><div class="campo"><label for="cf-split">Ajuste CAC: parte mano de obra (%)</label><input class="input" id="cf-split" value="' + fmtInput(g.splitMO) + '" inputmode="decimal"><span class="ayuda">El resto se ajusta por materiales.</span></div><div class="campo"><label for="cf-iva">IVA (%)</label><input class="input" id="cf-iva" value="' + fmtInput(g.iva) + '" inputmode="decimal"></div><div class="campo"><label for="cf-drive">Carpeta de Google Drive</label><input class="input" id="cf-drive" value="' + esc(g.drive) + '"><span class="ayuda">Donde se guardan los PDF y planillas que se exportan desde el sistema.</span></div><div class="campo"><span class="lbl">Honorarios</span><span class="suave">No hay un porcentaje fijo: se define en cada presupuesto.</span></div></div></div><div class="m-f"><button class="btn primary" data-accion="guardar-config">Guardar</button></div></div>' +
        '<div class="sp"></div><div class="card"><div class="card-h"><h2>Datos de esta maqueta</h2></div><div class="card-b"><p class="suave m0">Todo lo que cargues queda guardado en este navegador. Para volver a los datos de ejemplo:</p></div><div class="m-f"><button class="btn peligro" data-accion="restablecer">' + ic('arrow-counter-clockwise') + 'Restablecer datos de ejemplo</button></div></div>';
    }
    return '<div class="encabezado"><div><h1>Configuración</h1><p>Listas y valores que usa todo el sistema. Se editan acá, sin tocar código.</p></div></div>' + tabs + c;
  }

  /* ================= FORMULARIOS ================= */
  function modalObra(id) {
    const o = id ? M.obra(id) : null; const g = DB.config;
    const clientes = DB.clientes.filter((c) => !c.archivado || (o && o.cliente === c.id)).map((c) => [c.id, c.razon]);
    abrirModal(cabModal(o ? 'Editar obra' : 'Nueva obra') + '<div class="m-b">' +
      '<div class="campo"><label for="ob-nombre">Nombre de la obra</label><input class="input" id="ob-nombre" value="' + esc(o ? o.nombre : '') + '" placeholder="Ej.: Marca · Local Recoleta"></div>' +
      '<div class="fila-2"><div class="campo"><label for="ob-cli">Cliente</label><select class="input" id="ob-cli">' + opciones(clientes, o ? o.cliente : '', 'Elegí un cliente') + '</select><span class="ayuda"><a href="#" data-accion="nuevo-cliente" data-volver="obra">Cargar cliente nuevo</a></span></div><div class="campo"><label for="ob-dir">Dirección</label><input class="input" id="ob-dir" value="' + esc(o ? o.dir : '') + '"></div></div>' +
      '<div class="fila-3"><div class="campo"><label for="ob-est">Estado</label><select class="input" id="ob-est">' + opciones(Object.entries(ESTADO_OBRA).map(([k, v]) => [k, v[0]]), o ? o.estado : 'presupuesto') + '</select></div><div class="campo"><label for="ob-ini">Inicio</label><input class="input" type="date" id="ob-ini" value="' + esc(o ? o.inicio : '') + '"></div><div class="campo"><label for="ob-fin">Fin estimado</label><input class="input" type="date" id="ob-fin" value="' + esc(o ? o.fin : '') + '"><span class="ayuda">Opcional.</span></div></div>' +
      '<div class="fila-2"><div class="campo"><label for="ob-split">CAC: % mano de obra</label><input class="input" id="ob-split" inputmode="decimal" value="' + fmtInput(o ? o.splitMO : g.splitMO) + '"></div><div class="campo"><label for="ob-ant">Anticipo %</label><input class="input" id="ob-ant" inputmode="decimal" value="' + fmtInput(o ? o.anticipo.pct : 30) + '"><span class="ayuda">Se descuenta en cada certificado.</span></div></div>' +
      '<div class="campo"><label for="ob-resp">Responsable</label><select class="input" id="ob-resp">' + opciones(DB.equipo.map((u) => [u.id, u.nombre + ' · ' + PERFIL_TXT[u.perfil]]), o ? o.resp : 'u3') + '</select></div>' +
      '</div><div class="m-f"><button class="btn" data-accion="cerrar-modal">Cancelar</button><button class="btn primary" id="ob-ok">' + (o ? 'Guardar' : 'Crear obra') + '</button></div>', (m) => {
      $('#ob-ok', m).addEventListener('click', () => {
        const err = []; const nombre = val(m, '#ob-nombre'); const split = parseNum(val(m, '#ob-split')), ant = parseNum(val(m, '#ob-ant'));
        if (!nombre) err.push('nombre'); if (!val(m, '#ob-cli')) err.push('cliente'); if (!val(m, '#ob-dir')) err.push('dirección');
        if (DB.obras.some((x) => x.id !== id && sinAcentos(x.nombre) === sinAcentos(nombre))) err.push('ya existe una obra con ese nombre');
        if (!(split >= 0 && split <= 100)) err.push('% mano de obra'); if (!(ant >= 0 && ant <= 100)) err.push('anticipo');
        if (val(m, '#ob-est') === 'curso' && !val(m, '#ob-ini')) err.push('fecha de inicio');
        if (val(m, '#ob-fin') && val(m, '#ob-ini') && val(m, '#ob-fin') < val(m, '#ob-ini')) err.push('el fin es anterior al inicio');
        if (!mostrarErrores(m, err)) return;
        const datos = { nombre, cliente: val(m, '#ob-cli'), dir: val(m, '#ob-dir'), estado: val(m, '#ob-est'), inicio: val(m, '#ob-ini'), fin: val(m, '#ob-fin'), splitMO: split, resp: val(m, '#ob-resp') };
        if (o) { Object.assign(o, datos); o.anticipo.pct = ant; log('Editó los datos de la obra', o.id); guardar(); cerrarModal(); render(); toast('Obra guardada.'); return; }
        const nueva = Object.assign({ id: nid('o'), num: ++DB.contadores.obra, anticipo: { pct: ant, fecha: '', comp: '' } }, datos);
        DB.obras.push(nueva); log('Creó la obra ' + nombre, nueva.id); guardar(); cerrarModal(); location.hash = '#/obra/' + nueva.id + '/presupuesto'; toast('Obra creada. Ahora armá el presupuesto.');
      });
    });
  }
  function modalCliente(id, volver) {
    const c = id ? M.cliente(id) : null;
    abrirModal(cabModal(c ? 'Editar cliente' : 'Nuevo cliente') + '<div class="m-b">' +
      '<div class="campo"><label for="cl-razon">Razón social o nombre</label><input class="input" id="cl-razon" value="' + esc(c ? c.razon : '') + '"></div>' +
      '<div class="fila-2"><div class="campo"><label for="cl-iva">Condición frente al IVA</label><select class="input" id="cl-iva">' + opciones(['Responsable inscripto', 'Monotributista', 'Exento', 'Consumidor final'].map((x) => [x, x]), c ? c.iva : 'Responsable inscripto') + '</select></div><div class="campo"><label for="cl-cuit">CUIT</label><div class="cuit-fila"><input class="input" id="cl-cuit" inputmode="numeric" value="' + esc(c ? cuitFmt(c.cuit) : '') + '" placeholder="30-12345678-9"><button type="button" class="btn" id="cl-arca">' + ic('magnifying-glass') + 'ARCA</button></div><span class="ayuda" id="cl-cuit-msg">Se valida el dígito verificador.</span></div></div>' +
      '<div class="fila-2"><div class="campo"><label for="cl-contacto">Contacto</label><input class="input" id="cl-contacto" value="' + esc(c ? c.contacto : '') + '"></div><div class="campo"><label for="cl-tel">Teléfono</label><input class="input" id="cl-tel" value="' + esc(c ? c.tel : '') + '"></div></div>' +
      '<div class="fila-2"><div class="campo"><label for="cl-mail">Mail</label><input class="input" id="cl-mail" type="email" value="' + esc(c ? c.mail : '') + '"></div><div class="campo"><label for="cl-dir">Dirección</label><input class="input" id="cl-dir" value="' + esc(c ? c.dir : '') + '"></div></div>' +
      '</div><div class="m-f"><button class="btn" data-accion="cerrar-modal">Cancelar</button><button class="btn primary" id="cl-ok">Guardar</button></div>', (m) => {
      const msg = () => { const v = val(m, '#cl-cuit'); const e = $('#cl-cuit-msg', m); const inp = $('#cl-cuit', m); if (!v) { e.className = 'ayuda'; e.textContent = val(m, '#cl-iva') === 'Consumidor final' ? 'Opcional para consumidor final.' : 'Obligatorio.'; inp.classList.remove('invalido'); return; } const okk = M.cuitValido(v); e.className = okk ? 'ok-txt' : 'error'; e.textContent = okk ? 'CUIT válido.' : 'CUIT inválido: revisá los números (11 dígitos con el verificador).'; inp.classList.toggle('invalido', !okk); };
      $('#cl-cuit', m).addEventListener('input', msg); $('#cl-iva', m).addEventListener('change', msg); msg();
      $('#cl-arca', m).addEventListener('click', () => consultarArca(m, 'cl'));
      $('#cl-ok', m).addEventListener('click', () => {
        const err = []; const cuit = val(m, '#cl-cuit').replace(/\D/g, ''); const cf = val(m, '#cl-iva') === 'Consumidor final';
        if (!val(m, '#cl-razon')) err.push('razón social');
        if (cuit && !M.cuitValido(cuit)) err.push('CUIT válido'); if (!cuit && !cf) err.push('CUIT');
        if (cuit && DB.clientes.some((x) => x.id !== id && x.cuit === cuit)) err.push('ese CUIT ya está cargado en otro cliente');
        if (val(m, '#cl-mail') && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(val(m, '#cl-mail'))) err.push('mail válido');
        if (!mostrarErrores(m, err)) return;
        const datos = { razon: val(m, '#cl-razon'), cuit, cf, iva: val(m, '#cl-iva'), contacto: val(m, '#cl-contacto'), tel: val(m, '#cl-tel'), mail: val(m, '#cl-mail'), dir: val(m, '#cl-dir') };
        if (c) { Object.assign(c, datos); delete c.aCompletar; log('Editó el cliente ' + c.razon); } else { DB.clientes.push(Object.assign({ id: nid('c'), archivado: false }, datos)); log('Cargó el cliente ' + datos.razon); }
        guardar(); cerrarModal(); toast('Cliente guardado.');
        if (volver === 'obra') modalObra(null); else render();
      });
    });
  }
  function modalProveedor(id) {
    const p = id ? M.prov(id) : null; const sel = new Set(p ? p.rubros : []);
    abrirModal(cabModal(p ? 'Editar proveedor' : 'Nuevo proveedor') + '<div class="m-b">' +
      '<div class="fila-2"><div class="campo"><label for="pv-razon">Razón social o nombre</label><input class="input" id="pv-razon" value="' + esc(p ? p.razon : '') + '"></div><div class="campo"><label for="pv-cuit">CUIT</label><div class="cuit-fila"><input class="input" id="pv-cuit" inputmode="numeric" value="' + esc(p ? cuitFmt(p.cuit) : '') + '"' + (p && p.interno ? ' disabled' : '') + '><button type="button" class="btn" id="pv-arca"' + (p && p.interno ? ' disabled' : '') + '>' + ic('magnifying-glass') + 'ARCA</button></div><span class="ayuda" id="pv-cuit-msg">Obligatorio y validado.</span></div></div>' +
      '<div class="campo"><span class="lbl">Rubros</span><div class="chips" id="pv-rubros">' + DB.rubros.map((r) => '<button type="button" class="chip" data-rubro="' + r.id + '" aria-pressed="' + sel.has(r.id) + '">' + esc(r.nombre) + '</button>').join('') + '</div></div>' +
      '<div class="fila-3"><div class="campo"><label for="pv-contacto">Contacto</label><input class="input" id="pv-contacto" value="' + esc(p ? p.contacto : '') + '"></div><div class="campo"><label for="pv-tel">Teléfono</label><input class="input" id="pv-tel" value="' + esc(p ? p.tel : '') + '"></div><div class="campo"><label for="pv-cbu">CBU</label><input class="input" id="pv-cbu" inputmode="numeric" value="' + esc(p ? p.cbu : '') + '"><span class="ayuda">22 dígitos.</span></div></div>' +
      '</div><div class="m-f"><button class="btn" data-accion="cerrar-modal">Cancelar</button><button class="btn primary" id="pv-ok">Guardar</button></div>', (m) => {
      $('#pv-rubros', m).addEventListener('click', (e) => { const b = e.target.closest('[data-rubro]'); if (!b) return; const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(on)); if (on) sel.add(b.dataset.rubro); else sel.delete(b.dataset.rubro); });
      const msg = () => { const v = val(m, '#pv-cuit'); const e = $('#pv-cuit-msg', m); if (!v) { e.className = 'ayuda'; e.textContent = 'Obligatorio y validado.'; return; } const okk = M.cuitValido(v); e.className = okk ? 'ok-txt' : 'error'; e.textContent = okk ? 'CUIT válido.' : 'CUIT inválido.'; $('#pv-cuit', m).classList.toggle('invalido', !okk); };
      $('#pv-cuit', m).addEventListener('input', msg); msg();
      $('#pv-arca', m).addEventListener('click', () => consultarArca(m, 'pv'));
      $('#pv-ok', m).addEventListener('click', () => {
        const err = []; const cuit = val(m, '#pv-cuit').replace(/\D/g, ''); const interno = p && p.interno; const cbu = val(m, '#pv-cbu').replace(/\D/g, '');
        if (!val(m, '#pv-razon')) err.push('razón social');
        if (!interno && !M.cuitValido(cuit)) err.push('CUIT válido');
        if (cuit && DB.proveedores.some((x) => x.id !== id && x.cuit === cuit)) err.push('ese CUIT ya está cargado');
        if (!sel.size) err.push('al menos un rubro');
        if (cbu && cbu.length !== 22) err.push('CBU de 22 dígitos');
        if (!mostrarErrores(m, err)) return;
        const datos = { razon: val(m, '#pv-razon'), cuit: interno ? '' : cuit, rubros: Array.from(sel), contacto: val(m, '#pv-contacto'), tel: val(m, '#pv-tel'), cbu };
        if (p) { Object.assign(p, datos); delete p.aCompletar; log('Editó el proveedor ' + p.razon); } else { DB.proveedores.push(Object.assign({ id: nid('p'), archivado: false }, datos)); log('Cargó el proveedor ' + datos.razon); }
        guardar(); cerrarModal(); render(); toast('Proveedor guardado.');
      });
    });
  }
  function modalItem(presId, itemId) {
    const p = DB.presupuestos.find((x) => x.id === presId); const i = itemId ? p.items.find((x) => x.id === itemId) : null;
    const provOpts = (rubro) => { const l = DB.proveedores.filter((x) => !x.archivado); const del = l.filter((x) => x.rubros.includes(rubro)); const otros = l.filter((x) => !x.rubros.includes(rubro)); return '<option value="">Sin asignar</option>' + (del.length ? '<optgroup label="Del rubro">' + del.map((x) => '<option value="' + x.id + '">' + esc(x.razon) + '</option>').join('') + '</optgroup>' : '') + '<optgroup label="Otros">' + otros.map((x) => '<option value="' + x.id + '">' + esc(x.razon) + '</option>').join('') + '</optgroup>'; };
    const r0 = i ? i.rubro : (UI.ultimoRubro || 'r01');
    let cot = i && i.cotizaciones ? i.cotizaciones.map((c) => Object.assign({}, c)) : [];
    abrirModal(cabModal(i ? 'Editar ítem' : 'Agregar ítem') + '<div class="m-b">' +
      '<div class="fila-2"><div class="campo"><label for="it-rubro">Rubro</label><select class="input" id="it-rubro">' + opciones(DB.rubros.map((r) => [r.id, r.num + '. ' + r.nombre]), r0) + '</select></div><div class="campo"><label for="it-prov">Proveedor</label><select class="input" id="it-prov">' + provOpts(r0) + '</select></div></div>' +
      '<div class="campo"><label for="it-desc">Descripción</label><input class="input" id="it-desc" value="' + esc(i ? i.desc : '') + '"></div>' +
      '<div class="fila-3"><div class="campo"><label for="it-unidad">Unidad</label><select class="input" id="it-unidad">' + opciones(DB.unidades.map((u) => [u, u]), i ? i.unidad : 'gl') + '</select></div><div class="campo"><label for="it-cant">Cantidad</label><input class="input der" id="it-cant" inputmode="decimal" value="' + (i ? fmtInput(i.cant) : '') + '"></div><div class="campo"><label for="it-mon">Moneda</label><select class="input" id="it-mon">' + opciones([['ARS', 'Pesos'], ['USD', 'Dólares']], i ? i.mon : 'ARS') + '</select></div></div>' +
      '<div class="campo"><span class="lbl">Cotizaciones de proveedores</span><div id="it-cot"></div><span class="ayuda">Cargá las que pediste y elegí una: completa proveedor y costo. Quedan guardadas para comparar.</span></div>' +
      '<div class="fila-4"><div class="campo"><label for="it-costo">Costo unitario</label><input class="input der monto" id="it-costo" inputmode="decimal" value="' + (i ? fmtInput(i.costo) : '') + '"></div><div class="campo"><label for="it-iibb">% IIBB</label><input class="input der" id="it-iibb" inputmode="decimal" value="' + (i ? fmtInput(i.iibb || 0) : '0') + '"></div><div class="campo"><label for="it-interno">% interno</label><input class="input der" id="it-interno" inputmode="decimal" value="' + (i ? fmtInput(i.interno) : '') + '"></div><div class="campo"><label for="it-venta">Precio unitario</label><input class="input der monto" id="it-venta" inputmode="decimal" value="' + (i ? fmtInput(i.venta) : '') + '"></div></div>' +
      '<span class="ayuda">Como en el sistema actual: precio = costo × (1 + % IIBB + % interno). También podés escribir el precio y se recalcula el % interno.</span>' +
      '<label class="check"><input type="checkbox" id="it-solo"' + (i && i.soloCosto ? ' checked' : '') + '>Solo costo: suma al costo de la obra pero no se le cobra al cliente</label>' +
      '<label class="check"><input type="checkbox" id="it-directo"' + (i && i.directo ? ' checked' : '') + '>Lo paga el cliente directo al proveedor: cuenta para la obra, pero no suma honorarios ni pasa por Momo</label>' +
      '<div class="campo"><label for="it-nota">Detalle (lo que antes iba en el comentario de la celda)</label><textarea class="input" id="it-nota" rows="2" placeholder="Ej.: incluye carpeta, demolición de escalera, alquiler de puntales">' + esc(i ? i.nota || '' : '') + '</textarea></div>' +
      '<div class="total-modal"><span>Total del ítem</span><b id="it-total">-</b></div>' +
      '</div><div class="m-f"><button class="btn" data-accion="cerrar-modal">Cancelar</button><button class="btn primary" id="it-ok">Guardar ítem</button></div>', (m) => {
      if (i) $('#it-prov', m).value = i.prov;
      const provs = DB.proveedores.filter((x) => !x.archivado).map((x) => [x.id, x.razon]);
      const pintarCot = () => {
        setHTML($('#it-cot', m), (cot.length ? '<div class="cot-lista">' + cot.map((c, k) => '<div class="cot-fila' + (c.prov === $('#it-prov', m).value && Math.abs(c.monto - (num(m, '#it-costo') || 0)) < 1 ? ' elegida' : '') + '" data-k="' + k + '"><select class="input" data-cot="prov">' + opciones(provs, c.prov, 'Proveedor') + '</select><input class="input der" data-cot="monto" inputmode="decimal" value="' + fmtInput(c.monto) + '" placeholder="Costo unit."><input class="input" data-cot="nota" value="' + esc(c.nota || '') + '" placeholder="Condiciones, plazo"><button type="button" class="btn sm" data-cotelegir="' + k + '">Elegir</button><button type="button" class="btn sm icon ghost" data-cotquitar="' + k + '" aria-label="Quitar cotización">' + ic('x') + '</button></div>').join('') + '</div>' : '') + '<button type="button" class="btn sm" id="it-cot-add">' + ic('plus') + 'Agregar cotización</button>');
        const min = cot.filter((c) => c.monto > 0).reduce((a, c) => (!a || c.monto < a.monto ? c : a), null);
        if (min && cot.length > 1) { const f = $('[data-k="' + cot.indexOf(min) + '"]', m); if (f) f.classList.add('menor'); }
      };
      pintarCot();
      $('#it-cot', m).addEventListener('input', (e) => { const f = e.target.closest('[data-k]'); if (!f) return; const c = cot[Number(f.dataset.k)]; const k = e.target.dataset.cot; c[k] = k === 'monto' ? (parseNum(e.target.value) || 0) : e.target.value; });
      $('#it-cot', m).addEventListener('change', (e) => { const f = e.target.closest('[data-k]'); if (f && e.target.dataset.cot === 'prov') cot[Number(f.dataset.k)].prov = e.target.value; });
      $('#it-cot', m).addEventListener('click', (e) => {
        if (e.target.closest('#it-cot-add')) { cot.push({ prov: '', monto: 0, nota: '' }); pintarCot(); return; }
        const q = e.target.closest('[data-cotquitar]'); if (q) { cot.splice(Number(q.dataset.cotquitar), 1); pintarCot(); return; }
        const el = e.target.closest('[data-cotelegir]'); if (el) { const c = cot[Number(el.dataset.cotelegir)]; if (!c.prov || !(c.monto > 0)) { toast('Completá proveedor y costo de esa cotización.', 'warning'); return; } $('#it-prov', m).value = c.prov; $('#it-costo', m).value = fmtInput(c.monto); desdeCosto(); pintarCot(); }
      });
      $('#it-rubro', m).addEventListener('change', () => { const v = $('#it-prov', m).value; setHTML($('#it-prov', m), provOpts(val(m, '#it-rubro'))); $('#it-prov', m).value = v; });
      const total = () => { const solo = $('#it-solo', m).checked; const t = num(m, '#it-cant') * (solo ? num(m, '#it-costo') : num(m, '#it-venta')); $('#it-total', m).textContent = Number.isFinite(t) ? fmt(t, val(m, '#it-mon')) + (solo ? ' de costo' : $('#it-directo', m).checked ? ' que paga el cliente directo' : '') : '-'; };
      const desdeCosto = () => { const c = num(m, '#it-costo'), ib = parseNum(val(m, '#it-iibb')) || 0, g = parseNum(val(m, '#it-interno')); if (Number.isFinite(c) && Number.isFinite(g)) $('#it-venta', m).value = fmtInput(r2(c * (1 + ib / 100 + g / 100))); total(); };
      ['#it-costo', '#it-iibb', '#it-interno'].forEach((s) => $(s, m).addEventListener('input', desdeCosto));
      $('#it-venta', m).addEventListener('input', () => { const c = num(m, '#it-costo'), v = num(m, '#it-venta'), ib = parseNum(val(m, '#it-iibb')) || 0; if (c > 0 && Number.isFinite(v)) $('#it-interno', m).value = fmtInput(r2((v / c - 1) * 100 - ib)); total(); });
      const modo = () => { const so = $('#it-solo', m).checked, di = $('#it-directo', m).checked; ['#it-iibb', '#it-interno', '#it-venta'].forEach((s) => { $(s, m).disabled = so; }); ['#it-costo', '#it-iibb', '#it-interno'].forEach((s) => { if (di) $(s, m).disabled = true; else if (s === '#it-costo') $(s, m).disabled = false; }); if (di) $('#it-venta', m).disabled = false; total(); };
      $('#it-solo', m).addEventListener('change', () => { if ($('#it-solo', m).checked) $('#it-directo', m).checked = false; modo(); });
      $('#it-directo', m).addEventListener('change', () => { if ($('#it-directo', m).checked) $('#it-solo', m).checked = false; modo(); });
      ['#it-cant', '#it-mon'].forEach((s) => $(s, m).addEventListener('input', total)); modo();
      $('#it-ok', m).addEventListener('click', () => {
        const err = []; const sc = $('#it-solo', m).checked; const di = $('#it-directo', m).checked; const cant = num(m, '#it-cant'), costo = di ? 0 : num(m, '#it-costo'), venta = sc ? 0 : num(m, '#it-venta');
        if (!val(m, '#it-desc')) err.push('descripción'); if (!(cant > 0)) err.push('cantidad'); if (!(costo >= 0)) err.push('costo');
        if (!sc && !(venta > 0)) err.push(di ? 'importe que paga el cliente' : 'precio al cliente'); if (!sc && !di && costo > 0 && venta < costo) err.push('el precio está por debajo del costo');
        if (cot.some((c) => !c.prov || !(c.monto > 0))) err.push('cotizaciones completas (o quitá las vacías)');
        if (!mostrarErrores(m, err)) return;
        const datos = { rubro: val(m, '#it-rubro'), desc: val(m, '#it-desc'), unidad: val(m, '#it-unidad'), cant, costo, venta, iibb: sc || di ? 0 : (parseNum(val(m, '#it-iibb')) || 0), interno: sc || di ? 0 : (parseNum(val(m, '#it-interno')) || 0), soloCosto: sc, directo: di, prov: val(m, '#it-prov'), mon: val(m, '#it-mon'), nota: val(m, '#it-nota'), cotizaciones: cot };
        UI.ultimoRubro = datos.rubro;
        if (i) Object.assign(i, datos); else p.items.push(Object.assign({ id: nid('i') }, datos));
        guardar(); cerrarModal(); render(); toast('Ítem guardado.');
      });
    }, true);
  }
  function verCotizaciones(itemId) {
    const p = DB.presupuestos.find((x) => x.items.some((i) => i.id === itemId)); const i = p.items.find((x) => x.id === itemId);
    const min = Math.min(...i.cotizaciones.map((c) => c.monto));
    abrirModal(cabModal('Cotizaciones · ' + i.desc) + '<div class="m-b"><div class="tabla-wrap"><table><thead><tr><th>Proveedor</th><th>Condiciones</th><th class="num">Costo unit.</th><th class="num">Diferencia</th><th></th></tr></thead><tbody>' + i.cotizaciones.slice().sort((a, b) => a.monto - b.monto).map((c) => '<tr><td><b>' + esc((M.prov(c.prov) || {}).razon) + '</b></td><td class="wrap">' + esc(c.nota || '') + '</td><td class="num">' + fmt(c.monto, i.mon) + '</td><td class="num">' + (c.monto === min ? badge('Más barata', 'b-ok') : '+' + pct((c.monto / min - 1) * 100)) + '</td><td>' + (c.prov === i.prov ? badge('Elegida', 'b-ink', 'check') : '') + '</td></tr>').join('') + '</tbody></table></div>' +
      (p.estado === 'borrador' && puede('editarPres') ? '<p class="suave">Para cambiar la elegida, editá el ítem.</p>' : '<p class="suave">El presupuesto está aprobado: la elección quedó fija en el contrato.</p>') + '</div><div class="m-f">' + (p.estado === 'borrador' && puede('editarPres') ? '<button class="btn" data-accion="editar-item" data-id="' + i.id + '">' + ic('pencil-simple') + 'Editar ítem</button>' : '') + '<button class="btn primary" data-accion="cerrar-modal">Listo</button></div>', null, true);
  }
  function modalCobro(obraId, cargoId, cta) {
    const verSin = puede('sin');
    const obras = obraId ? [M.obra(obraId)] : DB.obras;
    const cargos = []; obras.forEach((o) => M.cargos(o.id).filter((c) => verSin || c.comp !== 'sin').forEach((c) => { const e = M.estadoCargo(c); M.MON.forEach((k) => { if (e.saldo[k] > 0.5) cargos.push({ key: c.id + '|' + k, c, mon: k, saldo: e.saldo[k], obra: o }); }); }));
    if (!cargos.length) { toast('No hay comprobantes con saldo para cobrar.', 'info'); return; }
    const sel0 = cargos.find((x) => x.c.id === cargoId) || (cta && cargos.find((x) => M.ctaDe(x.c) === cta)) || cargos[0];
    abrirModal(cabModal('Registrar cobro') + '<div class="m-b">' +
      '<div class="campo"><label for="cb-cargo">Qué se cobra</label><select class="input" id="cb-cargo">' + opciones(cargos.map((x) => [x.key, (obraId ? '' : x.obra.nombre + ' · ') + x.c.nombre + (verSin ? ' · ' + ctaNombre(M.ctaDe(x.c)) : '') + ' · debe ' + fmt(x.saldo, x.mon)]), sel0.key) + '</select></div>' +
      '<div class="fila-2"><div class="campo"><label for="cb-imp">Importe</label><input class="input der monto" id="cb-imp" inputmode="decimal"><span class="ayuda" id="cb-saldo"></span></div><div class="campo"><label for="cb-fecha">Fecha</label><input class="input" type="date" id="cb-fecha" value="' + hoy() + '"></div></div>' +
      '<div class="campo"><span class="lbl">Medio</span><div class="chips" id="cb-medio">' + [['transferencia', 'Transferencia'], ['efectivo', 'Efectivo'], ['cheque', 'Cheque'], ['echeq', 'E-cheq']].map((x, k) => '<button type="button" class="chip" data-medio="' + x[0] + '" aria-pressed="' + (k === 0) + '">' + x[1] + '</button>').join('') + '</div></div>' +
      '<div id="cb-banco-w" class="campo"><label for="cb-banco">Banco donde entra</label><select class="input" id="cb-banco">' + opciones(DB.bancos.map((b) => [b, b]), 'Banco Galicia') + '</select></div>' +
      '<div id="cb-cheque-w" hidden><div class="fila-3"><div class="campo"><label for="cb-chb">Banco del cheque</label><select class="input" id="cb-chb">' + opciones(DB.bancos.map((b) => [b, b]), '', 'Elegí') + '</select></div><div class="campo"><label for="cb-chn">Número</label><input class="input" id="cb-chn" inputmode="numeric"></div><div class="campo"><label for="cb-chf">Fecha de pago</label><input class="input" type="date" id="cb-chf"></div></div></div>' +
      '</div><div class="m-f"><button class="btn" data-accion="cerrar-modal">Cancelar</button><button class="btn primary" id="cb-ok">Registrar cobro</button></div>', (m) => {
      let medio = 'transferencia';
      const actual = () => cargos.find((x) => x.key === val(m, '#cb-cargo'));
      const pintarSaldo = () => { const x = actual(); $('#cb-imp', m).value = fmtInput(x.saldo); $('#cb-saldo', m).textContent = 'Saldo de este comprobante: ' + fmt(x.saldo, x.mon); };
      $('#cb-cargo', m).addEventListener('change', pintarSaldo); pintarSaldo();
      $('#cb-medio', m).addEventListener('click', (e) => { const b = e.target.closest('[data-medio]'); if (!b) return; medio = b.dataset.medio; $$('[data-medio]', m).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); $('#cb-cheque-w', m).hidden = !(medio === 'cheque' || medio === 'echeq'); $('#cb-banco-w', m).hidden = medio !== 'transferencia'; });
      $('#cb-ok', m).addEventListener('click', () => {
        const x = actual(); const imp = num(m, '#cb-imp'); const err = [];
        if (!(imp > 0)) err.push('importe'); else if (imp > x.saldo + 0.5) err.push('el importe supera el saldo del comprobante (' + fmt(x.saldo, x.mon) + ')');
        if (!val(m, '#cb-fecha')) err.push('fecha');
        const esCh = medio === 'cheque' || medio === 'echeq';
        if (esCh) { if (!val(m, '#cb-chb')) err.push('banco del cheque'); if (!val(m, '#cb-chn')) err.push('número de cheque'); if (!val(m, '#cb-chf')) err.push('fecha de pago del cheque'); if (DB.cheques.some((c) => c.numero === val(m, '#cb-chn') && c.banco === val(m, '#cb-chb'))) err.push('ese cheque ya está cargado'); }
        if (!mostrarErrores(m, err)) return;
        const cb = { id: nid('cb'), obra: x.obra.id, cargo: x.c.id, fecha: val(m, '#cb-fecha'), importe: imp, mon: x.mon, medio, creado: creado() };
        if (medio === 'transferencia') cb.banco = val(m, '#cb-banco');
        if (esCh) { const ch = { id: nid('ch'), tipo: 'tercero', numero: val(m, '#cb-chn'), banco: val(m, '#cb-chb'), librador: M.cliente(x.obra.cliente).razon, importe: imp, emision: val(m, '#cb-fecha'), pago: val(m, '#cb-chf'), estado: 'cartera' }; DB.cheques.push(ch); cb.cheque = ch.id; }
        DB.cobros.push(cb); log('Registró un cobro de ' + fmt(imp, x.mon) + ' por ' + x.c.nombre, x.obra.id, x.c.comp === 'sin'); guardar(); cerrarModal(); cerrarDrawer(); render(); toast('Cobro registrado. El estado del comprobante se actualizó solo.');
      });
    });
  }
  function modalPago(obraId, provId) {
    const obras = obraId ? [M.obra(obraId)] : DB.obras.filter((o) => o.estado !== 'archivada');
    const cartera = DB.cheques.filter((c) => c.tipo === 'tercero' && c.estado === 'cartera');
    abrirModal(cabModal('Registrar pago a proveedor') + '<div class="m-b">' +
      '<div class="fila-2"><div class="campo"><label for="pg-obra">Obra</label><select class="input" id="pg-obra"' + (obraId ? ' disabled' : '') + '>' + opciones(obras.map((o) => [o.id, o.nombre]), obraId || obras[0].id) + '</select></div><div class="campo"><label for="pg-prov">Proveedor</label><select class="input" id="pg-prov"></select></div></div>' +
      '<div class="desglose" id="pg-estado"></div>' +
      '<div class="fila-3"><div class="campo"><label for="pg-mon">Moneda</label><select class="input" id="pg-mon">' + opciones([['ARS', 'Pesos'], ['USD', 'Dólares']], 'ARS') + '</select></div><div class="campo"><label for="pg-imp">Importe</label><input class="input der monto" id="pg-imp" inputmode="decimal"></div><div class="campo"><label for="pg-fecha">Fecha</label><input class="input" type="date" id="pg-fecha" value="' + hoy() + '"></div></div>' +
      '<div class="campo"><span class="lbl">Medio</span><div class="chips" id="pg-medio">' + [['transferencia', 'Transferencia'], ['efectivo', 'Efectivo'], ['cheque-propio', 'Cheque propio'], ['cheque-tercero', 'Endosar cheque de cartera']].map((x, k) => '<button type="button" class="chip" data-medio="' + x[0] + '" aria-pressed="' + (k === 0) + '"' + (x[0] === 'cheque-tercero' && !cartera.length ? ' disabled' : '') + '>' + x[1] + '</button>').join('') + '</div></div>' +
      '<div id="pg-propio" hidden><div class="fila-3"><div class="campo"><label for="pg-chb">Banco</label><select class="input" id="pg-chb">' + opciones(DB.bancos.map((b) => [b, b]), 'Banco Galicia') + '</select></div><div class="campo"><label for="pg-chn">Número</label><input class="input" id="pg-chn" inputmode="numeric"></div><div class="campo"><label for="pg-chf">Fecha de débito</label><input class="input" type="date" id="pg-chf"></div></div></div>' +
      '<div id="pg-endoso" class="campo" hidden><label for="pg-che">Cheque a endosar</label><select class="input" id="pg-che">' + opciones(cartera.map((c) => [c.id, c.banco + ' N° ' + c.numero + ' · ' + fmt(c.importe) + ' · vence ' + fFecha(c.pago)]), '', 'Elegí un cheque') + '</select></div>' +
      '<div class="campo"><label for="pg-det">Detalle</label><input class="input" id="pg-det" placeholder="Ej.: avance tabiques, saldo carpintería"></div>' +
      '<div id="pg-avisos"></div>' +
      '</div><div class="m-f"><button class="btn" data-accion="cerrar-modal">Cancelar</button><button class="btn primary" id="pg-ok">Registrar pago</button></div>', (m) => {
      let medio = 'transferencia';
      const fila = () => M.provDeObra(val(m, '#pg-obra')).find((f) => f.prov === val(m, '#pg-prov'));
      const pintarProvs = () => { const l = M.provDeObra(val(m, '#pg-obra')); const otros = DB.proveedores.filter((p) => !p.archivado && !l.some((f) => f.prov === p.id)); setHTML($('#pg-prov', m), '<optgroup label="De esta obra">' + l.map((f) => '<option value="' + f.prov + '">' + esc(M.prov(f.prov).razon) + '</option>').join('') + '</optgroup><optgroup label="Otros">' + otros.map((p) => '<option value="' + p.id + '">' + esc(p.razon) + '</option>').join('') + '</optgroup>'); if (provId) $('#pg-prov', m).value = provId; pintarEstado(); };
      const pintarEstado = () => { const f = fila(); const k = val(m, '#pg-mon'); if (!f) { setHTML($('#pg-estado', m), '<span class="nota">Proveedor sin ítems en esta obra: el pago queda como gasto suelto de la obra.</span>'); return; } setHTML($('#pg-estado', m), '<span>Pactado</span><span class="r">' + fmt(f.pactado[k], k) + '</span><span>Certificado a la fecha</span><span class="r">' + fmt(f.devengado[k], k) + '</span><span>Pagado</span><span class="r">' + fmt(f.pagado[k], k) + '</span><span class="sep"></span><span class="total">A pagar por avance</span><span class="r total">' + fmt(Math.max(0, f.aPagar[k]), k) + '</span>'); if (!$('#pg-imp', m).value && f.aPagar[k] > 0) $('#pg-imp', m).value = fmtInput(f.aPagar[k]); avisos(); };
      const avisos = () => {
        const f = fila(); const k = val(m, '#pg-mon'); const imp = num(m, '#pg-imp'); const a = [];
        if (f && imp > Math.max(0, f.aPagar[k]) + 0.5) a.push('<div class="aviso warn">' + ic('warning') + '<div>Estás pagando más de lo certificado a este proveedor (adelanto de ' + fmt(imp - Math.max(0, f.aPagar[k]), k) + '). Se puede, pero queda marcado.</div></div>');
        const dup = DB.pagos.find((p) => !p.anulado && p.prov === val(m, '#pg-prov') && Math.abs(p.importe - imp) < 1 && Math.abs(M.dias(p.fecha)) <= 7);
        if (dup) a.push('<div class="aviso bad">' + ic('copy') + '<div>Ya hay un pago igual a este proveedor el ' + fFecha(dup.fecha) + ' (' + fmt(dup.importe, dup.mon) + '). ¿No está repetido?</div></div>');
        setHTML($('#pg-avisos', m), a.join(''));
      };
      pintarProvs();
      $('#pg-obra', m).addEventListener('change', pintarProvs); $('#pg-prov', m).addEventListener('change', () => { $('#pg-imp', m).value = ''; pintarEstado(); }); $('#pg-mon', m).addEventListener('change', () => { $('#pg-imp', m).value = ''; pintarEstado(); }); $('#pg-imp', m).addEventListener('input', avisos);
      $('#pg-che', m).addEventListener('change', () => { const c = M.cheque(val(m, '#pg-che')); if (c) { $('#pg-imp', m).value = fmtInput(c.importe); avisos(); } });
      $('#pg-medio', m).addEventListener('click', (e) => { const b = e.target.closest('[data-medio]'); if (!b || b.disabled) return; medio = b.dataset.medio; $$('[data-medio]', m).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); $('#pg-propio', m).hidden = medio !== 'cheque-propio'; $('#pg-endoso', m).hidden = medio !== 'cheque-tercero'; if (medio.startsWith('cheque')) $('#pg-mon', m).value = 'ARS'; });
      $('#pg-ok', m).addEventListener('click', () => {
        const imp = num(m, '#pg-imp'); const err = [];
        if (!val(m, '#pg-prov')) err.push('proveedor'); if (!(imp > 0)) err.push('importe'); if (!val(m, '#pg-fecha')) err.push('fecha');
        if (medio === 'cheque-propio') { if (!val(m, '#pg-chn')) err.push('número de cheque'); if (!val(m, '#pg-chf')) err.push('fecha de débito'); if (DB.cheques.some((c) => c.tipo === 'propio' && c.numero === val(m, '#pg-chn') && c.banco === val(m, '#pg-chb'))) err.push('ese número de cheque ya se usó'); }
        if (medio === 'cheque-tercero') { const c = M.cheque(val(m, '#pg-che')); if (!c) err.push('cheque a endosar'); else if (Math.abs(c.importe - imp) > 0.5) err.push('el importe tiene que ser el del cheque'); }
        if (!mostrarErrores(m, err)) return;
        const pg = { id: nid('pg'), obra: val(m, '#pg-obra'), prov: val(m, '#pg-prov'), fecha: val(m, '#pg-fecha'), importe: imp, mon: val(m, '#pg-mon'), medio, detalle: val(m, '#pg-det'), creado: creado() };
        if (medio === 'transferencia') pg.banco = 'Banco Galicia';
        if (medio === 'cheque-propio') { const ch = { id: nid('ch'), tipo: 'propio', numero: val(m, '#pg-chn'), banco: val(m, '#pg-chb'), librador: 'Momo Arquitectura', importe: imp, emision: pg.fecha, pago: val(m, '#pg-chf'), estado: 'emitido' }; DB.cheques.push(ch); pg.cheque = ch.id; }
        if (medio === 'cheque-tercero') { const ch = M.cheque(val(m, '#pg-che')); ch.estado = 'endosado'; pg.cheque = ch.id; }
        DB.pagos.push(pg); log('Registró un pago a ' + M.prov(pg.prov).razon + ' por ' + fmt(imp, pg.mon) + ' (' + medioTxt(pg) + ')', pg.obra); guardar(); cerrarModal(); render(); toast('Pago registrado.');
      });
    });
  }
  const origenTxt = (o) => !o || o === 'estudio' ? 'Del estudio' : o.startsWith('socio:') ? 'Plata personal de ' + ((M.usuario(o.slice(6)) || {}).nombre || '') : o.startsWith('obra:') ? 'De la obra ' + ((M.obra(o.slice(5)) || {}).nombre || '') : o;
  function modalCaja(tipo) {
    const gasto = tipo === 'gasto'; const saldo = M.cajaSaldo();
    const obras = DB.obras.filter((o) => o.estado === 'curso' || o.estado === 'presupuesto');
    const origenes = [['estudio', 'Del estudio (efectivo de Momo)']].concat(activos().filter((u) => u.perfil === 'socio').map((u) => ['socio:' + u.id, 'Plata personal de ' + u.nombre])).concat(obras.map((o) => ['obra:' + o.id, 'De la obra ' + o.nombre]));
    abrirModal(cabModal(gasto ? 'Gasto de caja chica' : 'Reponer caja chica') + '<div class="m-b">' +
      (gasto ? '<div class="campo"><label for="cj-imputa">Es para</label><select class="input" id="cj-imputa">' + opciones([['oficina', 'Gastos de oficina (no es de una obra)']].concat(obras.map((o) => [o.id, 'Obra: ' + o.nombre])), 'oficina') + '</select><span class="ayuda">Si es de una obra, suma a su costo real.</span></div>'
        : '<div class="campo"><label for="cj-origen">De dónde sale la plata</label><select class="input" id="cj-origen">' + opciones(origenes, 'estudio') + '</select><span class="ayuda">Si la pone un socio de su bolsillo, queda registrado como aporte suyo.</span></div>') +
      '<div class="campo"><label for="cj-desc">Concepto</label><input class="input" id="cj-desc" placeholder="' + (gasto ? 'Ej.: flete, ferretería, cadetería' : 'Opcional') + '"></div><div class="fila-2"><div class="campo"><label for="cj-imp">Importe</label><input class="input der monto" id="cj-imp" inputmode="decimal"></div><div class="campo"><label for="cj-fecha">Fecha</label><input class="input" type="date" id="cj-fecha" value="' + hoy() + '"></div></div><div class="campo"><label for="cj-resp">Responsable</label><select class="input" id="cj-resp">' + opciones(activos().map((u) => [u.id, u.nombre]), UI.usuario) + '</select></div>' + (gasto ? '<p class="tenue">Saldo de la caja: ' + fmt(saldo) + '.</p>' : '') + '</div><div class="m-f"><button class="btn" data-accion="cerrar-modal">Cancelar</button><button class="btn primary" id="cj-ok">Guardar</button></div>', (m) => {
      $('#cj-ok', m).addEventListener('click', () => {
        const imp = num(m, '#cj-imp'); const err = []; if (!val(m, '#cj-desc') && gasto) err.push('concepto'); if (!(imp > 0)) err.push('importe'); else if (gasto && imp > saldo + 0.5) err.push('no alcanza el saldo de la caja (' + fmt(saldo) + '): primero reponela');
        if (!mostrarErrores(m, err)) return;
        const mov = { id: nid('cc'), fecha: val(m, '#cj-fecha'), tipo, desc: val(m, '#cj-desc') || 'Reposición', importe: imp, resp: val(m, '#cj-resp'), creado: creado() };
        if (gasto) mov.imputa = val(m, '#cj-imputa'); else mov.origen = val(m, '#cj-origen');
        DB.caja.push(mov); const obraLog = gasto ? (mov.imputa !== 'oficina' ? mov.imputa : '') : (mov.origen.startsWith('obra:') ? mov.origen.slice(5) : '');
        log((gasto ? 'Cargó un gasto de caja chica: ' + mov.desc : 'Repuso la caja chica con ' + fmt(imp) + ' (' + origenTxt(mov.origen).toLowerCase() + ')'), obraLog); guardar(); cerrarModal(); render(); toast('Caja chica actualizada.');
      });
    });
  }
  /* ================= CAJA CHICA (una sola, del estudio) ================= */
  function vCaja() {
    migas([['Caja chica', '#/caja']]);
    const f = UI.caja || (UI.caja = { imputa: '' }); const saldo = M.cajaSaldo(); const mes = hoy().slice(0, 7);
    const vivos = DB.caja.filter((c) => !c.anulado);
    const gastMes = vivos.filter((c) => c.tipo === 'gasto' && c.fecha.slice(0, 7) === mes).reduce((s, c) => s + c.importe, 0);
    const aport = M.cajaAportes(); const totAp = Object.values(aport).reduce((s, v) => s + v, 0);
    const destino = (c) => c.tipo === 'reposicion' ? origenTxt(c.origen) : (!c.imputa || c.imputa === 'oficina' ? 'Gastos de oficina' : 'Obra: ' + ((M.obra(c.imputa) || {}).nombre || ''));
    const lista = M.cajaMovs().filter((c) => !f.imputa || (f.imputa === 'reposicion' ? c.tipo === 'reposicion' : c.tipo === 'gasto' && (c.imputa || 'oficina') === f.imputa));
    const filas = lista.map((c) => '<tr class="' + (c.anulado ? 'anulado' : '') + '"><td>' + fFecha(c.fecha) + '</td><td class="wrap">' + esc(c.desc) + '</td><td>' + (c.tipo === 'gasto' ? 'Gasto' : badge('Reposición', 'b-ok')) + '</td><td>' + esc(destino(c)) + '</td><td>' + persona(c.resp) + '</td><td class="num"><b>' + (c.tipo === 'gasto' ? '-' : '+') + fmt(c.importe) + '</b></td><td>' + (c.anulado ? badge('Anulado') : (c.tipo === 'reposicion' && !puede('plata') ? '' : '<button class="btn sm ghost" data-accion="anular-caja" data-id="' + c.id + '">Anular</button>')) + '</td></tr>').join('');
    const opts = [['', 'Todos los movimientos'], ['reposicion', 'Reposiciones'], ['oficina', 'Gastos de oficina']].concat(DB.obras.filter((o) => o.estado !== 'archivada' || vivos.some((c) => c.imputa === o.id)).map((o) => [o.id, 'Obra: ' + o.nombre]));
    const apTxt = Object.keys(aport).map((u) => ((M.usuario(u) || {}).nombre || '') + ' ' + fmt(aport[u])).join(' · ');
    return '<div class="encabezado"><div><h1>Caja chica</h1><p>Una sola caja del estudio, que arranca en $ 0. Se repone con plata del estudio, de una obra o de los socios, y cada gasto se imputa a una obra o a la oficina.</p></div><div class="acciones">' + (puede('plata') ? '<button class="btn" data-accion="nueva-caja" data-tipo="reposicion">' + ic('arrow-circle-up') + 'Reponer</button>' : '') + '<button class="btn primary" data-accion="nueva-caja" data-tipo="gasto">' + ic('plus') + 'Cargar gasto</button></div></div>' +
      '<div class="resumen-grid">' + cifraH('Saldo de la caja', esc(fmt(saldo)), 'Reposiciones menos gastos') + cifraH('Gastado este mes', esc(fmt(gastMes)), 'En obras y oficina') + cifraH('Puesto por los socios', esc(fmt(totAp)), apTxt || 'Nadie puso plata propia todavía') + '</div>' +
      '<div class="toolbar"><div class="filtros"><select class="input" id="f-caja" aria-label="Filtrar movimientos">' + opciones(opts, f.imputa) + '</select></div><div class="acciones">' + btnDrive('Caja chica / Movimientos.xlsx') + '</div></div>' +
      (filas ? '<div class="tabla-wrap"><table><thead><tr><th>Fecha</th><th>Concepto</th><th>Tipo</th><th>Imputación</th><th>Responsable</th><th class="num">Importe</th><th></th></tr></thead><tbody>' + filas + '</tbody></table></div>' : '<div class="card">' + vacio('wallet', 'Sin movimientos con ese filtro.') + '</div>');
  }
  /* ================= SEGUROS ================= */
  const SEG_TIPOS = [['ap', 'Personas: equipo del estudio', 'users-three'], ['temporal', 'Personas: temporales de obra', 'hard-hat'], ['auto', 'Autos', 'car'], ['oficina', 'Oficina', 'storefront']];
  const segTipo = (k) => (SEG_TIPOS.find((t) => t[0] === k) || [k, k])[1];
  function textoPedido(q) {
    const pr = DB.config.productor; const o = q.obra && M.obra(q.obra);
    return 'Hola' + (pr.nombre ? ' ' + pr.nombre.split(' ')[0] : '') + ', te escribo de Momo Arquitectura. Necesitamos cobertura de ' + segTipo(q.tipo).toLowerCase() + (o ? ' para la obra ' + o.nombre + ' (' + o.dir + ')' : '') + '.\n' +
      'Vigencia: del ' + fFecha(q.desde) + ' al ' + fFecha(q.hasta) + '.\n' + ((q.personas || []).length ? 'Personas:\n' + q.personas.map((p) => '- ' + p[0] + (p[1] ? ', DNI ' + p[1] : '')).join('\n') + '\n' : '') + (q.detalle ? 'Detalle: ' + q.detalle + '\n' : '') + 'Gracias.';
  }
  function urlPedido(q, canal) {
    const pr = DB.config.productor; const txt = textoPedido(q);
    if (canal === 'Mail') return 'mailto:' + (pr.mail || '') + '?subject=' + encodeURIComponent('Pedido de cobertura · ' + segTipo(q.tipo)) + '&body=' + encodeURIComponent(txt);
    let tel = String(pr.tel || '').replace(/\D/g, ''); if (tel.length === 10) tel = '549' + tel;
    return 'https://wa.me/' + tel + '?text=' + encodeURIComponent(txt);
  }
  function vSeguros() {
    migas([['Seguros', '#/seguros']]);
    const vivos = DB.seguros.filter((s) => !s.baja && !(s.reemplazo && M.dias(s.hasta) < 0)); const est = (s) => M.estadoSeguro(s);
    const venc = vivos.filter((s) => est(s).k === 'vencido').length, porv = vivos.filter((s) => est(s).k === 'porvencer').length;
    const pend = DB.solicitudesSeguro.filter((q) => q.estado === 'enviada'); const pr = DB.config.productor;
    const kpis = '<div class="kpis" data-stagger>' + kpi('shield-check', 'Pólizas vigentes', String(vivos.filter((s) => ['vigente', 'porvencer', 'futuro'].includes(est(s).k)).length), 'personas, autos y oficina') + kpi('clock', 'Por vencer', String(porv), 'en los próximos 30 días', porv > 0) + kpi('shield-warning', 'Vencidas', String(venc), venc ? 'renovar o dar de baja' : 'ninguna', venc > 0) + kpi('paper-plane-tilt', 'Pedidos al productor', String(pend.length), pend.length ? 'esperando la póliza' : 'nada pendiente') + '</div>';
    const pedidos = pend.length ? '<div class="card"><div class="card-h"><h2>Pedidos enviados al productor</h2><span class="sub">Cuando llega la póliza, se carga y reemplaza a la anterior</span></div><div class="card-b"><ul class="alertas">' + pend.map((q) => { const o = q.obra && M.obra(q.obra); return '<li><span class="ic">' + ic('paper-plane-tilt') + '</span><div><div class="t">' + esc(segTipo(q.tipo) + (o ? ' · ' + o.nombre : '')) + '</div><div class="s">' + esc('Del ' + fFecha(q.desde) + ' al ' + fFecha(q.hasta) + ((q.personas || []).length ? ' · ' + q.personas.length + (q.personas.length === 1 ? ' persona' : ' personas') : '') + ' · pedido por ' + q.canal + ' ' + fRel(q.creado.ts)) + '</div></div><div class="acc-fila"><a class="btn sm ghost" href="' + esc(urlPedido(q, q.canal)) + '" target="_blank" rel="noopener">Reenviar</a><button type="button" class="btn sm" data-accion="cargar-poliza" data-sol="' + q.id + '">Llegó la póliza</button></div></li>'; }).join('') + '</ul></div></div><div class="sp"></div>' : '';
    const grupos = SEG_TIPOS.map(([k, t, i]) => {
      const l = vivos.filter((s) => s.tipo === k).sort((a, b) => a.hasta.localeCompare(b.hasta)); if (!l.length) return '';
      return '<div class="seccion-h"><h2>' + ic(i) + ' ' + esc(t) + '</h2></div><div class="tabla-wrap"><table><thead><tr><th>Cobertura</th><th>Póliza</th><th>Vigencia</th><th>Estado</th><th></th></tr></thead><tbody>' + l.map((s) => { const e = est(s); const pedido = pend.some((q) => q.renueva ? q.renueva === s.id : q.tipo === s.tipo && (q.obra || '') === (s.obra || '')); const renovada = s.reemplazo && DB.seguros.find((y) => y.id === s.reemplazo); return '<tr><td class="wrap"><b>' + esc(s.desc) + '</b><span class="sec">' + esc(s.cubre || '') + ((s.personas || []).length ? ': ' + esc(s.personas.map((p) => p[0]).join(', ')) : '') + '</span></td><td>' + esc(s.aseguradora) + '<span class="sec">N° ' + esc(s.poliza) + '</span></td><td>' + fFecha(s.desde) + ' al ' + fFecha(s.hasta) + '</td><td>' + badge(e.txt, e.cls) + (pedido ? ' ' + badge('Renovación pedida', 'b-info') : '') + (renovada ? ' ' + badge('Renovada desde el ' + fFecha(renovada.desde), 'b-ok') : '') + '</td><td><div class="acc-fila">' + (pedido || renovada ? '' : '<button type="button" class="btn sm" data-accion="pedir-seguro" data-renueva="' + s.id + '">' + (e.k === 'vencido' || e.k === 'porvencer' ? 'Renovar' : 'Pedir cambio') + '</button>') + (e.k === 'vencido' ? '<button type="button" class="btn sm ghost" data-accion="baja-seguro" data-id="' + s.id + '">Dar de baja</button>' : '') + '</div></td></tr>'; }).join('') + '</tbody></table></div><div class="sp"></div>';
    }).join('');
    const prCard = '<div class="card"><div class="card-h"><h2>Productor de seguros</h2><span class="sub">Los pedidos le llegan directo por WhatsApp o mail</span><div class="der"><button class="btn sm" data-accion="editar-productor">' + ic('pencil-simple') + 'Editar</button></div></div><div class="card-b">' + (pr.nombre || pr.tel || pr.mail ? '<dl class="kv"><dt>Nombre</dt><dd>' + esc(pr.nombre || '-') + '</dd><dt>WhatsApp</dt><dd>' + esc(pr.tel || '-') + '</dd><dt>Mail</dt><dd>' + esc(pr.mail || '-') + '</dd></dl>' : '<div class="aviso warn">' + ic('warning') + '<div>Falta cargar el contacto del productor para que los pedidos le lleguen directo.</div></div>') + '</div></div>';
    return '<div class="encabezado"><div><h1>Seguros</h1><p>Personas (equipo fijo y temporales de cada obra), autos y oficina, con sus vigencias. Los pedidos de cobertura salen de acá directo al productor.</p></div><div class="acciones"><button class="btn primary" data-accion="pedir-seguro">' + ic('paper-plane-tilt') + 'Pedir cobertura</button></div></div>' + (pr.nombre || pr.tel || pr.mail ? '' : '<div class="aviso warn">' + ic('warning') + '<div>Falta cargar el contacto del productor de seguros: sin eso, los pedidos se abren para elegir a quién mandarlos. <button type="button" class="btn sm" data-accion="editar-productor">Cargar contacto</button></div></div>') + kpis + pedidos + grupos + prCard;
  }
  const parsePersonas = (txt) => txt.split(/\n+/).map((l) => l.trim()).filter(Boolean).map((l) => { const mm = l.match(/^(.*?)[\s,;\-–]*(?:DNI\s*)?([\d.]{7,11})\s*$/i); return mm ? [mm[1].trim(), mm[2]] : [l, '']; });
  function modalPedidoSeguro(renuevaId) {
    const ant = renuevaId ? DB.seguros.find((s) => s.id === renuevaId) : null; const pr = DB.config.productor;
    const obras = DB.obras.filter((o) => o.estado === 'curso' || o.estado === 'presupuesto');
    const desde0 = ant && M.dias(ant.hasta) >= 0 ? ant.hasta : hoy();
    abrirModal(cabModal(ant ? 'Renovar: ' + ant.desc : 'Pedir cobertura') + '<div class="m-b">' +
      '<div class="fila-2"><div class="campo"><label for="ps-tipo">Qué hay que asegurar</label><select class="input" id="ps-tipo">' + opciones(SEG_TIPOS.map((t) => [t[0], t[1]]), ant ? ant.tipo : 'temporal') + '</select></div><div class="campo" id="ps-obra-w"><label for="ps-obra">Obra</label><select class="input" id="ps-obra">' + opciones(obras.map((o) => [o.id, o.nombre]), ant ? ant.obra : '', 'Elegí la obra') + '</select></div></div>' +
      '<div class="fila-2"><div class="campo"><label for="ps-desde">Desde</label><input class="input" type="date" id="ps-desde" value="' + esc(desde0) + '"></div><div class="campo"><label for="ps-hasta">Hasta</label><input class="input" type="date" id="ps-hasta" value="' + esc(ant ? (() => { const d = new Date(desde0 + 'T12:00:00'); d.setFullYear(d.getFullYear() + (ant.tipo === 'temporal' ? 0 : 1)); if (ant.tipo === 'temporal') d.setMonth(d.getMonth() + 2); return d.toISOString().slice(0, 10); })() : '') + '"></div></div>' +
      '<div class="campo" id="ps-pers-w"><label for="ps-pers">Personas (nombre y DNI, una por renglón)</label><textarea class="input" id="ps-pers" rows="3" placeholder="Ramón Gauna, 30.118.442">' + esc(ant && ant.personas ? ant.personas.map((p) => p[0] + (p[1] ? ', ' + p[1] : '')).join('\n') : '') + '</textarea></div>' +
      '<div class="campo"><label for="ps-det">Detalle</label><input class="input" id="ps-det" value="' + esc(ant ? 'Renovación de la póliza ' + ant.poliza : '') + '" placeholder="Ej.: patente y modelo, suma asegurada, tareas en altura"></div>' +
      '<div class="campo"><span class="lbl">Enviar por</span><div class="chips" id="ps-canal"><button type="button" class="chip" data-canal="WhatsApp" aria-pressed="true">' + ic('whatsapp-logo') + 'WhatsApp</button><button type="button" class="chip" data-canal="Mail" aria-pressed="false">' + ic('envelope-simple') + 'Mail</button></div><span class="ayuda">' + (pr.nombre || pr.tel || pr.mail ? 'Le llega a ' + esc(pr.nombre || 'el productor') + ' con todos los datos armados.' : 'Todavía no está cargado el contacto del productor: se abre el mensaje para elegir a quién mandarlo.') + '</span></div>' +
      '</div><div class="m-f"><button class="btn" data-accion="cerrar-modal">Cancelar</button><button class="btn primary" id="ps-ok">' + ic('paper-plane-tilt') + 'Enviar pedido</button></div>', (m) => {
      let canal = 'WhatsApp';
      const vis = () => { const t = val(m, '#ps-tipo'); $('#ps-obra-w', m).hidden = t !== 'temporal'; $('#ps-pers-w', m).hidden = !(t === 'temporal' || t === 'ap'); };
      $('#ps-tipo', m).addEventListener('change', vis); vis();
      $('#ps-canal', m).addEventListener('click', (ev) => { const b = ev.target.closest('[data-canal]'); if (!b) return; canal = b.dataset.canal; $$('[data-canal]', m).forEach((y) => y.setAttribute('aria-pressed', String(y === b))); });
      $('#ps-ok', m).addEventListener('click', () => {
        const tipo = val(m, '#ps-tipo'); const err = []; const pers = parsePersonas($('#ps-pers', m).value);
        if (tipo === 'temporal' && !val(m, '#ps-obra')) err.push('obra'); if (!val(m, '#ps-desde')) err.push('desde'); if (!val(m, '#ps-hasta')) err.push('hasta');
        if (val(m, '#ps-desde') && val(m, '#ps-hasta') && val(m, '#ps-hasta') < val(m, '#ps-desde')) err.push('el hasta es anterior al desde');
        if ((tipo === 'temporal' || tipo === 'ap') && !pers.length) err.push('al menos una persona');
        if (!mostrarErrores(m, err)) return;
        const q = { id: nid('ss'), tipo, obra: tipo === 'temporal' ? val(m, '#ps-obra') : '', desde: val(m, '#ps-desde'), hasta: val(m, '#ps-hasta'), personas: tipo === 'temporal' || tipo === 'ap' ? pers : [], detalle: val(m, '#ps-det'), estado: 'enviada', canal, creado: creado() };
        if (ant) q.renueva = ant.id;
        DB.solicitudesSeguro.push(q); log('Pidió cobertura al productor: ' + segTipo(tipo) + ' (' + canal + ')', q.obra); guardar(); cerrarModal(); render();
        window.open(urlPedido(q, canal), '_blank', 'noopener');
        toast('Pedido armado y abierto en ' + canal + '. Cuando llegue la póliza, cargala desde Seguros.', 'paper-plane-tilt');
      });
    });
  }
  function modalPoliza(solId) {
    const q = DB.solicitudesSeguro.find((x) => x.id === solId); const o = q.obra && M.obra(q.obra);
    abrirModal(cabModal('Cargar póliza') + '<div class="m-b"><p class="suave">' + esc(segTipo(q.tipo) + (o ? ' · ' + o.nombre : '')) + '. Queda vigente y reemplaza a la anterior.</p><div class="fila-2"><div class="campo"><label for="po-ase">Aseguradora</label><input class="input" id="po-ase" value="Federación Patronal"></div><div class="campo"><label for="po-num">N° de póliza</label><input class="input" id="po-num"></div></div><div class="fila-2"><div class="campo"><label for="po-desde">Desde</label><input class="input" type="date" id="po-desde" value="' + esc(q.desde) + '"></div><div class="campo"><label for="po-hasta">Hasta</label><input class="input" type="date" id="po-hasta" value="' + esc(q.hasta) + '"></div></div><div class="campo"><label for="po-cubre">Qué cubre</label><input class="input" id="po-cubre" value="' + esc((q.personas || []).length ? q.personas.length + (q.personas.length === 1 ? ' persona' : ' personas') : '') + '"></div></div><div class="m-f"><button class="btn" data-accion="cerrar-modal">Cancelar</button><button class="btn primary" id="po-ok">Guardar póliza</button></div>', (m) => {
      $('#po-ok', m).addEventListener('click', () => {
        const err = []; if (!val(m, '#po-ase')) err.push('aseguradora'); if (!val(m, '#po-num')) err.push('número de póliza'); if (!val(m, '#po-desde') || !val(m, '#po-hasta')) err.push('vigencia');
        if (val(m, '#po-desde') && val(m, '#po-hasta') && val(m, '#po-hasta') <= val(m, '#po-desde')) err.push('el hasta tiene que ser posterior al desde');
        if (!mostrarErrores(m, err)) return;
        const s = { id: nid('sg'), tipo: q.tipo, desc: segTipo(q.tipo) + (o ? ' · ' + o.nombre : ''), obra: q.obra || '', aseguradora: val(m, '#po-ase'), poliza: val(m, '#po-num'), desde: val(m, '#po-desde'), hasta: val(m, '#po-hasta'), cubre: val(m, '#po-cubre'), personas: q.personas || [] };
        DB.seguros.forEach((x) => { if (!x.baja && (x.id === q.renueva || (!q.renueva && x.tipo === q.tipo && (x.obra || '') === (q.obra || '') && M.estadoSeguro(x).k === 'vencido'))) { if (M.dias(x.hasta) < 0) x.baja = creado(); else x.reemplazo = s.id; } });
        DB.seguros.push(s); q.estado = 'recibida'; q.seguro = s.id; log('Cargó la póliza ' + s.poliza + ' (' + s.desc + ')', s.obra); guardar(); cerrarModal(); render(); toast('Póliza cargada. Vigente hasta el ' + fFecha(s.hasta) + '.', 'shield-check');
      });
    });
  }
  function modalProductor() {
    const pr = DB.config.productor;
    abrirModal(cabModal('Productor de seguros') + '<div class="m-b"><div class="campo"><label for="pd-nom">Nombre</label><input class="input" id="pd-nom" value="' + esc(pr.nombre) + '"></div><div class="fila-2"><div class="campo"><label for="pd-tel">WhatsApp</label><input class="input" id="pd-tel" inputmode="tel" value="' + esc(pr.tel) + '" placeholder="11 5555-5555"></div><div class="campo"><label for="pd-mail">Mail</label><input class="input" id="pd-mail" type="email" value="' + esc(pr.mail) + '"></div></div></div><div class="m-f"><button class="btn" data-accion="cerrar-modal">Cancelar</button><button class="btn primary" id="pd-ok">Guardar</button></div>', (m) => {
      $('#pd-ok', m).addEventListener('click', () => {
        if (val(m, '#pd-mail') && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(val(m, '#pd-mail'))) { mostrarErrores(m, ['mail válido']); return; }
        DB.config.productor = { nombre: val(m, '#pd-nom'), tel: val(m, '#pd-tel'), mail: val(m, '#pd-mail') }; log('Actualizó el contacto del productor de seguros'); guardar(); cerrarModal(); render(); toast('Productor guardado.');
      });
    });
  }
  function modalPersona() {
    abrirModal(cabModal('Agregar persona') + '<div class="m-b"><div class="fila-2"><div class="campo"><label for="pe-nom">Nombre</label><input class="input" id="pe-nom"></div><div class="campo"><label for="pe-ape">Apellido</label><input class="input" id="pe-ape"></div></div><div class="fila-2"><div class="campo"><label for="pe-mail">Mail</label><input class="input" id="pe-mail" type="email"></div><div class="campo"><label for="pe-perf">Perfil</label><select class="input" id="pe-perf">' + opciones([['arq', PERFIL_TXT.arq], ['adm', PERFIL_TXT.adm]].concat(perfil() === 'socio' ? [['socio', PERFIL_TXT.socio]] : []), 'arq') + '</select></div></div><p class="tenue">En el sistema final le llega un mail para crear su contraseña.</p></div><div class="m-f"><button class="btn" data-accion="cerrar-modal">Cancelar</button><button class="btn primary" id="pe-ok">Agregar</button></div>', (m) => {
      $('#pe-ok', m).addEventListener('click', () => {
        const err = []; const mail = val(m, '#pe-mail'); if (!val(m, '#pe-nom')) err.push('nombre'); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) err.push('mail válido'); else if (DB.equipo.some((u) => u.mail === mail)) err.push('ese mail ya tiene usuario');
        if (!mostrarErrores(m, err)) return;
        const u = { id: nid('u'), nombre: val(m, '#pe-nom'), apellido: val(m, '#pe-ape'), perfil: val(m, '#pe-perf'), mail, activo: true };
        DB.equipo.push(u); log('Dio acceso a ' + u.nombre + ' como ' + PERFIL_TXT[u.perfil]); guardar(); cerrarModal(); pintarVerComo(); render(); toast(u.nombre + ' ya tiene acceso.', 'user');
      });
    });
  }
  /* dólar Banco Nación (vendedor), automático */
  function actualizarDolar(manual) {
    if (!window.fetch) return;
    fetch('https://dolarapi.com/v1/dolares/oficial', { cache: 'no-store' }).then((r) => { if (!r.ok) throw new Error('http'); return r.json(); }).then((d) => {
      const v = Number(d.venta), c = Number(d.compra); if (!(v > 0)) throw new Error('dato');
      const cambio = v !== DB.config.dolar.venta;
      DB.config.dolar = { compra: c > 0 ? c : 0, venta: v, fecha: d.fechaActualizacion || new Date().toISOString(), fuente: 'Banco Nación' }; DB.config.tcRef = v; guardar();
      if (manual) toast('Dólar Banco Nación vendedor: ' + fmt(v) + '.', 'currency-dollar');
      if (manual || (cambio && /^#\/tesoreria/.test(location.hash))) render();
    }).catch(() => { if (manual) toast('No se pudo traer la cotización ahora. Queda la última: ' + fmt(DB.config.dolar.venta) + '.', 'warning'); });
  }
  function modalTarea(id, obraId) {
    const t = id ? DB.tareas.find((x) => x.id === id) : null; let tipo = t && t.tipo === 'reunion' ? 'reunion' : 'tarea';
    const part = new Set(t && t.participantes ? t.participantes : [UI.usuario]);
    abrirModal(cabModal(t ? (tipo === 'reunion' ? 'Editar reunión' : 'Editar tarea') : 'Nueva tarea o reunión') + '<div class="m-b"><div class="segmentado" id="ta-tipo" role="group" aria-label="Tipo"><button type="button" data-tipo="tarea" aria-pressed="' + (tipo === 'tarea') + '">' + ic('check-square') + 'Tarea</button><button type="button" data-tipo="reunion" aria-pressed="' + (tipo === 'reunion') + '">' + ic('calendar-dots') + 'Reunión</button></div>' +
      '<div class="campo"><label for="ta-tit">Qué</label><input class="input" id="ta-tit" value="' + esc(t ? t.titulo : '') + '" placeholder="Qué hay que hacer, o de qué es la reunión"></div><div class="fila-2"><div class="campo"><label for="ta-obra">Obra</label><select class="input" id="ta-obra">' + opciones([['', 'General (sin obra)']].concat(DB.obras.filter((o) => o.estado !== 'archivada').map((o) => [o.id, o.nombre])), t ? t.obra : (obraId || '')) + '</select></div><div class="campo"><label for="ta-resp">Responsable</label><select class="input" id="ta-resp">' + opciones(activos().map((u) => [u.id, u.nombre + ' · ' + PERFIL_TXT[u.perfil]]), t ? t.resp : UI.usuario) + '</select></div></div><div class="fila-2"><div class="campo"><label for="ta-vence">Fecha</label><input class="input" type="date" id="ta-vence" value="' + esc(t ? t.vence : '') + '"></div><div class="campo" id="ta-col-w"' + (tipo === 'reunion' ? ' hidden' : '') + '><label for="ta-col">Estado</label><select class="input" id="ta-col">' + opciones(COLS, t ? t.col : 'pendiente') + '</select></div></div>' +
      '<div id="ta-reu"' + (tipo === 'reunion' ? '' : ' hidden') + '><div class="fila-3"><div class="campo"><label for="ta-hora">Hora</label><input class="input" type="time" id="ta-hora" value="' + esc((t && t.hora) || '10:00') + '"></div><div class="campo"><label for="ta-dur">Duración</label><select class="input" id="ta-dur">' + opciones([[30, '30 minutos'], [60, '1 hora'], [90, '1 hora y media'], [120, '2 horas']], (t && t.duracion) || 60) + '</select></div><div class="campo"><label for="ta-lugar">Lugar</label><input class="input" id="ta-lugar" value="' + esc((t && t.lugar) || '') + '" placeholder="Dirección o videollamada"></div></div><div class="campo"><span class="lbl">Participantes</span><div class="chips" id="ta-part">' + activos().map((u) => '<button type="button" class="chip" data-part="' + u.id + '" aria-pressed="' + part.has(u.id) + '">' + esc(u.nombre) + '</button>').join('') + '</div><span class="ayuda">Al agendarla, Google Calendar los invita por mail.</span></div><div class="campo"><label for="ta-inv">Invitados de afuera (mails)</label><input class="input" id="ta-inv" value="' + esc((t && t.invitados) || '') + '" placeholder="cliente@empresa.com, proveedor@mail.com"></div></div>' +
      '<div id="ta-dup"></div></div><div class="m-f">' + (t ? '<button class="btn peligro izq" id="ta-del">' + ic('trash') + 'Eliminar</button>' : '') + '<button class="btn" data-accion="cerrar-modal">Cancelar</button><button class="btn" id="ta-ok">Guardar</button><button class="btn primary" id="ta-ok-cal"' + (tipo === 'reunion' ? '' : ' hidden') + '>' + ic('calendar-plus') + 'Guardar y agendar</button></div>', (m) => {
      const dup = () => { const tit = sinAcentos(val(m, '#ta-tit')); const d = tit && DB.tareas.find((x) => x.id !== id && x.col !== 'hecha' && x.obra === val(m, '#ta-obra') && sinAcentos(x.titulo) === tit); setHTML($('#ta-dup', m), d ? '<div class="aviso warn">' + ic('copy') + '<div>Ya hay una tarea abierta igual en esta obra (a cargo de ' + esc((M.usuario(d.resp) || {}).nombre) + '). Evitá duplicarla.</div></div>' : ''); return d; };
      $('#ta-tit', m).addEventListener('input', dup); $('#ta-obra', m).addEventListener('change', dup);
      $('#ta-tipo', m).addEventListener('click', (ev) => { const b = ev.target.closest('[data-tipo]'); if (!b) return; tipo = b.dataset.tipo; $$('[data-tipo]', m).forEach((y) => y.setAttribute('aria-pressed', String(y === b))); $('#ta-reu', m).hidden = tipo !== 'reunion'; $('#ta-col-w', m).hidden = tipo === 'reunion'; $('#ta-ok-cal', m).hidden = tipo !== 'reunion'; $('#ta-ok', m).classList.toggle('primary', tipo !== 'reunion'); });
      if (tipo !== 'reunion') $('#ta-ok', m).classList.add('primary');
      $('#ta-part', m).addEventListener('click', (ev) => { const b = ev.target.closest('[data-part]'); if (!b) return; const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(on)); if (on) part.add(b.dataset.part); else part.delete(b.dataset.part); });
      if (t) $('#ta-del', m).addEventListener('click', () => { DB.tareas = DB.tareas.filter((x) => x.id !== id); log('Eliminó la tarea "' + t.titulo + '"', t.obra); guardar(); cerrarModal(); render(); toast('Eliminada.'); });
      const guardarTarea = (agendar) => {
        const reu = tipo === 'reunion'; const err = []; if (!val(m, '#ta-tit')) err.push(reu ? 'de qué es la reunión' : 'tarea'); if (dup()) err.push('ya existe una tarea igual abierta');
        if (reu && !val(m, '#ta-vence')) err.push('fecha de la reunión'); if (reu && !val(m, '#ta-hora')) err.push('hora');
        const inv = reu ? val(m, '#ta-inv').split(/[\s,;]+/).filter(Boolean) : []; if (inv.some((x) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x))) err.push('revisá los mails de los invitados');
        if (!mostrarErrores(m, err)) return;
        const datos = { tipo, titulo: val(m, '#ta-tit'), obra: val(m, '#ta-obra'), resp: val(m, '#ta-resp'), vence: val(m, '#ta-vence'), col: val(m, '#ta-col') };
        if (reu) Object.assign(datos, { hora: val(m, '#ta-hora'), duracion: Number(val(m, '#ta-dur')) || 60, lugar: val(m, '#ta-lugar'), participantes: Array.from(part), invitados: inv.join(', ') });
        if (t) { const cambio = reu && (t.vence !== datos.vence || t.hora !== datos.hora); Object.assign(t, datos); if (!reu) { delete t.hora; delete t.duracion; delete t.lugar; delete t.participantes; delete t.invitados; delete t.cal; } if (cambio) t.cal = false; log('Editó ' + (reu ? 'la reunión' : 'la tarea') + ' "' + datos.titulo + '"', datos.obra); }
        let tt = t; if (!t) { tt = Object.assign({ id: nid('t'), creado: creado() }, datos); DB.tareas.push(tt); log('Creó ' + (reu ? 'la reunión' : 'la tarea') + ' "' + datos.titulo + '" para ' + (M.usuario(datos.resp) || {}).nombre, datos.obra); }
        if (reu && agendar) { window.open(urlCalendar(tt), '_blank', 'noopener'); tt.cal = true; log('Abrió en Google Calendar: ' + tt.titulo, tt.obra); }
        guardar(); cerrarModal(); render(); toast(reu ? (agendar ? 'Se abrió Google Calendar con la reunión armada: tocá Guardar ahí para que quede.' : 'Reunión guardada. Tocá Agendar para sumarla a Google Calendar.') : 'Tarea guardada.', reu ? 'calendar-plus' : 'check-circle');
      };
      $('#ta-ok', m).addEventListener('click', () => guardarTarea(false)); $('#ta-ok-cal', m).addEventListener('click', () => guardarTarea(true));
    });
  }
  function modalIndice() {
    const sugerido = (() => { let m = M.mesAnterior(hoy()); if (M.indice(m)) m = hoy().slice(0, 7); return m; })();
    abrirModal(cabModal('Cargar índice CAC') + '<div class="m-b"><div class="campo"><label for="ix-mes">Mes</label><input class="input" type="month" id="ix-mes" value="' + sugerido + '"></div><div class="fila-2"><div class="campo"><label for="ix-mo">Índice mano de obra</label><input class="input der" id="ix-mo" inputmode="decimal" placeholder="19.120,4"></div><div class="campo"><label for="ix-mat">Índice materiales</label><input class="input der" id="ix-mat" inputmode="decimal" placeholder="25.801,2"></div></div><p class="tenue">Publicado por la Cámara Argentina de la Construcción. Se carga una vez y vale para todas las obras.</p></div><div class="m-f"><button class="btn" data-accion="cerrar-modal">Cancelar</button><button class="btn primary" id="ix-ok">Guardar</button></div>', (m) => {
      $('#ix-ok', m).addEventListener('click', () => {
        const mo = num(m, '#ix-mo'), mat = num(m, '#ix-mat'), mes = val(m, '#ix-mes'); const err = [];
        if (!mes) err.push('mes'); if (M.indice(mes)) err.push('ese mes ya está cargado'); if (!(mo > 0)) err.push('índice de mano de obra'); if (!(mat > 0)) err.push('índice de materiales');
        const ult = DB.indicesCAC.slice().sort((a, b) => b.mes.localeCompare(a.mes))[0];
        if (mo > 0 && ult && Math.abs(mo / ult.mo - 1) > 0.25) err.push('mano de obra varía más de 25% contra ' + M.mesTxt(ult.mes) + ' (¿está bien tipeado?)');
        if (!mostrarErrores(m, err)) return;
        DB.indicesCAC.push({ mes, mo, mat }); log('Cargó el índice CAC de ' + M.mesTxt(mes)); guardar(); cerrarModal(); render(); toast('Índice cargado.');
      });
    });
  }
  function modalGasto() {
    abrirModal(cabModal('Gasto del estudio') + '<div class="m-b"><div class="fila-2"><div class="campo"><label for="ga-rubro">Rubro</label><select class="input" id="ga-rubro">' + opciones(['Alquiler', 'Servicios', 'Software', 'Movilidad', 'Impuestos', 'Honorarios profesionales', 'Otros'].map((x) => [x, x]), 'Servicios') + '</select></div><div class="campo"><label for="ga-medio">Medio</label><select class="input" id="ga-medio">' + opciones([['transferencia', 'Transferencia'], ['efectivo', 'Efectivo'], ['tarjeta', 'Tarjeta']], 'transferencia') + '</select></div></div><div class="campo"><label for="ga-desc">Concepto</label><input class="input" id="ga-desc"></div><div class="fila-2"><div class="campo"><label for="ga-imp">Importe</label><input class="input der monto" id="ga-imp" inputmode="decimal"></div><div class="campo"><label for="ga-fecha">Fecha</label><input class="input" type="date" id="ga-fecha" value="' + hoy() + '"></div></div></div><div class="m-f"><button class="btn" data-accion="cerrar-modal">Cancelar</button><button class="btn primary" id="ga-ok">Guardar</button></div>', (m) => {
      $('#ga-ok', m).addEventListener('click', () => {
        const imp = num(m, '#ga-imp'); const err = []; if (!val(m, '#ga-desc')) err.push('concepto'); if (!(imp > 0)) err.push('importe');
        if (!mostrarErrores(m, err)) return;
        DB.gastos.push({ id: nid('g'), fecha: val(m, '#ga-fecha'), rubro: val(m, '#ga-rubro'), desc: val(m, '#ga-desc'), importe: imp, medio: val(m, '#ga-medio'), creado: creado() });
        log('Cargó un gasto del estudio: ' + val(m, '#ga-desc')); guardar(); cerrarModal(); render(); toast('Gasto guardado.');
      });
    });
  }
  function imprimirPresupuesto(presId, modo) {
    const p = DB.presupuestos.find((x) => x.id === presId); const o = M.obra(p.obra); const cli = M.cliente(o.cliente); const t = M.totPres(p);
    const conImportes = modo === '1', costos = modo === 'costos';
    const ncols = costos ? 7 : conImportes ? 5 : 3;
    const filas = DB.rubros.map((r) => ({ r, items: p.items.filter((i) => i.rubro === r.id) })).filter((x) => x.items.length).map((x) => '<tr class="rubro"><td colspan="' + ncols + '">' + esc(x.r.num + '. ' + x.r.nombre) + '</td></tr>' + x.items.map((i, k) => '<tr><td>' + esc(x.r.num + '.' + (k + 1) + ' ' + i.desc) + (i.directo ? '<span class="sec">Lo paga el cliente directo al proveedor</span>' : '') + (costos && i.nota ? '<span class="sec">' + esc(i.nota) + '</span>' : '') + '</td><td>' + esc(i.unidad) + '</td><td class="num">' + fmtInput(i.cant) + '</td>' +
      (costos ? '<td>' + esc((M.prov(i.prov) || {}).razon || 'Sin asignar') + '</td><td class="num">' + fmt(i.costo, i.mon) + '</td><td class="num">' + fmt(i.cant * i.costo, i.mon) + '</td><td class="num">' + fmt(i.cant * i.venta, i.mon) + '</td>' : conImportes ? '<td class="num">' + fmt(i.venta, i.mon) + '</td><td class="num">' + fmt(i.cant * i.venta, i.mon) + '</td>' : '') + '</tr>').join('')).join('');
    const hon = M.honDe(p);
    const tot = (k) => !t[k].venta && !t[k].costo && !t[k].directo ? '' : '<div class="desglose">' + (costos ? '<span>Costo total</span><span class="r">' + fmt(t[k].costo, k) + '</span>' : '') + '<span>Subtotal</span><span class="r">' + fmt(t[k].venta, k) + '</span><span>Honorarios ' + (hon == null ? 'a definir' : hon + '%') + '</span><span class="r">' + fmt(t[k].hon, k) + '</span><span class="sep"></span><span class="total">Total</span><span class="r total">' + fmt(t[k].total, k) + '</span>' + (t[k].directo ? '<span>Pagos directos del cliente al proveedor</span><span class="r">' + fmt(t[k].directo, k) + '</span><span class="nota">No suman honorarios.</span>' : '') + (costos ? '<span class="nota">Ganancia prevista ' + fmt(t[k].total - t[k].costo, k) + '</span>' : '') + '</div>';
    const titulo = (conImportes && M.honDe(p) == null ? 'BORRADOR · ' : '') + (costos ? 'Planilla de costos' : conImportes ? 'Presupuesto para el cliente' : 'Presupuesto sin importes');
    abrirDrawer('<div class="d-h"><div><h2>' + titulo + '</h2><div class="sub">' + esc(o.nombre) + ' · versión ' + p.version + (costos ? ' · uso interno' : '') + '</div></div><div class="der no-print">' + btnDrive(carpetaObra(o) + ' / Presupuestos / ' + titulo + ' v' + p.version + '.pdf', 'Drive') + '<button class="btn sm" data-accion="imprimir">' + ic('printer') + 'Imprimir</button><button class="btn sm icon ghost" data-accion="cerrar-drawer" aria-label="Cerrar">' + ic('x') + '</button></div></div><div class="d-b"><div class="doc imprimible"><div class="doc-cab"><img class="logo" src="' + esc($('.brand .logo').getAttribute('src')) + '" alt="MOMO"><div><h3>' + esc(o.nombre) + '</h3><div class="s">' + esc(cli.razon) + ' · ' + esc(o.dir) + '</div></div><div class="der">' + fLarga(p.fecha) + '<br>Obra ' + o.num + ' · v' + p.version + '</div></div><table><thead><tr><th>Ítem</th><th>Unidad</th><th class="num">Cant.</th>' + (costos ? '<th>Proveedor</th><th class="num">Costo unit.</th><th class="num">Costo total</th><th class="num">Precio total</th>' : conImportes ? '<th class="num">Precio unit.</th><th class="num">Total</th>' : '') + '</tr></thead><tbody>' + filas + '</tbody></table>' + (conImportes || costos ? '<div class="sp"></div>' + bloquesTotales([tot('ARS'), tot('USD')]) : '') + '</div></div>');
  }
  /* ================= buscador rápido (Ctrl+K): abre al instante, se usa con teclado ================= */
  let palItems = [], palActivo = 0;
  function itemsPaleta(q) {
    const it = [];
    DB.obras.forEach((o) => it.push({ g: 'Obras', i: 'buildings', t: o.nombre, s: 'Obra ' + o.num + ' · ' + ESTADO_OBRA[o.estado][0], ir: '#/obra/' + o.id }));
    DB.clientes.filter((c) => !c.archivado).forEach((c) => it.push({ g: 'Clientes', i: 'user', t: c.razon, s: c.cuit ? 'CUIT ' + cuitFmt(c.cuit) : c.iva, fn: () => { location.hash = '#/clientes'; setTimeout(() => verCliente(c.id), 80); } }));
    DB.proveedores.filter((p) => !p.archivado).forEach((p) => it.push({ g: 'Proveedores', i: 'toolbox', t: p.razon, s: p.rubros.map((r) => M.rubro(r).nombre).join(', '), fn: () => { location.hash = '#/proveedores'; setTimeout(() => verProveedor(p.id), 80); } }));
    if (puede('caja')) it.push({ g: 'Secciones', i: 'wallet', t: 'Caja chica', s: 'Saldo ' + fmt(M.cajaSaldo()), ir: '#/caja' });
    if (puede('seguros')) it.push({ g: 'Secciones', i: 'shield-check', t: 'Seguros', s: 'Pólizas y pedidos al productor', ir: '#/seguros' });
    return it.filter((x) => coincide(x.t + ' ' + x.s, q)).slice(0, 12);
  }
  function pintarPaleta() {
    const q = $('#paleta-in').value.trim(); palItems = itemsPaleta(q); palActivo = Math.min(palActivo, Math.max(0, palItems.length - 1));
    let g = '';
    setHTML($('#paleta-res'), palItems.length ? palItems.map((x, k) => (x.g !== g ? '<h4>' + esc((g = x.g)) + '</h4>' : '') + '<button type="button" data-p="' + k + '" class="' + (k === palActivo ? 'activo' : '') + '">' + ic(x.i) + '<span>' + esc(x.t) + '</span><span class="r-sub">' + esc(x.s) + '</span></button>').join('') : '<div class="vacio">Sin resultados para "' + esc(q) + '"</div>');
  }
  function abrirPaleta() { $('#paleta-wrap').classList.add('abierto'); $('#paleta-in').value = ''; palActivo = 0; pintarPaleta(); $('#paleta-in').focus(); }
  function cerrarPaleta() { $('#paleta-wrap').classList.remove('abierto'); }
  function ejecutarPaleta(x) { if (!x) return; cerrarPaleta(); if (x.ir) location.hash = x.ir; else x.fn(); }
  $('#paleta-in').addEventListener('input', () => { palActivo = 0; pintarPaleta(); });
  $('#paleta-in').addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); palActivo = Math.min(palItems.length - 1, palActivo + 1); pintarPaleta(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); palActivo = Math.max(0, palActivo - 1); pintarPaleta(); }
    else if (e.key === 'Enter') { e.preventDefault(); ejecutarPaleta(palItems[palActivo]); }
  });
  $('#paleta-res').addEventListener('mousedown', (e) => { const b = e.target.closest('[data-p]'); if (b) { e.preventDefault(); ejecutarPaleta(palItems[Number(b.dataset.p)]); } });
  $('#paleta-wrap').addEventListener('mousedown', (e) => { if (e.target.id === 'paleta-wrap') cerrarPaleta(); });

  /* ================= acciones ================= */
  document.addEventListener('click', (e) => {
    const ac = e.target.closest('[data-accion]');
    const ir = e.target.closest('[data-ir]');
    if (ac && !ac.disabled) {
      const a = ac.dataset.accion, id = ac.dataset.id;
      switch (a) {
        case 'abrir-menu': $('#app').classList.add('menu-abierto'); return;
        case 'cerrar-menu': $('#app').classList.remove('menu-abierto'); return;
        case 'tema': { const r = document.documentElement; const osc = r.dataset.theme ? r.dataset.theme === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches; r.dataset.theme = osc ? 'light' : 'dark'; try { localStorage.setItem('momo-tema', osc ? 'claro' : 'oscuro'); } catch (er) { /* nada */ } return; }
        case 'cerrar-modal': cerrarModal(); return;
        case 'cerrar-drawer': cerrarDrawer(); return;
        case 'imprimir': window.print(); return;
        case 'f-obras': UI.obras.estado = ac.dataset.v; render(); return;
        case 'f-clientes': UI.clientes.tab = ac.dataset.v; render(); return;
        case 'f-prov': UI.proveedores.tab = ac.dataset.v; render(); return;
        case 'f-tareas': UI.tareas.vista = ac.dataset.v; render(); return;
        case 'f-cheques': UI.teso.cheques = ac.dataset.v; render(); return;
        case 'vista-obras': UI.obras.vista = ac.dataset.v; render(); return;
        case 'graf-tabla': UI.grafTabla = !UI.grafTabla; render(); return;
        case 'ver-cotiz': verCotizaciones(id); return;
        case 'ver-recibo': verRecibo(id); return;
        case 'paleta': abrirPaleta(); return;
        case 'nueva-compra': modalCompra(); return;
        case 'traer-arca': modalArca(); return;
        case 'ver-cuenta': UI.teso.cuenta = UI.teso.cuenta === id ? '' : id; render(); return;
        case 'anular-compra': { const f = DB.facturasCompra.find((x) => x.id === id); confirmar('Anular factura ' + f.numero, 'Deja de sumar al crédito de IVA y a lo facturado por el proveedor. Queda visible como anulada.', 'Anular factura', () => { f.anulada = creado(); log('Anuló la factura ' + f.tipo + ' ' + f.numero + ' de ' + M.prov(f.prov).razon, f.obra); guardar(); render(); toast('Factura anulada.'); }, true); return; }
        case 'libro-iva': toast('En el sistema real se descarga el Libro de IVA Digital listo para el estudio contable.', 'file-text'); return;
        case 'exportar-ventas': descargarCSV('momo-facturas-emitidas', ['Fecha', 'Comprobante', 'Número', 'Cliente', 'CUIT', 'Obra', 'Moneda', 'Neto', 'IVA', 'Total', 'CAE', 'Cobro'], M.ventas().map((x) => [x.fecha, x.tipo, x.numero, x.cliente.razon, x.cliente.cuit, x.obra.nombre, x.mon, x.neto, x.iva, x.total, x.cae, x.estado])); toast('Excel descargado.'); return;
        case 'exportar-compras': descargarCSV('momo-facturas-proveedores', ['Fecha', 'Proveedor', 'CUIT', 'Tipo', 'Número', 'Imputada a', 'Neto', 'IVA', 'Percepciones', 'Total', 'Saldo', 'Estado'], M.compras().map((f) => [f.fecha, (M.prov(f.prov) || {}).razon, (M.prov(f.prov) || {}).cuit, f.tipo, f.numero, f.obra ? M.obra(f.obra).nombre : 'Gasto del estudio', f.neto, f.iva, f.perc, f.total, f.saldo, f.estado])); toast('Excel descargado.'); return;
        case 'exportar-iva': descargarCSV('momo-iva-mensual', ['Mes', 'Ventas netas', 'IVA débito', 'Compras netas', 'IVA crédito', 'Percepciones', 'Saldo'], M.ivaMensual().map((x) => [x.mes, x.ventasNeto, x.debito, x.comprasNeto, x.credito, x.perc, x.saldo])); toast('Excel descargado.'); return;
        case 'menu-mas': $('#app').classList.add('menu-abierto'); return;
        case 'rechazar-pres': {
          const pr = DB.presupuestos.find((x) => x.id === id); const o = M.obra(pr.obra);
          abrirModal(cabModal('Presupuesto no aceptado') + '<div class="m-b"><p>La obra pasa a Archivadas y el presupuesto queda guardado como historia (en el sistema actual eran los "Rechazados"). Si el cliente vuelve, se retoma con una versión nueva.</p><div class="campo"><label for="rp-mot">Motivo</label><input class="input" id="rp-mot" placeholder="Ej.: eligió otra propuesta, se posterga, precio"></div></div><div class="m-f"><button class="btn" data-accion="cerrar-modal">Cancelar</button><button class="btn peligro" id="rp-ok">Marcar no aceptado</button></div>', (m) => {
            $('#rp-ok', m).addEventListener('click', () => { if (!mostrarErrores(m, val(m, '#rp-mot') ? [] : ['motivo'])) return; pr.estado = 'rechazado'; pr.rechazado = Object.assign(creado(), { motivo: val(m, '#rp-mot') }); o.estado = 'archivada'; o.motivo = val(m, '#rp-mot'); log('Marcó el presupuesto como no aceptado: ' + val(m, '#rp-mot'), o.id); guardar(); cerrarModal(); render(); toast('Presupuesto no aceptado. La obra pasó a Archivadas.', 'archive'); });
          }); return;
        }
        case 'nueva-obra': modalObra(null); return;
        case 'editar-obra': modalObra(id); return;
        case 'nuevo-cliente': e.preventDefault(); modalCliente(null, ac.dataset.volver); return;
        case 'editar-cliente': cerrarDrawer(); modalCliente(id); return;
        case 'ver-cliente': e.preventDefault(); verCliente(id); return;
        case 'nuevo-proveedor': modalProveedor(null); return;
        case 'editar-proveedor': cerrarDrawer(); modalProveedor(id); return;
        case 'ver-proveedor': verProveedor(id); return;
        case 'archivar-cliente': case 'archivar-proveedor': {
          const x = a === 'archivar-cliente' ? M.cliente(id) : M.prov(id); x.archivado = !x.archivado; log((x.archivado ? 'Archivó a ' : 'Desarchivó a ') + x.razon); guardar(); cerrarDrawer(); render();
          toast(x.archivado ? 'Archivado. Ya no aparece en listas ni selectores, pero su historia queda intacta.' : 'Vuelve a estar activo.', 'archive'); return;
        }
        case 'borrar-cliente': case 'borrar-proveedor': {
          const esC = a === 'borrar-cliente'; const x = esC ? M.cliente(id) : M.prov(id);
          confirmar('Eliminar ' + x.razon, 'No tiene nada asociado, así que se puede eliminar del todo.', 'Eliminar', () => { if (esC) DB.clientes = DB.clientes.filter((c) => c.id !== id); else DB.proveedores = DB.proveedores.filter((c) => c.id !== id); log('Eliminó a ' + x.razon); guardar(); cerrarDrawer(); render(); toast('Eliminado.'); }, true); return;
        }
        case 'armar-presupuesto': { const p = { id: nid('pr'), obra: id, version: 1, estado: 'borrador', fecha: hoy(), honorarios: null, items: [] }; DB.presupuestos.push(p); log('Arrancó el presupuesto', id); guardar(); render(); modalItem(p.id, null); return; }
        case 'ver-version': UI.presVer = id; render(); return;
        case 'nuevo-item': modalItem(id, null); return;
        case 'editar-item': { const p = DB.presupuestos.find((x) => x.items.some((i) => i.id === id)); modalItem(p.id, id); return; }
        case 'quitar-item': { const p = DB.presupuestos.find((x) => x.items.some((i) => i.id === id)); const it = p.items.find((i) => i.id === id); confirmar('Quitar ítem', 'Se quita "' + it.desc + '" del borrador.', 'Quitar', () => { p.items = p.items.filter((i) => i.id !== id); guardar(); render(); }, true); return; }
        case 'aprobar-pres': {
          const p = DB.presupuestos.find((x) => x.id === id); const o = M.obra(p.obra);
          if (!p.items.length) { toast('El presupuesto no tiene ítems.', 'warning'); return; }
          const hiw = $('#pr-hon'); if (hiw && hiw.value.trim() !== '' && parseNum(hiw.value) !== M.honDe(p)) { toast('Cambiaste los honorarios y no los guardaste: tocá Guardar antes de aprobar.', 'warning'); hiw.focus(); return; }
          if (M.honDe(p) == null) { toast('Definí los honorarios de este presupuesto antes de aprobarlo.', 'warning'); const hi = $('#pr-hon'); if (hi) hi.focus(); return; }
          confirmar('Aprobar presupuesto', 'Queda congelado como contrato original de ' + o.nombre + ': ya no se edita. Los cambios entran como demasías y economías en los certificados. ' + (M.presAprobado(o.id) ? 'La versión aprobada anterior pasa a reemplazada.' : 'La obra pasa a En curso.'), 'Aprobar', () => {
            const ant = M.presAprobado(o.id); if (ant) ant.estado = 'reemplazado';
            p.estado = 'aprobado'; p.aprobado = creado(); if (o.estado === 'presupuesto') { o.estado = 'curso'; o.inicio = o.inicio || hoy(); }
            const antNuevo = o.anticipo.pct > 0 && !o.anticipo.fecha; if (antNuevo) { const cli = M.cliente(o.cliente); o.anticipo.fecha = hoy(); o.anticipo.comp = cli.iva === 'Responsable inscripto' ? 'A' : 'B'; o.anticipo.fe = nuevoFE(DB, o.anticipo.comp, o.anticipo.fecha); M.congelarAnticipo(o.id); }
            UI.presVer = null; log('Aprobó el presupuesto versión ' + p.version, o.id); guardar(); render(); toast('Presupuesto aprobado. ' + (antNuevo ? 'Se generó el anticipo del ' + o.anticipo.pct + '% en la cuenta del cliente.' : ''), 'seal-check');
          }); return;
        }
        case 'nueva-version': { const p = DB.presupuestos.find((x) => x.id === id); const n = { id: nid('pr'), obra: p.obra, version: M.presDe(p.obra).length + 1, estado: 'borrador', fecha: hoy(), honorarios: p.honorarios, items: p.items.map((i) => Object.assign({}, i)) }; DB.presupuestos.push(n); UI.presVer = n.id; log('Abrió la versión ' + n.version + ' del presupuesto', p.obra); guardar(); render(); toast('Versión ' + n.version + ' en borrador, copiada de la aprobada.'); return; }
        case 'imprimir-pres': imprimirPresupuesto(id, ac.dataset.importes); return;
        case 'ver-cert': UI.certDoc = 'cert'; verCert(id); return;
        case 'cert-doc': UI.certDoc = ac.dataset.doc; verCert(id); return;
        case 'guardar-hon': {
          const p = DB.presupuestos.find((x) => x.id === id); const v = $('#pr-hon').value.trim(); const n = v === '' ? null : parseNum(v);
          if (n != null && !(Number.isFinite(n) && n >= 0 && n <= 100)) { toast('Honorarios: un número entre 0 y 100.', 'warning'); return; }
          p.honorarios = n; log('Puso honorarios ' + (n == null ? 'sin definir' : n + '%') + ' en el presupuesto versión ' + p.version, p.obra); guardar(); render(); toast(n == null ? 'Honorarios sin definir.' : 'Honorarios del ' + fmtInput(n) + '% para este presupuesto.'); return;
        }
        case 'enviar-cert': { const c = M.cert(id); c.enviado = creado(); log('Mandó al cliente el certificado N° ' + c.num + ' con sus 4 documentos', c.obra); guardar(); setTimeout(() => { render(); verCert(id); }, 60); toast('Se abrió el mail para el cliente. Queda marcado como enviado.', 'paper-plane-tilt'); return; }
        case 'aprobar-cert': {
          const c = M.cert(id); const o = M.obra(c.obra); const cli = M.cliente(o.cliente); const letra = cli.iva === 'Responsable inscripto' ? 'A' : 'B';
          const totAp = (comp) => { const k = M.calcCert(Object.assign({}, c, { comp })); return doble({ ARS: k.mon.ARS.total, USD: k.mon.USD.total }) + (comp === 'sin' ? '' : ' con IVA'); };
          abrirModal(cabModal('Aprobado por el cliente') + '<div class="m-b"><p>' + esc(cli.razon) + ' aprobó el ' + certNombre(c) + '. Desde ahora entra a su cuenta y la deuda figura hasta que se cobre. ¿Cómo sigue?</p><div class="chips" id="ap-comp"><button type="button" class="chip" data-comp="' + letra + '" aria-pressed="true">Factura ' + letra + ' · cuenta A · ' + esc(totAp(letra)) + '</button>' + (puede('sin') ? '<button type="button" class="chip" data-comp="sin" aria-pressed="false">Sin factura · cuenta B · ' + esc(totAp('sin')) + '</button>' : '') + '</div><p class="tenue" id="ap-arca">La factura electrónica sale de ARCA en la etapa de integración. En esta maqueta se simula.</p></div><div class="m-f"><button class="btn" data-accion="cerrar-modal">Cancelar</button><button class="btn primary" id="ap-ok">' + ic('seal-check') + 'Confirmar</button></div>', (m) => {
            let comp = letra; $('#ap-comp', m).addEventListener('click', (ev) => { const b = ev.target.closest('[data-comp]'); if (!b) return; comp = b.dataset.comp; $$('[data-comp]', m).forEach((y) => y.setAttribute('aria-pressed', String(y === b))); $('#ap-arca', m).hidden = comp === 'sin'; });
            $('#ap-ok', m).addEventListener('click', () => {
              c.aprobado = creado(); c.comp = comp; if (comp !== 'sin') c.fe = nuevoFE(DB, comp, hoy());
              log('Registró la aprobación del certificado N° ' + c.num + ' (' + (comp === 'sin' ? 'sin factura, cuenta B' : 'factura ' + comp + ', cuenta A') + ')', c.obra, comp === 'sin'); guardar(); cerrarModal(); render(); UI.certDoc = 'op'; verCert(c.id);
              toast(c.fe ? 'Factura ' + c.comp + ' ' + c.fe.pv + '-' + c.fe.nro + ' autorizada por ARCA (simulado). Entró a la cuenta A.' : 'Entró a la cuenta B, sin factura.', 'seal-check');
            });
          }); return;
        }
        case 'anular-cert': {
          const c = M.cert(id); if (M.cobrosDe(c.id).some((x) => !x.anulado)) { toast('Tiene cobros: primero hay que anularlos.', 'warning'); return; }
          confirmar('Anular ' + certNombre(c), 'Se anula y el avance que tenía vuelve a quedar pendiente. Queda en la historia como anulado.', 'Anular certificado', () => { if (c.fe) { const cg = M.cargo(c.id); const nc = nuevoFE(DB, c.comp, hoy()); M.MON.forEach((k) => { if (!cg.importes[k]) return; DB.notasCredito.push({ fecha: cg.fecha, obra: c.obra, tipo: 'Factura ' + c.comp, numero: c.fe.pv + '-' + c.fe.nro, cae: c.fe.cae, vto: c.fe.vto, mon: k, neto: r2(cg.importes[k] - cg.iva[k]), iva: cg.iva[k], total: cg.importes[k], concepto: certNombre(c), estado: 'Anulada' }); DB.notasCredito.push({ fecha: hoy(), obra: c.obra, tipo: 'Nota de crédito ' + c.comp, numero: nc.pv + '-' + nc.nro, cae: nc.cae, vto: nc.vto, mon: k, neto: -r2(cg.importes[k] - cg.iva[k]), iva: -cg.iva[k], total: -cg.importes[k], concepto: 'Anula ' + certNombre(c) }); }); } c.estado = 'anulado'; c.anulado = creado(); log('Anuló el certificado N° ' + c.num, c.obra); guardar(); cerrarDrawer(); render(); toast('Certificado anulado.'); }, true); return;
        }
        case 'ver-completos': UI.verCompletos = !UI.verCompletos; render(); return;
        case 'agregar-ed': UI.certDraft.ed.push({ id: nid('ed'), tipo: 'demasia', desc: '', cant: 1, mo: 0, mat: 0, precio: 0, costo: 0, prov: '', mon: 'ARS', ok: false }); setHTML($('#ce-ed'), edHtml(UI.certDraft)); refrescarCert(); return;
        case 'pasar-demasia': { const a = DB.aDefinir.find((x) => x.id === id); UI.certDraft.ed.push({ id: nid('ed'), tipo: 'demasia', desc: a.desc, cant: 1, mo: 0, mat: 0, precio: 0, costo: a.estimado, prov: a.prov, mon: a.mon, origen: a.id, ok: false }); setHTML($('#ce-ed'), edHtml(UI.certDraft)); refrescarCert(); toast('Pasó a demasías. Falta poner el precio al cliente.', 'pencil-simple'); return; }
        case 'quitar-ed': UI.certDraft.ed.splice(Number(ac.dataset.i), 1); setHTML($('#ce-ed'), edHtml(UI.certDraft)); refrescarCert(); return;
        case 'guardar-ed': {
          const e2 = UI.certDraft.ed[Number(ac.dataset.i)]; const falta = [];
          if (!e2.desc.trim()) falta.push('descripción'); if (!(e2.cant > 0)) falta.push('cantidad'); if (!(e2.precio > 0)) falta.push('mano de obra o materiales');
          if (falta.length) { toast('Falta completar: ' + falta.join(', ') + '.', 'warning'); return; }
          e2.ok = true; setHTML($('#ce-ed'), edHtml(UI.certDraft)); refrescarCert(); toast((e2.tipo === 'demasia' ? 'Demasía' : 'Economía') + ' guardada en el certificado.'); return;
        }
        case 'editar-ed': UI.certDraft.ed[Number(ac.dataset.i)].ok = false; setHTML($('#ce-ed'), edHtml(UI.certDraft)); refrescarCert(); return;
        case 'guardar-cert': { const c = persistirCert('borrador'); location.hash = '#/obra/' + c.obra + '/certificados'; toast('Borrador guardado. ' + (puede('emitir') ? 'Emitilo cuando esté revisado.' : 'Lo revisa y emite Administración.')); return; }
        case 'emitir-cert': {
          const d = UI.certDraft; if (M.erroresCert(d).length) return;
          confirmar('Emitir certificado N° ' + d.num, 'Queda con fecha fija y se arman los 4 documentos para el cliente: certificado, economías y demasías, ajuste CAC y orden de pago. Entra a la cuenta del cliente cuando lo apruebe.', 'Emitir', () => { const c = persistirCert('emitido'); location.hash = '#/obra/' + c.obra + '/certificados'; setTimeout(() => { UI.certDoc = 'cert'; verCert(c.id); }, 60); toast('Certificado emitido. Mandáselo al cliente para que lo apruebe.', 'seal-check'); });
          return;
        }
        case 'nuevo-cobro': modalCobro(ac.dataset.obra, ac.dataset.cargo, ac.dataset.cta); return;
        case 'nuevo-pago': modalPago(ac.dataset.obra, ac.dataset.prov); return;
        case 'anular-pago': {
          const p = DB.pagos.find((x) => x.id === id);
          confirmar('Anular pago', 'El pago de ' + fmt(p.importe, p.mon) + ' a ' + M.prov(p.prov).razon + ' deja de contar en todos lados (saldo del proveedor, costo de la obra). Queda visible como anulado.' + (p.medio === 'cheque-tercero' ? ' El cheque endosado vuelve a cartera.' : p.medio === 'cheque-propio' ? ' El cheque propio queda anulado.' : ''), 'Anular pago', () => {
            p.anulado = creado(); const ch = p.cheque ? M.cheque(p.cheque) : null; if (ch) ch.estado = p.medio === 'cheque-tercero' ? 'cartera' : 'anulado';
            log('Anuló un pago a ' + M.prov(p.prov).razon + ' por ' + fmt(p.importe, p.mon), p.obra); guardar(); render(); toast('Pago anulado.');
          }, true); return;
        }
        case 'anular-cobro': {
          const c = DB.cobros.find((x) => x.id === id); const ch = c.cheque ? M.cheque(c.cheque) : null;
          if (ch && ch.estado === 'endosado') { toast('Su cheque ya se endosó a un proveedor: primero anulá ese pago.', 'warning'); return; }
          confirmar('Anular cobro', 'El comprobante vuelve a quedar con saldo. Queda visible como anulado.', 'Anular cobro', () => { c.anulado = creado(); if (ch) ch.estado = 'anulado'; log('Anuló un cobro de ' + fmt(c.importe, c.mon), c.obra); guardar(); render(); toast('Cobro anulado.'); }, true); return;
        }
        case 'depositar-cheque': { const c = M.cheque(id); if (M.dias(c.pago) > 0) { toast('Todavía no se puede depositar: es de pago ' + fFecha(c.pago) + '.', 'warning'); return; } c.estado = 'depositado'; c.deposito = hoy(); log('Depositó el cheque ' + c.banco + ' N° ' + c.numero); guardar(); render(); toast('Cheque depositado.'); return; }
        case 'rechazar-cheque': {
          const c = M.cheque(id); const cb = DB.cobros.find((x) => x.cheque === id);
          confirmar('Cheque rechazado', 'El cheque ' + c.banco + ' N° ' + c.numero + ' por ' + fmt(c.importe) + ' pasa a rechazado. ' + (cb ? 'El comprobante que pagaba (' + (M.cargo(cb.cargo) || {}).nombre + ') vuelve a quedar con saldo en la cuenta del cliente, automáticamente.' : ''), 'Marcar rechazado', () => { c.estado = 'rechazado'; c.rechazo = hoy(); log('Marcó rechazado el cheque ' + c.banco + ' N° ' + c.numero, cb ? cb.obra : ''); guardar(); render(); toast('Cheque rechazado. La deuda del cliente se reabrió.', 'warning'); }, true); return;
        }
        case 'nueva-caja': modalCaja(ac.dataset.tipo); return;
        case 'anular-caja': { const c = DB.caja.find((x) => x.id === id); if (c.tipo === 'reposicion' && M.cajaSaldo() - c.importe < -0.5) { toast('Si se anula esta reposición la caja queda en negativo: anulá antes los gastos que pagó.', 'warning'); return; } confirmar('Anular movimiento', 'Deja de contar en el saldo de la caja' + (c.imputa && c.imputa !== 'oficina' ? ' y en el costo de la obra' : '') + '. Queda visible como anulado.', 'Anular', () => { c.anulado = creado(); log('Anuló un movimiento de caja chica: ' + c.desc, c.imputa && c.imputa !== 'oficina' ? c.imputa : ''); guardar(); render(); }, true); return; }
        case 'f-cta': UI.cta = ac.dataset.v; render(); return;
        case 'todos-avisos': UI.todosAvisos = !UI.todosAvisos; render(); return;
        case 'excel-cta': { const o = M.obra(ac.dataset.obra); const cc = M.ctaCte(o.id, ac.dataset.cta); descargarCSV('momo-cuenta-' + ac.dataset.cta + '-obra-' + o.num, ['Fecha', 'Movimiento', 'Moneda', 'Debe', 'Pagos', 'Saldo'], cc.filas.map((y) => [y.fecha, y.tipo === 'cargo' ? y.cargo.nombre + ' · ' + compTxt(y.cargo.comp) : 'Pago ' + medioTxt(y.cobro) + ' · ' + y.cargo.nombre, y.mon, y.debe, y.haber, y.saldo])); toast('Excel descargado.'); return; }
        case 'drive': aDrive(ac.dataset.ruta); return;
        case 'agendar': { const t = DB.tareas.find((y) => y.id === id); if (t && !t.cal) { t.cal = true; log('Abrió en Google Calendar: ' + t.titulo, t.obra); guardar(); toast('Se abrió Google Calendar con la reunión armada: tocá Guardar ahí para que quede.', 'calendar-plus'); setTimeout(render, 400); } return; }
        case 'pedir-seguro': modalPedidoSeguro(ac.dataset.renueva); return;
        case 'cargar-poliza': modalPoliza(ac.dataset.sol); return;
        case 'editar-productor': modalProductor(); return;
        case 'baja-seguro': { const s = DB.seguros.find((y) => y.id === id); confirmar('Dar de baja', s.desc + ' (póliza ' + s.poliza + ') deja de figurar en Seguros. Queda en la historia.', 'Dar de baja', () => { s.baja = creado(); log('Dio de baja el seguro ' + s.desc, s.obra); guardar(); render(); toast('Seguro dado de baja.'); }, true); return; }
        case 'actualizar-dolar': actualizarDolar(true); return;
        case 'nueva-persona': modalPersona(); return;
        case 'acceso-persona': {
          const u = M.usuario(id); if (!puede('accesos') || u.id === yo().id) return;
          if (u.activo !== false && u.perfil === 'socio' && !activos().some((y) => y.perfil === 'socio' && y.id !== u.id)) { toast('Tiene que quedar al menos un socio con acceso.', 'warning'); return; }
          const sacar = u.activo !== false;
          const hacer = () => { u.activo = !sacar; log((sacar ? 'Sacó el acceso a ' : 'Devolvió el acceso a ') + u.nombre); guardar(); pintarVerComo(); render(); toast(sacar ? u.nombre + ' ya no puede entrar. Todo lo que cargó queda firmado.' : u.nombre + ' vuelve a entrar al sistema.', 'user'); };
          if (sacar) confirmar('Sacar acceso a ' + u.nombre, 'No va a poder entrar al sistema. Lo que cargó queda firmado con su nombre y se puede devolver el acceso cuando quieras.', 'Sacar acceso', hacer, true); else hacer();
          return;
        }
        case 'nuevo-adefinir': modalADefinir(ac.dataset.obra); return;
        case 'sumar-costo': modalCosto(ac.dataset.obra); return;
        case 'ver-ficha': verFicha(ac.dataset.obra, ac.dataset.prov); return;
        case 'anular-costo': { const c = DB.costosObra.find((x) => x.id === id); confirmar('Anular este costo', c.desc + ' por ' + fmt(c.importe, c.mon) + '. Deja de sumar al proveedor y a la obra, y queda registrado.', 'Anular', () => { c.anulado = true; log('Anuló el costo "' + c.desc + '"', c.obra); guardar(); cerrarDrawer(); render(); toast('Costo anulado.'); }, true); return; }
        case 'nueva-tarea': modalTarea(null, ac.dataset.obra); return;
        case 'tareas-obra': UI.tareas.obra = ac.dataset.obra; UI.tareas.vista = 'todas'; return;
        case 'editar-tarea': modalTarea(id); return;
        case 'mover-tarea': { const t = DB.tareas.find((x) => x.id === id); const i = COLS.findIndex((c) => c[0] === t.col) + Number(ac.dataset.dir); if (COLS[i]) moverTarea(id, COLS[i][0]); return; }
        case 'subir-doc': toast('En el sistema final se suben planos, fotos y PDF acá (quedan guardados en la obra).', 'upload-simple'); return;
        case 'nuevo-indice': modalIndice(); return;
        case 'nuevo-gasto': modalGasto(); return;
        case 'nuevo-rubro': {
          abrirModal(cabModal('Agregar rubro') + '<div class="m-b"><div class="campo"><label for="ru-n">Nombre</label><input class="input" id="ru-n"></div></div><div class="m-f"><button class="btn" data-accion="cerrar-modal">Cancelar</button><button class="btn primary" id="ru-ok">Guardar</button></div>', (m) => {
            $('#ru-ok', m).addEventListener('click', () => { const n = val(m, '#ru-n'); if (!mostrarErrores(m, n ? (DB.rubros.some((r) => sinAcentos(r.nombre) === sinAcentos(n)) ? ['ese rubro ya existe'] : []) : ['nombre'])) return; DB.rubros.push({ id: nid('r'), num: String(DB.rubros.length + 1), nombre: n }); guardar(); cerrarModal(); render(); toast('Rubro agregado.'); });
          }); return;
        }
        case 'guardar-config': {
          const s = parseNum($('#cf-split').value), iva = parseNum($('#cf-iva').value); const drive = $('#cf-drive').value.trim();
          if (![s, iva].every((y) => Number.isFinite(y) && y >= 0 && y <= 100)) { toast('Revisá los valores: números entre 0 y 100.', 'warning'); return; }
          Object.assign(DB.config, { splitMO: s, iva, drive: drive || 'Momo / Sistema' }); log('Cambió los valores por defecto'); guardar(); render(); toast('Guardado.'); return;
        }
        case 'restablecer': confirmar('Restablecer datos de ejemplo', 'Se borra todo lo cargado en esta maqueta y vuelve la base de ejemplo.', 'Restablecer', () => { DB = normalizar(window.MOMO_SEED()); M.usar(DB); M.resolverAutos(); congelar(); if (!M.usuario(UI.usuario)) UI.usuario = 'u1'; pintarVerComo(); guardar(); location.hash = '#/inicio'; render(true); toast('Base de ejemplo restablecida.'); }, true); return;
      }
    }
    if (ir && !e.target.closest('a[href], button')) { location.hash = ir.dataset.ir; }
  });

  /* inputs del editor de certificado y filtros */
  let tBusq;
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.pct && UI.certDraft) {
      let v = t.value.trim() === '' ? 0 : parseNum(t.value); const dd = UI.certDraft;
      if (Number.isFinite(v)) { const max = r2(100 - M.acumAnterior(dd.obra, t.dataset.pct, dd.num)); if (v > max) { v = max; t.value = fmtInput(max); toast('No puede pasar del 100% acumulado: queda en ' + fmtInput(max) + '%.', 'warning'); } else if (v < 0) { v = 0; t.value = ''; } } UI.certDraft.avances[t.dataset.pct] = Number.isFinite(v) ? v : 0; t.classList.toggle('invalido', !Number.isFinite(v)); refrescarCert(); return; }
    if (t.dataset.edc && UI.certDraft) { const k = Number(t.closest('[data-ed]').dataset.ed); const campo = t.dataset.edc; const e2 = UI.certDraft.ed[k]; e2[campo] = ['cant', 'precio', 'costo', 'mo', 'mat'].includes(campo) ? (parseNum(t.value) || 0) : t.value; if (campo === 'mo' || campo === 'mat') e2.precio = r2((e2.mo || 0) + (e2.mat || 0)); const tt = $('[data-edtot="' + k + '"]'); if (tt) setHTML(tt, 'Precio unitario al cliente: <b>' + esc(fmt(e2.precio, e2.mon)) + '</b> · total ' + esc(fmt(e2.precio * e2.cant, e2.mon))); refrescarCert(); return; }
    const deb = (fn) => { clearTimeout(tBusq); tBusq = setTimeout(() => { const id = t.id; const pos = t.selectionStart; fn(); const el = document.getElementById(id); if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (er) { /* nada */ } } }, 160); };
    if (t.id === 'f-obras-q') deb(() => { UI.obras.q = t.value; render(); });
    if (t.id === 'f-clientes-q') deb(() => { UI.clientes.q = t.value; render(); });
    if (t.id === 'f-prov-q') deb(() => { UI.proveedores.q = t.value; render(); });
  });
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'ver-como' || t.id === 'ver-como-2') { UI.usuario = t.value; $('#app').classList.remove('menu-abierto'); pintarVerComo(); try { localStorage.setItem('momo-usuario', t.value); } catch (er) { /* nada */ } cerrarDrawer(); render(true); toast('Viendo el sistema como ' + yo().nombre + ' (' + PERFIL_TXT[perfil()] + ').', 'user'); return; }
    if (t.id === 'ce-fecha' && UI.certDraft) { UI.certDraft.fecha = t.value; refrescarCert(); return; }
    if (t.id === 'ce-mes' && UI.certDraft) { UI.certDraft.mesCAC = t.value; refrescarCert(); return; }
    if (t.dataset.edc && t.tagName === 'SELECT' && UI.certDraft) { const k = Number(t.closest('[data-ed]').dataset.ed); UI.certDraft.ed[k][t.dataset.edc] = t.value; refrescarCert(); return; }
    if (t.id === 'f-tareas-obra') { UI.tareas.obra = t.value; render(); return; }
    if (t.id === 'f-prov-rubro') { UI.proveedores.rubro = t.value; render(); return; }
    if (t.id === 'f-anulados') { UI.teso.anulados = t.checked; render(); return; }
    if (t.id === 'f-caja') { UI.caja = { imputa: t.value }; render(); return; }
    if (t.dataset.perm) {
      const [pf, k] = t.dataset.perm.split('|'); if (!puede('accesos') || (pf === 'socio' && (k === 'accesos' || k === 'config')) || (pf !== 'socio' && k === 'accesos') || (pf === 'socio' && perfil() !== 'socio')) { t.checked = !t.checked; return; }
      DB.permisos[pf][k] = t.checked ? 1 : 0; log((t.checked ? 'Dio' : 'Sacó') + ' el permiso "' + (PERM_FILAS.find((y) => y[0] === k) || [k, k])[1] + '" al perfil ' + PERFIL_TXT[pf]); guardar(); render(); toast('Permiso actualizado para ' + PERFIL_TXT[pf] + '.', 'shield-check'); return;
    }
    if (t.dataset.perfilDe) {
      const u = M.usuario(t.dataset.perfilDe); if (!puede('accesos')) return;
      if (u.perfil === 'socio' && t.value !== 'socio' && !activos().some((y) => y.perfil === 'socio' && y.id !== u.id)) { t.value = 'socio'; toast('Tiene que quedar al menos un socio con acceso.', 'warning'); return; }
      if ((t.value === 'socio' || u.perfil === 'socio') && perfil() !== 'socio') { t.value = u.perfil; toast('Solo un socio puede dar o sacar el perfil de socio.', 'warning'); return; }
      u.perfil = t.value; log('Cambió el perfil de ' + u.nombre + ' a ' + PERFIL_TXT[u.perfil]); guardar(); pintarVerComo(); render(); toast(u.nombre + ' ahora es ' + PERFIL_TXT[u.perfil] + '.', 'user'); return;
    }
  });
  document.addEventListener('focusout', (e) => { const t = e.target; if ((t.dataset.pct || ['cant', 'precio', 'costo', 'mo', 'mat'].includes(t.dataset.edc)) && t.value.trim() !== '') { const v = parseNum(t.value); if (Number.isFinite(v)) t.value = fmtInput(v); } });
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if ($('#paleta-wrap').classList.contains('abierto')) cerrarPaleta(); else abrirPaleta(); return; }
    if (e.key === 'Escape' && $('#paleta-wrap').classList.contains('abierto')) { cerrarPaleta(); return; }
    if (e.key === 'Escape') { if ($('#modal-wrap').classList.contains('abierto')) cerrarModal(); else if ($('#drawer-wrap').classList.contains('abierto')) cerrarDrawer(); else $('#app').classList.remove('menu-abierto'); }
    if (e.key === 'Tab' && $('#modal-wrap').classList.contains('abierto')) {
      const f = $$('#modal button, #modal input, #modal select, #modal a[href]').filter((x) => !x.disabled && x.offsetParent !== null); if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });
  $('#modal-wrap').addEventListener('mousedown', (e) => { if (e.target.id === 'modal-wrap') cerrarModal(); });
  window.addEventListener('hashchange', () => { cerrarDrawer(); cerrarModal(); cerrarPaleta(); $('#app').classList.remove('menu-abierto'); render(true); });

  cargar();
  if (!M.usuario(UI.usuario) || M.usuario(UI.usuario).activo === false) UI.usuario = yo().id;
  pintarVerComo();
  render(true);
  actualizarDolar(false);
})();
