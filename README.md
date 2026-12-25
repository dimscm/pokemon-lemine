# ProjekGR3A

Kunjungan outlet AHS, LM, dan Beruang.

Satu web statis untuk tiga program. Programnya dipilih di atas halaman atau lewat alamat:
`#ahs`, `#lm`, `#beruang`. Semua fitur tersedia di ketiganya:

- **Peta**: warna titik sesuai hasil, ketuk toko untuk kartu berfoto, outlet terdekat, rute
- **Daftar**: tambah, impor, unduh Excel/CSV, ubah dan sembunyikan toko (admin)
- **Riwayat**: semua kunjungan per toko
- **Monitoring**: hasil, jatuh tempo follow up, kunjungan hari ini, progres kota › kecamatan › kelurahan, per petugas, per hari
- **Ringkasan**: distribusi data sesuai filter
- Isian tanpa sinyal disimpan di HP dan dikirim otomatis saat tersambung lagi

Toko tanpa foto survei menampilkan Street View (halaman sematan Google Maps `output=svembed`, tanpa kunci API)
di titik petanya, dengan foto satelit Esri sebagai pilihan kedua. Sematan ini tidak didokumentasikan resmi oleh
Google; bila suatu saat berhenti berfungsi, tombol Satelit tetap bisa dipakai.

## Isi folder

| File | Isi |
| --- | --- |
| `programs.js` | perbedaan antar program: kolom, filter, alasan, tabel, grafik |
| `app.js`, `style.css`, `index.html` | web, sama untuk semua program |
| `scenes.js`, `img/` | adegan beranimasi di kepala halaman |
| `config.js` | alamat Web App Apps Script tiap program |
| `data/<program>/` | data outlet |
| `apps-script/<PROGRAM>.gs` | skrip untuk Google Sheet tiap program |

Coba di komputer: `python3 -m http.server 8000`, lalu buka http://localhost:8000. Isian dari sini
tetap masuk ke Google Sheet asli.

Setiap kali file web atau data berubah, jalankan `python3 scripts/stamp.py` supaya browser memuat
versi terbaru dan halaman yang sedang terbuka memberi tahu ada versi baru.

## Memperbarui skrip Google Sheet ke versi 3

Setiap program punya Google Sheet sendiri. Isian lama tidak diubah; versi 3 menambah kolom di kanan
dan tab baru (Riwayat atau Perubahan, dan Outlet Web). Lakukan di ketiga sheet:

1. Buka sheet program itu → **Extensions → Apps Script**.
2. Ganti seluruh isi `Code.gs` dengan [`LM.gs`](apps-script/LM.gs), [`BERUANG.gs`](apps-script/BERUANG.gs), atau [`AHS.gs`](apps-script/AHS.gs), lalu simpan.
3. **Project Settings → Script Properties**: tambah `KODE_ADMIN` (untuk mengubah dan menyembunyikan toko).
   `KODE_TIM` boleh diisi bila web hanya boleh dibuka dengan kode.
4. **Deploy → Manage deployments** → ikon pensil → **Version: New version** → **Deploy**.
   Jangan pilih *New deployment*, karena alamatnya akan berubah.

Selama skrip masih versi lama, web tetap bisa dipakai untuk mencatat kunjungan. Yang belum aktif:
menambah dan mengubah toko, riwayat lengkap dan tanggal follow up di LM/Beruang, serta memperbaiki
dan membatalkan kunjungan di AHS.

## Memperbarui data outlet

- LM: `python3 scripts/convert.py <file.xlsx>` (perlu `pip install openpyxl`)
- AHS: `python3 scripts/convert_ahs.py`, lihat keterangan di awal file

Jangan mengganti `id` outlet yang sudah ada, karena kunjungan dicocokkan lewat `id`.
