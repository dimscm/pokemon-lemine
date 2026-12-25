/**
 * Penyimpanan kunjungan untuk bagian Beruang (versi 3).
 *
 * Memperbarui skrip lama: Extensions → Apps Script, ganti seluruh isi dengan file ini, Save, lalu
 * Deploy → Manage deployments → ikon pensil → Version: New version → Deploy.
 * JANGAN pilih "New deployment", supaya URL-nya tidak berubah.
 *
 * Isian lama tidak diubah. Versi ini hanya menambah dua kolom di kanan tab Kunjungan
 * (Tanggal Follow-up, Jarak Petugas) serta tab Riwayat dan Outlet Web.
 *
 * Opsional di Project Settings → Script properties:
 *   KODE_TIM   = kode untuk melihat dan mengisi kunjungan
 *   KODE_ADMIN = kode untuk mengubah / menyembunyikan outlet
 */
const SHEET_NAME = "Kunjungan";
const HEADERS = ["id", "Nama Toko", "RSM", "Kecamatan", "Kelurahan", "Status Kunjungan",
  "Tanggal Kunjungan", "Dikunjungi oleh", "Catatan", "Terakhir diperbarui",
  "Hasil Kunjungan", "Alasan", "Diperbarui oleh"];
const C = { id: 0, nama: 1, status: 5, visitedAt: 6, by: 7, note: 8, updatedAt: 9, result: 10, reasons: 11, updatedBy: 12, rsm: 2 };
const EXTRA = ["Tanggal Follow-up", "Jarak Petugas (m)"];
const VERSION = 3;

const LOG_TAB = "Riwayat";
const LOG_HEADERS = ["id kirim", "id outlet", "Nama Toko", "Jenis", "Tanggal Kunjungan", "Petugas", "Hasil Kunjungan",
  "Alasan", "Catatan", "Tanggal Follow-up", "Lat Petugas", "Lng Petugas", "Jarak Petugas (m)", "Dicatat pada"];

function getSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME, 0);
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
  }
  const current = sh.getRange(1, 1, 1, HEADERS.length).getValues()[0];
  HEADERS.forEach((h, i) => { if (!current[i]) sh.getRange(1, i + 1).setValue(h); });
  return sh;
}

// Kolom tambahan dicari dari judulnya; bila belum ada, dibuat di kanan kolom terakhir
// supaya kolom yang ditambah tim sendiri tidak tertimpa.
function extraCols_(sh, create) {
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  return EXTRA.map((h) => {
    let i = head.indexOf(h);
    if (i < 0 && create) { i = head.length; head.push(h); sh.getRange(1, i + 1).setValue(h); }
    return i;
  });
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function keyOk_(key) {
  const want = PropertiesService.getScriptProperties().getProperty("KODE_TIM");
  return !want || String(key || "") === want;
}
function toIso_(v) { return v instanceof Date ? v.toISOString() : String(v || ""); }
function toDay_(v) {
  return v instanceof Date ? Utilities.formatDate(v, SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(), "yyyy-MM-dd") : String(v || "");
}
function toDate_(iso) { return iso ? new Date(iso) : ""; }
function num_(v) { return v === "" || v === null || v === undefined || isNaN(Number(v)) ? "" : Number(v); }
// Teks yang diawali = + - @ bisa dibaca Sheets sebagai rumus.
function text_(v) { const s = String(v === undefined || v === null ? "" : v); return /^[=+\-@]/.test(s) ? "'" + s : s; }
function untext_(v) { const s = String(v || ""); return s.charAt(0) === "'" ? s.slice(1) : s; }

// Tab per RSM: isinya disalin langsung dari tab Kunjungan, diperbarui setiap ada simpan/hapus.
function rsmName_(rsm) {
  return String(rsm || "").trim().toUpperCase().replace(/[^A-Z0-9 _-]/g, "").slice(0, 40);
}
function syncRsmTab_(rsm) {
  const name = rsmName_(rsm);
  if (!name || [SHEET_NAME, LOG_TAB, OUTLET_TAB].some((t) => t.toUpperCase() === name)) return;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const main = getSheet_();
  const ex = extraCols_(main, true);
  const heads = HEADERS.concat(EXTRA);
  const rows = main.getDataRange().getValues().slice(1).filter((r) => r[C.id] && rsmName_(r[C.rsm]) === name)
    .map((r) => HEADERS.map((_, i) => r[i]).concat(ex.map((i) => r[i])));
  const sh = ss.getSheetByName(name) || ss.insertSheet(name);
  sh.clearContents();
  sh.getRange(1, 1, 1, heads.length).setValues([heads]).setFontWeight("bold").setBackground("#dbeafe");
  sh.setFrozenRows(1);
  if (rows.length) sh.getRange(2, 1, rows.length, heads.length).setValues(rows);
}
// Jalankan sekali dari editor (pilih fungsi ini → Run) untuk membuat/memperbaiki semua tab RSM.
function perbaruiSemuaTabRSM() {
  const rsms = new Set(getSheet_().getDataRange().getValues().slice(1).map((r) => rsmName_(r[C.rsm])).filter(Boolean));
  rsms.forEach((r) => syncRsmTab_(r));
}

function readLog_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LOG_TAB);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, LOG_HEADERS.length).getValues().filter((r) => r[1]);
}

