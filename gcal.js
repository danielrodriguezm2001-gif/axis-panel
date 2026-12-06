/* Axis · Panel de salas — Integración con Google Calendar (v4)
   - Autoenvío: al importar/sincronizar sesiones de AimHarder se crean los
     eventos en Google Calendar con el coach como invitado, sin pulsar nada
     (salvo "Conectar" una vez por navegador).
   - Sin duplicados: se guarda un registro permanente (axis-gcal-map) de qué
     sesión ya tiene evento creado y con qué id. Aunque el panel re-importe y
     borre sus propias marcas, el registro no se toca y cada sesión se envía
     UNA sola vez. Si ya está enviada, se mantiene.
   - Borrados: tras cada sincronización se compara con el Gist; si una sesión
     con evento creado ya no existe en AimHarder, se elimina su evento del
     Calendar (avisando a los invitados) y se quita del panel.
   - Botón "Limpiar duplicados": borra del Calendar los eventos "Axis ·"
     futuros repetidos (mismo título y misma hora), dejando solo uno.
*/
(function () {
  var CLIENT_ID = "359527306675-a5vpmnrbq28mv34vjehfi02nmf7o9ve0.apps.googleusercontent.com";
  var SCOPES = "https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/drive.readonly"; // un solo permiso para Calendar y Drive (lo pide «Sincronizar ahora»)
  var PERM_KEY = "axis-gcal-permiso4";
  var CUENTA = "theaxistraining@gmail.com";   // calendario de Axis: ahí se crean todos los eventos e invita a cada coach (organizador)
  var CUENTA_KEY = "axis-gcal-cuenta-v2";     // cada persona entra con su propio Google, con permiso de edición en ese calendario
  var CAL_KEY = "axis-gcal-calid";           // calendario «Axis · Sesiones» (donde van las sesiones de los demás coaches)
  var MIGRA_KEY = "axis-gcal-migrado-v3";
  var CAL_NOMBRE = "Axis · Sesiones";
  var INVITAR_KEY = "axis-gcal-invitar"; // "0" = modo prueba (no se avisa a nadie); por defecto se invita a los coaches con email
  var waiters = [];
  var API = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
  var MAP_KEY = "axis-gcal-map";
  var LOCK_KEY = "axis-gcal-lock";
  var tokenClient = null;
  var accessToken = null;
  var tokenExpiresAt = 0;
  var busy = false;
  var connecting = false;
  var writingGuard = false;

  function pad(n) { return String(n).padStart(2, "0"); }
  function todayISO() {
    var d = new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }
  function readJSON(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function writeJSON(key, value) {
    try {
      writingGuard = true;
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {} finally { writingGuard = false; }
  }

  /* Registro permanente: { [sessionId]: { eventId, date } } */
  function readMap() { return readJSON(MAP_KEY, {}); }
  function writeMap(m) { writeJSON(MAP_KEY, m); }

  /* Migración: sesiones marcadas como enviadas por la versión anterior entran
     al registro (sin eventId conocido) para que NO se reenvíen nunca. */
  function migrateOldFlags() {
    var map = readMap();
    var sessions = readJSON("axis-sessions", []);
    var changed = false;
    sessions.forEach(function (s) {
      if (s && s.gcalSent && !map[String(s.id)]) {
        map[String(s.id)] = { eventId: null, date: s.date };
        changed = true;
      }
    });
    if (changed) writeMap(map);
  }

  /* Detectar cambios de sesiones (sincronización/import del panel) */
  var nativeSetItem = window.localStorage.setItem.bind(window.localStorage);
  window.localStorage.setItem = function (key, value) {
    nativeSetItem(key, value);
    if (key === "axis-sessions" && !writingGuard) scheduleRun();
  };

  var runTimer = null;
  function scheduleRun() {
    if (runTimer) clearTimeout(runTimer);
    runTimer = setTimeout(runCycle, 1000);
  }

  /* Candado entre pestañas para no enviar por duplicado si hay dos abiertas */
  function acquireLock() {
    try {
      var now = Date.now();
      var lock = parseInt(window.localStorage.getItem(LOCK_KEY) || "0", 10);
      if (lock && now - lock < 45000) return false;
      nativeSetItem(LOCK_KEY, String(now));
      return true;
    } catch (e) { return true; }
  }
  function releaseLock() {
    try { window.localStorage.removeItem(LOCK_KEY); } catch (e) {}
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      if (k === "style") Object.assign(node.style, attrs[k]);
      else if (k === "text") node.textContent = attrs[k];
      else if (k.indexOf("on") === 0) node.addEventListener(k.slice(2).toLowerCase(), attrs[k]);
      else node.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { node.appendChild(c); });
    return node;
  }

  var statusLine, connectBtn, dedupBtn, logLine;

  function buildWidget() {
    var box = el("div", {
      style: {
        position: "fixed", right: "18px", bottom: "18px", zIndex: 999999,
        width: "300px", background: "#fff", border: "1px solid #DDE4E0",
        borderRadius: "12px", boxShadow: "0 4px 18px rgba(0,0,0,.18)",
        fontFamily: "Barlow, system-ui, sans-serif", overflow: "hidden"
      }
    });
    var header = el("div", {
      style: { background: "#12211B", color: "#fff", padding: "10px 14px", fontWeight: "700", fontSize: "14px" },
      text: "Google Calendar · autoenvío"
    });
    var body = el("div", { style: { padding: "12px 14px", display: "grid", gap: "8px" } });

    statusLine = el("div", { style: { fontSize: "12px", color: "#5A6B63" }, text: 'Desconectado. Pulsa "Conectar" una vez para activar el autoenvío.' });
    connectBtn = el("button", {
      text: "Conectar con Google Calendar",
      style: btnStyle(true),
      onclick: function () { connect(true); }
    });
    dedupBtn = el("button", {
      text: "Limpiar duplicados del calendario",
      style: btnStyle(false),
      onclick: cleanupDuplicates
    });
    dedupBtn.style.display = "none";
    logLine = el("div", { style: { fontSize: "12px", color: "#5A6B63", whiteSpace: "pre-wrap" } });

    var toggle = el("button", {
      text: "▾", title: "Minimizar",
      style: { background: "transparent", border: "none", color: "#fff", cursor: "pointer", float: "right", fontSize: "14px" }
    });
    header.appendChild(toggle);
    body.appendChild(statusLine);
    body.appendChild(connectBtn);
    body.appendChild(dedupBtn);
    body.appendChild(logLine);
    toggle.addEventListener("click", function () {
      var collapsed = body.style.display === "none";
      body.style.display = collapsed ? "grid" : "none";
      toggle.textContent = collapsed ? "▾" : "▸";
    });
    /* En pantallas estrechas el widget tapa media pantalla: arranca minimizado. */
    if (window.innerWidth < 700) {
      body.style.display = "none";
      toggle.textContent = "▸";
      box.style.width = "auto";
    }
    box.appendChild(header);
    box.appendChild(body);
    document.body.appendChild(box);
  }

  function btnStyle(primary) {
    return {
      border: "none", borderRadius: "8px", padding: "9px 12px", font: "600 13px Barlow, sans-serif",
      cursor: "pointer", background: primary ? "#12211B" : "#E5F4E9", color: primary ? "#fff" : "#12211B"
    };
  }

  function ensureTokenClient() {
    if (tokenClient || !window.google || !window.google.accounts || !window.google.accounts.oauth2) return;
    tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPES,
      callback: function (resp) {
        connecting = false;
        if (resp.error) {
          accessToken = null;
          setStatus('Desconectado. Pulsa "Sincronizar ahora" para activar el calendario.', true);
          waiters.splice(0).forEach(function (w) { w(false); });
          return;
        }
        accessToken = resp.access_token;
        tokenExpiresAt = Date.now() + (resp.expires_in || 3500) * 1000;
        try { nativeSetItem(PERM_KEY, "1"); } catch (e) {}
        setStatus("Conectado · el calendario se actualiza con cada sincronización.", false);
        waiters.splice(0).forEach(function (w) { w(true); });
        runCycle();
      },
      error_callback: function () {
        connecting = false;
        waiters.splice(0).forEach(function (w) { w(false); });
      }
    });
  }

  function setStatus(msg, showConnect) {
    if (statusLine) statusLine.textContent = msg;
    if (connectBtn) connectBtn.style.display = showConnect ? "inline-block" : "none";
  }

  function hayPermiso() { try { return window.localStorage.getItem(PERM_KEY) === "1"; } catch (e) { return false; } }
  /* Conecta con Google (si hace falta) y devuelve true/false. Se usa desde «Sincronizar ahora». */
  function conectar(interactive) {
    return new Promise(function (ok) {
      if (accessToken && Date.now() < tokenExpiresAt - 5000) return ok(true);
      waiters.push(ok);
      connect(interactive);
      setTimeout(function () { var i = waiters.indexOf(ok); if (i >= 0) { waiters.splice(i, 1); ok(false); } }, 90000);
    });
  }
  function connect(interactive) {
    ensureTokenClient();
    if (!tokenClient) { setTimeout(function () { connect(interactive); }, 500); return; }
    if (connecting) return;
    connecting = true;
    if (interactive) setStatus("Conectando…", false);
    tokenClient.requestAccessToken({ prompt: interactive && !hayPermiso() ? "consent" : "" });
    setTimeout(function () {
      if (connecting) {
        connecting = false;
        if (!accessToken) setStatus('Desconectado. Pulsa "Conectar" una vez para activar el autoenvío.', true);
      }
    }, 6000);
  }

  function invitar() { try { return window.localStorage.getItem(INVITAR_KEY) !== "0"; } catch (e) { return true; } }
  function avisos() { return invitar() ? "all" : "none"; }
  function coachOf(id, coaches) { return coaches.find(function (c) { return c.id === id; }); }
  function roomOf(id, rooms) { return rooms.find(function (r) { return r.id === id; }); }

  /* Color de Google Calendar por coach: se elige el color de la paleta de Google más parecido al
     color de su ficha, sin repetir entre coaches mientras queden libres. */
  var PALETA = { "1": "#a4bdfc", "2": "#7ae7bf", "3": "#dbadff", "4": "#ff887c", "5": "#fbd75b", "6": "#ffb878", "7": "#46d6db", "8": "#e1e1e1", "9": "#5484ed", "10": "#51b749", "11": "#dc2127" };
  function rgb(h) { h = String(h || "#888888").replace("#", ""); return [parseInt(h.slice(0, 2), 16) || 0, parseInt(h.slice(2, 4), 16) || 0, parseInt(h.slice(4, 6), 16) || 0]; }
  function dist(a, b) { var x = rgb(a), y = rgb(b); return Math.pow(x[0] - y[0], 2) + Math.pow(x[1] - y[1], 2) + Math.pow(x[2] - y[2], 2); }
  function coloresPorCoach(coaches) {
    var ids = Object.keys(PALETA), lista = coaches.slice(0, 9), mejor = null, mejorD = Infinity;
    /* Reparto de menor distancia total (cada coach con un color distinto de la paleta). */
    (function buscar(k, usados, acum, elegido) {
      if (acum >= mejorD) return;
      if (k === lista.length) { mejorD = acum; mejor = elegido.slice(); return; }
      ids.forEach(function (id) {
        if (usados[id]) return;
        usados[id] = true; elegido[k] = id;
        buscar(k + 1, usados, acum + dist(lista[k].color, PALETA[id]), elegido);
        usados[id] = false;
      });
    })(0, {}, 0, []);
    var res = {};
    coaches.forEach(function (c, k) {
      if (mejor && k < lista.length) res[c.id] = mejor[k];
      else { var b = ids.slice().sort(function (a, z) { return dist(c.color, PALETA[a]) - dist(c.color, PALETA[z]); })[0]; res[c.id] = b; }
    });
    return res;
  }
  function buildEvent(s, coaches, rooms) {
    var coach = coachOf(s.coachId, coaches);
    var room = roomOf(s.roomId, rooms);
    var attendees = [];
    if (invitar() && coach && coach.email) attendees.push({ email: coach.email });
    var color = coloresPorCoach(coaches)[s.coachId];
    return {
      colorId: color,
      summary: "Axis · " + s.title + " — " + ((coach && coach.name) || s.coachRaw || "?") + " (" + ((room && room.name) || "?") + ")",
      description: "Sala: " + ((room && room.name) || "?") + (s.client ? " · Cliente: " + s.client : ""),
      start: { dateTime: s.date + "T" + s.start + ":00", timeZone: "Europe/Madrid" },
      end: { dateTime: s.date + "T" + s.end + ":00", timeZone: "Europe/Madrid" },
      attendees: attendees
    };
  }

  function api(path, opts, cal) {
    opts = opts || {};
    opts.headers = Object.assign({ Authorization: "Bearer " + accessToken }, opts.headers || {});
    return fetch(calApi(cal) + path, opts);
  }
  function calApi(cal) { return "https://www.googleapis.com/calendar/v3/calendars/" + encodeURIComponent(cal || "primary") + "/events"; }
  function calId() { try { return window.localStorage.getItem(CAL_KEY) || ""; } catch (e) { return ""; } }
  /* A qué calendario va una sesión: solo las del dueño (Daniel) se crean, en el calendario principal de la cuenta conectada. */
  async function calendarioDe(coach) {
    return CUENTA; // calendario compartido de Axis; cada coach recibe su invitación
  }

  /* ---------- envío de sesiones nuevas ---------- */
  var dayEventsCache = {};
  async function listAxisEvents(dateISO, cal) {
    var ck = (cal || "primary") + "|" + dateISO;
    if (dayEventsCache[ck]) return dayEventsCache[ck];
    try {
      var d = new Date(dateISO + "T00:00:00");
      var prev = new Date(d.getTime() - 86400000).toISOString();
      var next = new Date(d.getTime() + 2 * 86400000).toISOString();
      var res = await api("?timeMin=" + encodeURIComponent(prev) + "&timeMax=" + encodeURIComponent(next) + "&singleEvents=true&maxResults=250&q=" + encodeURIComponent("Axis"), {}, cal);
      if (res.ok) {
        var data = await res.json();
        dayEventsCache[ck] = (data.items || []).filter(function (ev) {
          return (ev.summary || "").indexOf("Axis ·") === 0 && ev.start && ev.start.dateTime;
        });
        return dayEventsCache[ck];
      }
    } catch (e) {}
    dayEventsCache[ck] = [];
    return dayEventsCache[ck];
  }

  async function sendPending() {
    var map = readMap();
    var today = todayISO();
    var sessions = readJSON("axis-sessions", []);
    var toSend = sessions.filter(function (s) {
      return s && s.date && s.date >= today && !map[String(s.id)];
    });
    if (!toSend.length) return { ok: 0, linked: 0, fail: 0, noEmail: 0 };

    dayEventsCache = {};
    var coaches = readJSON("axis-coaches", []);
    var rooms = readJSON("axis-rooms", []);
    var ok = 0, linked = 0, fail = 0, noEmail = 0, errCal = "";

    for (var i = 0; i < toSend.length; i++) {
      var s = toSend[i];
      var coach = coachOf(s.coachId, coaches);
      var body = buildEvent(s, coaches, rooms);

      /* Antiduplicados: si ya hay un evento idéntico en el Calendar
         (mismo título y misma hora de inicio), se reutiliza y NO se crea otro. */
      var existing = null;
      var cal = await calendarioDe(coach);
      var dayEvents = await listAxisEvents(s.date, cal);
      for (var j = 0; j < dayEvents.length; j++) {
        if (dayEvents[j].summary === body.summary &&
            dayEvents[j].start.dateTime.indexOf(s.date + "T" + s.start) === 0) {
          existing = dayEvents[j];
          break;
        }
      }
      if (existing) {
        map[String(s.id)] = { eventId: existing.id, date: s.date, cal: cal, col: null };
        writeMap(map);
        s.gcalSent = true;
        linked++;
        continue;
      }

      if (!coach || !coach.email) noEmail++;
      if (invitar() && coach && coach.email) await new Promise(function (r) { setTimeout(r, 300); });
      try {
        var res = await api("?sendUpdates=" + avisos(), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body)
        }, cal);
        if (res.ok) {
          var ev = await res.json();
          ok++;
          map[String(s.id)] = { eventId: ev.id || null, date: s.date, cal: cal, col: body.colorId || null };
          writeMap(map);
          s.gcalSent = true;
          /* añadirlo a la caché del día para no duplicar dentro del mismo ciclo */
          dayEventsCache[cal + "|" + s.date] = (dayEventsCache[cal + "|" + s.date] || []).concat([{ id: ev.id, summary: body.summary, start: { dateTime: s.date + "T" + s.start + ":00" } }]);
        } else if (res.status === 401) {
          fail++;
          accessToken = null;
          break;
        } else if (res.status === 403 || res.status === 404 || res.status === 429) {
          var motivo = "";
          try { var je = await res.json(); motivo = (je.error && je.error.errors && je.error.errors[0] && je.error.errors[0].reason) || ""; } catch (e2) {}
          fail++;
          if (res.status === 429 || /rateLimit|quotaExceeded|limitExceeded/i.test(motivo)) {
            errCal = "Google limita cuántas invitaciones se pueden enviar seguidas: las que faltan se crearán en la próxima sincronización";
          } else {
            errCal = "esta cuenta de Google no puede editar el calendario " + CUENTA + ": hay que compartirlo con ella (permiso «Hacer cambios en eventos»)";
          }
          break;
        } else fail++;
      } catch (e) { fail++; }
    }

    writeJSON("axis-sessions", sessions);
    return { ok: ok, linked: linked, fail: fail, noEmail: noEmail, err: errCal };
  }

  /* ---------- borrado de sesiones eliminadas en AimHarder ---------- */
  async function deleteEventById(eventId, cal, sinAvisos) {
    var res = await api("/" + encodeURIComponent(eventId) + "?sendUpdates=" + (sinAvisos ? "none" : avisos()), { method: "DELETE" }, cal);
    return res.ok || res.status === 404 || res.status === 410;
  }

  async function findEventIdByDate(dateISO, sessionStart, cal) {
    /* Para registros antiguos sin eventId: busca el evento "Axis ·" de ese
       día cuya hora de inicio coincida. Ventana ±1 día para cubrir husos. */
    try {
      var d = new Date(dateISO + "T00:00:00");
      var prev = new Date(d.getTime() - 86400000).toISOString();
      var next = new Date(d.getTime() + 2 * 86400000).toISOString();
      var res = await api("?timeMin=" + encodeURIComponent(prev) + "&timeMax=" + encodeURIComponent(next) + "&singleEvents=true&maxResults=250&q=" + encodeURIComponent("Axis"), {}, cal);
      if (!res.ok) return null;
      var data = await res.json();
      var items = data.items || [];
      for (var i = 0; i < items.length; i++) {
        var st = items[i].start && items[i].start.dateTime;
        if (st && st.indexOf(dateISO + "T" + sessionStart) === 0 && (items[i].summary || "").indexOf("Axis ·") === 0) {
          return items[i].id;
        }
      }
    } catch (e) {}
    return null;
  }

  async function removeDeleted() {
    var url = (readJSON.length, window.localStorage.getItem("axis-autosync-url"));
    try { url = url ? JSON.parse(url) : ""; } catch (e) {}
    if (!url || typeof url !== "string" || !url.trim()) return { removed: 0 };

    var raw;
    try {
      var res = await fetch(url.trim() + (url.indexOf("?") !== -1 ? "&" : "?") + "_=" + Date.now());
      if (!res.ok) return { removed: 0 };
      raw = await res.json();
    } catch (e) { return { removed: 0 }; }

    var json = raw;
    if (raw && raw.files && raw.files["axis-sessions.json"] && typeof raw.files["axis-sessions.json"].content === "string") {
      try { json = JSON.parse(raw.files["axis-sessions.json"].content); } catch (e) { return { removed: 0 }; }
    }
    var days = (json && json.days) || {};
    var today = todayISO();

    /* Días futuros que cubre el Gist y los ids que contienen */
    var coveredDays = {};
    var liveIds = {};
    /* Las clases recurrentes comparten id en AimHarder: el panel (idsUnicos en panel.js) deja
       el id original a la aparición más antigua y llama "id@fecha" a las demás. Se aplica la
       misma regla, recorriendo todos los días en orden, y se dan por vivos ambos formatos. */
    var vistos = {};
    Object.keys(days).sort().forEach(function (d) {
      var futuro = d >= today;
      if (futuro) coveredDays[d] = true;
      (Array.isArray(days[d]) ? days[d] : []).forEach(function (r) {
        if (!r || r.id === undefined) return;
        var id = String(r.id);
        var repetido = !!vistos[id];
        vistos[id] = true;
        if (!futuro) return;
        liveIds[id] = true;
        if (repetido) liveIds[id + "@" + d] = true;
      });
    });

    var map = readMap();
    var sessions = readJSON("axis-sessions", []);
    var byId = {};
    sessions.forEach(function (s) { if (s) byId[String(s.id)] = s; });

    var removed = 0;
    var ids = Object.keys(map);
    for (var i = 0; i < ids.length; i++) {
      var sid = ids[i];
      var info = map[sid];
      if (!info || !info.date || info.date < today) continue;
      if (!coveredDays[info.date]) continue;      /* el Gist no cubre ese día: no tocar */
      if (liveIds[sid]) continue;                  /* sigue existiendo en AimHarder */

      /* La sesión ha desaparecido de AimHarder → borrar del Calendar */
      var eventId = info.eventId;
      if (!eventId) {
        var sess = byId[sid];
        eventId = await findEventIdByDate(info.date, (sess && sess.start) || "", info.cal || "primary");
      }
      var deleted = true;
      if (eventId) deleted = await deleteEventById(eventId, info.cal || "primary");
      if (deleted) {
        delete map[sid];
        writeMap(map);
        removed++;
      }
    }

    if (removed) {
      /* quitarlas también del panel */
      var remaining = sessions.filter(function (s) {
        if (!s || !s.date || s.date < today) return true;
        if (!coveredDays[s.date]) return true;
        return !!liveIds[String(s.id)];
      });
      if (remaining.length !== sessions.length) writeJSON("axis-sessions", remaining);
    }
    return { removed: removed };
  }

  /* Pone (o corrige) el color de los eventos futuros ya creados, una vez por evento y color. */
  async function repintar() {
    var map = readMap(), coaches = readJSON("axis-coaches", []), sessions = readJSON("axis-sessions", []);
    var porId = {}; sessions.forEach(function (s) { if (s) porId[String(s.id)] = s; });
    var colores = coloresPorCoach(coaches), hoy = todayISO(), n = 0, cambios = false;
    var ids = Object.keys(map);
    for (var i = 0; i < ids.length && n < 120; i++) {
      var info = map[ids[i]], s = porId[ids[i]];
      if (!info || !info.eventId || !s || info.date < hoy) continue;
      var deseado = colores[s.coachId];
      if (!deseado || info.col === deseado) continue;
      var res = await api("/" + encodeURIComponent(info.eventId) + "?sendUpdates=none", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ colorId: deseado }) }, info.cal || CUENTA);
      if (res.ok) { info.col = deseado; cambios = true; n++; }
      else if (res.status === 404 || res.status === 410) { info.col = deseado; cambios = true; }
      else if (res.status === 403) break;
    }
    if (cambios) writeMap(map);
    return n;
  }

  /* ---------- ciclo completo ---------- */
  async function runCycle() {
    if (busy) return "ya se estaba actualizando";
    if (!accessToken) {
      var map = readMap();
      var today = todayISO();
      var pending = readJSON("axis-sessions", []).filter(function (s) {
        return s && s.date && s.date >= today && !map[String(s.id)];
      }).length;
      if (pending && connectBtn && connectBtn.style.display !== "none") {
        setStatus(pending + ' sesión(es) nueva(s) esperando. Pulsa "Conectar" para enviarlas.', true);
      }
      return "sin conexión con Google Calendar";
    }
    if (Date.now() > tokenExpiresAt - 5000) { connect(false); return "renovando el permiso de Google"; }
    if (!acquireLock()) return "otra pestaña ya lo está actualizando";

    busy = true;
    try {
      var movidas = 0;
      var sent = await sendPending();
      var del = await removeDeleted();
      var pintadas = 0;
      try { pintadas = await repintar(); } catch (e) {}
      var parts = [];
      if (pintadas) parts.push(pintadas + " eventos con su color de coach");
      if (movidas) parts.push(movidas + " sesiones de otros coaches quitadas de tu calendario principal");
      if (sent.ok) parts.push("enviadas " + sent.ok);
      if (sent.linked) parts.push(sent.linked + " ya estaban en el Calendar (vinculadas, sin reenviar)");
      if (del.removed) parts.push("borradas del Calendar " + del.removed);
      if (sent.fail) parts.push(sent.fail + " con error" + (sent.err ? " (" + sent.err + ")" : ""));
      if (sent.noEmail) parts.push(sent.noEmail + " sin email de coach");
      if (!invitar()) parts.push("modo prueba: no se envía ninguna invitación a los coaches");
      if (!accessToken) setStatus('El acceso caducó. Pulsa "Sincronizar ahora" para reactivar el calendario.', true);
      return parts.length ? parts.join(" · ") : "calendario al día";
    } finally {
      busy = false;
      releaseLock();
    }
  }

  /* ---------- limpieza de duplicados ya creados ---------- */
  async function cleanupDuplicates() {
    if (!accessToken) return "Conecta primero con «Sincronizar ahora».";
    var logLine = { textContent: "" };
    try {
      var now = new Date().toISOString();
      var horizon = new Date(Date.now() + 120 * 86400000).toISOString();
      var res = await api("?timeMin=" + encodeURIComponent(now) + "&timeMax=" + encodeURIComponent(horizon) + "&singleEvents=true&maxResults=2500&orderBy=startTime&q=" + encodeURIComponent("Axis"), {});
      if (!res.ok) { return "No se pudo leer el calendario (" + res.status + ")."; }
      var data = await res.json();
      var items = (data.items || []).filter(function (ev) {
        return (ev.summary || "").indexOf("Axis ·") === 0 && ev.start && ev.start.dateTime;
      });
      var seen = {};
      var toDelete = [];
      items.forEach(function (ev) {
        var key = ev.summary + "|" + ev.start.dateTime;
        if (seen[key]) toDelete.push(ev);
        else seen[key] = ev;
      });
      var deleted = 0;
      for (var i = 0; i < toDelete.length; i++) {
        if (await deleteEventById(toDelete[i].id)) deleted++;
      }
      /* re-vincular el registro a los eventos que quedan */
      var map = readMap();
      Object.keys(map).forEach(function (sid) {
        var info = map[sid];
        if (info && !info.eventId) return; /* nada que corregir */
      });
      logLine.textContent = deleted
        ? "Eliminados " + deleted + " evento(s) duplicado(s) del calendario."
        : "No se han encontrado duplicados futuros.";
    } catch (e) {
      logLine.textContent = "Error al limpiar duplicados: " + e.message;
    }
    return logLine.textContent;
  }

  /* Renovación silenciosa del token */
  setInterval(function () {
    if (accessToken && Date.now() > tokenExpiresAt - 5 * 60 * 1000) connect(false);
  }, 60000);
  /* Red de seguridad periódica */
  setInterval(runCycle, 120000);

  function waitForGis(retries) {
    ensureTokenClient();
    if (tokenClient || retries <= 0) return;
    setTimeout(function () { waitForGis(retries - 1); }, 500);
  }

  /* (migrateOldFlags ya no se usa: el registro de enviadas es solo el mapa de eventos) */
  /* Los eventos ahora los crea la cuenta principal: el registro de «ya enviadas» de otra cuenta no vale. */
  try { if (window.localStorage.getItem(CUENTA_KEY) !== CUENTA) { writeMap({}); nativeSetItem(CUENTA_KEY, CUENTA); } } catch (e) {}
  waitForGis(20);
  /* Si este navegador ya dio el permiso, intenta reconectar en silencio al abrir. */
  if (hayPermiso()) setTimeout(function () { connect(false); }, 2500);
  /* API para el botón general «Sincronizar ahora» del panel */
  window.AxisGcal = {
    hayPermiso: hayPermiso,
    conectar: conectar,
    ejecutar: function () { return runCycle(); },
    /* Usa el permiso de Google que ya se pidió para Drive (mismo permiso: Drive + Calendar) en el clic de «Sincronizar ahora». */
    adoptarToken: function (t) {
      if (!t || !t.token) return false;
      accessToken = t.token; tokenExpiresAt = t.caduca;
      try { nativeSetItem(PERM_KEY, "1"); } catch (e) {}
      setStatus("Conectado · el calendario se actualiza con cada sincronización.", false);
      return true;
    },
    limpiarDuplicados: cleanupDuplicates,
    calendarioId: calId,
    invitando: invitar
  };
})();
