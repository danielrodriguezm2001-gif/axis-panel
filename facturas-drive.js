/* Importa a Contabilidad las facturas nuevas de las carpetas «Gastos» de Drive.
   Todo ocurre en el navegador de quien pulsa «Sincronizar»: usa su sesión de Google (solo lectura de Drive)
   y su sesión de la Caja para escribir en `conta_gastos`. No hay claves ni servidor: nada que guardar en GitHub. */
(function (raiz, fabrica) {
  const api = fabrica();
  if (typeof module === "object" && module.exports) module.exports = api;
  else raiz.FacturasDrive = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // ---------- Ajustes ----------
  const CLIENT_ID = "359527306675-a5vpmnrbq28mv34vjehfi02nmf7o9ve0.apps.googleusercontent.com";
  const RAIZ_FACTURAS = "1YLPD8ME1K5g43Xtdn3vEYB3SAh2C5WAU"; // Drive › facturas › Mes
  const CAMBIO_USD_EUR = 0.87;
  const MI_CIF = "B93964781";
  const CATEGORIAS = ["Alquiler", "Suministros (luz, agua, internet)", "Material y equipamiento", "Mantenimiento y limpieza", "Pagos a entrenadores", "Nóminas y Seguridad Social", "Seguros", "Gestoría y asesoría", "Software y suscripciones", "Marketing y publicidad", "Formación", "Impuestos y tasas", "Bancos y comisiones", "Otros"];

  // Proveedores conocidos: categoría y forma de pago por defecto.
  const PROVEEDORES = [
    { re: /coach\s*master/i, nombre: "Coach Master Community S.L.", categoria: "Alquiler", forma: "banco", concepto: (m) => "Alquiler / prestación de servicios " + m },
    { re: /aim\s*canarias|aimharder/i, nombre: "Servicios Digitales AIM Canarias S.L.U.", categoria: "Software y suscripciones", forma: "banco", concepto: () => "AimHarder Plan Total", iva0: true },
    { re: /bridge\s*athletic/i, nombre: "BridgeAthletic, Inc.", categoria: "Software y suscripciones", forma: "tarjeta", concepto: () => "Bridge Athletic · Private Trainer Business", iva0: true },
    { re: /roig\s*i?\s*&?\s*roig/i, nombre: "Roig i Roig Consultors Associats i Serveis S.L.", categoria: "Gestoría y asesoría", forma: "domiciliado", concepto: (m) => "Asesoría fiscal, económica y contable · " + m },
    { re: /bnp\s*paribas/i, nombre: "BNP Paribas Lease Group", categoria: "Material y equipamiento", forma: "domiciliado", concepto: () => "Leasing ecógrafo (contrato A1D14537)" },
    { re: /cora\s*office|bureau\s*vall/i, nombre: "Cora Office S.L. (Bureau Vallée Castelldefels)", categoria: "Otros", forma: "tarjeta", concepto: () => "Material de oficina / impresiones" },
    { re: /global\s*gr[aà]fica/i, nombre: "Global Gràfica 2014 S.L.", categoria: "Marketing y publicidad", forma: "banco", concepto: () => "Material con estampación" },
    { re: /mart[ií]\s*soler|nutrilab/i, junto: /martisoler/, nombre: "Martí Soler Cot", categoria: "Pagos a entrenadores", forma: "banco", concepto: (m) => "Servicios de nutrición prestados a Axis · " + m },
    { re: /marc\s*s[aá]nchez\s*rosa|^msr[-\s]?\d/i, junto: /marcsanchezrosa/, nombre: "Marc Sánchez Rosa", categoria: "Pagos a entrenadores", forma: "banco", concepto: () => "Servicios prestados a Axis" },
    { re: /erik\s*ord[oó][nñ]ez|^eob[-\s]?\d/i, junto: /erikordonez/, nombre: "Erik Ordóñez Benavides", categoria: "Pagos a entrenadores", forma: "banco", concepto: () => "Servicios prestados a Axis" }
  ];

  // ---------- Utilidades de texto ----------
  const sinAcentos = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "");
  const compacto = (s) => sinAcentos(s).toLowerCase().replace(/\s+/g, "");
  const MESES_ES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const MESES_EN = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  // Quita caracteres de control y símbolos privados que algunos PDF dejan entre las cifras.
  function limpiar(s) {
    let o = "";
    for (const ch of String(s || "")) {
      const k = ch.charCodeAt(0);
      o += (k < 9 || (k > 10 && k < 32) || k === 127 || k === 160 || (k >= 0xE000 && k <= 0xF8FF) || (k >= 0x200B && k <= 0x200F)) ? " " : ch;
    }
    return o;
  }

  // Importe: admite 1.234,56 · 1,234.56 · 7.20 · 167.00 · 1234,5
  function numero(t) {
    let s = String(t).replace(/[^\d.,]/g, "");
    if (!s) return NaN;
    const p = s.lastIndexOf("."), c = s.lastIndexOf(",");
    if (p >= 0 && c >= 0) {
      const dec = Math.max(p, c);
      return parseFloat(s.slice(0, dec).replace(/[.,]/g, "") + "." + s.slice(dec + 1));
    }
    const sep = p >= 0 ? p : c;
    if (sep < 0) return parseFloat(s);
    const cola = s.slice(sep + 1);
    const veces = (s.match(p >= 0 ? /\./g : /,/g) || []).length;
    if (veces > 1) return parseFloat(s.replace(/[.,]/g, ""));
    if (cola.length === 3 && sep > 0 && s.length > 4) return parseFloat(s.replace(/[.,]/g, "")); // 1.200
    return parseFloat(s.slice(0, sep) + "." + cola);
  }
  const RE_IMPORTE = /\d{1,3}(?:[.,]\d{3})+[.,]\d{2}(?!\d)|\d+[.,]\d{2}(?!\d)/g;
  function importes(texto) {
    const r = [];
    for (const m of texto.matchAll(RE_IMPORTE)) {
      const v = numero(m[0]);
      if (isFinite(v) && v > 0 && v < 10000000) r.push(Math.round(v * 100) / 100);
    }
    return r;
  }
  const cents = (v) => Math.round(v * 100);

  function fechaDe(texto) {
    const cand = [];
    for (const m of texto.matchAll(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/g)) {
      let d = +m[1], mo = +m[2], y = +m[3];
      if (y < 100) y += 2000;
      if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31 && y >= 2020 && y <= 2040) cand.push({ i: m.index, iso: `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`, ant: texto.slice(Math.max(0, m.index - 22), m.index) });
    }
    for (const m of texto.matchAll(/([A-Za-zñÑáéíóú]+)\.?\s+(\d{1,2}),?\s+(20\d\d)/g)) {
      const mo = MESES_EN.findIndex((x) => x.startsWith(m[1].toLowerCase().slice(0, 3)) && m[1].length >= 3) + 1;
      if (mo > 0) cand.push({ i: m.index, iso: `${m[3]}-${String(mo).padStart(2, "0")}-${String(+m[2]).padStart(2, "0")}`, ant: texto.slice(Math.max(0, m.index - 22), m.index) });
    }
    cand.sort((a, b) => a.i - b.i);
    const buena = cand.find((c) => !/venc|due|pago|pay|abono|hasta|periodo/i.test(sinAcentos(c.ant)));
    return (buena || cand[0] || {}).iso || null;
  }

  function mesAnio(iso) {
    if (!iso) return "";
    const [y, m] = iso.split("-");
    return MESES_ES[+m - 1] + " " + y;
  }

  function aMesDeCarpeta(fila, carpeta) {
    const mc = MESES_ES.indexOf(sinAcentos(carpeta || "").toLowerCase().trim());
    if (mc < 0) return;
    const [y, m, d] = fila.fecha.split("-").map(Number);
    if (m - 1 !== (mc + 1) % 12 || d > 10) return;
    const anio = mc === 11 ? y - 1 : y;
    const fin = `${anio}-${String(mc + 1).padStart(2, "0")}-${new Date(Date.UTC(anio, mc + 1, 0)).getUTCDate()}`;
    const es = (iso) => iso.split("-").reverse().join("/");
    fila.notas = [`Factura fechada el ${es(fila.fecha)}; apuntada en ${MESES_ES[mc]} por su carpeta.`, fila.notas].filter(Boolean).join(" ");
    fila.concepto = fila.concepto.replace(" · " + MESES_ES[m - 1], " · " + MESES_ES[mc]);
    fila.fecha = fin;
  }

  // ---------- Lectura de una factura ----------
  // texto: contenido del PDF (una línea por renglón). nombre: nombre del archivo.
  function parseFactura(texto, nombre, opciones) {
    opciones = opciones || {};
    const fallbackFecha = opciones.fechaArchivo || null;
    const t = limpiar(texto);
    const base = (nombre || "").replace(/\.[a-z0-9]+$/i, "");
    const c = compacto(t);
    const notas = [];
    const avisos = [];

    // Proveedor
    let prov = PROVEEDORES.find((p) => p.re.test(t) || p.re.test(base) || (p.junto && p.junto.test(c)));
    let proveedor = prov ? prov.nombre : "";
    if (!proveedor) {
      const lineas = t.split("\n").map((l) => l.trim()).filter(Boolean);
      const l = lineas.find((x) => /\b(S\.?\s?L\.?U?|S\.?\s?A\.?|INC\.?|LTD\.?|GMBH|LLC|CONSULTORS|SOCIEDAD)\b/i.test(x) && !/ath?lete\s*loop/i.test(x) && !x.includes(MI_CIF));
      if (l) proveedor = l.replace(/\s+[A-Z]-?\s?\d{8}.*$/, "").replace(/\s+-\s+.*$/, "").replace(/(Inc\.?).*$/i, "$1").replace(/\s{2,}.*/, "").trim();
      if (proveedor.replace(/\b(S\.?\s?L\.?U?|S\.?\s?A\.?)(?![a-z])/gi, "").replace(/[^a-zà-ÿ]/gi, "").length < 3) proveedor = "";
      if (!proveedor) { proveedor = "Sin identificar"; avisos.push("proveedor"); }
    }

    // Importes
    const todos = importes(t);
    let total = null, baseImp = null, iva = 0, tasa = null, ivaImp = null;
    const esExenta = /exent|inversi[oó]n del sujeto pasivo|reverse charge|vat\s*0|no\s*vat/.test(sinAcentos(t).toLowerCase()) || !!(prov && prov.iva0);
    const tasas = [21, 10, 4];
    let mejor = null;
    for (const b of todos) for (const r of tasas) {
      const tt = Math.round(b * (1 + r / 100) * 100) / 100;
      if (todos.some((x) => Math.abs(x - tt) < 0.011) && b > 0) {
        if (!mejor || tt > mejor.total) mejor = { total: tt, base: b, tasa: r };
      }
    }
    // Facturas generadas con varios tipos de IVA (una parte sujeta y otra exenta)
    let lineasIva = null;
    const mExenta = c.match(/baseexentadeiva([\d.,]+)€?/);
    const mSujeta = c.match(/baseimponiblesujetaal(\d+)%([\d.,]+)€?/);
    if (mExenta && mSujeta) {
      const bs = numero(mSujeta[2]), be = numero(mExenta[1]), r = +mSujeta[1];
      lineasIva = [{ tasa: r, base: bs }, { tasa: 0, base: be }];
    }
    if (mExenta && !mSujeta && isFinite(numero(mExenta[1]))) { total = baseImp = numero(mExenta[1]); tasa = 0; }
    else if (mejor && !esExenta) { total = mejor.total; baseImp = mejor.base; tasa = mejor.tasa; }
    else if (mejor && esExenta && /iva\s*\(?\d+\s*%?\)?/i.test(t) && !prov) { total = mejor.total; baseImp = mejor.base; tasa = mejor.tasa; }
    if (total == null && !lineasIva) {
      // Sin IVA: total = importe tras «total/amount due» o el mayor
      const m = c.match(/(?:totalfactura|totalapagar|amountdue|total:?|importe)\$?€?(\d[\d.,]*)/);
      const k = m ? numero(m[1]) : NaN;
      total = isFinite(k) && k > 0 ? k : (todos.length ? Math.max(...todos) : null);
      if (total == null) avisos.push("importe"); else { baseImp = total; tasa = 0; }
    }

    // Factura con IRPF y sin IVA (p. ej. nutrición): el gasto es lo que se transfiere MÁS la retención.
    // Se comprueba que la retención cuadre con el porcentaje, así no depende del orden del texto del PDF.
    let irpfSimple = null;
    const mRet = c.match(/irpf\(?(\d{1,2})%\)?:?-?€?(\d[\d.]*,\d{1,2})/), mPagar = c.match(/totalapagar:?€?(\d[\d.]*,\d{1,2})/);
    if (mRet && mPagar && !mExenta && !mSujeta) {
      const ret = numero(mRet[2]), pagar = numero(mPagar[1]), bruto = Math.round((ret + pagar) * 100) / 100;
      if (Math.abs(bruto * Number(mRet[1]) / 100 - ret) < 0.05) {
        total = baseImp = bruto; tasa = 0;
        irpfSimple = { tasa: mRet[1], ret, pagar };
      }
    }

    // Moneda
    let moneda = "EUR", usd = null;
    if (/\$\s?\d|usd/i.test(t) && !/€/.test(t)) {
      moneda = "USD"; usd = total;
      if (total != null) { total = Math.round(total * CAMBIO_USD_EUR * 100) / 100; baseImp = total; tasa = 0; }
      notas.push(`Factura en dólares: ${usd != null ? usd.toFixed(2).replace(".", ",") : "?"} USD. Importe en euros APROXIMADO (cambio ${String(CAMBIO_USD_EUR).replace(".", ",")}): corregir con el cargo real del banco. Sin IVA (proveedor de EE. UU.).`);
    }

    // Fecha, número, forma de pago
    const iso = fechaDe(t) || fallbackFecha;
    if (!iso) avisos.push("fecha");
    let numeroFactura = "";
    const pats = [
      /factura\s*n[ºo°.]*\s*:?\s*((?=[A-Z0-9\-\/]*\d)[A-Z0-9][A-Z0-9\-\/]{2,30})/i,
      /invoice\s*number\s*:?\s*((?=[A-Z0-9]*\d)[A-Z0-9]{3,12}(?:\s{1,4}\d{3,6})?)/i,
      /\bn[º°]\s*:?\s*((?=[A-Z0-9\-\/]*\d)[A-Z0-9][A-Z0-9\-\/]{3,30})/i,
      /factura\s+([A-Z]{2,4}\d{3,12})/i
    ];
    for (const p of pats) { const m = t.match(p); if (m) { numeroFactura = m[1].replace(/\s+/g, " ").trim().replace(/^(\S*[A-Za-z]\S*) (\d{3,6})$/, "$1-$2"); break; } }
    const mFiscal = t.match(/FISCAL\s+(\d{3,8})/);
    if (!numeroFactura && mFiscal) numeroFactura = mFiscal[1];
    if (!numeroFactura) numeroFactura = base;
    numeroFactura = numeroFactura.replace(/\s+/g, " ");

    let forma = prov ? prov.forma : "banco";
    const sa = sinAcentos(t).toLowerCase();
    if (/domicili/.test(sa)) forma = "domiciliado";
    else if (/\btarjeta\b|\bcard\b|\bpagado con tarjeta/.test(sa) && !prov) forma = "tarjeta";
    else if (/\btarjeta\s+\d/.test(sa)) forma = "tarjeta";

    // Concepto y categoría
    const mes = mesAnio(iso);
    let categoria = prov ? prov.categoria : "Otros";
    let concepto = prov ? prov.concepto(mes.split(" ")[0] || "") : (proveedor !== "Sin identificar" ? "Factura " + proveedor : "Factura");
    if (prov && /bnp/i.test(prov.nombre)) {
      if (/apertura/i.test(t)) { concepto = "Leasing ecógrafo · gastos de apertura (contrato A1D14537)"; categoria = "Bancos y comisiones"; }
      else { const mp = t.match(/del\s+(\d\d\/\d\d\/\d{4})\s+al\s+(\d\d\/\d\d)/i); concepto = "Leasing ecógrafo · cuota" + (mp ? ` ${mp[1].slice(0, 5)}–${mp[2]}` : "") + " (contrato A1D14537)"; }
    }
    if (/aim/i.test(proveedor) && iso) concepto = "AimHarder Plan Total";
    if (!prov && proveedor !== "Sin identificar") notas.push("Categoría asignada automáticamente: revísala.");

    // IRPF de las facturas de entrenadores
    const mIrpf = c.match(/retencionirpf(\d+)%\(?s\/?[\d.,]*€?\)?([\d.,]+)€?/);
    const mTotalPagar = c.match(/totalapagar([\d.,]+)€?/);
    const esCoach = categoria === "Pagos a entrenadores";
    // Lo que se transfiere: con un solo tipo de IVA se calcula (algunos PDF pierden cifras en «Total a pagar»).
    const transferencia = (irpf) => {
      const v = !lineasIva && total != null ? total - irpf : (mTotalPagar ? numero(mTotalPagar[1]) : NaN);
      return isFinite(v) ? ` Transferencia al entrenador: ${v.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €.` : "";
    };
    if (esCoach && mIrpf) notas.push(`Retención IRPF ${mIrpf[1]} %: ${numero(mIrpf[2]).toFixed(2).replace(".", ",")} € (Axis la ingresa en el modelo 111).` + transferencia(numero(mIrpf[2])));

    if (irpfSimple) {
      const es = (v) => v.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      notas.push(`Retención IRPF ${irpfSimple.tasa} %: ${es(irpfSimple.ret)} € (Axis la ingresa en el modelo 111). Transferencia: ${es(irpfSimple.pagar)} €.`);
      if (!prov) categoria = "Pagos a entrenadores";
    }

    // Filas (una por tipo de IVA)
    const filas = [];
    const comun = { fecha: iso || null, proveedor, categoria, forma_pago: forma, factura: numeroFactura };
    const montar = (tasaFila, baseFila, totalFila, conceptoFila, extra) => {
      const bc = cents(baseFila), tc = totalFila != null ? cents(totalFila) : bc;
      const ic = tc - bc;
      filas.push({ ...comun, concepto: conceptoFila, base_cents: bc, iva_rate: tasaFila, iva_cents: ic, total_cents: tc, notas: [].concat(extra || [], notas).join(" ") });
    };
    if (lineasIva) {
      const [con, sin] = lineasIva;
      montar(con.tasa, con.base, con.base * (1 + con.tasa / 100), "Servicios prestados a Axis · " + (mes.split(" ")[0] || "") + " (con IVA)", []);
      montar(0, sin.base, sin.base, "Servicios exentos de IVA prestados a Axis · " + (mes.split(" ")[0] || ""), ["Parte exenta de IVA (art. 20.Uno.3º Ley 37/1992)."]);
      filas.forEach((f) => { f.notas = [f.notas].filter(Boolean).join(" "); });
    } else if (total != null) {
      const tasaF = tasa != null ? tasa : 0;
      // Si hay base e IVA claros, se usan; si no, se calculan desde el total
      let baseF = baseImp != null ? baseImp : total, totalF = total;
      if (tasaF > 0 && mejor) { baseF = mejor.base; totalF = mejor.total; }
      montar(tasaF, tasaF === 0 ? totalF : baseF, totalF, concepto, []);
    }
    if (lineasIva) filas.slice(1).forEach((f) => { f.notas = f.notas.replace(/\s*Retención IRPF.*$/, ""); });
    for (const f of filas) {
      if (esCoach && !lineasIva && mIrpf) f.concepto = (mExenta && /fisioterapia/i.test(t) ? "Servicios de fisioterapia prestados a Axis · " : "Servicios prestados a Axis · ") + (mes.split(" ")[0] || "");
      if (avisos.length) { f.notas = ("REVISAR: falta " + avisos.join(", ") + ". " + f.notas).trim(); }
    }
    if (!filas.length) {
      filas.push({ ...comun, concepto: "REVISAR: " + base, base_cents: 0, iva_rate: 0, iva_cents: 0, total_cents: 0, notas: "No he podido leer el importe de esta factura: complétala a mano.", fecha: iso || fallbackFecha || new Date().toISOString().slice(0, 10) });
    }
    for (const f of filas) { if (!f.fecha) f.fecha = fallbackFecha || new Date().toISOString().slice(0, 10); if (!CATEGORIAS.includes(f.categoria)) f.categoria = "Otros"; }
    for (const f of filas) if (f.categoria === "Pagos a entrenadores") aMesDeCarpeta(f, opciones.carpeta);
    return { filas, avisos, moneda };
  }

  // ---------- Facturas EMITIDAS por Axis (carpetas «Ingresos») ----------
  // Admite las plantillas de Axis (inglés y español, con base e IVA por línea) y la de Erik
  // (solo «TOTAL FACTURA», fisioterapia exenta de IVA).
  function parseEmitida(texto, nombre, opciones) {
    opciones = opciones || {};
    const t = limpiar(texto);
    const plano = t.replace(/\s+/g, " ").trim();
    const avisos = [];
    const imp = (s) => { const v = numero(s); return isFinite(v) ? Math.round(v * 100) / 100 : NaN; };
    // Total
    let total = NaN;
    for (const re of [/(?:amount\s*due|total\s*a\s*pagar|total\s*factura)\s*:?\s*(?:€\s*)?(\d[\d.,]*\d)/gi, /(?:importe\s*total|total\s*(?!parcial))\s*:?\s*(?:€\s*)?(\d[\d.,]*\d)/gi]) {
      const m = [...plano.matchAll(re)].pop();
      if (m) { total = imp(m[1]); if (isFinite(total)) break; }
    }
    if (!isFinite(total)) { avisos.push("total"); total = 0; }
    // Base e IVA: filas con «base · IVA · total» (o «exento · total»)
    let base = 0, iva = 0, hayDesglose = false;
    for (const linea of t.split("\n")) {
      const cantidades = linea.match(/\d{1,3}(?:[.,]\d{3})*[.,]\d{2}(?!\d)/g) || [];
      if (!cantidades.length) continue;
      const v = cantidades.map(imp);
      if (/exempt|exent/i.test(linea) && v.length >= 1) { base += v[v.length - 1]; hayDesglose = true; }
      else if (v.length >= 3 && Math.abs(v[v.length - 3] + v[v.length - 2] - v[v.length - 1]) < 0.03) { base += v[v.length - 3]; iva += v[v.length - 2]; hayDesglose = true; }
    }
    let notas = "";
    if (!hayDesglose || Math.abs(base + iva - total) > 0.05) {
      base = total; iva = 0;
      notas = /fisio/i.test(plano) ? "Fisioterapia, exenta de IVA" : "Sin desglose de IVA en la factura: se toma todo como base";
    } else if (iva === 0) notas = "Exenta de IVA";
    // Número, fecha y cliente
    const nm = plano.match(/\b([A-Z]{1,2}-?\d{4}-\d{3,4})\b/) || String(nombre || "").match(/\b([A-Z]{1,2}-?\d{4}-\d{3,4})\b/);
    const numeroFra = nm ? nm[1] : "";
    const fecha = fechaDe(t) || opciones.fechaArchivo || null;
    let cliente = "";
    const cm = plano.match(/(?:client details|datos del cliente)\s+(.+?)(?:\s+(?:ID|NIF|CIF|Tax|DNI)\b|\s+(?:SUPPLIER|DATOS DEL PROVEEDOR))/i) || plano.match(/\bCliente\s+(.+?)\s+Fecha\b/);
    if (cm) cliente = cm[1].trim().slice(0, 80);
    if (!cliente) { const sp = plano.match(/(?:services provided to|servicios prestados a)\s+(.+?)\s+(?:Quantity|Cantidad)/i); if (sp) cliente = sp[1].trim().slice(0, 80); }
    if (!fecha) avisos.push("fecha");
    return {
      fila: { fecha: fecha || opciones.fechaArchivo || "", numero: numeroFra, cliente: cliente || "Sin identificar", base_cents: cents(base), iva_cents: cents(iva), total_cents: cents(total), notas },
      avisos
    };
  }

  // ---------- Lectura de PDF (navegador) ----------
  const PDFJS = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
  const PDFJS_WORKER = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  let pdfListo = null;
  function cargarPdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (pdfListo) return pdfListo;
    pdfListo = new Promise((ok, mal) => {
      const s = document.createElement("script");
      s.src = PDFJS; s.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER; ok(window.pdfjsLib); };
      s.onerror = () => mal(new Error("No se ha podido cargar el lector de PDF."));
      document.head.appendChild(s);
    });
    return pdfListo;
  }
  async function textoPdf(buffer) {
    const lib = await cargarPdfJs();
    const doc = await lib.getDocument({ data: new Uint8Array(buffer) }).promise;
    let out = "";
    for (let p = 1; p <= doc.numPages; p++) {
      const pg = await doc.getPage(p);
      const tc = await pg.getTextContent();
      const lineas = new Map();
      for (const it of tc.items) { const y = Math.round(it.transform[5] / 3); (lineas.get(y) || lineas.set(y, []).get(y)).push(it); }
      for (const y of [...lineas.keys()].sort((a, b) => b - a)) out += lineas.get(y).sort((a, b) => a.transform[4] - b.transform[4]).map((i) => i.str).join(" ").replace(/\s+/g, " ").trim() + "\n";
    }
    return out;
  }

  // ---------- Google Drive (solo lectura) ----------
  let token = null, caduca = 0;
  const CLAVE_PERMISO = "axis-drive-permiso4";
  function hayPermiso() { try { return localStorage.getItem(CLAVE_PERMISO) === "1"; } catch (e) { return false; } }
  function pedirToken(interactivo) {
    return new Promise((ok, mal) => {
      if (token && Date.now() < caduca) return ok(token);
      const g = window.google && window.google.accounts && window.google.accounts.oauth2;
      if (!g) return mal(new Error("Google aún no ha cargado: inténtalo de nuevo en unos segundos."));
      const tc = g.initTokenClient({
        client_id: CLIENT_ID,
        scope: "https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/drive.readonly",
        callback: (r) => {
          if (r.error) return mal(new Error(r.error === "access_denied" ? "Google no ha dado el permiso de Drive (cancelado o cuenta sin acceso). Si es la primera vez que lo usa esta persona, hay que añadir su cuenta de Google como usuario de prueba en el proyecto de Google de Axis." : "Google: " + r.error));
          token = r.access_token; caduca = Date.now() + (Number(r.expires_in || 3600) - 60) * 1000;
          try { localStorage.setItem(CLAVE_PERMISO, "1"); } catch (e) { /* sin guardar */ }
          ok(token);
        },
        error_callback: (e) => mal(new Error(e && e.type === "popup_failed_to_open" ? "El navegador ha bloqueado la ventana de Google: permite las ventanas emergentes de esta página y pulsa «Sincronizar ahora» otra vez." : e && e.type === "popup_closed" ? "Se cerró la ventana de Google antes de aceptar los permisos. Pulsa «Sincronizar ahora» otra vez y acepta (Drive y Calendar)." : "No se ha podido pedir el permiso de Google" + (e && e.type ? " (" + e.type + ")" : "") + ". Pulsa «Sincronizar ahora» otra vez."))
      });
      tc.requestAccessToken({ prompt: interactivo && !hayPermiso() ? "select_account" : "" }); // al pulsar a mano, deja elegir la cuenta de Google de cada persona
    });
  }
  async function drive(ruta, params, binario) {
    const url = "https://www.googleapis.com/drive/v3/" + ruta + "?" + new URLSearchParams({ supportsAllDrives: "true", includeItemsFromAllDrives: "true", ...params });
    const r = await fetch(url, { headers: { Authorization: "Bearer " + token } });
    if (!r.ok) {
      let msg = "";
      try { msg = (await r.json()).error.message || ""; } catch (e) { /* sin detalle */ }
      if (r.status === 403 && /has not been used|disabled|accessNotConfigured/i.test(msg)) throw new Error("DRIVE_API_APAGADA");
      if (r.status === 401) { token = null; throw new Error("Google ha cerrado la sesión: pulsa «Sincronizar» otra vez."); }
      throw new Error("Drive " + r.status + (msg ? ": " + msg : ""));
    }
    return binario ? r.arrayBuffer() : r.json();
  }
  async function listar(q) {
    const todos = []; let pagina;
    do {
      const j = await drive("files", { q, fields: "nextPageToken,files(id,name,mimeType,createdTime,modifiedTime)", pageSize: "200", ...(pagina ? { pageToken: pagina } : {}) });
      todos.push(...j.files); pagina = j.nextPageToken;
    } while (pagina);
    return todos;
  }
  const esCarpeta = (f) => f.mimeType === "application/vnd.google-apps.folder";
  const normaliza = (s) => sinAcentos(s).toLowerCase().trim();

  // Recorre Drive › facturas › Mes y devuelve los archivos de todas las carpetas «Gastos».
  async function archivosDeGastos() {
    const resultado = [];
    const cola = [{ id: RAIZ_FACTURAS, enGastos: false, nivel: 0, carpeta: "" }];
    while (cola.length) {
      const { id, enGastos, nivel, carpeta } = cola.shift();
      const hijos = await listar(`'${id}' in parents and trashed = false`);
      for (const f of hijos) {
        if (esCarpeta(f)) {
          const n = normaliza(f.name);
          if (n === "ingresos" || nivel > 5) continue;
          cola.push({ id: f.id, enGastos: enGastos || n === "gastos", nivel: nivel + 1, carpeta: carpeta || n });
        } else if (enGastos) resultado.push({ ...f, carpeta });
      }
    }
    return resultado;
  }

  // Recorre Drive › facturas › Mes y devuelve los archivos de todas las carpetas «Ingresos».
  async function archivosDeIngresos() {
    const resultado = [];
    const cola = [{ id: RAIZ_FACTURAS, enIngresos: false, nivel: 0 }];
    while (cola.length) {
      const { id, enIngresos, nivel } = cola.shift();
      const hijos = await listar(`'${id}' in parents and trashed = false`);
      for (const f of hijos) {
        if (esCarpeta(f)) {
          const n = normaliza(f.name);
          if (n === "gastos" || nivel > 5) continue;
          cola.push({ id: f.id, enIngresos: enIngresos || n === "ingresos", nivel: nivel + 1 });
        } else if (enIngresos) resultado.push(f);
      }
    }
    return resultado;
  }

  const idDeUrl = (u) => { const m = String(u || "").match(/\/d\/([^/?#]+)/); return m ? m[1] : null; };

  // ---------- Sincronización ----------
  // Pone la tabla al día con lo que ha cambiado en Drive, solo en filas que vinieron de Drive:
  //  · archivo en la papelera  → se quitan sus filas.
  //  · archivo cambiado después de apuntarlo (versión nueva) → se vuelve a leer y sustituye a las filas.
  // Si un archivo no aparece pero tampoco consta en la papelera (movido, o esta cuenta no lo ve), no se toca nada.
  async function cambiosEnDrive(archivos, filas) {
    const porId = new Map(archivos.map((f) => [f.id, f]));
    const grupos = new Map();
    for (const g of filas) {
      const id = idDeUrl(g.archivo_url);
      if (id && /drive/i.test(g.creado_por || "")) (grupos.get(id) || grupos.set(id, []).get(id)).push(g);
    }
    const quitar = [], cambiados = new Map();
    for (const [id, suyas] of grupos) {
      const f = porId.get(id);
      if (f) {
        const apuntado = Math.max(...suyas.map((g) => Date.parse(g.updated_at || g.created_at) || 0));
        if (apuntado && Date.parse(f.modifiedTime) > apuntado + 60000) cambiados.set(id, suyas);
        continue;
      }
      try {
        const meta = await drive("files/" + id, { fields: "trashed" });
        if (meta.trashed) quitar.push(...suyas);
      } catch (e) {
        if (!/^Drive 404/.test(String(e.message))) throw e;
      }
    }
    return { quitar, cambiados };
  }
  async function borrarFilas(sb, tabla, filas) {
    if (!filas.length) return;
    const r = await sb.from(tabla).delete().in("id", filas.map((g) => g.id)).select("id");
    if (r.error) throw new Error("No se han podido quitar las filas antiguas: " + r.error.message);
  }

  // opciones: { sb, usuario, interactivo, onEstado }
  async function sincronizar(opciones) {
    const { sb, usuario, interactivo } = opciones;
    const estado = opciones.onEstado || (() => {});
    if (!sb) throw new Error("La Caja no está conectada.");
    estado("Conectando con Drive…");
    await pedirToken(!!interactivo);
    const r = await sincronizarGastos(sb, usuario, estado);
    try {
      r.ingresos = await sincronizarIngresos(sb, usuario, estado);
    } catch (e) {
      if (String(e.message) === "DRIVE_API_APAGADA") throw e;
      r.ingresos = { revisados: 0, nuevas: [], revisar: [], error: String(e.message || e) };
    }
    return r;
  }

  // Facturas emitidas (carpetas «Ingresos») → tabla conta_facturas_emitidas.
  async function sincronizarIngresos(sb, usuario, estado) {
    estado("Buscando facturas emitidas en Drive…");
    const archivos = await archivosDeIngresos();
    const ex = await sb.from("conta_facturas_emitidas").select("id,archivo_url,numero,cliente,total_cents,creado_por,created_at");
    if (ex.error) throw new Error("No se han podido leer las facturas emitidas: " + ex.error.message);
    const { quitar, cambiados } = await cambiosEnDrive(archivos, ex.data);
    await borrarFilas(sb, "conta_facturas_emitidas", quitar);
    const quedan = ex.data.filter((g) => !quitar.includes(g));
    const ya = new Set(quedan.map((g) => idDeUrl(g.archivo_url)).filter((id) => id && !cambiados.has(id)));
    const numeros = new Set(quedan.filter((g) => g.numero && !cambiados.has(idDeUrl(g.archivo_url))).map((g) => normaliza(g.numero)));
    const nuevos = archivos.filter((f) => !ya.has(f.id) && /pdf|image\//.test(f.mimeType));
    const insertar = [], nuevas = [], revisar = [];
    let n = 0;
    for (const f of nuevos) {
      n += 1;
      estado(`Leyendo factura emitida ${n} de ${nuevos.length}: ${f.name}`);
      const url = "https://drive.google.com/file/d/" + f.id + "/view";
      let fila = null;
      try {
        if (/pdf/.test(f.mimeType)) {
          const texto = await textoPdf(await drive("files/" + f.id, { alt: "media" }, true));
          if (texto.replace(/\s/g, "").length > 20) {
            const r = parseEmitida(texto, f.name, { fechaArchivo: (f.createdTime || "").slice(0, 10) });
            fila = r.fila;
            if (r.avisos.length) fila.notas = ("REVISAR (" + r.avisos.join(", ") + "). " + fila.notas).trim();
          }
        }
      } catch (e) {
        if (String(e.message) === "DRIVE_API_APAGADA") throw e;
      }
      if (cambiados.has(f.id)) {
        if (!fila) continue; // no se puede leer la versión nueva: se deja lo que había
        await borrarFilas(sb, "conta_facturas_emitidas", cambiados.get(f.id));
      }
      if (!fila) fila = { fecha: (f.createdTime || "").slice(0, 10), numero: "", cliente: "REVISAR: " + f.name, base_cents: 0, iva_cents: 0, total_cents: 0, notas: "REVISAR: es una foto o un PDF sin texto, no se ha podido leer el importe." };
      if (fila.numero && numeros.has(normaliza(fila.numero)) && !/REVISAR/.test(fila.notas)) continue; // misma factura ya apuntada
      if (fila.numero) numeros.add(normaliza(fila.numero));
      insertar.push({ ...fila, archivo_url: url, creado_por: "sincronización Drive" + (usuario ? " (" + usuario + ")" : "") });
      (/REVISAR/.test(fila.notas) ? revisar : nuevas).push({ archivo: f.name, ...fila });
    }
    if (insertar.length) {
      estado("Guardando facturas emitidas…");
      const r = await sb.rpc("conta_importar_facturas_emitidas", { filas: insertar });
      if (r.error) throw new Error("No se han podido guardar las facturas emitidas: " + r.error.message);
    }
    return { revisados: archivos.length, nuevas, revisar, quitadas: quitar.map((g) => ({ proveedor: g.numero || g.cliente, total_cents: g.total_cents })) };
  }

  async function sincronizarGastos(sb, usuario, estado) {
    estado("Buscando facturas en Drive…");
    const archivos = await archivosDeGastos();
    const ex = await sb.from("conta_gastos").select("id,archivo_url,factura,proveedor,concepto,total_cents,creado_por,created_at,updated_at");
    if (ex.error) throw new Error("No se han podido leer los gastos: " + ex.error.message);
    const { quitar, cambiados } = await cambiosEnDrive(archivos, ex.data);
    await borrarFilas(sb, "conta_gastos", quitar);
    const quedan = ex.data.filter((g) => !quitar.includes(g));
    const ya = new Set(quedan.map((g) => idDeUrl(g.archivo_url)).filter((id) => id && !cambiados.has(id)));
    const claves = new Set(quedan.filter((g) => g.factura && !cambiados.has(idDeUrl(g.archivo_url))).map((g) => normaliza(g.proveedor) + "|" + normaliza(g.factura)));
    const nuevos = archivos.filter((f) => !ya.has(f.id) && /pdf|image\//.test(f.mimeType));
    const quitadas = quitar.map((g) => ({ proveedor: g.proveedor || g.concepto, total_cents: g.total_cents }));
    if (!nuevos.length) return { revisados: archivos.length, nuevas: [], revisar: [], omitidas: [], quitadas };

    const insertar = [], nuevas = [], revisar = [], omitidas = [];
    let n = 0;
    for (const f of nuevos) {
      n += 1;
      estado(`Leyendo factura ${n} de ${nuevos.length}: ${f.name}`);
      const url = "https://drive.google.com/file/d/" + f.id + "/view";
      let filas = [], textoOk = false;
      try {
        if (/pdf/.test(f.mimeType)) {
          const buf = await drive("files/" + f.id, { alt: "media" }, true);
          const texto = await textoPdf(buf);
          if (texto.replace(/\s/g, "").length > 20) { textoOk = true; filas = parseFactura(texto, f.name, { fechaArchivo: (f.createdTime || "").slice(0, 10), carpeta: f.carpeta }).filas; }
        }
      } catch (e) {
        if (String(e.message) === "DRIVE_API_APAGADA") throw e;
      }
      if (!textoOk) {
        filas = [{ fecha: (f.createdTime || "").slice(0, 10), concepto: "REVISAR: " + f.name, proveedor: "Sin identificar", categoria: "Otros", base_cents: 0, iva_rate: 0, iva_cents: 0, total_cents: 0, forma_pago: "banco", factura: f.name.replace(/\.[a-z0-9]+$/i, ""), notas: "Es una foto o un PDF sin texto: no lo puedo leer solo. Complétalo a mano." }];
      }
      if (cambiados.has(f.id)) {
        if (!textoOk) continue; // no se puede leer la versión nueva: se deja lo que había
        await borrarFilas(sb, "conta_gastos", cambiados.get(f.id));
      }
      // Misma factura ya apuntada por otro archivo: no se duplica
      const k = normaliza(filas[0].proveedor) + "|" + normaliza(filas[0].factura);
      if (filas[0].factura && claves.has(k) && textoOk) { omitidas.push({ archivo: f.name, motivo: "ya estaba apuntada (mismo proveedor y número)" }); continue; }
      claves.add(k);
      for (const fila of filas) {
        insertar.push({ ...fila, archivo_url: url, creado_por: "sincronización Drive" + (usuario ? " (" + usuario + ")" : "") });
        (/^REVISAR/.test(fila.concepto) || /REVISAR/.test(fila.notas || "") ? revisar : nuevas).push({ archivo: f.name, ...fila });
      }
    }
    if (insertar.length) {
      estado("Guardando en Contabilidad…");
      // La base de datos ignora lo que otra persona haya apuntado justo antes (misma factura y concepto).
      const r = await sb.rpc("conta_importar_gastos", { filas: insertar });
      if (r.error) throw new Error("No se han podido guardar los gastos: " + r.error.message);
      if (typeof r.data === "number" && r.data < insertar.length) omitidas.push({ archivo: "", motivo: `${insertar.length - r.data} fila(s) ya las había apuntado otra persona` });
    }
    return { revisados: archivos.length, nuevas, revisar, omitidas, quitadas };
  }

  return { parseFactura, parseEmitida, sincronizar, conectar: pedirToken, tokenActual: () => (token && Date.now() < caduca ? { token, caduca } : null), hayPermiso, textoPdf, numero, importes, fechaDe, CATEGORIAS };
});