function doGet(e) {
  if (!keyOk_(e && e.parameter && e.parameter.key)) return json_({ ok: false, error: "kode" });
  const sh = getSheet_();
  const ex = extraCols_(sh, false);
  const rows = sh.getDataRange().getValues().slice(1);
  const visits = rows.filter((r) => r[C.id]).map((r) => ({
    id: String(r[C.id]),
    visited: r[C.status] === "Sudah didatangi",
    visitedAt: toIso_(r[C.visitedAt]),
    by: untext_(r[C.by]),
    note: untext_(r[C.note]),
    updatedAt: toIso_(r[C.updatedAt]),
    result: untext_(r[C.result]),
    reasons: untext_(r[C.reasons]),
    updatedBy: untext_(r[C.updatedBy]),
    followUp: ex[0] < 0 ? "" : toDay_(r[ex[0]]),
    dist: ex[1] < 0 ? "" : r[ex[1]],
  }));
  const history = readLog_().map((r) => ({
    vid: String(r[0]), id: String(r[1]), jenis: String(r[3]), at: toIso_(r[4]), by: untext_(r[5]), result: untext_(r[6]),
    reasons: untext_(r[7]), note: untext_(r[8]), followUp: toDay_(r[9]), dist: r[12], savedAt: toIso_(r[13]),
  }));
  return json_({ ok: true, version: VERSION, visits: visits, history: history, outlets: readOutlets_() });
}

function doPost(e) {
  let b;
  try { b = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: "format" }); }
  if (!keyOk_(b.key)) return json_({ ok: false, error: "kode" });
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (b.action === "outlet") return json_(saveOutlets_(b));
    if (!b.id) return json_({ ok: false, error: "format" });
    return json_(saveVisit_(b));
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

