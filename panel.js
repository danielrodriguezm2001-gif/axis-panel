const { useState, useEffect, useMemo, useRef } = React;
const DAY_START = 7;
const DAY_END = 22;
const PX_PER_MIN = 1.35;
const DEFAULT_COACHES = [
  { id: "erik", name: "Erik Benavides", role: "Entrenador personal / Fisio", color: "#0D9488", email: "" },
  { id: "marc", name: "Marc Rosa", role: "Entrenador personal", color: "#2563EB", email: "" },
  { id: "daniel", name: "Daniel Rodriguez", role: "Entrenador personal", color: "#D97706", email: "" },
  { id: "sergio", name: "Sergio Mar\xEDn", role: "Entrenador personal", color: "#9333EA", email: "" },
  { id: "marti", name: "Mart\xED", role: "Entrenador personal", color: "#DB2777", email: "" },
  { id: "marina", name: "Marina", role: "Entrenador personal", color: "#0891B2", email: "" }
];
const DEFAULT_ROOMS = [
  { id: "training", name: "Training Zone" },
  { id: "pequena", name: "Sala Pequeña" },
  { id: "grande", name: "Sala Grande" }
];
const LEGACY_ROOM_MAP = { sala1: "grande", sala2: "pequena" };
const DEFAULT_GUESS_ROOM = "grande";
const UNKNOWN_COLOR = "#6B7280";
const PAYMENTS_SEED = [];
const pad = (n) => String(n).padStart(2, "0");
const todayISO = () => {
  const d = /* @__PURE__ */ new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const toMin = (hhmm) => {
  const [h, m] = (hhmm || "0:0").split(":").map(Number);
  return h * 60 + (m || 0);
};
const fmtDateHuman = (iso) => {
  try {
    const d = /* @__PURE__ */ new Date(iso + "T12:00:00");
    return d.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" });
  } catch (e) {
    return iso;
  }
};
const shiftDay = (iso, delta) => {
  const d = /* @__PURE__ */ new Date(iso + "T12:00:00");
  d.setDate(d.getDate() + delta);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const uid = () => Math.random().toString(36).slice(2, 10);
const stripAccents = (s) => (s || "").toString().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const nameKey = (s) => stripAccents(s).replace(/[^a-zñ\s]/g, " ").replace(/qu/g, "k").replace(/ck/g, "k").replace(/c(?=[aouñ\s]|$)/g, "k").replace(/\s+/g, " ").trim();
const matchCoach = (apiName, coaches) => {
  const apiTokens = nameKey(apiName).split(" ").filter(Boolean);
  if (!apiTokens.length) return void 0;
  let best;
  let bestScore = 0;
  for (const c of coaches) {
    const cTokens = nameKey(c.name).split(" ").filter(Boolean);
    const score = cTokens.filter((t) => apiTokens.includes(t)).length;
    if (score > bestScore) {
      best = c;
      bestScore = score;
    }
  }
  return best;
};
const PRODUCT_ORDER = [
  "Sesi\xF3n individual",
  "Pack 4",
  "Pack 8",
  "Small group / Grupo reducido",
  "Online",
  "Valoraci\xF3n inicial",
  "Fisio"
];
function categorize(title) {
  const t = stripAccents(title);
  if (!t) return "Sin tipo";
  if (t.includes("valoracion")) return "Valoraci\xF3n inicial";
  if (/pack\s*4|bono\s*4|4\s*sesiones/.test(t)) return "Pack 4";
  if (/pack\s*8|bono\s*8|8\s*sesiones/.test(t)) return "Pack 8";
  if (t.includes("small group") || t.includes("grupo reducido") || t.includes("grupo")) return "Small group / Grupo reducido";
  if (t.includes("online")) return "Online";
  if (t.includes("fisio")) return "Fisio";
  if (t.includes("individual") || t.includes("sesion")) return "Sesi\xF3n individual";
  return title.trim().charAt(0).toUpperCase() + title.trim().slice(1);
}
const eur = (n) => n.toLocaleString("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
// REGLA: Axis es una entidad propia desde el inicio, igual que un coach.
// Los pagos creados por "Axis Health & Performance", por el administrador o
// por cualquier usuario que no sea un coach conocido van a "Axis", NUNCA a Marc.
// Es la misma regla que aplica el Excel del plan financiero (secciones "Axis (centro)" y "Axis Club").
// Las cuotas de The Axis Club van siempre a Axis (ver personKeyOfPayment).
const CREATOR_LABELS = { marc: "Marc", erik: "Erik", daniel: "Daniel", sergio: "Sergio", marti: "Mart\xED", marina: "Marina", axis: "Axis" };
const CREATOR_ORDER = ["marc", "erik", "sergio", "daniel", "marti", "marina", "axis"];
const AXIS_COLOR = "#2F6F6D";
function creatorId(name) {
  const c = stripAccents((name || "").replace(/&amp/g, "&"));
  if (c.includes("erik") || c.includes("eric")) return "erik";
  // Cuenta del centro y administrador -> Axis (antes se sumaban a Marc).
  if (!c.trim() || c.includes("axis") || c.includes("admin")) return "axis";
  if (c.includes("marc") && !c.includes("marcos")) return "marc";
  if (c.includes("daniel")) return "daniel";
  if (c.includes("sergio")) return "sergio";
  if (c.includes("marti")) return "marti";
  if (c.includes("marina")) return "marina";
  return "axis";
}
function catFromConcept(concept) {
  const t = stripAccents(concept);
  if (t.includes("bono 4")) return "Pack 4";
  if (t.includes("bono 8")) return "Pack 8";
  if (t.includes("grupo")) return "Small group / Grupo reducido";
  if (t.includes("valoraci")) return "Valoraci\xF3n inicial";
  if (t.includes("viaje")) return "Viaje";
  if (t.includes("online")) return "Online";
  if (t.includes("individual")) return "Sesi\xF3n individual";
  return concept.replace(/\s*\d{1,2}\/\d{4}\s*$/, "").trim() || "Sin concepto";
}
const dmyToISO = (s) => {
  const m = (s || "").match(/(\d{2})\/(\d{2})\/(\d{4})/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
};
// Pago externo (ajeno a AimHarder, guardado por el servidor en el Gist) -> formato del panel.
function externoAPanel(e) {
  const d = String(e.date || "").slice(0, 10);
  return { id: "ext-" + e.id, cl: e.name || "", cat: catFromConcept(e.concept || ""), amt: Number(e.amount) || 0, c: creatorId(e.creator || "Axis"), cr: e.creator || "Axis", co: e.concept || "", d, st: e.status === "pending" ? "pen" : "fin", met: e.status === "pending" ? "" : e.method || "transferencia", em: d, ext: true, nt: e.notes || "" };
}
const EXT_CREADORES = ["Axis", "Marc", "Erik", "Daniel", "Sergio", "Mart\xED", "Marina"];
const EXT_FORMAS = [["transferencia", "Transferencia"], ["efectivo", "Efectivo"], ["tarjeta", "Tarjeta"], ["bizum", "Bizum"], ["otro", "Otro"]];
// Alta, cobro y baja de pagos externos (ajenos a AimHarder). Se guardan en el
// servidor de sincronización (Gist) y cada sincronización los suma a los de AimHarder.
function PagosExternosCard({ payments, setPayments, syncKey, serverUrl, month }) {
  const h = React.createElement;
  const vacio = { date: todayISO(), name: "", concept: "", amount: "", status: "paid", method: "transferencia", creator: "Axis", notes: "" };
  const [f, setF] = useState(vacio);
  const [msg, setMsg] = useState({ ok: true, t: "" });
  const [busy, setBusy] = useState(false);
  const externos = useMemo(() => payments.filter((p) => p.ext), [payments]);
  const delMes = externos.filter((p) => (p.d || "").startsWith(month)).sort((a, b) => (b.d || "").localeCompare(a.d || ""));
  const cobrado = delMes.filter((p) => p.st === "fin").reduce((a, p) => a + p.amt, 0);
  const pendiente = delMes.filter((p) => p.st === "pen").reduce((a, p) => a + p.amt, 0);
  async function llamar(method, path, body) {
    if (!syncKey.trim()) throw new Error("introduce la clave de sincronizaci\xF3n (pesta\xF1a Sincronizaci\xF3n)");
    // El servidor gratuito se duerme tras 15 min: se le espera hasta 2 minutos.
    const t0 = Date.now();
    for (let ok = false; !ok; ) {
      try {
        ok = (await fetch(`${serverUrl}/status`)).ok;
      } catch (e) {
        ok = false;
      }
      if (!ok) {
        if (Date.now() - t0 > 12e4) throw new Error("el servidor no despierta");
        setMsg({ ok: true, t: "Despertando el servidor de sincronizaci\xF3n\u2026" });
        await new Promise((r) => setTimeout(r, 5e3));
      }
    }
    const res = await fetch(`${serverUrl}${path}`, { method, headers: { "X-Axis-Key": syncKey.trim(), "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : void 0 });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) throw new Error("la clave de sincronizaci\xF3n no es correcta");
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    // El servidor devuelve la lista completa de externos: sustituye a los que hab\xEDa.
    setPayments((prev) => [...prev.filter((p) => !p.ext), ...data.payments.map(externoAPanel)]);
  }
  async function ejecutar(fn, okTxt) {
    setBusy(true);
    setMsg({ ok: true, t: "Guardando\u2026" });
    try {
      await fn();
      setMsg({ ok: true, t: okTxt });
      return true;
    } catch (e) {
      setMsg({ ok: false, t: `No se ha guardado: ${e.message}` });
      return false;
    } finally {
      setBusy(false);
    }
  }
  const importe = parseFloat(String(f.amount).replace(",", "."));
  const valido = f.concept.trim() && f.date && Number.isFinite(importe);
  async function anadir() {
    if (!valido) return;
    const ok = await ejecutar(() => llamar("POST", "/external", { ...f, amount: importe, method: f.status === "paid" ? f.method : "" }), "Pago externo a\xF1adido.");
    if (ok) setF({ ...vacio, date: f.date, creator: f.creator });
  }
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const lbl = { fontSize: 12, color: C_MUTED, display: "grid", gap: 3 };
  const fila = (p) => h("div", { key: p.id, style: { display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", fontSize: 13, padding: "6px 0", borderBottom: `1px solid ${C_SOFT}` } },
    h("span", { style: { color: C_MUTED, minWidth: 78 } }, p.d),
    h("b", { style: { flex: "1 1 160px" } }, p.co, p.cl ? ` \u00B7 ${p.cl}` : "", p.nt ? h("span", { style: { fontWeight: 400, color: C_MUTED } }, ` \u2014 ${p.nt}`) : null),
    h("span", { style: { color: C_MUTED } }, p.st === "fin" ? p.met : "pendiente", " \u00B7 ", p.cr),
    h("b", null, eur(p.amt)),
    p.st === "pen" && h("button", { className: "axis-btn ghost", style: { padding: "3px 8px" }, disabled: busy, onClick: () => ejecutar(() => llamar("PUT", "/external/" + p.id.slice(4), { status: "paid", method: "transferencia" }), "Marcado como cobrado.") }, "Marcar cobrado"),
    h("button", { className: "axis-btn ghost", style: { padding: "3px 8px" }, disabled: busy, "aria-label": "Eliminar pago externo", onClick: () => {
      if (window.confirm(`\xBFEliminar el pago externo "${p.co}" de ${eur(p.amt)}?`)) ejecutar(() => llamar("DELETE", "/external/" + p.id.slice(4)), "Pago externo eliminado.");
    } }, "\u{1F5D1}"));
  return h("div", { style: { padding: "0 22px 30px" } }, h("section", { style: card },
    h("h2", { className: "axis-display", style: { margin: "0 0 6px", fontSize: 20, textTransform: "uppercase" } }, "Pagos externos"),
    h("p", { style: { margin: "0 0 12px", fontSize: 13, color: C_MUTED } }, "Ingresos que no pasan por AimHarder (ajenos al negocio de Axis pero que quieres contabilizar). Se suman a los pagos de AimHarder en este panel y en cada sincronizaci\xF3n. No cubren sesiones de nadie."),
    h("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 } },
      h("label", { style: lbl }, "Fecha", h("input", { type: "date", className: "axis-input", value: f.date, onChange: set("date") })),
      h("label", { style: lbl }, "Cliente / origen", h("input", { className: "axis-input", value: f.name, onChange: set("name"), placeholder: "Qui\xE9n paga" })),
      h("label", { style: lbl }, "Concepto", h("input", { className: "axis-input", value: f.concept, onChange: set("concept"), placeholder: "Ej. Alquiler de sala" })),
      h("label", { style: lbl }, "Importe (\u20AC)", h("input", { className: "axis-input", inputMode: "decimal", value: f.amount, onChange: set("amount"), placeholder: "0,00" })),
      h("label", { style: lbl }, "Estado", h("select", { className: "axis-input", value: f.status, onChange: set("status") }, h("option", { value: "paid" }, "Cobrado"), h("option", { value: "pending" }, "Pendiente de cobro"))),
      f.status === "paid" && h("label", { style: lbl }, "Forma de pago", h("select", { className: "axis-input", value: f.method, onChange: set("method") }, EXT_FORMAS.map(([v, t]) => h("option", { key: v, value: v }, t)))),
      h("label", { style: lbl }, "Atribuir a", h("select", { className: "axis-input", value: f.creator, onChange: set("creator") }, EXT_CREADORES.map((c) => h("option", { key: c, value: c }, c)))),
      h("label", { style: lbl }, "Notas (opcional)", h("input", { className: "axis-input", value: f.notes, onChange: set("notes") }))),
    h("div", { style: { marginTop: 12, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" } },
      h("button", { className: "axis-btn primary", onClick: anadir, disabled: !valido || busy }, "A\xF1adir pago externo"),
      msg.t && h("span", { style: { fontSize: 13, color: msg.ok ? "#1F3A2A" : "#9B1C1C" } }, msg.t)),
    h("h3", { style: { fontSize: 13, margin: "18px 0 8px", color: C_MUTED, textTransform: "uppercase", letterSpacing: ".04em" } }, "Este mes \u00B7 cobrado ", eur(cobrado), pendiente > 0 ? ` \u00B7 pendiente ${eur(pendiente)}` : ""),
    delMes.length === 0
      ? h("p", { style: { fontSize: 13, color: C_MUTED, margin: 0 } }, "No hay pagos externos en este mes.", externos.length ? ` (${externos.length} en total)` : "")
      : h("div", { style: { display: "grid", gap: 2 } }, delMes.map(fila))));
}
function parseAimHarderPayments(payments) {
  if (!payments) return [];
  const toAmt = (v) => (typeof v === "number" ? v : parseFloat(String(v ?? "0").replace("€", "").replace(",", ".")) || 0);
  const out = [];
  for (const p of payments.pending || []) {
    if (p.id == null) continue;
    const d = (p.date || "").slice(0, 10); // "2026-06-01 00:00:00" -> "2026-06-01"
    if (!d) continue;
    out.push({ id: String(p.id), cl: p.name || "", cat: catFromConcept(p.concept || ""), amt: toAmt(p.amount), c: creatorId(p.creator || ""), cr: p.creator || "", co: p.concept || "", d, st: "pen", met: "", ...p.ext ? { ext: true, nt: p.notes || "" } : {} });
  }
  for (const p of payments.paid || []) {
    if (p.id == null) continue;
    const d = dmyToISO(p.date || "") || p.issued || "";
    if (!d) continue;
    out.push({ id: String(p.id), cl: p.name || "", cat: catFromConcept(p.concept || ""), amt: toAmt(p.amount), c: creatorId(p.creator || ""), cr: p.creator || "", co: p.concept || "", d, st: "fin", met: p.method || "", em: p.issued || "", ...p.ext ? { ext: true, nt: p.notes || "" } : {} });
  }
  return out;
}
const monthLabel = (ym) => {
  try {
    const d = /* @__PURE__ */ new Date(ym + "-15T12:00:00");
    const s = d.toLocaleDateString("es-ES", { month: "long", year: "numeric" });
    return s.charAt(0).toUpperCase() + s.slice(1);
  } catch (e) {
    return ym;
  }
};
const shiftMonth = (ym, delta) => {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 15);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};
function pick(obj, keys) {
  for (const k of keys) {
    if (obj && obj[k] !== void 0 && obj[k] !== null && obj[k] !== "") return obj[k];
  }
  return void 0;
}
function asName(v) {
  if (v == null) return "";
  if (typeof v === "string") return v.trim();
  if (typeof v === "object") return (v.name || v.fullName || v.title || v.label || "").trim();
  return String(v).trim();
}
function splitDateTime(v) {
  if (v == null) return { date: null, time: null };
  if (typeof v === "number") {
    const d2 = new Date(v);
    return {
      date: `${d2.getFullYear()}-${pad(d2.getMonth() + 1)}-${pad(d2.getDate())}`,
      time: `${pad(d2.getHours())}:${pad(d2.getMinutes())}`
    };
  }
  const s = String(v).trim();
  const m = s.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/);
  if (m) return { date: m[1], time: m[2] };
  const t = s.match(/^(\d{1,2}):(\d{2})/);
  if (t) return { date: null, time: `${pad(+t[1])}:${t[2]}` };
  const d = s.match(/^(\d{4}-\d{2}-\d{2})$/);
  if (d) return { date: d[1], time: null };
  return { date: null, time: null };
}
function extractRecords(json) {
  if (Array.isArray(json)) return json;
  if (json && typeof json === "object") {
    for (const key of ["data", "appointments", "bookings", "classes", "sessions", "items", "results", "calendar"]) {
      if (Array.isArray(json[key])) return json[key];
      if (json[key] && typeof json[key] === "object") {
        const inner = extractRecords(json[key]);
        if (inner.length) return inner;
      }
    }
    const vals = Object.values(json).filter(Array.isArray);
    if (vals.length) return vals.flat();
  }
  return [];
}
function parseAimHarder(json, fallbackDate, coaches, rooms) {
  var _a, _b, _c, _d, _e, _f;
  const records = extractRecords(json);
  const out = [];
  for (const r of records) {
    if (!r || typeof r !== "object") continue;
    const startRaw = pick(r, ["start", "startDate", "start_date", "startTime", "start_time", "from", "begin", "datetime", "date"]);
    const endRaw = pick(r, ["end", "endDate", "end_date", "endTime", "end_time", "to", "finish"]);
    const s = splitDateTime(startRaw);
    const e = splitDateTime(endRaw);
    const date0 = s.date || pick(r, ["day"]) || fallbackDate;
    const date = /^\d{8}$/.test(String(date0)) ? `${String(date0).slice(0, 4)}-${String(date0).slice(4, 6)}-${String(date0).slice(6, 8)}` : date0;
    let start = s.time;
    let end = e.time;
    if (!start) {
      const tRaw = String((_a = pick(r, ["time", "timeSlot", "hora", "hour"])) != null ? _a : "");
      const mm = tRaw.match(/(\d{1,2}):(\d{2})\s*[^\d]*\s*(?:(\d{1,2}):(\d{2}))?/);
      if (mm) {
        start = `${pad(+mm[1])}:${mm[2]}`;
        if (mm[3]) end = `${pad(+mm[3])}:${mm[4]}`;
      } else {
        const tid = String((_b = pick(r, ["timeid", "timeId"])) != null ? _b : "");
        const tm = tid.match(/^(\d{2})(\d{2})_(\d+)/);
        if (tm) {
          start = `${tm[1]}:${tm[2]}`;
          const em = toMin(start) + Number(tm[3]);
          end = `${pad(Math.floor(em / 60))}:${pad(em % 60)}`;
        }
      }
    }
    const dur = pick(r, ["duration", "durationMinutes", "duration_minutes", "minutes"]);
    if (start && !end && dur) {
      const em = toMin(start) + Number(dur);
      end = `${pad(Math.floor(em / 60))}:${pad(em % 60)}`;
    }
    if (!start) continue;
    if (!end) {
      // Sin hora de fin: una hora después, sin pasar de las 23:59 (nunca "24:30").
      const em = Math.min(toMin(start) + 60, 23 * 60 + 59);
      end = `${pad(Math.floor(em / 60))}:${pad(em % 60)}`;
    }
    const coachName = asName(pick(r, ["coachName", "coach", "staff", "trainer", "professional", "employee", "teacher", "instructor", "createdBy", "created_by"]));
    const roomName = asName(pick(r, ["salaname", "room", "trainingRoom", "training_room", "roomName", "space", "location"]));
    const title = asName(pick(r, ["className", "name", "class", "activity", "concept", "title", "type"])) || "Sesi\xF3n";
    const athletesArr = Array.isArray(r.athletes) ? r.athletes : [];
    // Todos los asistentes de la reserva (una clase de grupo trae varios), sin comas en el nombre.
    const client = athletesArr.map((a) => asName((a == null ? void 0 : a.realName) || (a == null ? void 0 : a.name)).replace(/,/g, " ").trim()).filter(Boolean).join(", ") || asName(pick(r, ["client", "customer", "member", "athlete"]));
    const capacityRaw = pick(r, ["limit", "classLimit", "totalSpaces", "spaces", "capacity", "numSpaces", "max", "maxAthletes", "aforo", "limitAthletes", "totalLimit", "boxLimit"]);
    const capacity = capacityRaw !== void 0 && capacityRaw !== null && !Number.isNaN(+capacityRaw) && +capacityRaw > 0 ? +capacityRaw : null;
    const booked = athletesArr.length;
    const cMatch = matchCoach(coachName, coaches);
    const rn = stripAccents(roomName);
    let roomId = (rooms.find((x) => x.id === DEFAULT_GUESS_ROOM) || rooms[0]).id;
    let roomGuessed = true;
    for (const room of rooms) {
      const target = stripAccents(room.name);
      if (rn && (rn.includes(target) || target.includes(rn) || rn.replace(/\D/g, "") === target.replace(/\D/g, "") && rn.replace(/\D/g, ""))) {
        roomId = room.id;
        roomGuessed = false;
        break;
      }
    }
    out.push({
      id: String((_f = pick(r, ["id", "uuid", "appointmentId"])) != null ? _f : uid()),
      date,
      start,
      end,
      roomId,
      roomRaw: roomName,
      roomGuessed: roomGuessed && !!rn === false ? !rn : roomGuessed,
      coachId: cMatch ? cMatch.id : null,
      coachRaw: coachName,
      title,
      client,
      capacity,
      booked,
      sent: false
    });
  }
  const grupos = /* @__PURE__ */ new Map();
  for (const s of out) {
    const key = `${s.date}|${s.start}|${s.end}|${stripAccents(s.coachRaw)}|${stripAccents(s.title)}`;
    if (!grupos.has(key)) grupos.set(key, []);
    grupos.get(key).push(s);
  }
  const fusionadas = [];
  for (const grupo of grupos.values()) {
    if (grupo.length === 1) {
      fusionadas.push(grupo[0]);
      continue;
    }
    grupo.sort((a, b) => String(a.id).localeCompare(String(b.id), void 0, { numeric: true }));
    const base = { ...grupo[0] };
    const conSala = grupo.find((s) => !s.roomGuessed);
    if (conSala) {
      base.roomId = conSala.roomId;
      base.roomRaw = conSala.roomRaw;
      base.roomGuessed = false;
    }
    const clientes = [...new Set(grupo.map((s) => (s.client || "").trim()).filter(Boolean))];
    base.client = clientes.join(", ");
    const conAforo = grupo.find((s) => typeof s.capacity === "number");
    base.capacity = conAforo ? conAforo.capacity : base.capacity;
    base.booked = Math.max(...grupo.map((s) => s.booked || 0), clientes.length);
    fusionadas.push(base);
  }
  return fusionadas;
}
// Reparto en "carriles" de las sesiones de una misma sala que se solapan en el tiempo: cada grupo
// de sesiones encadenadas se divide en columnas (carril i de n) para que ninguna tape a otra.
function carriles(sesiones) {
  const items = sesiones.map((s) => ({ s, ini: toMin(s.start), fin: Math.max(toMin(s.end), toMin(s.start) + 20) })).sort((a, b) => a.ini - b.ini || a.fin - b.fin);
  const res = /* @__PURE__ */ new Map();
  let grupo = [], finGrupo = -1;
  const cerrar = () => {
    const finCarril = [];
    for (const it of grupo) {
      let l = finCarril.findIndex((f) => f <= it.ini);
      if (l === -1) {
        l = finCarril.length;
        finCarril.push(0);
      }
      finCarril[l] = it.fin;
      it.carril = l;
    }
    for (const it of grupo) res.set(it.s.id, { i: it.carril, n: finCarril.length });
    grupo = [];
    finGrupo = -1;
  };
  for (const it of items) {
    if (grupo.length && it.ini >= finGrupo) cerrar();
    grupo.push(it);
    finGrupo = Math.max(finGrupo, it.fin);
  }
  if (grupo.length) cerrar();
  return res;
}
// En AimHarder las clases recurrentes (grupos, series semanales) comparten el MISMO id en todas
// sus fechas. El panel identifica cada sesión por su id (editar, borrar, enviar al Calendar, ICS,
// cuentas de bonos…), así que se necesita un id distinto por sesión: la primera aparición
// (la más antigua) conserva el id de AimHarder y las siguientes pasan a "id@fecha".
// gcal.js aplica la misma regla; si se cambia aquí hay que cambiarla allí.
function idsUnicos(sesiones) {
  const vistos = /* @__PURE__ */ new Set();
  const orden = sesiones.map((s, i) => [s, i]).sort((a, b) => (a[0].date || "").localeCompare(b[0].date || "") || a[1] - b[1]);
  for (const [s] of orden) {
    const id = String(s.id);
    if (vistos.has(id)) s.id = `${id}@${s.date}`;
    else vistos.add(id);
  }
  return sesiones;
}
async function loadKey(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) {
    return fallback;
  }
}
async function saveKey(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.error("storage", e);
  }
}
function pad2(n) {
  return String(n).padStart(2, "0");
}
function icsDate(dateISO, hhmm) {
  const [y, m, d] = dateISO.split("-");
  const [hh, mm] = hhmm.split(":");
  return `${y}${m}${d}T${pad2(hh)}${pad2(mm)}00`;
}
function icsEscape(s) {
  return String(s || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}
function buildIcs(sessions, coaches, rooms) {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Axis//Panel Horarios//ES", "CALSCALE:GREGORIAN"];
  for (const s of sessions) {
    const c = coaches.find((x) => x.id === s.coachId);
    const room = rooms.find((x) => x.id === s.roomId);
    const uidStr = `${s.id}@axis-panel`;
    lines.push(
      "BEGIN:VEVENT",
      `UID:${uidStr}`,
      `DTSTAMP:${icsDate(todayISO(), "00:00")}Z`,
      `DTSTART;TZID=Europe/Madrid:${icsDate(s.date, s.start)}`,
      `DTEND;TZID=Europe/Madrid:${icsDate(s.date, s.end)}`,
      `SUMMARY:${icsEscape(`Axis \xB7 ${s.title} \u2014 ${(c == null ? void 0 : c.name) || s.coachRaw || "?"} (${(room == null ? void 0 : room.name) || "?"})`)}`,
      `DESCRIPTION:${icsEscape(`Sala: ${(room == null ? void 0 : room.name) || "?"}${s.client ? ` \xB7 Cliente: ${s.client}` : ""}`)}`
    );
    if (c == null ? void 0 : c.email) lines.push(`ATTENDEE;CN=${icsEscape(c.name)}:mailto:${c.email}`);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}
function downloadIcs(sessions, coaches, rooms, filename) {
  const content = buildIcs(sessions, coaches, rooms);
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename || "axis-sesiones.ics";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
// ===== AXIS · Módulos "Objetivos" y "Por persona" (02/10/2026). Fuente: extras.jsx =====
const MESES_CORTOS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const MESES_LARGOS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const C_INK = "#12211B", C_MUTED = "#5A6B63", C_LINE = "#DDE4E0", C_SOFT = "#EDF1EF";
const C_GOOD = "#2E7D4F", C_WARN = "#B45309", C_BAD = "#9B1C1C";
const eur0 = (n) => (n || 0).toLocaleString("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const pct0 = (x) => (isFinite(x) ? Math.round(x * 100) : 0) + " %";
function personKeyOfCoach(c) {
  const k = creatorId(c.name || "");
  return k === "axis" ? "c:" + c.id : k;
}
function personKeyOfPayment(p) {
  // Las cuotas de The Axis Club se quedan siempre en el centro, las cree quien las cree.
  if (stripAccents(p.co || "").includes("axis club")) return "axis";
  const k = p.cr != null ? creatorId(p.cr) : p.c;
  return k === "eric" ? "erik" : k;
}
function personKeyOfSession(s, coaches) {
  const c = coaches.find((x) => x.id === s.coachId);
  if (c) return personKeyOfCoach(c);
  if (s.coachRaw) {
    const k = creatorId(s.coachRaw);
    return k === "axis" ? "__none__" : k;
  }
  return "__none__";
}
function buildPeople(coaches) {
  const map = /* @__PURE__ */ new Map();
  for (const c of coaches) {
    const k = personKeyOfCoach(c);
    if (!map.has(k)) map.set(k, { key: k, name: c.name, short: (c.name || "").split(" ")[0], color: c.color || "#6B7280" });
  }
  const fixed = { marc: "Marc Rosa", erik: "Erik Benavides", sergio: "Sergio Marín", marti: "Martí Soler", marina: "Marina", daniel: "Daniel Rodriguez" };
  for (const k of Object.keys(fixed)) {
    if (!map.has(k)) map.set(k, { key: k, name: fixed[k], short: fixed[k].split(" ")[0], color: "#6B7280" });
  }
  map.set("axis", { key: "axis", name: "Axis (centro)", short: "Axis", color: AXIS_COLOR });
  map.set("__none__", { key: "__none__", name: "Sin asignar", short: "Sin asignar", color: "#9CA3AF" });
  return map;
}
const PERSON_ORDER = ["marc", "erik", "sergio", "daniel", "marti", "marina"];
function sortPeople(keys) {
  const rank = (k) => k === "axis" ? 900 : k === "__none__" ? 999 : PERSON_ORDER.indexOf(k) >= 0 ? PERSON_ORDER.indexOf(k) : 500;
  return [...keys].sort((a, b) => rank(a) - rank(b) || String(a).localeCompare(String(b)));
}
const FAMILIAS = ["Valoración", "Entrenamiento personal", "Fisioterapia", "Nutrición", "Psicología", "Grupos", "Online", "Viaje", "Otros"];
function areaOf(t) {
  if (t.includes("fisio")) return "Fisioterapia";
  if (t.includes("nutri")) return "Nutrición";
  if (t.includes("psic") || /\bps\b/.test(t)) return "Psicología";
  if (t.includes("entrenamiento")) return "Entrenamiento personal";
  return null;
}
function productOf(conceptRaw, fallbackCat) {
  const raw = String(conceptRaw || fallbackCat || "").replace(/\s*\d{1,2}\/\d{4}\s*$/, "").trim();
  const t = stripAccents(raw);
  const area = areaOf(t);
  const num = (re) => {
    const m = t.match(re);
    return m ? parseFloat(m[1].replace(",", ".")) : null;
  };
  if (!t) return { familia: "Otros", nombre: "Sin concepto", sesiones: null };
  if (t.includes("gambaru")) {
    const n = num(/(\d+)\s*mensual/);
    return { familia: "Grupos", nombre: "Gambaru" + (n ? ` · ${n} mensuales` : ""), sesiones: n };
  }
  if (t.includes("axis club")) {
    const n = num(/(\d+)\s*mensual/);
    if (n) return { familia: "Grupos", nombre: `The Axis Club · ${n} mensuales`, sesiones: n };
    if (t.includes("mes 1")) return { familia: "Grupos", nombre: "The Axis Club · Mes 1", sesiones: null };
    return { familia: "Grupos", nombre: "The Axis Club", sesiones: null };
  }
  // Pack de iniciación: el concepto dice lo que incluye, p. ej. "(ASS + 3 EP)" =
  // valoración (asesoramiento) de 100 € + 3 sesiones de EP; "(3 EP)" = solo las sesiones.
  // También «Iniciación - 3 SESIONES ENTRENAMIENTO PERSONAL» (= 3 EP, sin asesoramiento).
  if (t.includes("iniciacion") && (t.includes("mes") || /\d+\s*sesiones\b/.test(t))) {
    const ep = num(/(\d+)\s*ep\b/) || num(/(\d+)\s*sesiones\b/);
    // El pack «Mes 1» (280 €) siempre incluye la valoración inicial, lo diga o no el concepto.
    const ass = /\bass\b/.test(t) || t.includes("mes");
    return { familia: "Entrenamiento personal", nombre: `Iniciación${t.includes("mes") ? " · Mes 1" : ""} (${ass ? "ASS + " : ""}${ep || "?"} EP)`, sesiones: ep ? ep + (ass ? 1 : 0) : null, iniciacion: ep ? { ep, ass } : null };
  }
  if (t.includes("performance")) return { familia: "Grupos", nombre: "Performance Group", sesiones: num(/\((\d+)\s*sesion/) || 8, sesionesFijas: !!num(/\((\d+)\s*sesion/) };
  if (t.includes("valoraci") && area === "Nutrición") return { familia: "Nutrición", nombre: "Valoración inicial · Nutrición", sesiones: 1 };
  // Valoración inicial dual (150 €, sin IVA): la dan dos entrenadores a la vez; en AimHarder son dos sesiones duplicadas.
  if (t.includes("valoraci") && /\bdual\b/.test(t)) return { familia: "Valoración", nombre: "Valoración inicial dual", sesiones: 1, dual: true };
  if (t.includes("valoraci")) return area === "Psicología" ? { familia: "Psicología", nombre: "Valoración inicial · Psicología", sesiones: 1 } : { familia: "Valoración", nombre: "Valoración inicial", sesiones: 1 };
  // Pack trimestral: valoración inicial + entrega del pack nutricional + 2 seguimientos.
  if (t.includes("trimestral") && area === "Nutrición") return { familia: "Nutrición", nombre: "Pack trimestral · Nutrición", sesiones: 4 };
  if (t.includes("grupo")) {
    const n = num(/\((\d+)\s*sesion/);
    return { familia: "Grupos", nombre: "Grupo reducido" + (n ? ` (${n} sesiones)` : ""), sesiones: n, sesionesFijas: !!n };
  }
  if (t.includes("bono") || t.includes("pack")) {
    const n = num(/(?:bono|pack)\s*(\d+(?:[.,]\d+)?)/);
    const fam = area || "Entrenamiento personal";
    const etiqueta = area ? ` · ${area}` : " · sin especificar";
    return { familia: fam, nombre: `Bono ${n || "?"} sesiones${etiqueta}`, sesiones: n };
  }
  // Viaje: servicio único de una sesión de EP o de fisio, siempre con IVA.
  if (t.includes("viaje")) return { familia: "Viaje", nombre: "Viaje", sesiones: 1 };
  if (t.includes("online")) return { familia: "Online", nombre: "Sesión online", sesiones: 1 };
  // «3 sesiones de …» sin la palabra bono/pack: es un bono de N sesiones, no una suelta.
  const nSes = num(/(\d+(?:[.,]\d+)?)\s*sesiones\b/);
  if (nSes > 1) {
    const fam = area || "Entrenamiento personal";
    return { familia: fam, nombre: `Bono ${nSes} sesiones · ${area || "sin especificar"}`, sesiones: nSes };
  }
  if (t.includes("individual") || t.includes("sesion")) {
    const fam = area || "Entrenamiento personal";
    const seg = t.includes("seguimiento") ? "Seguimiento" : "Sesión individual";
    return { familia: fam, nombre: `${seg} · ${area || "sin especificar"}`, sesiones: 1 };
  }
  return { familia: "Otros", nombre: raw.charAt(0).toUpperCase() + raw.slice(1), sesiones: null };
}
const TIPOS_GRUPALES = ["The Axis Club", "Performance Group", "Gambaru", "Grupo reducido"];
function sessionTypeOf(title) {
  const t = stripAccents(title || "");
  if (t.includes("axis club") || t.includes("small group")) return "The Axis Club";
  if (t.includes("performance")) return "Performance Group";
  if (t.includes("gambaru")) return "Gambaru";
  if (t.includes("grupo")) return "Grupo reducido";
  if (t.includes("valoraci")) return "Valoración inicial";
  if (t.includes("fisio")) return "Fisioterapia";
  if (t.includes("nutri")) return "Nutrición";
  if (t.includes("psic")) return "Psicología";
  if (t.includes("online")) return "Online";
  if (t.includes("entrenamiento") || t.includes("personal") || t.includes("individual") || /\bep\b/.test(t)) return "Entrenamiento personal";
  const s = (title || "Sin tipo").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}
function formatOf(s, tipo) {
  const n = Math.max(0, s.booked || (s.client ? String(s.client).split(",").filter((x) => x.trim()).length : 0));
  if (TIPOS_GRUPALES.includes(tipo)) return typeof s.capacity === "number" ? `Grupo de hasta ${s.capacity}` : "Grupo";
  if (n === 0) return "Sin cliente";
  return n <= 4 ? `${n} a 1` : `${n} personas`;
}
function minutesOf(s) {
  const m = toMin(s.end) - toMin(s.start);
  return m > 0 ? m : 0;
}
function isDone(s, today, nowMin) {
  if (!s.date) return false;
  if (s.date < today) return true;
  if (s.date > today) return false;
  return toMin(s.end) <= nowMin;
}
const card = { background: "#fff", border: `1px solid ${C_LINE}`, borderRadius: 12, padding: 16 };
const h2s = { margin: "0 0 4px", fontSize: 20, textTransform: "uppercase" };
const th = { padding: "8px 10px", borderBottom: `2px solid ${C_INK}`, fontSize: 12, color: C_MUTED, textAlign: "right", whiteSpace: "nowrap" };
const td = { padding: "7px 10px", borderBottom: `1px solid ${C_SOFT}`, fontSize: 13, textAlign: "right", whiteSpace: "nowrap" };
function Swatch({ color }) {
  return /* @__PURE__ */ React.createElement("span", { style: { width: 10, height: 10, borderRadius: 3, background: color, display: "inline-block", flex: "none" } });
}
function Seg({ value, onChange, options }) {
  return /* @__PURE__ */ React.createElement("span", { style: { display: "inline-flex", gap: 4, flexWrap: "wrap" } }, options.map(([v, l]) => /* @__PURE__ */ React.createElement("button", { key: v, className: `axis-btn ${value === v ? "primary" : "ghost"}`, style: { padding: "6px 12px" }, "aria-pressed": value === v, onClick: () => onChange(v) }, l)));
}
function statusOf(ratio, future) {
  if (future) return { label: "Pendiente", icon: "○", color: C_MUTED };
  if (ratio >= 1) return { label: "Cumplido", icon: "✓", color: C_GOOD };
  if (ratio >= 0.7) return { label: "Cerca", icon: "▲", color: C_WARN };
  return { label: "Por debajo", icon: "✕", color: C_BAD };
}
function StatusBadge({ st }) {
  return /* @__PURE__ */ React.createElement("span", { style: { display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12, fontWeight: 700, color: st.color } }, /* @__PURE__ */ React.createElement("span", { "aria-hidden": "true" }, st.icon), st.label);
}
function Progress({ ratio, color, pace, height = 14 }) {
  const w = Math.max(0, Math.min(1, ratio || 0)) * 100;
  return /* @__PURE__ */ React.createElement("div", { style: { position: "relative", background: C_SOFT, borderRadius: 999, height, overflow: "visible" } }, /* @__PURE__ */ React.createElement("div", { style: { width: w + "%", height: "100%", background: `linear-gradient(90deg, ${color}b8, ${color})`, borderRadius: 999, minWidth: ratio > 0 ? 4 : 0 } }), pace != null && pace > 0 && pace < 1 && /* @__PURE__ */ React.createElement("div", { title: "Ritmo esperado a día de hoy", style: { position: "absolute", left: `calc(${pace * 100}% - 1px)`, top: -4, bottom: -4, width: 2, background: C_INK } }));
}
function MoneyInput({ value, onChange, label, width = 130 }) {
  const fmt = (v) => v == null ? "" : Number(v).toLocaleString("es-ES", { maximumFractionDigits: 0 });
  const [txt, setTxt] = useState(fmt(value));
  useEffect(() => {
    setTxt(fmt(value));
  }, [value]);
  const commit = () => {
    const clean = txt.replace(/[€\s.]/g, "").replace(",", ".");
    if (clean === "") return onChange(null);
    const n = parseFloat(clean);
    if (!isNaN(n) && n >= 0) onChange(Math.round(n));
    else setTxt(fmt(value));
  };
  return /* @__PURE__ */ React.createElement("span", { style: { display: "inline-flex", alignItems: "center", gap: 4 } }, /* @__PURE__ */ React.createElement(
    "input",
    {
      className: "axis-input",
      inputMode: "decimal",
      "aria-label": label,
      placeholder: "Sin objetivo",
      value: txt,
      style: { width, textAlign: "right" },
      onChange: (e) => setTxt(e.target.value),
      onBlur: commit,
      onFocus: (e) => {
        setTxt(value == null ? "" : String(value));
        setTimeout(() => e.target.select(), 0);
      },
      onKeyDown: (e) => {
        if (e.key === "Enter") e.target.blur();
      }
    }
  ), /* @__PURE__ */ React.createElement("span", { style: { fontSize: 13, color: C_MUTED } }, "€"));
}
function ObjetivosTab({ payments, coaches }) {
  const hoy = todayISO();
  const [year, setYear] = useState(Number(hoy.slice(0, 4)));
  const [objetivos, setObjetivos] = useState(() => {
    try {
      return JSON.parse(window.localStorage.getItem("axis-objetivos") || "{}") || {};
    } catch (e) {
      return {};
    }
  });
  const [base, setBase] = useState(() => {
    try {
      return window.localStorage.getItem("axis-objetivos-base") || "fin";
    } catch (e) {
      return "fin";
    }
  });
  const [mesSel, setMesSel] = useState(Number(hoy.slice(5, 7)));
  const [hover, setHover] = useState(null);
  useEffect(() => {
    try {
      window.localStorage.setItem("axis-objetivos", JSON.stringify(objetivos));
    } catch (e) {
    }
  }, [objetivos]);
  useEffect(() => {
    try {
      window.localStorage.setItem("axis-objetivos-base", base);
    } catch (e) {
    }
  }, [base]);
  const obj = objetivos[year] || { anual: null, meses: {} };
  const setObj = (patch) => setObjetivos((prev) => {
    const cur = prev[year] || { anual: null, meses: {} };
    return { ...prev, [year]: { ...cur, ...patch, meses: { ...cur.meses, ...patch.meses || {} } } };
  });
  const setMes = (m, v) => setObjetivos((prev) => {
    const cur = prev[year] || { anual: null, meses: {} };
    return { ...prev, [year]: { ...cur, meses: { ...cur.meses, [m]: v } } };
  });
  const people = useMemo(() => buildPeople(coaches), [coaches]);
  const data = useMemo(() => {
    const meses = Array.from({ length: 12 }, () => ({ fin: 0, pen: 0, porPersona: {} }));
    for (const p of payments) {
      if (!p.d || Number(p.d.slice(0, 4)) !== year) continue;
      const m = Number(p.d.slice(5, 7)) - 1;
      if (m < 0 || m > 11) continue;
      if (p.st === "fin") meses[m].fin += p.amt || 0;
      else meses[m].pen += p.amt || 0;
      if (base === "todos" || p.st === "fin") {
        const k = personKeyOfPayment(p);
        meses[m].porPersona[k] = (meses[m].porPersona[k] || 0) + (p.amt || 0);
      }
    }
    const real = meses.map((x) => base === "todos" ? x.fin + x.pen : x.fin);
    return { meses, real, totalReal: real.reduce((a, b) => a + b, 0) };
  }, [payments, year, base]);
  const yHoy = Number(hoy.slice(0, 4)), mHoy = Number(hoy.slice(5, 7));
  const esFuturo = (m) => year > yHoy || year === yHoy && m > mHoy;
  const esEnCurso = (m) => year === yHoy && m === mHoy;
  const metaMes = (m) => obj.meses && obj.meses[m] != null ? obj.meses[m] : null;
  const sumaMeses = Array.from({ length: 12 }, (_, i) => metaMes(i + 1) || 0).reduce((a, b) => a + b, 0);
  const hayMeses = Array.from({ length: 12 }, (_, i) => metaMes(i + 1)).some((v) => v != null);
  const anual = obj.anual != null ? obj.anual : hayMeses ? sumaMeses : null;
  const anualDerivado = obj.anual == null && hayMeses;
  let pace = null;
  if (anual) {
    if (year < yHoy) pace = 1;
    else if (year > yHoy) pace = 0;
    else {
      const d = /* @__PURE__ */ new Date(hoy + "T12:00:00");
      const diasMes = new Date(yHoy, mHoy, 0).getDate();
      const frMes = d.getDate() / diasMes;
      if (hayMeses) {
        let acum = 0;
        for (let m = 1; m < mHoy; m++) acum += metaMes(m) || 0;
        acum += (metaMes(mHoy) || 0) * frMes;
        pace = acum / anual;
      } else {
        const inicio = new Date(yHoy, 0, 1), fin = new Date(yHoy + 1, 0, 1);
        pace = (d - inicio) / (fin - inicio);
      }
    }
  }
  const ratioAnual = anual ? data.totalReal / anual : 0;
  const esperadoHoy = pace != null && anual ? anual * pace : null;
  const difRitmo = esperadoHoy != null ? data.totalReal - esperadoHoy : null;
  const mesesRestantes = year === yHoy ? 12 - mHoy + 1 : year > yHoy ? 12 : 0;
  const falta = anual ? Math.max(0, anual - data.totalReal) : 0;
  const repartir = () => {
    if (!anual) return;
    const each = Math.round(anual / 12);
    const meses = {};
    for (let m = 1; m <= 12; m++) meses[m] = m === 12 ? anual - each * 11 : each;
    setObj({ anual, meses });
  };
  const copiarAnterior = () => {
    const prev = objetivos[year - 1];
    if (!prev) return;
    setObjetivos((p) => ({ ...p, [year]: { anual: prev.anual, meses: { ...prev.meses } } }));
  };
  const W = 760, H = 240, PADL = 56, PADR = 12, PADT = 26, PADB = 30;
  const maxV = Math.max(1, ...data.real, ...Array.from({ length: 12 }, (_, i) => metaMes(i + 1) || 0)) * 1.12;
  const niceStep = (() => {
    const raw = maxV / 4, mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const n = raw / mag;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * mag;
  })();
  const ticks = [];
  for (let v = 0; v <= maxV; v += niceStep) ticks.push(v);
  const yMax = ticks[ticks.length - 1] < maxV ? ticks[ticks.length - 1] + niceStep : ticks[ticks.length - 1];
  if (ticks[ticks.length - 1] < yMax) ticks.push(yMax);
  const plotW = W - PADL - PADR, plotH = H - PADT - PADB;
  const colW = plotW / 12, barW = Math.min(30, colW * 0.5);
  const y = (v) => PADT + plotH - v / yMax * plotH;
  const mSel = data.meses[mesSel - 1];
  const realSel = data.real[mesSel - 1];
  const metaSel = metaMes(mesSel);
  const personasSel = sortPeople(Object.keys(mSel.porPersona)).filter((k) => mSel.porPersona[k] > 0);
  const maxPers = Math.max(1, ...personasSel.map((k) => mSel.porPersona[k]));
  return /* @__PURE__ */ React.createElement("div", { style: { padding: "0 22px 30px", display: "grid", gap: 18 } }, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", paddingTop: 14 } }, /* @__PURE__ */ React.createElement("button", { className: "axis-btn ghost", onClick: () => setYear(year - 1), "aria-label": "Año anterior" }, "←"), /* @__PURE__ */ React.createElement("span", { className: "axis-display", style: { fontSize: 26, fontWeight: 700 } }, year), /* @__PURE__ */ React.createElement("button", { className: "axis-btn ghost", onClick: () => setYear(year + 1), "aria-label": "Año siguiente" }, "→"), /* @__PURE__ */ React.createElement("span", { style: { marginLeft: 12, fontSize: 13, color: C_MUTED } }, "Cuenta como facturado:"), /* @__PURE__ */ React.createElement(Seg, { value: base, onChange: setBase, options: [["fin", "Solo cobrado"], ["todos", "Cobrado + pendiente"]] }), /* @__PURE__ */ React.createElement("span", { style: { marginLeft: "auto", fontSize: 12, color: C_MUTED } }, "Importes con IVA, igual que AimHarder")), /* @__PURE__ */ React.createElement("section", { style: card }, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap", marginBottom: 12 } }, /* @__PURE__ */ React.createElement("h2", { className: "axis-display", style: h2s }, "Objetivo anual ", year), /* @__PURE__ */ React.createElement(MoneyInput, { label: `Objetivo anual ${year}`, width: 150, value: obj.anual, onChange: (v) => setObj({ anual: v }) }), anualDerivado && /* @__PURE__ */ React.createElement("span", { style: { fontSize: 12, color: C_MUTED } }, "Sin cifra anual: se usa la suma de los meses (", eur0(sumaMeses), ")"), obj.anual != null && hayMeses && Math.abs(sumaMeses - obj.anual) > 1 && /* @__PURE__ */ React.createElement("span", { style: { fontSize: 12, color: C_WARN, fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap" } }, "⚠ Los objetivos mensuales suman ", eur0(sumaMeses), ", no ", eur0(obj.anual), /* @__PURE__ */ React.createElement("button", { className: "axis-btn ghost", style: { padding: "3px 9px", fontSize: 12 }, onClick: () => setObj({ anual: sumaMeses }) }, "Usar ", eur0(sumaMeses), " como anual"))), !anual ? /* @__PURE__ */ React.createElement("p", { style: { margin: 0, fontSize: 14, color: C_MUTED } }, "Escribe un objetivo anual o los objetivos de cada mes en la tabla de abajo. Llevas facturado ", /* @__PURE__ */ React.createElement("b", { style: { color: C_INK } }, eur0(data.totalReal)), " en ", year, ".") : /* @__PURE__ */ React.createElement("div", { style: { display: "grid", gap: 14 } }, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 28, flexWrap: "wrap", alignItems: "flex-end" } }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("div", { style: { fontSize: 12, color: C_MUTED } }, "Completado"), /* @__PURE__ */ React.createElement("div", { className: "axis-display", style: { fontSize: 46, fontWeight: 700, lineHeight: 1 } }, pct0(ratioAnual))), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("div", { style: { fontSize: 12, color: C_MUTED } }, "Facturado"), /* @__PURE__ */ React.createElement("div", { className: "axis-display", style: { fontSize: 26, fontWeight: 700 } }, eur0(data.totalReal)), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 12, color: C_MUTED } }, "de ", eur0(anual))), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("div", { style: { fontSize: 12, color: C_MUTED } }, "Falta"), /* @__PURE__ */ React.createElement("div", { className: "axis-display", style: { fontSize: 26, fontWeight: 700 } }, eur0(falta)), falta > 0 && mesesRestantes > 0 && /* @__PURE__ */ React.createElement("div", { style: { fontSize: 12, color: C_MUTED } }, "≈ ", eur0(falta / mesesRestantes), " al mes (", mesesRestantes, " ", mesesRestantes === 1 ? "mes" : "meses", ")")), difRitmo != null && year === yHoy && /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("div", { style: { fontSize: 12, color: C_MUTED } }, "Frente al ritmo de hoy"), /* @__PURE__ */ React.createElement("div", { className: "axis-display", style: { fontSize: 26, fontWeight: 700, color: difRitmo >= 0 ? C_GOOD : C_BAD } }, difRitmo >= 0 ? "▲ +" : "▼ ", eur0(difRitmo)), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 12, color: C_MUTED } }, "esperado a hoy: ", eur0(esperadoHoy)))), /* @__PURE__ */ React.createElement(Progress, { ratio: ratioAnual, color: ratioAnual >= 1 ? C_GOOD : AXIS_COLOR, pace: year === yHoy ? pace : null, height: 18 }), year === yHoy && pace != null && /* @__PURE__ */ React.createElement("div", { style: { fontSize: 12, color: C_MUTED, display: "flex", alignItems: "center", gap: 6 } }, /* @__PURE__ */ React.createElement("span", { style: { width: 2, height: 12, background: C_INK, display: "inline-block" } }), " línea negra = dónde deberías estar hoy para cumplir el objetivo", hayMeses ? " (según los objetivos mensuales)" : ""))), /* @__PURE__ */ React.createElement("section", { style: { ...card, overflowX: "auto" } }, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap" } }, /* @__PURE__ */ React.createElement("h2", { className: "axis-display", style: h2s }, "Facturación mensual frente al objetivo"), /* @__PURE__ */ React.createElement("span", { style: { fontSize: 12, color: C_MUTED, display: "inline-flex", alignItems: "center", gap: 6 } }, /* @__PURE__ */ React.createElement(Swatch, { color: AXIS_COLOR }), " facturado", /* @__PURE__ */ React.createElement("span", { style: { width: 16, height: 2, background: C_INK, display: "inline-block", marginLeft: 10 } }), " objetivo del mes · pulsa un mes para ver el detalle")), React.createElement(GraficaBarras, {
    aria: `Facturación mensual de ${year} frente al objetivo`, fmt: eur0, sel: mesSel, onSel: setMesSel,
    items: MESES_CORTOS.map((lab, i) => {
      const m = i + 1, meta = metaMes(m), v = data.real[i], ratio = meta ? v / meta : null;
      return { k: m, label: lab, titulo: `${MESES_LARGOS[i]} ${year}`, v, meta, parcial: esFuturo(m), color: ratio != null && ratio >= 1 ? C_GOOD : AXIS_COLOR, sup: ratio != null && !esFuturo(m) ? pct0(ratio) : v ? eur0(v) : "", tip: meta ? [`Objetivo: ${eur0(meta)}`, `Cumplido: ${pct0(v / meta)}`] : ["Sin objetivo"] };
    })
  })), /* @__PURE__ */ React.createElement("div", { style: { display: "grid", gap: 18, gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", alignItems: "start" } }, /* @__PURE__ */ React.createElement("section", { style: { ...card, overflowX: "auto" } }, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 8 } }, /* @__PURE__ */ React.createElement("h2", { className: "axis-display", style: { ...h2s, marginRight: "auto" } }, "Objetivos por mes"), /* @__PURE__ */ React.createElement("button", { className: "axis-btn ghost", style: { padding: "5px 10px", fontSize: 12 }, disabled: !obj.anual, onClick: repartir, title: "Divide el objetivo anual en 12 meses iguales" }, "Repartir anual en 12"), /* @__PURE__ */ React.createElement("button", { className: "axis-btn ghost", style: { padding: "5px 10px", fontSize: 12 }, disabled: !objetivos[year - 1], onClick: copiarAnterior }, "Copiar de ", year - 1)), /* @__PURE__ */ React.createElement("table", { style: { borderCollapse: "collapse", width: "100%" } }, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("th", { style: { ...th, textAlign: "left" } }, "Mes"), /* @__PURE__ */ React.createElement("th", { style: th }, "Objetivo"), /* @__PURE__ */ React.createElement("th", { style: th }, "Facturado"), /* @__PURE__ */ React.createElement("th", { style: th }, "%"), /* @__PURE__ */ React.createElement("th", { style: { ...th, textAlign: "left" } }, "Estado"))), /* @__PURE__ */ React.createElement("tbody", null, MESES_LARGOS.map((nombre, i) => {
    const m = i + 1, meta = metaMes(m), v = data.real[i];
    const ratio = meta ? v / meta : null;
    const st = meta ? statusOf(ratio, esFuturo(m)) : null;
    return /* @__PURE__ */ React.createElement("tr", { key: m, style: { background: m === mesSel ? "#F2F7F5" : void 0 } }, /* @__PURE__ */ React.createElement("td", { style: { ...td, textAlign: "left", fontWeight: 600, cursor: "pointer" }, onClick: () => setMesSel(m) }, nombre, esEnCurso(m) && /* @__PURE__ */ React.createElement("span", { style: { fontSize: 11, color: C_MUTED, fontWeight: 500 } }, " · en curso")), /* @__PURE__ */ React.createElement("td", { style: { ...td, padding: "4px 10px" } }, /* @__PURE__ */ React.createElement(MoneyInput, { label: `Objetivo ${nombre} ${year}`, width: 96, value: meta, onChange: (val) => setMes(m, val) })), /* @__PURE__ */ React.createElement("td", { style: { ...td, color: v ? C_INK : "#B7C3BD" } }, esFuturo(m) && !v ? "—" : eur0(v)), /* @__PURE__ */ React.createElement("td", { style: { ...td, fontWeight: 700 } }, ratio != null && !esFuturo(m) ? pct0(ratio) : "—"), /* @__PURE__ */ React.createElement("td", { style: { ...td, textAlign: "left" } }, st ? /* @__PURE__ */ React.createElement(StatusBadge, { st: esEnCurso(m) && ratio < 1 ? { label: "En curso", icon: "◔", color: C_WARN } : st }) : /* @__PURE__ */ React.createElement("span", { style: { fontSize: 12, color: "#9CA3AF" } }, "Sin objetivo")));
  }), /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", { style: { ...td, textAlign: "left", fontWeight: 700, borderTop: `2px solid ${C_INK}` } }, "Total"), /* @__PURE__ */ React.createElement("td", { style: { ...td, fontWeight: 700, borderTop: `2px solid ${C_INK}` } }, hayMeses ? eur0(sumaMeses) : "—"), /* @__PURE__ */ React.createElement("td", { style: { ...td, fontWeight: 700, borderTop: `2px solid ${C_INK}` } }, eur0(data.totalReal)), /* @__PURE__ */ React.createElement("td", { style: { ...td, fontWeight: 700, borderTop: `2px solid ${C_INK}` } }, hayMeses && sumaMeses ? pct0(data.totalReal / sumaMeses) : "—"), /* @__PURE__ */ React.createElement("td", { style: { ...td, borderTop: `2px solid ${C_INK}` } }))))), /* @__PURE__ */ React.createElement("section", { style: card }, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 8, marginBottom: 10 } }, /* @__PURE__ */ React.createElement("button", { className: "axis-btn ghost", style: { padding: "4px 10px" }, onClick: () => setMesSel(mesSel === 1 ? 12 : mesSel - 1), "aria-label": "Mes anterior" }, "←"), /* @__PURE__ */ React.createElement("h2", { className: "axis-display", style: { ...h2s, margin: 0 } }, MESES_LARGOS[mesSel - 1], " ", year), /* @__PURE__ */ React.createElement("button", { className: "axis-btn ghost", style: { padding: "4px 10px" }, onClick: () => setMesSel(mesSel === 12 ? 1 : mesSel + 1), "aria-label": "Mes siguiente" }, "→")), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 24, flexWrap: "wrap", marginBottom: 10 } }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("div", { style: { fontSize: 12, color: C_MUTED } }, "Facturado"), /* @__PURE__ */ React.createElement("div", { className: "axis-display", style: { fontSize: 28, fontWeight: 700 } }, eur0(realSel))), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("div", { style: { fontSize: 12, color: C_MUTED } }, "Objetivo"), /* @__PURE__ */ React.createElement("div", { className: "axis-display", style: { fontSize: 28, fontWeight: 700 } }, metaSel ? eur0(metaSel) : "—")), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("div", { style: { fontSize: 12, color: C_MUTED } }, "Completado"), /* @__PURE__ */ React.createElement("div", { className: "axis-display", style: { fontSize: 28, fontWeight: 700 } }, metaSel ? pct0(realSel / metaSel) : "—"))), metaSel ? /* @__PURE__ */ React.createElement(Progress, { ratio: realSel / metaSel, color: realSel >= metaSel ? C_GOOD : AXIS_COLOR }) : null, metaSel && realSel < metaSel && /* @__PURE__ */ React.createElement("p", { style: { fontSize: 13, color: C_MUTED, margin: "8px 0 0" } }, "Faltan ", /* @__PURE__ */ React.createElement("b", { style: { color: C_INK } }, eur0(metaSel - realSel)), " para el objetivo del mes."), metaSel && realSel >= metaSel && /* @__PURE__ */ React.createElement("p", { style: { fontSize: 13, color: C_GOOD, margin: "8px 0 0", fontWeight: 600 } }, "✓ Objetivo superado en ", eur0(realSel - metaSel), "."), base === "fin" && mSel.pen > 0 && /* @__PURE__ */ React.createElement("p", { style: { fontSize: 12, color: C_MUTED, margin: "6px 0 0" } }, "Además hay ", eur0(mSel.pen), " pendientes de cobro este mes."), /* @__PURE__ */ React.createElement("h3", { style: { fontSize: 13, margin: "16px 0 8px", color: C_MUTED, textTransform: "uppercase", letterSpacing: ".04em" } }, "Quién lo ha facturado"), personasSel.length === 0 ? /* @__PURE__ */ React.createElement("p", { style: { fontSize: 13, color: C_MUTED, margin: 0 } }, "Sin pagos este mes.") : React.createElement(GraficaBarras, {
    aria: "Quién lo ha facturado este mes", fmt: eur0, alto: 250, ancho: 460,
    items: personasSel.map((k) => {
      const p = people.get(k) || { short: CREATOR_LABELS[k] || k, color: "#6B7280" }, v = mSel.porPersona[k];
      return { k, label: p.short, v, color: p.color, tip: realSel ? [`${pct0(v / realSel)} del total del mes`] : [] };
    })
  }))), /* @__PURE__ */ React.createElement("p", { style: { margin: 0, fontSize: 12, color: C_MUTED } }, "Los objetivos se guardan en este navegador. Si otra persona del equipo quiere verlos, tiene que escribirlos también en el suyo."));
}
// ---------- Valor de las sesiones impartidas ----------
// Cada sesión (todo menos The Axis Club) gasta una sesión del bono del cliente,
// por orden de compra. Su valor es lo que pagó el cliente por ese bono dividido
// entre sus sesiones (PVP con IVA) y se atribuye a quien IMPARTE la sesión, no a
// quien vendió el bono. Así cada coach suma lo que trabaja.
const SES_VALORADAS = ["Entrenamiento personal", "Fisioterapia", "Performance Group", "Valoración inicial", "Nutrición"];
const normName = (s) => stripAccents(s).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
function creditFamily(pr) {
  if (pr.familia === "Fisioterapia") return "Fisioterapia";
  if (pr.familia === "Entrenamiento personal") return "Entrenamiento personal";
  // «Grupo reducido» es el nombre antiguo del Performance Group (mismo precio, mismas clases).
  if (pr.nombre === "Performance Group" || pr.nombre.startsWith("Grupo reducido")) return "Performance Group";
  if (pr.familia === "Valoración") return "Valoración inicial";
  if (pr.familia === "Nutrición") return "Nutrición";
  // Sesión online: en el calendario se apunta como entrenamiento personal.
  if (pr.familia === "Online") return "Online";
  if (pr.familia === "Viaje") return "Viaje";
  return null;
}
const PRECIO_ASS_INICIACION = 100;
const PRECIO_SESION_PG = 45;
// Correcciones a mano: id del pago de AimHarder → sesiones que incluye de verdad.
const SESIONES_REALES = {
  "14446664": 5 // Iván Reche, «Bono 4 sesiones - FISIOTERAPIA» de 235 € (29/09/2026): en realidad era de 5 (5 × 47 €)
};
// Clientes que ya tenían sesiones pagadas de antes: sus sesiones sin bono hasta esa
// fecha no se marcan como «sin bono» ni como pendientes (valen 0 €).
const PERDONADAS = {
  "gemma sanmarti": "2026-09-30",
  "husa vallecillos": "2026-08-31",
  "sergio sanchez": "2026-11-30" // sus sesiones hasta noviembre fueron gratis
};
// Sesiones concretas que fueron gratis: no gastan ningún bono (aunque el cliente compre uno
// después) y valen 0 €. Cliente (sin tildes) → fechas.
const SESIONES_GRATIS = {
  "emma stanley carneiro": ["2026-08-24"] // nutrición con Martí, perdonada; su bono de 3 (30/11) cubre desde el 30/11
};
const PREFS_CREDITO = {
  "Fisioterapia": [(c) => c.fam === "Fisioterapia", (c) => c.generic, (c) => c.fam === "Viaje"],
  "Entrenamiento personal": [(c) => c.fam === "Entrenamiento personal", (c) => c.fam === "Online", (c) => c.fam === "Viaje"],
  "Performance Group": [(c) => c.fam === "Performance Group"],
  "Valoración inicial": [(c) => c.fam === "Valoración inicial"],
  "Nutrición": [(c) => c.fam === "Nutrición"]
};
function origenLabel(pr, fam) {
  if (fam === "Nutrición") return pr.nombre;
  if (fam === "Online") return "Sesión online";
  if (fam === "Viaje") return "Viaje";
  if (fam === "Performance Group" || fam === "Valoración inicial") return pr.sesiones === 1 ? fam : `${fam} · ${String(pr.sesiones).replace(".", ",")} sesiones`;
  const n = pr.sesiones;
  const base = n === 1 ? "Sesión suelta" : `Bono ${String(n).replace(".", ",")} sesiones`;
  return `${base} · ${fam === "Fisioterapia" ? "Fisio" : "EP"}`;
}
// "Sesión individual ENTRENAMIENTO PERSONAL 7/2026" -> "2026-07"
function mesDelConcepto(concepto) {
  const m = String(concepto || "").match(/(\d{1,2})\/(\d{4})\s*$/);
  return m ? `${m[2]}-${m[1].padStart(2, "0")}` : null;
}
function buildSessionLedger(payments, sessions, coaches, hoy, nowMin, tipos = SES_VALORADAS) {
  const credits = /* @__PURE__ */ new Map();
  // Forma de pago de cada cobro (efectivo, transferencia, tarjeta, domiciliado…).
  const metodoDe = new Map(payments.map((p) => [String(p.id), p.met || ""]));
  for (const p of payments) {
    if (p.ext) continue; // pago externo: no cubre sesiones de AimHarder
    let pr = productOf(p.co, p.cat);
    const fam = creditFamily(pr);
    const key = normName(p.cl);
    // Cobro de la Caja con sesiones por servicio definidas en su tarifa: genera un bono por línea.
    // El importe se reparte por sesión entre las líneas sin valor fijo (p. ej. iniciación:
    // valoración a 100 € fijos y el resto entre las 3 sesiones de EP).
    if (Array.isArray(p.servicios)) {
      const lineas = p.servicios.filter((l) => l && l.fam && Number(l.n) > 0);
      if (!lineas.length || !(p.amt > 0) || !key) continue;
      const fijo = lineas.reduce((a, l) => a + (Number(l.valor) > 0 ? Number(l.valor) : 0), 0);
      const libres = lineas.filter((l) => !(Number(l.valor) > 0)).reduce((a, l) => a + Number(l.n), 0);
      const unitLibre = libres ? Math.max(0, p.amt - fijo) / libres : 0;
      const vend = personKeyOfPayment(p) === "axis" ? null : personKeyOfPayment(p);
      const lista = credits.get(key) || [];
      const conEP = lineas.some((l) => l.fam === "Entrenamiento personal");
      for (const l of lineas) {
        const n = Number(l.n);
        lista.push({ dual: l.fam === "Valoración inicial" && /\bdual\b/.test(stripAccents(p.co || "")), pack: conEP, id: p.id, d: p.d || "", e: p.em || p.d || "", fam: l.fam, generic: !!l.generico && l.fam === "Entrenamiento personal", left: n, mes: null, uno: n === 1, unit: Number(l.valor) > 0 ? Number(l.valor) / n : unitLibre, origen: origenLabel({ nombre: p.co, sesiones: n }, l.fam), seller: vend, st: p.st });
      }
      credits.set(key, lista);
      continue;
    }
    if (pr.iniciacion && key && p.amt > 0) {
      const { ep, ass } = pr.iniciacion;
      const seller = personKeyOfPayment(p) === "axis" ? null : personKeyOfPayment(p);
      // Pack con entrenamiento personal: su valoración lleva IVA.
      const comun = { pack: ep > 0, id: p.id, d: p.d || "", e: p.em || p.d || "", generic: false, origen: pr.nombre, seller, st: p.st };
      const nuevos = [{ ...comun, fam: "Entrenamiento personal", left: ep, unit: (p.amt - (ass ? PRECIO_ASS_INICIACION : 0)) / ep }];
      if (ass) nuevos.push({ ...comun, fam: "Valoración inicial", left: 1, unit: PRECIO_ASS_INICIACION });
      credits.set(key, [...credits.get(key) || [], ...nuevos]);
      continue;
    }
    // Pago agrupado en AimHarder ("Sesión individual 9/2026 + Sesión individual … + …"):
    // AimHarder corta el concepto, así que no se sabe cuántas sesiones lleva. Cubre
    // las sesiones que ese entrenador dio a ese cliente hasta la fecha del pago y que
    // no tengan otro pago; el importe se reparte entre ellas.
    if (/ \+ /.test(p.co || "") && !stripAccents(p.co || "").includes("iniciacion") && key && p.amt > 0) {
      const seller = personKeyOfPayment(p) === "axis" ? null : personKeyOfPayment(p);
      credits.set(key, [...credits.get(key) || [], { id: p.id, d: p.d || "", e: p.em || p.d || "", fam: "Agrupado", agrupado: true, generic: false, left: Infinity, amt: p.amt, n: 0, hasta: p.em || p.d || "", origen: "Pago agrupado", seller, st: p.st }]);
      continue;
    }
    // Performance Group sin número de sesiones en el concepto: a 45 € la sesión
    // (360 € = 8). Así una sesión suelta de 45 € no cuenta como un bono de 8.
    if (fam === "Performance Group" && !pr.sesionesFijas && p.amt > 0) pr = { ...pr, sesiones: Math.max(1, Math.round(p.amt / PRECIO_SESION_PG)) };
    // Pagos cuyo concepto dice un número de sesiones distinto del real.
    if (SESIONES_REALES[String(p.id)]) pr = { ...pr, sesiones: SESIONES_REALES[String(p.id)] };
    if (!fam || !pr.sesiones || !(p.amt > 0)) continue;
    if (!key) continue;
    const list = credits.get(key) || [];
    list.push({
      id: p.id,
      d: p.d || "",
      // Orden de uso: fecha de emisión (en los pendientes, p.d ya es la emisión).
      e: p.em || p.d || "",
      fam,
      // Bono sin área ("sin especificar"): solo los de EP pueden cubrir fisio.
      generic: fam === "Entrenamiento personal" && !areaOf(stripAccents(p.co || "")),
      dual: !!pr.dual,
      left: pr.sesiones,
      // Sesión suelta con mes en el concepto ("… 11/2026"): es para una sesión de
      // ese mes, así que no puede tapar el hueco de una sesión sin pagar de antes.
      mes: pr.sesiones === 1 ? mesDelConcepto(p.co) : null,
      uno: pr.sesiones === 1,
      unit: p.amt / pr.sesiones,
      origen: origenLabel(pr, fam),
      // Axis (cuenta del centro) solo vende The Axis Club: un bono de EP o fisio
      // registrado con la cuenta del centro no es "de otro", no tiene vendedor.
      seller: personKeyOfPayment(p) === "axis" ? null : personKeyOfPayment(p),
      st: p.st
    });
    credits.set(key, list);
  }
  for (const l of credits.values()) {
    l.sort((a, b) => a.e.localeCompare(b.e) || String(a.id).localeCompare(String(b.id), void 0, { numeric: true }));
    for (const c of l) c.total = c.left;
  }
  const names = [...credits.keys()];
  const resolve = (raw) => {
    const k = normName(raw);
    if (credits.has(k)) return k;
    const c = names.filter((n) => n.startsWith(k + " ") || k.startsWith(n + " "));
    return c.length === 1 ? c[0] : k;
  };
  const hechas = sessions.filter((s) => isDone(s, hoy, nowMin) && tipos.includes(sessionTypeOf(s.title))).sort((a, b) => ((a.date || "") + (a.start || "")).localeCompare((b.date || "") + (b.start || "")));
  const rows = [];
  // Valoración inicial dual: AimHarder no deja asignar una sesión a dos entrenadores, así que se
  // crean dos sesiones duplicadas (mismo cliente, día y hora). Para el panel es UNA sola sesión:
  // gasta un único bono y cada entrenador se lleva la mitad de su valor (peso 0,5).
  const dualVista = /* @__PURE__ */ new Map();
  const dualSids = /* @__PURE__ */ new Set();
  const solapa = (a, b) => toMin(a.start) < toMin(b.end) && toMin(b.start) < toMin(a.end);
  const porSid = new Map(sessions.map((x) => [x.id, x]));
  // 1.ª pasada: cada sesión se reserva la sesión suelta que su entrenador emitió
  // ESE MISMO DÍA (es su pago). Así una sesión anterior no se la queda.
  const reservado = /* @__PURE__ */ new Map();
  for (const s of hechas) {
    const tipo = sessionTypeOf(s.title);
    const coach = personKeyOfSession(s, coaches);
    for (const cl of String(s.client || "").split(",").map((x) => x.trim()).filter(Boolean)) {
      const list = credits.get(resolve(cl)) || [];
      for (const f of PREFS_CREDITO[tipo] || []) {
        const cr = list.find((c) => c.left > 0 && c.uno && c.e === s.date && (!c.seller || c.seller === coach) && f(c));
        if (cr) {
          cr.left -= 1;
          reservado.set(s.id + "|" + cl, cr);
          break;
        }
      }
    }
  }
  for (const s of hechas) {
    const tipo = sessionTypeOf(s.title);
    const coach = personKeyOfSession(s, coaches);
    const clientes = String(s.client || "").split(",").map((x) => x.trim()).filter(Boolean);
    if (!clientes.length) {
      // Una clase de grupo sin nadie apuntado no es un cobro pendiente.
      if (TIPOS_GRUPALES.includes(tipo)) continue;
      rows.push({ date: s.date, start: s.start, sid: s.id, coach, tipo, client: "(sin cliente)", value: 0, origen: "Sin bono", seller: null, sinBono: true });
      continue;
    }
    for (const cl of clientes) {
      const list = credits.get(resolve(cl)) || [];
      const prefs = PREFS_CREDITO[tipo] || [];
      if (tipo === "Valoración inicial") {
        const previa = dualVista.get(resolve(cl) + "|" + s.date);
        if (previa && previa.coach !== coach && solapa(previa.s, s)) {
          // Segunda sesión de la dual: no gasta otro bono; reparte el valor a medias.
          previa.row.value = previa.row.dualTotal / 2;
          previa.row.peso = 0.5;
          rows.push({ ...previa.row, sid: s.id, start: s.start, coach, peso: 0.5 });
          dualSids.add(previa.s.id);
          dualSids.add(s.id);
          continue;
        }
      }
      if ((SESIONES_GRATIS[normName(cl)] || []).includes(s.date)) {
        rows.push({ date: s.date, start: s.start, sid: s.id, coach, tipo, client: cl, value: 0, origen: "Sesión gratuita", seller: null, sinBono: false, perdonada: true });
        continue;
      }
      let cr = reservado.get(s.id + "|" + cl) || null;
      if (cr) cr.left += 1;
      const mesS = (s.date || "").slice(0, 7);
      const libre = (c) => c.left > 0 && (!c.mes || c.mes <= mesS);
      // Una sesión suelta la vende quien la imparte: va primero a una sesión de
      // ese entrenador del mismo día y luego del mismo mes. Y no se gasta en la
      // sesión de otro entrenador mientras haya otro pago que la cubra.
      const suyo = (c) => !c.uno || !c.seller || c.seller === coach;
      for (const f of cr ? [] : prefs) {
        const ok = (c) => libre(c) && f(c);
        cr = list.find((c) => ok(c) && c.uno && suyo(c) && c.e === s.date)
          || list.find((c) => ok(c) && c.uno && suyo(c) && c.mes === mesS)
          || list.find((c) => ok(c) && suyo(c));
        if (cr) break;
      }
      if (!cr) cr = list.find((c) => c.agrupado && (!c.seller || c.seller === coach) && s.date <= c.hasta) || null;
      for (const f of cr ? [] : prefs) {
        cr = list.find((c) => libre(c) && f(c));
        if (cr) break;
      }
      if (cr) {
        cr.left -= 1;
        if (cr.agrupado) cr.n += 1;
        if (!cr.ultimo || s.date > cr.ultimo) cr.ultimo = s.date;
        rows.push({ date: s.date, start: s.start, sid: s.id, coach, tipo, client: cl, cid: String(cr.id), value: cr.unit, origen: cr.origen, seller: cr.seller, pendiente: cr.st === "pen", cobro: cr.st === "fin" ? cr.d : null, sinBono: false, agrupado: cr.agrupado ? cr : null, cfam: cr.fam, cpack: !!cr.pack, cmet: metodoDe.get(String(cr.id)) || "" });
        if (tipo === "Valoración inicial" && cr.dual) {
          const fila = rows[rows.length - 1];
          fila.dual = true;
          fila.dualTotal = cr.unit;
          dualVista.set(resolve(cl) + "|" + s.date, { row: fila, coach, s });
          // La otra mitad puede ir ANTES (p. ej. el pago lo creó el entrenador de la segunda
          // cita y su sesión se reservó el bono): si quedó «sin bono», es la misma sesión.
          const i = rows.findIndex((r) => r.sinBono && r.tipo === "Valoración inicial" && r.date === s.date && r.coach !== coach && resolve(r.client) === resolve(cl) && porSid.has(r.sid) && solapa(porSid.get(r.sid), s));
          if (i >= 0) {
            fila.value = cr.unit / 2;
            fila.peso = 0.5;
            rows[i] = { ...fila, sid: rows[i].sid, start: rows[i].start, coach: rows[i].coach };
            dualSids.add(rows[i].sid);
            dualSids.add(s.id);
            dualVista.delete(resolve(cl) + "|" + s.date);
          }
        }
      } else if (PERDONADAS[normName(cl)] && s.date <= PERDONADAS[normName(cl)]) {
        rows.push({ date: s.date, start: s.start, sid: s.id, coach, tipo, client: cl, value: 0, origen: "Bono anterior (ya pagado)", seller: null, sinBono: false, perdonada: true });
      } else {
        rows.push({ date: s.date, start: s.start, sid: s.id, coach, tipo, client: cl, value: 0, origen: "Sin bono", seller: null, sinBono: true });
      }
    }
  }
  for (const r of rows) {
    if (!r.agrupado) continue;
    const g = r.agrupado;
    r.value = g.amt / g.n;
    r.origen = `Pago agrupado (${Math.round(g.amt)} € ÷ ${g.n} ${g.n === 1 ? "sesión" : "sesiones"})`;
    delete r.agrupado;
  }
  // Estado final de cada bono (sesiones que quedan), para «Bonos por renovar».
  rows.creditos = [...credits.values()].flat();
  rows.dualSids = dualSids;
  return rows;
}
function valorPorPersona(rows, prefix) {
  const per = {};
  const get = (k) => per[k] = per[k] || { n: 0, value: 0, origenes: {}, deOtros: { n: 0, value: 0, por: {} }, cedidas: { n: 0, value: 0, por: {} }, sinBono: { n: 0, clientes: {} }, pendientes: 0 };
  for (const r of rows) {
    if (!(r.date || "").startsWith(prefix)) continue;
    const st = get(r.coach);
    st.n += r.peso || 1;
    st.value += r.value;
    if (r.pendiente) st.pendientes += 1;
    if (r.sinBono) {
      st.sinBono.n += 1;
      st.sinBono.clientes[r.client] = (st.sinBono.clientes[r.client] || 0) + 1;
      continue;
    }
    const o = st.origenes[r.origen] = st.origenes[r.origen] || { origen: r.origen, n: 0, value: 0 };
    o.n += r.peso || 1;
    o.value += r.value;
    if (r.seller && r.seller !== r.coach) {
      st.deOtros.n += 1;
      st.deOtros.value += r.value;
      const x = st.deOtros.por[r.seller] = st.deOtros.por[r.seller] || { n: 0, value: 0 };
      x.n += 1;
      x.value += r.value;
      const v = get(r.seller);
      v.cedidas.n += 1;
      v.cedidas.value += r.value;
      const y = v.cedidas.por[r.coach] = v.cedidas.por[r.coach] || { n: 0, value: 0 };
      y.n += 1;
      y.value += r.value;
    }
  }
  return per;
}
// ---------- Pago a coaches por sesiones ----------
// Solo para quien tiene tarifa aquí. Porcentaje sobre el valor de cada sesión
// SIN IVA (lo que pagó el cliente por esa sesión de su bono, quitando el IVA);
// The Axis Club se paga a precio fijo por sesión según los asistentes.
// IVA por tipo de sesión: fisioterapia y nutrición están exentas (0 %); el resto, 21 %.
// La valoración inicial va sin IVA si se vende suelta, y con el 21 % si va dentro
// de un pack que incluye entrenamiento personal (p. ej. «Iniciación (ASS + 3 EP)»).
const IVA_0_POR_COACH = {};
const ivaFila = (r, coach) => r.cfam === "Viaje" ? IVA_VIAJE : r.tipo === "Valoración inicial" ? r.cpack ? 0.21 : 0 : ivaDe(r.tipo, coach);
// El servicio de viaje siempre lleva IVA, aunque la sesión sea de fisio.
const IVA_VIAJE = 0.21;
const ivaDe = (tipo, coach) => tipo === "Fisioterapia" || tipo === "Nutrición" || (IVA_0_POR_COACH[coach] || []).includes(tipo) ? 0 : 0.21;
// Número de sesiones (puede ser 0,5 en la valoración dual).
const fmtN = (n) => Number.isInteger(n) ? String(n) : n.toFixed(1).replace(".", ",");
const PCT_100 = { "Entrenamiento personal": 1, "Fisioterapia": 1, "Performance Group": 1, "Valoración inicial": 1 };
const PAGO_COACH = {
  marc: { pct: PCT_100, irpf: 0.15, factura21: ["Fisioterapia", "Valoración inicial"], notas: ["The Axis Club no suma en su pago.", "Fisioterapia y valoración inicial: facturan a Axis con IVA del 21 % incluido en el valor de la sesión. La fisio de un bono de Erik se factura como entrenamiento personal."] },
  erik: { pct: PCT_100, irpf: 0.15, notas: ["The Axis Club no suma en su pago."] },
  marti: {
    pct: { "Nutrición": 0.7, "Fisioterapia": 0.7 },
    notas: ["Pack trimestral de nutrición = 4 sesiones: valoración inicial, entrega del pack nutricional y 2 seguimientos (precio del pack ÷ 4 por sesión).", "Martí es el único nutricionista: los packs de nutrición solo cubren sus sesiones de nutrición."]
  },
  sergio: {
    pct: { "Entrenamiento personal": 0.6, "Fisioterapia": 0.6, "Performance Group": 0.6, "Valoración inicial": 0.6 },
    factura21: ["Fisioterapia", "Valoración inicial"],
    notas: ["Fisioterapia y valoración inicial: facturan a Axis con IVA del 21 % incluido en el valor de la sesión. La fisio de un bono de Erik se factura como entrenamiento personal."],
    // Valoración con dos entrenadores a la vez (otro coach con una valoración
    // que se solapa en el tiempo): 50 % en lugar del 60 %.
    valoracionCompartida: 0.5,
    axisClub: [{ max: 2, eur: 15, label: "0-2 personas" }, { max: 4, eur: 20, label: "3-4 personas" }, { max: Infinity, eur: 30, label: "5-6 personas" }]
  }
};
const SES_PAGO = SES_VALORADAS;
const pctTxt = (x) => `${Math.round(x * 100)} %`;
// Leyenda de las condiciones de cada persona, generada a partir de su tarifa.
function leyendaPago(cfg) {
  const grupos = /* @__PURE__ */ new Map();
  for (const [tipo, pct] of Object.entries(cfg.pct)) grupos.set(pct, [...grupos.get(pct) || [], tipo === "Entrenamiento personal" ? "entrenamiento personal" : tipo === "Valoración inicial" ? "valoración inicial" : tipo === "Fisioterapia" ? "fisioterapia" : tipo === "Nutrición" ? "nutrición" : tipo]);
  const lista = (xs) => xs.length > 1 ? xs.slice(0, -1).join(", ") + " y " + xs[xs.length - 1] : xs[0];
  const l = [...grupos].map(([pct, tipos]) => {
    const t = lista(tipos);
    return `${t.charAt(0).toUpperCase() + t.slice(1)}: ${pctTxt(pct)} del valor de cada sesión impartida.`;
  });
  if (cfg.valoracionCompartida != null) l.push(`Valoración inicial con otro entrenador a la vez (otra valoración en AimHarder que coincide en horario): ${pctTxt(cfg.valoracionCompartida)}.`);
  if (cfg.axisClub) l.push(`The Axis Club, por sesión según asistentes: ${cfg.axisClub.map((t) => `${t.label} → ${t.eur} €`).join(" · ")}.`);
  return [...l, ...cfg.notas || []];
}
const LEYENDA_COMUN = [
  "Valor de una sesión = lo que pagó el cliente por esa sesión de su bono (precio del bono ÷ número de sesiones), sin IVA: 21 %, salvo fisioterapia, nutrición y la valoración inicial vendida suelta (0 %). La valoración que va dentro de un pack con entrenamiento personal lleva el 21 %.",
  "Solo cuentan las sesiones ya impartidas, según el entrenador asignado en AimHarder; cada cliente de la sesión gasta una sesión de su bono, por orden de compra.",
  "Cada sesión se paga el mes en que Axis cobra el bono del que sale (o el mes de la sesión, si el bono ya estaba cobrado). Las de bonos pendientes aparecen aparte y se pagan cuando se cobren.",
  "Viaje: servicio único que cubre una sesión de EP o de fisioterapia; siempre con IVA del 21 %, también si es fisio.",
  "Valoración inicial dual (150 €, sin IVA): la dan dos entrenadores a la vez. AimHarder la guarda como dos sesiones duplicadas (una por entrenador), pero el panel la cuenta como UNA sola sesión de un único bono: cada entrenador se lleva el 50 % (75 €), también Sergio.",
  "Pack «Iniciación - Mes 1»: asesoramiento (ASS) de 100 € + 3 sesiones de EP a 60 €, según lo que indique su concepto.",
  "Las sesiones sin un bono pagado que las cubra no suman (salen en naranja para revisar el cobro)."
];
// Una sesión se paga al entrenador el mes en que Axis COBRA el bono del que sale
// (o el mes de la sesión, si el bono ya estaba cobrado). Las sesiones de bonos
// todavía pendientes se muestran aparte y no se pagan hasta que se cobren.
// The Axis Club (tarifa fija) se paga en el mes de la sesión.
function pagoCoach(k, ledger, sessions, coaches, prefix, hoy, nowMin) {
  const cfg = PAGO_COACH[k];
  if (!cfg) return null;
  const finPeriodo = prefix.length === 4 ? `${prefix}-12` : prefix;
  const grupos = { mes: /* @__PURE__ */ new Map(), atras: /* @__PURE__ */ new Map() };
  const linea = (g, key, concepto, regla) => grupos[g].get(key) || grupos[g].set(key, { concepto, regla, n: 0, base: 0, pago: 0, pagoIva: 0 }).get(key);
  const detalle = [];
  const pendientes = [];
  const sinBono = [];
  const efectivo = { mes: 0, atras: 0 };
  const efectivoIva = { mes: 0, atras: 0 };
  // Para la factura del entrenador: base por tipo de IVA, separando efectivo y banco.
  const factura = { efectivo: {}, banco: {} };
  const aFactura = (canal, iva, base) => { factura[canal][iva] = (factura[canal][iva] || 0) + base; };
  const porId = new Map(sessions.map((s) => [s.id, s]));
  const compartida = (sid) => {
    const v = porId.get(sid);
    return !!v && sessions.some((o) => o.id !== v.id && o.date === v.date && sessionTypeOf(o.title) === "Valoración inicial" && personKeyOfSession(o, coaches) !== k && toMin(o.start) < toMin(v.end) && toMin(v.start) < toMin(o.end));
  };
  for (const r of ledger) {
    if (r.coach !== k || r.perdonada) continue;
    let pct = cfg.pct[r.tipo];
    if (pct == null) continue;
    const mesSesion = (r.date || "").slice(0, 7);
    let key = r.tipo, concepto = r.tipo;
    if (r.tipo === "Valoración inicial" && r.dual && r.peso === 0.5) {
      // Valoración inicial dual: 50 % del valor de la sesión para cada entrenador (también Sergio).
      pct = 1;
      key = "val|dual";
      concepto = "Valoración inicial dual (mitad de la sesión)";
    } else if (r.tipo === "Valoración inicial") {
      const conOtro = cfg.valoracionCompartida != null && compartida(r.sid);
      if (conOtro) pct = cfg.valoracionCompartida;
      key = conOtro ? "val|otro" : "val|solo";
      concepto = conOtro ? "Valoración inicial (con otro entrenador)" : "Valoración inicial (solo)";
    }
    // Marc y Sergio facturan a Axis la fisio y la valoración con el 21 % incluido.
    const iva = (cfg.factura21 || []).includes(r.tipo) ? 0.21 : ivaFila(r, k);
    // Fisio de un bono de Erik dada por otro: se factura como entrenamiento personal.
    if (cfg.factura21 && r.tipo === "Fisioterapia" && r.seller === "erik") { key = "Entrenamiento personal"; concepto = "Entrenamiento personal"; }
    const base = r.value / (1 + iva);
    const pago = base * pct;
    // Con IVA: cada sesión con el suyo (fisio, nutrición y valoración suelta al 0 %).
    const pagoIva = pago * (1 + iva);
    const fila = { date: r.date, start: r.start, tipo: key.startsWith("val|") || key !== r.tipo ? concepto : r.tipo, quien: r.client, origen: r.origen, base, pago, cobro: r.cobro || null, met: r.cmet || "", sinBono: r.sinBono };
    if (r.sinBono) {
      if (mesSesion.startsWith(prefix)) sinBono.push(fila);
      continue;
    }
    if (!r.cobro) {
      if (mesSesion <= finPeriodo) pendientes.push(fila);
      continue;
    }
    const mesPago = mesSesion > r.cobro.slice(0, 7) ? mesSesion : r.cobro.slice(0, 7);
    if (!mesPago.startsWith(prefix)) continue;
    const g = mesSesion < mesPago ? "atras" : "mes";
    const l = linea(g, key, concepto, pctTxt(pct));
    l.n += r.peso || 1;
    l.base += base;
    l.pago += pago;
    l.pagoIva += pagoIva;
    // Lo que el cliente pagó en efectivo se le paga al entrenador en efectivo.
    if (fila.met === "efectivo") { efectivo[g] += pago; efectivoIva[g] += pagoIva; }
    aFactura(fila.met === "efectivo" ? "efectivo" : "banco", iva, pago);
    detalle.push({ ...fila, atras: g === "atras" });
  }
  for (const s of sessions) {
    if (!(s.date || "").startsWith(prefix) || !isDone(s, hoy, nowMin)) continue;
    if (!cfg.axisClub || sessionTypeOf(s.title) !== "The Axis Club" || personKeyOfSession(s, coaches) !== k) continue;
    const n = Math.max(0, s.booked || 0);
    const tramo = cfg.axisClub.find((t) => n <= t.max);
    const l = linea("mes", "club|" + tramo.label, `The Axis Club · ${tramo.label}`, `${tramo.eur} € / sesión`);
    l.n += 1;
    l.pago += tramo.eur;
    l.pagoIva += tramo.eur * 1.21;
    aFactura("banco", 0.21, tramo.eur);
    detalle.push({ date: s.date, start: s.start, tipo: "The Axis Club", quien: `${n} ${n === 1 ? "persona" : "personas"}`, origen: "Tarifa fija", base: null, pago: tramo.eur, cobro: null, sinBono: false, atras: false, club: true });
  }
  const orden = ["Entrenamiento personal", "Fisioterapia", "Nutrición", "Performance Group", "val|solo", "val|otro", "val|dual", ...(cfg.axisClub || []).map((t) => "club|" + t.label)];
  const lista = (g) => orden.filter((o) => grupos[g].has(o)).map((o) => grupos[g].get(o));
  const suma = (xs, f) => xs.reduce((a, x) => a + x[f], 0);
  const porFecha = (a, b) => (a.date + (a.start || "")).localeCompare(b.date + (b.start || ""));
  const mes = lista("mes"), atras = lista("atras");
  return {
    mes, atras,
    totalMes: suma(mes, "pago"),
    totalAtras: suma(atras, "pago"),
    total: suma(mes, "pago") + suma(atras, "pago"),
    efectivoMes: efectivo.mes,
    efectivoAtras: efectivo.atras,
    efectivo: efectivo.mes + efectivo.atras,
    banco: suma(mes, "pago") + suma(atras, "pago") - efectivo.mes - efectivo.atras,
    totalMesIva: suma(mes, "pagoIva"),
    totalAtrasIva: suma(atras, "pagoIva"),
    totalIva: suma(mes, "pagoIva") + suma(atras, "pagoIva"),
    efectivoIva: efectivoIva.mes + efectivoIva.atras,
    factura,
    bancoIva: suma(mes, "pagoIva") + suma(atras, "pagoIva") - efectivoIva.mes - efectivoIva.atras,
    detalle: detalle.sort(porFecha),
    pendientes: pendientes.sort(porFecha),
    sinBono: sinBono.sort(porFecha)
  };
}
function PagoCoach({ k, p, ledger, sessions, coaches, periodo, month, year, etiquetaPeriodo, hoy, nowMin }) {
  const eur2 = (v) => v.toLocaleString("es-ES", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const prefix = periodo === "mes" ? month : String(year);
  const r = pagoCoach(k, ledger, sessions, coaches, prefix, hoy, nowMin);
  if (!r) return null;
  const meses = periodo === "mes" ? [] : Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`).map((m) => {
    const x = pagoCoach(k, ledger, sessions, coaches, m, hoy, nowMin);
    return { m, mes: x.totalMes, atras: x.totalAtras, total: x.total };
  }).filter((x) => x.total > 0);
  const nombreMes = periodo === "mes" ? monthLabel(month).split(" ")[0].toLowerCase() : null;
  const titulos = periodo === "mes"
    ? { mes: `Sesiones de ${nombreMes} ya cobradas`, atras: `Sesiones de meses anteriores cobradas en ${nombreMes}` }
    : { mes: "Sesiones cobradas en su mismo mes", atras: "Sesiones de meses anteriores cobradas más tarde" };
  const tdT = { ...td, fontWeight: 800, borderTop: `2px solid ${C_INK}` };
  const tdL = { ...td, textAlign: "left" };
  const tdG = { padding: "12px 10px 4px", fontSize: 11, fontWeight: 700, color: C_MUTED, textTransform: "uppercase", letterSpacing: ".05em" };
  const fmtD = (d) => d ? d.slice(8, 10) + "/" + d.slice(5, 7) + (d.slice(0, 4) !== String(year) && d.slice(0, 4) !== month.slice(0, 4) ? "/" + d.slice(2, 4) : "") : "–";
  const h = React.createElement;
  const filasGrupo = (g, lineas, subtotal, subtotalIva) => lineas.length === 0 ? null : h(React.Fragment, { key: g },
    h("tr", null, h("td", { style: tdG, colSpan: 4 }, titulos[g]), h("td", { style: { ...tdG, textAlign: "right" } }, eur2(subtotal)), h("td", { style: { ...tdG, textAlign: "right" } }, eur2(subtotalIva))),
    lineas.map((l) => h("tr", { key: g + l.concepto }, h("td", { style: { ...tdL, paddingLeft: 18 } }, l.concepto), h("td", { style: { ...td, fontWeight: 700 } }, fmtN(l.n)), h("td", { style: td }, l.concepto.startsWith("The Axis Club") ? "–" : eur2(l.base)), h("td", { style: td }, l.regla), h("td", { style: { ...td, fontWeight: 700 } }, eur2(l.pago)), h("td", { style: { ...td, color: C_MUTED } }, eur2(l.pagoIva)))));
  const pend = { n: r.pendientes.length, pago: r.pendientes.reduce((a, x) => a + x.pago, 0) };
  const pendPorCliente = Object.entries(r.pendientes.reduce((m, x) => ((m[x.quien] = m[x.quien] || []).push(x), m), {})).sort((a, b) => b[1].length - a[1].length);
  const sinB = [...new Set(r.sinBono.map((d) => d.quien))];
  const todas = [...r.detalle, ...r.pendientes.map((x) => ({ ...x, pendiente: true })), ...r.sinBono].sort((a, b) => (a.date + (a.start || "")).localeCompare(b.date + (b.start || "")));
  const estado = (d) => d.club ? "Tarifa fija" : d.sinBono ? "Sin bono" : d.pendiente ? "Pendiente de cobro" : `Cobrado ${fmtD(d.cobro)}${d.met ? ` \xB7 ${d.met}` : ""}`;
  return h("section", { style: { ...card, overflowX: "auto", borderLeft: `6px solid ${p.color}` } },
    h("h2", { className: "axis-display", style: h2s }, "A pagar a ", p.short, " · ", etiquetaPeriodo),
    h("div", { style: { margin: "6px 0 12px", padding: "10px 14px", background: C_SOFT, borderRadius: 8, fontSize: 12 } },
      h("div", { style: { fontWeight: 700, marginBottom: 4, textTransform: "uppercase", letterSpacing: ".05em", fontSize: 11, color: C_MUTED } }, "Cómo se calcula el pago de ", p.short),
      h("ul", { style: { margin: 0, paddingLeft: 18, lineHeight: 1.5 } }, leyendaPago(PAGO_COACH[k]).map((t) => h("li", { key: t, style: { fontWeight: 600 } }, t)), LEYENDA_COMUN.map((t) => h("li", { key: t, style: { color: C_MUTED } }, t)))),
    h("div", { className: "axis-display", style: { fontSize: 34, fontWeight: 700, margin: "4px 0 4px" } }, eur2(r.total)),
    r.total > 0 && h("div", { style: { display: "flex", gap: 18, flexWrap: "wrap", margin: "0 0 12px", fontSize: 13 } },
      h("span", null, "\uD83D\uDCB6 En efectivo: ", h("b", null, eur2(r.efectivo))),
      h("span", null, "\uD83C\uDFE6 Por banco: ", h("b", null, eur2(r.banco))),
      h("span", { style: { color: C_MUTED, fontSize: 12 } }, "Seg\xFAn c\xF3mo pag\xF3 el cliente cada sesi\xF3n en AimHarder.")),
    r.total > 0 && h("div", { style: { display: "flex", gap: 18, flexWrap: "wrap", alignItems: "baseline", margin: "-4px 0 14px", padding: "8px 12px", background: C_SOFT, borderRadius: 10, fontSize: 13 } },
      h("span", null, "Con IVA: ", h("b", { style: { fontSize: 18 } }, eur2(r.totalIva))),
      h("span", null, "💶 En efectivo: ", h("b", null, eur2(r.efectivoIva))),
      h("span", null, "🏦 Por banco: ", h("b", null, eur2(r.bancoIva))),
      h("span", { style: { color: C_MUTED, fontSize: 12 } }, PAGO_COACH[k].factura21 ? "Todo con IVA del 21 %, también fisioterapia y valoración (lo facturan a Axis)." : "Cada sesión con su IVA: 21 % en general; fisioterapia, nutrición y valoración suelta, 0 %.")),
    r.total > 0 && h("div", { style: { margin: "-6px 0 14px", fontSize: 12, color: C_MUTED, display: "grid", gap: 2 } },
      ["banco", "efectivo"].map((canal) => {
        const f = r.factura[canal];
        const con = f[0.21] || 0, sin = Object.entries(f).filter(([t]) => Number(t) === 0).reduce((a, [, v]) => a + v, 0);
        if (con + sin < 0.005) return null;
        return h("div", { key: canal }, h("b", { style: { color: C_INK } }, "Para la factura · ", canal === "banco" ? "por banco" : "en efectivo", ": "),
          "con IVA 21 %: base ", h("b", null, eur2(con)), " + IVA ", eur2(con * 0.21),
          " · exento de IVA: ", h("b", null, eur2(sin)),
          " · total ", h("b", { style: { color: C_INK } }, eur2(con * 1.21 + sin)),
          PAGO_COACH[k].irpf ? h(React.Fragment, null, " · retención IRPF ", Math.round(PAGO_COACH[k].irpf * 100), " %: −", eur2((con + sin) * PAGO_COACH[k].irpf),
            " · a pagar ", h("b", { style: { color: C_INK } }, eur2(con * 1.21 + sin - (con + sin) * PAGO_COACH[k].irpf))) : null);
      })),
    r.mes.length + r.atras.length === 0 ? h("p", { style: { fontSize: 13, color: C_MUTED, margin: 0 } }, "Nada cobrado que pagar en ", etiquetaPeriodo, ".") : h("table", { style: { borderCollapse: "collapse", width: "100%", minWidth: 560 } },
      h("thead", null, h("tr", null, h("th", { style: { ...th, textAlign: "left" } }, "Concepto"), h("th", { style: th }, "Sesiones"), h("th", { style: th }, "Valor sin IVA"), h("th", { style: th }, "Tarifa"), h("th", { style: th }, "A pagar"), h("th", { style: th, title: "A pagar con el IVA de cada sesión: 21 % en general, 0 % en fisioterapia, nutrición y valoración suelta" }, "Con IVA"))),
      h("tbody", null,
        filasGrupo("mes", r.mes, r.totalMes, r.totalMesIva),
        filasGrupo("atras", r.atras, r.totalAtras, r.totalAtrasIva),
        h("tr", null, h("td", { style: { ...tdT, textAlign: "left" } }, "Total a pagar"), h("td", { style: tdT }, fmtN([...r.mes, ...r.atras].reduce((a, l) => a + l.n, 0))), h("td", { style: tdT }), h("td", { style: tdT }), h("td", { style: tdT }, eur2(r.total)), h("td", { style: tdT }, eur2(r.totalIva))))),
    pend.n > 0 && h("div", { style: { marginTop: 14, padding: "10px 14px", border: `1px dashed ${C_LINE}`, borderRadius: 8, fontSize: 12 } },
      h("div", { style: { fontWeight: 700, fontSize: 13 } }, "Pendiente de cobro (no se paga todavía): ", pend.n, " ", pend.n === 1 ? "sesión" : "sesiones", " · ", eur2(pend.pago)),
      h("div", { style: { color: C_MUTED, margin: "2px 0 6px" } }, "Sesiones ya impartidas", periodo === "mes" ? ` hasta ${nombreMes}` : "", " de bonos que el cliente aún no ha pagado. Se pagarán el mes en que se cobren."),
      h("ul", { style: { margin: 0, paddingLeft: 18, lineHeight: 1.5 } }, pendPorCliente.map(([c, xs]) => h("li", { key: c }, h("b", null, c), " · ", xs.length, " ", xs.length === 1 ? "sesión" : "sesiones", " (", xs.map((x) => fmtD(x.date)).join(", "), ") · ", eur2(xs.reduce((a, x) => a + x.pago, 0)))))),
    sinB.length > 0 && h("p", { style: { margin: "10px 0 0", fontSize: 12, color: C_WARN } }, r.sinBono.length, " ", r.sinBono.length === 1 ? "sesión sin bono que la cubra no suma nada" : "sesiones sin bono que las cubra no suman nada", " (revisar cobro): ", sinB.join(", "), "."),
    meses.length > 0 && h("table", { style: { borderCollapse: "collapse", width: "100%", maxWidth: 520, marginTop: 14 } },
      h("thead", null, h("tr", null, h("th", { style: { ...th, textAlign: "left" } }, "Mes de pago"), h("th", { style: th }, "Del mes"), h("th", { style: th }, "Atrasadas"), h("th", { style: th }, "A pagar"))),
      h("tbody", null, meses.map((x) => h("tr", { key: x.m }, h("td", { style: tdL }, monthLabel(x.m)), h("td", { style: td }, eur2(x.mes)), h("td", { style: td }, x.atras ? eur2(x.atras) : "–"), h("td", { style: { ...td, fontWeight: 700 } }, eur2(x.total)))))),
    todas.length > 0 && h("details", { style: { marginTop: 14 } },
      h("summary", { style: { cursor: "pointer", fontSize: 13, fontWeight: 700 } }, "Ver el cálculo sesión a sesión (", todas.length, ")"),
      h("div", { style: { overflowX: "auto", marginTop: 8 } }, h("table", { style: { borderCollapse: "collapse", width: "100%", minWidth: 720 } },
        h("thead", null, h("tr", null, ["Fecha", "Hora", "Tipo", "Cliente / asistentes", "Bono de origen", "Cobro"].map((t) => h("th", { key: t, style: { ...th, textAlign: "left" } }, t)), h("th", { style: th }, "Valor sin IVA"), h("th", { style: th }, "A pagar"))),
        h("tbody", null, todas.map((d, i) => h("tr", { key: i, style: { background: d.sinBono ? "#FEF3E7" : d.pendiente ? C_SOFT : d.atras ? "#EEF4FB" : void 0, color: d.pendiente ? C_MUTED : void 0 } }, h("td", { style: tdL }, fmtD(d.date)), h("td", { style: tdL }, d.start || "–"), h("td", { style: tdL }, d.tipo), h("td", { style: tdL }, d.quien), h("td", { style: { ...tdL, color: d.sinBono ? C_WARN : void 0 } }, d.origen), h("td", { style: { ...tdL, color: d.sinBono ? C_WARN : void 0 } }, estado(d)), h("td", { style: td }, d.base == null ? "–" : eur2(d.base)), h("td", { style: { ...td, fontWeight: 700 } }, d.pendiente || d.sinBono ? "–" : eur2(d.pago))))))),
      h("p", { style: { margin: "6px 0 0", fontSize: 11, color: C_MUTED } }, "Azul: sesión de un mes anterior que se paga ahora porque se ha cobrado ahora. Gris: pendiente de cobro, aún no se paga. Naranja: sin bono que la cubra.")));
}
function ValorEquipo({ valor, P, etiquetaPeriodo }) {
  const ks = sortPeople(Object.keys(valor).filter((k) => valor[k].n || valor[k].cedidas.n));
  if (!ks.length) return null;
  const tot = (f) => ks.reduce((a, k) => a + f(valor[k]), 0);
  const cell = (n, v, color) => n ? /* @__PURE__ */ React.createElement("span", { style: { color } }, n, " · ", eur0(v)) : "–";
  const tdT = { ...td, fontWeight: 700, borderTop: `2px solid ${C_INK}` };
  return /* @__PURE__ */ React.createElement("section", { style: { ...card, overflowX: "auto" } }, /* @__PURE__ */ React.createElement("h2", { className: "axis-display", style: h2s }, "Valor de las sesiones impartidas"), /* @__PURE__ */ React.createElement("p", { style: { margin: "0 0 10px", fontSize: 12, color: C_MUTED } }, "Sesiones de entrenamiento personal, fisioterapia, Performance Group, valoración inicial y nutrición de ", etiquetaPeriodo, " (The Axis Club no cuenta). Cada sesión vale lo que pagó el cliente por su bono entre sus sesiones (PVP con IVA) y cuenta para quien la imparte, aunque el bono lo vendiera otro entrenador. Los bonos registrados con la cuenta del centro no cuentan como «de otro»."), /* @__PURE__ */ React.createElement("table", { style: { borderCollapse: "collapse", width: "100%", minWidth: 640 } }, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("th", { style: { ...th, textAlign: "left" } }, "Persona"), /* @__PURE__ */ React.createElement("th", { style: th }, "Sesiones"), /* @__PURE__ */ React.createElement("th", { style: th }, "Valor impartido"), /* @__PURE__ */ React.createElement("th", { style: th, title: "Sesiones que imparte de bonos que vendió otra persona" }, "De bonos de otros"), /* @__PURE__ */ React.createElement("th", { style: th, title: "Sesiones de bonos que vendió esta persona y que impartió otra" }, "Sus bonos, dados por otros"), /* @__PURE__ */ React.createElement("th", { style: th, title: "Sesiones sin un bono o sesión pagada que las cubra" }, "Sin bono"))), /* @__PURE__ */ React.createElement("tbody", null, ks.map((k) => {
    const v = valor[k], p = P(k);
    return /* @__PURE__ */ React.createElement("tr", { key: k }, /* @__PURE__ */ React.createElement("td", { style: { ...td, textAlign: "left", fontWeight: 700 } }, /* @__PURE__ */ React.createElement("span", { style: { display: "inline-flex", alignItems: "center", gap: 6 } }, /* @__PURE__ */ React.createElement(Swatch, { color: p.color }), p.name)), /* @__PURE__ */ React.createElement("td", { style: td }, v.n || "–"), /* @__PURE__ */ React.createElement("td", { style: { ...td, fontWeight: 700 } }, v.n ? eur0(v.value) : "–"), /* @__PURE__ */ React.createElement("td", { style: td }, cell(v.deOtros.n, v.deOtros.value)), /* @__PURE__ */ React.createElement("td", { style: td }, cell(v.cedidas.n, v.cedidas.value, C_MUTED)), /* @__PURE__ */ React.createElement("td", { style: { ...td, color: v.sinBono.n ? C_WARN : void 0, fontWeight: v.sinBono.n ? 700 : 400 } }, v.sinBono.n || "–"));
  }), /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", { style: { ...tdT, textAlign: "left" } }, "Total"), /* @__PURE__ */ React.createElement("td", { style: tdT }, tot((v) => v.n)), /* @__PURE__ */ React.createElement("td", { style: tdT }, eur0(tot((v) => v.value))), /* @__PURE__ */ React.createElement("td", { style: tdT }, tot((v) => v.deOtros.n) || "–"), /* @__PURE__ */ React.createElement("td", { style: tdT }), /* @__PURE__ */ React.createElement("td", { style: { ...tdT, color: tot((v) => v.sinBono.n) ? C_WARN : void 0 } }, tot((v) => v.sinBono.n) || "–")))));
}
function DetalleSesiones({ rows, k, P }) {
  const mine = rows.filter((r) => r.coach === k || r.seller === k).sort((a, b) => (a.date + (a.start || "")).localeCompare(b.date + (b.start || "")));
  if (!mine.length) return null;
  const fmtD = (d) => d.slice(8, 10) + "/" + d.slice(5, 7);
  const tdD = { ...td, textAlign: "left" };
  return /* @__PURE__ */ React.createElement("details", { style: { marginTop: 14 } }, /* @__PURE__ */ React.createElement("summary", { style: { cursor: "pointer", fontSize: 13, fontWeight: 700 } }, "Ver sesiones una a una (", mine.length, ")"), /* @__PURE__ */ React.createElement("div", { style: { overflowX: "auto", marginTop: 8 } }, /* @__PURE__ */ React.createElement("table", { style: { borderCollapse: "collapse", width: "100%", minWidth: 640 } }, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, ["Fecha", "Hora", "Cliente", "Tipo", "Bono de origen", "Vendió", "Impartió"].map((h) => /* @__PURE__ */ React.createElement("th", { key: h, style: { ...th, textAlign: "left" } }, h)), /* @__PURE__ */ React.createElement("th", { style: th }, "Valor"))), /* @__PURE__ */ React.createElement("tbody", null, mine.map((r, i) => {
    const otro = !r.sinBono && r.seller && r.seller !== r.coach;
    const rareFisio = r.tipo === "Fisioterapia" && !["erik", "marti"].includes(r.coach);
    const bg = r.sinBono ? "#FEF3E7" : otro || rareFisio ? "#EEF4FB" : void 0;
    return /* @__PURE__ */ React.createElement("tr", { key: r.sid + "|" + r.client + "|" + i, style: { background: bg } }, /* @__PURE__ */ React.createElement("td", { style: tdD }, fmtD(r.date)), /* @__PURE__ */ React.createElement("td", { style: tdD }, r.start || "–"), /* @__PURE__ */ React.createElement("td", { style: tdD }, r.client), /* @__PURE__ */ React.createElement("td", { style: { ...tdD, fontWeight: rareFisio ? 700 : 400 } }, r.tipo === "Entrenamiento personal" ? "EP" : r.tipo), /* @__PURE__ */ React.createElement("td", { style: { ...tdD, color: r.sinBono ? C_WARN : void 0 } }, r.origen), /* @__PURE__ */ React.createElement("td", { style: tdD }, r.seller ? P(r.seller).short : "–"), /* @__PURE__ */ React.createElement("td", { style: tdD }, P(r.coach).short), /* @__PURE__ */ React.createElement("td", { style: td }, r.value ? eur0(r.value) : "–"));
  }))), /* @__PURE__ */ React.createElement("p", { style: { margin: "6px 0 0", fontSize: 11, color: C_MUTED } }, "Azul: sesión de un bono vendido por otra persona, o fisioterapia dada por alguien que no es fisio. Naranja: sin bono que la cubra.")));
}
function ValorPersona({ v, p, P, etiquetaPeriodo, rows, k }) {
  if (!v || !(v.n || v.cedidas.n)) return null;
  const origenes = Object.values(v.origenes).sort((a, b) => b.n - a.n);
  const lista = (por, verbo) => Object.entries(por).sort((a, b) => b[1].n - a[1].n).map(([k, x]) => /* @__PURE__ */ React.createElement("li", { key: k, style: { margin: "2px 0" } }, /* @__PURE__ */ React.createElement("b", null, x.n), " ", x.n === 1 ? "sesión" : "sesiones", " ", verbo, " ", /* @__PURE__ */ React.createElement("b", null, P(k).short), " · ", eur0(x.value)));
  const sinBono = Object.entries(v.sinBono.clientes).sort((a, b) => b[1] - a[1]);
  const tdT = { ...td, fontWeight: 700, borderTop: `2px solid ${C_INK}` };
  return /* @__PURE__ */ React.createElement("section", { style: { ...card, overflowX: "auto", borderLeft: `6px solid ${p.color}` } }, /* @__PURE__ */ React.createElement("h2", { className: "axis-display", style: h2s }, "Valor de las sesiones impartidas"), /* @__PURE__ */ React.createElement("p", { style: { margin: "0 0 10px", fontSize: 12, color: C_MUTED } }, "Sesiones de entrenamiento personal, fisioterapia, Performance Group, valoración inicial y nutrición de ", etiquetaPeriodo, " (The Axis Club no cuenta), según el bono del que sale cada sesión (PVP con IVA). Cuenta para quien la imparte."), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 28, flexWrap: "wrap", margin: "6px 0 14px" } }, [["Valor impartido", eur0(v.value), v.n ? `${v.n} sesiones · ${eur0(v.n - v.sinBono.n ? v.value / (v.n - v.sinBono.n) : 0)} de media` : null], ["De bonos de otros", v.deOtros.n ? eur0(v.deOtros.value) : "–", v.deOtros.n ? `${v.deOtros.n} sesiones` : null], ["Sus bonos, dados por otros", v.cedidas.n ? eur0(v.cedidas.value) : "–", v.cedidas.n ? `${v.cedidas.n} sesiones` : null], ["Sin bono", v.sinBono.n || "–", v.sinBono.n ? "revisar cobro" : null]].map(([l, val, sub]) => /* @__PURE__ */ React.createElement("div", { key: l }, /* @__PURE__ */ React.createElement("div", { style: { fontSize: 12, color: C_MUTED } }, l), /* @__PURE__ */ React.createElement("div", { className: "axis-display", style: { fontSize: 26, fontWeight: 700, color: l === "Sin bono" && v.sinBono.n ? C_WARN : C_INK } }, val), sub && /* @__PURE__ */ React.createElement("div", { style: { fontSize: 11, color: C_MUTED } }, sub)))), origenes.length > 0 && /* @__PURE__ */ React.createElement("table", { style: { borderCollapse: "collapse", width: "100%", maxWidth: 640 } }, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("th", { style: { ...th, textAlign: "left" } }, "Bono de origen"), /* @__PURE__ */ React.createElement("th", { style: th }, "Sesiones"), /* @__PURE__ */ React.createElement("th", { style: th }, "€ / sesión"), /* @__PURE__ */ React.createElement("th", { style: th }, "Importe"))), /* @__PURE__ */ React.createElement("tbody", null, origenes.map((o) => /* @__PURE__ */ React.createElement("tr", { key: o.origen }, /* @__PURE__ */ React.createElement("td", { style: { ...td, textAlign: "left" } }, o.origen), /* @__PURE__ */ React.createElement("td", { style: { ...td, fontWeight: 700 } }, o.n), /* @__PURE__ */ React.createElement("td", { style: td }, (o.value / o.n).toLocaleString("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 2 })), /* @__PURE__ */ React.createElement("td", { style: td }, eur0(o.value)))), v.sinBono.n > 0 && /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", { style: { ...td, textAlign: "left", color: C_WARN } }, "Sin bono que la cubra"), /* @__PURE__ */ React.createElement("td", { style: { ...td, fontWeight: 700, color: C_WARN } }, v.sinBono.n), /* @__PURE__ */ React.createElement("td", { style: td }, "–"), /* @__PURE__ */ React.createElement("td", { style: td }, "–")), /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", { style: { ...tdT, textAlign: "left" } }, "Total"), /* @__PURE__ */ React.createElement("td", { style: tdT }, v.n), /* @__PURE__ */ React.createElement("td", { style: tdT }), /* @__PURE__ */ React.createElement("td", { style: tdT }, eur0(v.value))))), (v.deOtros.n > 0 || v.cedidas.n > 0 || sinBono.length > 0) && /* @__PURE__ */ React.createElement("div", { style: { display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", marginTop: 14, fontSize: 13 } }, v.deOtros.n > 0 && /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("div", { style: { fontSize: 11, fontWeight: 700, color: C_MUTED, textTransform: "uppercase", letterSpacing: ".05em" } }, "Clientes de otros que ha entrenado"), /* @__PURE__ */ React.createElement("ul", { style: { margin: "4px 0 0", paddingLeft: 18 } }, lista(v.deOtros.por, "de bonos vendidos por"))), v.cedidas.n > 0 && /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("div", { style: { fontSize: 11, fontWeight: 700, color: C_MUTED, textTransform: "uppercase", letterSpacing: ".05em" } }, "Sus bonos que ha dado otro"), /* @__PURE__ */ React.createElement("ul", { style: { margin: "4px 0 0", paddingLeft: 18 } }, lista(v.cedidas.por, "impartidas por"))), sinBono.length > 0 && /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("div", { style: { fontSize: 11, fontWeight: 700, color: C_WARN, textTransform: "uppercase", letterSpacing: ".05em" } }, "Sesiones sin bono (revisar)"), /* @__PURE__ */ React.createElement("ul", { style: { margin: "4px 0 0", paddingLeft: 18 } }, sinBono.map(([c, n]) => /* @__PURE__ */ React.createElement("li", { key: c, style: { margin: "2px 0" } }, c, " · ", n, " ", n === 1 ? "sesión" : "sesiones"))))), rows && /* @__PURE__ */ React.createElement(DetalleSesiones, { rows, k, P }), v.pendientes > 0 && /* @__PURE__ */ React.createElement("p", { style: { margin: "10px 0 0", fontSize: 12, color: C_MUTED } }, v.pendientes, " de estas sesiones salen de bonos que todavía constan como pendientes de cobro."));
}
function PersonasTab({ payments, sessions, coaches, nowMin }) {
  const hoy = todayISO();
  const [periodo, setPeriodo] = useState("mes");
  const [month, setMonth] = useState(hoy.slice(0, 7));
  const [year, setYear] = useState(Number(hoy.slice(0, 4)));
  const [estado, setEstado] = useState("fin");
  const [forma, setForma] = useState("todas");
  const [sel, setSel] = useState("__equipo__");
  const people = useMemo(() => buildPeople(coaches), [coaches]);
  const prefix = periodo === "mes" ? month : String(year);
  const etiquetaPeriodo = periodo === "mes" ? monthLabel(month) : `Año ${year}`;
  const stats = useMemo(() => {
    const per = {};
    const get = (k) => per[k] = per[k] || { ventas: {}, nVentas: 0, importe: 0, sesVendidas: 0, tipos: {}, nSes: 0, nProg: 0, min: 0, asist: 0, clientes: /* @__PURE__ */ new Set() };
    for (const p of payments) {
      if (!(p.d || "").startsWith(prefix)) continue;
      if (estado !== "todos" && p.st !== estado) continue;
      if (forma !== "todas" && p.met !== forma) continue;
      const k = personKeyOfPayment(p);
      const pr = productOf(p.co, p.cat);
      const st = get(k);
      const key = pr.familia + "|" + pr.nombre;
      const v = st.ventas[key] = st.ventas[key] || { familia: pr.familia, nombre: pr.nombre, n: 0, importe: 0, sesiones: 0, sesionesConocidas: true };
      v.n += 1;
      v.importe += p.amt || 0;
      if (pr.sesiones != null) v.sesiones += pr.sesiones;
      else v.sesionesConocidas = false;
      st.nVentas += 1;
      st.importe += p.amt || 0;
      if (pr.sesiones != null) st.sesVendidas += pr.sesiones;
    }
    for (const s of sessions) {
      if (!(s.date || "").startsWith(prefix)) continue;
      const k = personKeyOfSession(s, coaches);
      const st = get(k);
      const tipo = sessionTypeOf(s.title);
      const fmt = formatOf(s, tipo);
      const dur = minutesOf(s);
      const done = isDone(s, hoy, nowMin);
      const t = st.tipos[tipo] = st.tipos[tipo] || { tipo, n: 0, prog: 0, min: 0, asist: 0, filas: {} };
      const fk = fmt + "|" + dur;
      const f = t.filas[fk] = t.filas[fk] || { formato: fmt, dur, n: 0, prog: 0, asist: 0, plazas: 0 };
      const asist = Math.max(0, s.booked || 0);
      if (done) {
        f.n += 1;
        f.asist += asist;
        if (typeof s.capacity === "number" && TIPOS_GRUPALES.includes(tipo)) f.plazas += s.capacity;
        t.n += 1;
        t.min += dur;
        t.asist += asist;
        st.nSes += 1;
        st.min += dur;
        st.asist += asist;
        String(s.client || "").split(",").map((x) => x.trim()).filter(Boolean).forEach((c) => st.clientes.add(c));
      } else {
        f.prog += 1;
        t.prog += 1;
        st.nProg += 1;
      }
    }
    return per;
  }, [payments, sessions, coaches, prefix, estado, forma, nowMin]);
  const ledger = useMemo(() => buildSessionLedger(payments, sessions, coaches, hoy, nowMin), [payments, sessions, coaches, nowMin]);
  const valor = useMemo(() => valorPorPersona(ledger, prefix), [ledger, prefix]);
  const ledgerPago = ledger;
  const keys = sortPeople(Object.keys(stats).filter((k) => stats[k].nVentas || stats[k].nSes || stats[k].nProg));
  const P = (k) => people.get(k) || { key: k, name: CREATOR_LABELS[k] || k, short: CREATOR_LABELS[k] || k, color: "#6B7280" };
  const horas = (min) => (min / 60).toLocaleString("es-ES", { maximumFractionDigits: 1 }) + " h";
  const totalImporte = keys.reduce((a, k) => a + stats[k].importe, 0);
  const maxImp = Math.max(1, ...keys.map((k) => stats[k].importe));
  const maxSes = Math.max(1, ...keys.map((k) => stats[k].nSes));
  const prodRows = {}, tipoRows = {};
  for (const k of keys) {
    for (const v of Object.values(stats[k].ventas)) {
      const r = prodRows[v.familia + "|" + v.nombre] = prodRows[v.familia + "|" + v.nombre] || { familia: v.familia, nombre: v.nombre, por: {}, n: 0 };
      r.por[k] = (r.por[k] || 0) + v.n;
      r.n += v.n;
    }
    for (const t of Object.values(stats[k].tipos)) {
      const r = tipoRows[t.tipo] = tipoRows[t.tipo] || { tipo: t.tipo, por: {}, n: 0 };
      r.por[k] = (r.por[k] || 0) + t.n;
      r.n += t.n;
    }
  }
  const famRank = (f) => FAMILIAS.indexOf(f) < 0 ? 99 : FAMILIAS.indexOf(f);
  const prodList = Object.values(prodRows).sort((a, b) => famRank(a.familia) - famRank(b.familia) || b.n - a.n);
  const tipoList = Object.values(tipoRows).filter((r) => r.n > 0).sort((a, b) => b.n - a.n);
  const ventasKeys = keys.filter((k) => stats[k].nVentas);
  const sesKeys = keys.filter((k) => stats[k].nSes);
  const PersonHead = ({ k }) => /* @__PURE__ */ React.createElement("th", { style: { ...th, textAlign: "center" } }, /* @__PURE__ */ React.createElement("span", { style: { display: "inline-flex", alignItems: "center", gap: 5, fontWeight: 700, color: C_INK } }, /* @__PURE__ */ React.createElement(Swatch, { color: P(k).color }), P(k).short));
  return /* @__PURE__ */ React.createElement("div", { style: { padding: "0 22px 30px", display: "grid", gap: 18 } }, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", paddingTop: 14 } }, /* @__PURE__ */ React.createElement(Seg, { value: periodo, onChange: setPeriodo, options: [["mes", "Mes"], ["anio", "Año"]] }), periodo === "mes" ? /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("button", { className: "axis-btn ghost", onClick: () => setMonth(shiftMonth(month, -1)), "aria-label": "Mes anterior" }, "←"), /* @__PURE__ */ React.createElement("input", { type: "month", className: "axis-input", style: { width: 160 }, value: month, onChange: (e) => e.target.value && setMonth(e.target.value) }), /* @__PURE__ */ React.createElement("button", { className: "axis-btn ghost", onClick: () => setMonth(shiftMonth(month, 1)), "aria-label": "Mes siguiente" }, "→")) : /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("button", { className: "axis-btn ghost", onClick: () => setYear(year - 1), "aria-label": "Año anterior" }, "←"), /* @__PURE__ */ React.createElement("span", { className: "axis-display", style: { fontSize: 22, fontWeight: 700 } }, year), /* @__PURE__ */ React.createElement("button", { className: "axis-btn ghost", onClick: () => setYear(year + 1), "aria-label": "Año siguiente" }, "→")), /* @__PURE__ */ React.createElement("span", { style: { marginLeft: 12, fontSize: 13, color: C_MUTED } }, "Ventas:"), /* @__PURE__ */ React.createElement(Seg, { value: estado, onChange: setEstado, options: [["fin", "Cobradas"], ["pen", "Pendientes"], ["todos", "Todas"]] }), /* @__PURE__ */ React.createElement("span", { style: { marginLeft: 12, fontSize: 13, color: C_MUTED } }, "Forma de pago:"), /* @__PURE__ */ React.createElement(Seg, { value: forma, onChange: setForma, options: [["todas", "Todas"], ["efectivo", "Efectivo"], ["tarjeta", "Tarjeta"], ["transferencia", "Transferencia"], ["domiciliado", "Domiciliado"]] })), forma !== "todas" && (!payments.some((p) => p.met) || estado !== "fin") && /* @__PURE__ */ React.createElement("p", { style: { margin: 0, fontSize: 12, color: C_WARN } }, !payments.some((p) => p.met) ? "Pulsa «Sincronizar ahora» para cargar la forma de pago de cada cobro." : "Los pagos pendientes aún no tienen forma de pago: con este filtro solo se cuentan los cobrados."), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 6, flexWrap: "wrap" }, role: "tablist", "aria-label": "Persona" }, ["__equipo__", ...keys].map((k) => {
    const on = sel === k;
    const p = k === "__equipo__" ? { short: "Todo el equipo", color: C_INK } : P(k);
    return /* @__PURE__ */ React.createElement(
      "button",
      {
        key: k,
        role: "tab",
        "aria-selected": on,
        className: "axis-btn ghost",
        onClick: () => setSel(k),
        style: { padding: "6px 12px", display: "inline-flex", alignItems: "center", gap: 6, borderColor: on ? C_INK : "#C9D2CD", background: on ? C_INK : "#fff", color: on ? "#fff" : C_INK }
      },
      k !== "__equipo__" && /* @__PURE__ */ React.createElement(Swatch, { color: p.color }),
      p.short
    );
  })), keys.length === 0 && /* @__PURE__ */ React.createElement("div", { style: { ...card, border: "1px dashed #C9D2CD", textAlign: "center", color: C_MUTED, padding: 40 } }, "No hay ventas ni sesiones en ", etiquetaPeriodo, ". Pulsa «Sincronizar ahora» en la pestaña Sesiones si acabas de abrir el panel."), keys.length > 0 && sel === "__equipo__" && /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("section", { style: { ...card, overflowX: "auto" } }, /* @__PURE__ */ React.createElement("h2", { className: "axis-display", style: h2s }, "Resumen del equipo · ", etiquetaPeriodo), /* @__PURE__ */ React.createElement("p", { style: { margin: "0 0 10px", fontSize: 12, color: C_MUTED } }, "Pulsa una persona para ver su detalle completo."), /* @__PURE__ */ React.createElement("table", { style: { borderCollapse: "collapse", width: "100%", minWidth: 760 } }, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("th", { style: { ...th, textAlign: "left" } }, "Persona"), /* @__PURE__ */ React.createElement("th", { style: { ...th, textAlign: "left", width: "22%" } }, "Facturado"), /* @__PURE__ */ React.createElement("th", { style: th }, "Ventas"), /* @__PURE__ */ React.createElement("th", { style: th }, "Sesiones vendidas"), /* @__PURE__ */ React.createElement("th", { style: { ...th, textAlign: "left", width: "18%" } }, "Sesiones impartidas"), /* @__PURE__ */ React.createElement("th", { style: th }, "Horas"), /* @__PURE__ */ React.createElement("th", { style: th }, "Asistencias"), /* @__PURE__ */ React.createElement("th", { style: th }, "Programadas"))), /* @__PURE__ */ React.createElement("tbody", null, keys.map((k) => {
    const s = stats[k], p = P(k);
    return /* @__PURE__ */ React.createElement("tr", { key: k, style: { cursor: "pointer" }, onClick: () => setSel(k) }, /* @__PURE__ */ React.createElement("td", { style: { ...td, textAlign: "left", fontWeight: 700 } }, /* @__PURE__ */ React.createElement("span", { style: { display: "inline-flex", alignItems: "center", gap: 6 } }, /* @__PURE__ */ React.createElement(Swatch, { color: p.color }), p.name)), /* @__PURE__ */ React.createElement("td", { style: { ...td, textAlign: "left" } }, /* @__PURE__ */ React.createElement("div", { style: { display: "grid", gridTemplateColumns: "1fr 82px", gap: 8, alignItems: "center" } }, /* @__PURE__ */ React.createElement("div", { style: { background: C_SOFT, borderRadius: 999, height: 10 } }, /* @__PURE__ */ React.createElement("div", { style: { width: s.importe / maxImp * 100 + "%", height: "100%", background: `linear-gradient(90deg, ${p.color}b8, ${p.color})`, borderRadius: 999, minWidth: s.importe ? 3 : 0 } })), /* @__PURE__ */ React.createElement("b", { style: { textAlign: "right" } }, eur0(s.importe)))), /* @__PURE__ */ React.createElement("td", { style: td }, s.nVentas || "–"), /* @__PURE__ */ React.createElement("td", { style: td }, s.sesVendidas || "–"), /* @__PURE__ */ React.createElement("td", { style: { ...td, textAlign: "left" } }, /* @__PURE__ */ React.createElement("div", { style: { display: "grid", gridTemplateColumns: "1fr 34px", gap: 8, alignItems: "center" } }, /* @__PURE__ */ React.createElement("div", { style: { background: C_SOFT, borderRadius: 999, height: 10 } }, /* @__PURE__ */ React.createElement("div", { style: { width: s.nSes / maxSes * 100 + "%", height: "100%", background: `linear-gradient(90deg, ${p.color}b8, ${p.color})`, borderRadius: 999, minWidth: s.nSes ? 3 : 0 } })), /* @__PURE__ */ React.createElement("b", { style: { textAlign: "right" } }, s.nSes || "–"))), /* @__PURE__ */ React.createElement("td", { style: td }, s.min ? horas(s.min) : "–"), /* @__PURE__ */ React.createElement("td", { style: td }, s.asist || "–"), /* @__PURE__ */ React.createElement("td", { style: { ...td, color: C_MUTED } }, s.nProg || "–"));
  }), /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", { style: { ...td, textAlign: "left", fontWeight: 700, borderTop: `2px solid ${C_INK}` } }, "Total"), /* @__PURE__ */ React.createElement("td", { style: { ...td, textAlign: "left", fontWeight: 800, borderTop: `2px solid ${C_INK}` } }, eur0(totalImporte)), ["nVentas", "sesVendidas", "nSes"].map((f) => /* @__PURE__ */ React.createElement("td", { key: f, style: { ...td, fontWeight: 700, borderTop: `2px solid ${C_INK}`, textAlign: f === "nSes" ? "left" : "right" } }, keys.reduce((a, k) => a + stats[k][f], 0))), /* @__PURE__ */ React.createElement("td", { style: { ...td, fontWeight: 700, borderTop: `2px solid ${C_INK}` } }, horas(keys.reduce((a, k) => a + stats[k].min, 0))), /* @__PURE__ */ React.createElement("td", { style: { ...td, fontWeight: 700, borderTop: `2px solid ${C_INK}` } }, keys.reduce((a, k) => a + stats[k].asist, 0)), /* @__PURE__ */ React.createElement("td", { style: { ...td, fontWeight: 700, borderTop: `2px solid ${C_INK}`, color: C_MUTED } }, keys.reduce((a, k) => a + stats[k].nProg, 0)))))), prodList.length > 0 && /* @__PURE__ */ React.createElement("section", { style: { ...card, overflowX: "auto" } }, /* @__PURE__ */ React.createElement("h2", { className: "axis-display", style: h2s }, "Productos vendidos por persona"), /* @__PURE__ */ React.createElement("p", { style: { margin: "0 0 10px", fontSize: 12, color: C_MUTED } }, "Número de ventas de cada producto (", estado === "fin" ? "cobradas" : estado === "pen" ? "pendientes" : "cobradas y pendientes", ")."), /* @__PURE__ */ React.createElement("table", { style: { borderCollapse: "collapse", width: "100%", minWidth: 520 } }, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("th", { style: { ...th, textAlign: "left" } }, "Producto"), ventasKeys.map((k) => /* @__PURE__ */ React.createElement(PersonHead, { key: k, k })), /* @__PURE__ */ React.createElement("th", { style: th }, "Total"))), /* @__PURE__ */ React.createElement("tbody", null, prodList.map((r, i) => /* @__PURE__ */ React.createElement(React.Fragment, { key: r.familia + r.nombre }, (i === 0 || prodList[i - 1].familia !== r.familia) && /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", { colSpan: ventasKeys.length + 2, style: { padding: "10px 10px 4px", fontSize: 11, fontWeight: 700, color: C_MUTED, textTransform: "uppercase", letterSpacing: ".05em" } }, r.familia)), /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", { style: { ...td, textAlign: "left", fontWeight: 600 } }, r.nombre), ventasKeys.map((k) => /* @__PURE__ */ React.createElement("td", { key: k, style: { ...td, textAlign: "center", color: r.por[k] ? C_INK : "#C4CDC8" } }, r.por[k] || "–")), /* @__PURE__ */ React.createElement("td", { style: { ...td, fontWeight: 700 } }, r.n))))))), tipoList.length > 0 && /* @__PURE__ */ React.createElement("section", { style: { ...card, overflowX: "auto" } }, /* @__PURE__ */ React.createElement("h2", { className: "axis-display", style: h2s }, "Sesiones impartidas por persona"), /* @__PURE__ */ React.createElement("p", { style: { margin: "0 0 10px", fontSize: 12, color: C_MUTED } }, "Sesiones del calendario ya realizadas, por tipo. El detalle de formato (1 a 1, 2 a 1, grupo) y duración está en la ficha de cada persona."), /* @__PURE__ */ React.createElement("table", { style: { borderCollapse: "collapse", width: "100%", minWidth: 520 } }, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("th", { style: { ...th, textAlign: "left" } }, "Tipo de sesión"), sesKeys.map((k) => /* @__PURE__ */ React.createElement(PersonHead, { key: k, k })), /* @__PURE__ */ React.createElement("th", { style: th }, "Total"))), /* @__PURE__ */ React.createElement("tbody", null, tipoList.map((r) => /* @__PURE__ */ React.createElement("tr", { key: r.tipo }, /* @__PURE__ */ React.createElement("td", { style: { ...td, textAlign: "left", fontWeight: 600 } }, r.tipo), sesKeys.map((k) => /* @__PURE__ */ React.createElement("td", { key: k, style: { ...td, textAlign: "center", color: r.por[k] ? C_INK : "#C4CDC8" } }, r.por[k] || "–")), /* @__PURE__ */ React.createElement("td", { style: { ...td, fontWeight: 700 } }, r.n))))))), sel === "__equipo__" && /* @__PURE__ */ React.createElement(ValorEquipo, { valor, P, etiquetaPeriodo }), sel !== "__equipo__" && stats[sel] && (() => {
    const s = stats[sel], p = P(sel);
    const ventas = Object.values(s.ventas).sort((a, b) => famRank(a.familia) - famRank(b.familia) || b.importe - a.importe);
    const tipos = Object.values(s.tipos).sort((a, b) => b.n - a.n || b.prog - a.prog);
    const familias = [...new Set(ventas.map((v) => v.familia))];
    const kpi = (label, value, sub) => /* @__PURE__ */ React.createElement("div", { style: { minWidth: 110 } }, /* @__PURE__ */ React.createElement("div", { style: { fontSize: 12, color: C_MUTED } }, label), /* @__PURE__ */ React.createElement("div", { className: "axis-display", style: { fontSize: 28, fontWeight: 700, lineHeight: 1.1 } }, value), sub && /* @__PURE__ */ React.createElement("div", { style: { fontSize: 12, color: C_MUTED } }, sub));
    return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("section", { style: { ...card, borderLeft: `6px solid ${p.color}` } }, /* @__PURE__ */ React.createElement("h2", { className: "axis-display", style: h2s }, p.name, " · ", etiquetaPeriodo), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 28, flexWrap: "wrap", marginTop: 10 } }, kpi("Facturado", eur0(s.importe), totalImporte ? `${pct0(s.importe / totalImporte)} del equipo` : null), kpi("Ventas", s.nVentas, s.nVentas ? `ticket medio ${eur0(s.importe / s.nVentas)}` : null), kpi("Sesiones vendidas", s.sesVendidas || "–", "incluidas en lo vendido"), kpi("Sesiones impartidas", s.nSes, s.nProg ? `+ ${s.nProg} programadas` : null), kpi("Horas", s.min ? horas(s.min) : "–"), kpi("Clientes distintos", s.clientes.size || "–", s.asist ? `${s.asist} asistencias` : null))), /* @__PURE__ */ React.createElement("div", { style: { display: "grid", gap: 18, gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))", alignItems: "start" } }, /* @__PURE__ */ React.createElement("section", { style: { ...card, overflowX: "auto" } }, /* @__PURE__ */ React.createElement("h2", { className: "axis-display", style: h2s }, "Productos vendidos"), /* @__PURE__ */ React.createElement("p", { style: { margin: "0 0 10px", fontSize: 12, color: C_MUTED } }, "Según «Creado por» en AimHarder · ", estado === "fin" ? "cobradas" : estado === "pen" ? "pendientes" : "cobradas y pendientes"), ventas.length === 0 ? /* @__PURE__ */ React.createElement("p", { style: { fontSize: 13, color: C_MUTED, margin: 0 } }, "Sin ventas en ", etiquetaPeriodo, ".") : /* @__PURE__ */ React.createElement("table", { style: { borderCollapse: "collapse", width: "100%" } }, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("th", { style: { ...th, textAlign: "left" } }, "Producto"), /* @__PURE__ */ React.createElement("th", { style: th }, "Ventas"), /* @__PURE__ */ React.createElement("th", { style: th }, "Sesiones"), /* @__PURE__ */ React.createElement("th", { style: th }, "Importe"))), /* @__PURE__ */ React.createElement("tbody", null, familias.map((fam) => {
      const vs = ventas.filter((v) => v.familia === fam);
      const sub = vs.reduce((a, v) => ({ n: a.n + v.n, imp: a.imp + v.importe, ses: a.ses + v.sesiones }), { n: 0, imp: 0, ses: 0 });
      return /* @__PURE__ */ React.createElement(React.Fragment, { key: fam }, /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", { style: { padding: "10px 10px 4px", fontSize: 11, fontWeight: 700, color: C_MUTED, textTransform: "uppercase", letterSpacing: ".05em" } }, fam), /* @__PURE__ */ React.createElement("td", { style: { padding: "10px 10px 4px", fontSize: 11, fontWeight: 700, color: C_MUTED, textAlign: "right" } }, sub.n), /* @__PURE__ */ React.createElement("td", { style: { padding: "10px 10px 4px", fontSize: 11, fontWeight: 700, color: C_MUTED, textAlign: "right" } }, sub.ses || ""), /* @__PURE__ */ React.createElement("td", { style: { padding: "10px 10px 4px", fontSize: 11, fontWeight: 700, color: C_MUTED, textAlign: "right" } }, eur0(sub.imp))), vs.map((v) => /* @__PURE__ */ React.createElement("tr", { key: v.nombre }, /* @__PURE__ */ React.createElement("td", { style: { ...td, textAlign: "left", paddingLeft: 18 } }, v.nombre), /* @__PURE__ */ React.createElement("td", { style: { ...td, fontWeight: 700 } }, v.n), /* @__PURE__ */ React.createElement("td", { style: td }, v.sesionesConocidas && v.sesiones ? v.sesiones : "–"), /* @__PURE__ */ React.createElement("td", { style: td }, eur0(v.importe)))));
    }), /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", { style: { ...td, textAlign: "left", fontWeight: 700, borderTop: `2px solid ${C_INK}` } }, "Total"), /* @__PURE__ */ React.createElement("td", { style: { ...td, fontWeight: 700, borderTop: `2px solid ${C_INK}` } }, s.nVentas), /* @__PURE__ */ React.createElement("td", { style: { ...td, fontWeight: 700, borderTop: `2px solid ${C_INK}` } }, s.sesVendidas || "–"), /* @__PURE__ */ React.createElement("td", { style: { ...td, fontWeight: 800, borderTop: `2px solid ${C_INK}` } }, eur0(s.importe)))))), /* @__PURE__ */ React.createElement("section", { style: { ...card, overflowX: "auto" } }, /* @__PURE__ */ React.createElement("h2", { className: "axis-display", style: h2s }, "Sesiones impartidas"), /* @__PURE__ */ React.createElement("p", { style: { margin: "0 0 10px", fontSize: 12, color: C_MUTED } }, "Del calendario de AimHarder · por tipo, formato y duración"), tipos.length === 0 ? /* @__PURE__ */ React.createElement("p", { style: { fontSize: 13, color: C_MUTED, margin: 0 } }, "Sin sesiones en ", etiquetaPeriodo, ".") : /* @__PURE__ */ React.createElement("table", { style: { borderCollapse: "collapse", width: "100%" } }, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("th", { style: { ...th, textAlign: "left" } }, "Tipo · formato"), /* @__PURE__ */ React.createElement("th", { style: th }, "Duración"), /* @__PURE__ */ React.createElement("th", { style: th }, "Hechas"), /* @__PURE__ */ React.createElement("th", { style: th }, "Asist."), /* @__PURE__ */ React.createElement("th", { style: th }, "Ocupación"), /* @__PURE__ */ React.createElement("th", { style: th }, "Programadas"))), /* @__PURE__ */ React.createElement("tbody", null, tipos.map((t) => {
      const filas = Object.values(t.filas).sort((a, b) => b.n - a.n || b.prog - a.prog);
      return /* @__PURE__ */ React.createElement(React.Fragment, { key: t.tipo }, /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", { style: { padding: "10px 10px 4px", fontSize: 11, fontWeight: 700, color: C_MUTED, textTransform: "uppercase", letterSpacing: ".05em" } }, t.tipo), /* @__PURE__ */ React.createElement("td", { style: { padding: "10px 10px 4px", fontSize: 11, fontWeight: 700, color: C_MUTED, textAlign: "right" } }, t.min ? horas(t.min) : ""), /* @__PURE__ */ React.createElement("td", { style: { padding: "10px 10px 4px", fontSize: 11, fontWeight: 700, color: C_MUTED, textAlign: "right" } }, t.n), /* @__PURE__ */ React.createElement("td", { style: { padding: "10px 10px 4px", fontSize: 11, fontWeight: 700, color: C_MUTED, textAlign: "right" } }, t.asist || ""), /* @__PURE__ */ React.createElement("td", null), /* @__PURE__ */ React.createElement("td", { style: { padding: "10px 10px 4px", fontSize: 11, fontWeight: 700, color: C_MUTED, textAlign: "right" } }, t.prog || "")), filas.map((f) => /* @__PURE__ */ React.createElement("tr", { key: f.formato + f.dur }, /* @__PURE__ */ React.createElement("td", { style: { ...td, textAlign: "left", paddingLeft: 18 } }, f.formato), /* @__PURE__ */ React.createElement("td", { style: td }, f.dur, " min"), /* @__PURE__ */ React.createElement("td", { style: { ...td, fontWeight: 700 } }, f.n || "–"), /* @__PURE__ */ React.createElement("td", { style: td }, f.asist || "–"), /* @__PURE__ */ React.createElement("td", { style: td, title: f.plazas ? `${f.asist} de ${f.plazas} plazas ocupadas` : void 0 }, f.plazas ? pct0(f.asist / f.plazas) : "–"), /* @__PURE__ */ React.createElement("td", { style: { ...td, color: C_MUTED } }, f.prog || "–"))));
    }), (() => {
      const sinClub = tipos.filter((t) => t.tipo !== "The Axis Club").reduce((a, t) => ({ min: a.min + t.min, n: a.n + t.n, asist: a.asist + t.asist, prog: a.prog + t.prog }), { min: 0, n: 0, asist: 0, prog: 0 });
      const tdS = { ...td, fontWeight: 700, borderTop: `2px solid ${C_INK}` };
      return /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", { style: { ...tdS, textAlign: "left" } }, "Total sin Axis Club"), /* @__PURE__ */ React.createElement("td", { style: tdS }, sinClub.min ? horas(sinClub.min) : "–"), /* @__PURE__ */ React.createElement("td", { style: tdS }, sinClub.n || "–"), /* @__PURE__ */ React.createElement("td", { style: tdS }, sinClub.asist || "–"), /* @__PURE__ */ React.createElement("td", { style: tdS }), /* @__PURE__ */ React.createElement("td", { style: { ...tdS, color: C_MUTED } }, sinClub.prog || "–"));
    })(), /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", { style: { ...td, textAlign: "left", fontWeight: 700 } }, "Total"), /* @__PURE__ */ React.createElement("td", { style: { ...td, fontWeight: 700 } }, s.min ? horas(s.min) : "–"), /* @__PURE__ */ React.createElement("td", { style: { ...td, fontWeight: 700 } }, s.nSes), /* @__PURE__ */ React.createElement("td", { style: { ...td, fontWeight: 700 } }, s.asist || "–"), /* @__PURE__ */ React.createElement("td", { style: td }), /* @__PURE__ */ React.createElement("td", { style: { ...td, fontWeight: 700, color: C_MUTED } }, s.nProg || "–")))))));
  })(), sel !== "__equipo__" && PAGO_COACH[sel] && /* @__PURE__ */ React.createElement(PagoCoach, { k: sel, p: P(sel), ledger: ledgerPago, sessions, coaches, periodo, month, year, etiquetaPeriodo, hoy, nowMin }), sel !== "__equipo__" && /* @__PURE__ */ React.createElement(ValorPersona, { v: valor[sel], p: P(sel), P, etiquetaPeriodo, rows: ledger.filter((r) => (r.date || "").startsWith(prefix)), k: sel }), /* @__PURE__ */ React.createElement("p", { style: { margin: 0, fontSize: 12, color: C_MUTED } }, "Ventas: se atribuyen a quien registró el cobro en AimHarder («Creado por»); lo creado por la cuenta del centro o el administrador va a Axis. Sesiones: se atribuyen al coach de la sesión en el calendario. «2 a 1» = 2 clientes con un mismo profesional."));
}

// ===== Pestaña «Gestión»: lo que necesita quien lleva el centro =====
// 1) qué pagar a cada entrenador, 2) quién debe dinero, 3) qué corregir en
// AimHarder y 4) qué bonos toca renovar. Todo sale de los mismos cálculos
// que «Por persona» (buildSessionLedger / pagoCoach).
// ---------- Categoría (área) de cada cobro: Entrenamiento, Fisioterapia, Nutrición, Psicología u Otros
const AREAS = ["Entrenamiento", "Fisioterapia", "Nutrici\xF3n", "Psicolog\xEDa", "Otros"];
const AREA_COLOR = { Entrenamiento: "#2E7D4F", Fisioterapia: "#2563EB", "Nutrici\xF3n": "#B45309", "Psicolog\xEDa": "#7C3AED", Otros: "#6B7280" };
const AREA_DE_FAMILIA = { "Entrenamiento personal": "Entrenamiento", "Valoraci\xF3n": "Entrenamiento", "Valoraci\xF3n inicial": "Entrenamiento", Grupos: "Entrenamiento", "Performance Group": "Entrenamiento", Online: "Entrenamiento", Fisioterapia: "Fisioterapia", "Nutrici\xF3n": "Nutrici\xF3n", "Psicolog\xEDa": "Psicolog\xEDa" };
const areaDeTipoSesion = (tipo) => tipo === "Fisioterapia" ? "Fisioterapia" : tipo === "Nutrici\xF3n" ? "Nutrici\xF3n" : tipo === "Psicolog\xEDa" ? "Psicolog\xEDa" : "Entrenamiento";
const mayoritaria = (m) => Object.entries(m).sort((a, b) => b[1] - a[1])[0][0];
// Devuelve (pago) => { area, producto }. Los bonos que no dicen de qué son
// («Bono 4 sesiones», «Sesión individual», «Viaje») toman el área de las sesiones
// que se han gastado con ellos; si aún no tienen ninguna, la de quien los vendió.
function crearAreaDe(rows) {
  const uso = /* @__PURE__ */ new Map();
  for (const r of rows || []) {
    if (!r.cid || r.sinBono) continue;
    const m = uso.get(r.cid) || {};
    const a = areaDeTipoSesion(r.tipo);
    m[a] = (m[a] || 0) + 1;
    uso.set(r.cid, m);
  }
  const cache = /* @__PURE__ */ new Map();
  return (p) => {
    const id = String(p.id);
    if (cache.has(id)) return cache.get(id);
    const pr = productOf(p.co, p.cat);
    const partes = pr.nombre.split(" \xB7 ");
    const sufijo = partes.length > 1 ? partes[partes.length - 1] : "";
    const generico = sufijo === "sin especificar" || pr.familia === "Viaje";
    let area = null;
    const serv = Array.isArray(p.servicios) ? p.servicios.filter((l) => l && l.fam) : [];
    if (serv.length) {
      const m = {};
      for (const l of serv) {
        const a = AREA_DE_FAMILIA[l.fam] || "Entrenamiento";
        m[a] = (m[a] || 0) + (Number(l.n) || 1);
      }
      area = mayoritaria(m);
    } else if (!generico && AREA_DE_FAMILIA[pr.familia]) area = AREA_DE_FAMILIA[pr.familia];
    else if (uso.has(id)) area = mayoritaria(uso.get(id));
    else if (pr.familia === "Otros") area = "Otros";
    else {
      const k = personKeyOfPayment(p);
      area = k === "erik" ? "Fisioterapia" : "Entrenamiento";
    }
    // Nombre del producto sin la coletilla del área («Bono 4 sesiones · Fisioterapia» -> «Bono 4 sesiones»).
    const quitar = ["sin especificar", "Entrenamiento personal", "Fisioterapia", "Nutrici\xF3n", "Psicolog\xEDa"];
    const producto = partes.length > 1 && quitar.includes(sufijo) ? partes.slice(0, -1).join(" \xB7 ") : pr.nombre;
    const r = { area, producto };
    cache.set(id, r);
    return r;
  };
}
const eurC = (v) => (Number(v) || 0).toLocaleString("es-ES", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtDMY = (d) => d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(2, 4)}` : "–";
const METODOS = [["efectivo", "Efectivo"], ["tarjeta", "Tarjeta"], ["transferencia", "Transferencia"], ["domiciliado", "Domiciliado"], ["bizum", "Bizum"], ["otro", "Otro"]];
const metodoLabel = (m) => (METODOS.find((x) => x[0] === m) || [null, m ? m.charAt(0).toUpperCase() + m.slice(1) : ""])[1];
const origenDe = (p) => p.soloCaja ? "Caja" : p.caja ? "AimHarder + Caja" : p.ext ? "Externo" : "AimHarder";

// Resumen mensual: cobros del mes por categoría; al pulsar una, el desglose de productos.
// ---------- Gráfica de barras común del panel (mismo formato que Contabilidad y KPIs)
// items: [{ k, label, v, color, meta?, parcial?, sup?, titulo?, tip?: [líneas] }]
function GraficaBarras({ items, fmt, sel, onSel, aria, alto: H = 300, ancho: W = 780 }) {
  const h = React.createElement;
  const [hov, setHov] = useState(null);
  const gid = useRef("gb" + Math.random().toString(36).slice(2, 8)).current;
  const izq = 48, der = 8, arriba = 30, abajo = 40;
  const alto = H - arriba - abajo;
  const maxD = Math.max(0, ...items.map((i) => Math.max(i.v || 0, i.meta || 0)));
  const bruto = (maxD || 1) / 4, mag = Math.pow(10, Math.floor(Math.log10(bruto)));
  const pasoY = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((x) => x >= bruto) || mag * 10;
  const maxV = Math.ceil(maxD / pasoY - 1e-9) * pasoY || pasoY;
  const marcas = [];
  for (let v = 0; v <= maxV + pasoY / 2; v += pasoY) marcas.push(Math.round(v * 1e6) / 1e6);
  const y = (v) => arriba + (1 - v / maxV) * alto;
  const eje = (v) => v >= 1e3 ? `${(v / 1e3).toLocaleString("es-ES", { maximumFractionDigits: 1 })} k` : v.toLocaleString("es-ES", { maximumFractionDigits: 1 });
  const paso = (W - izq - der) / Math.max(items.length, 1), bw = Math.min(40, paso * 0.5);
  const colores = [...new Set(items.map((i) => i.color))];
  const barra = (x, v, fill, opacidad) => {
    const hh = y(0) - y(v);
    if (hh <= 0.5) return null;
    const r = Math.min(7, bw / 2, hh);
    return h("path", { d: `M${x},${y(0)} V${y(v) + r} Q${x},${y(v)} ${x + r},${y(v)} H${x + bw - r} Q${x + bw},${y(v)} ${x + bw},${y(v) + r} V${y(0)} Z`, fill, opacity: opacidad });
  };
  const hi = hov != null ? items[hov] : null;
  return h("div", { style: { position: "relative" } },
    h("svg", { viewBox: `0 0 ${W} ${H}`, width: "100%", role: "img", "aria-label": aria, style: { display: "block", maxHeight: H + 60 }, onMouseLeave: () => setHov(null) },
      h("defs", null, colores.map((c, n) => h("linearGradient", { key: c, id: gid + n, x1: 0, y1: 0, x2: 0, y2: 1 }, h("stop", { offset: "0%", stopColor: c, stopOpacity: 0.76 }), h("stop", { offset: "100%", stopColor: c, stopOpacity: 1 })))),
      marcas.map((v) => h("g", { key: v },
        h("line", { x1: izq, x2: W - der, y1: y(v), y2: y(v), stroke: v === 0 ? "#B9C6BF" : "#E6ECE9", strokeDasharray: v === 0 ? void 0 : "3 5" }),
        h("text", { x: izq - 8, y: y(v) + 4, textAnchor: "end", fontSize: 11, fill: C_MUTED }, eje(v)))),
      items.map((it, i) => {
        const cx = izq + paso * i + paso / 2, activo = sel != null && it.k === sel;
        const v = it.v || 0;
        const etiqueta = it.sup !== void 0 ? it.sup : v ? fmt(v) : "";
        return h("g", { key: it.k, style: { cursor: onSel ? "pointer" : "default" }, onClick: () => onSel && onSel(it.k), onMouseEnter: () => setHov(i) },
          h("rect", { x: cx - paso / 2 + 2, y: 6, width: paso - 4, height: H - 12, rx: 12, fill: activo ? "#E3F0EF" : hov === i ? "#F4F7F5" : "transparent" }),
          barra(cx - bw / 2, v, `url(#${gid + colores.indexOf(it.color)})`, it.parcial ? 0.4 : activo || hov === i ? 1 : 0.9),
          it.meta > 0 && h("line", { x1: cx - bw / 2 - 8, x2: cx + bw / 2 + 8, y1: y(it.meta), y2: y(it.meta), stroke: C_INK, strokeWidth: 2.5, strokeLinecap: "round" }),
          etiqueta && h("text", { x: cx, y: y(Math.max(v, it.meta || 0)) - 8, textAnchor: "middle", fontSize: 11.5, fontWeight: activo ? 800 : 700, fill: activo ? C_INK : C_MUTED }, etiqueta),
          h("text", { x: cx, y: H - 15, textAnchor: "middle", fontSize: 12, fontWeight: activo ? 700 : 500, fill: activo ? "#2F6F6D" : C_MUTED }, it.label));
      })),
    hi && h("div", { style: { position: "absolute", top: 4, left: `${Math.min(74, Math.max(2, (izq + paso * hov + paso / 2) / W * 100 - 9))}%`, background: "#12211B", color: "#fff", borderRadius: 12, padding: "9px 14px", fontSize: 12.5, boxShadow: "0 8px 22px rgba(18,33,27,.28)", pointerEvents: "none", minWidth: 150, lineHeight: 1.55, zIndex: 2 } },
      h("div", { style: { fontWeight: 700 } }, hi.titulo || hi.label),
      h("div", { style: { font: "700 22px/1.3 'Barlow Condensed','Barlow',sans-serif" } }, fmt(hi.v || 0)),
      (hi.tip || []).map((t, n) => h("div", { key: n, style: { color: "rgba(255,255,255,.7)" } }, t))));
}
function CobrosPorArea({ payments, month, payFilter, areaDe }) {
  const h = React.createElement;
  const [abierta, setAbierta] = useState(null);
  const lista = payments.filter((p) => (p.d || "").startsWith(month) && (payFilter === "todos" || p.st === payFilter));
  const porArea = {};
  for (const p of lista) {
    const { area, producto } = areaDe(p);
    const a = porArea[area] = porArea[area] || { amt: 0, n: 0, prods: {} };
    a.amt += p.amt;
    a.n += 1;
    const x = a.prods[producto] = a.prods[producto] || { amt: 0, n: 0 };
    x.amt += p.amt;
    x.n += 1;
  }
  const total = lista.reduce((a, p) => a + p.amt, 0);
  const areas = AREAS.filter((a) => a !== "Otros" || porArea.Otros);
  const etiquetaFiltro = payFilter === "fin" ? "cobrado" : payFilter === "pen" ? "pendiente" : "cobrado y pendiente";
  const box = { background: "#fff", border: "1px solid #DDE4E0", borderRadius: 12, padding: 16 };
  const th = { padding: "6px 10px", borderBottom: "2px solid #12211B", fontSize: 12, textAlign: "right" };
  const td = { padding: "6px 10px", borderBottom: "1px solid #EDF1EF", fontSize: 13, textAlign: "right" };
  const det = abierta && porArea[abierta];
  return h("div", { style: { padding: "0 22px 18px" } }, h("section", { style: box },
    h("h2", { className: "axis-display", style: { margin: "0 0 4px", fontSize: 20, textTransform: "uppercase" } }, "Cobros por categor\xEDa"),
    h("p", { style: { margin: "0 0 12px", fontSize: 12, color: C_MUTED } }, `Importe ${etiquetaFiltro} en ${monthLabel(month)} (AimHarder + Caja + externos), seg\xFAn el filtro «Cobrados / Pendientes / Todos» de arriba. Pulsa una categor\xEDa para ver los productos vendidos.`),
    h("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 } }, areas.map((a) => {
      const v = porArea[a] || { amt: 0, n: 0 };
      const on = abierta === a;
      return h("button", {
        key: a,
        type: "button",
        onClick: () => setAbierta(on ? null : a),
        "aria-expanded": on,
        disabled: !v.n,
        style: { textAlign: "left", cursor: v.n ? "pointer" : "default", background: on ? "#F4F7F5" : "#fff", border: `1px solid ${on ? AREA_COLOR[a] : "#DDE4E0"}`, borderLeft: `5px solid ${AREA_COLOR[a]}`, borderRadius: 10, padding: "10px 12px", font: "inherit", color: "#12211B", opacity: v.n ? 1 : 0.55 }
      },
        h("div", { style: { fontSize: 12, fontWeight: 700, color: AREA_COLOR[a], textTransform: "uppercase", letterSpacing: 0.3 } }, a),
        h("div", { className: "axis-display", style: { fontSize: 24, fontWeight: 700, margin: "2px 0" } }, eurC(v.amt)),
        h("div", { style: { fontSize: 12, color: C_MUTED } }, `${v.n} cobro(s)`, total > 0 && v.amt ? ` \xB7 ${Math.round(v.amt / total * 100)} %` : "", v.n ? (on ? " \xB7 ocultar ▲" : " \xB7 ver productos ▼") : ""));
    })),
    h("p", { style: { margin: "10px 0 0", fontSize: 13 } }, "Total: ", h("b", null, eurC(total)), ` \xB7 ${lista.length} cobro(s)`),
    det && h("div", { style: { marginTop: 14, overflowX: "auto" } },
      h("h3", { style: { margin: "0 0 6px", fontSize: 15, color: AREA_COLOR[abierta] } }, `${abierta} \xB7 productos vendidos`),
      h("table", { style: { borderCollapse: "collapse", width: "100%", minWidth: 420 } },
        h("thead", null, h("tr", null, h("th", { style: { ...th, textAlign: "left" } }, "Producto"), h("th", { style: th }, "Cobros"), h("th", { style: th }, "Importe"), h("th", { style: th }, "% de la categor\xEDa"))),
        h("tbody", null,
          Object.entries(det.prods).sort((a, b) => b[1].amt - a[1].amt).map(([nombre, x]) => h("tr", { key: nombre },
            h("td", { style: { ...td, textAlign: "left", fontWeight: 600 } }, nombre),
            h("td", { style: td }, x.n),
            h("td", { style: td }, eurC(x.amt)),
            h("td", { style: { ...td, color: C_MUTED } }, det.amt ? `${Math.round(x.amt / det.amt * 100)} %` : "–"))),
          h("tr", null,
            h("td", { style: { ...td, textAlign: "left", fontWeight: 800, borderTop: "2px solid #12211B" } }, "Total"),
            h("td", { style: { ...td, fontWeight: 800, borderTop: "2px solid #12211B" } }, det.n),
            h("td", { style: { ...td, fontWeight: 800, borderTop: "2px solid #12211B" } }, eurC(det.amt)),
            h("td", { style: { ...td, borderTop: "2px solid #12211B" } }, "100 %")))),
      h("p", { style: { margin: "8px 0 0", fontSize: 12, color: C_MUTED } }, "Los bonos que no dicen de qu\xE9 son (p. ej. «Bono 4 sesiones» o «Sesi\xF3n individual») van a la categor\xEDa de las sesiones que se han hecho con ellos. La valoraci\xF3n inicial, The Axis Club, Performance Group, grupo reducido y online cuentan como Entrenamiento."))));
}

const FAM_CORTA = { "Entrenamiento personal": "EP", "Fisioterapia": "Fisio", "Nutrici\xF3n": "Nutri", "Performance Group": "PG", "Valoraci\xF3n inicial": "Valoraci\xF3n", "Online": "Online", "Viaje": "Viaje" };
// Sesiones de bono que le quedan por consumir a cada persona (todos sus bonos juntos).
function BonosPorPersona({ payments, creditos, persona, box }) {
  const h = React.createElement;
  const [verTodos, setVerTodos] = useState(false);
  const [abierto, setAbierto] = useState(true);
  const filas = useMemo(() => {
    const byId = new Map(payments.map((p) => [String(p.id), p]));
    const g = new Map();
    for (const c of creditos || []) {
      if (c.agrupado || !Number.isFinite(c.total)) continue;
      const p = byId.get(String(c.id));
      if (!p || !p.cl || p.st !== "fin") continue;
      const k = normName(p.cl);
      const e = g.get(k) || g.set(k, { cl: p.cl, fams: new Map(), left: 0, total: 0, ultimoPago: "" }).get(k);
      const f = e.fams.get(c.fam) || e.fams.set(c.fam, { left: 0, total: 0 }).get(c.fam);
      f.left += c.left;
      f.total += c.total;
      e.left += c.left;
      e.total += c.total;
      if (c.d > e.ultimoPago) e.ultimoPago = c.d;
    }
    return [...g.values()].sort((a, b) => b.left - a.left || a.cl.localeCompare(b.cl, "es"));
  }, [payments, creditos]);
  const visibles = filas.filter((f) => (verTodos || f.left > 0) && (!persona || normName(f.cl).includes(persona)));
  const totalQuedan = visibles.reduce((a, f) => a + f.left, 0);
  const th = { padding: "7px 8px", borderBottom: "2px solid #12211B", fontSize: 12, textAlign: "left", whiteSpace: "nowrap", position: "sticky", top: 0, background: "#fff" };
  const td = { padding: "7px 8px", borderBottom: "1px solid #EDF1EF", fontSize: 13, verticalAlign: "top" };
  return h("section", { style: box },
    h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" } },
      h("h2", { className: "axis-display", style: { margin: 0, fontSize: 20, textTransform: "uppercase" } }, "Bonos por consumir"),
      h("div", { style: { display: "flex", gap: 8 } },
        h("button", { type: "button", className: "axis-btn ghost", onClick: () => setVerTodos((v) => !v) }, verTodos ? "Solo con sesiones por usar" : "Incluir completados"),
        h("button", { type: "button", className: "axis-btn ghost", onClick: () => setAbierto((v) => !v) }, abierto ? "Ocultar" : "Mostrar"))),
    h("p", { style: { margin: "6px 0 10px", fontSize: 12, color: C_MUTED } }, "Sesiones pagadas que cada persona todav\xEDa no ha gastado (solo pagos cobrados; las sesiones que ya ha hecho se descuentan solas). Se filtra con la casilla \u00ABPersona\u00BB de abajo."),
    h("p", { style: { margin: "0 0 8px", fontSize: 14 } }, h("b", null, visibles.length), " persona(s) \xB7 ", h("b", { style: { color: C_WARN } }, totalQuedan), " sesi\xF3n(es) por consumir"),
    abierto && (visibles.length === 0 ? h("p", { style: { margin: 0, fontSize: 13, color: C_MUTED } }, "Nadie tiene sesiones por consumir.") : h("div", { style: { overflow: "auto", maxHeight: "50vh" } },
      h("table", { style: { borderCollapse: "collapse", width: "100%", minWidth: 520 } },
        h("thead", null, h("tr", null, h("th", { style: th }, "Persona"), h("th", { style: th }, "Por categor\xEDa (usadas/total)"), h("th", { style: { ...th, textAlign: "right" } }, "Por consumir"), h("th", { style: th }, "\xDAltimo pago"))),
        h("tbody", null, visibles.map((f) => h("tr", { key: f.cl },
          h("td", { style: { ...td, fontWeight: 600 } }, f.cl),
          h("td", { style: { ...td, fontSize: 12 } }, [...f.fams.entries()].map(([fam, v]) => h("span", { key: fam, style: { marginRight: 12, whiteSpace: "nowrap", color: v.left > 0 ? C_WARN : C_GOOD, fontWeight: 600 } }, `${FAM_CORTA[fam] || fam} ${v.total - v.left}/${v.total}`))),
          h("td", { style: { ...td, textAlign: "right", fontWeight: 800, color: f.left > 0 ? C_WARN : C_GOOD } }, f.left),
          h("td", { style: { ...td, color: C_MUTED, whiteSpace: "nowrap" } }, fmtDMY(f.ultimoPago)))))))));
}

// Pestaña «Caja»: la aplicación de la Caja completa (cobros en efectivo, gastos, balance y
// tarifas), con la misma base de datos y el mismo acceso. Los cambios que se hagan aquí se
// ven al instante en la Caja independiente y viceversa.
// Menú lateral: grupos y sus apartados (subpestañas).
const GRUPOS_NAV = [
  { id: "agenda", label: "Agenda", ico: "agenda", items: [["horario", "Horario"]] },
  { id: "kpis", label: "KPIs", ico: "kpis", items: [["kpis", "KPIs"]] },
  { id: "economico", label: "Econ\xF3mico", ico: "economico", items: [["stats", "Resumen mensual"], ["caja", "Cobros"], ["cajaapp", "Caja"], ["tarifas", "Tarifas"]] },
  { id: "contabilidad", label: "Contabilidad", ico: "contabilidad", items: [["tesoreria", "Banco y caja"], ["conta", "Resultado e IVA"], ["gastos", "Gastos"], ["gestoria", "Facturaci\xF3n"]] },
  { id: "equipo", label: "Equipo", ico: "equipo", items: [["personas", "Por persona"], ["objetivos", "Objetivos"]] },
  { id: "gestion", label: "Clientes y bonos", ico: "gestion", items: [["gestion", "Gesti\xF3n"]] },
  { id: "ajustes", label: "Ajustes", ico: "ajustes", items: [["sesiones", "Sincronizaci\xF3n"], ["equipo", "Equipo y salas"]] }
];
// Iconos de línea del menú (heredan el color del texto).
const ICONOS_NAV = {
  agenda: [["rect", { x: 3, y: 4.5, width: 18, height: 16.5, rx: 2.5 }], ["path", { d: "M3 9.5h18M8 2.5v4M16 2.5v4" }]],
  economico: [["path", { d: "M3 20.5h18M6.5 17V11M11.5 17V6.5M16.5 17v-8" }]],
  kpis: [["path", { d: "M3 17l5.5-6 4 3.5L21 6" }], ["path", { d: "M15 6h6v6" }]],
  contabilidad: [["path", { d: "M6 3h9l4 4v14H6z" }], ["path", { d: "M14.5 3v4.5H19M9 12h7M9 16h7" }]],
  equipo: [["circle", { cx: 9, cy: 8, r: 3.5 }], ["path", { d: "M2.5 20a6.5 6.5 0 0 1 13 0" }], ["circle", { cx: 17, cy: 9, r: 2.5 }], ["path", { d: "M16.5 14.6A5 5 0 0 1 21.5 20" }]],
  gestion: [["rect", { x: 5, y: 4, width: 14, height: 17, rx: 2 }], ["rect", { x: 9, y: 2.5, width: 6, height: 3.5, rx: 1 }], ["path", { d: "M9 11h6M9 15h6" }]],
  ajustes: [["path", { d: "M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1" }], ["circle", { cx: 15, cy: 6, r: 2 }], ["circle", { cx: 9, cy: 12, r: 2 }], ["circle", { cx: 17, cy: 18, r: 2 }]]
};
const IconoNav = ({ k }) => React.createElement("svg", { viewBox: "0 0 24 24", width: 19, height: 19, fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" },
  (ICONOS_NAV[k] || []).map(([tag, at], i) => React.createElement(tag, { key: i, ...at })));
const GRUPO_DE = Object.fromEntries(GRUPOS_NAV.flatMap((g) => g.items.map(([id]) => [id, g.id])));
function CajaIntegrada({ month, setMonth, fijo, sinTarifas }) {
  const caja = CajaApp.useCaja();
  return React.createElement("div", { className: "cj-root" }, React.createElement(CajaApp.CajaTab, { caja, month, setMonth, fijo, sinTarifas }));
}

// Pestaña «Cobros»: todos los cobros uno a uno (AimHarder, Caja y externos) con filtros.
function TodosLosCobros({ payments, areaDe, month, creditos }) {
  const h = React.createElement;
  const finDeMes = (ym) => {
    const [y, m] = ym.split("-").map(Number);
    return `${ym}-${String(new Date(y, m, 0).getDate()).padStart(2, "0")}`;
  };
  const [desde, setDesde] = useState(`${month}-01`);
  const [hasta, setHasta] = useState(finDeMes(month));
  const [persona, setPersona] = useState("");
  const [area, setArea] = useState("");
  const [producto, setProducto] = useState("");
  const [metodo, setMetodo] = useState("");
  const [estado, setEstado] = useState("");
  const [origen, setOrigen] = useState("");
  const [vendedor, setVendedor] = useState("");
  const [bono, setBono] = useState("");
  const [orden, setOrden] = useState("fecha-desc");
  const [mostrar, setMostrar] = useState(150);
  const bonosPorPago = useMemo(() => {
    const m = new Map();
    for (const c of creditos || []) {
      if (c.agrupado || !Number.isFinite(c.total)) continue;
      const k = String(c.id);
      m.set(k, [...m.get(k) || [], c]);
    }
    return m;
  }, [creditos]);
  const todos = useMemo(() => payments.map((p) => {
    const bs = bonosPorPago.get(String(p.id)) || [];
    const quedan = bs.reduce((a, b) => a + b.left, 0);
    return { ...p, ...areaDe(p), origen: origenDe(p), vend: CREATOR_LABELS[personKeyOfPayment(p)] || p.cr || "", bonos: bs, quedan, estadoBono: !bs.length ? "sin" : quedan > 0 ? "quedan" : "completo" };
  }), [payments, areaDe, bonosPorPago]);
  const productos = useMemo(() => [...new Set(todos.filter((p) => !area || p.area === area).map((p) => p.producto))].sort((a, b) => a.localeCompare(b, "es")), [todos, area]);
  const clientes = useMemo(() => [...new Set(todos.map((p) => p.cl).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es")), [todos]);
  const vendedores = useMemo(() => [...new Set(todos.map((p) => p.vend).filter(Boolean))].sort(), [todos]);
  const q = normName(persona);
  const lista = todos.filter((p) => (!desde || (p.d || "") >= desde) && (!hasta || (p.d || "") <= hasta) && (!q || normName(p.cl).includes(q)) && (!area || p.area === area) && (!producto || p.producto === producto) && (!metodo || (metodo === "__sin" ? !p.met : p.met === metodo)) && (!estado || p.st === estado) && (!origen || p.origen === origen) && (!vendedor || p.vend === vendedor) && (!bono || p.estadoBono === bono));
  const [campo, dir] = orden.split("-");
  const val = (p) => campo === "importe" ? p.amt : campo === "cliente" ? normName(p.cl) : `${p.d || ""}|${p.id}`;
  lista.sort((a, b) => {
    const x = val(a), y = val(b);
    return (x < y ? -1 : x > y ? 1 : 0) * (dir === "asc" ? 1 : -1);
  });
  const suma = (arr) => arr.reduce((a, p) => a + p.amt, 0);
  const cobrados = lista.filter((p) => p.st === "fin");
  const pendientes = lista.filter((p) => p.st === "pen");
  const porMetodo = {};
  for (const p of cobrados) {
    const k = p.met || "otro";
    porMetodo[k] = (porMetodo[k] || 0) + p.amt;
  }
  const rango = (a, b) => {
    setDesde(a);
    setHasta(b);
    setMostrar(150);
  };
  const hoyYM = todayISO().slice(0, 7);
  const limpiar = () => {
    setPersona("");
    setArea("");
    setProducto("");
    setMetodo("");
    setEstado("");
    setOrigen("");
    setVendedor("");
    setBono("");
    setMostrar(150);
  };
  const descargar = () => {
    const esc = (v) => `"${String(v == null ? "" : v).replace(/"/g, '""')}"`;
    const cab = ["Fecha", "Cliente", "Concepto", "Categor\xEDa", "Producto", "Importe", "Forma de pago", "Estado", "Vendido por", "Origen", "Sesiones del bono", "Sesiones usadas", "Sesiones por usar"];
    const filas = lista.map((p) => [p.d, p.cl, p.co, p.area, p.producto, String(p.amt.toFixed(2)).replace(".", ","), metodoLabel(p.met), p.st === "fin" ? "Cobrado" : "Pendiente", p.vend, p.origen, p.bonos.length ? p.bonos.reduce((a, b) => a + b.total, 0) : "", p.bonos.length ? p.bonos.reduce((a, b) => a + b.total - b.left, 0) : "", p.bonos.length ? p.quedan : ""].map(esc).join(";"));
    const blob = new Blob(["﻿" + [cab.map(esc).join(";"), ...filas].join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `cobros_${desde || "inicio"}_${hasta || "hoy"}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1e3);
  };
  const box = { background: "#fff", border: "1px solid #DDE4E0", borderRadius: 12, padding: 16 };
  const lbl = { fontSize: 12, color: C_MUTED, display: "grid", gap: 3 };
  const th = { padding: "7px 8px", borderBottom: "2px solid #12211B", fontSize: 12, textAlign: "left", whiteSpace: "nowrap", position: "sticky", top: 0, background: "#fff" };
  const td = { padding: "7px 8px", borderBottom: "1px solid #EDF1EF", fontSize: 13, verticalAlign: "top" };
  const sel = (value, set, opciones, todosTxt) => h("select", { className: "axis-input", value, onChange: (e) => {
    set(e.target.value);
    setMostrar(150);
  } }, h("option", { value: "" }, todosTxt), opciones.map(([v, t]) => h("option", { key: v, value: v }, t)));
  const hayFiltros = persona || area || producto || metodo || estado || origen || vendedor || bono;
  return h("div", { style: { padding: "14px 22px 18px", display: "grid", gap: 14, gridTemplateColumns: "minmax(0, 1fr)" } },
    h("section", { style: box },
      h("h2", { className: "axis-display", style: { margin: "0 0 4px", fontSize: 20, textTransform: "uppercase" } }, "Todos los cobros"),
      h("p", { style: { margin: "0 0 12px", fontSize: 12, color: C_MUTED } }, "Cada cobro uno a uno: los de AimHarder, los de la Caja (efectivo) y los pagos externos. La fecha es la del cobro (o la de emisi\xF3n si est\xE1 pendiente)."),
      h("div", { style: { display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 } },
        [["Este mes", `${hoyYM}-01`, finDeMes(hoyYM)], ["Mes anterior", `${shiftMonth(hoyYM, -1)}-01`, finDeMes(shiftMonth(hoyYM, -1))], ["Este a\xF1o", `${hoyYM.slice(0, 4)}-01-01`, `${hoyYM.slice(0, 4)}-12-31`], ["Todo", "", ""]].map(([t, a, b]) => h("button", { key: t, type: "button", className: "axis-btn", onClick: () => rango(a, b), style: { padding: "5px 12px", background: desde === a && hasta === b ? "#12211B" : "#fff", color: desde === a && hasta === b ? "#fff" : "#12211B", border: "1px solid #C9D2CD" } }, t))),
      h("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 } },
        h("label", { style: lbl }, "Desde", h("input", { type: "date", className: "axis-input", value: desde, onChange: (e) => rango(e.target.value, hasta) })),
        h("label", { style: lbl }, "Hasta", h("input", { type: "date", className: "axis-input", value: hasta, onChange: (e) => rango(desde, e.target.value) })),
        h("label", { style: lbl }, "Persona", h("input", { className: "axis-input", list: "axis-cobros-clientes", placeholder: "Nombre del cliente", value: persona, onChange: (e) => {
          setPersona(e.target.value);
          setMostrar(150);
        } }), h("datalist", { id: "axis-cobros-clientes" }, clientes.map((c) => h("option", { key: c, value: c })))),
        h("label", { style: lbl }, "Categor\xEDa", sel(area, (v) => {
          setArea(v);
          setProducto("");
        }, AREAS.map((a) => [a, a]), "Todas")),
        h("label", { style: lbl }, "Producto", sel(producto, setProducto, productos.map((x) => [x, x]), "Todos")),
        h("label", { style: lbl }, "Forma de pago", sel(metodo, setMetodo, [...METODOS, ["__sin", "Sin forma de pago (pendiente)"]], "Todas")),
        h("label", { style: lbl }, "Estado", sel(estado, setEstado, [["fin", "Cobrado"], ["pen", "Pendiente"]], "Todos")),
        h("label", { style: lbl }, "Origen", sel(origen, setOrigen, [["AimHarder", "AimHarder"], ["Caja", "Caja"], ["AimHarder + Caja", "AimHarder + Caja"], ["Externo", "Externo"]], "Todos")),
        h("label", { style: lbl }, "Vendido por", sel(vendedor, setVendedor, vendedores.map((v) => [v, v]), "Todos")),
        h("label", { style: lbl }, "Bono", sel(bono, setBono, [["quedan", "Con sesiones por usar"], ["completo", "Bono completado"], ["sin", "Sin bono"]], "Todos")),
        h("label", { style: lbl }, "Ordenar", h("select", { className: "axis-input", value: orden, onChange: (e) => setOrden(e.target.value) }, [["fecha-desc", "Fecha (recientes primero)"], ["fecha-asc", "Fecha (antiguos primero)"], ["importe-desc", "Importe (mayor primero)"], ["importe-asc", "Importe (menor primero)"], ["cliente-asc", "Cliente (A-Z)"]].map(([v, t]) => h("option", { key: v, value: v }, t))))),
      h("div", { style: { display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginTop: 12 } },
        hayFiltros && h("button", { type: "button", className: "axis-btn ghost", onClick: limpiar }, "Quitar filtros"),
        h("button", { type: "button", className: "axis-btn ghost", onClick: descargar, disabled: !lista.length }, "⬇ Descargar (Excel/CSV)"))),
    h(BonosPorPersona, { payments, creditos, persona: q, box }),
    h("section", { style: box },
      h("div", { style: { display: "flex", gap: 24, flexWrap: "wrap", marginBottom: 8 } },
        h("div", null, h("div", { style: { fontSize: 12, color: C_MUTED } }, "Cobros"), h("div", { className: "axis-display", style: { fontSize: 26, fontWeight: 700 } }, lista.length)),
        h("div", null, h("div", { style: { fontSize: 12, color: C_MUTED } }, "Importe total"), h("div", { className: "axis-display", style: { fontSize: 26, fontWeight: 700 } }, eurC(suma(lista)))),
        h("div", null, h("div", { style: { fontSize: 12, color: C_MUTED } }, `Cobrado (${cobrados.length})`), h("div", { className: "axis-display", style: { fontSize: 26, fontWeight: 700, color: C_GOOD } }, eurC(suma(cobrados)))),
        h("div", null, h("div", { style: { fontSize: 12, color: C_MUTED } }, `Pendiente (${pendientes.length})`), h("div", { className: "axis-display", style: { fontSize: 26, fontWeight: 700, color: pendientes.length ? C_WARN : C_INK } }, eurC(suma(pendientes))))),
      Object.keys(porMetodo).length > 0 && h("p", { style: { margin: "0 0 10px", fontSize: 13, color: C_MUTED } }, "Cobrado por forma de pago: ", Object.entries(porMetodo).sort((a, b) => b[1] - a[1]).map(([m, v], i) => h("span", { key: m }, i ? " \xB7 " : "", metodoLabel(m), " ", h("b", { style: { color: C_INK } }, eurC(v))))),
      lista.length === 0 ? h("p", { style: { margin: 0, fontSize: 13, color: C_MUTED } }, "No hay cobros con estos filtros.") : h("div", { style: { overflow: "auto", maxHeight: "70vh" } },
        h("table", { style: { borderCollapse: "collapse", width: "100%", minWidth: 960 } },
          h("thead", null, h("tr", null, ["Fecha", "Cliente", "Concepto", "Categor\xEDa", "Importe", "Forma de pago", "Estado", "Bono", "Vendido por", "Origen"].map((t) => h("th", { key: t, style: t === "Importe" ? { ...th, textAlign: "right" } : th }, t)))),
          h("tbody", null, lista.slice(0, mostrar).map((p) => h("tr", { key: p.id },
            h("td", { style: { ...td, whiteSpace: "nowrap", color: C_MUTED } }, fmtDMY(p.d)),
            h("td", { style: { ...td, fontWeight: 600 } }, p.cl || "–"),
            h("td", { style: td }, p.co || p.cat || "–", p.nt ? h("div", { style: { fontSize: 11, color: C_MUTED } }, p.nt) : null),
            h("td", { style: td }, h("span", { style: { color: AREA_COLOR[p.area], fontWeight: 700 } }, p.area), h("div", { style: { fontSize: 11, color: C_MUTED } }, p.producto)),
            h("td", { style: { ...td, textAlign: "right", fontWeight: 700, whiteSpace: "nowrap" } }, eurC(p.amt)),
            h("td", { style: td }, metodoLabel(p.met) || "–"),
            h("td", { style: { ...td, color: p.st === "fin" ? C_GOOD : C_WARN, fontWeight: 600 } }, p.st === "fin" ? "Cobrado" : "Pendiente"),
            h("td", { style: { ...td, fontSize: 12, whiteSpace: "nowrap" } }, p.bonos.length ? p.bonos.map((k, i) => h("div", { key: i, style: { color: k.left > 0 ? C_WARN : C_GOOD, fontWeight: 600 }, title: k.left > 0 ? "Sesiones sin usar" : "Bono completado" }, `${FAM_CORTA[k.fam] || k.fam} ${k.total - k.left}/${k.total}`, k.left > 0 ? ` \xB7 quedan ${k.left}` : " \u2713")) : h("span", { style: { color: C_MUTED } }, "\u2013")),
            h("td", { style: td }, p.vend || "–"),
            h("td", { style: { ...td, fontSize: 12, color: C_MUTED } }, p.origen)))))),
      lista.length > mostrar && h("div", { style: { marginTop: 10, display: "flex", gap: 10, alignItems: "center" } },
        h("span", { style: { fontSize: 13, color: C_MUTED } }, `Mostrando ${mostrar} de ${lista.length}.`),
        h("button", { type: "button", className: "axis-btn ghost", onClick: () => setMostrar((n) => n + 300) }, "Ver m\xE1s"),
        h("button", { type: "button", className: "axis-btn ghost", onClick: () => setMostrar(lista.length) }, "Ver todos"))));
}

// ---------- Contabilidad: ingresos cobrados − gastos, con y sin IVA, con o sin efectivo
// IVA de un cobro según las reglas del panel: fisioterapia, nutrición, psicología y la
// valoración inicial suelta (también la dual) van al 0 %; el pack de iniciación (con EP) y el
// Viaje al 21 %; el resto (entrenamiento, Axis Club, Performance Group…) al 21 %.
function ivaDeCobro(p, areaDe) {
  const pr = productOf(p.co, p.cat);
  if (pr.familia === "Viaje") return 0.21;
  if (pr.iniciacion) return 0.21;
  if (pr.familia === "Valoraci\xF3n") return 0;
  const serv = Array.isArray(p.servicios) ? p.servicios.filter((l) => l && l.fam) : [];
  if (serv.length && serv.every((l) => l.fam === "Valoraci\xF3n inicial")) return 0;
  const a = areaDe(p).area;
  return a === "Fisioterapia" || a === "Nutrici\xF3n" || a === "Psicolog\xEDa" ? 0 : 0.21;
}
const CATEGORIAS_CONTA = ["Alquiler", "Suministros (luz, agua, internet)", "Material y equipamiento", "Mantenimiento y limpieza", "Pagos a entrenadores", "N\xF3minas y Seguridad Social", "Seguros", "Gestor\xEDa y asesor\xEDa", "Software y suscripciones", "Marketing y publicidad", "Formaci\xF3n", "Impuestos y tasas", "Bancos y comisiones", "Otros"];
const FORMAS_GASTO = [["banco", "Transferencia / banco"], ["tarjeta", "Tarjeta"], ["domiciliado", "Domiciliado"], ["efectivo", "Efectivo"]];
const MESES_C = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

// Gastos de empresa (conta_gastos) y gastos en efectivo de la Caja (caja_gastos), en tiempo real.
function useContaGastos(caja) {
  const [gastos, setGastos] = useState([]);
  const [cajaGastos, setCajaGastos] = useState([]);
  const [error, setError] = useState("");
  const [cargado, setCargado] = useState(false);
  const sb = window.__cajaSb;
  const listo = !!sb && caja.estado === "ok";
  const cargar = async () => {
    if (!listo) return;
    try {
      const [a, b] = await Promise.all([
        sb.from("conta_gastos").select("*").order("fecha", { ascending: false }).range(0, 4999),
        sb.from("caja_gastos").select("*").order("fecha", { ascending: false }).range(0, 4999)
      ]);
      if (a.error) throw a.error;
      if (b.error) throw b.error;
      setGastos(a.data || []);
      setCajaGastos(b.data || []);
      setError("");
      setCargado(true);
    } catch (e) {
      setError("No se han podido leer los gastos (" + (e.message || e) + ").");
    }
  };
  useEffect(() => {
    if (!listo) return;
    cargar();
    let t = null;
    const refrescar = () => {
      clearTimeout(t);
      t = setTimeout(cargar, 250);
    };
    const canal = sb.channel("axis-conta").on("postgres_changes", { event: "*", schema: "public", table: "conta_gastos" }, refrescar).on("postgres_changes", { event: "*", schema: "public", table: "caja_gastos" }, refrescar).subscribe();
    return () => {
      clearTimeout(t);
      sb.removeChannel(canal);
    };
  }, [listo]);
  const api = {
    async guardar(d, id) {
      if (!caja.puedeEditar) throw new Error("Tu usuario solo puede ver la contabilidad.");
      const total = Math.round(d.total * 100);
      const rate = Number(d.iva) || 0;
      const base = Math.round(total / (1 + rate / 100));
      const fila = { fecha: d.fecha, concepto: d.concepto.trim(), proveedor: d.proveedor.trim(), categoria: d.categoria, base_cents: base, iva_rate: rate, iva_cents: total - base, total_cents: total, forma_pago: d.forma_pago, factura: d.factura.trim(), archivo_url: d.archivo_url.trim(), notas: d.notas.trim(), updated_at: (/* @__PURE__ */ new Date()).toISOString() };
      const r = id ? await sb.from("conta_gastos").update(fila).eq("id", id) : await sb.from("conta_gastos").insert({ ...fila, creado_por: caja.sesion && caja.sesion.user ? caja.sesion.user.email : null });
      if (r.error) throw r.error;
      await cargar();
    },
    async borrar(id) {
      const r = await sb.from("conta_gastos").delete().eq("id", id);
      if (r.error) throw r.error;
      await cargar();
    }
  };
  return { listo, cargado, gastos, cajaGastos, error, api };
}

// Sincroniza las facturas de Drive con Contabilidad. Devuelve un texto para mostrar.
let SINC_DRIVE_EN_CURSO = false;
let SINC_DRIVE_ULTIMA = 0;
async function sincronizarFacturasDrive({ caja, interactivo, onEstado }) {
  if (!window.FacturasDrive) return "Aún no ha cargado el lector de facturas: recarga la página.";
  if (!window.__cajaSb || !caja || caja.estado !== "ok") return "Entra primero en la Caja con tu usuario.";
  if (!caja.puedeEditar) return "Tu usuario solo puede ver la contabilidad, no apuntar gastos.";
  if (SINC_DRIVE_EN_CURSO) return "Ya se está sincronizando…";
  SINC_DRIVE_EN_CURSO = true;
  try {
    const r = await window.FacturasDrive.sincronizar({ sb: window.__cajaSb, usuario: caja.sesion && caja.sesion.user ? caja.sesion.user.email : "", interactivo, onEstado });
    SINC_DRIVE_ULTIMA = Date.now();
    const n = r.nuevas.length + r.revisar.length;
    const ing = r.ingresos || { nuevas: [], revisar: [], revisados: 0 };
    const ni = ing.nuevas.length + ing.revisar.length;
    if (!n && !ni) return `Facturas de Drive al día (${r.revisados} de gastos y ${ing.revisados} emitidas revisadas, ninguna nueva).${ing.error ? " ⚠️ Facturas emitidas: " + ing.error : ""}`;
    const eur = (c) => (c / 100).toLocaleString("es-ES", { style: "currency", currency: "EUR" });
    const trozos = [];
    if (n) {
      const partes = r.nuevas.map((x) => `${x.proveedor} ${eur(x.total_cents)}`);
      trozos.push(`✅ ${n} gasto(s) nuevo(s) apuntado(s) desde Drive: ${partes.join(" · ")}.`);
      if (r.revisar.length) trozos.push(`⚠️ ${r.revisar.length} gasto(s) para revisar a mano (aparecen como «REVISAR»).`);
    }
    if (ni) {
      trozos.push(`✅ ${ing.nuevas.length} factura(s) emitida(s) nueva(s): ${ing.nuevas.map((x) => `${x.numero || x.archivo} ${eur(x.total_cents)}`).join(" · ") || "–"}.`);
      if (ing.revisar.length) trozos.push(`⚠️ ${ing.revisar.length} factura(s) emitida(s) para revisar a mano.`);
    }
    if (ing.error) trozos.push("⚠️ Facturas emitidas: " + ing.error);
    return trozos.join(" ");
  } catch (e) {
    if (String(e.message) === "DRIVE_API_APAGADA") return "⚠️ Falta activar la API de Google Drive en el proyecto de Google (un clic): https://console.developers.google.com/apis/api/drive.googleapis.com/overview?project=359527306675";
    return "⚠️ " + (e.message || e);
  } finally {
    SINC_DRIVE_EN_CURSO = false;
  }
}

// ---------- Facturación para la gestoría: total cobrado cada mes, con factura (Drive › Ingresos) y sin factura
function GestoriaTab({ payments, caja, irASync }) {
  const h = React.createElement;
  const sb = window.__cajaSb;
  const listo = !!sb && caja.estado === "ok";
  const [facturas, setFacturas] = useState([]);
  const [error, setError] = useState("");
  const [copiado, setCopiado] = useState("");
  const hoy = todayISO();
  const [anio, setAnio] = useState(hoy.slice(0, 4));
  const [mesSel, setMesSel] = useState(hoy.slice(0, 7));
  const [sinEfectivo, setSinEfectivo] = useState(false);
  const cargar = async () => {
    if (!listo) return;
    const r = await sb.from("conta_facturas_emitidas").select("*").order("fecha", { ascending: true }).range(0, 4999);
    if (r.error) { setError("No se han podido leer las facturas emitidas (" + r.error.message + ")."); return; }
    setError("");
    setFacturas(r.data || []);
  };
  useEffect(() => { if (listo) cargar(); }, [listo]);

  // Total cobrado cada mes (lo que entra de verdad, con IVA): AimHarder, Caja y pagos externos.
  const cobrado = useMemo(() => {
    const m = {};
    for (const p of payments) {
      if (p.st !== "fin" || !(p.amt > 0) || !p.d) continue;
      const k = (m[p.d.slice(0, 7)] = m[p.d.slice(0, 7)] || { total: 0, efectivo: 0, n: 0, nEf: 0 });
      k.total += p.amt;
      k.n += 1;
      if (p.met === "efectivo") { k.efectivo += p.amt; k.nEf += 1; }
    }
    return m;
  }, [payments]);
  const porMes = useMemo(() => {
    const m = {};
    for (const f of facturas) {
      const k = (m[f.fecha.slice(0, 7)] = m[f.fecha.slice(0, 7)] || { n: 0, total: 0, base: 0, iva: 0, lista: [] });
      k.n += 1; k.total += f.total_cents / 100; k.base += f.base_cents / 100; k.iva += f.iva_cents / 100; k.lista.push(f);
    }
    return m;
  }, [facturas]);
  // Con el filtro «Sin efectivo» se descuentan los cobros en efectivo del total cobrado.
  const cobradoDe = (ym) => {
    const c = cobrado[ym] || { total: 0, efectivo: 0, n: 0, nEf: 0 };
    return sinEfectivo ? { total: c.total - c.efectivo, efectivo: 0, n: c.n - c.nEf } : { total: c.total, efectivo: c.efectivo, n: c.n };
  };
  const filas = MESES_C.map((nombre, i) => {
    const ym = `${anio}-${String(i + 1).padStart(2, "0")}`;
    const c = cobradoDe(ym), f = porMes[ym] || { n: 0, total: 0, base: 0, iva: 0, lista: [] };
    return { ym, nombre, total: c.total, efectivo: c.efectivo, nCobros: c.n, conFra: f.total, nFras: f.n, base: f.base, iva: f.iva, lista: f.lista, sinFra: c.total - f.total };
  });
  const tot = (k) => filas.reduce((a, f) => a + f[k], 0);
  const sel = filas.find((f) => f.ym === mesSel) || { ym: mesSel, nombre: "", total: 0, efectivo: 0, nCobros: 0, conFra: 0, nFras: 0, base: 0, iva: 0, lista: [], sinFra: 0 };
  const selFilas = (() => {
    const c = cobradoDe(mesSel), f = porMes[mesSel] || { n: 0, total: 0, base: 0, iva: 0, lista: [] };
    return { total: c.total, efectivo: c.efectivo, nCobros: c.n, conFra: f.total, nFras: f.n, base: f.base, iva: f.iva, lista: f.lista, sinFra: c.total - f.total };
  })();
  const eur = (v) => eurC(v);
  const pct = (a, b) => b > 0 ? `${Math.round(a / b * 100)} %` : "–";
  const resumenTexto = (ym, d) => [
    `Facturación ${monthLabel(ym)}`,
    `Total cobrado${sinEfectivo ? " (sin efectivo)" : ""}: ${eur(d.total)} (${d.nCobros} cobros${sinEfectivo ? "" : "; en efectivo " + eur(d.efectivo)})`,
    `Con factura: ${eur(d.conFra)} (${d.nFras} facturas; base ${eur(d.base)} + IVA ${eur(d.iva)})`,
    `Sin factura: ${eur(d.sinFra)}`,
    "",
    ...d.lista.map((f) => `${fmtDMY(f.fecha)} · ${f.numero || "s/n"} · ${f.cliente} · ${eur(f.total_cents / 100)}`)
  ].join("\n");
  const copiar = async (clave, texto) => {
    try { await navigator.clipboard.writeText(texto); setCopiado(clave); setTimeout(() => setCopiado(""), 2000); } catch (e) { window.prompt("Copia este texto:", texto); }
  };
  const csv = () => {
    const q = (x) => '"' + String(x == null ? "" : x).replace(/"/g, '""') + '"';
    const num = (v) => String(Math.round(v * 100) / 100).replace(".", ",");
    const filasCsv = [["Fecha", "N.º factura", "Cliente", "Base", "IVA", "Total", "Enlace"], ...facturas.filter((f) => f.fecha.startsWith(anio)).map((f) => [f.fecha, f.numero, f.cliente, num(f.base_cents / 100), num(f.iva_cents / 100), num(f.total_cents / 100), f.archivo_url])];
    const resumen = [[], ["Mes", "Total cobrado", "Con factura", "Sin factura"], ...filas.filter((f) => f.total || f.conFra).map((f) => [f.nombre + " " + anio, num(f.total), num(f.conFra), num(f.sinFra)])];
    const texto = "﻿" + [...filasCsv, ...resumen].map((r) => r.map(q).join(";")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([texto], { type: "text/csv;charset=utf-8" }));
    a.download = `facturacion-${anio}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  const th = { padding: "9px 10px", borderBottom: "1px solid #E3E9E6", fontSize: 11.5, letterSpacing: ".06em", textTransform: "uppercase", fontWeight: 600, color: C_MUTED, textAlign: "right", whiteSpace: "nowrap" };
  const td = { padding: "11px 10px", borderBottom: "1px solid #EDF1EF", fontSize: 14, textAlign: "right", whiteSpace: "nowrap" };
  const tdT = { ...td, fontWeight: 800, borderTop: "2px solid #12211B", borderBottom: "none", background: "#F1F5F3" };
  const kpi = (t, v, nota, c) => h("div", { key: t, className: "ct-kpi", style: { "--k": c || "#C9D2CD" } }, h("div", { className: "t" }, t), h("div", { className: "v", style: { color: c && c !== "#C9D2CD" ? c : C_INK } }, v), nota && h("div", { className: "n" }, nota));
  const barra = (con, sin) => {
    const total = Math.max(con, 0) + Math.max(sin, 0);
    if (!(total > 0)) return h("div", { className: "ct-bar2" });
    return h("div", { className: "ct-bar2", title: `Con factura ${pct(con, total)} · sin factura ${pct(Math.max(sin, 0), total)}` }, h("i", { className: "con", style: { width: `${Math.max(con, 0) / total * 100}%` } }), h("i", { className: "sin", style: { width: `${Math.max(sin, 0) / total * 100}%` } }));
  };
  const hayMes = (f) => f.total || f.conFra;
  return h("div", { className: "ct-page" },
    h("div", { className: "ct-bar" },
      h("div", { className: "ct-year" },
        h("button", { onClick: () => setAnio(String(Number(anio) - 1)), "aria-label": "Año anterior" }, "←"),
        h("b", { className: "axis-display" }, anio),
        h("button", { onClick: () => setAnio(String(Number(anio) + 1)), "aria-label": "Año siguiente" }, "→")),
      h("span", { className: "ct-seg" }, [[false, "Todo"], [true, "Sin efectivo"]].map(([v, t]) => h("button", { key: String(v), type: "button", className: sinEfectivo === v ? "on" : "", onClick: () => setSinEfectivo(v) }, t))),
      h("button", { className: "axis-btn ghost", onClick: cargar, disabled: !listo, title: "Vuelve a leer las facturas ya guardadas" }, "Actualizar"),
      h("button", { className: "axis-btn ghost", onClick: csv, disabled: !facturas.length, title: "Descarga las facturas del año y el resumen por meses para la gestoría" }, "Descargar CSV del año"),
      h("span", { style: { marginLeft: "auto", fontSize: 13, color: C_MUTED } }, "Las facturas de «Ingresos» de Drive se leen al pulsar «Sincronizar ahora». ", irASync && h("button", { type: "button", className: "axis-btn ghost", style: { padding: "3px 10px", fontSize: 12 }, onClick: irASync }, "Ir a Sincronización"))),
    !listo && h("div", { className: "ct-aviso" }, "Para ver las facturas emitidas, entra con tu usuario en la pestaña «Caja». Mientras tanto solo se ve el total cobrado."),
    error && h("div", { className: "ct-aviso", style: { color: C_BAD } }, error),
    h("div", { className: "ct-kpis" },
      kpi(`Total cobrado · ${anio}`, eur(tot("total")), `${tot("nCobros")} cobros`, "#12211B"),
      kpi("Con factura", eur(tot("conFra")), `${tot("nFras")} facturas · ${pct(tot("conFra"), tot("total"))} del total`, C_GOOD),
      kpi("Sin factura", eur(tot("sinFra")), `${pct(tot("sinFra"), tot("total"))} del total`, tot("sinFra") < -0.005 ? C_BAD : "#D98E2B")),
    h("section", { className: "ct-card" },
      h("div", { className: "ct-h" }, h("h2", { className: "axis-display" }, "Mes a mes"), h("small", null, "Pulsa un mes para ver sus facturas")),
      h("table", { className: "ct-table", style: { borderCollapse: "collapse", width: "100%", minWidth: 820 } },
        h("thead", null, h("tr", null, h("th", { style: { ...th, textAlign: "left" } }, "Mes"), h("th", { style: th }, "Total cobrado"), h("th", { style: th }, "Con factura"), h("th", { style: th }, "Sin factura"), h("th", { style: { ...th, textAlign: "left", minWidth: 130 } }, "Reparto"), h("th", { style: th }, "Facturas"), h("th", { style: th }, "Base"), h("th", { style: th }, "IVA"))),
        h("tbody", null, filas.map((f) => h("tr", { key: f.ym, className: "clic" + (f.ym === mesSel ? " sel" : ""), onClick: () => setMesSel(f.ym), title: "Ver el detalle del mes" },
          h("td", { style: { ...td, textAlign: "left", fontWeight: 700 } }, f.nombre),
          h("td", { style: { ...td, fontWeight: 600 } }, f.total ? eur(f.total) : "–"),
          h("td", { style: { ...td, color: C_GOOD, fontWeight: 600 } }, f.conFra ? eur(f.conFra) : "–"),
          h("td", { style: { ...td, fontWeight: 700, color: f.sinFra < -0.005 ? C_BAD : hayMes(f) ? "#B45309" : C_MUTED } }, hayMes(f) ? eur(f.sinFra) : "–"),
          h("td", { style: { ...td, textAlign: "left" } }, hayMes(f) ? barra(f.conFra, f.sinFra) : null),
          h("td", { style: { ...td, color: C_MUTED } }, f.nFras || "–"),
          h("td", { style: { ...td, color: C_MUTED } }, f.base ? eur(f.base) : "–"),
          h("td", { style: { ...td, color: C_MUTED } }, f.iva ? eur(f.iva) : "–")))),
        h("tfoot", null, h("tr", null, h("td", { style: { ...tdT, textAlign: "left" } }, "Total " + anio), h("td", { style: tdT }, eur(tot("total"))), h("td", { style: { ...tdT, color: C_GOOD } }, eur(tot("conFra"))), h("td", { style: tdT }, eur(tot("sinFra"))), h("td", { style: tdT }), h("td", { style: tdT }, tot("nFras")), h("td", { style: tdT }, eur(tot("base"))), h("td", { style: tdT }, eur(tot("iva")))))),
      h("div", { style: { display: "flex", gap: 16, fontSize: 12.5, color: C_MUTED, marginTop: 10, flexWrap: "wrap" } },
        h("span", null, h("i", { style: { display: "inline-block", width: 10, height: 10, borderRadius: 3, background: "#2E7D4F", marginRight: 6 } }), "Con factura"),
        h("span", null, h("i", { style: { display: "inline-block", width: 10, height: 10, borderRadius: 3, background: "#E0A458", marginRight: 6 } }), "Sin factura")),
      h("p", { className: "ct-note" }, "Total cobrado = lo que ha entrado en el mes (AimHarder, Caja y pagos externos), con IVA " + (sinEfectivo ? "y SIN los cobros en efectivo (filtro «Sin efectivo»)" : "e incluido el efectivo") + "; los pendientes no cuentan. Con factura = facturas emitidas guardadas en Drive › facturas › mes › Ingresos, por la fecha de la factura. Sin factura = total cobrado − con factura. Si una factura es de un servicio cobrado fuera del panel, «Sin factura» puede salir negativo: en ese caso revisa ese mes.")),
    h("section", { className: "ct-card" },
      h("div", { className: "ct-h" },
        h("h2", { className: "axis-display" }, `Detalle · ${monthLabel(mesSel)}`),
        h("input", { type: "month", className: "axis-input", style: { width: 160 }, value: mesSel, onChange: (e) => e.target.value && setMesSel(e.target.value) }),
        h("button", { className: "axis-btn ghost", style: { marginLeft: "auto" }, onClick: () => copiar("mes", resumenTexto(mesSel, selFilas)) }, copiado === "mes" ? "✓ Copiado" : "Copiar resumen para la gestoría")),
      h("div", { className: "ct-kpis", style: { marginBottom: 16 } },
        kpi("Total cobrado", eur(selFilas.total), sinEfectivo ? `${selFilas.nCobros} cobros · sin efectivo` : `${selFilas.nCobros} cobros · efectivo ${eur(selFilas.efectivo)}`, "#12211B"),
        kpi("Con factura", eur(selFilas.conFra), `${selFilas.nFras} facturas · base ${eur(selFilas.base)} + IVA ${eur(selFilas.iva)}`, C_GOOD),
        kpi("Sin factura", eur(selFilas.sinFra), `${pct(selFilas.sinFra, selFilas.total)} del total`, selFilas.sinFra < -0.005 ? C_BAD : "#D98E2B")),
      selFilas.lista.length === 0 ? h("div", { className: "ct-empty" }, listo ? "Sin facturas emitidas este mes." : "Entra en la Caja para ver las facturas.") : h("table", { className: "ct-table", style: { borderCollapse: "collapse", width: "100%", minWidth: 640 } },
        h("thead", null, h("tr", null, h("th", { style: { ...th, textAlign: "left" } }, "Fecha"), h("th", { style: { ...th, textAlign: "left" } }, "N.º"), h("th", { style: { ...th, textAlign: "left" } }, "Cliente"), h("th", { style: th }, "Base"), h("th", { style: th }, "IVA"), h("th", { style: th }, "Total"), h("th", { style: th }, ""))),
        h("tbody", null, selFilas.lista.map((f) => h("tr", { key: f.id },
          h("td", { style: { ...td, textAlign: "left", color: C_MUTED } }, fmtDMY(f.fecha)),
          h("td", { style: { ...td, textAlign: "left", fontWeight: 700 } }, f.numero || "s/n"),
          h("td", { style: { ...td, textAlign: "left", whiteSpace: "normal" } }, f.cliente, " ", h("span", { className: "ct-chip" + (/REVISAR/.test(f.notas) ? " warn" : f.iva_cents ? "" : " ok") }, /REVISAR/.test(f.notas) ? "Revisar" : f.iva_cents ? "Con IVA" : "Exenta"), /REVISAR/.test(f.notas) ? h("div", { style: { fontSize: 11.5, color: "#B45309" } }, f.notas) : null),
          h("td", { style: td }, eur(f.base_cents / 100)),
          h("td", { style: { ...td, color: C_MUTED } }, f.iva_cents ? eur(f.iva_cents / 100) : "–"),
          h("td", { style: { ...td, fontWeight: 800 } }, eur(f.total_cents / 100)),
          h("td", { style: td }, f.archivo_url && h("a", { href: f.archivo_url, target: "_blank", rel: "noopener", style: { fontSize: 12.5, color: "#2563EB", textDecoration: "none", fontWeight: 600 } }, "Abrir ↗"))))))));
}

// ---------- KPIs: el mes elegido en tarjetas y, al pulsar una, su evolución mes a mes
const KPI_DEF = [
  { id: "fact", t: "Facturación total", f: "eur", d: "Todo lo cobrado en el mes (con IVA).", c: "#2E7D4F" },
  { id: "ticket", t: "Ticket medio", f: "eur", d: "Facturación ÷ clientes que han pagado en el mes.", c: "#2F6F6D" },
  { id: "activos", t: "Clientes activos", f: "n", d: "Clientes con al menos una sesión hecha en el mes.", c: "#2563EB" },
  { id: "churn", t: "Churn rate", f: "pct", d: "De los activos del mes anterior, cuántos no han venido en este. Se calcula con el mes cerrado.", c: "#B23A3A", menosEsMejor: true },
  { id: "altas", t: "Clientes nuevos", f: "n", d: "Clientes que hacen su primera sesión en el mes.", c: "#7C3AED" },
  { id: "arpu", t: "Ingreso por cliente activo", f: "eur", d: "Facturación ÷ clientes activos.", c: "#0891B2" },
  { id: "ltv", t: "LTV", f: "eur", d: "Valor de vida de un cliente: ingreso mensual por cliente activo ÷ churn (media de los 3 últimos meses cerrados).", c: "#BE185D" },
  { id: "sesiones", t: "Sesiones impartidas", f: "n", d: "Sesiones hechas con al menos un cliente.", c: "#D97706" },
  { id: "frecuencia", t: "Frecuencia", f: "dec", d: "Asistencias ÷ clientes activos: veces que viene cada cliente al mes.", c: "#CA8A04" },
  { id: "ocupacion", t: "Ocupación de grupos", f: "pct", d: "Plazas ocupadas ÷ plazas ofertadas en las clases de grupo.", c: "#16A34A" },
  { id: "pendiente", t: "Pendiente de cobro", f: "eur", d: "Cobros del mes ya vencidos que siguen sin pagar.", c: "#E09B2D", menosEsMejor: true },
  { id: "resultado", t: "Resultado", f: "eur", d: "Facturación − gastos apuntados en Contabilidad (necesita la sesión de la Caja).", c: "#12211B" }
];
function kpiFmt(v, f) {
  if (v == null || !isFinite(v)) return "–";
  if (f === "eur") return v.toLocaleString("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
  if (f === "pct") return `${(v * 100).toLocaleString("es-ES", { maximumFractionDigits: 1 })} %`;
  if (f === "dec") return v.toLocaleString("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return Math.round(v).toLocaleString("es-ES");
}
function KpisTab({ payments, sessions, caja, nowMin }) {
  const h = React.createElement;
  const conta = useContaGastos(caja);
  const hoy = todayISO();
  const mesHoy = hoy.slice(0, 7);
  const [mes, setMes] = useState(mesHoy);
  const [kpi, setKpi] = useState("fact");
  const [hov, setHov] = useState(null);
  const mueve = (ym, n) => {
    const [y, m] = ym.split("-").map(Number);
    const d = new Date(y, m - 1 + n, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  };
  const datos = useMemo(() => {
    const hechas = sessions.filter((s) => s.date && isDone(s, hoy, nowMin));
    const nombres = (s) => String(s.client || "").split(",").map((x) => normName(x)).filter(Boolean);
    const primera = {};
    const porMes = {};
    for (const s of hechas) {
      const ym = s.date.slice(0, 7);
      (porMes[ym] = porMes[ym] || []).push(s);
      for (const n of nombres(s)) if (!primera[n] || s.date < primera[n]) primera[n] = s.date;
    }
    const pagosMes = {};
    for (const p of payments) {
      if (!(p.amt > 0) || !p.d) continue;
      (pagosMes[p.d.slice(0, 7)] = pagosMes[p.d.slice(0, 7)] || []).push(p);
    }
    const todos = [...Object.keys(porMes), ...Object.keys(pagosMes).filter((k) => pagosMes[k].some((p) => p.st === "fin"))].filter((k) => k <= mesHoy).sort();
    const inicio = todos[0] || mesHoy;
    // Métricas de un mes; «hasta» limita al día del mes (para comparar el mes en curso en igualdad).
    const calcula = (ym, hasta) => {
      const dentro = (d) => !hasta || Number(d.slice(8, 10)) <= hasta;
      const ses = (porMes[ym] || []).filter((s) => dentro(s.date));
      const activos = new Set();
      let asistencias = 0, sesiones = 0, plazas = 0, ocupadas = 0;
      for (const s of ses) {
        const ns = nombres(s);
        ns.forEach((n) => activos.add(n));
        asistencias += ns.length;
        if (ns.length) sesiones += 1;
        if (s.capacity > 1) { plazas += s.capacity; ocupadas += Math.min(s.capacity, Math.max(s.booked || 0, ns.length)); }
      }
      const pg = (pagosMes[ym] || []).filter((p) => dentro(p.d));
      const cobrados = pg.filter((p) => p.st === "fin");
      const fact = cobrados.reduce((a, p) => a + p.amt, 0);
      const pagadores = new Set(cobrados.map((p) => normName(p.cl)).filter(Boolean));
      const pendiente = pg.filter((p) => p.st === "pen" && p.d <= hoy).reduce((a, p) => a + p.amt, 0);
      let churn = null, baseChurn = 0;
      const ant = mueve(ym, -1);
      if (ym < mesHoy && ant >= inicio && porMes[ant]) {
        const antes = new Set(porMes[ant].flatMap(nombres));
        baseChurn = antes.size;
        if (antes.size) churn = [...antes].filter((n) => !activos.has(n)).length / antes.size;
      }
      const altas = ym === inicio ? null : [...activos].filter((n) => primera[n] && primera[n].slice(0, 7) === ym).length;
      let gastos = null;
      if (conta.cargado) {
        gastos = conta.gastos.filter((g) => g.fecha.startsWith(ym) && dentro(g.fecha)).reduce((a, g) => a + g.total_cents / 100, 0)
          + conta.cajaGastos.filter((g) => g.fecha.startsWith(ym) && dentro(g.fecha) && (!g.estado || g.estado === "pagado")).reduce((a, g) => a + g.total_cents / 100, 0);
      }
      return {
        fact, ticket: pagadores.size ? fact / pagadores.size : null, activos: activos.size, churn, baseChurn, altas,
        arpu: activos.size ? fact / activos.size : null, sesiones, frecuencia: activos.size ? asistencias / activos.size : null,
        ocupacion: plazas ? ocupadas / plazas : null, pendiente, resultado: gastos == null ? null : fact - gastos,
        pagadores: pagadores.size, cobros: cobrados.length
      };
    };
    const meses = [];
    for (let ym = inicio; ym <= mesHoy; ym = mueve(ym, 1)) meses.push(ym);
    const serie = {};
    for (const ym of meses) serie[ym] = calcula(ym);
    // LTV = ingreso mensual por cliente activo ÷ churn, con los 3 últimos meses cerrados que tengan una base
    // suficiente (al menos 15 activos el mes anterior; los primeros meses de datos falsearían la cifra).
    for (const ym of meses) {
      const ventana = meses.filter((m) => m <= ym && m < mesHoy && serie[m].churn != null && serie[m].baseChurn >= 15 && serie[m].arpu != null).slice(-3);
      const media = (k) => ventana.reduce((a, m) => a + serie[m][k], 0) / ventana.length;
      const churnMedio = ventana.length ? media("churn") : 0;
      serie[ym].ltv = churnMedio > 0 ? media("arpu") / churnMedio : null;
      serie[ym].vida = churnMedio > 0 ? 1 / churnMedio : null;
    }
    return { meses: meses.slice(-12), serie, calcula, inicio };
  }, [payments, sessions, nowMin, conta.cargado, conta.gastos, conta.cajaGastos]);

  const enCurso = mes === mesHoy;
  const actual = datos.serie[mes] || datos.calcula(mes);
  const anterior = mueve(mes, -1);
  const comparado = anterior >= datos.inicio ? datos.calcula(anterior, enCurso ? Number(hoy.slice(8, 10)) : null) : null;
  const def = KPI_DEF.find((k) => k.id === kpi) || KPI_DEF[0];
  const corto = (ym) => `${MESES_C[Number(ym.slice(5, 7)) - 1]} ${ym.slice(2, 4)}`;

  const delta = (k) => {
    const a = actual[k.id], b = k.id === "ltv" ? (datos.serie[anterior] || {}).ltv : comparado ? comparado[k.id] : null;
    if (a == null || b == null) return h("span", { className: "kp-delta" }, k.id === "churn" && enCurso ? "al cerrar el mes" : "sin comparación");
    const dif = a - b;
    if (Math.abs(dif) < 1e-9) return h("span", { className: "kp-delta" }, "= igual");
    const bueno = k.menosEsMejor ? dif < 0 : dif > 0;
    const txt = k.f === "pct" ? `${Math.abs(dif * 100).toLocaleString("es-ES", { maximumFractionDigits: 1 })} pts` : b ? `${Math.round(Math.abs(dif / Math.abs(b)) * 100)} %` : kpiFmt(Math.abs(dif), k.f);
    return h("span", { className: "kp-delta " + (bueno ? "bien" : "mal") }, `${dif > 0 ? "▲" : "▼"} ${txt}`);
  };
  const mini = (k) => {
    const vals = datos.meses.slice(-6).map((m) => datos.serie[m][k.id]);
    const max = Math.max(...vals.map((v) => v == null ? 0 : Math.abs(v)), 1e-9);
    return h("div", { className: "kp-mini", "aria-hidden": "true" }, vals.map((v, i) => h("i", { key: i, style: { height: `${v == null ? 6 : Math.max(8, Math.abs(v) / max * 100)}%`, background: v == null ? "#E3E9E6" : k.c, opacity: i === vals.length - 1 ? 1 : 0.35 } })));
  };

  // Gráfica de evolución del KPI elegido (mismo estilo que la de Contabilidad)
  const grafica = (() => {
    const W = 780, H = 300, izq = 50, der = 8, arriba = 30, abajo = 40;
    const alto = H - arriba - abajo;
    const vals = datos.meses.map((m) => datos.serie[m][def.id]);
    const nums = vals.filter((v) => v != null && isFinite(v));
    // Escala con números redondos; admite negativos (resultado)
    const maxD = Math.max(0, ...nums), minD = Math.min(0, ...nums);
    const rango0 = (maxD - minD) || 1;
    const bruto = rango0 / 4, mag = Math.pow(10, Math.floor(Math.log10(bruto)));
    const pasoY = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((x) => x >= bruto) || mag * 10;
    const maxV = Math.ceil(maxD / pasoY - 1e-9) * pasoY || pasoY, minV = Math.floor(minD / pasoY + 1e-9) * pasoY;
    const marcas = [];
    for (let v = minV; v <= maxV + pasoY / 2; v += pasoY) marcas.push(Math.round(v * 1e6) / 1e6);
    const y = (v) => arriba + (maxV - v) / (maxV - minV) * alto;
    const eje = (v) => def.f === "pct" ? `${Math.round(v * 100)} %` : Math.abs(v) >= 1e3 ? `${(v / 1e3).toLocaleString("es-ES", { maximumFractionDigits: 1 })} k` : v.toLocaleString("es-ES", { maximumFractionDigits: 1 });
    const paso = (W - izq - der) / Math.max(datos.meses.length, 1), bw = Math.min(34, paso * 0.5);
    // Barra con las esquinas del extremo redondeadas
    const barra = (x, v, fill, opacidad) => {
      const y0 = y(0), y1 = y(v), hh = Math.abs(y0 - y1);
      if (hh <= 0.5) return null;
      const r = Math.min(7, bw / 2, hh), d = v >= 0 ? 1 : -1;
      return h("path", { d: `M${x},${y0} V${y1 + d * r} Q${x},${y1} ${x + r},${y1} H${x + bw - r} Q${x + bw},${y1} ${x + bw},${y1 + d * r} V${y0} Z`, fill, opacity: opacidad });
    };
    const hv = hov != null ? datos.meses[hov] : null;
    const antes = hov != null && hov > 0 ? vals[hov - 1] : null;
    return h("div", { style: { position: "relative" } },
      h("svg", { viewBox: `0 0 ${W} ${H}`, width: "100%", role: "img", "aria-label": `Evolución de ${def.t}`, style: { display: "block", maxHeight: 360 }, onMouseLeave: () => setHov(null) },
        h("defs", null,
          h("linearGradient", { id: "kg-" + def.id, x1: 0, y1: 0, x2: 0, y2: 1 }, h("stop", { offset: "0%", stopColor: def.c, stopOpacity: 0.78 }), h("stop", { offset: "100%", stopColor: def.c, stopOpacity: 1 }))),
        marcas.map((v) => h("g", { key: v },
          h("line", { x1: izq, x2: W - der, y1: y(v), y2: y(v), stroke: v === 0 ? "#B9C6BF" : "#E6ECE9", strokeDasharray: v === 0 ? void 0 : "3 5" }),
          h("text", { x: izq - 8, y: y(v) + 4, textAnchor: "end", fontSize: 11, fill: C_MUTED }, eje(v)))),
        datos.meses.map((m, i) => {
          const v = vals[i], cx = izq + paso * i + paso / 2, sel = m === mes;
          return h("g", { key: m, style: { cursor: "pointer" }, onClick: () => setMes(m), onMouseEnter: () => setHov(i) },
            h("rect", { x: cx - paso / 2 + 2, y: 6, width: paso - 4, height: H - 12, rx: 12, fill: sel ? "#E3F0EF" : hov === i ? "#F4F7F5" : "transparent" }),
            v != null && barra(cx - bw / 2, v, v < 0 ? C_BAD : `url(#kg-${def.id})`, m === mesHoy ? 0.45 : sel || hov === i ? 1 : 0.88),
            h("text", { x: cx, y: v != null && v < 0 ? y(v) + 15 : (v == null ? y(0) : y(v)) - 8, textAnchor: "middle", fontSize: 11.5, fontWeight: sel ? 800 : 700, fill: sel ? C_INK : C_MUTED }, kpiFmt(v, def.f)),
            h("text", { x: cx, y: H - 15, textAnchor: "middle", fontSize: 12, fontWeight: sel ? 700 : 500, fill: sel ? "#2F6F6D" : C_MUTED }, corto(m) + (m === mesHoy ? "*" : "")));
        })),
      hv && h("div", { style: { position: "absolute", top: 4, left: `${Math.min(76, Math.max(2, (izq + paso * hov + paso / 2) / W * 100 - 9))}%`, background: "#12211B", color: "#fff", borderRadius: 12, padding: "9px 14px", fontSize: 12.5, boxShadow: "0 8px 22px rgba(18,33,27,.28)", pointerEvents: "none", minWidth: 160, lineHeight: 1.55 } },
        h("div", { style: { fontWeight: 700 } }, monthLabel(hv)),
        h("div", { style: { font: "700 22px/1.3 'Barlow Condensed','Barlow',sans-serif" } }, kpiFmt(vals[hov], def.f)),
        antes != null && vals[hov] != null && h("div", { style: { color: "rgba(255,255,255,.7)" } }, "Mes anterior: ", kpiFmt(antes, def.f))));
  })();
  const resumenGraf = (() => {
    const cerrados = datos.meses.filter((m) => m < mesHoy && datos.serie[m][def.id] != null);
    if (!cerrados.length) return null;
    const vals = cerrados.map((m) => datos.serie[m][def.id]);
    const media = vals.reduce((a, v) => a + v, 0) / vals.length;
    const mejor = cerrados.reduce((a, m) => (def.menosEsMejor ? datos.serie[m][def.id] < datos.serie[a][def.id] : datos.serie[m][def.id] > datos.serie[a][def.id]) ? m : a, cerrados[0]);
    return h("div", { style: { display: "flex", gap: 10, flexWrap: "wrap", marginTop: 6 } },
      h("span", { className: "ct-chip" }, h("i", { style: { display: "inline-block", width: 9, height: 9, borderRadius: 3, background: def.c, marginRight: 6 } }), def.t),
      h("span", { className: "ct-chip" }, `Media mensual: ${kpiFmt(media, def.f)}`),
      h("span", { className: "ct-chip ok" }, `Mejor mes: ${corto(mejor)} · ${kpiFmt(datos.serie[mejor][def.id], def.f)}`),
      def.id === "ltv" && actual.vida != null && h("span", { className: "ct-chip" }, `Un cliente dura de media ${kpiFmt(actual.vida, "dec")} meses`));
  })();

  return h("div", { className: "ct-page" },
    h("div", { className: "ct-bar" },
      h("div", { className: "ct-year" },
        h("button", { onClick: () => mes > datos.inicio && setMes(mueve(mes, -1)), "aria-label": "Mes anterior" }, "←"),
        h("b", { className: "axis-display", style: { minWidth: 170, textAlign: "center" } }, monthLabel(mes)),
        h("button", { onClick: () => mes < mesHoy && setMes(mueve(mes, 1)), "aria-label": "Mes siguiente" }, "→")),
      enCurso && h("span", { className: "ct-chip warn" }, `Mes en curso: datos hasta hoy, comparados con los mismos días de ${monthLabel(anterior).split(" ")[0].toLowerCase()}`)),
    h("div", { className: "kp-grid" }, KPI_DEF.map((k) => h("button", { key: k.id, type: "button", className: "kp-card" + (kpi === k.id ? " on" : ""), style: { "--k": k.c }, "aria-pressed": kpi === k.id, title: k.d, onClick: () => setKpi(k.id) },
      h("span", { className: "kp-t" }, k.t),
      h("span", { className: "kp-v" }, kpiFmt(actual[k.id], k.f)),
      h("span", { className: "kp-pie" }, delta(k), mini(k))))),
    h("section", { className: "ct-card" },
      h("div", { className: "ct-h" }, h("h2", { className: "axis-display" }, `Evolución · ${def.t}`), h("small", null, def.d)),
      grafica,
      resumenGraf,
      h("p", { className: "ct-note" }, `* Mes en curso. Datos desde ${monthLabel(datos.inicio).toLowerCase()}, que es desde cuando hay sincronización de AimHarder; los primeros meses pueden salir bajos o con muchos «nuevos». Pulsa una barra para ver ese mes en las tarjetas.`)));
}
// ---------- Banco y caja: cuánto dinero hay, a partir de un punto de partida (saldo en una fecha) editable
// Banco  = saldo de partida + cobros que no son en efectivo − gastos de Contabilidad que no son en efectivo.
// Efectivo = el mismo cálculo que la Caja (caja_config + cobros y gastos de la Caja).
function importeACents(txt) {
  let s = String(txt).replace(/[\s€]/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}
function TesoreriaTab({ payments, caja, irASync }) {
  const h = React.createElement;
  const conta = useContaGastos(caja);
  const sb = window.__cajaSb;
  const esAdmin = conta.listo && caja.rol === "admin";
  const hoy = todayISO();
  const [datos, setDatos] = useState(null); // { banco, efectivo, cobrosCaja }
  const [error, setError] = useState("");
  const [cuenta, setCuenta] = useState("banco");
  const [mesSel, setMesSel] = useState(hoy.slice(0, 7));
  const [editando, setEditando] = useState(null);
  const [form, setForm] = useState({ imp: "", fecha: "" });
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [todos, setTodos] = useState(false);

  const cargar = async () => {
    try {
      const [a, c, p] = await Promise.all([
        sb.from("axis_ajustes").select("valor").eq("clave", "banco_saldo_inicial").maybeSingle(),
        sb.from("caja_config").select("*").eq("id", 1).maybeSingle(),
        sb.from("caja_pagos").select("fecha,importe_cents,estado,cliente_nombre,concepto").range(0, 9999)
      ]);
      for (const r of [a, c, p]) if (r.error) throw r.error;
      const v = a.data && a.data.valor;
      setDatos({
        banco: v && v.fecha ? { cents: Number(v.cents) || 0, fecha: v.fecha } : null,
        efectivo: c.data ? { cents: c.data.saldo_inicial_efectivo_cents || 0, fecha: c.data.saldo_inicial_fecha || "" } : { cents: 0, fecha: "" },
        cobrosCaja: p.data || []
      });
      setError("");
    } catch (e) {
      setError("No se han podido leer los saldos (" + (e.message || e) + ").");
    }
  };
  useEffect(() => {
    if (!conta.listo) return;
    cargar();
    let t = null;
    const refrescar = () => { clearTimeout(t); t = setTimeout(cargar, 250); };
    const canal = sb.channel("axis-tesoreria")
      .on("postgres_changes", { event: "*", schema: "public", table: "caja_pagos" }, refrescar)
      .on("postgres_changes", { event: "*", schema: "public", table: "caja_config" }, refrescar)
      .subscribe();
    return () => { clearTimeout(t); sb.removeChannel(canal); };
  }, [conta.listo]);

  // Movimientos de cada cuenta desde su fecha de partida hasta hoy, con el saldo tras cada uno (en céntimos).
  const calcular = (punto, lista) => {
    if (!punto) return null;
    const movs = lista.filter((m) => m.fecha && m.cents && m.fecha >= (punto.fecha || "0000") && m.fecha <= hoy)
      .sort((a, b) => a.fecha.localeCompare(b.fecha) || b.cents - a.cents);
    let saldo = punto.cents;
    for (const m of movs) { saldo += m.cents; m.saldo = saldo; }
    const primero = (punto.fecha || (movs[0] && movs[0].fecha) || hoy).slice(0, 7);
    const meses = [];
    let ini = punto.cents;
    for (let ym = primero; ym <= hoy.slice(0, 7); ym = shiftMonth(ym, 1)) {
      const del = movs.filter((m) => m.fecha.startsWith(ym));
      const ent = del.reduce((a, m) => a + (m.cents > 0 ? m.cents : 0), 0);
      const sal = del.reduce((a, m) => a - (m.cents < 0 ? m.cents : 0), 0);
      meses.push({ ym, ini, ent, sal, fin: ini + ent - sal });
      ini += ent - sal;
    }
    return { punto, movs, meses, saldo };
  };

  const listaBanco = [];
  for (const p of payments) if (p.st === "fin" && p.met !== "efectivo") listaBanco.push({ fecha: p.d, cents: Math.round(p.amt * 100), texto: p.cl || p.co || "Cobro", sub: [p.co || p.cat, metodoLabel(p.met)].filter(Boolean).join(" · ") });
  for (const g of conta.gastos) if (g.forma_pago !== "efectivo") listaBanco.push({ fecha: g.fecha, cents: -g.total_cents, texto: g.proveedor || g.concepto, sub: g.concepto });
  const listaEfectivo = [];
  for (const c of datos ? datos.cobrosCaja : []) if (c.estado === "cobrado" && c.importe_cents > 0) listaEfectivo.push({ fecha: c.fecha, cents: c.importe_cents, texto: c.cliente_nombre || "Cobro", sub: c.concepto });
  for (const g of conta.cajaGastos) if (g.estado === "pagado") listaEfectivo.push({ fecha: g.fecha, cents: -g.total_cents, texto: g.concepto, sub: g.categoria });

  const banco = datos && calcular(datos.banco, listaBanco);
  const efectivo = datos && calcular(datos.efectivo, listaEfectivo);
  const sel = cuenta === "banco" ? banco : efectivo;
  const eur = (c) => eurC(c / 100);
  const gastosEfectivoFuera = conta.gastos.filter((g) => g.forma_pago === "efectivo" && datos && g.fecha >= (datos.efectivo.fecha || "0000"));

  const abrir = (k) => {
    const p = datos && datos[k];
    setForm({ imp: p ? String(p.cents / 100).replace(".", ",") : "", fecha: p && p.fecha ? p.fecha : hoy });
    setEditando(k);
    setMsg("");
  };
  const guardar = async (ev) => {
    ev.preventDefault();
    const cents = importeACents(form.imp);
    if (cents == null) { setMsg("Escribe un importe válido, por ejemplo 4.699,99"); return; }
    if (!form.fecha) { setMsg("Pon la fecha de ese saldo."); return; }
    setBusy(true);
    try {
      const ahora = new Date().toISOString();
      const r = editando === "banco"
        ? await sb.from("axis_ajustes").upsert({ clave: "banco_saldo_inicial", valor: { cents, fecha: form.fecha }, updated_at: ahora }).select()
        : await sb.from("caja_config").update({ saldo_inicial_efectivo_cents: cents, saldo_inicial_fecha: form.fecha, updated_at: ahora }).eq("id", 1).select();
      if (r.error) throw r.error;
      if (!r.data || !r.data.length) throw new Error("tu usuario no puede cambiarlo");
      await cargar();
      setEditando(null);
    } catch (e) {
      setMsg("No se ha guardado: " + (e.message || e));
    } finally {
      setBusy(false);
    }
  };

  const box = { background: "#fff", border: "1px solid #E3E9E6", borderRadius: 16, padding: "18px 20px", boxShadow: "0 1px 2px rgba(18,33,27,.04)" };
  const th = { padding: "9px 10px", borderBottom: "1px solid #E3E9E6", fontSize: 11.5, letterSpacing: ".06em", textTransform: "uppercase", fontWeight: 600, color: C_MUTED, textAlign: "right", whiteSpace: "nowrap" };
  const td = { padding: "10px", borderBottom: "1px solid #EDF1EF", fontSize: 14, textAlign: "right", whiteSpace: "nowrap" };
  const lbl = { fontSize: 12, color: C_MUTED, display: "grid", gap: 3 };

  if (!conta.listo) return h("div", { className: "ct-page" }, h("div", { style: { ...box, background: "#FFF7ED", borderColor: "#F3D9B5", fontSize: 13 } }, "Para ver cuánto dinero hay en el banco y en la caja, entra con tu usuario en la pestaña «Caja»."));
  if (!datos || !conta.cargado) return h("div", { className: "ct-page" }, h("div", { style: { ...box, fontSize: 13, color: error || conta.error ? C_BAD : C_MUTED } }, error || conta.error || "Cargando los saldos…"));

  const tarjeta = (k, titulo, calc, color) => h("div", { key: k, className: "ct-kpi", style: { "--k": color } },
    h("div", { className: "t" }, titulo),
    h("div", { className: "v", style: { color: calc && calc.saldo < 0 ? C_BAD : C_INK } }, calc ? eur(calc.saldo) : "–"),
    h("div", { style: { fontSize: 12.5, color: C_MUTED, marginTop: 4 } }, calc
      ? `Partida: ${eur(calc.punto.cents)}${calc.punto.fecha ? " el " + fmtDMY(calc.punto.fecha) : ""}`
      : "Sin punto de partida"),
    esAdmin && h("button", { type: "button", className: "axis-btn ghost", style: { padding: "3px 10px", fontSize: 12, marginTop: 8 }, onClick: () => abrir(k) }, calc ? "Editar punto de partida" : "Poner punto de partida"));

  const delMes = sel ? sel.movs.filter((m) => m.fecha.startsWith(mesSel)).reverse() : [];

  return h("div", { className: "ct-page" },
    error && h("div", { style: { ...box, color: C_BAD, fontSize: 13 } }, error),
    !payments.length && h("div", { style: { ...box, background: "#FFF7ED", borderColor: "#F3D9B5", fontSize: 13 } }, "No hay cobros cargados en este dispositivo, así que el saldo del banco está incompleto. ", irASync && h("button", { type: "button", className: "axis-btn ghost", style: { padding: "3px 10px", fontSize: 12 }, onClick: irASync }, "Ir a Sincronización")),
    h("div", { className: "ct-kpis" },
      h("div", { className: "ct-kpi", style: { "--k": "#12211B" } },
        h("div", { className: "t" }, "Dinero total ahora"),
        h("div", { className: "v" }, banco && efectivo ? eur(banco.saldo + efectivo.saldo) : "–"),
        h("div", { style: { fontSize: 12.5, color: C_MUTED, marginTop: 4 } }, `Banco + efectivo, a ${fmtDMY(hoy)}`)),
      tarjeta("banco", "En el banco", banco, "#2F6F6D"),
      tarjeta("efectivo", "Efectivo en caja", efectivo, "#2E7D4F")),
    editando && h("form", { onSubmit: guardar, style: { ...box, display: "grid", gap: 10 } },
      h("h2", { className: "axis-display", style: { margin: 0, fontSize: 20, textTransform: "uppercase" } }, editando === "banco" ? "Punto de partida del banco" : "Punto de partida del efectivo"),
      h("p", { style: { margin: 0, fontSize: 13, color: C_MUTED } }, "Escribe cuánto había y qué día. Se cuentan los movimientos de ese día en adelante.", editando === "efectivo" ? " Es el mismo «Efectivo inicial» de la Caja: se cambia en los dos sitios." : ""),
      h("div", { style: { display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" } },
        h("label", { style: lbl }, "Saldo (€)", h("input", { className: "axis-input", inputMode: "decimal", value: form.imp, autoFocus: true, onChange: (e) => setForm({ ...form, imp: e.target.value }) })),
        h("label", { style: lbl }, "Fecha", h("input", { type: "date", className: "axis-input", value: form.fecha, max: hoy, onChange: (e) => setForm({ ...form, fecha: e.target.value }) })),
        h("button", { type: "submit", className: "axis-btn primary", disabled: busy }, busy ? "Guardando…" : "Guardar"),
        h("button", { type: "button", className: "axis-btn ghost", onClick: () => setEditando(null) }, "Cancelar")),
      msg && h("div", { style: { fontSize: 13, color: C_BAD } }, msg)),
    h("div", { className: "ct-bar" },
      h("span", { className: "ct-seg" }, [["banco", "Banco"], ["efectivo", "Efectivo"]].map(([v, t]) => h("button", { key: v, type: "button", className: cuenta === v ? "on" : "", onClick: () => { setCuenta(v); setTodos(false); } }, t)))),
    !sel ? h("div", { style: { ...box, fontSize: 13, color: C_MUTED } }, "Pon el punto de partida para ver los movimientos.") : h(React.Fragment, null,
      h("section", { style: { ...box, overflowX: "auto" } },
        h("h2", { className: "axis-display", style: { margin: "0 0 12px", fontSize: 22, textTransform: "uppercase" } }, "Mes a mes"),
        h("table", { style: { borderCollapse: "collapse", width: "100%", minWidth: 520 } },
          h("thead", null, h("tr", null, h("th", { style: { ...th, textAlign: "left" } }, "Mes"), ["Había", "Entradas", "Salidas", "Queda"].map((t) => h("th", { key: t, style: th }, t)))),
          h("tbody", null, [...sel.meses].reverse().map((m) => h("tr", { key: m.ym, onClick: () => { setMesSel(m.ym); setTodos(false); }, style: { cursor: "pointer", background: m.ym === mesSel ? "#F4F7F5" : void 0 } },
            h("td", { style: { ...td, textAlign: "left", fontWeight: 700 } }, monthLabel(m.ym)),
            h("td", { style: { ...td, color: C_MUTED } }, eur(m.ini)),
            h("td", { style: { ...td, color: C_GOOD } }, m.ent ? "+" + eur(m.ent) : "–"),
            h("td", { style: { ...td, color: C_BAD } }, m.sal ? "−" + eur(m.sal) : "–"),
            h("td", { style: { ...td, fontWeight: 800, color: m.fin < 0 ? C_BAD : C_INK } }, eur(m.fin))))))),
      h("section", { style: box },
        h("h2", { className: "axis-display", style: { margin: "0 0 10px", fontSize: 20, textTransform: "uppercase" } }, `Movimientos · ${monthLabel(mesSel)}`),
        delMes.length === 0 ? h("p", { style: { margin: 0, fontSize: 13, color: C_MUTED } }, "Sin movimientos este mes.") : h("div", null,
          (todos ? delMes : delMes.slice(0, 30)).map((m, i) => h("div", { key: i, style: { display: "grid", gridTemplateColumns: "64px minmax(0, 1fr) auto", gap: 10, alignItems: "center", fontSize: 13, padding: "7px 0", borderBottom: "1px solid #EDF1EF" } },
            h("span", { style: { color: C_MUTED } }, fmtDMY(m.fecha)),
            h("span", null, h("b", null, m.texto), h("div", { style: { fontSize: 11, color: C_MUTED } }, m.sub)),
            h("span", { style: { textAlign: "right", whiteSpace: "nowrap" } }, h("b", { style: { color: m.cents < 0 ? C_BAD : C_GOOD } }, (m.cents < 0 ? "−" : "+") + eur(Math.abs(m.cents))), h("div", { style: { fontSize: 11, color: C_MUTED } }, "queda " + eur(m.saldo))))),
          delMes.length > 30 && !todos && h("button", { type: "button", className: "axis-btn ghost", style: { marginTop: 10 }, onClick: () => setTodos(true) }, `Ver los ${delMes.length}`)))),
    gastosEfectivoFuera.length > 0 && h("div", { style: { ...box, background: "#FFF7ED", borderColor: "#F3D9B5", fontSize: 13 } }, `Hay ${gastosEfectivoFuera.length} gasto(s) de Contabilidad marcados como «Efectivo» que no restan de la caja. Si salieron de la caja, apúntalos en la pestaña «Caja».`),
    h("p", { style: { margin: 0, fontSize: 12, color: C_MUTED, lineHeight: 1.5 } }, "Banco = punto de partida + cobros que no son en efectivo (por fecha de cobro) − gastos de Contabilidad que no son en efectivo (por fecha de la factura). Efectivo = lo mismo que la Caja. Lo que no esté apuntado (impuestos, nóminas, comisiones, ingresos de efectivo en el banco…) no se cuenta: si no cuadra con el banco, apúntalo en «Gastos» o actualiza el punto de partida con el saldo real de hoy."));
}

function ContabilidadTab({ payments, areaDe, caja, vista, irASync }) {
  const h = React.createElement;
  const conta = useContaGastos(caja);
  const esGastos = vista === "gastos";
  const hoy = todayISO();
  const [anio, setAnio] = useState(hoy.slice(0, 4));
  const [conIva, setConIva] = useState(true);
  const [sinEfectivo, setSinEfectivo] = useState(false);
  const [mesSel, setMesSel] = useState(hoy.slice(0, 7));
  const [hov, setHov] = useState(null);
  const vacio = () => ({ fecha: todayISO(), concepto: "", proveedor: "", categoria: CATEGORIAS_CONTA[0], total: "", iva: "21", forma_pago: "banco", factura: "", archivo_url: "", notas: "" });
  const [form, setForm] = useState(vacio);
  const [editId, setEditId] = useState(null);
  const [msg, setMsg] = useState({ ok: true, t: "" });
  const [busy, setBusy] = useState(false);

  // Movimientos: ingresos cobrados y gastos, cada uno con su base, IVA y total.
  const movs = useMemo(() => {
    const m = [];
    for (const p of payments) {
      if (p.st !== "fin" || !(p.amt > 0) || !p.d) continue;
      const rate = ivaDeCobro(p, areaDe);
      const base = p.amt / (1 + rate);
      m.push({ tipo: "in", fecha: p.d, total: p.amt, base, iva: p.amt - base, efectivo: p.met === "efectivo", area: areaDe(p).area, concepto: p.co || p.cat, quien: p.cl });
    }
    for (const g of conta.gastos) m.push({ tipo: "out", fecha: g.fecha, total: g.total_cents / 100, base: g.base_cents / 100, iva: g.iva_cents / 100, efectivo: g.forma_pago === "efectivo", cat: g.categoria, concepto: g.concepto, quien: g.proveedor, g });
    for (const g of conta.cajaGastos) {
      if (g.estado && g.estado !== "pagado") continue;
      m.push({ tipo: "out", fecha: g.fecha, total: g.total_cents / 100, base: g.base_cents / 100, iva: g.iva_cents / 100, efectivo: true, cat: g.categoria, concepto: g.concepto, quien: g.proveedor, caja: true });
    }
    return m;
  }, [payments, areaDe, conta.gastos, conta.cajaGastos]);
  const visibles = movs.filter((x) => !sinEfectivo || !x.efectivo);
  const imp = (x) => conIva ? x.total : x.base;

  // Tabla por mes del año elegido + acumulado
  const filas = MESES_C.map((nombre, i) => {
    const ym = `${anio}-${String(i + 1).padStart(2, "0")}`;
    const del = visibles.filter((x) => x.fecha.startsWith(ym));
    const ing = del.filter((x) => x.tipo === "in"), gas = del.filter((x) => x.tipo === "out");
    const s = (xs, f) => xs.reduce((a, x) => a + f(x), 0);
    return { ym, nombre, ingresos: s(ing, imp), gastos: s(gas, imp), ivaRep: s(ing, (x) => x.iva), ivaSop: s(gas, (x) => x.iva) };
  });
  let acum = 0;
  for (const f of filas) {
    f.resultado = f.ingresos - f.gastos;
    acum += f.resultado;
    f.acumulado = acum;
  }
  const tot = (k) => filas.reduce((a, f) => a + f[k], 0);
  const trimestres = [0, 1, 2, 3].map((q) => {
    const fs = filas.slice(q * 3, q * 3 + 3);
    const rep = fs.reduce((a, f) => a + f.ivaRep, 0), sop = fs.reduce((a, f) => a + f.ivaSop, 0);
    return { q: q + 1, rep, sop, neto: rep - sop };
  });

  // Detalle del mes elegido
  const delMes = visibles.filter((x) => x.fecha.startsWith(mesSel));
  const ingMes = {};
  for (const x of delMes.filter((x2) => x2.tipo === "in")) {
    const k = ingMes[x.area] = ingMes[x.area] || { n: 0, total: 0, base: 0, iva: 0 };
    k.n += 1;
    k.total += x.total;
    k.base += x.base;
    k.iva += x.iva;
  }
  const gasMes = delMes.filter((x) => x.tipo === "out").sort((a, b) => b.fecha.localeCompare(a.fecha));

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const enviar = async (ev) => {
    ev.preventDefault();
    const total = parseFloat(String(form.total).replace(",", "."));
    if (!form.concepto.trim() || !(total > 0)) {
      setMsg({ ok: false, t: "Pon un concepto y un importe mayor que 0." });
      return;
    }
    setBusy(true);
    try {
      await conta.api.guardar({ ...form, total }, editId);
      setMsg({ ok: true, t: editId ? "Gasto actualizado." : "Gasto a\xF1adido." });
      setForm(vacio());
      setEditId(null);
    } catch (e) {
      setMsg({ ok: false, t: e.message || String(e) });
    } finally {
      setBusy(false);
    }
  };
  const editar = (g) => {
    setEditId(g.id);
    setForm({ fecha: g.fecha, concepto: g.concepto, proveedor: g.proveedor, categoria: g.categoria, total: String(g.total_cents / 100).replace(".", ","), iva: String(g.iva_rate), forma_pago: g.forma_pago, factura: g.factura, archivo_url: g.archivo_url, notas: g.notas });
    setMsg({ ok: true, t: "" });
  };
  const borrar = async (g) => {
    if (!window.confirm(`\xBFEliminar el gasto \xAB${g.concepto}\xBB de ${eurC(g.total_cents / 100)}?`)) return;
    try {
      await conta.api.borrar(g.id);
    } catch (e) {
      setMsg({ ok: false, t: e.message || String(e) });
    }
  };

  const box = { background: "#fff", border: "1px solid #E3E9E6", borderRadius: 16, padding: "18px 20px", overflowX: "auto", boxShadow: "0 1px 2px rgba(18,33,27,.04)" };
  const th = { padding: "9px 10px", borderBottom: "1px solid #E3E9E6", fontSize: 11.5, letterSpacing: ".06em", textTransform: "uppercase", fontWeight: 600, color: C_MUTED, textAlign: "right", whiteSpace: "nowrap" };
  const td = { padding: "10px", borderBottom: "1px solid #EDF1EF", fontSize: 14, textAlign: "right", whiteSpace: "nowrap" };
  const lbl = { fontSize: 12, color: C_MUTED, display: "grid", gap: 3 };
  const seg = (opciones, valor, setValor) => h("span", { className: "ct-seg" }, opciones.map(([v, t]) => h("button", { key: String(v), type: "button", className: valor === v ? "on" : "", onClick: () => setValor(v) }, t)));
  const color = (n) => n < 0 ? C_BAD : C_GOOD;
  const etiquetaImp = conIva ? "con IVA" : "sin IVA (base)";
  // Gráfico: barras de ingresos y gastos por mes. El resultado de cada mes va como cifra bajo el mes.
  const grafico = (() => {
    const W = 780, H = 300, izq = 44, der = 8, arriba = 14, abajo = 58;
    const alto = H - arriba - abajo;
    const maxDatos = Math.max(1, ...filas.map((f) => Math.max(f.ingresos, f.gastos)));
    // Escala con números redondos (0, 5 k, 10 k…)
    const paso0 = maxDatos / 4, mag = Math.pow(10, Math.floor(Math.log10(paso0)));
    const pasoNice = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((x) => x >= paso0) || mag * 10;
    const maxV = pasoNice * Math.ceil(maxDatos / pasoNice);
    const marcas = Array.from({ length: Math.round(maxV / pasoNice) + 1 }, (_, k) => k * pasoNice);
    const y = (v) => arriba + (1 - v / maxV) * alto;
    const paso = (W - izq - der) / 12, bw = Math.min(20, paso * 0.3);
    const kfmt = (v) => v >= 1e3 ? `${(v / 1e3).toFixed(v % 1e3 ? 1 : 0).replace(".", ",")} k` : String(Math.round(v));
    const kres = (v) => `${v < 0 ? "−" : "+"}${kfmt(Math.abs(v))}`;
    // Barra con las esquinas de arriba redondeadas
    const barra = (x, v, fill) => {
      const hh = y(0) - y(v);
      if (hh <= 0.5) return null;
      const r = Math.min(6, bw / 2, hh);
      return h("path", { d: `M${x},${y(0)} V${y(v) + r} Q${x},${y(v)} ${x + r},${y(v)} H${x + bw - r} Q${x + bw},${y(v)} ${x + bw},${y(v) + r} V${y(0)} Z`, fill });
    };
    const hf = hov != null ? filas[hov] : null;
    return h("div", { style: { margin: "6px 0 14px", position: "relative" } },
      h("svg", { viewBox: `0 0 ${W} ${H}`, width: "100%", role: "img", "aria-label": `Ingresos y gastos por mes de ${anio}`, style: { display: "block", maxHeight: 340 }, onMouseLeave: () => setHov(null) },
        h("defs", null,
          h("linearGradient", { id: "cg-ing", x1: 0, y1: 0, x2: 0, y2: 1 }, h("stop", { offset: "0%", stopColor: "#3FA36B" }), h("stop", { offset: "100%", stopColor: "#2E7D4F" })),
          h("linearGradient", { id: "cg-gas", x1: 0, y1: 0, x2: 0, y2: 1 }, h("stop", { offset: "0%", stopColor: "#D45A5A" }), h("stop", { offset: "100%", stopColor: "#B23A3A" }))),
        marcas.map((v) => h("g", { key: v },
          h("line", { x1: izq, x2: W - der, y1: y(v), y2: y(v), stroke: v === 0 ? "#B9C6BF" : "#E6ECE9", strokeDasharray: v === 0 ? void 0 : "3 5" }),
          h("text", { x: izq - 8, y: y(v) + 4, textAnchor: "end", fontSize: 11, fill: C_MUTED }, kfmt(v)))),
        filas.map((f, i) => {
          const cx = izq + paso * i + paso / 2;
          const activo = f.ym === mesSel, hay = f.ingresos || f.gastos;
          return h("g", { key: f.ym, style: { cursor: "pointer" }, onClick: () => setMesSel(f.ym), onMouseEnter: () => setHov(i) },
            h("rect", { x: cx - paso / 2 + 2, y: arriba - 4, width: paso - 4, height: alto + abajo + 4 - 6, rx: 10, fill: activo ? "#E3F0EF" : hov === i ? "#F4F7F5" : "transparent" }),
            barra(cx - bw - 2, f.ingresos, "url(#cg-ing)"),
            barra(cx + 2, f.gastos, "url(#cg-gas)"),
            h("text", { x: cx, y: y(0) + 20, textAnchor: "middle", fontSize: 12, fontWeight: activo ? 700 : 500, fill: activo ? "#2F6F6D" : C_MUTED }, f.nombre),
            hay ? h("text", { x: cx, y: y(0) + 38, textAnchor: "middle", fontSize: 11.5, fontWeight: 700, fill: f.resultado < 0 ? C_BAD : C_GOOD }, kres(f.resultado)) : null);
        })),
      hf && (hf.ingresos || hf.gastos) && h("div", { style: { position: "absolute", top: 6, left: `${Math.min(78, Math.max(2, (izq + paso * hov + paso / 2) / W * 100 - 8))}%`, background: "#12211B", color: "#fff", borderRadius: 12, padding: "9px 13px", fontSize: 12.5, boxShadow: "0 8px 22px rgba(18,33,27,.28)", pointerEvents: "none", minWidth: 150, lineHeight: 1.55 } },
        h("div", { style: { fontWeight: 700, marginBottom: 2 } }, `${hf.nombre} ${anio}`),
        h("div", null, h("span", { style: { color: "#8FD3A8" } }, "● "), "Ingresos ", h("b", { style: { float: "right", marginLeft: 14 } }, eurC(hf.ingresos))),
        h("div", null, h("span", { style: { color: "#F09A9A" } }, "● "), "Gastos ", h("b", { style: { float: "right", marginLeft: 14 } }, eurC(hf.gastos))),
        h("div", { style: { borderTop: "1px solid rgba(255,255,255,.2)", marginTop: 4, paddingTop: 4 } }, "Resultado ", h("b", { style: { float: "right", marginLeft: 14, color: hf.resultado < 0 ? "#F09A9A" : "#8FD3A8" } }, eurC(hf.resultado)))),
      h("div", { style: { display: "flex", gap: 10, fontSize: 12.5, color: C_MUTED, flexWrap: "wrap", marginTop: 4 } },
        h("span", { className: "ct-chip" }, h("i", { style: { display: "inline-block", width: 9, height: 9, borderRadius: 3, background: "#2E7D4F", marginRight: 6 } }), "Ingresos"),
        h("span", { className: "ct-chip" }, h("i", { style: { display: "inline-block", width: 9, height: 9, borderRadius: 3, background: "#B23A3A", marginRight: 6 } }), "Gastos"),
        h("span", { className: "ct-chip" }, "Cifra bajo cada mes = resultado (ingresos − gastos)")));
  })();

  return h("div", { className: "ct-page" },
    !esGastos && h("div", { className: "ct-bar" },
      h("div", { className: "ct-year" },
        h("button", { onClick: () => setAnio(String(Number(anio) - 1)), "aria-label": "A\xF1o anterior" }, "←"),
        h("b", { className: "axis-display" }, anio),
        h("button", { onClick: () => setAnio(String(Number(anio) + 1)), "aria-label": "A\xF1o siguiente" }, "→")),
      seg([[false, "Todo"], [true, "Sin efectivo"]], sinEfectivo, setSinEfectivo),
      seg([[true, "Con IVA"], [false, "Sin IVA"]], conIva, setConIva)),
    esGastos && h("p", { style: { margin: 0, fontSize: 13, color: C_MUTED } }, "Las facturas de la carpeta «Gastos» de Drive se apuntan solas al pulsar «Sincronizar ahora». ", irASync && h("button", { type: "button", className: "axis-btn ghost", style: { padding: "3px 10px", fontSize: 12 }, onClick: irASync }, "Ir a Sincronización")),
    !conta.listo && h("div", { style: { ...box, background: "#FFF7ED", borderColor: "#F3D9B5", fontSize: 13 } }, "Para ver y apuntar los gastos, entra con tu usuario en la pesta\xF1a \xABCaja\xBB. Mientras tanto solo se ven los ingresos."),
    conta.error && h("div", { style: { ...box, color: C_BAD, fontSize: 13 } }, conta.error),
    !esGastos && h("section", { style: box },
      h("div", { className: "ct-kpis", style: { marginBottom: 14 } },
        [["Ingresos cobrados", tot("ingresos"), C_INK, C_GOOD], ["Gastos", tot("gastos"), C_INK, C_BAD], ["Resultado", tot("resultado"), color(tot("resultado")), "#12211B"], ["IVA a pagar (rep. − sop.)", tot("ivaRep") - tot("ivaSop"), C_INK, "#D98E2B"]].map(([t, v, c, k]) => h("div", { key: t, className: "ct-kpi", style: { "--k": k } }, h("div", { className: "t" }, t, " \xB7 ", anio), h("div", { className: "v", style: { color: c } }, eurC(v))))),
      grafico,
      h("div", { style: { overflowX: "auto" } }, h("table", { style: { borderCollapse: "collapse", width: "100%", minWidth: 760 } },
        h("thead", null, h("tr", null, h("th", { style: { ...th, textAlign: "left" } }, "Mes"), h("th", { style: th }, "Ingresos"), h("th", { style: th }, "Gastos"), h("th", { style: th }, "Resultado"), h("th", { style: th }, "Acumulado"), h("th", { style: th }, "IVA repercutido"), h("th", { style: th }, "IVA soportado"), h("th", { style: th }, "IVA neto"))),
        h("tbody", null, filas.map((f) => h("tr", { key: f.ym, onClick: () => setMesSel(f.ym), style: { cursor: "pointer", background: f.ym === mesSel ? "#F4F7F5" : void 0 }, title: "Ver el detalle del mes" },
          h("td", { style: { ...td, textAlign: "left", fontWeight: 700 } }, f.nombre),
          h("td", { style: td }, f.ingresos ? eurC(f.ingresos) : "–"),
          h("td", { style: td }, f.gastos ? eurC(f.gastos) : "–"),
          h("td", { style: { ...td, fontWeight: 700, color: f.ingresos || f.gastos ? color(f.resultado) : C_MUTED } }, f.ingresos || f.gastos ? eurC(f.resultado) : "–"),
          h("td", { style: { ...td, color: color(f.acumulado) } }, eurC(f.acumulado)),
          h("td", { style: { ...td, color: C_MUTED } }, f.ivaRep ? eurC(f.ivaRep) : "–"),
          h("td", { style: { ...td, color: C_MUTED } }, f.ivaSop ? eurC(f.ivaSop) : "–"),
          h("td", { style: td }, f.ivaRep || f.ivaSop ? eurC(f.ivaRep - f.ivaSop) : "–"))),
          h("tr", null, h("td", { style: { ...td, textAlign: "left", fontWeight: 800, borderTop: "2px solid #12211B" } }, "Total"), ...["ingresos", "gastos", "resultado"].map((k) => h("td", { key: k, style: { ...td, fontWeight: 800, borderTop: "2px solid #12211B" } }, eurC(tot(k)))), h("td", { style: { ...td, borderTop: "2px solid #12211B" } }), ...["ivaRep", "ivaSop"].map((k) => h("td", { key: k, style: { ...td, fontWeight: 700, borderTop: "2px solid #12211B" } }, eurC(tot(k)))), h("td", { style: { ...td, fontWeight: 800, borderTop: "2px solid #12211B" } }, eurC(tot("ivaRep") - tot("ivaSop"))))))),
      h("p", { style: { margin: "10px 0 0", fontSize: 12, color: C_MUTED } }, `Importes ${etiquetaImp}${sinEfectivo ? ", sin los cobros ni los gastos en efectivo" : ", incluido el efectivo"}. Ingresos = lo cobrado (AimHarder, Caja y externos) por fecha de cobro; los pendientes no cuentan. El IVA de los ingresos se calcula con las reglas del panel (21 %; 0 % fisioterapia, nutrici\xF3n, psicolog\xEDa y valoraci\xF3n inicial suelta). Pulsa un mes para ver su detalle.`)),
    !esGastos && h("section", { style: box },
      h("h2", { className: "axis-display", style: { margin: "0 0 12px", fontSize: 22, textTransform: "uppercase" } }, `IVA por trimestre \xB7 ${anio}`),
      h("table", { style: { borderCollapse: "collapse", minWidth: 420 } },
        h("thead", null, h("tr", null, h("th", { style: { ...th, textAlign: "left" } }, "Trimestre"), h("th", { style: th }, "Repercutido"), h("th", { style: th }, "Soportado"), h("th", { style: th }, "A pagar / (a compensar)"))),
        h("tbody", null, trimestres.map((t) => h("tr", { key: t.q }, h("td", { style: { ...td, textAlign: "left", fontWeight: 700 } }, `${t.q}T`), h("td", { style: td }, eurC(t.rep)), h("td", { style: td }, eurC(t.sop)), h("td", { style: { ...td, fontWeight: 700, color: t.neto < 0 ? C_GOOD : C_INK } }, eurC(t.neto)))))),
      h("p", { style: { margin: "8px 0 0", fontSize: 12, color: C_MUTED } }, "Orientativo (seg\xFAn el filtro de efectivo elegido). La declaraci\xF3n la confirma la gestor\xEDa.")),
    h("section", { style: box },
      h("div", { style: { display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 10 } },
        h("h2", { className: "axis-display", style: { margin: 0, fontSize: 20, textTransform: "uppercase" } }, `${esGastos ? "Gastos" : "Ingresos del mes"} \xB7 ${monthLabel(mesSel)}`),
        h("input", { type: "month", className: "axis-input", style: { width: 160 }, value: mesSel, onChange: (e) => e.target.value && setMesSel(e.target.value) }),
        esGastos && h("b", { style: { marginLeft: "auto", fontSize: 18 } }, eurC(gasMes.reduce((a, x) => a + x.total, 0)), h("span", { style: { fontSize: 12, fontWeight: 400, color: C_MUTED } }, " con IVA"))),
      h("div", { style: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 18 } },
        !esGastos && h("div", null,
          h("h3", { style: { margin: "0 0 6px", fontSize: 15 } }, "Ingresos cobrados"),
          Object.keys(ingMes).length === 0 ? h("p", { style: { fontSize: 13, color: C_MUTED } }, "Sin ingresos este mes.") : h("table", { style: { borderCollapse: "collapse", width: "100%" } },
            h("thead", null, h("tr", null, h("th", { style: { ...th, textAlign: "left" } }, "Categor\xEDa"), h("th", { style: th }, "Cobros"), h("th", { style: th }, "Base"), h("th", { style: th }, "IVA"), h("th", { style: th }, "Total"))),
            h("tbody", null, Object.entries(ingMes).sort((a, b) => b[1].total - a[1].total).map(([a, k]) => h("tr", { key: a }, h("td", { style: { ...td, textAlign: "left", fontWeight: 600, color: AREA_COLOR[a] } }, a), h("td", { style: td }, k.n), h("td", { style: td }, eurC(k.base)), h("td", { style: { ...td, color: C_MUTED } }, eurC(k.iva)), h("td", { style: { ...td, fontWeight: 700 } }, eurC(k.total))))))),
        esGastos && h("div", null,
          gasMes.length === 0 ? h("p", { style: { fontSize: 13, color: C_MUTED } }, conta.listo ? "Sin gastos este mes." : "Entra en la Caja para ver los gastos.") : h("div", null, gasMes.map((x, i) => h("div", { key: (x.g && x.g.id) || "c" + i, style: { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 13, padding: "6px 0", borderBottom: "1px solid #EDF1EF" } },
            h("span", { style: { color: C_MUTED, minWidth: 64 } }, fmtDMY(x.fecha)),
            h("span", { style: { flex: "1 1 160px" } }, h("b", null, x.concepto), x.quien ? ` \xB7 ${x.quien}` : "", h("div", { style: { fontSize: 11, color: C_MUTED } }, x.cat, x.caja ? " \xB7 Caja (efectivo)" : x.efectivo ? " \xB7 efectivo" : "", x.g && x.g.factura ? ` \xB7 Fra. ${x.g.factura}` : "", x.g && Number(x.g.iva_rate) ? ` \xB7 IVA ${x.g.iva_rate} %` : "")),
            x.g && x.g.archivo_url && h("a", { href: x.g.archivo_url, target: "_blank", rel: "noopener", style: { fontSize: 12, color: "#2563EB" } }, "Factura ↗"),
            h("b", null, eurC(imp(x))),
            x.g && caja.puedeEditar && h("button", { type: "button", className: "axis-btn ghost", style: { padding: "2px 8px", fontSize: 12 }, onClick: () => editar(x.g) }, "Editar"),
            x.g && caja.puedeEditar && h("button", { type: "button", className: "axis-btn ghost", style: { padding: "2px 8px", fontSize: 12, color: C_BAD }, onClick: () => borrar(x.g) }, "Eliminar"))))))),
    esGastos && conta.listo && caja.puedeEditar && h("section", { style: box },
      h("h2", { className: "axis-display", style: { margin: "0 0 10px", fontSize: 20, textTransform: "uppercase" } }, editId ? "Editar gasto" : "A\xF1adir gasto"),
      h("form", { onSubmit: enviar, style: { display: "grid", gap: 10 } },
        h("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10 } },
          h("label", { style: lbl }, "Fecha", h("input", { type: "date", className: "axis-input", value: form.fecha, onChange: set("fecha"), required: true })),
          h("label", { style: lbl }, "Concepto", h("input", { className: "axis-input", value: form.concepto, onChange: set("concepto"), required: true, placeholder: "p. ej. Luz noviembre" })),
          h("label", { style: lbl }, "Proveedor", h("input", { className: "axis-input", value: form.proveedor, onChange: set("proveedor") })),
          h("label", { style: lbl }, "Categor\xEDa", h("select", { className: "axis-input", value: form.categoria, onChange: set("categoria") }, CATEGORIAS_CONTA.map((c) => h("option", { key: c, value: c }, c)))),
          h("label", { style: lbl }, "Total con IVA (€)", h("input", { className: "axis-input", inputMode: "decimal", value: form.total, onChange: set("total"), required: true, placeholder: "121,00" })),
          h("label", { style: lbl }, "IVA (%)", h("select", { className: "axis-input", value: form.iva, onChange: set("iva") }, ["21", "10", "4", "0"].map((v) => h("option", { key: v, value: v }, v + " %")))),
          h("label", { style: lbl }, "Forma de pago", h("select", { className: "axis-input", value: form.forma_pago, onChange: set("forma_pago") }, FORMAS_GASTO.map(([v, t]) => h("option", { key: v, value: v }, t)))),
          h("label", { style: lbl }, "N.\xBA de factura", h("input", { className: "axis-input", value: form.factura, onChange: set("factura") })),
          h("label", { style: lbl }, "Enlace a la factura (Drive)", h("input", { className: "axis-input", type: "url", value: form.archivo_url, onChange: set("archivo_url"), placeholder: "https://drive.google.com/…" })),
          h("label", { style: lbl }, "Notas", h("input", { className: "axis-input", value: form.notas, onChange: set("notas") }))),
        (() => {
          const t = parseFloat(String(form.total).replace(",", "."));
          if (!(t > 0)) return null;
          const b = t / (1 + (Number(form.iva) || 0) / 100);
          return h("p", { style: { margin: 0, fontSize: 13, color: C_MUTED } }, "Base ", h("b", null, eurC(b)), " + IVA ", h("b", null, eurC(t - b)), " = ", h("b", null, eurC(t)));
        })(),
        h("div", { style: { display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" } },
          h("button", { className: "axis-btn primary", type: "submit", disabled: busy }, busy ? "Guardando…" : editId ? "Guardar cambios" : "A\xF1adir gasto"),
          editId && h("button", { className: "axis-btn ghost", type: "button", onClick: () => {
            setEditId(null);
            setForm(vacio());
          } }, "Cancelar"),
          msg.t && h("span", { style: { fontSize: 13, color: msg.ok ? C_GOOD : C_BAD } }, msg.t)),
        h("p", { style: { margin: 0, fontSize: 12, color: C_MUTED } }, "Los gastos en efectivo del d\xEDa a d\xEDa se siguen apuntando en la Caja y aparecen aqu\xED solos. Los gastos se guardan en la misma base de datos que la Caja."))));
}

function GestionTab({ payments, sessions, coaches, nowMin }) {
  const h = React.createElement;
  const hoy = todayISO();
  const [month, setMonth] = useState(hoy.slice(0, 7));
  const [copiado, setCopiado] = useState("");
  const people = useMemo(() => buildPeople(coaches), [coaches]);
  const P = (k) => people.get(k) || { name: CREATOR_LABELS[k] || k, short: CREATOR_LABELS[k] || k, color: "#6B7280" };
  const ledger = useMemo(() => buildSessionLedger(payments, sessions, coaches, hoy, nowMin), [payments, sessions, coaches, nowMin]);
  const eur2 = (v) => (v || 0).toLocaleString("es-ES", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtD = (d) => d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(2, 4)}` : "–";
  const dias = (d) => Math.max(0, Math.round((Date.parse(hoy) - Date.parse(d)) / 864e5));
  const etiqueta = monthLabel(month);
  const nombreMes = etiqueta.split(" ")[0].toLowerCase();
  const tdL = { ...td, textAlign: "left" };
  const tdT = { ...td, fontWeight: 800, borderTop: `2px solid ${C_INK}` };
  const nota = { margin: "0 0 10px", fontSize: 12, color: C_MUTED };
  const copiar = (clave, texto) => {
    const ok = () => {
      setCopiado(clave);
      setTimeout(() => setCopiado(""), 2500);
    };
    const plan2 = () => {
      const ta = document.createElement("textarea");
      ta.value = texto;
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
        ok();
      } catch (e) {
      }
      ta.remove();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(texto).then(ok, plan2);
    else plan2();
  };
  const botonCopiar = (clave, texto) => h("button", { className: "axis-btn ghost", onClick: () => copiar(clave, texto) }, copiado === clave ? "✓ Copiado" : "Copiar para WhatsApp");

  // ---------- 1) Pagos a entrenadores del mes
  const pagos = sortPeople(Object.keys(PAGO_COACH)).map((k) => {
    const r = pagoCoach(k, ledger, sessions, coaches, month, hoy, nowMin);
    return { k, r, pend: r.pendientes.reduce((a, x) => a + x.pago, 0) };
  }).filter((x) => x.r.total > 0 || x.r.pendientes.length || x.r.sinBono.length);
  const totalPagar = pagos.reduce((a, x) => a + x.r.total, 0);
  const totalPend = pagos.reduce((a, x) => a + x.pend, 0);
  const textoPagos = [
    `*Pagos a entrenadores · ${etiqueta}*`,
    "",
    ...pagos.flatMap((x) => [
      `*${P(x.k).short}: ${eur2(x.r.total)}*`,
      `• Sin IVA · \uD83D\uDCB6 En efectivo: ${eur2(x.r.efectivo)} · \uD83C\uDFE6 Por banco: ${eur2(x.r.banco)}`,
      `• Con IVA: ${eur2(x.r.totalIva)} · \uD83D\uDCB6 En efectivo: ${eur2(x.r.efectivoIva)} · \uD83C\uDFE6 Por banco: ${eur2(x.r.bancoIva)}`,
      `• Sesiones de ${nombreMes} ya cobradas: ${eur2(x.r.totalMes)}`,
      ...(x.r.totalAtras ? [`• De meses anteriores cobradas en ${nombreMes}: ${eur2(x.r.totalAtras)}`] : []),
      ...(x.r.pendientes.length ? [`• Pendiente de cobro (aún no se paga): ${x.r.pendientes.length} sesiones · ${eur2(x.pend)}`] : []),
      ""
    ]),
    `*Total a pagar: ${eur2(totalPagar)}*`,
    `Sin IVA · \uD83D\uDCB6 En efectivo: ${eur2(pagos.reduce((a, x) => a + x.r.efectivo, 0))} · \uD83C\uDFE6 Por banco: ${eur2(pagos.reduce((a, x) => a + x.r.banco, 0))}`,
    `Con IVA: ${eur2(pagos.reduce((a, x) => a + x.r.totalIva, 0))} · \uD83D\uDCB6 En efectivo: ${eur2(pagos.reduce((a, x) => a + x.r.efectivoIva, 0))} · \uD83C\uDFE6 Por banco: ${eur2(pagos.reduce((a, x) => a + x.r.bancoIva, 0))}`,
    "_Importes con y sin IVA. Una sesión se paga cuando el cliente la ha pagado y el entrenador la ha dado._"
  ].join("\n");

  // ---------- 2) Deuda por cliente (pagos pendientes ya vencidos)
  const vencidos = payments.filter((p) => p.st === "pen" && p.amt > 0 && (p.d || "") <= hoy);
  const porCliente = /* @__PURE__ */ new Map();
  for (const p of vencidos) {
    const c = porCliente.get(p.cl) || porCliente.set(p.cl, { cl: p.cl, n: 0, total: 0, desde: p.d, quien: /* @__PURE__ */ new Set(), conceptos: [] }).get(p.cl);
    c.n += 1;
    c.total += p.amt;
    if (p.d < c.desde) c.desde = p.d;
    c.quien.add(P(personKeyOfPayment(p)).short);
    c.conceptos.push(`${fmtD(p.d)} · ${p.co} · ${eur2(p.amt)}`);
  }
  const deuda = [...porCliente.values()].sort((a, b) => b.total - a.total);
  const totalDeuda = deuda.reduce((a, c) => a + c.total, 0);
  const textoDeuda = [`*Pagos pendientes de cobro · ${fmtD(hoy)}*`, "", ...deuda.map((c) => `• ${c.cl}: ${eur2(c.total)} (${c.n} ${c.n === 1 ? "pago" : "pagos"}, desde el ${fmtD(c.desde)})`), "", `*Total: ${eur2(totalDeuda)}*`].join("\n");

  // ---------- 3) Incidencias a corregir en AimHarder
  const delMes = ledger.filter((r) => (r.date || "").startsWith(month));
  const fila = (r) => `${fmtD(r.date)} ${r.start || ""} · ${r.client} · ${r.tipo} · ${P(r.coach).short}`;
  const pago = (p) => `${fmtD(p.d)} · ${p.cl} · ${p.co} · ${eur2(p.amt)} · ${P(personKeyOfPayment(p)).short}`;
  const incidencias = [
    { t: "Sesiones sin ningún pago que las cubra", como: "Falta registrar el cobro en AimHarder, o el concepto del pago no dice de qué es. Mientras tanto no se le paga al entrenador.", items: delMes.filter((r) => r.sinBono && r.client !== "(sin cliente)").map(fila), mes: true },
    { t: "Sesiones 1 a 1 sin cliente apuntado", como: "Apunta al cliente en la sesión o bórrala si no se dio.", items: delMes.filter((r) => r.client === "(sin cliente)").map(fila), mes: true },
    { t: "Fisioterapia impartida por alguien que no es fisio", como: "Si la dio el fisio, cambia el entrenador en AimHarder; si no, se le paga a quien figura.", items: delMes.filter((r) => r.tipo === "Fisioterapia" && !["erik", "marti"].includes(r.coach)).map(fila), mes: true },
    { t: "Sesiones sin entrenador reconocido", como: "Asigna el entrenador en AimHarder: ahora nadie cobra esa sesión.", items: delMes.filter((r) => r.coach === "__none__").map(fila), mes: true },
    { t: "Conceptos de venta que el panel no reconoce", como: "No se usan para cubrir sesiones. Si incluyen sesiones, dilo en el concepto (p. ej. «Bono 4 sesiones»).", items: payments.filter((p) => (p.d || "").startsWith(month) && p.amt > 0 && !p.ext && !Array.isArray(p.servicios) && productOf(p.co, p.cat).familia === "Otros").map(pago), mes: true },
    { t: "Pagos pendientes desde hace más de 30 días", como: "Reclama el cobro o anúlalo si ya no procede.", items: vencidos.filter((p) => dias(p.d) > 30).sort((a, b) => a.d.localeCompare(b.d)).map((p) => `${pago(p)} · hace ${dias(p.d)} días`) },
    { t: "Pagos pendientes de 0 €", como: "No suman dinero, pero dejan sus sesiones como pendientes de cobro. Márcalos como cobrados o bórralos.", items: payments.filter((p) => p.st === "pen" && !(p.amt > 0)).map(pago) },
    { t: "Pagos agrupados (varias sesiones en un solo pago)", como: "AimHarder corta el concepto y se pierde el precio de cada sesión: el panel reparte el importe a partes iguales. Mejor no agrupar.", items: payments.filter((p) => / \+ /.test(p.co || "") && !stripAccents(p.co || "").includes("iniciacion")).map(pago) }
  ].filter((x) => x.items.length);
  const nIncidencias = incidencias.reduce((a, x) => a + x.items.length, 0);

  // ---------- 4) Bonos que toca renovar
  const byId = new Map(payments.map((p) => [String(p.id), p]));
  const grupos = /* @__PURE__ */ new Map();
  for (const c of ledger.creditos || []) {
    if (c.agrupado || !isFinite(c.total)) continue;
    const p = byId.get(String(c.id));
    if (!p) continue;
    const key = normName(p.cl) + "|" + c.fam;
    const g = grupos.get(key) || grupos.set(key, { cl: p.cl, fam: c.fam, left: 0, multi: false, ultimo: "", origen: "", st: "" }).get(key);
    g.left += c.left;
    if (c.total > 1) {
      g.multi = true;
      g.origen = c.origen;
      g.st = c.st;
    }
    if (c.ultimo && c.ultimo > g.ultimo) g.ultimo = c.ultimo;
  }
  const renovar = [...grupos.values()].filter((g) => g.multi && g.left <= 1 && g.ultimo && dias(g.ultimo) <= 45).sort((a, b) => a.left - b.left || b.ultimo.localeCompare(a.ultimo));

  const seccion = (titulo, extra, ...hijos) => h("section", { style: { ...card, overflowX: "auto" } }, h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" } }, h("h2", { className: "axis-display", style: h2s }, titulo), extra), ...hijos);
  // ---------- Resumen del mes, comparado con el anterior (hasta el mismo día si el mes está en curso)
  const esActual = month === hoy.slice(0, 7);
  const corte = esActual ? hoy.slice(8, 10) : "31";
  const mesPrev = shiftMonth(month, -1);
  const enMes = (d, m) => (d || "").startsWith(m) && d.slice(8, 10) <= corte;
  const clientesDe = (s) => String(s.client || "").split(",").map((x) => x.trim()).filter((x) => x && normName(x) !== "test");
  const hechas = useMemo(() => sessions.filter((s) => isDone(s, hoy, nowMin)), [sessions, nowMin]);
  const primera = /* @__PURE__ */ new Map();
  for (const s of hechas) for (const c of clientesDe(s)) {
    const k = normName(c);
    if (!primera.has(k) || s.date < primera.get(k)) primera.set(k, s.date);
  }
  const kpisDe = (m) => {
    const ss = hechas.filter((s) => enMes(s.date, m) && clientesDe(s).length > 0);
    return {
      cobrado: payments.filter((p) => p.st === "fin" && enMes(p.d, m)).reduce((a, p) => a + p.amt, 0),
      sesiones: ss.length,
      asist: ss.reduce((a, s) => a + clientesDe(s).length, 0),
      activos: new Set(ss.flatMap((s) => clientesDe(s).map(normName))).size,
      nuevos: [...primera.values()].filter((d) => enMes(d, m)).length
    };
  };
  const kA = kpisDe(month), kP = kpisDe(mesPrev);
  const nombrePrev = monthLabel(mesPrev).split(" ")[0].toLowerCase();
  const tile = (label, a, p, fmt) => {
    const dif = p ? (a - p) / p : null;
    return h("div", { key: label, style: { minWidth: 150 } },
      h("div", { style: { fontSize: 12, color: C_MUTED } }, label),
      h("div", { className: "axis-display", style: { fontSize: 28, fontWeight: 700, lineHeight: 1.1 } }, fmt(a)),
      h("div", { style: { fontSize: 12, color: dif == null || Math.abs(dif) < 5e-3 ? C_MUTED : dif > 0 ? C_GOOD : C_BAD } }, dif == null ? `sin datos de ${nombrePrev}` : `${dif > 0 ? "▲" : dif < 0 ? "▼" : "="} ${Math.abs(Math.round(dif * 100))} % · ${nombrePrev}: ${fmt(p)}`));
  };
  const num = (v) => String(v);
  const resumenSec = seccion(`Resumen · ${etiqueta}`, null,
    h("p", { style: nota }, esActual ? `Comparado con ${nombrePrev} hasta el mismo día del mes (día ${Number(corte)}).` : `Comparado con ${nombrePrev} completo.`, " Cobrado = cobros con fecha de pago en el periodo, con IVA."),
    h("div", { style: { display: "flex", gap: 28, flexWrap: "wrap" } },
      tile("Cobrado", kA.cobrado, kP.cobrado, eur0), tile("Sesiones con clientes", kA.sesiones, kP.sesiones, num), tile("Asistencias", kA.asist, kP.asist, num), tile("Clientes activos", kA.activos, kP.activos, num), tile("Clientes nuevos", kA.nuevos, kP.nuevos, num)));

  // ---------- Clientes que han dejado de venir
  const historial = /* @__PURE__ */ new Map();
  for (const s of hechas) for (const c of clientesDe(s)) {
    const k = normName(c);
    const g = historial.get(k) || historial.set(k, { cl: c, n: 0, ultima: "", por: {} }).get(k);
    g.n += 1;
    if (s.date > g.ultima) g.ultima = s.date;
    const ck = personKeyOfSession(s, coaches);
    g.por[ck] = (g.por[ck] || 0) + 1;
  }
  const conReserva = new Set(sessions.filter((s) => (s.date || "") > hoy).flatMap((s) => clientesDe(s).map(normName)));
  const inactivos = [...historial.values()].filter((g) => g.n >= 3 && dias(g.ultima) > 30 && dias(g.ultima) <= 120 && !conReserva.has(normName(g.cl))).sort((a, b) => b.n - a.n);
  const habitual = (g) => P(Object.entries(g.por).sort((a, b) => b[1] - a[1])[0][0]).short;
  const textoInactivos = [`*Clientes que han dejado de venir · ${fmtD(hoy)}*`, "", ...inactivos.map((g) => `• ${g.cl}: última sesión el ${fmtD(g.ultima)} (hace ${dias(g.ultima)} días) · ${g.n} sesiones · ${habitual(g)}`)].join("\n");
  const inactivosSec = seccion(`Clientes que han dejado de venir · ${inactivos.length}`, inactivos.length > 0 && botonCopiar("inactivos", textoInactivos),
    h("p", { style: nota }, "Clientes con 3 sesiones o más cuya última sesión fue hace entre 1 y 4 meses y que no tienen ninguna reservada. Buen momento para escribirles."),
    inactivos.length === 0 ? h("p", { style: { fontSize: 13, color: C_MUTED, margin: 0 } }, "Nadie ha dejado de venir. 🎉") : h("table", { style: { borderCollapse: "collapse", width: "100%", minWidth: 560 } },
      h("thead", null, h("tr", null, h("th", { style: { ...th, textAlign: "left" } }, "Cliente"), h("th", { style: th }, "Última sesión"), h("th", { style: th }, "Días sin venir"), h("th", { style: th }, "Sesiones hechas"), h("th", { style: { ...th, textAlign: "left" } }, "Entrenador habitual"))),
      h("tbody", null, inactivos.map((g) => h("tr", { key: g.cl }, h("td", { style: { ...tdL, fontWeight: 600 } }, g.cl), h("td", { style: td }, fmtD(g.ultima)), h("td", { style: { ...td, fontWeight: 700, color: dias(g.ultima) > 60 ? C_BAD : C_WARN } }, dias(g.ultima)), h("td", { style: td }, g.n), h("td", { style: tdL }, habitual(g)))))));

  return h("div", { style: { padding: "0 22px 30px", display: "grid", gap: 18 } },
    h("div", { style: { display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", paddingTop: 14 } },
      h("button", { className: "axis-btn ghost", onClick: () => setMonth(shiftMonth(month, -1)), "aria-label": "Mes anterior" }, "←"),
      h("input", { type: "month", className: "axis-input", style: { width: 160 }, value: month, onChange: (e) => e.target.value && setMonth(e.target.value) }),
      h("button", { className: "axis-btn ghost", onClick: () => setMonth(shiftMonth(month, 1)), "aria-label": "Mes siguiente" }, "→"),
      h("span", { style: { fontSize: 13, color: C_MUTED } }, "El mes afecta a los pagos a entrenadores y a las incidencias de sesiones. La deuda y los bonos por renovar son a día de hoy.")),

    resumenSec,

    seccion(`Pagos a entrenadores · ${etiqueta}`, pagos.length > 0 && botonCopiar("pagos", textoPagos),
      h("p", { style: nota }, "Importes sin IVA y con IVA (cada sesión con el suyo; Marc y Sergio facturan fisioterapia y valoración con el 21 %). Se paga cada sesión el mes en que se cobra su bono. «En efectivo» es la parte que sale de cobros que el cliente pagó en efectivo; el resto, por banco. El detalle sesión a sesión está en «Por persona»."),
      pagos.length === 0 ? h("p", { style: { fontSize: 13, color: C_MUTED, margin: 0 } }, "Nada que pagar en ", etiqueta, ".") : h("table", { style: { borderCollapse: "collapse", width: "100%", minWidth: 900 } },
        h("thead", null, h("tr", null, h("th", { style: { ...th, textAlign: "left" } }, "Entrenador"), h("th", { style: th }, `Sesiones de ${nombreMes}`), h("th", { style: th }, "De meses anteriores"), h("th", { style: th }, "A pagar"), h("th", { style: th, title: "Parte que sale de cobros en efectivo" }, "En efectivo"), h("th", { style: th, title: "Transferencia, tarjeta, domiciliado y tarifas fijas" }, "Por banco"), h("th", { style: th, title: "A pagar con el IVA de cada sesión" }, "Con IVA"), h("th", { style: th, title: "Con IVA, la parte que sale de cobros en efectivo" }, "Con IVA · efectivo"), h("th", { style: th, title: "Con IVA, la parte que sale por banco" }, "Con IVA · banco"), h("th", { style: th }, "Pendiente de cobro"), h("th", { style: th }, "Sin pago"))),
        h("tbody", null,
          pagos.map((x) => h("tr", { key: x.k }, h("td", { style: { ...tdL, fontWeight: 700 } }, h("span", { style: { display: "inline-flex", alignItems: "center", gap: 6 } }, h(Swatch, { color: P(x.k).color }), P(x.k).name)), h("td", { style: td }, eur2(x.r.totalMes)), h("td", { style: td }, x.r.totalAtras ? eur2(x.r.totalAtras) : "–"), h("td", { style: { ...td, fontWeight: 800 } }, eur2(x.r.total)), h("td", { style: { ...td, fontWeight: 700, color: C_GOOD } }, x.r.efectivo ? eur2(x.r.efectivo) : "–"), h("td", { style: td }, x.r.banco ? eur2(x.r.banco) : "–"), h("td", { style: { ...td, fontWeight: 700 } }, eur2(x.r.totalIva)), h("td", { style: { ...td, color: C_GOOD } }, x.r.efectivoIva ? eur2(x.r.efectivoIva) : "–"), h("td", { style: td }, x.r.bancoIva ? eur2(x.r.bancoIva) : "–"), h("td", { style: { ...td, color: C_MUTED } }, x.r.pendientes.length ? `${x.r.pendientes.length} · ${eur2(x.pend)}` : "–"), h("td", { style: { ...td, color: x.r.sinBono.length ? C_WARN : void 0, fontWeight: x.r.sinBono.length ? 700 : 400 } }, x.r.sinBono.length || "–"))),
          h("tr", null, h("td", { style: { ...tdT, textAlign: "left" } }, "Total"), h("td", { style: tdT }, eur2(pagos.reduce((a, x) => a + x.r.totalMes, 0))), h("td", { style: tdT }, eur2(pagos.reduce((a, x) => a + x.r.totalAtras, 0))), h("td", { style: tdT }, eur2(totalPagar)), h("td", { style: { ...tdT, color: C_GOOD } }, eur2(pagos.reduce((a, x) => a + x.r.efectivo, 0))), h("td", { style: tdT }, eur2(pagos.reduce((a, x) => a + x.r.banco, 0))), h("td", { style: tdT }, eur2(pagos.reduce((a, x) => a + x.r.totalIva, 0))), h("td", { style: { ...tdT, color: C_GOOD } }, eur2(pagos.reduce((a, x) => a + x.r.efectivoIva, 0))), h("td", { style: tdT }, eur2(pagos.reduce((a, x) => a + x.r.bancoIva, 0))), h("td", { style: { ...tdT, color: C_MUTED } }, eur2(totalPend)), h("td", { style: tdT }, pagos.reduce((a, x) => a + x.r.sinBono.length, 0) || "–"))))),

    seccion(`Clientes con pagos pendientes · ${eur2(totalDeuda)}`, deuda.length > 0 && botonCopiar("deuda", textoDeuda),
      h("p", { style: nota }, "Pagos que AimHarder tiene como pendientes y ya han vencido, de cualquier mes. En rojo, los de más de 30 días. Pulsa un cliente para ver sus pagos."),
      deuda.length === 0 ? h("p", { style: { fontSize: 13, color: C_MUTED, margin: 0 } }, "Nadie debe nada. 🎉") : h("table", { style: { borderCollapse: "collapse", width: "100%", minWidth: 640 } },
        h("thead", null, h("tr", null, h("th", { style: { ...th, textAlign: "left" } }, "Cliente"), h("th", { style: th }, "Pagos"), h("th", { style: th }, "Importe"), h("th", { style: th }, "Desde"), h("th", { style: th }, "Días"), h("th", { style: { ...th, textAlign: "left" } }, "Registrado por"))),
        h("tbody", null, deuda.map((c) => h("tr", { key: c.cl }, h("td", { style: tdL }, h("details", null, h("summary", { style: { cursor: "pointer", fontWeight: 600 } }, c.cl), h("ul", { style: { margin: "4px 0", paddingLeft: 18, fontSize: 12, color: C_MUTED, whiteSpace: "normal" } }, c.conceptos.map((t, i) => h("li", { key: i }, t))))), h("td", { style: { ...td, verticalAlign: "top" } }, c.n), h("td", { style: { ...td, fontWeight: 700, verticalAlign: "top" } }, eur2(c.total)), h("td", { style: { ...td, verticalAlign: "top" } }, fmtD(c.desde)), h("td", { style: { ...td, verticalAlign: "top", color: dias(c.desde) > 30 ? C_BAD : void 0, fontWeight: dias(c.desde) > 30 ? 700 : 400 } }, dias(c.desde)), h("td", { style: { ...tdL, verticalAlign: "top" } }, [...c.quien].join(", "))))))),

    seccion(`Para corregir en AimHarder · ${nIncidencias}`, null,
      h("p", { style: nota }, "Cosas que hacen que las cifras salgan raras. Se arreglan en AimHarder; después pulsa «Sincronizar ahora»."),
      incidencias.length === 0 ? h("p", { style: { fontSize: 13, color: C_MUTED, margin: 0 } }, "Todo en orden. ✅") : incidencias.map((x) => h("details", { key: x.t, style: { borderTop: `1px solid ${C_SOFT}`, padding: "8px 0" } },
        h("summary", { style: { cursor: "pointer", fontSize: 13, fontWeight: 700 } }, h("span", { style: { display: "inline-block", minWidth: 28, color: C_WARN } }, x.items.length), x.t, x.mes ? ` · ${nombreMes}` : ""),
        h("p", { style: { margin: "6px 0 4px 28px", fontSize: 12, color: C_MUTED } }, x.como),
        h("ul", { style: { margin: "0 0 0 28px", paddingLeft: 18, fontSize: 12, lineHeight: 1.6 } }, x.items.map((t, i) => h("li", { key: i }, t)))))),

    inactivosSec,

    seccion(`Bonos por renovar · ${renovar.length}`, null,
      h("p", { style: nota }, "Clientes activos (con sesión en los últimos 45 días) a los que les queda una sesión o ninguna de su bono. Buen momento para ofrecerles el siguiente."),
      renovar.length === 0 ? h("p", { style: { fontSize: 13, color: C_MUTED, margin: 0 } }, "Ningún bono a punto de acabarse.") : h("table", { style: { borderCollapse: "collapse", width: "100%", minWidth: 560 } },
        h("thead", null, h("tr", null, h("th", { style: { ...th, textAlign: "left" } }, "Cliente"), h("th", { style: { ...th, textAlign: "left" } }, "Tipo"), h("th", { style: th }, "Le quedan"), h("th", { style: th }, "Última sesión"), h("th", { style: { ...th, textAlign: "left" } }, "Último bono"))),
        h("tbody", null, renovar.map((g) => h("tr", { key: g.cl + g.fam }, h("td", { style: { ...tdL, fontWeight: 600 } }, g.cl), h("td", { style: tdL }, g.fam), h("td", { style: { ...td, fontWeight: 700, color: g.left === 0 ? C_WARN : void 0 } }, g.left), h("td", { style: td }, fmtD(g.ultimo)), h("td", { style: { ...tdL, color: C_MUTED } }, g.origen, g.st === "pen" ? " · pendiente de cobro" : "")))))));
}

const AUTO_SYNC_HORAS = 3;
let AUTO_SYNC_INTENTADO = false;
function AxisPanel() {
  const [coaches, setCoaches] = useState(DEFAULT_COACHES);
  const [rooms, setRooms] = useState(DEFAULT_ROOMS);
  const [sessions, setSessions] = useState([]);
  const [date, setDate] = useState(todayISO());
  const [tab, setTabRaw] = useState(() => {
    try { const t = localStorage.getItem("axis-tab"); return t && GRUPO_DE[t] ? t : "horario"; } catch (e) { return "horario"; }
  });
  const setTab = (t) => {
    setTabRaw(t);
    try { localStorage.setItem("axis-tab", t); const u = JSON.parse(localStorage.getItem("axis-ultima") || "{}"); u[GRUPO_DE[t]] = t; localStorage.setItem("axis-ultima", JSON.stringify(u)); } catch (e) { /* sin guardar */ }
    try { window.scrollTo({ top: 0 }); } catch (e) { /* nada */ }
  };
  const [loaded, setLoaded] = useState(false);
  const [selected, setSelected] = useState({});
  const [sendState, setSendState] = useState({ status: "idle", msg: "" });
  const [importError, setImportError] = useState("");
  const [nowMin, setNowMin] = useState(() => {
    const d = /* @__PURE__ */ new Date();
    return d.getHours() * 60 + d.getMinutes();
  });
  const [month, setMonth] = useState(todayISO().slice(0, 7));
  const [paymentsRaw, setPayments] = useState([]);
  // Caja de Axis (Supabase, tiempo real): trae los importes reales; AimHarder, sesiones y bonos.
  const caja = CajaAxis.useCaja();
  const cajaAplicada = useMemo(() => CajaAxis.aplicar(paymentsRaw, caja.pagos), [paymentsRaw, caja.pagos]);
  const payments = cajaAplicada.payments;
  // Bonos (sesiones) de todos los pagos: la pestaña «Cobros» muestra cuáles quedan por usar.
  const ledgerTodo = useMemo(() => {
    try {
      return buildSessionLedger(payments, sessions, coaches, todayISO(), nowMin);
    } catch (e) {
      return [];
    }
  }, [payments, sessions, coaches, nowMin]);
  const creditosCaja = ledgerTodo.creditos || [];
  // Categoría (Entrenamiento, Fisioterapia, Nutrición, Psicología) y producto de cada cobro.
  const areaDe = useMemo(() => crearAreaDe(ledgerTodo), [ledgerTodo]);
  const [payFilter, setPayFilter] = useState("fin");
  const [autoSyncUrl, setAutoSyncUrl] = useState("");
  const [autoSyncState, setAutoSyncState] = useState({ status: "idle", msg: "" });
  const [syncedAtMs, setSyncedAtMs] = useState(null);
  const [syncKey, setSyncKey] = useState("");
  useEffect(() => {
    (async () => {
      const savedCoaches = await loadKey("axis-coaches", DEFAULT_COACHES);
      const faltan = DEFAULT_COACHES.filter((d) => !savedCoaches.some((c) => c.id === d.id));
      setCoaches(faltan.length ? [...savedCoaches, ...faltan] : savedCoaches);
      const savedRooms = await loadKey("axis-rooms", DEFAULT_ROOMS);
      const roomsAntiguas = Array.isArray(savedRooms) && savedRooms.some((r) => r && LEGACY_ROOM_MAP[r.id]);
      setRooms(roomsAntiguas ? DEFAULT_ROOMS : savedRooms);
      const savedSessions = await loadKey("axis-sessions", []);
      setSessions(idsUnicos((roomsAntiguas ? savedSessions.map((s) => LEGACY_ROOM_MAP[s.roomId] ? { ...s, roomId: LEGACY_ROOM_MAP[s.roomId] } : s) : savedSessions).map((s) => ({ ...s }))));
      const storedPay = await loadKey("axis-payments", null);
      setPayments(storedPay && storedPay.length ? storedPay : PAYMENTS_SEED);
      setAutoSyncUrl(await loadKey("axis-autosync-url", ""));
      setSyncKey(await loadKey("axis-sync-key", ""));
      setLoaded(true);
    })();
    const t = setInterval(() => {
      const d = /* @__PURE__ */ new Date();
      setNowMin(d.getHours() * 60 + d.getMinutes());
    }, 6e4);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (loaded) saveKey("axis-coaches", coaches);
  }, [coaches, loaded]);
  // Equipo compartido en Supabase (axis_equipo): lo que se escribe en «Equipo y salas» se guarda ahí
  // y llega a todos los ordenadores; los emails son los que reciben las sesiones en el calendario.
  const [syncRapido, setSyncRapido] = useState("");
  useEffect(() => {
    if (autoSyncState.status === "sync") return setSyncRapido("sync");
    if (autoSyncState.status === "error" || /⚠️/.test(autoSyncState.msg || "")) setSyncRapido("aviso");
    else if (autoSyncState.status === "done") setSyncRapido("ok");
    else return;
    const t = setTimeout(() => setSyncRapido(""), 9e3);
    return () => clearTimeout(t);
  }, [autoSyncState.status, autoSyncState.msg]);
  const [equipoEstado, setEquipoEstado] = useState({ st: "local", msg: "" });
  // Invitaciones del calendario a los coaches: activadas salvo que se apaguen aquí (modo prueba); el ajuste es común a todos los ordenadores.
  const [invitarCal, setInvitarCalLocal] = useState(true);
  const guardaInvitar = (v) => { try { window.localStorage.setItem("axis-gcal-invitar", v ? "1" : "0"); } catch (e) { /* sin guardar */ } };
  useEffect(() => {
    const sb = window.__cajaSb;
    if (!sb || caja.estado !== "ok") return;
    (async () => {
      const r = await sb.from("axis_ajustes").select("valor").eq("clave", "calendario_invitar").maybeSingle();
      const v = !r.error && r.data ? r.data.valor !== false : true;
      setInvitarCalLocal(v);
      guardaInvitar(v);
      const c = await sb.from("axis_ajustes").select("valor").eq("clave", "calendario_id").maybeSingle();
      if (!c.error && c.data && typeof c.data.valor === "string" && c.data.valor) { try { window.localStorage.setItem("axis-gcal-calid", c.data.valor); } catch (e) { /* sin guardar */ } }
    })();
  }, [caja.estado]);
  const setInvitarCal = async (v) => {
    const sb = window.__cajaSb;
    const r = await sb.from("axis_ajustes").upsert({ clave: "calendario_invitar", valor: v, updated_at: (/* @__PURE__ */ new Date()).toISOString() });
    if (r.error) return window.alert("No se ha podido guardar el ajuste: " + r.error.message);
    setInvitarCalLocal(v);
    guardaInvitar(v);
  };
  const equipoRef = useRef({ listo: false, ultimo: "", ids: [] });
  const filaEquipo = (c, i) => ({ id: c.id, nombre: c.name, rol: c.role || "Entrenador personal", color: c.color || "#6B7280", email: (c.email || "").trim(), orden: i });
  const desdeFila = (r) => ({ id: r.id, name: r.nombre, role: r.rol, color: r.color, email: r.email || "" });
  useEffect(() => {
    const sb = window.__cajaSb;
    if (!loaded || !sb || caja.estado !== "ok" || equipoRef.current.listo) return;
    (async () => {
      setEquipoEstado({ st: "cargando", msg: "Leyendo el equipo de Supabase…" });
      const r = await sb.from("axis_equipo").select("*").order("orden", { ascending: true });
      if (r.error) return setEquipoEstado({ st: "error", msg: "No se ha podido leer el equipo de Supabase: " + r.error.message });
      const remotos = (r.data || []).map(desdeFila);
      if (remotos.length) {
        // Lo de Supabase manda: es el equipo común a todos los ordenadores.
        setCoaches(remotos);
        equipoRef.current = { listo: true, ultimo: JSON.stringify(remotos.map(filaEquipo)), ids: remotos.map((c) => c.id) };
        setEquipoEstado({ st: "ok", msg: "Equipo sincronizado con Supabase." });
      } else if (caja.puedeEditar) {
        const filas = coaches.map(filaEquipo);
        const w = await sb.from("axis_equipo").upsert(filas);
        if (w.error) return setEquipoEstado({ st: "error", msg: "No se ha podido guardar el equipo: " + w.error.message });
        equipoRef.current = { listo: true, ultimo: JSON.stringify(filas), ids: coaches.map((c) => c.id) };
        setEquipoEstado({ st: "ok", msg: "Equipo guardado en Supabase." });
      }
    })();
  }, [loaded, caja.estado]);
  useEffect(() => {
    const sb = window.__cajaSb;
    const ref = equipoRef.current;
    if (!ref.listo || !sb || !caja.puedeEditar) return;
    const filas = coaches.map(filaEquipo);
    const txt = JSON.stringify(filas);
    if (txt === ref.ultimo) return;
    setEquipoEstado({ st: "guardando", msg: "Guardando…" });
    const t = setTimeout(async () => {
      const w = await sb.from("axis_equipo").upsert(filas.map((f) => ({ ...f, updated_at: (/* @__PURE__ */ new Date()).toISOString() })));
      const quitados = ref.ids.filter((id) => !coaches.some((c) => c.id === id));
      const d = quitados.length ? await sb.from("axis_equipo").delete().in("id", quitados) : { error: null };
      if (w.error || d.error) return setEquipoEstado({ st: "error", msg: "No se ha podido guardar en Supabase: " + (w.error || d.error).message });
      equipoRef.current = { listo: true, ultimo: txt, ids: coaches.map((c) => c.id) };
      setEquipoEstado({ st: "ok", msg: "Guardado en Supabase." });
    }, 700);
    return () => clearTimeout(t);
  }, [coaches]);
  useEffect(() => {
    if (loaded) saveKey("axis-rooms", rooms);
  }, [rooms, loaded]);
  useEffect(() => {
    if (loaded) saveKey("axis-sessions", sessions);
  }, [sessions, loaded]);
  useEffect(() => {
    if (loaded) saveKey("axis-payments", paymentsRaw);
  }, [paymentsRaw, loaded]);
  useEffect(() => {
    if (loaded && autoSyncUrl) saveKey("axis-autosync-url", autoSyncUrl);
  }, [autoSyncUrl, loaded]);
  useEffect(() => {
    if (loaded) saveKey("axis-sync-key", syncKey);
  }, [syncKey, loaded]);
  // Lee los datos sincronizados. Plan A: la API de GitHub (siempre al día, pero
  // limitada a 60 lecturas/hora por conexión). Plan B si falla o se agota: el
  // fichero "raw" del mismo Gist, sin límite (puede ir unos minutos por detrás).
  async function leerDatosSincronizados() {
    const url = autoSyncUrl.trim();
    const rawGuardada = await loadKey("axis-gist-raw", "");
    try {
      const res = await fetch(`${url}${url.includes("?") ? "&" : "?"}_=${Date.now()}`);
      if (!res.ok) throw new Error(res.status === 403 || res.status === 429 ? "GitHub ha limitado las lecturas desde esta conexi\xF3n" : `HTTP ${res.status}`);
      const raw = await res.json();
      const gistFile = raw && raw.files && raw.files["axis-sessions.json"];
      if (!gistFile) return { json: raw, planB: false, externos: null };
      // Pagos externos: fichero aparte del mismo Gist (null = no se ha podido leer).
      let externos = [];
      const extFile = raw.files["axis-external-payments.json"];
      if (extFile) {
        try {
          const txt = extFile.truncated && extFile.raw_url ? await (await fetch(extFile.raw_url)).text() : extFile.content;
          externos = JSON.parse(txt).payments;
          if (!Array.isArray(externos)) externos = null;
        } catch (e) {
          externos = null;
        }
      }
      if (raw.owner && raw.owner.login && raw.id) saveKey("axis-gist-raw", `https://gist.githubusercontent.com/${raw.owner.login}/${raw.id}/raw/axis-sessions.json`);
      // La API corta el contenido a partir de ~1 MB: entonces se baja entero.
      if (gistFile.truncated && gistFile.raw_url) {
        const rawRes = await fetch(gistFile.raw_url);
        if (!rawRes.ok) throw new Error(`HTTP ${rawRes.status}`);
        return { json: await rawRes.json(), planB: false, externos };
      }
      return { json: JSON.parse(gistFile.content), planB: false, externos };
    } catch (e) {
      if (!rawGuardada) throw e;
      const rawRes = await fetch(`${rawGuardada}?_=${Date.now()}`);
      if (!rawRes.ok) throw e;
      return { json: await rawRes.json(), planB: true, externos: null };
    }
  }
  // Devuelve true si los datos cargados son los de la sincronización recién lanzada.
  async function handleAutoSync(silent, realStarted) {
    if (!autoSyncUrl.trim()) return false;
    if (!silent) setAutoSyncState({ status: "sync", msg: "Descargando datos actualizados\u2026" });
    try {
      const { json, planB, externos } = await leerDatosSincronizados();
      if (!json || typeof json !== "object" || !json.days || typeof json.days !== "object") throw new Error("los datos no tienen el formato esperado");
      const daysObj = json.days || {};
      let allRecords = [];
      for (const [d, records] of Object.entries(daysObj)) {
        allRecords = allRecords.concat(parseAimHarder(records, d, coaches, rooms));
      }
      idsUnicos(allRecords);
      // Sesiones: el panel muestra SOLO lo que hay en AimHarder. Lo que no llega
      // en la sincronización (borrado, cancelado o creado a mano) desaparece.
      // Si no llega ninguna, casi seguro falló la descarga: se conservan las de antes.
      if (allRecords.length) setSessions((prev) => {
        const oldById = new Map(prev.map((s) => [s.id, s]));
        const nuevos = allRecords.map((s) => {
          const old = oldById.get(s.id);
          if (!old) return s;
          const kept = {};
          for (const k of old.manualKeys || []) if (k in old) kept[k] = old[k];
          return { ...s, sent: old.sent, manualKeys: old.manualKeys, ...kept };
        });
        return nuevos;
      });

      // Pagos: reemplazo COMPLETO en cada sincronización (a diferencia de
      // las sesiones, aquí no hay ediciones manuales que proteger). Así,
      // si borras un pago en AimHarder, en la siguiente sincronización
      // deja de aparecer también en el panel.
      // Los pagos externos (ajenos a AimHarder) se suman siempre a los de AimHarder.
      // Si el fichero de externos no se pudo leer (externos === null) se usan los
      // que ya trae la sincronización dentro de json.payments.
      let nPagos = 0;
      const extList = externos ? externos.map(externoAPanel) : [];
      if (json.payments) {
        const sinExt = externos ? { pending: (json.payments.pending || []).filter((p) => !p.ext), paid: (json.payments.paid || []).filter((p) => !p.ext) } : json.payments;
        const parsedPayments = parseAimHarderPayments(sinExt);
        const nAH = parsedPayments.filter((p) => !p.ext).length;
        // Solo reemplazamos si vienen pagos de AimHarder de verdad. Si llegan 0, casi
        // siempre significa que la descarga falló en el script — en ese caso
        // conservamos los que ya teníamos (actualizando solo los externos).
        if (nAH > 0) {
          nPagos = parsedPayments.length + extList.length;
          setPayments([...parsedPayments, ...extList]);
        } else {
          console.warn("Sincronización sin pagos: se conservan los anteriores.");
          if (externos) setPayments((prev) => [...prev.filter((p) => !p.ext), ...extList]);
        }
      } else if (externos) {
        setPayments((prev) => [...prev.filter((p) => !p.ext), ...extList]);
      }

      // Hora real de los datos (synced_at la escribe sync_axis.py al entrar en
      // AimHarder), no la hora a la que se abre el panel.
      const syncedAt = json.synced_at ? new Date(json.synced_at) : null;
      const hora = (d) => d.toLocaleString("es-ES", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
      const cuenta = `${allRecords.length} sesi\xF3n(es)${nPagos ? ` \xB7 ${nPagos} pago(s)` : ""}`;
      const enTiempoReal = realStarted && syncedAt && syncedAt.getTime() >= realStarted - 60e3;
      let msg;
      if (enTiempoReal) msg = `En tiempo real: datos tra\xEDdos de AimHarder a las ${hora(syncedAt)} \xB7 ${cuenta}.`;
      else if (syncedAt) msg = `Datos de AimHarder del ${hora(syncedAt)} (hace ${Math.max(0, Math.round((Date.now() - syncedAt.getTime()) / 6e4))} min) \xB7 ${cuenta}.`;
      else msg = `Datos de una sincronizaci\xF3n anterior (hora desconocida: los subi\xF3 una versi\xF3n antigua del script) \xB7 ${cuenta}.`;
      if (realStarted && !enTiempoReal) msg += " Ojo: el servidor termin\xF3 pero GitHub a\xFAn no muestra los datos nuevos; vuelve a pulsar \xABSincronizar ahora\xBB en un minuto.";
      const horas = syncedAt ? (Date.now() - syncedAt.getTime()) / 36e5 : 0;
      if (!realStarted && horas >= 24) msg += ` \u26A0\uFE0F Son de hace ${Math.floor(horas / 24)} d\xEDa(s): pulsa \xABSincronizar ahora\xBB antes de usar las cifras.`;
      if (json.payments_stale) msg += " \u26A0\uFE0F Los pagos no se pudieron actualizar en esa sincronizaci\xF3n: son los de la anterior.";
      // Verificación: lo que muestra el panel tiene que sumar lo mismo que el
      // servidor leyó de AimHarder (totales de control). Si no, se avisa.
      const descuadres = [];
      if (json.control && json.payments) {
        const c = json.control, r2 = (x) => Math.round(x * 100) / 100;
        const ah = parseAimHarderPayments({ pending: (json.payments.pending || []).filter((p) => !p.ext), paid: (json.payments.paid || []).filter((p) => !p.ext) });
        const fin = ah.filter((p) => p.st === "fin"), pen = ah.filter((p) => p.st === "pen");
        const asist = allRecords.reduce((a, s) => a + String(s.client || "").split(",").filter((x) => x.trim()).length, 0);
        const comp = (nombre, panel, servidor) => {
          if (Math.abs(panel - servidor) > 5e-3) descuadres.push(`${nombre}: el panel tiene ${panel} y AimHarder ${servidor}`);
        };
        comp("cobros", fin.length, c.cobrados_n);
        comp("importe cobrado", r2(fin.reduce((a, p) => a + p.amt, 0)), c.cobrados_eur);
        comp("pagos pendientes", pen.length, c.pendientes_n);
        comp("importe pendiente", r2(pen.reduce((a, p) => a + p.amt, 0)), c.pendientes_eur);
        comp("asistencias a sesiones", asist, c.asistencias);
        msg += descuadres.length ? ` \u26A0\uFE0F DESCUADRE con AimHarder (${descuadres.join("; ")}). No uses las cifras y avisa.` : " \u2705 Verificado: pagos y asistencias coinciden con lo le\xEDdo de AimHarder.";
      }
      if (planB) msg += " (Le\xEDdo por la v\xEDa de reserva de GitHub: puede ir unos minutos por detr\xE1s.)";
      setSyncedAtMs(syncedAt ? syncedAt.getTime() : null);
      setAutoSyncState({ status: descuadres.length ? "error" : enTiempoReal || !realStarted ? "done" : "error", msg });
      return !!enTiempoReal;
    } catch (e) {
      // Si falla la lectura NO se toca nada: el panel sigue con lo último que tenía guardado.
      setAutoSyncState({ status: "error", msg: `No se han podido leer los datos sincronizados (${e.message}). El panel sigue mostrando los \xFAltimos que ten\xEDa guardados. Comprueba la conexi\xF3n y la URL.` });
      return false;
    }
  }
  // Sincronización real: pide al servidor de sincronización (Render, ver
  // sync_server.py en C:\AxisSync) que entre en AimHarder y suba los datos al
  // Gist; cuando termina, lee el Gist con handleAutoSync. Las credenciales de
  // AimHarder solo están en ese servidor; aquí basta la clave de sincronización.
  const SYNC_SERVER_URL = "https://axis-sync.onrender.com";
  // Sincronizar ahora: AimHarder + facturas de Drive (gastos e ingresos). Al pulsar a mano se pide
  // el permiso de Drive en el mismo clic (si no, el navegador bloquearía la ventana de Google).
  async function handleRealSync(clic) {
    const FD = window.FacturasDrive, GC = window.AxisGcal;
    const anade = (t) => setAutoSyncState((st) => ({ ...st, msg: (st.msg ? st.msg + " · " : "") + t }));
    // Un solo permiso de Google (Drive + Calendar), pedido en el mismo clic.
    const conexion = clic === true && FD && FD.conectar ? FD.conectar(true).then(() => null, (e) => String(e.message || e)) : Promise.resolve(null);
    // Primero el permiso de Google (la ventana debe completarse), después AimHarder.
    if (clic === true && FD && FD.conectar) setAutoSyncState({ status: "sync", msg: "Esperando el permiso de Google: elige tu cuenta y pulsa «Continuar» / «Permitir» en la ventana que se ha abierto…" });
    const fallo = await Promise.race([conexion, new Promise((r) => setTimeout(() => r("la ventana de Google no se ha completado en 3 minutos"), 18e4))]);
    await sincronizarAimHarder();
    if (fallo) return anade("⚠️ Google: " + fallo);
    if (FD && FD.hayPermiso()) anade("Drive: " + await sincronizarFacturasDrive({ caja, interactivo: false }));
    if (GC && FD && FD.tokenActual && FD.tokenActual()) GC.adoptarToken(FD.tokenActual());
    if (GC && (clic === true || GC.hayPermiso())) {
      const ok = await GC.conectar(false);
      anade(ok ? "Calendario: " + await GC.ejecutar() : "⚠️ Calendario: sin conexión con Google");
      // El calendario «Axis · Sesiones» se crea una vez: se guarda su id para los demás ordenadores.
      const calId = GC.calendarioId && GC.calendarioId();
      if (calId && window.__cajaSb && caja.puedeEditar) window.__cajaSb.from("axis_ajustes").upsert({ clave: "calendario_id", valor: calId, updated_at: (/* @__PURE__ */ new Date()).toISOString() }).then(() => {}, () => {});
    }
  }
  async function sincronizarAimHarder() {
    const avisoSoloGist = async (aviso) => {
      await handleAutoSync(false);
      setAutoSyncState((prev) => prev.status === "done" ? { status: "done", msg: `${prev.msg} ${aviso}` } : prev);
    };
    if (!syncKey.trim()) return avisoSoloGist("Introduce la clave de sincronizaci\xF3n para traer los datos de AimHarder en tiempo real.");
    const started = Date.now();
    let fase = "Conectando con el servidor de sincronizaci\xF3n";
    const tick = () => setAutoSyncState({ status: "sync", msg: `${fase}\u2026 (${Math.round((Date.now() - started) / 1e3)} s)` });
    tick();
    const timer = setInterval(tick, 1e3);
    let res, data;
    try {
      // El plan gratuito se duerme tras 15 min sin uso y tarda ~1 min en
      // despertar (mientras, responde con error): se insiste hasta 2 minutos.
      for (let despierto = false; !despierto; ) {
        try {
          despierto = (await fetch(`${SYNC_SERVER_URL}/status`)).ok;
        } catch (e) {
          despierto = false;
        }
        if (!despierto) {
          if (Date.now() - started > 12e4) throw new Error("el servidor no despierta");
          fase = "Despertando el servidor de sincronizaci\xF3n";
          await new Promise((r) => setTimeout(r, 5e3));
        }
      }
      fase = "Descargando datos de AimHarder (suele tardar 1-2 min)";
      res = await fetch(`${SYNC_SERVER_URL}/sync`, { method: "POST", headers: { "X-Axis-Key": syncKey.trim() } });
      data = await res.json().catch(() => ({}));
    } catch (e) {
      clearInterval(timer);
      return avisoSoloGist("Ojo: el servidor de sincronizaci\xF3n no responde, as\xED que son los datos de la \xFAltima sincronizaci\xF3n.");
    }
    clearInterval(timer);
    if (res.status === 401) {
      setAutoSyncState({ status: "error", msg: "La clave de sincronizaci\xF3n no es correcta. Rev\xEDsala en el campo de abajo." });
      return;
    }
    if (!res.ok || !data.ok) {
      setAutoSyncState({ status: "error", msg: `La sincronizaci\xF3n con AimHarder ha fallado y no se ha cambiado nada: ${String(data.error || `HTTP ${res.status}`).replace(/^ERROR:\s*/, "")}` });
      return;
    }
    // GitHub puede tardar unos segundos en enseñar lo recién subido: se reintenta.
    for (let i = 0; i < 5; i++) {
      if (await handleAutoSync(false, started)) return;
      await new Promise((r) => setTimeout(r, 6e3));
    }
  }
  useEffect(() => {
    if (loaded && autoSyncUrl.trim()) handleAutoSync(true);
  }, [loaded]);
  // Si al abrir los datos tienen más de AUTO_SYNC_HORAS y este portátil tiene la
  // clave, se lanza una sincronización real sola (una vez por apertura).
  useEffect(() => {
    if (!loaded || AUTO_SYNC_INTENTADO || !syncedAtMs || !syncKey.trim() || autoSyncState.status === "sync") return;
    if (Date.now() - syncedAtMs > AUTO_SYNC_HORAS * 36e5) {
      AUTO_SYNC_INTENTADO = true;
      handleRealSync();
    }
  }, [loaded, syncedAtMs]);
  // Cada cliente de AimHarder (pagos y sesiones) se da de alta en la Caja si no existe.
  const nombresAH = useMemo(() => {
    const n = /* @__PURE__ */ new Set();
    for (const p of paymentsRaw) if (!p.ext && p.cl) n.add(p.cl);
    for (const x of sessions) for (const c of String(x.client || "").split(",")) if (c.trim()) n.add(c.trim());
    return [...n];
  }, [paymentsRaw, sessions]);
  useEffect(() => {
    if (loaded && caja.estado === "ok" && caja.puedeEditar && nombresAH.length) caja.api.asegurarClientes(nombresAH);
  }, [loaded, caja.estado, caja.puedeEditar, nombresAH]);
  const payStats = useMemo(() => {
    // El titular se recalcula desde el "Creado por" original (cr), así la regla
    // Axis/Marc se aplica también a pagos guardados en el navegador antes del cambio.
    const inMonth = payments.filter((p) => (p.d || "").startsWith(month)).map((p) => ({ ...p, c: personKeyOfPayment(p) }));
    const filtered = payFilter === "todos" ? inMonth : inMonth.filter((p) => p.st === payFilter);
    const cols = [...new Set(filtered.map((p) => p.c))].sort(
      (a, b) => (CREATOR_ORDER.indexOf(a) + 1 || 99) - (CREATOR_ORDER.indexOf(b) + 1 || 99)
    );
    const cats = /* @__PURE__ */ new Set();
    const matrix = {};
    const totals = {};
    for (const p of filtered) {
      cats.add(p.cat);
      matrix[p.cat] = matrix[p.cat] || {};
      const cell = matrix[p.cat][p.c] = matrix[p.cat][p.c] || { amt: 0, n: 0 };
      cell.amt += p.amt;
      cell.n += 1;
      const t = totals[p.c] = totals[p.c] || { amt: 0, n: 0 };
      t.amt += p.amt;
      t.n += 1;
    }
    const orderedCats = [
      ...PRODUCT_ORDER.filter((c) => cats.has(c)),
      ...[...cats].filter((c) => !PRODUCT_ORDER.includes(c)).sort()
    ];
    const sumFin = inMonth.filter((p) => p.st === "fin").reduce((a, p) => a + p.amt, 0);
    const sumPen = inMonth.filter((p) => p.st === "pen").reduce((a, p) => a + p.amt, 0);
    const grand = filtered.reduce((a, p) => a + p.amt, 0);
    return { cols, matrix, totals, orderedCats, sumFin, sumPen, grand, nFin: inMonth.filter((p) => p.st === "fin").length, nPen: inMonth.filter((p) => p.st === "pen").length, n: filtered.length };
  }, [payments, month, payFilter]);
  const daySessions = useMemo(
    () => sessions.filter((s) => s.date === date).sort((a, b) => toMin(a.start) - toMin(b.start)),
    [sessions, date]
  );
  const coachOf = (s) => coaches.find((c) => c.id === s.coachId);
  const colorOf = (s) => {
    var _a;
    return ((_a = coachOf(s)) == null ? void 0 : _a.color) || UNKNOWN_COLOR;
  };
  const capacityBadge = (s) => {
    if (typeof s.capacity !== "number" || s.capacity <= 0) return null;
    const total = s.capacity;
    const booked = Math.min(s.booked || 0, total);
    const free = total - booked;
    const isFull = free <= 0;
    const isLast = !isFull && free === 1;
    const MAX_DOTS = 8;
    const dots = total <= MAX_DOTS ? Array.from({ length: total }, (_, i) => /* @__PURE__ */ React.createElement(
      "span",
      {
        key: i,
        style: {
          width: 8,
          height: 8,
          borderRadius: "50%",
          display: "inline-block",
          background: i < booked ? "#fff" : "transparent",
          border: "1.5px solid rgba(255,255,255,0.9)"
        }
      }
    )) : null;
    return /* @__PURE__ */ React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 5, marginTop: 3, flexWrap: "wrap" } }, dots ? /* @__PURE__ */ React.createElement("span", { style: { display: "inline-flex", gap: 3 } }, dots) : /* @__PURE__ */ React.createElement("span", { style: { fontSize: 11, fontWeight: 700 } }, `${booked}/${total}`), /* @__PURE__ */ React.createElement(
      "span",
      {
        style: {
          fontSize: 10,
          fontWeight: 800,
          padding: "1px 6px",
          borderRadius: 8,
          textTransform: "uppercase",
          letterSpacing: 0.3,
          color: "#fff",
          background: isFull ? "#7F1D1D" : isLast ? "#92400E" : "rgba(255,255,255,0.28)"
        }
      },
      isFull ? "Completa" : `${free} libre${free === 1 ? "" : "s"}`
    ));
  };
  const monthStats = useMemo(() => {
    const monthSessions = sessions.filter((s) => (s.date || "").startsWith(month));
    const colIds = [...coaches.map((c) => c.id)];
    const hasUnassigned = monthSessions.some((s) => !s.coachId || !coaches.find((c) => c.id === s.coachId));
    if (hasUnassigned) colIds.push("__none__");
    const cats = /* @__PURE__ */ new Set();
    const matrix = {};
    const totalsByCoach = {};
    let total = 0;
    const dualSids = ledgerTodo.dualSids || /* @__PURE__ */ new Set();
    for (const s of monthSessions) {
      const cat = categorize(s.title);
      cats.add(cat);
      const col = coaches.find((c) => c.id === s.coachId) ? s.coachId : "__none__";
      matrix[cat] = matrix[cat] || {};
      const w = dualSids.has(s.id) ? 0.5 : 1;
      matrix[cat][col] = (matrix[cat][col] || 0) + w;
      totalsByCoach[col] = (totalsByCoach[col] || 0) + w;
      total += w;
    }
    const orderedCats = [
      ...PRODUCT_ORDER.filter((c) => cats.has(c)),
      ...[...cats].filter((c) => !PRODUCT_ORDER.includes(c)).sort()
    ];
    return { total, colIds, matrix, totalsByCoach, orderedCats, hasUnassigned };
  }, [sessions, month, coaches, ledgerTodo]);
  const selectedIds = Object.keys(selected).filter((k) => selected[k]);
  const selectedSessions = daySessions.filter((s) => selectedIds.includes(s.id));
  function handleSend(toSend) {
    if (!toSend.length) return;
    try {
      const porCoach = /* @__PURE__ */ new Map();
      const sinCoach = [];
      for (const s of toSend) {
        const c = coachOf(s);
        if (c) {
          if (!porCoach.has(c.id)) porCoach.set(c.id, []);
          porCoach.get(c.id).push(s);
        } else {
          sinCoach.push(s);
        }
      }
      let descargados = 0;
      const sinEmail = [];
      let i = 0;
      for (const [coachId, ses] of porCoach) {
        const c = coaches.find((x) => x.id === coachId);
        if (!(c == null ? void 0 : c.email)) {
          sinEmail.push((c == null ? void 0 : c.name) || coachId);
          continue;
        }
        const slug = stripAccents(c.name).replace(/\s+/g, "-");
        setTimeout(() => downloadIcs(ses, coaches, rooms, `axis-${slug}-${date}.ics`), i * 400);
        descargados += ses.length;
        i++;
      }
      const ids = new Set(toSend.filter((s) => {
        const c = coachOf(s);
        return c && c.email;
      }).map((s) => s.id));
      setSessions((prev) => prev.map((s) => ids.has(s.id) ? { ...s, sent: true } : s));
      setSelected({});
      const partes = [];
      if (descargados) partes.push(`Descargado un archivo por coach: al abrir cada uno, su calendario invita SOLO a ese coach a sus sesiones (${descargados} en total).`);
      if (sinEmail.length) partes.push(`Sin email configurado (no se gener\xF3 archivo): ${sinEmail.join(", ")} \u2014 a\xF1\xE1delo en la pesta\xF1a Equipo.`);
      if (sinCoach.length) partes.push(`${sinCoach.length} sesi\xF3n(es) sin coach asignado se han omitido.`);
      setSendState({ status: descargados ? "done" : "error", msg: partes.join(" ") || "Nada que enviar." });
    } catch (e) {
      setSendState({ status: "error", msg: "Error al generar los archivos de calendario: " + e.message });
    }
  }
  const updateSession = (id, patch) => setSessions((p) => p.map((s) => {
    if (s.id !== id) return s;
    const manualKeys = [.../* @__PURE__ */ new Set([...s.manualKeys || [], ...Object.keys(patch)])];
    return { ...s, ...patch, manualKeys };
  }));
  const deleteSession = (id) => setSessions((p) => p.filter((s) => s.id !== id));
  const css = `
    @import url('https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700&family=Barlow:wght@400;500;600;700&display=swap');
    /* Mismo diseño que la Caja de Axis */
    .axis-root { --ink:#12211B; --muted:#5A6B63; --faint:#8A978F; --line:#E3E9E6; --field:#D3DCD8; --soft:#F1F5F3; --bg:#F7F9F8; --accent:#2F6F6D; --accent-soft:#E3F0EF;
      font-family:'Barlow',system-ui,sans-serif; font-size:15px; background:var(--bg); min-height:100vh; color:var(--ink); }
    .axis-root *, .axis-root *::before, .axis-root *::after { box-sizing:border-box; }
    .axis-display { font-family:'Barlow Condensed','Barlow',sans-serif; letter-spacing:.02em; }
    /* cabecera blanca y pestañas subrayadas */
    .axis-head { background:#fff; color:var(--ink); padding:20px 22px 0; border-bottom:1px solid var(--line); box-shadow:0 1px 2px rgba(18,33,27,.04); }
    .axis-head h1 { color:var(--ink); }
    .axis-head .sub { font-size:13px; color:var(--muted); }
    .axis-nav { margin-top:12px; display:flex; gap:26px; overflow-x:auto; -webkit-overflow-scrolling:touch; scrollbar-width:none; }
    .axis-nav::-webkit-scrollbar { display:none; }
    .axis-tab { white-space:nowrap; flex:none; border:none; background:transparent; padding:12px 2px; font:500 15px 'Barlow',sans-serif; color:var(--muted); cursor:pointer; border-bottom:3px solid transparent; margin-bottom:-1px; }
    .axis-tab:hover { color:var(--ink); }
    .axis-tab.on { color:var(--accent); font-weight:700; border-bottom-color:var(--accent); }
    /* botones */
    .axis-btn { border:none; border-radius:10px; padding:9px 15px; font:600 13px 'Barlow',sans-serif; cursor:pointer; transition:border-color .12s, background .12s; }
    .axis-btn.primary { background:var(--ink); color:#fff; }
    .axis-btn.ghost { background:#fff; color:var(--ink); border:1px solid var(--field); }
    .axis-btn.ghost:hover:not(:disabled) { border-color:var(--accent); }
    .axis-btn:disabled { opacity:.45; cursor:not-allowed; }
    .axis-root :focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
    /* campos */
    input, select, textarea { font-family:'Barlow',sans-serif; }
    .axis-input { border:1px solid var(--field); border-radius:10px; padding:0 12px; height:40px; font-size:14px; background:#fff; width:100%; color:var(--ink); }
    textarea.axis-input { height:auto; padding:10px 12px; }
    .axis-input:focus { outline:2px solid var(--accent); outline-offset:0; border-color:var(--accent); }
    /* tarjetas: como las de la Caja (fuera de la propia Caja, que ya trae las suyas) */
    .axis-root section:not(.cj-root *) { border-radius:16px !important; border-color:var(--line) !important; box-shadow:0 1px 2px rgba(18,33,27,.04); }
    .axis-root section:not(.cj-root *) h2.axis-display { letter-spacing:.03em; }
    /* en móvil las tarjetas no se salen de la pantalla: su contenido largo se parte o se desplaza dentro */
    .axis-root section { min-width:0; }
    .axis-root section p { overflow-wrap:anywhere; }
    .axis-root [style*="grid-template-columns"] > * { min-width:0; }
    .axis-root table th { color:var(--ink); }
    .axis-root a { color:var(--accent); }
    /* menú lateral por grupos + subpestañas */
    .axis-root { display:grid; grid-template-columns:236px minmax(0,1fr); align-items:start; }
    .axis-root > * { grid-column:2; min-width:0; }
    .axis-root > .axis-side { grid-column:1; grid-row:1 / span 400; position:sticky; top:0; height:100vh; overflow-y:auto; background:#fff; border-right:1px solid var(--line); padding:24px 14px; display:flex; flex-direction:column; gap:26px; }
    .axis-brand { padding:0 10px; }
    .axis-brand-t { font-size:28px; font-weight:700; text-transform:uppercase; letter-spacing:.08em; line-height:1; color:var(--ink); }
    .axis-brand-s { font-size:12.5px; color:var(--muted); margin-top:5px; }
    .axis-groups { display:flex; flex-direction:column; gap:4px; }
    .axis-group { display:flex; align-items:center; gap:11px; width:100%; text-align:left; border:none; background:transparent; padding:11px 12px; border-radius:10px; font:500 15px 'Barlow',sans-serif; color:var(--muted); cursor:pointer; transition:background .12s, color .12s; }
    .axis-group:hover { background:var(--soft); color:var(--ink); }
    .axis-group.on { background:var(--accent-soft); color:var(--accent); font-weight:700; }
    .axis-group-ico { width:22px; display:inline-flex; align-items:center; justify-content:center; flex:none; }
    .axis-top { background:#fff; border-bottom:1px solid var(--line); padding:20px 26px 0; margin-bottom:6px; }
    .axis-top-t { margin:0; padding-bottom:16px; font-size:26px; font-weight:700; text-transform:uppercase; color:var(--ink); }
    .axis-subnav { display:flex; gap:26px; overflow-x:auto; -webkit-overflow-scrolling:touch; scrollbar-width:none; margin-top:-4px; }
    .axis-subnav::-webkit-scrollbar { display:none; }
    .axis-sub { white-space:nowrap; flex:none; border:none; background:transparent; padding:10px 2px 12px; font:500 15px 'Barlow',sans-serif; color:var(--muted); cursor:pointer; border-bottom:3px solid transparent; margin-bottom:-1px; }
    .axis-sub:hover { color:var(--ink); }
    .axis-sub.on { color:var(--accent); font-weight:700; border-bottom-color:var(--accent); }
    @media (max-width: 900px) {
      .axis-root { display:block; }
      .axis-root > .axis-side { position:sticky; top:0; z-index:40; height:auto; flex-direction:row; align-items:center; gap:12px; padding:10px 12px; border-right:none; border-bottom:1px solid var(--line); overflow:visible; }
      .axis-brand { padding:0 4px; flex:none; }
      .axis-brand-t { font-size:20px; }
      .axis-brand-s { display:none; }
      .axis-groups { flex-direction:row; overflow-x:auto; -webkit-overflow-scrolling:touch; scrollbar-width:none; min-width:0; }
      .axis-groups::-webkit-scrollbar { display:none; }
      .axis-group { width:auto; white-space:nowrap; padding:8px 11px; font-size:14px; gap:7px; }
      .axis-top { padding:12px 16px 0; }
      .axis-top-t { font-size:20px; padding-bottom:10px; }
      .axis-subnav { gap:20px; }
    }
    @media (prefers-reduced-motion: reduce) { .axis-group { transition:none; } }
    .team-row { display:grid; grid-template-columns:36px 110px 150px 1fr auto; gap:8px; align-items:center; margin-bottom:8px; }
    @media (max-width: 720px) {
      .axis-root { font-size:16px; }
      .axis-head { padding:16px 16px 0; }
      .axis-nav { gap:20px; }
      .axis-input { font-size:16px; }
      .team-row { grid-template-columns:36px minmax(0,1fr) auto; }
      .team-row > :nth-child(3), .team-row > :nth-child(4) { grid-column:2 / 4; min-width:0; }
      .team-row > :nth-child(5) { grid-column:3; grid-row:1; }
    }
    .sess-block { position:absolute; box-sizing:border-box; left:4px; right:4px; border-radius:10px; padding:6px 8px; color:#fff; overflow:hidden; box-shadow:0 1px 3px rgba(0,0,0,.18); cursor:pointer; transition:transform .12s; }
    .sess-block:hover { transform:scale(1.012); }
    @media (prefers-reduced-motion: reduce) { .sess-block { transition:none; } .sess-block:hover { transform:none; } .axis-btn { transition:none; } }
    /* ===== Contabilidad: tarjetas, cifras y tablas ===== */
    .ct-page { padding:18px 22px 36px; display:grid; gap:18px; grid-template-columns:minmax(0,1fr); max-width:1240px; }
    .ct-bar { display:flex; gap:12px; flex-wrap:wrap; align-items:center; }
    .ct-year { display:inline-flex; align-items:center; gap:2px; background:#fff; border:1px solid var(--line); border-radius:999px; padding:3px; }
    .ct-year b { padding:0 10px; font-size:22px; }
    .ct-year button { border:none; background:transparent; width:32px; height:32px; border-radius:50%; cursor:pointer; font-size:16px; color:var(--ink); }
    .ct-year button:hover { background:var(--soft); }
    .ct-seg { display:inline-flex; background:var(--soft); border-radius:999px; padding:3px; gap:2px; }
    .ct-seg button { border:none; background:transparent; padding:6px 15px; border-radius:999px; font:600 13px 'Barlow',sans-serif; color:var(--muted); cursor:pointer; }
    .ct-seg button.on { background:#fff; color:var(--ink); box-shadow:0 1px 2px rgba(18,33,27,.14); }
    .ct-card { background:#fff; border:1px solid var(--line); border-radius:16px; padding:18px 20px; box-shadow:0 1px 2px rgba(18,33,27,.04); overflow-x:auto; }
    .ct-kpis { display:grid; grid-template-columns:repeat(auto-fit,minmax(210px,1fr)); gap:14px; }
    .ct-kpi { background:#fff; border:1px solid var(--line); border-radius:16px; padding:15px 18px 15px 22px; position:relative; overflow:hidden; box-shadow:0 1px 2px rgba(18,33,27,.04); }
    .ct-kpi::before { content:""; position:absolute; left:0; top:0; bottom:0; width:5px; background:var(--k,#C9D2CD); }
    .ct-kpi .t { font-size:11.5px; font-weight:600; letter-spacing:.07em; text-transform:uppercase; color:var(--muted); }
    .ct-kpi .v { font-family:'Barlow Condensed','Barlow',sans-serif; font-size:34px; font-weight:700; line-height:1.1; margin-top:4px; }
    .ct-kpi .n { font-size:12.5px; color:var(--muted); margin-top:3px; }
    .ct-h { display:flex; align-items:center; gap:12px; flex-wrap:wrap; margin:0 0 14px; }
    .ct-h h2 { margin:0; font-size:22px; text-transform:uppercase; }
    .ct-h small { color:var(--muted); font-size:13px; }
    .ct-table tbody tr.clic { cursor:pointer; transition:background .12s; }
    .ct-table tbody tr.clic:hover { background:#F7FAF9; }
    .ct-table tbody tr.sel { background:var(--accent-soft); }
    .ct-table tbody tr.sel td:first-child { box-shadow:inset 4px 0 0 var(--accent); }
    .ct-bar2 { display:flex; height:9px; border-radius:999px; overflow:hidden; background:#EDF1EF; min-width:120px; }
    .ct-bar2 i { display:block; height:100%; }
    .ct-bar2 .con { background:#2E7D4F; }
    .ct-bar2 .sin { background:#E0A458; }
    .ct-chip { display:inline-block; padding:1px 9px; border-radius:999px; font-size:11.5px; font-weight:600; background:var(--soft); color:var(--muted); vertical-align:1px; }
    .ct-chip.ok { background:#E6F3EB; color:#1F6B3F; }
    .ct-chip.warn { background:#FDF0DC; color:#8A5A00; }
    .ct-note { font-size:12.5px; color:var(--muted); line-height:1.5; margin:12px 0 0; }
    .ct-empty { border:1px dashed #C9D2CD; border-radius:12px; padding:22px; text-align:center; color:var(--muted); font-size:13.5px; }
    .ct-aviso { border-radius:12px; padding:11px 14px; font-size:13px; background:#FFF7ED; border:1px solid #F3D9B5; color:#7A4A0B; }
    .ct-ok { border-radius:12px; padding:11px 14px; font-size:13px; background:#F0F7F2; border:1px solid #CFE3D6; }
    @media (max-width: 900px) { .ct-page { padding:14px 14px 30px; } .ct-kpi .v { font-size:28px; } }
    /* ===== Ajustes: Equipo y salas ===== */
    .eq-page { padding:18px 22px 36px; display:grid; gap:18px; grid-template-columns:minmax(0,1fr); max-width:1100px; }
    .eq-card { background:#fff; border:1px solid var(--line); border-radius:16px; padding:20px 22px; box-shadow:0 1px 2px rgba(18,33,27,.04); }
    .eq-head { display:flex; gap:16px; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; margin-bottom:16px; }
    .eq-head h2, .eq-card > h2 { margin:0 0 4px; font-size:22px; text-transform:uppercase; }
    .eq-head p, .eq-sub { margin:0; font-size:13.5px; color:var(--muted); max-width:620px; line-height:1.45; }
    .eq-sub { margin-bottom:14px; }
    .eq-pill { font-size:12.5px; font-weight:600; padding:5px 12px; border-radius:999px; background:var(--soft); color:var(--muted); white-space:nowrap; }
    .eq-pill.ok { background:#E6F3EB; color:#1F6B3F; }
    .eq-pill.warn { background:#FDF0DC; color:#8A5A00; }
    .eq-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(310px,1fr)); gap:14px; }
    .eq-person { border:1px solid var(--line); border-radius:14px; padding:14px; display:grid; gap:10px; position:relative; background:#fff; }
    .eq-person::before { content:""; position:absolute; left:0; top:14px; bottom:14px; width:4px; border-radius:0 4px 4px 0; background:var(--c); }
    .eq-top { display:grid; grid-template-columns:44px minmax(0,1fr) auto; gap:12px; align-items:center; }
    .eq-avatar { position:relative; width:44px; height:44px; border-radius:50%; background:var(--c); color:#fff; display:grid; place-items:center; font:700 19px 'Barlow Condensed','Barlow',sans-serif; cursor:pointer; overflow:hidden; }
    .eq-avatar input { position:absolute; inset:0; opacity:0; cursor:pointer; width:100%; height:100%; }
    .eq-who { display:grid; gap:2px; min-width:0; }
    .eq-name { border:none; background:transparent; font:700 17px 'Barlow',sans-serif; color:var(--ink); padding:2px 4px; border-radius:6px; width:100%; }
    .eq-name:hover, .eq-name:focus { background:var(--soft); outline:none; }
    .eq-role { border:none; background:transparent; font:500 13px 'Barlow',sans-serif; color:var(--muted); padding:1px 2px; cursor:pointer; width:100%; }
    .eq-x { border:none; background:transparent; font-size:22px; line-height:1; color:#9AA8A1; width:30px; height:30px; border-radius:8px; cursor:pointer; }
    .eq-x:hover { background:#FBEAEA; color:#9B1C1C; }
    .eq-link { min-height:22px; }
    .eq-acceso { display:flex; gap:8px; align-items:center; flex-wrap:wrap; padding-top:10px; border-top:1px solid #EDF1EF; }
    .eq-check { display:inline-flex; align-items:center; gap:8px; font:600 13.5px 'Barlow',sans-serif; cursor:pointer; }
    .eq-check input { width:18px; height:18px; accent-color:var(--accent); cursor:pointer; }
    .eq-check.off { opacity:.55; cursor:not-allowed; }
    .eq-check.off input { cursor:not-allowed; }
    .eq-rolcaja { border:1px solid var(--field); border-radius:8px; padding:3px 6px; font:500 12.5px 'Barlow',sans-serif; background:#fff; }
    .eq-hint { font-size:12px; color:var(--muted); }
    .eq-form { display:grid; grid-template-columns:repeat(auto-fit,minmax(200px,1fr)); gap:12px; align-items:end; }
    .eq-form label { display:grid; gap:4px; font-size:12px; font-weight:600; color:var(--muted); letter-spacing:.03em; }
    .eq-colors { display:flex; gap:8px; flex-wrap:wrap; align-items:center; height:40px; }
    .eq-colors button { width:26px; height:26px; border-radius:50%; border:2px solid #fff; box-shadow:0 0 0 1px var(--field); cursor:pointer; }
    .eq-colors button.on { box-shadow:0 0 0 2px var(--ink); }
    .eq-salas { display:grid; grid-template-columns:repeat(auto-fill,minmax(240px,1fr)); gap:10px; }
    @media (max-width: 900px) { .eq-page { padding:14px 14px 30px; } }
    /* ===== Pulido general de pantallas (la Caja integrada queda como está) ===== */
    .axis-root { --bg:#F4F7F6; --accent-soft:#E3F0EF; }
    .axis-root section:not(.cj-root *) { padding:20px 22px !important; border-color:#E3E9E6 !important; box-shadow:0 1px 2px rgba(18,33,27,.05), 0 4px 14px rgba(18,33,27,.03); }
    .axis-root section:not(.cj-root *) > h2.axis-display, .axis-root section:not(.cj-root *) > div > h2.axis-display { font-size:22px !important; display:flex; align-items:center; gap:10px; letter-spacing:.03em; }
    .axis-root section:not(.cj-root *) > h2.axis-display::before, .axis-root section:not(.cj-root *) > div > h2.axis-display::before { content:""; width:5px; height:22px; border-radius:3px; background:var(--accent); flex:none; }
    .axis-root table:not(.cj-root *) th { font-size:11.5px !important; letter-spacing:.06em; text-transform:uppercase; font-weight:600 !important; color:var(--muted) !important; border-bottom:1px solid #E3E9E6 !important; padding:10px 10px !important; }
    .axis-root table:not(.cj-root *) td { padding:10px 10px !important; border-bottom:1px solid #EDF1EF !important; font-size:14px !important; }
    .axis-root table:not(.cj-root *) tbody tr { transition:background .12s; }
    .axis-root table:not(.cj-root *) tbody tr:hover { background:#F7FAF9; }
    .axis-root table:not(.cj-root *) tbody tr:last-child td { border-bottom:none !important; }
    .axis-root details:not(.cj-root *) > summary { cursor:pointer; font-weight:700; padding:6px 0; }
    .axis-btn:not(.primary):not(.ghost) { border:1px solid var(--field); background:#fff; }
    .axis-root .axis-btn:not(.cj-root *) { border-radius:999px; padding:8px 16px; }
    .axis-root .axis-btn.primary { background:var(--ink); }
    .axis-root .axis-btn.primary:hover:not(:disabled) { background:var(--accent); }
    .axis-input { border-radius:12px; }
    .axis-root h3 { letter-spacing:.01em; }
    .axis-root ::-webkit-scrollbar { height:10px; width:10px; }
    .axis-root ::-webkit-scrollbar-thumb { background:#CBD6D1; border-radius:999px; border:2px solid transparent; background-clip:padding-box; }
    /* Botón rápido de sincronizar junto al logo */
    .axis-brand { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px 8px; }
    .axis-syncbtn { flex:none; width:34px; height:34px; border-radius:50%; border:1px solid rgba(255,255,255,.28); background:rgba(255,255,255,.06); color:#fff; display:grid; place-items:center; cursor:pointer; transition:background .15s, border-color .15s; }
    .axis-syncbtn:hover:not(:disabled) { background:#2F6F6D; border-color:#2F6F6D; }
    .axis-syncbtn:disabled { opacity:.55; cursor:not-allowed; }
    .axis-syncbtn:focus-visible { outline:2px solid #fff; outline-offset:2px; }
    .axis-syncbtn.girando svg { animation:axis-giro 1s linear infinite; }
    @keyframes axis-giro { to { transform:rotate(360deg); } }
    @media (prefers-reduced-motion: reduce) { .axis-syncbtn.girando svg { animation:none; } }
    .axis-syncbtn { position:relative; }
    .axis-syncbadge { position:absolute; right:-3px; bottom:-3px; width:15px; height:15px; border-radius:50%; font:800 9px/15px 'Barlow',sans-serif; text-align:center; color:#fff; border:2px solid #0A0A0A; box-sizing:content-box; animation:axis-pop .25s ease-out; }
    .axis-syncbadge.ok { background:#2E9E5B; }
    .axis-syncbadge.aviso { background:#E09B2D; }
    @keyframes axis-pop { from { transform:scale(.3); opacity:0; } to { transform:scale(1); opacity:1; } }
    .axis-synctoast { position:fixed; top:16px; right:18px; z-index:50; display:flex; gap:12px; align-items:center; background:#fff; border:1px solid #F3D9B5; border-left:4px solid #E09B2D; border-radius:12px; padding:10px 14px; box-shadow:0 6px 20px rgba(18,33,27,.14); cursor:pointer; font:500 13px 'Barlow',sans-serif; color:#12211B; }
    .axis-synctoast span { color:#2F6F6D; font-weight:600; }
    @media (prefers-reduced-motion: reduce) { .axis-syncbadge { animation:none; } }
    /* ===== KPIs ===== */
    .kp-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(210px,1fr)); gap:14px; }
    .kp-card { text-align:left; background:#fff; border:1px solid var(--line); border-radius:16px; padding:15px 17px 13px 22px; display:grid; gap:6px; cursor:pointer; position:relative; overflow:hidden; font-family:'Barlow',sans-serif; color:var(--ink); box-shadow:0 1px 2px rgba(18,33,27,.04); transition:border-color .12s, box-shadow .12s, transform .12s; }
    .kp-card::before { content:""; position:absolute; left:0; top:0; bottom:0; width:5px; background:var(--k); }
    .kp-card:hover { border-color:var(--k); }
    .kp-card:hover { transform:translateY(-2px); box-shadow:0 8px 20px rgba(18,33,27,.08); }
    .kp-card.on { border-color:var(--k); box-shadow:0 0 0 2px var(--k), 0 8px 20px rgba(18,33,27,.08); background:linear-gradient(180deg,#fff 40%,#F4F8F7); }
    .kp-t { font-size:11.5px; font-weight:600; letter-spacing:.07em; text-transform:uppercase; color:var(--muted); }
    .kp-v { font:700 32px/1.1 'Barlow Condensed','Barlow',sans-serif; }
    .kp-pie { display:flex; justify-content:space-between; align-items:flex-end; gap:8px; min-height:26px; }
    .kp-delta { font-size:12px; font-weight:700; color:var(--muted); background:var(--soft); border-radius:999px; padding:3px 9px; white-space:nowrap; }
    .kp-delta.bien { color:#1F6B3F; background:#E6F3EB; }
    .kp-delta.mal { color:#9B2C2C; background:#FBEAEA; }
    .kp-mini { display:flex; align-items:flex-end; gap:3px; height:26px; flex:none; }
    .kp-mini i { display:block; width:6px; border-radius:4px 4px 1px 1px; }
    @media (prefers-reduced-motion: reduce) { .kp-card { transition:none; } .kp-card:hover { transform:none; } }
    @media (max-width: 900px) { .kp-grid { grid-template-columns:repeat(2,minmax(0,1fr)); } .kp-v { font-size:26px; } .kp-mini { display:none; } }
    /* ===== Menú lateral corporativo: fondo negro, logo y verde Axis ===== */
    .axis-subitems { display:flex; flex-direction:column; gap:2px; margin:4px 0 8px 22px; padding-left:12px; border-left:1px solid rgba(255,255,255,.14); }
    .axis-subitem { text-align:left; border:none; background:transparent; padding:8px 10px; border-radius:8px; font:500 14px 'Barlow',sans-serif; color:rgba(255,255,255,.6); cursor:pointer; }
    .axis-subitem:hover { color:#fff; background:rgba(255,255,255,.06); }
    .axis-subitem.on { color:#fff; font-weight:700; background:rgba(47,111,109,.35); }
    .axis-subitem:focus-visible { outline:2px solid #fff; outline-offset:1px; }
    .axis-subnav { display:none; }
    .axis-top-t { padding-bottom:18px; }
    .axis-root > .axis-side { background:#0A0A0A; border-right:none; color:#fff; padding:28px 14px 22px; gap:34px; }
    .axis-brand { padding:0 12px; }
    .axis-logo { display:block; width:132px; height:auto; }
    .axis-group { color:rgba(255,255,255,.68); }
    .axis-group:hover { background:rgba(255,255,255,.07); color:#fff; }
    .axis-group.on { background:#2F6F6D; color:#fff; }
    .axis-group:focus-visible { outline:2px solid #fff; outline-offset:1px; }
    @media (max-width: 900px) {
      .axis-subitems { display:none; }
      .axis-subnav { display:flex; }
      .axis-top-t { padding-bottom:10px; }
      .axis-root > .axis-side { padding:10px 12px; gap:14px; }
      .axis-logo { width:74px; }
      .axis-brand { padding:0 4px; }
    }
  `;
  const totalH = (DAY_END - DAY_START) * 60 * PX_PER_MIN;
  // Sesiones que coinciden en hora y sala: se reparten lado a lado en vez de taparse.
  const carrilesDia = /* @__PURE__ */ new Map();
  for (const r of rooms) for (const [k, v] of carriles(daySessions.filter((s) => s.roomId === r.id))) carrilesDia.set(k, v);
  const hours = [];
  for (let h = DAY_START; h <= DAY_END; h++) hours.push(h);
  const coachName = (s) => {
    var _a;
    return ((_a = coachOf(s)) == null ? void 0 : _a.name) || s.coachRaw || "\xBFCoach?";
  };
  return /* @__PURE__ */ React.createElement("div", { className: "axis-root" }, /* @__PURE__ */ React.createElement("style", null, css), (autoSyncState.status === "error" || syncedAtMs && Date.now() - syncedAtMs > 864e5) && tab !== "sesiones" && /* @__PURE__ */ React.createElement("div", { role: "status", style: { background: "#FEF3E7", color: "#7A4A0B", padding: "8px 22px", fontSize: 13, fontWeight: 600, cursor: "pointer" }, onClick: () => setTab("sesiones") }, autoSyncState.status === "error" ? "\u26A0\uFE0F Hay un problema con la sincronizaci\xF3n de AimHarder: las cifras pueden no estar al d\xEDa. Pulsa aqu\xED para verlo." : `\u26A0\uFE0F Los datos de AimHarder son de hace ${Math.floor((Date.now() - syncedAtMs) / 864e5)} d\xEDa(s). Pulsa aqu\xED y dale a \xABSincronizar ahora\xBB.`), React.createElement("aside", { className: "axis-side" },
    React.createElement("div", { className: "axis-brand" },
      React.createElement("img", { className: "axis-logo", src: "img/axis-logo-blanco.png", alt: "Axis Health & Performance", width: 480, height: 142 }),
      React.createElement("button", {
        type: "button",
        className: "axis-syncbtn" + (autoSyncState.status === "sync" ? " girando" : ""),
        title: autoSyncState.status === "sync" ? "Sincronizando…" : syncRapido === "ok" ? "Sincronizado" : "Sincronizar ahora (AimHarder, Drive y calendario)",
        "aria-label": "Sincronizar ahora",
        disabled: !autoSyncUrl.trim() || autoSyncState.status === "sync",
        onClick: () => handleRealSync(true)
      }, React.createElement("svg", { viewBox: "0 0 24 24", width: 18, height: 18, fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" },
        React.createElement("path", { d: "M20 11a8 8 0 0 0-14.3-4.6L4 8.5" }), React.createElement("path", { d: "M4 4v4.5h4.5" }), React.createElement("path", { d: "M4 13a8 8 0 0 0 14.3 4.6l1.7-2.1" }), React.createElement("path", { d: "M20 20v-4.5h-4.5" })),
        (syncRapido === "ok" || syncRapido === "aviso") && React.createElement("span", { className: "axis-syncbadge " + syncRapido, "aria-hidden": "true" }, syncRapido === "ok" ? "✓" : "!"))),
    syncRapido === "aviso" && React.createElement("button", { type: "button", className: "axis-synctoast", onClick: () => setTab("sesiones") }, React.createElement("b", null, "Revisa la sincronización"), React.createElement("span", null, "Ver detalle")),
    React.createElement("nav", { className: "axis-groups", "aria-label": "Secciones del panel" }, GRUPOS_NAV.map((g) => React.createElement(React.Fragment, { key: g.id }, React.createElement("button", {
      className: "axis-group" + (GRUPO_DE[tab] === g.id ? " on" : ""),
      "aria-current": GRUPO_DE[tab] === g.id ? "page" : void 0,
      onClick: () => {
        let ult = null;
        try { ult = JSON.parse(localStorage.getItem("axis-ultima") || "{}")[g.id]; } catch (e) { /* nada */ }
        setTab(ult && GRUPO_DE[ult] === g.id ? ult : g.items[0][0]);
      }
    }, React.createElement("span", { className: "axis-group-ico" }, React.createElement(IconoNav, { k: g.ico })), React.createElement("span", null, g.label)),
      GRUPO_DE[tab] === g.id && g.items.length > 1 && React.createElement("div", { className: "axis-subitems" }, g.items.map(([id, label]) => React.createElement("button", {
        key: id, className: "axis-subitem" + (tab === id ? " on" : ""), "aria-current": tab === id ? "page" : void 0, onClick: () => setTab(id)
      }, label))))))),
  (() => {
    const g = GRUPOS_NAV.find((x) => x.id === GRUPO_DE[tab]);
    return React.createElement("div", { className: "axis-top" },
      React.createElement("h1", { className: "axis-display axis-top-t" }, g ? (g.items.find(([id]) => id === tab) || [null, g.label])[1] : ""),
      g && g.items.length > 1 && React.createElement("nav", { className: "axis-subnav", "aria-label": "Apartados de " + g.label }, g.items.map(([id, label]) => React.createElement("button", {
        key: id, className: "axis-sub" + (tab === id ? " on" : ""), "aria-current": tab === id ? "page" : void 0, onClick: () => setTab(id)
      }, label))));
  })(), (tab === "horario" || tab === "sesiones") && /* @__PURE__ */ React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 10, padding: "14px 22px", flexWrap: "wrap" } }, /* @__PURE__ */ React.createElement("button", { className: "axis-btn ghost", onClick: () => setDate(shiftDay(date, -1)), "aria-label": "D\xEDa anterior" }, "\u2190"), /* @__PURE__ */ React.createElement("input", { type: "date", className: "axis-input", style: { width: 150 }, value: date, onChange: (e) => setDate(e.target.value) }), /* @__PURE__ */ React.createElement("button", { className: "axis-btn ghost", onClick: () => setDate(shiftDay(date, 1)), "aria-label": "D\xEDa siguiente" }, "\u2192"), /* @__PURE__ */ React.createElement("button", { className: "axis-btn ghost", onClick: () => setDate(todayISO()) }, "Hoy"), /* @__PURE__ */ React.createElement("span", { className: "axis-display", style: { fontSize: 18, fontWeight: 600, textTransform: "capitalize" } }, fmtDateHuman(date)), /* @__PURE__ */ React.createElement("span", { style: { marginLeft: "auto", fontSize: 13, color: "#5A6B63" } }, daySessions.length, " sesi\xF3n(es)")), sendState.status !== "idle" && /* @__PURE__ */ React.createElement("div", { style: {
    margin: "0 22px 12px",
    padding: "10px 14px",
    borderRadius: 8,
    fontSize: 13,
    background: sendState.status === "error" ? "#FDE8E8" : sendState.status === "done" ? "#E5F4E9" : "#EEF2FF",
    color: sendState.status === "error" ? "#9B1C1C" : "#1F3A2A"
  } }, sendState.status === "sending" ? "\u23F3 " : sendState.status === "done" ? "\u2705 " : "\u26A0\uFE0F ", sendState.msg, /* @__PURE__ */ React.createElement("button", { className: "axis-btn ghost", style: { marginLeft: 10, padding: "2px 8px" }, onClick: () => setSendState({ status: "idle", msg: "" }) }, "Cerrar")), tab === "horario" && /* @__PURE__ */ React.createElement("div", { style: { padding: "0 22px 30px" } }, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 10, marginBottom: 12, flexWrap: "wrap", alignItems: "center" } }, coaches.map((c) => /* @__PURE__ */ React.createElement("span", { key: c.id, style: { display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 600 } }, /* @__PURE__ */ React.createElement("span", { style: { width: 12, height: 12, borderRadius: 3, background: c.color, display: "inline-block" } }), c.name)), /* @__PURE__ */ React.createElement("span", { style: { marginLeft: "auto", display: "flex", gap: 8 } }, /* @__PURE__ */ React.createElement(
    "button",
    {
      className: "axis-btn primary",
      disabled: !daySessions.length || sendState.status === "sending",
      onClick: () => handleSend(daySessions.filter((s) => !s.sent))
    },
    "Descargar .ics del d\xEDa (",
    daySessions.filter((s) => !s.sent).length,
    ")"
  ))), !daySessions.length ? /* @__PURE__ */ React.createElement("div", { style: { background: "#fff", border: "1px dashed #C9D2CD", borderRadius: 12, padding: 40, textAlign: "center", color: "#5A6B63" } }, "No hay sesiones para este d\xEDa. Pulsa \xABSincronizar ahora\xBB en la pesta\xF1a ", /* @__PURE__ */ React.createElement("b", null, "Sincronizaci\xF3n"), " o a\xF1ade una sesi\xF3n manual.") : /* @__PURE__ */ React.createElement("div", { style: { display: "grid", gridTemplateColumns: `56px repeat(${rooms.length}, 1fr)`, background: "#fff", border: "1px solid #DDE4E0", borderRadius: 12, overflow: "hidden" } }, /* @__PURE__ */ React.createElement("div", { style: { borderBottom: "2px solid #12211B" } }), rooms.map((r) => /* @__PURE__ */ React.createElement("div", { key: r.id, className: "axis-display", style: { padding: "10px 12px", fontSize: 18, fontWeight: 700, textTransform: "uppercase", borderBottom: "2px solid #12211B", borderLeft: "1px solid #EDF1EF" } }, r.name, /* @__PURE__ */ React.createElement("span", { style: { fontFamily: "Barlow", fontSize: 12, fontWeight: 500, color: "#5A6B63", marginLeft: 8 } }, daySessions.filter((s) => s.roomId === r.id).length, " sesiones"))), /* @__PURE__ */ React.createElement("div", { style: { position: "relative", height: totalH } }, hours.map((h) => /* @__PURE__ */ React.createElement("div", { key: h, style: { position: "absolute", top: (h - DAY_START) * 60 * PX_PER_MIN - 7, right: 8, fontSize: 11, color: "#8A978F" } }, pad(h), ":00"))), rooms.map((r) => /* @__PURE__ */ React.createElement("div", { key: r.id, style: { position: "relative", height: totalH, borderLeft: "1px solid #EDF1EF" } }, hours.map((h) => /* @__PURE__ */ React.createElement("div", { key: h, style: { position: "absolute", top: (h - DAY_START) * 60 * PX_PER_MIN, left: 0, right: 0, borderTop: "1px solid #EDF1EF" } })), date === todayISO() && nowMin >= DAY_START * 60 && nowMin <= DAY_END * 60 && /* @__PURE__ */ React.createElement("div", { style: { position: "absolute", top: (nowMin - DAY_START * 60) * PX_PER_MIN, left: 0, right: 0, borderTop: "2px solid #E11D48", zIndex: 3 } }), daySessions.filter((s) => s.roomId === r.id).map((s) => {
    const top = Math.max(0, (toMin(s.start) - DAY_START * 60) * PX_PER_MIN);
    const h = Math.max(26, (toMin(s.end) - toMin(s.start)) * PX_PER_MIN - 2);
    return /* @__PURE__ */ React.createElement(
      "div",
      {
        key: s.id,
        className: "sess-block",
        role: "button",
        tabIndex: 0,
        style: { top, height: h, background: colorOf(s), opacity: s.sent ? 0.85 : 1, ...(carrilesDia.get(s.id) && carrilesDia.get(s.id).n > 1 ? { left: `calc(${(carrilesDia.get(s.id).i / carrilesDia.get(s.id).n * 100).toFixed(3)}% + 3px)`, right: "auto", width: `calc(${(100 / carrilesDia.get(s.id).n).toFixed(3)}% - 6px)` } : {}) },
        title: `${s.title} \xB7 ${coachName(s)} \xB7 ${s.start}\u2013${s.end}${s.client ? " \xB7 " + s.client : ""}`,
        onClick: () => {
          setSelected((p) => ({ ...p, [s.id]: !p[s.id] }));
        }
      },
      /* @__PURE__ */ React.createElement("div", { style: { fontSize: 12, fontWeight: 700, display: "flex", justifyContent: "space-between", gap: 6 } }, /* @__PURE__ */ React.createElement("span", null, coachName(s)), /* @__PURE__ */ React.createElement("span", { style: { fontWeight: 500 } }, s.start, "\u2013", s.end, " ", s.sent ? "\u{1F4C5}" : "", selected[s.id] ? " \u2611" : "")),
      h > 40 && /* @__PURE__ */ React.createElement("div", { style: { fontSize: 11, opacity: 0.9, whiteSpace: "nowrap", textOverflow: "ellipsis", overflow: "hidden" } }, s.title, s.client ? ` \xB7 ${s.client}` : ""),
      h > 40 && capacityBadge(s)
    );
  })))), selectedSessions.length > 0 && /* @__PURE__ */ React.createElement("div", { style: { marginTop: 12, display: "flex", gap: 10, alignItems: "center" } }, /* @__PURE__ */ React.createElement("span", { style: { fontSize: 13 } }, selectedSessions.length, " sesi\xF3n(es) seleccionada(s) (toca los bloques para seleccionar)"), /* @__PURE__ */ React.createElement("button", { className: "axis-btn primary", disabled: sendState.status === "sending", onClick: () => handleSend(selectedSessions) }, "Descargar .ics de la selecci\xF3n"), /* @__PURE__ */ React.createElement("button", { className: "axis-btn ghost", onClick: () => setSelected({}) }, "Quitar selecci\xF3n"))), tab === "sesiones" && /* @__PURE__ */ React.createElement("div", { style: { padding: "0 22px 30px", display: "grid", gap: 18 } }, /* @__PURE__ */ React.createElement("section", { style: { background: "#fff", border: "2px solid #12211B", borderRadius: 12, padding: 16 } }, /* @__PURE__ */ React.createElement("h2", { className: "axis-display", style: { margin: "0 0 6px", fontSize: 20, textTransform: "uppercase" } }, "Sincronizaci\xF3n autom\xE1tica"), /* @__PURE__ */ React.createElement("p", { style: { margin: "0 0 10px", fontSize: 13, color: "#5A6B63" } }, "Pega aqu\xED la URL que te da el script ", /* @__PURE__ */ React.createElement("code", null, "sync_axis.py"), " una sola vez. A partir de ah\xED, cada vez que abras este panel se actualizar\xE1n solas las sesiones Y los pagos (pesta\xF1a Resumen mensual), sin copiar ni pegar nada m\xE1s. Si borras algo en AimHarder, tambi\xE9n desaparece de aqu\xED en la siguiente sincronizaci\xF3n."), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 10, flexWrap: "wrap" } }, /* @__PURE__ */ React.createElement(
    "input",
    {
      className: "axis-input",
      style: { flex: 1, minWidth: 260 },
      placeholder: "https://api.github.com/gists/xxxxxxxxxxxx",
      value: autoSyncUrl,
      onChange: (e) => setAutoSyncUrl(e.target.value)
    }
  ), /* @__PURE__ */ React.createElement("button", { className: "axis-btn primary", onClick: () => handleRealSync(true), disabled: !autoSyncUrl.trim() || autoSyncState.status === "sync" }, autoSyncState.status === "sync" ? "Sincronizando\u2026" : "Sincronizar ahora")), autoSyncState.status !== "idle" && /* @__PURE__ */ React.createElement("p", { style: { marginTop: 10, fontSize: 13, color: autoSyncState.status === "error" ? "#9B1C1C" : "#1F3A2A" } }, autoSyncState.status === "sync" ? "\u23F3 " : autoSyncState.status === "done" ? "\u2705 " : "\u26A0\uFE0F ", autoSyncState.msg), /* @__PURE__ */ React.createElement("div", { style: { marginTop: 10, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" } }, /* @__PURE__ */ React.createElement("input", { className: "axis-input", type: "password", style: { width: 260 }, placeholder: "Clave de sincronización", value: syncKey, onChange: (e) => setSyncKey(e.target.value) }), /* @__PURE__ */ React.createElement("span", { style: { fontSize: 12, color: "#5A6B63" } }, syncKey.trim() ? "«Sincronizar ahora» entra en AimHarder en ese momento (1-2 min). Además, al abrir el panel se sincroniza solo si los datos tienen más de 3 horas." : "Introdúcela una vez en cada portátil para que «Sincronizar ahora» entre en AimHarder en ese momento."))), /* @__PURE__ */ React.createElement("section", { style: { background: "#fff", border: "1px solid #DDE4E0", borderRadius: 12, padding: 16 } }, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center" } }, /* @__PURE__ */ React.createElement("h2", { className: "axis-display", style: { margin: 0, fontSize: 20, textTransform: "uppercase" } }, "Sesiones del ", fmtDateHuman(date))), !daySessions.length && /* @__PURE__ */ React.createElement("p", { style: { fontSize: 13, color: "#5A6B63" } }, "Sin sesiones este d\xEDa."), /* @__PURE__ */ React.createElement("div", { style: { display: "grid", gap: 8, marginTop: 10, overflowX: "auto", gridTemplateColumns: "minmax(min-content, 1fr)" } }, daySessions.map((s) => /* @__PURE__ */ React.createElement("div", { key: s.id, style: { display: "grid", gridTemplateColumns: "70px 70px 1fr 1fr 1fr 1fr 60px", gap: 6, alignItems: "center", fontSize: 13 } }, /* @__PURE__ */ React.createElement("input", { className: "axis-input", type: "time", value: s.start, onChange: (e) => updateSession(s.id, { start: e.target.value }) }), /* @__PURE__ */ React.createElement("input", { className: "axis-input", type: "time", value: s.end, onChange: (e) => updateSession(s.id, { end: e.target.value }) }), /* @__PURE__ */ React.createElement("select", { className: "axis-input", value: s.coachId || "", onChange: (e) => updateSession(s.id, { coachId: e.target.value || null }) }, /* @__PURE__ */ React.createElement("option", { value: "" }, "(", s.coachRaw || "sin coach", ")"), coaches.map((c) => /* @__PURE__ */ React.createElement("option", { key: c.id, value: c.id }, c.name))), /* @__PURE__ */ React.createElement("select", { className: "axis-input", value: s.roomId, onChange: (e) => updateSession(s.id, { roomId: e.target.value }) }, rooms.map((r) => /* @__PURE__ */ React.createElement("option", { key: r.id, value: r.id }, r.name))), /* @__PURE__ */ React.createElement("input", { className: "axis-input", value: s.title, onChange: (e) => updateSession(s.id, { title: e.target.value }), placeholder: "Actividad" }), /* @__PURE__ */ React.createElement("input", { className: "axis-input", value: s.client || "", onChange: (e) => updateSession(s.id, { client: e.target.value }), placeholder: "Cliente" }), /* @__PURE__ */ React.createElement("button", { className: "axis-btn ghost", onClick: () => deleteSession(s.id), "aria-label": "Eliminar sesi\xF3n" }, "\u{1F5D1}")))))), tab === "stats" && (() => {
    const colName = (id) => {
      var _a;
      return id === "__none__" ? "Sin asignar" : ((_a = coaches.find((c) => c.id === id)) == null ? void 0 : _a.name) || id;
    };
    const colColor = (id) => {
      var _a;
      return id === "__none__" ? UNKNOWN_COLOR : ((_a = coaches.find((c) => c.id === id)) == null ? void 0 : _a.color) || UNKNOWN_COLOR;
    };
    const maxCoach = Math.max(1, ...Object.values(monthStats.totalsByCoach));
    const cell = { padding: "8px 10px", borderBottom: "1px solid #EDF1EF", fontSize: 13, textAlign: "center" };
    return /* @__PURE__ */ React.createElement("div", { style: { padding: "0 22px 30px", display: "grid", gap: 18 } }, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" } }, /* @__PURE__ */ React.createElement("button", { className: "axis-btn ghost", onClick: () => setMonth(shiftMonth(month, -1)), "aria-label": "Mes anterior" }, "\u2190"), /* @__PURE__ */ React.createElement("input", { type: "month", className: "axis-input", style: { width: 160 }, value: month, onChange: (e) => setMonth(e.target.value) }), /* @__PURE__ */ React.createElement("button", { className: "axis-btn ghost", onClick: () => setMonth(shiftMonth(month, 1)), "aria-label": "Mes siguiente" }, "\u2192"), /* @__PURE__ */ React.createElement("span", { className: "axis-display", style: { fontSize: 20, fontWeight: 700, textTransform: "uppercase" } }, monthLabel(month)), /* @__PURE__ */ React.createElement("span", { style: { marginLeft: "auto", fontSize: 13, color: "#5A6B63" } }, monthStats.total, " sesi\xF3n(es) en el panel este mes")), monthStats.total === 0 ? /* @__PURE__ */ React.createElement("div", { style: { background: "#fff", border: "1px dashed #C9D2CD", borderRadius: 12, padding: 40, textAlign: "center", color: "#5A6B63" } }, "No hay sesiones cargadas para ", monthLabel(month), ". El resumen cuenta las sesiones importadas o creadas en el panel.") : /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("section", { style: { background: "#fff", border: "1px solid #DDE4E0", borderRadius: 12, padding: 16 } }, /* @__PURE__ */ React.createElement("h2", { className: "axis-display", style: { margin: "0 0 12px", fontSize: 20, textTransform: "uppercase" } }, "Sesiones por coach"), React.createElement(GraficaBarras, {
      aria: "Sesiones por coach", fmt: (v) => String(Math.round(v)), alto: 270,
      items: monthStats.colIds.filter((id) => monthStats.totalsByCoach[id]).map((id) => {
        const n = monthStats.totalsByCoach[id], tot = Object.values(monthStats.totalsByCoach).reduce((a, b) => a + b, 0);
        return { k: id, label: colName(id), v: n, color: colColor(id), tip: [`${Math.round(n / tot * 100)} % de las sesiones del mes`] };
      })
    })), /* @__PURE__ */ React.createElement("section", { style: { background: "#fff", border: "1px solid #DDE4E0", borderRadius: 12, padding: 16, overflowX: "auto" } }, /* @__PURE__ */ React.createElement("h2", { className: "axis-display", style: { margin: "0 0 12px", fontSize: 20, textTransform: "uppercase" } }, "Desglose por tipo de producto"), /* @__PURE__ */ React.createElement("table", { style: { borderCollapse: "collapse", width: "100%", minWidth: 520 } }, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("th", { style: { ...cell, textAlign: "left", borderBottom: "2px solid #12211B", fontSize: 12, color: "#5A6B63" } }, "Producto"), monthStats.colIds.map((id) => /* @__PURE__ */ React.createElement("th", { key: id, style: { ...cell, borderBottom: "2px solid #12211B" } }, /* @__PURE__ */ React.createElement("span", { style: { display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700 } }, /* @__PURE__ */ React.createElement("span", { style: { width: 10, height: 10, borderRadius: 3, background: colColor(id), display: "inline-block" } }), colName(id)))), /* @__PURE__ */ React.createElement("th", { style: { ...cell, borderBottom: "2px solid #12211B", fontSize: 12 } }, "Total"))), /* @__PURE__ */ React.createElement("tbody", null, monthStats.orderedCats.map((cat) => {
      const row = monthStats.matrix[cat] || {};
      const rowTotal = Object.values(row).reduce((a, b) => a + b, 0);
      return /* @__PURE__ */ React.createElement("tr", { key: cat }, /* @__PURE__ */ React.createElement("td", { style: { ...cell, textAlign: "left", fontWeight: 600 } }, cat), monthStats.colIds.map((id) => /* @__PURE__ */ React.createElement("td", { key: id, style: { ...cell, color: row[id] ? "#12211B" : "#C4CDC8" } }, row[id] || "\u2013")), /* @__PURE__ */ React.createElement("td", { style: { ...cell, fontWeight: 700 } }, rowTotal));
    }), /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", { style: { ...cell, textAlign: "left", fontWeight: 700, borderTop: "2px solid #12211B" } }, "Total"), monthStats.colIds.map((id) => /* @__PURE__ */ React.createElement("td", { key: id, style: { ...cell, fontWeight: 700, borderTop: "2px solid #12211B" } }, monthStats.totalsByCoach[id] || 0)), /* @__PURE__ */ React.createElement("td", { style: { ...cell, fontWeight: 800, borderTop: "2px solid #12211B" } }, monthStats.total)))), monthStats.hasUnassigned && /* @__PURE__ */ React.createElement("p", { style: { fontSize: 12, color: "#9B1C1C", marginBottom: 0 } }, 'Hay sesiones sin coach asignado: as\xEDgnalas en "Sincronizaci\xF3n" (Sesiones del d\xEDa) para que cuenten a su profesional.'), /* @__PURE__ */ React.createElement("p", { style: { fontSize: 12, color: "#5A6B63", marginBottom: 0 } }, "El tipo de producto se detecta del nombre de la actividad (individual, pack 4/8, small group o grupo, online, valoraci\xF3n, fisio). Lo no reconocido aparece con su propio nombre."))), /* @__PURE__ */ React.createElement("section", { style: { background: "#fff", border: "1px solid #DDE4E0", borderRadius: 12, padding: 16, overflowX: "auto" } }, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 10 } }, /* @__PURE__ */ React.createElement("h2", { className: "axis-display", style: { margin: 0, fontSize: 20, textTransform: "uppercase" } }, "Facturaci\xF3n \xB7 pagos AimHarder"), /* @__PURE__ */ React.createElement("span", { style: { display: "flex", gap: 6, marginLeft: "auto" } }, [["fin", "Cobrados"], ["pen", "Pendientes"], ["todos", "Todos"]].map(([id, label]) => /* @__PURE__ */ React.createElement(
      "button",
      {
        key: id,
        className: "axis-btn",
        onClick: () => setPayFilter(id),
        style: { padding: "5px 12px", background: payFilter === id ? "#12211B" : "#fff", color: payFilter === id ? "#fff" : "#12211B", border: "1px solid #C9D2CD" }
      },
      label
    )))), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 24, flexWrap: "wrap", marginBottom: 14 } }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("div", { style: { fontSize: 12, color: "#5A6B63" } }, "Cobrado en ", monthLabel(month)), /* @__PURE__ */ React.createElement("div", { className: "axis-display", style: { fontSize: 30, fontWeight: 700 } }, eur(payStats.sumFin)), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 12, color: "#5A6B63" } }, payStats.nFin, " pago(s)")), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("div", { style: { fontSize: 12, color: "#5A6B63" } }, "Pendiente de cobro"), /* @__PURE__ */ React.createElement("div", { className: "axis-display", style: { fontSize: 30, fontWeight: 700, color: payStats.sumPen > 0 ? "#B45309" : "#12211B" } }, eur(payStats.sumPen)), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 12, color: "#5A6B63" } }, payStats.nPen, " pago(s)"))), payStats.n === 0 ? /* @__PURE__ */ React.createElement("p", { style: { fontSize: 13, color: "#5A6B63" } }, "No hay pagos ", payFilter === "fin" ? "cobrados" : payFilter === "pen" ? "pendientes" : "", " en ", monthLabel(month), ".") : /* @__PURE__ */ React.createElement("table", { style: { borderCollapse: "collapse", width: "100%", minWidth: 560 } }, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("th", { style: { padding: "8px 10px", borderBottom: "2px solid #12211B", fontSize: 12, color: "#5A6B63", textAlign: "left" } }, "Producto"), payStats.cols.map((c) => {
      var _a;
      return /* @__PURE__ */ React.createElement("th", { key: c, style: { padding: "8px 10px", borderBottom: "2px solid #12211B", fontSize: 12, fontWeight: 700, textAlign: "right" } }, /* @__PURE__ */ React.createElement("span", { style: { display: "inline-flex", alignItems: "center", gap: 6 } }, /* @__PURE__ */ React.createElement("span", { style: { width: 10, height: 10, borderRadius: 3, background: c === "axis" ? AXIS_COLOR : ((_a = coaches.find((x) => x.id === c)) == null ? void 0 : _a.color) || "#3A4A42", display: "inline-block" } }), CREATOR_LABELS[c] || c));
    }), /* @__PURE__ */ React.createElement("th", { style: { padding: "8px 10px", borderBottom: "2px solid #12211B", fontSize: 12, textAlign: "right" } }, "Total"))), /* @__PURE__ */ React.createElement("tbody", null, payStats.orderedCats.map((cat) => {
      const row = payStats.matrix[cat] || {};
      const rowAmt = Object.values(row).reduce((a, x) => a + x.amt, 0);
      const rowN = Object.values(row).reduce((a, x) => a + x.n, 0);
      return /* @__PURE__ */ React.createElement("tr", { key: cat }, /* @__PURE__ */ React.createElement("td", { style: { padding: "8px 10px", borderBottom: "1px solid #EDF1EF", fontSize: 13, fontWeight: 600 } }, cat), payStats.cols.map((c) => /* @__PURE__ */ React.createElement("td", { key: c, style: { padding: "8px 10px", borderBottom: "1px solid #EDF1EF", fontSize: 13, textAlign: "right", color: row[c] ? "#12211B" : "#C4CDC8" } }, row[c] ? /* @__PURE__ */ React.createElement(React.Fragment, null, eur(row[c].amt), " ", /* @__PURE__ */ React.createElement("span", { style: { fontSize: 11, color: "#5A6B63" } }, "(", row[c].n, ")")) : "\u2013")), /* @__PURE__ */ React.createElement("td", { style: { padding: "8px 10px", borderBottom: "1px solid #EDF1EF", fontSize: 13, textAlign: "right", fontWeight: 700 } }, eur(rowAmt), " ", /* @__PURE__ */ React.createElement("span", { style: { fontSize: 11, color: "#5A6B63" } }, "(", rowN, ")")));
    }), /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", { style: { padding: "8px 10px", borderTop: "2px solid #12211B", fontSize: 13, fontWeight: 700 } }, "Total"), payStats.cols.map((c) => {
      var _a, _b;
      return /* @__PURE__ */ React.createElement("td", { key: c, style: { padding: "8px 10px", borderTop: "2px solid #12211B", fontSize: 13, textAlign: "right", fontWeight: 700 } }, eur(((_a = payStats.totals[c]) == null ? void 0 : _a.amt) || 0), " ", /* @__PURE__ */ React.createElement("span", { style: { fontSize: 11, color: "#5A6B63" } }, "(", ((_b = payStats.totals[c]) == null ? void 0 : _b.n) || 0, ")"));
    }), /* @__PURE__ */ React.createElement("td", { style: { padding: "8px 10px", borderTop: "2px solid #12211B", fontSize: 13, textAlign: "right", fontWeight: 800 } }, eur(payStats.grand), " ", /* @__PURE__ */ React.createElement("span", { style: { fontSize: 11, color: "#5A6B63" } }, "(", payStats.n, ")"))))), /* @__PURE__ */ React.createElement("p", { style: { fontSize: 12, color: "#5A6B63", marginBottom: 0 } }, '"Creado por" indica qui\xE9n registr\xF3 el cobro, no necesariamente qui\xE9n dio la sesi\xF3n. La columna "Axis" re\xFAne los pagos creados con la cuenta del centro (Axis Health & Performance) o por el administrador: son ingresos del centro y no se suman a Marc, igual que en el Excel del plan financiero.')));
  })(), tab === "stats" && React.createElement(CobrosPorArea, { payments, month, payFilter, areaDe }), tab === "stats" && /* @__PURE__ */ React.createElement(PagosExternosCard, { payments: paymentsRaw, setPayments, syncKey, serverUrl: SYNC_SERVER_URL, month }), tab === "cajaapp" && React.createElement(CajaIntegrada, { month, setMonth, sinTarifas: true }), tab === "tarifas" && React.createElement(CajaIntegrada, { month, setMonth, fijo: "tarifas" }), tab === "kpis" && React.createElement(KpisTab, { payments, sessions, caja, nowMin }), tab === "tesoreria" && React.createElement(TesoreriaTab, { payments, caja, irASync: () => setTab("sesiones") }), (tab === "conta" || tab === "gastos") && React.createElement(ContabilidadTab, { key: tab, payments, areaDe, caja, vista: tab, irASync: () => setTab("sesiones") }), tab === "gestoria" && React.createElement(GestoriaTab, { payments, caja, irASync: () => setTab("sesiones") }), tab === "caja" && React.createElement(TodosLosCobros, { payments, areaDe, month, creditos: creditosCaja }), tab === "caja" && /* @__PURE__ */ React.createElement(CajaAxis.CajaTab, { caja, info: cajaAplicada.info, month, setMonth, creditos: creditosCaja }), tab === "objetivos" && /* @__PURE__ */ React.createElement(ObjetivosTab, { payments, coaches }), tab === "personas" && /* @__PURE__ */ React.createElement(PersonasTab, { payments, sessions, coaches, nowMin }), tab === "gestion" && /* @__PURE__ */ React.createElement(GestionTab, { payments, sessions, coaches, nowMin }), tab === "equipo" && React.createElement(EquipoSalas, { coaches, setCoaches, rooms, setRooms, caja, equipoEstado, invitarCal, setInvitarCal }));
}
// ---------- Ajustes › Equipo y salas: personas con su email (se guardan en Supabase) y salas
const ROLES_EQUIPO = ["Entrenador personal", "Fisioterapeuta", "Nutricionista", "Entrenador personal / Fisio", "Recepción", "Otro"];
const COLORES_EQUIPO = ["#0D9488", "#2563EB", "#D97706", "#9333EA", "#DB2777", "#0891B2", "#16A34A", "#DC2626", "#4F46E5", "#CA8A04"];
const emailValido = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(e || "").trim());
function EquipoSalas({ coaches, setCoaches, rooms, setRooms, caja, equipoEstado, invitarCal, setInvitarCal }) {
  const h = React.createElement;
  const [nuevo, setNuevo] = useState({ name: "", role: "Entrenador personal", email: "", color: COLORES_EQUIPO[coaches.length % COLORES_EQUIPO.length] });
  const [aviso, setAviso] = useState("");
  const esAdmin = !!caja && caja.estado === "ok" && caja.rol === "admin";
  const [accesos, setAccesos] = useState({}); // email → { rol, tiene_usuario }
  const [accMsg, setAccMsg] = useState("");
  const cargarAccesos = async () => {
    const sb = window.__cajaSb;
    if (!esAdmin || !sb) return;
    const r = await sb.rpc("caja_estado_accesos");
    if (r.error) return setAccMsg("No se han podido leer los accesos: " + r.error.message);
    const m = {};
    for (const a of r.data || []) m[a.email] = a;
    setAccesos(m);
  };
  useEffect(() => { cargarAccesos(); }, [esAdmin]);
  const claveEmail = (c) => String((c && c.email) || "").trim().toLowerCase();
  const darAcceso = async (c, rol) => {
    const sb = window.__cajaSb;
    const r = await sb.rpc("caja_dar_acceso", { p_email: claveEmail(c), p_rol: rol, p_nombre: c.name });
    setAccMsg(r.error ? "No se ha podido dar el acceso: " + r.error.message : "");
    await cargarAccesos();
  };
  const quitarAcceso = async (c) => {
    if (!window.confirm(`¿Quitar a ${c.name} el acceso a la Caja?`)) return;
    const sb = window.__cajaSb;
    const r = await sb.rpc("caja_quitar_acceso", { p_email: claveEmail(c) });
    setAccMsg(r.error ? "No se ha podido quitar el acceso: " + r.error.message : "");
    await cargarAccesos();
  };
  const cambia = (i, patch) => setCoaches((p) => p.map((x, j) => j === i ? { ...x, ...patch } : x));
  const inicial = (n) => (String(n || "?").trim().charAt(0) || "?").toUpperCase();
  const anadir = (ev) => {
    ev.preventDefault();
    const name = nuevo.name.trim();
    if (!name) return setAviso("Escribe el nombre de la persona.");
    if (nuevo.email.trim() && !emailValido(nuevo.email)) return setAviso("Ese email no parece válido.");
    if (coaches.some((c) => nameKey(c.name) === nameKey(name))) return setAviso("Ya hay alguien con ese nombre.");
    setCoaches((p) => [...p, { id: uid(), name, role: nuevo.role, color: nuevo.color, email: nuevo.email.trim() }]);
    setNuevo({ name: "", role: "Entrenador personal", email: "", color: COLORES_EQUIPO[(coaches.length + 1) % COLORES_EQUIPO.length] });
    setAviso("");
  };
  const quitar = (i) => {
    const c = coaches[i];
    if (window.confirm(`¿Quitar a ${c.name} del equipo? Sus sesiones pasarán a salir como «Sin asignar».`)) setCoaches((p) => p.filter((x, j) => j !== i));
  };
  const est = equipoEstado || { st: "local", msg: "" };
  const pastilla = est.st === "ok" ? { t: "Guardado en Supabase", c: "ok" } : est.st === "guardando" || est.st === "cargando" ? { t: est.st === "guardando" ? "Guardando…" : "Cargando…", c: "" } : est.st === "error" ? { t: "Error al guardar", c: "warn" } : { t: caja && caja.estado === "ok" && !caja.puedeEditar ? "Solo lectura" : "Solo en este ordenador", c: "warn" };
  const conEmail = coaches.filter((c) => emailValido(c.email)).length;
  return h("div", { className: "eq-page" },
    h("section", { className: "eq-card" },
      h("div", { className: "eq-head" },
        h("div", null,
          h("h2", { className: "axis-display" }, "Calendario"),
          h("p", null, invitarCal ? "Invitaciones ACTIVADAS: al sincronizar, cada coach con email recibe sus sesiones en su Google Calendar y se le avisa si se cambian o se borran." : "MODO PRUEBA: no se envía ninguna invitación a los coaches. Las sesiones se siguen creando en el calendario de la cuenta de Google conectada, pero sin invitados y sin avisos.")),
        h("label", { className: "eq-check" + (esAdmin ? "" : " off"), title: esAdmin ? "" : "Solo un administrador de la Caja puede cambiarlo" },
          h("input", { type: "checkbox", checked: !!invitarCal, disabled: !esAdmin, onChange: (e) => { if (e.target.checked && !window.confirm("¿Activar las invitaciones? Desde la próxima sincronización, los coaches con email recibirán las sesiones nuevas en su calendario.")) return; setInvitarCal(e.target.checked); } }),
          h("span", null, "Enviar invitaciones a los coaches")))),
    h("section", { className: "eq-card" },
      h("div", { className: "eq-head" },
        h("div", null,
          h("h2", { className: "axis-display" }, "Equipo"),
          h("p", null, "Da de alta aquí a cada persona con su email. Se guarda en Supabase, llega a todos los ordenadores y es el email al que se envían sus sesiones del calendario.")),
        h("span", { className: "eq-pill " + pastilla.c, title: est.msg || "" }, pastilla.t)),
      est.st === "error" && h("div", { className: "ct-aviso", style: { marginBottom: 12 } }, est.msg),
      est.st === "local" && h("div", { className: "ct-aviso", style: { marginBottom: 12 } }, "Entra con tu usuario en la pestaña «Caja» para que los cambios se guarden en Supabase y lleguen al resto de ordenadores."),
      h("div", { className: "eq-grid" }, coaches.map((c, i) => h("div", { key: c.id, className: "eq-person", style: { "--c": c.color } },
        h("div", { className: "eq-top" },
          h("label", { className: "eq-avatar", title: "Cambiar el color" }, inicial(c.name), h("input", { type: "color", value: c.color, onChange: (e) => cambia(i, { color: e.target.value }), "aria-label": `Color de ${c.name}` })),
          h("div", { className: "eq-who" },
            h("input", { className: "eq-name", value: c.name, onChange: (e) => cambia(i, { name: e.target.value }), "aria-label": "Nombre" }),
            h("select", { className: "eq-role", value: c.role, onChange: (e) => cambia(i, { role: e.target.value }), "aria-label": "Puesto" }, [...new Set([...ROLES_EQUIPO, c.role])].map((r) => h("option", { key: r, value: r }, r)))),
          h("button", { type: "button", className: "eq-x", title: `Quitar a ${c.name}`, "aria-label": `Quitar a ${c.name}`, onClick: () => quitar(i) }, "×")),
        h("input", { className: "axis-input", type: "email", placeholder: "email@dominio.com", value: c.email || "", disabled: esAdmin && !!accesos[claveEmail(c)], title: esAdmin && accesos[claveEmail(c)] ? "Quita primero el acceso a la Caja para cambiar el email" : void 0, onChange: (e) => cambia(i, { email: e.target.value }), "aria-label": `Email de ${c.name}` }),
        esAdmin && accesos[claveEmail(c)] && h("div", { className: "eq-hint" }, "Para cambiar o borrar el email, quita primero el acceso a la Caja."),
        esAdmin && h("div", { className: "eq-acceso" }, (() => {
          const a = accesos[claveEmail(c)];
          const valido = emailValido(c.email);
          const esAdminFila = !!a && a.rol === "admin";
          return h(React.Fragment, null,
            h("label", { className: "eq-check" + (!valido || esAdminFila ? " off" : "") },
              h("input", { type: "checkbox", checked: !!a, disabled: !valido || esAdminFila, onChange: (e) => e.target.checked ? darAcceso(c, "editor") : quitarAcceso(c) }),
              h("span", null, "Acceso a la Caja")),
            a && !esAdminFila && h("select", { className: "eq-rolcaja", value: a.rol, onChange: (e) => darAcceso(c, e.target.value), "aria-label": "Permiso en la Caja" }, h("option", { value: "editor" }, "Puede editar"), h("option", { value: "lector" }, "Solo ver")),
            esAdminFila && h("span", { className: "ct-chip ok" }, "Administrador"),
            a && !a.tiene_usuario && h("span", { className: "ct-chip warn", title: "Tiene permiso, pero todavía no existe su usuario para entrar. Hay que crearlo en Supabase (Authentication)." }, "Falta crear su usuario"),
            !valido && h("span", { className: "eq-hint" }, "Pon un email válido para poder darle acceso."));
        })()),
        h("div", { className: "eq-link" },
          emailValido(c.email) ? h("span", { className: "ct-chip ok" }, "Calendario vinculado") : c.email ? h("span", { className: "ct-chip warn" }, "Email no válido") : h("span", { className: "ct-chip" }, "Sin email: no recibe sesiones"))))),
      accMsg && h("div", { className: "ct-aviso", style: { marginTop: 12 } }, accMsg),
      h("p", { className: "ct-note" }, `${conEmail} de ${coaches.length} personas con email para el calendario. El nombre debe parecerse al que tiene la persona en AimHarder para que sus sesiones se le asignen solas.`)),
    h("section", { className: "eq-card" },
      h("h2", { className: "axis-display", style: { margin: "0 0 4px" } }, "Añadir persona"),
      h("p", { className: "eq-sub" }, "Al añadirla se crea en Supabase y empieza a recibir sus sesiones en el calendario."),
      h("form", { onSubmit: anadir, className: "eq-form" },
        h("label", null, "Nombre", h("input", { className: "axis-input", value: nuevo.name, onChange: (e) => setNuevo({ ...nuevo, name: e.target.value }), placeholder: "Nombre y apellido, como en AimHarder" })),
        h("label", null, "Puesto", h("select", { className: "axis-input", value: nuevo.role, onChange: (e) => setNuevo({ ...nuevo, role: e.target.value }) }, ROLES_EQUIPO.map((r) => h("option", { key: r, value: r }, r)))),
        h("label", null, "Email", h("input", { className: "axis-input", type: "email", value: nuevo.email, onChange: (e) => setNuevo({ ...nuevo, email: e.target.value }), placeholder: "email@dominio.com" })),
        h("div", { className: "eq-colors" }, COLORES_EQUIPO.map((col) => h("button", { key: col, type: "button", className: nuevo.color === col ? "on" : "", style: { background: col }, onClick: () => setNuevo({ ...nuevo, color: col }), "aria-label": "Color " + col }))),
        h("button", { className: "axis-btn primary", type: "submit" }, "Añadir persona")),
      aviso && h("p", { style: { margin: "10px 0 0", fontSize: 13, color: C_BAD } }, aviso)),
    h("section", { className: "eq-card" },
      h("h2", { className: "axis-display", style: { margin: "0 0 12px" } }, "Salas"),
      h("div", { className: "eq-salas" }, rooms.map((r, i) => h("input", { key: r.id, className: "axis-input", value: r.name, "aria-label": "Nombre de la sala", onChange: (e) => setRooms((p) => p.map((x, j) => j === i ? { ...x, name: e.target.value } : x)) })))));
}
const rootEl = document.getElementById("root");
ReactDOM.createRoot(rootEl).render(/* @__PURE__ */ React.createElement(AxisPanel, null));
