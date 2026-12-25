/**
 * Penyimpanan kunjungan untuk bagian AHS (versi 3).
 *
 * Memperbarui skrip lama: Extensions → Apps Script, ganti seluruh isi dengan file ini, Save, lalu
 * Deploy → Manage deployments → ikon pensil → Version: New version → Deploy.
 * JANGAN pilih "New deployment", supaya URL-nya tidak berubah.
 *
 * Isian lama tidak diubah. Versi ini menambah kolom di kanan (diperbarui, dibatalkan) serta tab
 * Perubahan (salinan isian sebelum diperbaiki) dan Outlet Web.
 *
 * Opsional di Project Settings → Script properties:
 *   KODE_TIM   = kode untuk melihat dan mengisi kunjungan
 *   KODE_ADMIN = kode untuk mengubah / menyembunyikan outlet
 */
const VERSION = 3;
const EDIT_HEADERS = ['visit_id', 'jenis', 'oleh', 'waktu', 'isian_sebelumnya'];
const ALL_TAB = 'SEMUA';
const HEADERS = [
  'visit_id', 'waktu_kunjungan', 'dicatat_pada', 'salesman', 'hasil', 'tanggal_follow_up', 'catatan',
  'kode_outlet', 'nama_outlet', 'alamat', 'kelurahan', 'kecamatan', 'kota', 'wilayah', 'rayon',
  'lat_outlet', 'lng_outlet', 'lat_sales', 'lng_sales', 'jarak_sales_ke_outlet_m', 'diterima_server',
  'outlet_id', 'waktu_iso', 'diperbarui_oleh', 'diperbarui_pada', 'dibatalkan',
];

// Ambil tab; buat bila belum ada; pastikan semua kolom HEADERS ada (kolom baru ditambah di kanan)
function getTab_(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEADERS);
  } else {
    const cur = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), 1)).getValues()[0].map(String);
    const missing = HEADERS.filter((h) => cur.indexOf(h) < 0);
    if (missing.length) sh.getRange(1, cur.length + 1, 1, missing.length).setValues([missing]);
  }
  sh.getRange(1, 1, 1, sh.getLastColumn()).setFontWeight('bold').setBackground('#dbeafe');
  sh.setFrozenRows(1);
  return sh;
}