// b.jenis: Kunjungan (kunjungan baru), Perbaikan (memperbaiki isian terakhir), Dibatalkan
function saveVisit_(b) {
  const id = String(b.id);
  const sh = getSheet_();
  const ids = sh.getRange(1, 1, sh.getLastRow(), 1).getValues().map((r) => String(r[0]));
  const idx = ids.indexOf(id);
  const ex = extraCols_(sh, true);
  const old = idx > 0 ? sh.getRange(idx + 1, 1, 1, sh.getLastColumn()).getValues()[0] : null;
  const logRows = readLog_();
  // Kiriman yang sama (dicoba ulang karena sinyal) tidak dicatat dua kali.
  if (b.req && logRows.some((r) => String(r[0]) === String(b.req))) return { ok: true, duplicate: true };
  const log = tab_(LOG_TAB, LOG_HEADERS);

  // Isian dari sebelum ada tab Riwayat disalin dulu, supaya tidak hilang saat baris utamanya diperbarui.
  if (old && (old[C.status] === "Sudah didatangi" || old[C.note]) && !logRows.some((r) => String(r[1]) === id)) {
    log.appendRow(["lama-" + id, id, old[C.nama], "Data lama", old[C.visitedAt], text_(old[C.by]), text_(old[C.result]),
      text_(old[C.reasons]), text_(old[C.note]), old[ex[0]], "", "", old[ex[1]], old[C.updatedAt] || new Date()]);
  }

  // Isian yang tertahan karena tidak ada sinyal tidak boleh menimpa isian yang lebih baru.
  const stale = !!(b.req && old && old[C.updatedAt] instanceof Date && new Date(b.updatedAt) < old[C.updatedAt]);
  let result = text_(b.result);
  let reasons = text_(Array.isArray(b.reasons) ? b.reasons.join("; ") : b.reasons);
  // Web versi lama tidak mengirim hasil: pertahankan yang sudah ada.
  if (b.result === undefined && old && !b.remove) { result = old[C.result]; reasons = old[C.reasons]; }
  const followUp = b.followUp !== undefined ? text_(b.followUp) : old ? old[ex[0]] : "";
  const dist = b.dist !== undefined ? num_(b.dist) : old ? old[ex[1]] : "";
  const by = text_(b.updatedBy || b.by);
  const jenis = b.remove ? "Dibatalkan" : b.jenis || (old ? "Perbaikan" : "Kunjungan");

  const src = jenis === "Dibatalkan" && old
    ? [old[C.visitedAt], by, text_(old[C.result]), text_(old[C.reasons]), text_(old[C.note]), old[ex[0]], "", "", old[ex[1]]]
    : [toDate_(b.visitedAt), text_(b.by), result, reasons, text_(b.note), followUp, num_(b.lat), num_(b.lng), dist];
  log.appendRow([b.req || Utilities.getUuid(), id, text_(b.nama), jenis].concat(src, [toDate_(b.updatedAt) || new Date()]));
  if (stale) return { ok: true, stale: true };

  if (b.remove) {
    if (idx > 0) sh.deleteRow(idx + 1);
    if (old) syncRsmTab_(old[C.rsm]);
    return { ok: true };
  }
  const row = [id, text_(b.nama), text_(b.rsm), text_(b.kecamatan), text_(b.kelurahan),
    b.visited ? "Sudah didatangi" : "Belum didatangi", toDate_(b.visitedAt),
    text_(b.by), text_(b.note), toDate_(b.updatedAt), result, reasons, by];
  const at = idx > 0 ? idx + 1 : sh.getLastRow() + 1;
  sh.getRange(at, 1, 1, row.length).setValues([row]);
  sh.getRange(at, ex[0] + 1).setValue(followUp);
  sh.getRange(at, ex[1] + 1).setValue(dist);
  syncRsmTab_(b.rsm);
  return { ok: true };
}

// ---------- outlet yang ditambah / diubah dari web ----------
// Setiap perubahan ditulis sebagai baris baru. Outlet yang "dihapus" hanya disembunyikan dari web.
const OUTLET_TAB = "Outlet Web";
const OUTLET_HEADERS = ["id", "Jenis", "Nama Toko", "Data", "Oleh", "Waktu"];

function adminError_(key) {
  const want = PropertiesService.getScriptProperties().getProperty("KODE_ADMIN");
  if (!want) return "admin_belum";
  return String(key || "") === want ? "" : "admin";
}

function readOutlets_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(OUTLET_TAB);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, OUTLET_HEADERS.length).getValues()
    .filter((r) => r[0]).map((r) => ({ id: String(r[0]), jenis: String(r[1]), data: String(r[3] || "") }));
}

// jenis: baru (semua orang), ubah / sembunyi / tampil (hanya admin)
function saveOutlets_(b) {
  const jenis = String(b.jenis || "");
  if (["baru", "ubah", "sembunyi", "tampil"].indexOf(jenis) < 0) return { ok: false, error: "format" };
  if (jenis !== "baru") {
    const err = adminError_(b.admin);
    if (err) return { ok: false, error: err };
  }
  const items = (b.items || []).slice(0, 500).filter((x) => x && x.id);
  if (!items.length) return { ok: false, error: "format" };
  const sh = tab_(OUTLET_TAB, OUTLET_HEADERS);
  const known = {};
  if (jenis === "baru") readOutlets_().forEach((r) => { known[r.id] = true; });
  const now = new Date();
  const rows = items.filter((x) => !known[x.id])
    .map((x) => [text_(x.id), jenis, text_(x.nama), x.data ? JSON.stringify(x.data) : "", text_(b.by), now]);
  if (rows.length) sh.getRange(sh.getLastRow() + 1, 1, rows.length, OUTLET_HEADERS.length).setValues(rows);
  return { ok: true, added: rows.length };
}

// Ambil tab; dibuat bila belum ada.
function tab_(name, headers) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name, ss.getSheets().length);
    sh.appendRow(headers);
    sh.getRange(1, 1, 1, headers.length).setFontWeight("bold").setBackground("#dbeafe");
    sh.setFrozenRows(1);
  }
  return sh;
}
