/* Aviso «hay una versión nueva del panel».
   Cada subida cambia algún ?v=N de index.html. Aquí se vuelve a leer index.html sin caché
   y, si pide un archivo que esta pestaña no tiene cargado, se muestra el aviso para recargar.
   Va aparte de panel.js para que funcione aunque el panel falle. */
(function () {
  "use strict";
  var CADA = 3 * 60 * 1000;      // comprobar cada 3 minutos
  var APLAZAR = 10 * 60 * 1000;  // «Más tarde»: vuelve a salir a los 10 minutos
  var aplazadoHasta = 0, ultima = 0, mirando = false;

  function cargados() {
    var m = {};
    document.querySelectorAll('script[src*="?v="], link[href*="?v="]').forEach(function (e) {
      m[e.getAttribute("src") || e.getAttribute("href")] = true;
    });
    return m;
  }

  function hayNueva(html) {
    var tengo = cargados(), re = /<(?:script|link)\b[^>]*?\b(?:src|href)="([^"]+\?v=\d+)"/g, r;
    var sinComentarios = html.replace(/<!--[\s\S]*?-->/g, "");
    while ((r = re.exec(sinComentarios))) if (!tengo[r[1]]) return true;
    return false;
  }

  function comoRecargar() {
    var ua = navigator.userAgent;
    var tactil = navigator.maxTouchPoints > 1;
    if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && tactil))
      return { aqui: "iPhone o iPad", pasos: "Desliza hacia abajo desde arriba del todo, o toca el botón ↻ de la barra de direcciones. Si no cambia, cierra la pestaña y vuelve a abrir el panel." };
    if (/Android/.test(ua))
      return { aqui: "móvil Android", pasos: "Desliza hacia abajo desde arriba del todo, o abre el menú ⋮ y toca ↻. Si no cambia, cierra la pestaña y vuelve a abrir el panel." };
    if (/Macintosh/.test(ua))
      return { aqui: "Mac", teclas: ["⌘", "Shift", "R"] };
    return { aqui: "ordenador con Windows", teclas: ["Ctrl", "F5"], nota: "En algunos portátiles es Ctrl + Fn + F5." };
  }

  function recargar() {
    // Pide index.html de nuevo saltándose la caché del navegador y después recarga.
    var seguir = function () { location.reload(); };
    fetch(location.href, { cache: "reload" }).then(seguir, seguir);
  }

  function el(tag, estilo, texto) {
    var e = document.createElement(tag);
    if (estilo) e.style.cssText = estilo;
    if (texto != null) e.textContent = texto;
    return e;
  }

  function mostrar() {
    if (document.getElementById("axis-aviso-version") || Date.now() < aplazadoHasta) return;
    var c = comoRecargar();
    var fondo = el("div", "position:fixed;inset:0;z-index:2147483000;background:rgba(10,10,10,.55);display:flex;align-items:center;justify-content:center;padding:18px;font-family:'Barlow',system-ui,sans-serif;");
    fondo.id = "axis-aviso-version";
    var caja = el("div", "background:#fff;color:#12211B;border-radius:18px;max-width:420px;width:100%;max-height:100%;overflow:auto;padding:24px;box-shadow:0 24px 60px rgba(0,0,0,.35);box-sizing:border-box;");
    caja.setAttribute("role", "alertdialog");
    caja.setAttribute("aria-modal", "true");
    caja.setAttribute("aria-labelledby", "axis-aviso-titulo");

    var titulo = el("h2", "margin:0 0 8px;font-size:24px;line-height:1.15;font-family:'Barlow Condensed','Barlow',system-ui,sans-serif;", "Hay una versión nueva del panel");
    titulo.id = "axis-aviso-titulo";
    caja.appendChild(titulo);
    caja.appendChild(el("p", "margin:0 0 16px;font-size:15px;line-height:1.45;color:#5A6B63;", "Recarga la página para verla. Si estás a medias de escribir algo, guárdalo antes."));

    var boton = el("button", "display:block;width:100%;border:0;border-radius:12px;background:#0A0A0A;color:#fff;font:600 16px 'Barlow',system-ui,sans-serif;padding:13px;cursor:pointer;", "Recargar ahora");
    boton.type = "button";
    boton.onclick = function () { boton.textContent = "Recargando…"; boton.disabled = true; recargar(); };
    caja.appendChild(boton);

    var ayuda = el("div", "margin-top:16px;background:#F3F6F4;border-radius:12px;padding:12px 14px;font-size:14px;line-height:1.45;");
    ayuda.appendChild(el("div", "font-weight:600;margin-bottom:6px;", "O hazlo a mano en este " + c.aqui + ":"));
    if (c.teclas) {
      var fila = el("div", "display:flex;align-items:center;gap:6px;flex-wrap:wrap;");
      c.teclas.forEach(function (t, i) {
        if (i) fila.appendChild(el("span", "color:#5A6B63;", "+"));
        fila.appendChild(el("kbd", "display:inline-block;min-width:22px;text-align:center;background:#fff;border:1px solid #CBD5D0;border-bottom-width:3px;border-radius:7px;padding:3px 9px;font:600 14px 'Barlow',system-ui,sans-serif;", t));
      });
      ayuda.appendChild(fila);
      if (c.nota) ayuda.appendChild(el("div", "margin-top:6px;color:#5A6B63;font-size:13px;", c.nota));
    } else {
      ayuda.appendChild(el("div", null, c.pasos));
    }
    caja.appendChild(ayuda);

    var luego = el("button", "display:block;margin:12px auto 0;border:0;background:none;color:#5A6B63;font:500 14px 'Barlow',system-ui,sans-serif;text-decoration:underline;cursor:pointer;padding:6px;", "Más tarde");
    luego.type = "button";
    luego.onclick = function () {
      aplazadoHasta = Date.now() + APLAZAR;
      fondo.remove();
      setTimeout(mirar, APLAZAR + 1000);
    };
    caja.appendChild(luego);

    fondo.appendChild(caja);
    document.body.appendChild(fondo);
    boton.focus();
  }

  function mirar() {
    if (mirando || location.protocol === "file:") return;
    mirando = true;
    ultima = Date.now();
    fetch(location.pathname + "?comprobar=" + Date.now(), { cache: "no-store" })
      .then(function (r) { return r.ok ? r.text() : ""; })
      .then(function (html) { if (html && hayNueva(html)) mostrar(); })
      .catch(function () { /* sin conexión: ya se volverá a mirar */ })
      .then(function () { mirando = false; });
  }

  // Al volver a la pestaña (o desbloquear el móvil) se mira enseguida.
  function alVolver() { if (!document.hidden && Date.now() - ultima > 30000) mirar(); }

  setTimeout(mirar, 4000);
  setInterval(mirar, CADA);
  document.addEventListener("visibilitychange", alVolver);
  window.addEventListener("focus", alVolver);
  window.addEventListener("pageshow", alVolver);
})();
