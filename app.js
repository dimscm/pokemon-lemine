(function () {
  const KEY = window.PROGRAM, P = window.PROGRAMS[KEY], API = (window.APIS || {})[KEY] || "";
  const $ = (id) => document.getElementById(id);
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const touch = matchMedia("(pointer: coarse)").matches;
  const fmt = new Intl.NumberFormat("id-ID");
  const OTHER = "Lainnya", PAGE = 50;
  const RESULTS = ["Deal NOO", "CB", "Belum mau CB", "Perlu follow up", "Toko tidak potensi"];
  const STATUS = {
    todo: { label: "Belum didatangi", short: "Belum", cls: "todo", color: "#ea580c", rank: 0 },
    visited: { label: "Didatangi, belum ada hasil", short: "Didatangi", cls: "visited", color: "#64748b", rank: 1 },
    "Toko tidak potensi": { label: "Toko tidak potensi", short: "Tidak potensi", cls: "np", color: "#db2777", rank: 2 },
    "Perlu follow up": { label: "Perlu follow up", short: "Follow up", cls: "fu", color: "#eab308", rank: 3 },
    "Belum mau CB": { label: "Belum mau CB", short: "Belum mau CB", cls: "nocb", color: "#dc2626", rank: 4 },
    CB: { label: "CB", short: "CB", cls: "cb", color: "#16a34a", rank: 5 },
    "Deal NOO": { label: "Deal NOO", short: "Deal NOO", cls: "noo", color: "#16a34a", rank: 6 },
  };

  // ---------- pembantu ----------
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
  const lowerFirst = (t) => t.charAt(0).toLowerCase() + t.slice(1);
  const pct = (a, b) => (b ? Math.round((a / b) * 100) + "%" : "–");
  const H = { fmt, pct, rupiah: (n) => "Rp " + fmt.format(Math.round(n)) };
  const byId = (a, b) => String(a).localeCompare(String(b), "id");
  const uniq = (l, k) => [...new Set(l.map((o) => o[k]).filter(Boolean))].sort(byId);
  function countBy(l, fn) {
    const m = new Map();
    l.forEach((o) => [].concat(fn(o)).forEach((k) => { if (k) m.set(k, (m.get(k) || 0) + 1); }));
    return [...m].sort((a, b) => b[1] - a[1]);
  }
  const fmtDate = (iso) => { const d = new Date(iso); return !iso || isNaN(d) ? "" : d.toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" }); };
  const fmtDay = (day) => { const d = new Date(String(day).slice(0, 10) + "T12:00:00"); return isNaN(d) ? "" : d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }); };
  // Tanggal lokal YYYY-MM-DD, supaya kunjungan malam hari tidak pindah ke hari berikutnya.
  function dayKey(x) {
    const d = new Date(x);
    return isNaN(d) ? "" : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  const localInput = (x) => { const d = new Date(x); return `${dayKey(d)}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 12));
  function lsGet(k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  const lsJson = (k, d) => { try { return JSON.parse(lsGet(k)) || d; } catch (e) { return d; } };
  function noteHash(t) {
    let h = 5381;
    const s = String(t || "").trim();
    for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) + s.charCodeAt(i)) >>> 0;
    return h.toString(16);
  }
  let toastT;
  function toast(text) {
    $("toast").textContent = text; $("toast").classList.add("on");
    clearTimeout(toastT); toastT = setTimeout(() => $("toast").classList.remove("on"), 4000);
  }

  // ---------- outlet ----------
  // `all` berisi semua outlet (urutannya tetap, dipakai sebagai nomor); `outlets` hanya yang tampil.
  const all = [], byKey = new Map();
  let outlets = [], filtered = [];
  function prepare(o) {
    o.latitude = +o.latitude || 0; o.longitude = +o.longitude || 0;
    P.prepare?.(o);
    o._search = P.search.map((k) => o[k]).join(" ").toLowerCase();
    if (me.lat != null) o._dist = distOf(o);
  }
  function addOutlet(o) { o._i = all.length; all.push(o); byKey.set(o.id, o); prepare(o); return o; }
  const nameOf = (o) => o[P.nameCol] || "Tanpa nama";
  function reindex() {
    outlets = all.filter((o) => !o._hidden);
    // Kecamatan bernama sama di kota berbeda (mis. Cipayung) dibedakan dengan nama kotanya.
    const cities = new Map();
    outlets.forEach((o) => { if (o.Kecamatan) (cities.get(o.Kecamatan) || cities.set(o.Kecamatan, new Set()).get(o.Kecamatan)).add(o.Kota || ""); });
    outlets.forEach((o) => { o._kec = cities.get(o.Kecamatan)?.size > 1 && o.Kota ? `${o.Kecamatan} (${o.Kota.replace(/^(Kota|Kabupaten|Kab\.?) /i, "")})` : o.Kecamatan || ""; });
  }
  const me = { lat: null, lng: null, watch: null, picking: false, manual: false, applied: null, shown: 10 };
  function distM(a, b, c, d) {
    const r = Math.PI / 180, x = Math.sin(((c - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2;
    return 12742000 * Math.asin(Math.sqrt(x));
  }
  const distOf = (o) => (o.latitude && o.longitude ? distM(me.lat, me.lng, o.latitude, o.longitude) : null);
  const fmtDist = (m) => (m < 1000 ? Math.round(m / 10) * 10 + " m" : (m / 1000).toLocaleString("id-ID", { maximumFractionDigits: m < 10000 ? 1 : 0 }) + " km");
  const routeUrl = (o) => `https://www.google.com/maps/dir/?api=1&destination=${o.latitude},${o.longitude}`;
  const RAW = window.OUTLET_DATA;
  RAW.rows.forEach((r) => { const o = {}; RAW.cols.forEach((c, i) => { o[c] = r[i]; }); addOutlet(o); });
  const baseCount = all.length;
  reindex();
  const photosOf = (o) => P.photos.flatMap((c, i) => String(o[c] || "").split(",").map((u) => u.trim()).filter((u) => /^https:\/\//.test(u)).map((u) => [P.photoNames[i], u]));
  function phoneLinks(o) {
    const n = String(o.Telepon || "").replace(/\D/g, "");
    if (n.length < 8) return "";
    const wa = n.startsWith("0") ? "62" + n.slice(1) : n.startsWith("8") ? "62" + n : n;
    return `<a class="btn btn-ghost" href="tel:${esc(o.Telepon.replace(/[^\d+]/g, ""))}">Telepon</a><a class="btn btn-ghost" href="https://wa.me/${wa}" target="_blank" rel="noopener">WhatsApp</a>`;
  }

  // ---------- kunjungan ----------
  // base: kunjungan dari Google Sheet per outlet, urut waktu. Isian yang belum terkirim (queue) ditumpuk
  // di atasnya. visits: kunjungan terakhir tiap outlet, yang menentukan warna dan hitungan.
  let base = new Map();
  const visits = new Map(), hist = new Map();
  const S = { needKey: false, loadedAt: null, failed: false, ver: 0, sig: "", saves: 0, shared: [] };
  const canNew = () => P.perVisit || S.ver >= 3;
  const canEdit = () => !P.perVisit || S.ver >= 3;
  const hasFollow = () => P.perVisit || S.ver >= 3;
  const Q_KEY = `kunjungan-antrean-${KEY}`;
  let memQueue = null;
  const queue = () => memQueue || lsJson(Q_KEY, []);
  function setQueue(q) { memQueue = lsSet(Q_KEY, JSON.stringify(q)) ? null : q; }

  function applyOp(map, q) {
    const l = [...(map.get(q.id) || [])];
    const at = P.perVisit ? l.findIndex((v) => v.vid === q.rec.vid) : l.length - 1;
    if (q.op === "new") { if (!l.some((v) => v.vid === q.rec.vid)) l.push(q.rec); }
    else if (q.op === "cancel") { if (at >= 0) l.splice(at, 1); }
    else if (at >= 0) l[at] = q.rec;
    else l.push(q.rec);
    map.set(q.id, l.sort((a, b) => String(a.at).localeCompare(String(b.at))));
  }
  function rebuild() {
    const m = new Map(base);
    queue().forEach((q) => applyOp(m, { ...q, rec: { ...q.rec, pending: true } }));
    hist.clear(); visits.clear();
    m.forEach((l, id) => { if (l.length) { hist.set(id, l); visits.set(id, l[l.length - 1]); } });
  }
  function guessed(rec, g) { return g ? Object.assign(rec, { result: g.result, reasons: g.reasons, inferred: true }) : rec; }

  // AHS: satu baris sheet = satu kunjungan.
  function readPerVisit(rows) {
    const code = new Map(), name = new Map(), m = new Map();
    all.forEach((o) => { if (P.codeCol && o[P.codeCol]) code.set(String(o[P.codeCol]), o.id); name.set(nameOf(o).trim().toUpperCase(), o.id); });
    rows.forEach((r) => {
      const t = new Date(r.visit_time);
      const id = (byKey.has(r.outlet_id) && r.outlet_id) || code.get(r.outlet_code) || name.get(String(r.outlet_name).trim().toUpperCase());
      if (!r.id || isNaN(t) || !id) return;
      const rec = { vid: r.id, visited: true, at: t.toISOString(), by: r.sales_name, note: r.notes, followUp: r.follow_up_date, dist: r.dist, updatedBy: r.updated_by, updatedAt: r.updated_at, ...P.read(r.hasil) };
      if (!rec.result) guessed(rec, P.guess(r.notes, !!r.follow_up_date));
      (m.get(id) || m.set(id, []).get(id)).push(rec);
    });
    m.forEach((l) => l.sort((a, b) => a.at.localeCompare(b.at)));
    return m;
  }
  // LM & Beruang: satu baris per outlet, ditambah catatan di tab Riwayat (skrip versi 3).
  function readPerOutlet(j) {
    const inf = window.INFERRED_RESULTS || { items: {} }, m = new Map(), split = (s) => String(s || "").split("; ").filter(Boolean);
    (j.history || []).forEach((h) => {
      const l = m.get(h.id) || m.set(h.id, []).get(h.id);
      const rec = { vid: h.vid, visited: true, at: h.at || h.savedAt, by: h.by, result: h.result, reasons: split(h.reasons), note: h.note, followUp: h.followUp, dist: h.dist, updatedAt: h.savedAt };
      if (h.jenis === "Dibatalkan") l.pop();
      else if (h.jenis === "Dipulihkan") { /* isian sebelumnya sudah ada di daftar */ }
      else if (h.jenis === "Perbaikan" && l.length) l[l.length - 1] = { ...rec, dist: h.dist === "" ? l[l.length - 1].dist : h.dist };
      else l.push(rec);
    });
    const now = new Map();
    j.visits.forEach((v) => {
      const rec = { vid: v.id, visited: v.visited, at: v.visitedAt || v.updatedAt, by: v.by, result: v.result || "", reasons: split(v.reasons), note: v.note, followUp: v.followUp || "", dist: v.dist, updatedAt: v.updatedAt, updatedBy: v.updatedBy };
      // Hasil dari catatan dipakai hanya bila kolom hasil kosong dan catatannya belum berubah.
      const g = inf.items[v.id];
      if (!rec.result && g && (g.h ? g.h === noteHash(rec.note) : !rec.updatedAt || rec.updatedAt <= inf.asOf)) guessed(rec, g);
      // Baris utama adalah kunjungan terakhir; riwayat melengkapi kunjungan sebelumnya.
      const old = (m.get(v.id) || []).sort((a, b) => String(a.at).localeCompare(String(b.at)));
      now.set(v.id, [...old.slice(0, -1), rec]);
    });
    return now;
  }

  async function api(body) {
    const url = API + "?action=visits&key=" + encodeURIComponent(lsGet(P.ls.key)) + "&t=" + Date.now();
    const res = await fetch(body ? API : url, body && { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ key: lsGet(P.ls.key), ...body }) });
    const j = await res.json();
    if (!j.ok) {
      if (j.error === "kode") { S.needKey = true; renderSync(); }
      throw { code: j.error || "api" };
    }
    return j;
  }
  async function load() {
    const mark = S.saves;
    try {
      const j = await api();
      if (mark !== S.saves) return load(); // ada isian terkirim selama memuat: jawaban ini sudah usang
      Object.assign(S, { needKey: false, failed: false, loadedAt: new Date(), ver: j.version || 1 });
      const sig = JSON.stringify([j.visits, j.history, j.outlets, S.ver]);
      if (sig !== S.sig) {
        S.sig = sig;
        applyShared(j.outlets || []);
        base = P.perVisit ? readPerVisit(j.visits) : readPerOutlet(j);
        rebuild(); refresh();
      }
      renderSync(); flush();
    } catch (e) {
      if (e?.code !== "kode") { S.failed = true; if (e instanceof Error && !(e instanceof TypeError) && !(e instanceof SyntaxError)) console.error(e); }
      renderSync();
    }
  }
  let flushing = false;
  async function flush() {
    if (flushing || !queue().length || navigator.onLine === false) { renderSync(); return; }
    flushing = true;
    const stuck = new Set();
    try {
      for (let q; (q = queue().find((x) => !stuck.has(x.id)));) {
        try {
          for (const b of q.bodies) await api(b);
        } catch (e) {
          if (!e?.code || e.code === "kode") break; // tidak ada sinyal atau kode tim salah: coba lagi nanti
          stuck.add(q.id);
          continue;
        }
        S.saves++;
        applyOp(base, q);
        setQueue(queue().filter((x) => x.req !== q.req));
        S.sig = "";
        rebuild();
        if (q.told) toast("Terkirim ke Google Sheet.");
      }
    } finally {
      flushing = false;
      renderSync(); refresh();
    }
  }
  function renderSync() {
    const n = queue().length;
    $("syncNote").textContent = S.needKey ? "Masukkan kode tim untuk melihat dan mengisi kunjungan."
      : n ? `${fmt.format(n)} isian tersimpan di HP ini dan dikirim otomatis saat ada sinyal.`
      : S.failed ? "Belum tersambung ke Google Sheet. Mencoba lagi sebentar lagi…"
      : S.loadedAt ? "Tersambung ke Google Sheet tim, dimuat " + S.loadedAt.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })
      : "Memuat kunjungan dari Google Sheet…";
    $("keyForm").hidden = !S.needKey;
  }
  $("keyForm").addEventListener("submit", (e) => { e.preventDefault(); lsSet(P.ls.key, $("teamKey").value.trim()); load(); });

  // op: new (kunjungan baru), edit (perbaiki isian terakhir), cancel (batalkan)
  function bodiesFor(o, op, rec, before) {
    const now = new Date().toISOString();
    if (P.perVisit) {
      const hasil = P.write(rec.result, rec.reasons);
      if (op !== "new") return [{ action: op === "edit" ? "ubah" : "batal", visit_id: rec.vid, diperbarui_oleh: rec.updatedBy, diperbarui_pada: now,
        ...(op === "edit" ? { hasil, catatan: rec.note, tanggal_follow_up: rec.followUp, waktu_kunjungan: rec.at } : {}) }];
      return [{ area: P.kotaTab(o.Kota), visit_id: rec.vid, outlet_id: o.id, waktu_kunjungan: rec.at, dicatat_pada: now, salesman: rec.by, hasil, tanggal_follow_up: rec.followUp, catatan: rec.note,
        kode_outlet: o["Kode Outlet"] || "", nama_outlet: nameOf(o), alamat: o.Alamat || "", kelurahan: o.Kelurahan || "", kecamatan: o.Kecamatan || "", kota: o.Kota || "", rayon: o.Rayon || "",
        lat_outlet: o.latitude, lng_outlet: o.longitude, lat_sales: rec.lat ?? "", lng_sales: rec.lng ?? "", jarak_sales_ke_outlet_m: rec.dist ?? "" }];
    }
    const head = { id: o.id, nama: nameOf(o), rsm: o.RSM, kecamatan: o.Kecamatan, kelurahan: o.Kelurahan };
    const body = (r, jenis, extra) => ({ ...head, req: uid(), jenis, visited: r.visited !== false, visitedAt: r.visited !== false ? r.at : "", updatedAt: now, by: r.by, updatedBy: rec.updatedBy || r.by,
      result: r.result, reasons: r.reasons.join("; "), note: r.note, followUp: r.followUp || "", ...extra });
    if (op === "cancel") return [{ ...head, req: uid(), remove: true, updatedAt: now, updatedBy: rec.updatedBy }].concat(before ? [body(before, "Dipulihkan", { dist: before.dist ?? "" })] : []);
    return [op === "new" ? { ...body(rec, "Kunjungan", { lat: rec.lat ?? "", lng: rec.lng ?? "", dist: rec.dist ?? "" }), req: rec.vid } : body(rec, "Perbaikan", {})];
  }
  function saveVisit(o, op, rec) {
    const l = hist.get(o.id) || [], before = op === "cancel" && !P.perVisit ? l[l.length - 2] : null;
    const q = { req: uid(), id: o.id, op, rec, bodies: bodiesFor(o, op, rec, before) };
    if (navigator.onLine === false) q.told = true;
    setQueue([...queue(), q]);
    rebuild(); refresh();
    const sent = () => !queue().some((x) => x.req === q.req);
    return flush().then(() => {
      if (sent()) return true;
      setQueue(queue().map((x) => (x.req === q.req ? { ...x, told: true } : x)));
      return false;
    });
  }

  const statusKey = (o) => { const v = visits.get(o.id); return v?.result && STATUS[v.result] ? v.result : v?.visited ? "visited" : "todo"; };
  const statusOf = (o) => STATUS[statusKey(o)];
  const isVisited = (o) => statusKey(o) !== "todo";
  const reasonsOf = (o) => visits.get(o.id)?.reasons || [];
  const pillOf = (st, short) => `<span class="pill pill-${st.cls}">${short ? st.short : st.label}</span>`;
  const pill = (o, short) => pillOf(statusOf(o), short);
  const badge = (o) => (o.Baru || o._new ? '<span class="new">BARU</span> ' : "");

  // ---------- kepala halaman ----------
  $("prog").innerHTML = '<i id="progInd"></i>' + Object.entries(window.PROGRAMS).map(([k, p]) => {
    const n = lsGet("kunjungan-persen-" + k);
    return `<a href="#${k}" data-k="${k}" ${k === KEY ? 'aria-current="page"' : ""}>${p.tab}<small id="pct-${k}">${n ? esc(n) + " didatangi" : "Buka"}</small></a>`;
  }).join("");
  $("progInd").style.transform = `translateX(calc(${Object.keys(window.PROGRAMS).indexOf(KEY)} * (100% + 4px)))`;
  lsSet("kunjungan-program", KEY);
  $("title").textContent = P.title;
  document.title = `${P.tab} | ProjekGR3A`;
  function switchTo(k) {
    if (!window.PROGRAMS[k] || k === KEY) return;
    lsSet("kunjungan-program", k); // dipakai bila tanda # hilang
    document.body.classList.add("leaving");
    setTimeout(() => location.reload(), calm ? 0 : 180);
  }
  addEventListener("hashchange", () => switchTo(location.hash.slice(1).toLowerCase()));
  // Adegan di kepala halaman (scenes.js): bergerak sampai persentase sekarang, bereaksi saat diketuk.
  const SC = window.SCENES[KEY], scene = $("scene");
  scene.innerHTML = SC.html("k"); scene.setAttribute("aria-label", SC.label); SC.set(scene, 0); SC.start?.(scene);
  let actT, scAt = 0, scTo = 0;
  function act(el, ms = 2200) { el.classList.remove("act"); el.getBoundingClientRect(); el.classList.add("act"); clearTimeout(actT); actT = setTimeout(() => el.classList.remove("act"), ms); }
  function sceneTo(k) {
    const from = scAt, t0 = performance.now();
    scTo = k;
    if (calm) { scAt = k; SC.set(scene, k); return; }
    act(scene);
    const step = (t) => {
      if (scTo !== k) return;
      const q = Math.min(1, Math.max(0, (t - t0) / 2000));
      scAt = from + (k - from) * (1 - (1 - q) ** 3); SC.set(scene, scAt);
      if (q < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  scene.addEventListener("click", () => { act(scene); navigator.vibrate?.(30); });
  let shownBig = 0, bigTo = -1;
  function renderHero() {
    const n = outlets.filter(isVisited).length, k = outlets.length ? n / outlets.length : 0;
    $("heroOf").textContent = `dari ${fmt.format(outlets.length)} outlet sudah didatangi (${pct(n, outlets.length)})`;
    if (S.loadedAt) { $("pct-" + KEY).textContent = pct(n, outlets.length) + " didatangi"; lsSet("kunjungan-persen-" + KEY, pct(n, outlets.length)); }
    if (n === bigTo) return;
    bigTo = n;
    sceneTo(k);
    const from = shownBig, t0 = performance.now(), end = () => { shownBig = n; $("heroBig").textContent = fmt.format(n); };
    if (calm) return end();
    const step = (t) => {
      if (bigTo !== n) return;
      const q = Math.min(1, Math.max(0, (t - t0) / 1300));
      shownBig = Math.round(from + (n - from) * (1 - (1 - q) ** 4)); $("heroBig").textContent = fmt.format(shownBig);
      if (q < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    setTimeout(() => { if (bigTo === n) end(); }, 1400);
  }

  // ---------- filter ----------
  const options = (l, keep, el) => {
    const cur = keep ? el.value : "";
    el.innerHTML = '<option value="">Semua</option>' + l.map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join("");
    el.value = l.includes(cur) ? cur : "";
  };
  $("fSearch").placeholder = P.searchHint;
  $("fVisit").innerHTML = `<option value="">Semua</option><option value="todo">Belum didatangi</option><option value="sudah">Sudah didatangi (semua hasil)</option>
    ${RESULTS.map((r) => `<option>${r}</option>`).join("")}<option value="visited">Didatangi, belum ada hasil</option>`;
  $("fReason").innerHTML = '<option value="">Semua</option>' + Object.entries(P.reasons).map(([r, l]) => `<optgroup label="${r}">${l.map((x) => `<option>${esc(x)}</option>`).join("")}</optgroup>`).join("") + `<option value="${OTHER}">Lainnya (isian sendiri)</option>`;
  const chipSets = P.chips.map(() => new Set());
  $("fProg").innerHTML = P.selects.map(([l], i) => `<label class="field"><span>${l}</span><select data-sel="${i}"></select></label>`).join("") +
    P.chips.map((c, i) => `<fieldset class="field"><legend>${c.title}</legend><div class="chips" data-chips="${i}">${c.items.map((x) => `<button type="button" class="chip" aria-pressed="false" data-v="${esc(x)}">${esc(x)}</button>`).join("")}</div></fieldset>`).join("");
  const progSel = [...document.querySelectorAll("[data-sel]")];
  $("fProg").addEventListener("click", (e) => {
    const b = e.target.closest(".chip");
    if (!b) return;
    const set = chipSets[b.parentNode.dataset.chips], v = b.dataset.v, on = !set.has(v);
    if (on) set.add(v); else set.delete(v);
    b.classList.toggle("on", on); b.setAttribute("aria-pressed", on);
    apply();
  });

  const kecSel = new Set();
  let kecOptions = [];
  function renderKec() {
    const q = $("fKecSearch").value.trim().toLowerCase(), l = [...kecSel];
    $("fKecLabel").textContent = !l.length ? "Semua" : l.length <= 2 ? l.join(", ") : `${l.slice(0, 2).join(", ")} +${l.length - 2}`;
    $("fKecList").innerHTML = kecOptions.filter(([k]) => !q || k.toLowerCase().includes(q)).map(([k, c]) => `<label class="multi-opt"><input type="checkbox" value="${esc(k)}" ${kecSel.has(k) ? "checked" : ""}>
      <span>${esc(k)}</span><small>${fmt.format(c)}</small></label>`).join("") || '<p class="multi-empty">Tidak ada kecamatan yang cocok.</p>';
  }
  function cascade() {
    const inKota = $("fKota").value ? outlets.filter((o) => o.Kota === $("fKota").value) : outlets;
    kecOptions = countBy(inKota, (o) => o._kec).sort((a, b) => byId(a[0], b[0]));
    const has = new Set(kecOptions.map(([k]) => k));
    [...kecSel].forEach((k) => { if (!has.has(k)) kecSel.delete(k); });
    renderKec();
    options(uniq(kecSel.size ? inKota.filter((o) => kecSel.has(o._kec)) : inKota, "Kelurahan"), true, $("fKel"));
  }
  function fillFilters() {
    options(uniq(outlets, "Kota"), true, $("fKota"));
    progSel.forEach((el, i) => options(countBy(outlets, (o) => o[P.selects[i][1]]).map(([k]) => k).sort(byId), true, el));
    cascade();
  }
  function kecPanel(open) {
    $("fKecPanel").hidden = !open; $("fKecBtn").setAttribute("aria-expanded", open);
    if (open && !touch) $("fKecSearch").focus();
  }
  $("fKecBtn").addEventListener("click", () => kecPanel($("fKecPanel").hidden));
  $("fKecSearch").addEventListener("input", renderKec);
  $("fKecList").addEventListener("change", (e) => { if (e.target.checked) kecSel.add(e.target.value); else kecSel.delete(e.target.value); cascade(); apply(); });
  $("fKecClear").addEventListener("click", () => { kecSel.clear(); $("fKecSearch").value = ""; cascade(); apply(); });
  document.addEventListener("click", (e) => { if (!e.target.closest("#fKec")) kecPanel(false); });
  $("filters").addEventListener("change", (e) => {
    if (!e.target.matches("select")) return;
    if (e.target.id === "fKota") cascade();
    if (e.target.id === "fRadius") { $("fKmBox").hidden = e.target.value !== "x"; if (e.target.value === "x") $("fKm").focus(); }
    apply();
  });
  let typing;
  ["fSearch", "fKm"].forEach((id) => $(id).addEventListener("input", () => { clearTimeout(typing); typing = setTimeout(apply, 200); }));
  $("btnReset").addEventListener("click", () => {
    $("filters").querySelectorAll("select, input:not([type=checkbox])").forEach((el) => { el.value = ""; });
    $("fKmBox").hidden = true; kecSel.clear(); chipSets.forEach((s) => s.clear());
    document.querySelectorAll(".chip.on").forEach((c) => { c.classList.remove("on"); c.setAttribute("aria-pressed", false); });
    cascade(); apply();
  });
  function openFilters(open) { $("filters").classList.toggle("open", open); lockScroll(); }
  function lockScroll() { document.body.classList.toggle("no-scroll", $("filters").classList.contains("open") || !$("modal").classList.contains("hidden")); }
  $("btnFilters").addEventListener("click", () => openFilters(true));
  $("btnFiltersClose").addEventListener("click", () => openFilters(false));
  $("btnApply").addEventListener("click", () => { openFilters(false); $("tabs").scrollIntoView({ block: "start" }); });
  const radiusM = () => { const v = $("fRadius").value; const n = v === "x" ? parseFloat($("fKm").value.replace(",", ".")) : +v; return me.lat != null && n > 0 ? n * 1000 : 0; };

  function matches(skipStatus) {
    const words = $("fSearch").value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const visit = skipStatus ? "" : $("fVisit").value, reason = $("fReason").value, r = radiusM();
    const eq = [["Kota", $("fKota").value], ["Kelurahan", $("fKel").value], ...progSel.map((el, i) => [P.selects[i][1], el.value])].filter(([, v]) => v);
    return (o) => {
      if (!words.every((w) => o._search.includes(w))) return false;
      if (kecSel.size && !kecSel.has(o._kec)) return false;
      if (visit && (visit === "sudah" ? !isVisited(o) : statusKey(o) !== visit)) return false;
      if (reason && !reasonsOf(o).some((x) => (reason === OTHER ? x.startsWith(OTHER) : x === reason))) return false;
      if (r && !(o._dist <= r)) return false;
      return eq.every(([k, v]) => String(o[k]) === v) && P.chips.every((c, i) => [...chipSets[i]].every((x) => c.test(o, x)));
    };
  }
  let activeTab = "map", first = true;
  const dirty = {}, renders = { map: () => { renderKeys(); renderMap(dirty.map === "fit"); renderNearby(); }, table: renderTable, history: renderHistory, monitor: renderMonitoring, summary: renderSummary };
  function draw() { if (dirty[activeTab]) { renders[activeTab](); dirty[activeTab] = false; } }
  function apply(keepView) {
    const keep = keepView === true;
    filtered = outlets.filter(matches());
    if (!keep) { state.page = 0; logShown = PAGE; }
    Object.keys(renders).forEach((k) => { if (k !== "map" || !keep) dirty[k] = k === "map" ? "fit" : true; else dirty.map = dirty.map || true; });
    renderHero(); draw();
    const n = [...$("filters").querySelectorAll("select, #fSearch")].filter((el) => el.value.trim()).length + chipSets.reduce((s, c) => s + c.size, 0) + (kecSel.size ? 1 : 0);
    $("filterCount").textContent = n; $("filterCount").hidden = !n;
    $("btnApply").textContent = `Lihat ${fmt.format(filtered.length)} outlet`;
  }
  // Data kunjungan berubah: peta dan halaman tabel tidak digeser.
  function refresh() { apply(true); }

  // ---------- peta ----------
  // Satu kanvas untuk semua gambar peta: kanvas kedua akan menutupi titik toko dan menelan kliknya.
  const renderer = L.canvas({ tolerance: touch ? 12 : 6 });
  const map = L.map("map", { preferCanvas: true, renderer, maxZoom: 19 }).setView([-6.25, 106.86], 11);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "&copy; OpenStreetMap contributors" }).addTo(map);
  const cluster = L.markerClusterGroup({ chunkedLoading: true, showCoverageOnHover: false, maxClusterRadius: 60 }).addTo(map);
  const labels = L.layerGroup().addTo(map), meLayer = L.layerGroup().addTo(map), pings = L.layerGroup().addTo(map);
  const markers = new Map();
  let shownKey = null;
  function markerFor(o) {
    let m = markers.get(o._i);
    if (!m) {
      m = L.circleMarker([o.latitude, o.longitude], { renderer, radius: touch ? 9 : 8, weight: 2, color: "#fff", fillOpacity: 0.95 });
      m.on("click", (e) => { L.DomEvent.stopPropagation(e); if (me.picking) pickAt(e.latlng); else showStore(o); });
      markers.set(o._i, m);
    }
    const c = statusOf(o).color;
    if (m.options.fillColor !== c) m.setStyle({ fillColor: c });
    return m;
  }
  function renderMap(fit) {
    const l = filtered.filter((o) => o.latitude && o.longitude), key = l.map((o) => o._i).join(","), ms = l.map(markerFor);
    if (key !== shownKey) { cluster.clearLayers(); cluster.addLayers(ms); shownKey = key; }
    // Batas dihitung dari koordinat, bukan dari cluster yang masih memuat bertahap.
    if (l.length && fit) {
      // Toko dengan koordinat jauh melenceng tidak ikut menentukan tampilan awal.
      const cut = (k) => { const s = l.map((o) => o[k]).sort((a, b) => a - b), d = first ? Math.floor(s.length * 0.003) : 0; return [s[d], s[s.length - 1 - d]]; };
      const [a, b] = cut("latitude"), [c, d] = cut("longitude");
      map.fitBounds([[a, c], [b, d]], { padding: [30, 30], maxZoom: 16 });
      first = false;
    }
    renderLabels();
  }
  // Nama toko tampil di peta bila yang terlihat tinggal sedikit.
  function renderLabels() {
    labels.clearLayers();
    if (map.getZoom() < 15) return;
    const b = map.getBounds(), seen = filtered.filter((o) => o.latitude && b.contains([o.latitude, o.longitude]));
    if (seen.length > 30) return;
    seen.forEach((o) => {
      const m = markers.get(o._i);
      if (m && cluster.hasLayer(m) && cluster.getVisibleParent(m) === m) L.tooltip({ permanent: true, direction: "top", offset: [0, -9], className: "store-label" }).setLatLng([o.latitude, o.longitude]).setContent(esc(nameOf(o))).addTo(labels);
    });
  }
  map.on("moveend", renderLabels); cluster.on("animationend", renderLabels);

  const SHOP = (c) => `<svg class="shop" viewBox="0 0 280 150" aria-hidden="true"><path class="s-wall" d="M58 62h164v76H58z"/><path class="s-roof" d="M50 30h180l12 34H38z" fill="${c}"/>
    <path class="s-roof" d="M84 30l-6 34M118 30l-2 34M162 30l2 34M196 30l6 34" stroke="#fff" stroke-width="9" opacity=".55"/><path class="s-door" d="M74 82h46v56H74z"/><path class="s-win" d="M136 82h70v34h-70z"/><path class="s-ground" d="M20 138h240"/></svg>`;
  // Toko tanpa foto survei: foto satelit bangunan di titik petanya. Ubin gambar biasa, tanpa kunci API.
  const SAT_Z = 19;
  const svUrl = (o) => esc(`https://maps.google.com/maps?layer=c&cbll=${o.latitude},${o.longitude}&cbp=11,0,0,0,0&hl=id&output=svembed`);
  function satHtml(o) {
    if (!o.latitude || !o.longitude) return "";
    const n = 2 ** SAT_Z, r = (o.latitude * Math.PI) / 180, x = ((o.longitude + 180) / 360) * n, y = ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n;
    const tx = Math.floor(x), ty = Math.floor(y), tiles = [];
    for (let j = -1; j <= 1; j++) for (let i = -2; i <= 2; i++) tiles.push(`<img alt="" src="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${SAT_Z}/${ty + j}/${tx + i}" style="left:${(tx + i - x) * 256}px;top:${(ty + j - y) * 256}px">`);
    // Street View lewat halaman sematan Google Maps, tanpa kunci API. Satelit tampil lebih dulu di belakangnya
    // dan menjadi pilihan kedua untuk titik yang tidak punya Street View.
    const online = navigator.onLine !== false;
    return `<div class="view${online ? " sv" : ""}"><div class="view-t" role="group" aria-label="Jenis gambar"><button type="button" data-view="sv" aria-pressed="${online}">Street View</button><button type="button" data-view="sat" aria-pressed="${!online}">Satelit</button></div>
      <div class="view-b">${online ? `<iframe title="Street View di titik toko" loading="lazy" allowfullscreen src="${svUrl(o)}"></iframe>` : `<iframe title="Street View di titik toko" data-src="${svUrl(o)}"></iframe>`}<div class="sat" role="img" aria-label="Foto satelit di titik toko"><div class="sat-in">${tiles.join("")}</div><i style="--c:${statusOf(o).color}"></i><span>Foto satelit titik toko</span><small>© Esri, Maxar</small></div></div></div>`;
  }
  function photoHtml(o) {
    const ph = photosOf(o), st = statusOf(o);
    if (!ph.length) return satHtml(o) || `<div class="ph ph-none">${SHOP(st.color)}<span>Belum ada foto toko ini</span></div>`;
    return `<div class="ph" tabindex="0" aria-label="Foto toko, geser untuk melihat lainnya">${ph.map(([l, u], i) => `<a class="ph-i" href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="${esc(l)}" ${i ? 'loading="lazy"' : ""}>
      <span>${esc(l)}${ph.length > 1 ? ` (${i + 1}/${ph.length})` : ""}</span></a>`).join("")}</div>`;
  }
  function popupHtml(o) {
    const v = visits.get(o.id);
    return `${photoHtml(o)}<div class="pop-b"><div class="pop-title">${badge(o)}${esc(nameOf(o))}</div>
      <div>${pill(o)}${o._dist != null ? ` <b>${fmtDist(o._dist)}</b>` : ""}</div>
      <p>${esc([P.sub(o), [o.Kelurahan, o.Kecamatan].filter(Boolean).join(", ")].filter(Boolean).join(" · "))}</p>
      ${v ? `<p>${esc([fmtDay(v.at), v.by].filter(Boolean).join(" oleh "))}</p>` : ""}
      <div class="pop-a"><button class="btn" type="button" data-visit="${o._i}">Catat kunjungan</button><button class="btn btn-ghost" type="button" data-open="${o._i}">Detail</button>
      <a class="btn btn-ghost" href="${routeUrl(o)}" target="_blank" rel="noopener">Rute</a>${phoneLinks(o)}</div></div>`;
  }
  // Foto baru ditampilkan setelah selesai dimuat, dengan animasi membuka dari titik toko.
  function watchPhotos(root) {
    root.querySelectorAll(".view iframe").forEach((f) => f.addEventListener("load", () => { if (f.src) f.classList.add("ok"); }));
    root.querySelectorAll(".sat").forEach((box) => {
      let bad = 0;
      const imgs = [...box.querySelectorAll("img")];
      imgs.forEach((img) => {
        if (img.complete && img.naturalWidth) img.classList.add("ok"); else img.addEventListener("load", () => img.classList.add("ok"), { once: true });
        img.addEventListener("error", () => { if (++bad === imgs.length) { box.className = "sat ph-none"; box.innerHTML = SHOP("#64748b") + "<span>Foto satelit tidak bisa dimuat</span>"; } }, { once: true });
      });
    });
    root.querySelectorAll(".ph img, .photos img").forEach((img) => {
      const ok = () => img.classList.add("ok");
      if (img.complete && img.naturalWidth) ok(); else img.addEventListener("load", ok, { once: true });
      img.addEventListener("error", () => { const s = document.createElement("em"); s.textContent = "Foto tidak bisa dimuat. Ketuk untuk membukanya."; img.replaceWith(s); }, { once: true });
    });
  }
  let showing = 0;
  function showStore(o) {
    const at = L.latLng(o.latitude, o.longitude), turn = ++showing;
    map.closePopup(); pings.clearLayers();
    L.marker(at, { interactive: false, keyboard: false, icon: L.divIcon({ className: "ping", iconSize: [0, 0], html: `<i style="--c:${statusOf(o).color}"></i>` }) }).addTo(pings);
    setTimeout(() => { if (turn === showing) pings.clearLayers(); }, 1600);
    // Popup dibuka setelah peta sampai. Posisinya digeser ke bawah supaya kartunya muat di atas titik.
    const z = Math.max(map.getZoom(), 17), h = map.getSize().y;
    const to = map.unproject(map.project(at, z).subtract([0, h * 0.3]), z);
    const open = () => { if (turn !== showing) return; L.popup({ maxWidth: 300, minWidth: Math.min(280, map.getSize().x - 60), className: "store-pop", autoPanPadding: [12, 12], offset: [0, -4] }).setLatLng(at).setContent(popupHtml(o)).openOn(map); };
    if (calm) { map.setView(to, z, { animate: false }); open(); return; }
    let done = false;
    const once = () => { if (done) return; done = true; map.off("moveend", once); open(); };
    map.flyTo(to, z, { duration: 0.7 });
    map.on("moveend", once); setTimeout(once, 1000);
  }
  map.on("popupopen", (e) => watchPhotos(e.popup.getElement()));
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-view]");
    if (t) {
      const v = t.closest(".view"), f = v.querySelector("iframe"), sv = t.dataset.view === "sv";
      if (sv && f.dataset.src) { f.src = f.dataset.src; delete f.dataset.src; }
      v.classList.toggle("sv", sv);
      v.querySelectorAll("[data-view]").forEach((x) => x.setAttribute("aria-pressed", x === t));
      return;
    }
    const b = e.target.closest("[data-open], [data-visit], [data-show]");
    if (!b) return;
    if (b.dataset.show) { closeModal(); setTab("map"); $("map").scrollIntoView({ block: "center" }); showStore(all[b.dataset.show]); }
    else if (b.dataset.visit) openDetail(all[b.dataset.visit], true);
    else openDetail(all[b.dataset.open]);
  });

  function renderKeys() {
    const c = new Map(countBy(outlets.filter(matches(true)), statusKey)), cur = $("fVisit").value;
    $("keys").innerHTML = ["Deal NOO", "CB", "Perlu follow up", "Belum mau CB", "Toko tidak potensi", "visited", "todo"].map((k) => `<button type="button" data-k="${k}" aria-pressed="${cur === k}">
      <i class="dot" style="background:${STATUS[k].color}"></i>${STATUS[k].short} <b>${fmt.format(c.get(k) || 0)}</b></button>`).join("");
    $("keys").classList.toggle("some", !!cur);
  }
  $("keys").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { $("fVisit").value = $("fVisit").value === b.dataset.k ? "" : b.dataset.k; apply(); } });

  // ---------- lokasi ----------
  const locNote = (t) => { $("locNote").textContent = t; };
  function setMe(lat, lng, acc, center, manual) {
    const moved = me.applied ? distM(...me.applied, lat, lng) : Infinity, was = me.lat == null;
    Object.assign(me, { lat, lng, manual: !!manual });
    meLayer.clearLayers();
    // Tidak interaktif, supaya titik lokasi tidak menghalangi ketukan ke toko di bawahnya.
    if (acc) L.circle([lat, lng], { renderer, radius: acc, color: "#2563eb", weight: 1, fillOpacity: 0.08, interactive: false }).addTo(meLayer);
    L.marker([lat, lng], { interactive: false, keyboard: false, icon: L.divIcon({ className: "me-dot", iconSize: [0, 0], html: "<i></i><i></i><b></b>" }) }).addTo(meLayer);
    $("fRadius").disabled = false;
    locNote(manual ? "Memakai titik yang kamu tentukan." : `Lokasi ditemukan${acc ? ` (akurasi ± ${fmtDist(acc)})` : ""}. Daftar diperbarui saat kamu bergerak.`);
    if (moved > 30) {
      all.forEach((o) => { o._dist = distOf(o); });
      me.applied = [lat, lng];
      if (was) { state.sort = "_dist"; state.asc = true; }
      refresh();
    }
    if (center) map[calm ? "setView" : "flyTo"]([lat, lng], Math.max(map.getZoom(), 16));
  }
  function stopWatch() { if (me.watch != null) navigator.geolocation.clearWatch(me.watch); me.watch = null; }
  function startPick(why) { me.picking = true; $("map").classList.add("picking"); locNote((why ? why + " " : "") + "Ketuk peta di posisi kamu untuk memakai titik itu."); }
  function pickAt(p) { me.picking = false; $("map").classList.remove("picking"); stopWatch(); setMe(p.lat, p.lng, null, false, true); }
  map.on("click", (e) => { if (me.picking) pickAt(e.latlng); });
  function locate(center, quiet) {
    if (!navigator.geolocation) { if (!quiet) startPick("Browser ini tidak bisa membaca lokasi."); return; }
    if (!quiet) locNote("Mencari lokasi…");
    navigator.geolocation.getCurrentPosition((p) => {
      me.picking = false; $("map").classList.remove("picking");
      setMe(p.coords.latitude, p.coords.longitude, p.coords.accuracy, center);
      if (me.watch == null) me.watch = navigator.geolocation.watchPosition((x) => setMe(x.coords.latitude, x.coords.longitude, x.coords.accuracy, false), () => {}, { enableHighAccuracy: true, maximumAge: 15000 });
    }, (err) => { if (!quiet) startPick(err.code === 1 ? "Izin lokasi ditolak. Nyalakan izin lokasi di pengaturan browser." : "Lokasi belum ditemukan. Pastikan GPS menyala."); }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
  }
  $("btnLocate").addEventListener("click", () => locate(true));
  $("btnPick").addEventListener("click", () => { startPick(""); $("map").scrollIntoView({ block: "center" }); });
  $("btnCoord").addEventListener("click", () => { const open = $("coordForm").hidden; $("coordForm").hidden = !open; $("btnCoord").setAttribute("aria-expanded", open); if (open) $("cLat").focus(); });
  const coord = (s) => { const n = parseFloat(String(s).trim().replace(",", ".")); return isFinite(n) ? n : NaN; };
  const okCoord = (a, b) => Math.abs(a) <= 90 && Math.abs(b) <= 180 && !(a === 0 && b === 0);
  $("coordForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const a = coord($("cLat").value), b = coord($("cLng").value);
    if (!okCoord(a, b)) { locNote("Koordinat belum benar. Contoh: -6.2146 dan 106.8451."); return; }
    stopWatch(); setMe(a, b, null, true, true);
  });
  const Locate = L.Control.extend({ options: { position: "topleft" }, onAdd() {
    const b = L.DomUtil.create("button", "locate-btn");
    b.type = "button"; b.setAttribute("aria-label", "Lokasi saya"); b.title = "Lokasi saya";
    b.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="12" cy="12" r="6"/><path d="M12 1v5M12 18v5M1 12h5M18 12h5"/></svg>';
    L.DomEvent.disableClickPropagation(b); L.DomEvent.on(b, "click", () => locate(true));
    return b;
  } });
  map.addControl(new Locate());
  function renderNearby() {
    if (me.lat == null) { $("nearbyList").innerHTML = ""; $("nearbyMore").hidden = true; return; }
    const near = filtered.filter((o) => o._dist != null).sort((a, b) => a._dist - b._dist);
    $("nearbyList").innerHTML = near.slice(0, me.shown).map((o) => `<li class="near-item"><span class="near-dist">${fmtDist(o._dist)}</span>
      <button type="button" class="near-main" data-show="${o._i}"><b>${esc(nameOf(o))}</b><small>${esc([o.Kelurahan, P.sub(o)].filter(Boolean).join(" · "))}</small></button>
      ${pill(o, true)}<a class="near-route" href="${routeUrl(o)}" target="_blank" rel="noopener">Rute</a></li>`).join("") || '<li class="near-empty">Tidak ada outlet yang cocok dengan filter di sekitar lokasi ini.</li>';
    $("nearbyMore").hidden = near.length <= me.shown;
  }
  $("nearbyMore").addEventListener("click", () => { me.shown += 10; renderNearby(); });

  // ---------- daftar ----------
  const state = { sort: P.sort[0], asc: P.sort[1], page: 0 };
  const cols = P.columns.map(([l, k, t]) => ({ l, k: k || l, t }));
  const cell = (o, c) => (typeof c.k === "function" ? c.k(o) : c.t === "money" ? (o[c.k] ? fmt.format(o[c.k]) : "–") : o[c.k]);
  document.querySelector("#tbl thead").innerHTML = `<tr><th data-sort="_visit">Status</th><th data-sort="${P.nameCol}">Nama Toko</th>
    ${cols.map((c) => `<th ${typeof c.k === "string" ? `data-sort="${esc(c.k)}"` : ""} class="${c.t ? "num" : ""}">${esc(c.l)}</th>`).join("")}<th>Catatan</th><th data-sort="_dist" class="num dist-col" hidden>Jarak</th></tr>`;
  $("mSort").innerHTML = [...P.sorts, ["_dist|asc", "Jarak terdekat"], ["_visit|asc", "Belum didatangi dulu"], ["_visit|desc", "Deal NOO dulu"], ["Kecamatan|asc", "Kecamatan (A–Z)"]].map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join("");
  function sortBy(k, asc) { state.sort = k; state.asc = asc; state.page = 0; renderTable(); }
  document.querySelector("#tbl thead").addEventListener("click", (e) => { const k = e.target.closest("[data-sort]")?.dataset.sort; if (k) sortBy(k, state.sort === k ? !state.asc : true); });
  $("mSort").addEventListener("change", (e) => { const [k, d] = e.target.value.split("|"); sortBy(k, d === "asc"); });
  $("prev").addEventListener("click", () => { state.page--; renderTable(); });
  $("next").addEventListener("click", () => { state.page++; renderTable(); });
  function renderTable() {
    const k = state.sort, dir = state.asc ? 1 : -1;
    const rows = [...filtered].sort((a, b) => dir * (k === "_visit" ? statusOf(a).rank - statusOf(b).rank : k === "_dist" ? (a._dist ?? 1e12) - (b._dist ?? 1e12)
      : typeof a[k] === "number" && typeof b[k] === "number" ? a[k] - b[k] : byId(a[k] ?? "", b[k] ?? "")));
    const pages = Math.max(1, Math.ceil(rows.length / PAGE));
    state.page = Math.min(Math.max(0, state.page), pages - 1);
    document.querySelector("#tbl tbody").innerHTML = rows.slice(state.page * PAGE, (state.page + 1) * PAGE).map((o) => {
      const v = visits.get(o.id), note = [reasonsOf(o).join(", "), v?.note].filter(Boolean).join(" · ");
      return `<tr data-open="${o._i}"><td class="c-status">${pill(o, true)}</td><td class="c-name">${badge(o)}${esc(nameOf(o))}</td>
        ${cols.map((c) => `<td class="${c.t ? "num" : ""}${c.k === "Kelurahan" ? " c-kel" : ""}" data-kec="${esc(o.Kecamatan)}">${esc(cell(o, c))}</td>`).join("")}
        <td class="note-cell c-note" title="${esc(note)}">${esc(note)}</td><td class="num dist-col c-dist"${me.lat == null ? " hidden" : ""}>${o._dist != null ? fmtDist(o._dist) : ""}</td></tr>`;
    }).join("") || `<tr><td colspan="${cols.length + 4}">Tidak ada outlet yang cocok dengan filter.</td></tr>`;
    document.querySelectorAll("#tbl th[data-sort]").forEach((th) => { th.classList.toggle("sorted", th.dataset.sort === k); th.classList.toggle("asc", state.asc); });
    document.querySelector("#tbl th.dist-col").hidden = me.lat == null;
    const want = `${k}|${state.asc ? "asc" : "desc"}`;
    if ([...$("mSort").options].some((x) => x.value === want)) $("mSort").value = want;
    $("pageInfo").textContent = `Halaman ${state.page + 1} dari ${pages}, ${fmt.format(rows.length)} outlet`;
    $("prev").disabled = !state.page; $("next").disabled = state.page >= pages - 1;
    const hid = all.filter((o) => o._hidden).length, loc = localOnly();
    $("btnHidden").hidden = !hid; $("btnHidden").textContent = `Disembunyikan (${hid})`;
    $("localNote").hidden = !loc.length;
    if (loc.length) $("localNote").innerHTML = `${fmt.format(loc.length)} outlet tambahan dari web AHS lama hanya ada di HP ini. ${S.ver >= 3 ? '<button class="btn" type="button" id="btnShare">Bagikan ke tim</button>' : "Bisa dibagikan ke tim setelah skrip Google Sheet diperbarui."}`;
  }

  // ---------- riwayat ----------
  let logShown = PAGE;
  const visitRow = (o, v) => `<button type="button" class="log-i" data-open="${o._i}"><span class="log-h"><b>${badge(o)}${esc(nameOf(o))}</b>${pillOf(STATUS[v.result] || (v.visited ? STATUS.visited : STATUS.todo), true)}</span>
    <small>${esc([fmtDate(v.at), v.by, o.Kecamatan, v.dist !== "" && v.dist != null ? fmtDist(+v.dist) + " dari toko" : ""].filter(Boolean).join(" · "))}</small>
    ${v.reasons.length || v.note ? `<span class="log-n">${esc([v.reasons.join(", "), v.note].filter(Boolean).join(" · "))}</span>` : ""}
    ${v.followUp ? `<small class="fu">Follow up ${fmtDay(v.followUp)}</small>` : ""}${v.pending ? '<small class="wait">Belum terkirim, dikirim otomatis saat ada sinyal</small>' : ""}</button>`;
  function renderHistory() {
    const words = $("hSearch").value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const l = filtered.flatMap((o) => (hist.get(o.id) || []).map((v) => ({ o, v })))
      .filter(({ o, v }) => { const s = `${nameOf(o)} ${v.by} ${v.note} ${v.reasons.join(" ")} ${v.result}`.toLowerCase(); return words.every((w) => s.includes(w)); })
      .sort((a, b) => String(b.v.at).localeCompare(String(a.v.at)));
    $("hNote").textContent = `${fmt.format(l.length)} kunjungan, mengikuti filter yang aktif.` + (canNew() ? "" : " Untuk sekarang hanya kunjungan terakhir tiap toko; riwayat lengkap mulai tercatat setelah skrip Google Sheet diperbarui.");
    $("hList").innerHTML = l.slice(0, logShown).map(({ o, v }) => visitRow(o, v)).join("") || '<p class="empty">Belum ada kunjungan yang cocok.</p>';
    $("hMore").hidden = l.length <= logShown;
  }
  let hTyping;
  $("hSearch").addEventListener("input", () => { clearTimeout(hTyping); hTyping = setTimeout(() => { logShown = PAGE; renderHistory(); }, 200); });
  $("hMore").addEventListener("click", () => { logShown += PAGE; renderHistory(); });

  // ---------- monitoring ----------
  // Hanya membaca kunjungan; tidak menyimpan atau mengubah apa pun.
  const BUCKETS = [["noo", "Deal NOO", "#16a34a"], ["cb", "CB", "#16a34a"], ["notfound", "Tidak ketemu", "#7c3aed"], ["fu", "Follow up lainnya", "#eab308"], ["nocb", "Belum mau CB", "#dc2626"],
    ...(P.closed ? [["tutup", "Toko tutup", "#475569"]] : []), ["np", "Tidak potensi", "#db2777"], ["none", "Belum ada hasil", "#94a3b8"]];
  // Setiap kunjungan masuk tepat satu kelompok, jadi jumlah semua kelompok = jumlah kunjungan.
  function bucket(o) {
    const k = statusKey(o), rs = reasonsOf(o);
    if (k === "Deal NOO") return "noo";
    if (k === "CB") return "cb";
    if (P.closed?.(rs)) return "tutup";
    if (rs.some((x) => /tidak ketemu|^pemilik tidak ada/i.test(x)) || (k === "Perlu follow up" && rs.includes("Toko sedang tutup"))) return "notfound";
    return { "Perlu follow up": "fu", "Belum mau CB": "nocb", "Toko tidak potensi": "np" }[k] || "none";
  }
  const mon = { kota: "", kec: "", kel: "", bucket: "" };
  const tally = (l) => { const t = { total: l.length }; BUCKETS.forEach(([k]) => { t[k] = 0; }); l.forEach((o) => { t[bucket(o)]++; }); return t; };
  const table = (head, rows) => `<table class="mon-table"><thead><tr>${head.map(([h, c]) => `<th class="${c || ""}">${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.join("") || `<tr><td colspan="${head.length}">Belum ada kunjungan untuk filter ini.</td></tr>`}</tbody></table>`;
  const cells = (t) => `<td class="num"><b>${fmt.format(t.total)}</b></td>` + BUCKETS.map(([k]) => `<td class="num${k === "noo" || k === "cb" ? " good" : ""}">${t[k] ? fmt.format(t[k]) : "–"}</td>`).join("") + `<td class="num">${pct(t.noo + t.cb, t.total)}</td>`;
  function renderMonitoring() {
    const only = $("monConfirmed").checked;
    const scope = filtered.filter((o) => (!mon.kota || o.Kota === mon.kota) && (!mon.kec || o._kec === mon.kec) && (!mon.kel || o.Kelurahan === mon.kel));
    const seen = scope.filter(isVisited), done = seen.filter((o) => !(only && visits.get(o.id).inferred)), inf = seen.filter((o) => visits.get(o.id).inferred).length;
    const t = tally(done), ok = t.noo + t.cb;
    $("monCrumb").innerHTML = [["", "Semua wilayah"], ["kota", mon.kota], ["kec", mon.kec], ["kel", mon.kel]].filter(([, l]) => l).map(([k, l], i, a) => (i < a.length - 1 ? `<button type="button" class="link" data-up="${k}">${esc(l)}</button>` : `<b>${esc(l)}</b>`)).join("<span>›</span>");
    $("monNote").textContent = `Mengikuti filter yang aktif: ${fmt.format(scope.length)} outlet, ${fmt.format(seen.length)} sudah didatangi (${pct(seen.length, scope.length)}).` +
      (inf ? (only ? ` ${fmt.format(inf)} hasil dari catatan tidak dihitung.` : ` Termasuk ${fmt.format(inf)} hasil yang diperkirakan dari catatan (belum dikonfirmasi petugas).`) : "");
    $("monTitle").textContent = `${fmt.format(ok)} kunjungan berhasil dari ${fmt.format(done.length)}`;
    $("monStack").innerHTML = BUCKETS.filter(([k]) => t[k]).map(([k, , c], i) => `<i style="width:${(t[k] / done.length) * 100}%;background:${c};animation-delay:${i * 0.08}s"></i>`).join("");
    $("monKpis").innerHTML = BUCKETS.map(([k, l, c]) => `<button type="button" data-b="${k}" aria-expanded="${mon.bucket === k}" ${t[k] ? "" : "disabled"}><b>${fmt.format(t[k])}</b><span><i class="dot" style="background:${c}"></i>${l}</span><small>${pct(t[k], done.length)} dari kunjungan</small></button>`).join("");
    const newest = (a, b) => String(visits.get(b.id).at).localeCompare(String(visits.get(a.id).at));
    const inB = mon.bucket ? done.filter((o) => bucket(o) === mon.bucket).sort(newest) : [];
    $("monList").innerHTML = inB.slice(0, 60).map((o) => visitRow(o, visits.get(o.id))).join("") + (inB.length > 60 ? `<p class="empty">60 terbaru dari ${fmt.format(inB.length)}. Persempit dengan filter untuk melihat yang lain.</p>` : "");

    const today = dayKey(new Date());
    const fu = scope.filter((o) => { const v = visits.get(o.id); return v?.followUp && (v.result === "Perlu follow up" || !v.result); }).sort((a, b) => byId(visits.get(a.id).followUp, visits.get(b.id).followUp));
    const due = fu.filter((o) => visits.get(o.id).followUp <= today).length;
    $("monFollow").innerHTML = (fu.length ? `<p class="mon-note">${fmt.format(due)} sudah waktunya, ${fmt.format(fu.length - due)} terjadwal.</p>` : "") + (fu.slice(0, 30).map((o) => visitRow(o, visits.get(o.id))).join("") || '<p class="empty">Belum ada tanggal follow up yang diisi.</p>');
    const now = scope.flatMap((o) => (hist.get(o.id) || []).filter((v) => v.visited && dayKey(v.at) === today).map((v) => ({ o, v }))).sort((a, b) => String(b.v.at).localeCompare(String(a.v.at)));
    $("monTodayTitle").textContent = `Kunjungan hari ini: ${fmt.format(now.length)}`;
    $("monToday").innerHTML = now.slice(0, 60).map(({ o, v }) => visitRow(o, v)).join("") || '<p class="empty">Belum ada kunjungan hari ini.</p>';

    // Progres wilayah: kota › kecamatan › kelurahan › daftar toko yang belum didatangi
    const lvl = !mon.kota ? ["Kota", "Kota", "kota"] : !mon.kec ? ["_kec", "Kecamatan", "kec"] : ["Kelurahan", "Kelurahan", "kel"];
    $("monSort").hidden = !!mon.kel;
    if (mon.kel) {
      const left = scope.filter((o) => !isVisited(o));
      $("monProgTitle").textContent = `Belum didatangi di ${mon.kel}: ${fmt.format(left.length)}`;
      $("monProg").innerHTML = `<div class="log">${left.map((o) => `<button type="button" class="log-i" data-show="${o._i}"><b>${badge(o)}${esc(nameOf(o))}</b><small>${esc(P.sub(o))}</small></button>`).join("") || '<p class="empty">Semua toko di kelurahan ini sudah didatangi.</p>'}</div>`;
    } else {
      const g = new Map();
      scope.forEach((o) => { const k = o[lvl[0]] || "", x = g.get(k) || g.set(k, { n: 0, d: 0 }).get(k); x.n++; if (isVisited(o)) x.d++; });
      const s = $("monSort").value;
      $("monProgTitle").textContent = `Progres per ${lvl[1].toLowerCase()}`;
      $("monProg").innerHTML = table([[lvl[1]], ["Outlet", "num"], ["Sudah", "num"], ["Belum", "num"], ["Didatangi"]], [...g].sort((a, b) => (s === "nama" ? byId(a[0], b[0]) : s === "pct" ? a[1].d / a[1].n - b[1].d / b[1].n || b[1].n - a[1].n : b[1].n - b[1].d - a[1].n + a[1].d))
        .map(([k, x]) => `<tr><td>${k ? `<button type="button" class="link" data-in="${lvl[2]}" data-v="${esc(k)}">${esc(k)} ›</button>` : "Tidak diisi"}</td><td class="num">${fmt.format(x.n)}</td><td class="num">${fmt.format(x.d)}</td><td class="num">${fmt.format(x.n - x.d)}</td>
          <td><div class="meter"><div><i style="width:${(x.d / x.n) * 100}%"></i></div>${pct(x.d, x.n)}</div></td></tr>`));
    }

    const head = [["Kunjungan", "num"], ...BUCKETS.map(([, l]) => [l, "num"]), ["% berhasil", "num"]];
    // Nama yang sama dengan huruf besar/kecil atau spasi berbeda digabung (hanya di tampilan ini).
    const ppl = new Map();
    done.forEach((o) => {
      const v = visits.get(o.id), name = String(v.by || "Tidak diisi").trim().replace(/\s+/g, " "), k = name.toLowerCase();
      const p = ppl.get(k) || ppl.set(k, { l: [], last: "", names: [] }).get(k);
      p.l.push(o); p.names.push(name); if (String(v.at) > p.last) p.last = v.at;
    });
    $("monPeople").innerHTML = table([["Petugas"], ...head, ["Kunjungan terakhir"]], [...ppl.values()].sort((a, b) => b.l.length - a.l.length).map((p) => `<tr><td>${esc(countBy(p.names, (x) => x)[0][0])}</td>${cells(tally(p.l))}<td>${esc(fmtDate(p.last))}</td></tr>`));
    const ar = new Map(), aKey = (o) => o[P.monArea] || "Tidak diisi";
    scope.forEach((o) => { const x = ar.get(aKey(o)) || ar.set(aKey(o), { n: 0, l: [] }).get(aKey(o)); x.n++; });
    done.forEach((o) => ar.get(aKey(o)).l.push(o));
    $("monAreaTitle").textContent = "Hasil per " + (P.monArea === "RSM" ? "RSM" : P.monArea.toLowerCase());
    $("monArea").innerHTML = table([[P.monArea], ["Target", "num"], ["% didatangi", "num"], ...head], [...ar].sort((a, b) => b[1].l.length - a[1].l.length || b[1].n - a[1].n)
      .map(([k, x]) => `<tr><td>${esc(k)}</td><td class="num">${fmt.format(x.n)}</td><td class="num">${pct(x.l.length, x.n)}</td>${cells(tally(x.l))}</tr>`));

    // 14 hari sampai tanggal kunjungan terakhir
    const per = new Map();
    done.forEach((o) => { const d = dayKey(visits.get(o.id).at); if (d) { const x = per.get(d) || per.set(d, [0, 0]).get(d); x[0]++; if (["noo", "cb"].includes(bucket(o))) x[1]++; } });
    const last = [...per.keys()].sort().pop(), days = last ? Array.from({ length: 14 }, (_, i) => { const d = new Date(last + "T12:00:00"); d.setDate(d.getDate() - 13 + i); return dayKey(d); }) : [];
    const max = Math.max(1, ...days.map((d) => per.get(d)?.[0] || 0));
    $("monTrend").innerHTML = days.map((d, i) => { const [n, g] = per.get(d) || [0, 0]; return `<div><span>${n || ""}</span><i style="height:${(n / max) * 80}%;animation-delay:${i * 0.04}s"><u style="height:${n ? (g / n) * 100 : 0}%"></u></i><em>${new Date(d + "T12:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "short" })}</em></div>`; }).join("") || '<p class="empty">Belum ada kunjungan untuk filter ini.</p>';
  }
  $("monConfirmed").addEventListener("change", renderMonitoring);
  $("monSort").addEventListener("change", renderMonitoring);
  $("tab-monitor").addEventListener("click", (e) => {
    const b = e.target.closest("[data-b], [data-in], [data-up]");
    if (!b) return;
    if (b.dataset.b) mon.bucket = mon.bucket === b.dataset.b ? "" : b.dataset.b;
    else if (b.dataset.in) mon[b.dataset.in] = b.dataset.v;
    else { const o = ["kota", "kec", "kel"]; o.slice(o.indexOf(b.dataset.up) + 1).forEach((k) => { mon[k] = ""; }); }
    renderMonitoring();
    if (!b.dataset.b) $("monCrumb").scrollIntoView({ block: "center" });
  });

  // ---------- ringkasan ----------
  function barCard(title, l, limit = 12) {
    const top = l.slice(0, limit), max = top[0]?.[1] || 1;
    return `<div class="card"><h3>${esc(title)}</h3>${top.map(([k, v], i) => `<div class="bar-row"><span class="name" title="${esc(k)}">${esc(k)}</span><div class="bar-track"><div class="bar-fill" style="width:${(v / max) * 100}%;animation-delay:${i * 0.03}s"></div></div><span class="count">${fmt.format(v)}</span></div>`).join("") || '<p class="empty">Tidak ada data.</p>'}</div>`;
  }
  function renderSummary() {
    const n = filtered.length, done = filtered.filter(isVisited), c = (k) => done.filter((o) => statusKey(o) === k), kec = (o) => o._kec;
    $("kpis").innerHTML = [["Jumlah outlet", n, `dari ${fmt.format(outlets.length)} total`], ["Sudah didatangi", done.length, `${pct(done.length, n)}, ${fmt.format(n - done.length)} belum`],
      ...RESULTS.map((r) => [r, c(r).length, pct(c(r).length, done.length) + " dari yang didatangi"]), ["Kecamatan", new Set(filtered.map(kec)).size, `${fmt.format(new Set(filtered.map((o) => o.Kelurahan)).size)} kelurahan`], ...P.kpis(filtered, H)]
      .map(([l, v, h]) => `<div class="kpi"><span>${esc(l)}</span><b>${esc(typeof v === "number" ? fmt.format(v) : v)}</b><small>${esc(h)}</small></div>`).join("");
    $("charts").innerHTML = [["Hasil kunjungan", countBy(filtered, (o) => statusOf(o).label)],
      ...Object.keys(P.reasons).map((r) => ["Alasan " + lowerFirst(r), countBy(c(r), (o) => reasonsOf(o).map((x) => (x.startsWith(OTHER) ? OTHER : x)))]),
      ["Kunjungan per petugas", countBy(done, (o) => visits.get(o.id).by || "Tidak diisi"), 20], ["Sudah didatangi per kecamatan", countBy(done, kec), 15],
      ...RESULTS.map((r) => [`${r} per kecamatan`, countBy(c(r), kec), 15]), ["Outlet per kecamatan", countBy(filtered, kec), 15], ...P.charts.map(([t, f, l]) => [t, countBy(filtered, f), l])].map((x) => barCard(...x)).join("");
  }

  // ---------- rincian toko & isian kunjungan ----------
  const section = (t, body) => (body ? `<section class="detail-section"><h3>${esc(t)}</h3>${body}</section>` : "");
  const kv = (l) => { const r = l.filter(([, v]) => v !== "" && v != null); return r.length ? `<dl class="kv">${r.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>` : ""; };
  const myName = () => lsGet("kunjungan-nama") || lsGet(P.ls.name) || lsJson("nof-store-v1", {}).state?.salesName || "";
  let current = null, mode = "new";
  function openModal(html) { $("modalBody").innerHTML = html; $("stamp").hidden = true; $("modal").classList.remove("hidden"); $("modal").scrollTop = 0; lockScroll(); $("modalClose").focus({ preventScroll: true }); }
  function closeModal() { $("modal").classList.add("hidden"); current = null; lockScroll(); }
  $("modalClose").addEventListener("click", closeModal);
  $("modal").addEventListener("click", (e) => { if (e.target.id === "modal") closeModal(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });

  function openDetail(o, toForm) {
    current = o;
    const ph = photosOf(o), v = visits.get(o.id);
    mode = v && (!P.perVisit || !canNew()) ? "edit" : "new";
    if (toForm && canNew()) mode = "new";
    openModal(`<div class="detail-head"><h2 id="modalTitle">${badge(o)}${esc(nameOf(o))}</h2><p>${esc(o[P.addressCol] || [o.Kelurahan, o.Kecamatan, o.Kota].filter(Boolean).join(", "))}</p>
        <p>${pill(o)}${o._dist != null ? ` <b>${fmtDist(o._dist)}</b> dari lokasimu` : ""}</p>
        <div class="links"><button class="btn btn-ghost" type="button" data-show="${o._i}">Lihat di peta</button><a class="btn btn-ghost" href="${routeUrl(o)}" target="_blank" rel="noopener">Rute</a>
        <a class="btn btn-ghost" href="https://www.google.com/maps?q=${o.latitude},${o.longitude}" target="_blank" rel="noopener">Google Maps</a>${phoneLinks(o)}</div></div>
      ${section("Foto", ph.length ? `<div class="photos">${ph.map(([l, u]) => `<figure><a href="${esc(u)}" target="_blank" rel="noopener"><img loading="lazy" src="${esc(u)}" alt="${esc(l)}"></a><figcaption>${esc(l)}</figcaption></figure>`).join("")}</div>` : `${satHtml(o)}<p class="empty">Belum ada foto survei untuk toko ini, jadi yang tampil gambar di titik petanya. ${esc(P.noPhoto?.(o) || "")}</p>`)}
      <section class="visit-box" id="visitBox"></section>
      <div id="visitLog"></div>
      ${P.detail(o, H).map(([t, l]) => section(t, kv(l))).join("")}
      <div class="links admin"><button class="btn btn-ghost" type="button" id="btnEditOutlet">Ubah data toko</button><button class="btn btn-ghost" type="button" id="btnHide">Sembunyikan toko</button></div>`);
    renderForm(); renderLog(); watchPhotos($("modalBody"));
    $("btnEditOutlet").addEventListener("click", () => outletForm(o));
    $("btnHide").addEventListener("click", () => hideForm(o));
    if (toForm) $("visitBox").scrollIntoView({ block: "start" });
    // Lokasi dipakai untuk mencatat jarak petugas ke toko; hanya bila izinnya sudah pernah diberikan.
    if (me.lat == null) navigator.permissions?.query({ name: "geolocation" }).then((p) => { if (p.state === "granted") locate(false, true); }).catch(() => {});
  }
  function renderLog() {
    const l = [...(hist.get(current.id) || [])].reverse();
    $("visitLog").innerHTML = section(`Riwayat kunjungan (${l.length})`, l.length ? `<ol class="mini">${l.map((v) => `<li><b>${esc(fmtDate(v.at))}</b> ${esc(v.by || "")} ${pillOf(STATUS[v.result] || (v.visited ? STATUS.visited : STATUS.todo), true)}
      <span>${esc([v.reasons.join(", "), v.note, v.followUp && "Follow up " + fmtDay(v.followUp), v.dist !== "" && v.dist != null ? fmtDist(+v.dist) + " dari toko" : "", v.updatedBy && v.updatedBy !== v.by ? "diperbarui " + v.updatedBy : "", v.pending ? "belum terkirim" : ""].filter(Boolean).join(" · "))}</span></li>`).join("")}</ol>` : "");
  }
  function renderForm() {
    const o = current, last = visits.get(o.id), v = mode === "edit" ? last : null, res = v?.result || "", rs = v?.reasons || [], off = S.needKey ? "disabled" : "";
    const box = (r) => {
      const mine = res === r ? rs : [], other = mine.find((x) => x.startsWith(OTHER)), known = P.reasons[r], extra = mine.filter((x) => !known.includes(x) && !x.startsWith(OTHER));
      return `<fieldset class="reason-field" data-r="${r}" ${res === r ? "" : "hidden"}><legend>Alasan ${lowerFirst(r)} <small>(boleh lebih dari satu)</small></legend>
        <div class="why">${[...known, ...extra, OTHER].map((x) => `<label><input type="checkbox" value="${esc(x)}" ${(x === OTHER ? other : mine.includes(x)) ? "checked" : ""} ${off}><span>${esc(x)}</span></label>`).join("")}</div>
        <input type="text" class="other" placeholder="Tulis alasan lainnya" aria-label="Alasan lainnya" value="${esc((other || "").replace(/^Lainnya:?\s*/, ""))}" ${other ? "" : "hidden"} ${off}></fieldset>`;
    };
    $("visitBox").innerHTML = `<h3>${mode === "edit" ? "Perbaiki kunjungan terakhir" : last ? "Catat kunjungan baru" : "Catat kunjungan"}</h3>
      ${last && canNew() && canEdit() ? `<div class="mode"><button type="button" data-m="new" aria-pressed="${mode === "new"}">Kunjungan baru</button><button type="button" data-m="edit" aria-pressed="${mode === "edit"}">Perbaiki yang terakhir</button></div>` : ""}
      ${v?.inferred ? '<p class="note-inferred">Hasil ini diperkirakan dari catatan petugas. Periksa, lalu simpan untuk memasukkannya ke Google Sheet.</p>' : ""}
      ${S.ver === 1 && !P.perVisit ? '<p class="note-inferred">Hasil kunjungan belum bisa disimpan karena skrip Google Sheet masih versi lama.</p>' : ""}
      <div class="res" role="radiogroup" aria-label="Hasil kunjungan">${RESULTS.map((r) => `<button type="button" role="radio" data-r="${r}" aria-checked="${res === r}" class="r-${STATUS[r].cls}" ${off}>${r}</button>`).join("")}</div>
      ${Object.keys(P.reasons).map(box).join("")}
      <label class="field" id="vFollowBox" ${hasFollow() && res === "Perlu follow up" ? "" : "hidden"}><span>Tanggal follow up <small>(kapan toko ini didatangi lagi)</small></span><input type="date" id="vFollow" value="${esc(String(v?.followUp || "").slice(0, 10))}" ${off}></label>
      <label class="field"><span>Catatan</span><textarea id="vNote" rows="3" placeholder="mis. pemilik tertarik, minta dihubungi minggu depan" ${off}>${esc(v?.note)}</textarea></label>
      <div class="two"><label class="field"><span>Nama kamu</span><input id="vBy" autocomplete="name" value="${esc(myName())}" placeholder="Nama petugas" ${off}></label>
      <label class="field"><span>Waktu kunjungan</span><input type="datetime-local" id="vAt" value="${localInput(v?.at && !isNaN(new Date(v.at)) ? v.at : Date.now())}" ${off}></label></div>
      ${mode === "new" && canNew() ? `<p class="gps" id="gps"></p>` : ""}
      <p class="form-err" id="vErr" role="alert"></p>
      <div class="visit-actions"><button class="btn big" id="vSave" type="button" ${off}>${mode === "edit" ? "Simpan perbaikan" : "Simpan kunjungan"}</button>
      ${v && canEdit() ? `<button class="btn btn-ghost" id="vCancel" type="button" ${off}>Batalkan kunjungan ini</button>` : ""}</div>`;
    renderGps();
  }
  function renderGps() {
    if (!$("gps")) return;
    const d = me.lat != null && !me.manual && current._dist != null ? current._dist : null;
    $("gps").innerHTML = d != null ? `Posisimu ${fmtDist(d)} dari toko, ikut tercatat.` : '<button type="button" class="link" id="gpsOn">Nyalakan lokasi</button> supaya jarakmu ke toko ikut tercatat.';
  }
  let armed = 0;
  $("modalBody").addEventListener("click", (e) => {
    if (e.target.id === "gpsOn") { $("gps").textContent = "Mencari lokasi…"; locate(false, true); setTimeout(renderGps, 8000); return; }
    const m = e.target.closest(".mode button"), r = e.target.closest(".res button");
    if (m) { mode = m.dataset.m; renderForm(); }
    else if (r) {
      const on = r.getAttribute("aria-checked") !== "true", pick = on ? r.dataset.r : "";
      $("visitBox").querySelectorAll(".res button").forEach((b) => b.setAttribute("aria-checked", on && b === r));
      $("visitBox").querySelectorAll(".reason-field").forEach((f) => { f.hidden = f.dataset.r !== pick; });
      $("vFollowBox").hidden = !(hasFollow() && pick === "Perlu follow up"); $("vErr").textContent = "";
    } else if (e.target.id === "vSave") submitVisit();
    else if (e.target.id === "vCancel") {
      if (Date.now() - armed > 5000) { armed = Date.now(); e.target.textContent = "Ketuk lagi untuk membatalkan"; return; }
      armed = 0;
      const o = current, by = $("vBy").value.trim();
      if (!by) { fail("Isi nama kamu dulu.", $("vBy")); return; }
      closeModal(); toast("Membatalkan kunjungan…");
      saveVisit(o, "cancel", { ...visits.get(o.id), updatedBy: by }).then((ok) => toast(ok ? "Kunjungan dibatalkan." : "Pembatalan tersimpan di HP ini dan dikirim saat ada sinyal."));
    }
  });
  $("modalBody").addEventListener("change", (e) => { const f = e.target.closest(".reason-field"); if (f && e.target.value === OTHER) { const t = f.querySelector(".other"); t.hidden = !e.target.checked; if (e.target.checked) t.focus(); } });
  function fail(text, el) { $("vErr").textContent = text; el?.focus(); if (!calm) (el || $("vSave")).animate([{ transform: "translateX(-6px)" }, { transform: "translateX(6px)" }, { transform: "none" }], { duration: 110, iterations: 3 }); }
  function submitVisit() {
    const o = current, prev = mode === "edit" ? visits.get(o.id) : null;
    const result = $("visitBox").querySelector('.res [aria-checked="true"]')?.dataset.r || "", note = $("vNote").value.trim(), by = $("vBy").value.trim(), at = new Date($("vAt").value);
    const f = [...$("visitBox").querySelectorAll(".reason-field")].find((x) => x.dataset.r === result);
    // Tanpa hasil hanya boleh saat memperbaiki isian lama yang memang belum punya hasil.
    if (!result && !(prev && (!prev.result || prev.inferred))) return fail("Pilih hasil kunjungan dulu.", $("visitBox").querySelector(".res button"));
    let reasons = [];
    if (f) {
      reasons = [...f.querySelectorAll("input:checked")].map((x) => x.value).filter((x) => x !== OTHER);
      if (f.querySelector(`input[value="${OTHER}"]`).checked) {
        const t = f.querySelector(".other"), text = t.value.trim().replace(/;/g, ",");
        if (!text) return fail("Tulis alasan lainnya, atau hapus pilihan Lainnya.", t);
        reasons.push(`${OTHER}: ${text}`);
      }
      if (!reasons.length) return fail(`Pilih minimal satu alasan ${lowerFirst(result)}.`, f.querySelector("input"));
    }
    if (!by) return fail("Isi nama kamu dulu supaya tim tahu siapa yang datang.", $("vBy"));
    if (isNaN(at) || at > Date.now() + 3600e3) return fail("Waktu kunjungan belum benar.", $("vAt"));
    const gps = mode === "new" && me.lat != null && !me.manual && o._dist != null;
    const now = new Date().toISOString();
    // Waktu di isian hanya sampai menit; bila tidak diubah, waktu aslinya dipertahankan.
    const time = prev?.at && localInput(prev.at) === $("vAt").value ? prev.at : localInput(now) === $("vAt").value ? now : at.toISOString();
    const rec = { vid: prev?.vid || uid(), visited: true, at: time, result, reasons, note, by: prev?.by || by, updatedBy: by, updatedAt: now,
      followUp: result === "Perlu follow up" && hasFollow() ? $("vFollow").value : "", dist: gps ? Math.round(o._dist) : prev?.dist ?? "", ...(gps ? { lat: me.lat, lng: me.lng } : {}) };
    lsSet("kunjungan-nama", by);
    celebrate(o, result ? STATUS[result] : STATUS.visited, saveVisit(o, prev ? "edit" : "new", rec));
  }
  function celebrate(o, st, sending) {
    const s = $("stamp"), box = document.querySelector(".modal-box");
    s.style.setProperty("--c", st.color); s.querySelector("b").textContent = st.short;
    // Deal NOO dan CB: adegan programnya ikut merayakan.
    const win = st.rank > 4, big = s.querySelector(".scene-win");
    big.innerHTML = win ? SC.html("w") : "";
    if (win) { SC.set(big, scAt); SC.start?.(big); act(big, 4000); navigator.vibrate?.([40, 40, 80]); } s.hidden = false; $("modal").scrollTop = 0;
    if (st.rank > 4 && !calm) {
      const r = box.getBoundingClientRect(), x = r.left + r.width / 2, y = Math.min(r.top + r.height / 2, innerHeight / 2);
      for (let i = 0; i < 22; i++) {
        const d = document.createElement("i"), a = (i / 22) * 6.28, far = 140 + ((i * 11) % 90);
        d.className = "drop"; d.style.cssText = `left:${x}px;top:${y}px;background:${["var(--liquid)", "var(--spark)", "#16a34a"][i % 3]};--x:${Math.cos(a) * far}px;--y:${Math.sin(a) * far + 60}px;animation-delay:${0.18 + (i % 4) * 0.03}s`;
        document.body.append(d); setTimeout(() => d.remove(), 1500);
      }
    }
    sending.then((ok) => toast(ok ? `${nameOf(o)}: tersimpan di Google Sheet.` : S.needKey ? "Kode tim salah atau belum diisi. Isianmu aman di HP ini, masukkan kode di atas untuk mengirimnya." : "Belum bisa terkirim. Isianmu aman di HP ini dan dikirim otomatis saat ada sinyal."));
    setTimeout(() => { if (current === o) closeModal(); if (activeTab === "map" && document.querySelector(".store-pop")) showStore(o); }, calm ? 700 : st.rank > 4 ? 2100 : 1300);
  }

  // ---------- tambah / ubah / sembunyikan outlet ----------
  // Perubahan ditulis sebagai baris baru di tab "Outlet Web"; data awal tidak pernah ditimpa.
  const origin = new Map();
  function applyShared(l) {
    const sig = JSON.stringify(l);
    if (sig === S.sharedSig) return;
    S.sharedSig = sig;
    origin.forEach((v, id) => { const o = byKey.get(id); Object.keys(v).forEach((k) => { o[k] = v[k]; }); o._hidden = false; prepare(o); });
    all.slice(baseCount).forEach((o) => { if (!o._local) o._hidden = false; });
    l.forEach((x) => {
      let d = {}, o = byKey.get(x.id);
      try { d = x.data ? JSON.parse(x.data) : {}; } catch (e) { return; }
      delete d.id;
      if (x.jenis === "baru" && !o) { addOutlet({ ...Object.fromEntries(RAW.cols.map((c) => [c, ""])), ...d, id: x.id, _new: true }); return; }
      if (!o) return;
      if (x.jenis === "baru") { o._local = false; return; }
      if (o._i < baseCount && !origin.has(x.id)) origin.set(x.id, Object.fromEntries(RAW.cols.map((c) => [c, o[c]])));
      if (x.jenis === "ubah") { Object.assign(o, d); prepare(o); }
      o._hidden = x.jenis === "sembunyi" ? true : x.jenis === "tampil" ? false : o._hidden;
    });
    markers.clear(); cluster.clearLayers(); shownKey = null;
    reindex(); fillFilters();
  }
  const localOnly = () => all.filter((o) => o._local && !o._hidden);
  const FIELDS = [["Nama toko", P.nameCol, "wajib"], ...(P.codeCol ? [["Kode outlet", P.codeCol]] : []), ...(P.addressCol ? [["Alamat", P.addressCol]] : []), ["Kelurahan", "Kelurahan"], ["Kecamatan", "Kecamatan"], ["Kota", "Kota"], ...P.form];
  const oldScript = () => '<p class="note-inferred">Fitur ini aktif setelah skrip Google Sheet diperbarui ke versi 3.</p>';
  const adminField = () => `<label class="field"><span>Kode admin</span><input type="password" id="ofAdmin" autocomplete="off" value="${esc(lsGet("kunjungan-admin-" + KEY))}"></label>`;
  async function sendOutlets(jenis, items) {
    const admin = $("ofAdmin")?.value.trim() || "", by = $("ofBy")?.value.trim() || myName();
    try {
      for (let i = 0; i < items.length; i += 200) await api({ action: "outlet", jenis, admin, by, items: items.slice(i, i + 200) });
    } catch (e) {
      throw { admin: "Kode admin salah.", admin_belum: "Kode admin belum dipasang di skrip Google Sheet (lihat README).", kode: "Kode tim salah atau belum diisi." }[e?.code] || "Gagal menyimpan. Periksa koneksi lalu coba lagi.";
    }
    if (admin) lsSet("kunjungan-admin-" + KEY, admin);
    S.saves++; S.sig = "";
    await load();
  }
  function outletForm(o) {
    current = null;
    openModal(`<div class="detail-head"><h2 id="modalTitle">${o ? "Ubah data toko" : "Tambah outlet"}</h2><p>${o ? "Hanya admin yang bisa mengubah data toko." : "Outlet baru langsung terlihat oleh semua orang di tim."}</p></div>${S.ver < 3 ? oldScript() : ""}
      <form id="outletForm" class="outlet-form">${FIELDS.map(([l, k, t], i) => `<label class="field"><span>${esc(l)}${t === "wajib" ? " (wajib)" : ""}</span>${t === "pilih" ? `<select data-f="${i}"><option></option>${uniq(all, k).map((x) => `<option ${o?.[k] === x ? "selected" : ""}>${esc(x)}</option>`).join("")}</select>` : `<input data-f="${i}" value="${esc(o?.[k])}">`}</label>`).join("")}
      <label class="field"><span>Latitude (wajib)</span><input id="ofLat" value="${o ? o.latitude : ""}" placeholder="-6.2146"></label><label class="field"><span>Longitude (wajib)</span><input id="ofLng" value="${o ? o.longitude : ""}" placeholder="106.8451"></label>
      <button class="btn btn-ghost" type="button" id="ofHere">Pakai lokasi saya</button><label class="field"><span>Nama kamu</span><input id="ofBy" value="${esc(myName())}"></label>${o ? adminField() : ""}
      <p class="form-err" id="ofErr" role="alert"></p><button class="btn big" type="submit" ${S.ver < 3 ? "disabled" : ""}>${o ? "Simpan perubahan" : "Tambah outlet"}</button></form>`);
    $("ofHere").addEventListener("click", () => navigator.geolocation?.getCurrentPosition((p) => { $("ofLat").value = p.coords.latitude.toFixed(6); $("ofLng").value = p.coords.longitude.toFixed(6); }, () => { $("ofErr").textContent = "Lokasi belum bisa dibaca. Nyalakan GPS dan izin lokasi."; }, { enableHighAccuracy: true, timeout: 15000 }));
    $("outletForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const d = {}, err = (t) => { $("ofErr").textContent = t; }, a = coord($("ofLat").value), b = coord($("ofLng").value), btn = e.target.querySelector("[type=submit]");
      FIELDS.forEach(([, k], i) => { d[k] = e.target.querySelector(`[data-f="${i}"]`).value.trim(); });
      if (d[P.nameCol].length < 2) return err("Isi nama tokonya dulu.");
      if (!okCoord(a, b)) return err("Koordinat belum benar. Contoh: -6.2146 dan 106.8451.");
      if (!$("ofBy").value.trim()) return err("Isi nama kamu dulu.");
      Object.assign(d, { latitude: a, longitude: b });
      if (!o && dupKeys().has(dupKey(d)) && !btn.dataset.sure) { btn.dataset.sure = "1"; btn.textContent = "Tetap tambahkan"; return err("Sudah ada toko dengan nama dan lokasi yang sama."); }
      btn.disabled = true; err("Menyimpan…");
      try { await sendOutlets(o ? "ubah" : "baru", [{ id: o?.id || "w-" + uid(), nama: d[P.nameCol], data: d }]); closeModal(); toast(o ? "Data toko diperbarui." : "Outlet ditambahkan."); } catch (t) { err(t); btn.disabled = false; }
    });
  }
  function hideForm(o) {
    current = null;
    openModal(`<div class="detail-head"><h2 id="modalTitle">Sembunyikan ${esc(nameOf(o))}?</h2><p>Toko ini tidak lagi tampil di web untuk semua orang. Datanya dan riwayat kunjungannya tetap ada, dan admin bisa menampilkannya lagi.</p></div>${S.ver < 3 ? oldScript() : ""}
      <form id="hideForm">${adminField()}<p class="form-err" id="ofErr" role="alert"></p><button class="btn big" type="submit" ${S.ver < 3 ? "disabled" : ""}>Sembunyikan</button></form>`);
    $("hideForm").addEventListener("submit", (e) => { e.preventDefault(); sendOutlets("sembunyi", [{ id: o.id, nama: nameOf(o) }]).then(() => { closeModal(); toast("Toko disembunyikan."); }, (t) => { $("ofErr").textContent = t; }); });
  }
  $("btnAdd").addEventListener("click", () => outletForm(null));
  $("btnHidden").addEventListener("click", () => {
    const l = all.filter((o) => o._hidden);
    openModal(`<div class="detail-head"><h2 id="modalTitle">Toko yang disembunyikan</h2></div>${adminField()}<p class="form-err" id="ofErr" role="alert"></p><div class="log">${l.map((o) => `<div class="log-i"><span class="log-h"><b>${esc(nameOf(o))}</b><button class="btn btn-ghost" type="button" data-back="${o._i}">Tampilkan lagi</button></span></div>`).join("")}</div>`);
    $("modalBody").querySelectorAll("[data-back]").forEach((b) => b.addEventListener("click", () => { const o = all[b.dataset.back]; sendOutlets("tampil", [{ id: o.id, nama: nameOf(o) }]).then(() => { closeModal(); toast("Toko ditampilkan lagi."); }, (t) => { $("ofErr").textContent = t; }); }));
  });

  // ---------- impor & unduh ----------
  const dupKey = (d) => `${String(d[P.nameCol]).trim().toUpperCase()}|${(+d.latitude).toFixed(4)}|${(+d.longitude).toFixed(4)}`;
  const dupKeys = () => new Set(all.map(dupKey));
  const ALIAS = { nama: ["name", "nama", "namatoko", "namapelanggan", "namaoutlet", "namaahs", "storename"], kode: ["outletcode", "kodepelanggan", "idcustomer", "idpelanggan", "kodeoutlet", "kode"], alamat: ["address", "alamat", "alamatahs", "alamatlengkap"],
    Kelurahan: ["kelurahan"], Kecamatan: ["kecamatan"], Kota: ["city", "kota", "kotakabupaten"], latitude: ["latitude", "lat", "koordinatlat"], longitude: ["longitude", "long", "lng", "koordinatlng", "koordinatlong"],
    Telepon: ["telepon", "nohp", "hp", "phone", "notelp"], Pemilik: ["pemilik", "storeowner"], "Store Owner": ["pemilik", "storeowner"], Sales: ["salesman", "sales", "namasales"], Rayon: ["rayon", "depo"], RSM: ["rsm"] };
  const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");
  $("btnImport").addEventListener("click", () => { $("importFile").value = ""; $("importFile").click(); });
  $("importFile").addEventListener("change", async () => {
    const file = $("importFile").files[0];
    if (!file) return;
    if (!window.XLSX) { toast("Pembaca Excel belum selesai dimuat. Coba lagi sebentar."); return; }
    let rows;
    try {
      const wb = /\.(csv|txt)$/i.test(file.name) ? XLSX.read(await file.text(), { type: "string", raw: true }) : XLSX.read(await file.arrayBuffer());
      rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: "" });
    } catch (e) { toast("File tidak bisa dibaca. Pakai file Excel atau CSV."); return; }
    const seen = dupKeys(), good = [], bad = [];
    let dup = 0;
    const pairs = [["nama", P.nameCol], ...(P.codeCol ? [["kode", P.codeCol]] : []), ...(P.addressCol ? [["alamat", P.addressCol]] : []), ...["Kelurahan", "Kecamatan", "Kota"].map((k) => [k, k]), ...P.form.map(([, k]) => [k, k])];
    rows.forEach((r, i) => {
      const byName = new Map(Object.keys(r).map((k) => [norm(k), k])), get = (a, k) => { const h = [norm(k), ...(ALIAS[a] || [])].find((x) => byName.has(x)); return h ? String(r[byName.get(h)]).trim() : ""; };
      const d = Object.fromEntries(pairs.map(([a, k]) => [k, get(a, k)]));
      d.latitude = coord(get("latitude", "latitude")); d.longitude = coord(get("longitude", "longitude"));
      if (d[P.nameCol].length < 2) bad.push([i + 2, "nama toko kosong"]);
      else if (!okCoord(d.latitude, d.longitude)) bad.push([i + 2, "koordinat kosong atau salah"]);
      else if (seen.has(dupKey(d))) dup++;
      else { seen.add(dupKey(d)); good.push({ id: "w-" + uid(), nama: d[P.nameCol], data: d }); }
    });
    openModal(`<div class="detail-head"><h2 id="modalTitle">Impor ${fmt.format(good.length)} outlet baru?</h2><p>Dari ${fmt.format(rows.length)} baris: ${fmt.format(dup)} sudah ada dan dilewati, ${fmt.format(bad.length)} bermasalah.</p></div>${S.ver < 3 ? oldScript() : ""}
      ${bad.length ? section("Baris bermasalah", `<p>${bad.slice(0, 8).map(([n, t]) => `Baris ${n}: ${t}`).join("<br>")}${bad.length > 8 ? `<br>dan ${bad.length - 8} lainnya` : ""}</p>`) : ""}
      ${good.length ? section("Contoh yang akan masuk", `<p>${good.slice(0, 5).map((x) => esc([x.nama, x.data.Kecamatan].filter(Boolean).join(", "))).join("<br>")}</p>`) : ""}
      <p class="form-err" id="ofErr" role="alert"></p><button class="btn big" type="button" id="doImport" ${good.length && S.ver >= 3 ? "" : "disabled"}>Impor dan bagikan ke tim</button>`);
    $("doImport").addEventListener("click", async (e) => {
      e.target.disabled = true; $("ofErr").textContent = "Mengirim…";
      try { await sendOutlets("baru", good); closeModal(); toast(`${fmt.format(good.length)} outlet ditambahkan.`); } catch (t) { $("ofErr").textContent = t; e.target.disabled = false; }
    });
  });
  function download(kind) {
    if (!window.XLSX) { toast("Pembuat Excel belum selesai dimuat. Coba lagi sebentar."); return; }
    const head = ["Status Kunjungan", "Hasil Kunjungan", "Alasan", "Hasil dari catatan", "Tanggal Kunjungan", "Dikunjungi oleh", "Catatan", "Tanggal Follow-up", "Jarak Petugas (m)", "Jumlah Kunjungan", "Terakhir diperbarui", "Diperbarui oleh"];
    const sheet = XLSX.utils.aoa_to_sheet([head.concat(RAW.cols), ...filtered.map((o) => {
      const v = visits.get(o.id) || {};
      return [isVisited(o) ? "Sudah didatangi" : "Belum didatangi", v.result || "", reasonsOf(o).join("; "), v.inferred ? "Ya (belum dikonfirmasi)" : "", fmtDate(v.at), v.by || "", v.note || "", v.followUp || "", v.dist ?? "", hist.get(o.id)?.length || 0, fmtDate(v.updatedAt), v.updatedBy || v.by || ""].concat(RAW.cols.map((c) => o[c]));
    })]);
    sheet["!autofilter"] = { ref: sheet["!ref"] };
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, "Outlet");
    if (kind === "xlsx") {
      const log = filtered.flatMap((o) => (hist.get(o.id) || []).map((v) => [nameOf(o), o.Kecamatan, fmtDate(v.at), v.by, v.result, v.reasons.join("; "), v.note, v.followUp || "", v.dist ?? ""]));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Nama Toko", "Kecamatan", "Waktu", "Petugas", "Hasil", "Alasan", "Catatan", "Follow-up", "Jarak Petugas (m)"], ...log]), "Riwayat");
    }
    XLSX.writeFile(wb, `${P.file}_${dayKey(new Date())}.${kind}`, { bookType: kind });
  }
  $("btnExport").addEventListener("click", () => download("xlsx"));
  $("btnCsv").addEventListener("click", () => download("csv"));

  // ---------- isian yang tertinggal di web AHS lama ----------
  // Web lama menyimpan di browser yang sama. Kunjungan yang belum terkirim ikut dikirim dari sini;
  // penyimpanan web lama tidak diubah, dan sheet menolak visit_id yang sudah ada.
  if (P.perVisit) (function () {
    const st = lsJson("nof-store-v1", {}).state;
    if (!st) return;
    (st.outlets || []).forEach((x) => {
      if (!x?.id || byKey.has(x.id) || x.is_active === false) return;
      addOutlet({ ...Object.fromEntries(RAW.cols.map((c) => [c, ""])), id: x.id, "Kode Outlet": x.outlet_code, "Nama Toko": x.name, Alamat: x.address, Kelurahan: x.kelurahan, Kecamatan: x.kecamatan, Kota: x.city, Sales: x.salesman, Rayon: x.rayon, Kategori: x.category,
        latitude: x.latitude, longitude: x.longitude, Telepon: x.phone || "", _local: true });
    });
    const taken = new Set(lsJson("kunjungan-ahs-lama", [])), add = [];
    (st.visits || []).forEach((v) => {
      const o = byKey.get(v.outlet_id);
      if (v.synced || taken.has(v.id) || !o) return;
      const r = v.hasil ? P.read(v.hasil + (v.hasil === "Tidak mau CB" && v.alasan ? ": " + v.alasan : "")) : { result: v.visit_status === "followup" ? "Perlu follow up" : "", reasons: [] };
      const rec = { vid: v.id, visited: true, at: v.visit_time, by: v.sales_name, updatedBy: v.sales_name, note: v.notes || "", followUp: v.follow_up_date || "", lat: v.sales_lat, lng: v.sales_lng, dist: v.sales_lat != null ? Math.round(distM(v.sales_lat, v.sales_lng, o.latitude, o.longitude)) : "", ...r };
      add.push({ req: uid(), id: o.id, op: "new", rec, bodies: bodiesFor(o, "new", rec) }); taken.add(v.id);
    });
    if (add.length) { setQueue([...queue(), ...add]); lsSet("kunjungan-ahs-lama", JSON.stringify([...taken])); }
    reindex();
  })();
  document.addEventListener("click", (e) => {
    if (e.target.id !== "btnShare") return;
    e.target.disabled = true;
    const c = RAW.cols.filter((k) => k !== "id");
    sendOutlets("baru", localOnly().map((o) => ({ id: o.id, nama: nameOf(o), data: Object.fromEntries(c.map((k) => [k, o[k]])) }))).then(() => toast("Outlet dibagikan ke tim."), (t) => { toast(t); e.target.disabled = false; });
  });

  // ---------- tab ----------
  function setTab(k) {
    activeTab = k;
    document.querySelectorAll(".tab").forEach((b) => { const on = b.dataset.tab === k; b.classList.toggle("active", on); b.setAttribute("aria-selected", on); if (on) moveInd(b); });
    document.querySelectorAll(".panel").forEach((p) => p.classList.toggle("hidden", p.id !== "tab-" + k));
    if (k === "map") map.invalidateSize();
    draw();
  }
  function moveInd(b) { $("tabInd").style.cssText = `width:${b.offsetWidth * 0.6}px;transform:translateX(${b.offsetLeft + b.offsetWidth * 0.2}px)`; const t = $("tabs"); if (t.scrollWidth > t.clientWidth) t.scrollTo({ left: b.offsetLeft - 60, behavior: calm ? "auto" : "smooth" }); }
  $("tabs").addEventListener("click", (e) => { const b = e.target.closest(".tab"); if (b) setTab(b.dataset.tab); });
  const resize = () => { moveInd(document.querySelector(".tab.active")); document.documentElement.style.setProperty("--bar-h", document.querySelector(".bar").offsetHeight + "px"); };
  addEventListener("resize", resize); document.fonts?.ready.then(resize);

  // ---------- versi baru ----------
  const checkVersion = () => { if (!document.hidden && window.VERSI?.build) fetch("version.json?t=" + Date.now(), { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((v) => { if (v?.build && v.build !== window.VERSI.build) $("update").hidden = false; }).catch(() => {}); };
  $("btnUpdate").addEventListener("click", () => location.reload());
  setInterval(checkVersion, 300000);

  // ---------- mulai ----------
  fillFilters(); rebuild(); apply(); resize(); renderSync();
  load();
  setInterval(() => { if (!document.hidden) load(); }, 30000);
  addEventListener("online", load);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { load(); checkVersion(); } });
  navigator.permissions?.query({ name: "geolocation" }).then((p) => { if (p.state === "granted") locate(false, true); }).catch(() => {});
})();