function headerOf_(sh) {
  return sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const d = JSON.parse(e.postData.contents);
    if (!keyOk_(d.key)) return out_({ ok: false, error: 'kode' });
    delete d.key;
    if (d.action === 'outlet') return out_(saveOutlets_(d));
    if (d.action === 'ubah' || d.action === 'batal') return out_(changeVisit_(d));
    if (!d.visit_id) return out_({ ok: false, error: 'format' });
    const area = String(d.area || 'LAINNYA').toUpperCase().replace(/[^A-Z0-9 _-]/g, '').slice(0, 30) || 'LAINNYA';
    d.wilayah = area;
    d.waktu_iso = d.waktu_kunjungan || '';
    const all = getTab_(ALL_TAB);

    // Cegah dobel: visit_id yang sama tidak ditulis dua kali
    const last = all.getLastRow();
    if (last > 1) {
      const found = all.getRange(2, 1, last - 1, 1).createTextFinder(String(d.visit_id)).matchEntireCell(true).findNext();
      if (found) return out_({ ok: true, duplicate: true });
    }

    const tz = Session.getScriptTimeZone();
    const fmt = (iso) => (iso ? Utilities.formatDate(new Date(iso), tz, 'yyyy-MM-dd HH:mm') : '');
    const value = (h) => {
      if (h === 'waktu_kunjungan' || h === 'dicatat_pada') return fmt(d[h]);
      if (h === 'diterima_server') return Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm:ss');
      return typeof d[h] === 'number' ? d[h] : text_(d[h]);
    };
    all.appendRow(headerOf_(all).map(value));
    const tab = getTab_(area);
    tab.appendRow(headerOf_(tab).map(value));
    return out_({ ok: true, tab: area });
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function keyOk_(key) {
  const want = PropertiesService.getScriptProperties().getProperty('KODE_TIM');
  return !want || String(key || '') === want;
}

// Teks yang diawali = + - @ bisa dibaca Sheets sebagai rumus.
function text_(v) { const s = String(v === undefined || v === null ? '' : v); return /^[=+\-@]/.test(s) ? "'" + s : s; }

// Memperbaiki atau membatalkan satu kunjungan. Isian sebelumnya disalin dulu ke tab Perubahan;
// kunjungan yang dibatalkan hanya ditandai, barisnya tidak dihapus.
function changeVisit_(d) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const all = getTab_(ALL_TAB);
  const head = headerOf_(all);
  const find = (sh) => {
    if (!sh || sh.getLastRow() < 2) return 0;
    const f = sh.getRange(2, 1, sh.getLastRow() - 1, 1).createTextFinder(String(d.visit_id)).matchEntireCell(true).findNext();
    return f ? f.getRow() : 0;
  };
  const row = find(all);
  if (!row) return { ok: false, error: 'tidak_ada' };
  const old = {};
  all.getRange(row, 1, 1, head.length).getValues()[0].forEach((v, i) => { old[head[i]] = v; });
  const sent = String(d.diperbarui_pada || new Date().toISOString());
  if (old.diperbarui_pada && new Date(sent) <= new Date(old.diperbarui_pada)) return { ok: true, stale: true };
  tab_('Perubahan', EDIT_HEADERS).appendRow([String(d.visit_id), d.action, text_(d.diperbarui_oleh), new Date(), JSON.stringify(old)]);

  const set = { diperbarui_oleh: text_(d.diperbarui_oleh), diperbarui_pada: sent };
  if (d.action === 'batal') set.dibatalkan = 'ya';
  else {
    ['hasil', 'catatan', 'tanggal_follow_up'].forEach((h) => { if (d[h] !== undefined) set[h] = text_(d[h]); });
    if (d.waktu_kunjungan) {
      set.waktu_iso = d.waktu_kunjungan;
      set.waktu_kunjungan = Utilities.formatDate(new Date(d.waktu_kunjungan), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm');
    }
  }
  const area = old.wilayah ? ss.getSheetByName(String(old.wilayah)) : null;
  [all, area ? getTab_(area.getName()) : null].forEach((sh) => {
    const at = sh && find(sh);
    if (!at) return;
    const cols = headerOf_(sh);
    Object.keys(set).forEach((h) => { const c = cols.indexOf(h); if (c >= 0) sh.getRange(at, c + 1).setValue(set[h]); });
  });
  return { ok: true };
}

function doGet(e) {
  if (!keyOk_(e && e.parameter && e.parameter.key)) return out_({ ok: false, error: 'kode' });
  const all = getTab_(ALL_TAB);
  if (!e || !e.parameter || e.parameter.action !== 'visits') {
    return out_({ ok: true, info: 'Nearby Outlet Finder webhook aktif (per wilayah + baca status)' });
  }
  const last = all.getLastRow();
  if (last < 2) return out_({ ok: true, version: VERSION, visits: [], outlets: readOutlets_() });
  const head = headerOf_(all);
  const col = (h) => head.indexOf(h);
  const rows = all.getRange(2, 1, last - 1, head.length).getValues();
  const iso = (v) => (v instanceof Date ? v.toISOString() : String(v || ''));
  const visits = rows
    .filter((r) => r[col('visit_id')] && String(r[col('salesman')]).indexOf('TES DARI CLAUDE') !== 0 && !r[col('dibatalkan')])
    .map((r) => ({
      id: String(r[col('visit_id')]),
      outlet_id: col('outlet_id') >= 0 ? String(r[col('outlet_id')] || '') : '',
      outlet_code: String(r[col('kode_outlet')] || ''),
      outlet_name: String(r[col('nama_outlet')] || ''),
      // waktu_iso (presisi) bila ada; jika tidak, waktu_kunjungan dari sel (Date / teks)
      visit_time: (col('waktu_iso') >= 0 && r[col('waktu_iso')]) ? iso(r[col('waktu_iso')]) : iso(r[col('waktu_kunjungan')]),
      sales_name: String(r[col('salesman')] || ''),
      hasil: String(r[col('hasil')] || ''),
      follow_up_date: r[col('tanggal_follow_up')] instanceof Date
        ? Utilities.formatDate(r[col('tanggal_follow_up')], Session.getScriptTimeZone(), 'yyyy-MM-dd')
        : String(r[col('tanggal_follow_up')] || ''),
      notes: String(r[col('catatan')] || ''),
      dist: r[col('jarak_sales_ke_outlet_m')],
      updated_by: String(r[col('diperbarui_oleh')] || ''),
      updated_at: iso(r[col('diperbarui_pada')]),
    }));
  return out_({ ok: true, version: VERSION, visits: visits, outlets: readOutlets_() });
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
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
