// Perbedaan antar program (kolom data, filter, tabel, rincian toko, grafik).
// Fitur yang sama untuk semua program ada di app.js.
window.PROGRAMS = (function () {
  const list = (s) => String(s || "").split(",").map((x) => x.trim()).filter(Boolean);
  const num = (s) => { const n = parseFloat(String(s).replace(/[^\d.]/g, "")); return isFinite(n) ? n : 0; };
  const up = (s) => String(s || "").replace(/\s+/g, " ").trim().toUpperCase();
  const join = (...xs) => xs.filter(Boolean).join(" — ");
  const area = (o) => [o.Kelurahan, o.Kecamatan, o.Kota, o.Province].filter(Boolean).join(", ");

  const REASONS = {
    "Belum mau CB": ["Akses kendaraan susah", "Jalan buntu", "Harga tidak masuk / beli di agen"],
    "Perlu follow up": ["Pemilik tidak ada", "Toko sedang tutup"],
  };

  // ---------- AHS ----------
  // Pilihan hasil di sheet AHS memakai ejaan lama; di web ditampilkan sama dengan program lain.
  const AHS_OUT = { "Deal NOO": "Deal NOO", CB: "CB salesman", "Belum mau CB": "Tidak mau CB", "Perlu follow up": "Perlu follow-up", "Toko tidak potensi": "Toko tidak potensi" };
  const ahsWrite = (result, reasons) => (result ? AHS_OUT[result] + (reasons.length ? ": " + reasons.join("; ") : "") : "Sudah dikunjungi");
  function ahsRead(text) {
    const t = String(text || "").trim();
    for (const [web, sheet] of Object.entries(AHS_OUT)) {
      if (t === sheet) return { result: web, reasons: [] };
      if (t.startsWith(sheet + ":")) return { result: web, reasons: t.slice(sheet.length + 1).split(";").map((x) => x.trim()).filter(Boolean) };
    }
    if (/follow/i.test(t)) return { result: "Perlu follow up", reasons: [] };
    return { result: "", reasons: [] };
  }
  // Kunjungan lama hanya berupa catatan bebas: hasilnya diperkirakan dari kata kuncinya
  // (aturan yang sama dengan web AHS sebelumnya). Hanya tampilan, sheet tidak diubah.
  const TIDAK_KETEMU = /(tidak|tdk|ga|gak|nggak|belum)\s*(di\s*)?(ke\s*)?(ketem|ketmu|kwtemu|temu|ditemu|bertemu)|tidak ada (toko|tokonya|pemilik|orang)|(toko|tokonya|outlet|fisik outlet|titik outlet) (sudah )?tidak ada|sudah tidak ada|maps tidak ada|salah map|titik (tidak|tdk) (sesuai|akurat|ada)|alamat tidak sesuai|pemilik (tidak|tdk) ada/;
  const TUTUP = /tutup|tutuo|tidak beroperasi|bangkrut|tidak jualan|tidak berjualan|ganti (bengkel|usaha)|alih usaha|pindah|sudah tidak aktif/;
  const SEMENTARA = /sedang tutup|saat ini tutup|akan di\s*(fu|follow)|follow\s*up|\bfu\b|kordinasi|koordinasi|konfirmasi|berfikir|berpikir|menunggu|nunggu|minta di\s*hubungi/;
  const BELUM_CB = /belum\s*(jadi\s*)?cb|tidak mau|tdk mau|ga mau|belum mau|tidak bersedia|belum bersedia|belum bisa|belum niat|belum ada pemilik|harga|beli di|ambil (di|dari|dr|dri)|pengambilan (dr|dari|di)|hanya (jual|menjual|mejual)|tidak jual|eksklusif|ekslusif|kontrak aqua|pembayaran sulit|delete|buntu|gang sempit|parkir|tempatnya terbatas/;
  const CB = /\bcb\b|kode outlet|dicover/;
  function ahsGuess(note, followup) {
    const t = String(note || "").toLowerCase().replace(/\s+/g, " ").trim(), has = (re) => re.test(t);
    const tolak = has(/(tidak|tdk|belum)\s*(mau|bersedia)/);
    const r = (result, reason) => ({ result, reasons: reason ? [reason] : [] });
    if (has(/(deal|berhasil|sudah|jadi)\s*noo|^noo\b/) && !tolak && !has(/tidak|belum/)) return r("Deal NOO");
    if (has(/proses noo|akan di\s*noo|\bnoo\b|bersedia di\s*(register|regis|proses)|proses regis/) && !tolak) return r("Deal NOO");
    if (!has(/^belum\s*cb/) && (has(/(sudah|jadi|menjadi|menajdi)\s*(jadi\s*)?cb/) || (has(CB) && !has(BELUM_CB)))) return r("CB");
    if (has(TIDAK_KETEMU)) return r("Perlu follow up", "Lainnya: Tidak ketemu");
    if (has(TUTUP) && !has(SEMENTARA)) return r("Toko tidak potensi", "Toko tutup / pindah");
    if (followup || has(SEMENTARA)) return r("Perlu follow up");
    if (has(BELUM_CB)) return r("Belum mau CB");
    return null;
  }
  const kotaTab = (kota) => {
    const c = String(kota || "").toLowerCase();
    const t = [["jakarta timur", "JAKTIM"], ["jakarta selatan", "JAKSEL"], ["jakarta utara", "JAKUT"], ["jakarta pusat", "JAKPUS"], ["jakarta barat", "JAKBAR"],
      ["bekasi", "BEKASI"], ["bogor", "BOGOR"], ["depok", "DEPOK"], ["tangerang selatan", "TANGSEL"], ["tangerang", "TANGERANG"], ["karawang", "KARAWANG"]].find(([k]) => c.includes(k));
    return t ? t[1] : "LAINNYA";
  };

  const BRANDS = ["Aqua", "Aquviva", "Cleo", "Crystaline", "Nestle Pure Life", "Lainnya"];
  const BRAND_COLS = ["AQUA", "AQUVIVA", "CLEO", "CRYSTALINE", "NESTLE PURELIFE"];
  const COOLERS = ["Refrigerator", "Chiller", "Coolbox", "Showcase"];
  const HAS = { "Kode outlet": "Kode Outlet", "Status FU/NOO": "Status FU/NOO", "Transaksi Collagena": "Transaksi Collagena",
    "Transaksi S7K Kids": "Transaksi S7K Kids", "Info grosir S7K": "Beli S7K - Nama", "Foto toko": "Foto Toko" };

  // Bentuk wadah di kepala halaman, terisi sesuai persentase outlet yang sudah didatangi.
  const BOTTLE = { top: 24, bubble: "#fff", shape: "M46 6h28v18c0 8 26 14 26 34v98a16 16 0 0 1-16 16H36a16 16 0 0 1-16-16V58c0-20 26-26 26-34Z",
    cap: '<rect x="43" y="0" width="34" height="14" rx="4" fill="var(--spark)"/><path d="M22 84h76v34H22z" fill="#fff" opacity=".18"/>' };
  const GALLON = { top: 28, bubble: "#fff", shape: "M44 6h32v20c0 10 30 12 30 30v26c0 5-5 5-5 10s5 5 5 10v52a18 18 0 0 1-18 18H32a18 18 0 0 1-18-18v-52c0-5 5-5 5-10s-5-5-5-10V56c0-18 30-20 30-30Z",
    cap: '<rect x="41" y="0" width="38" height="13" rx="4" fill="var(--spark)"/>' };
  const GLASS = { top: 34, bubble: "#ffe3a6", shape: "M14 26h92l-11 134a13 13 0 0 1-13 12H38a13 13 0 0 1-13-12Z",
    cap: '<circle cx="30" cy="20" r="12" fill="var(--on)"/><circle cx="90" cy="20" r="12" fill="var(--on)"/><path d="M10 26h100" stroke="var(--on)" stroke-width="8" stroke-linecap="round"/>' };

  return {
    ahs: {
      tab: "AHS", title: "Outlet AHS", file: "outlet_AHS", vessel: GALLON, data: ["data/ahs/outlets.js"], perVisit: true,
      ls: { key: "ahs-team-key", name: "" }, nameCol: "Nama Toko", addressCol: "Alamat", codeCol: "Kode Outlet",
      search: ["Nama Toko", "Kode Outlet", "Alamat", "Kelurahan", "Kecamatan", "Kota", "Sales", "Rayon", "Telepon"], searchHint: "mis. jihan cibubur, 335-121899",
      reasons: {
        "Belum mau CB": ["Gang sempit", "Jalan buntu / akses sulit", "Harga tidak masuk / beli di agen", "Sudah ambil dari distributor lain", "Stok masih banyak"],
        "Perlu follow up": REASONS["Perlu follow up"],
        "Toko tidak potensi": ["Toko terlalu kecil", "Lokasi sepi pembeli", "Toko tutup / pindah"],
      },
      closed: (rs) => rs.some((x) => /tutup \/ pindah/i.test(x)),
      write: ahsWrite, read: ahsRead, guess: ahsGuess, kotaTab,
      selects: [["Rayon", "Rayon"], ["Salesman", "Sales"], ["Kategori", "Kategori"]],
      chips: [{ title: "Punya data", items: ["Outlet baru", "Nomor telepon", "Kode outlet"], test: (o, x) => !!o[{ "Outlet baru": "Baru", "Nomor telepon": "Telepon", "Kode outlet": "Kode Outlet" }[x]] }],
      photos: [], sub: (o) => [o.Alamat || o.Kategori, o.Rayon].filter(Boolean).join(" · "),
      columns: [["Kategori"], ["Rayon"], ["Salesman", "Sales"], ["Kecamatan"], ["Kelurahan"], ["Kode", "Kode Outlet"], ["Telepon"]],
      sorts: [["Nama Toko|asc", "Nama toko (A–Z)"]], sort: ["Nama Toko", true], monArea: "Rayon",
      kpis: (l) => [["Outlet baru", l.filter((o) => o.Baru).length, "ditandai BARU"], ["Punya nomor telepon", l.filter((o) => o.Telepon).length, "bisa ditelepon / WhatsApp"]],
      charts: [["Rayon", (o) => o.Rayon || "Tidak diisi", 15], ["Kategori", (o) => o.Kategori], ["Salesman", (o) => o.Sales || "Tidak diisi", 15]],
      detail: (o) => [["Info toko", [["Kode outlet", o["Kode Outlet"]], ["Kategori", o.Kategori], ["Rayon", o.Rayon], ["Salesman", o.Sales], ["Telepon", o.Telepon], ["Wilayah", area(o)]]]],
      form: [["Telepon", "Telepon"], ["Kategori", "Kategori"], ["Rayon", "Rayon"], ["Salesman", "Sales"]],
    },

    lm: {
      tab: "LM", title: "Outlet Tidak Jual LM", file: "outlet_tidak_jual_LM", vessel: BOTTLE, data: ["data/lm/hasil-dari-catatan.js", "data/lm/outlets.js"],
      ls: { key: "outlet-lm-team-key", name: "outlet-lm-name" }, nameCol: "Store Name", addressCol: "Address",
      search: ["Store Name", "name", "Store Owner", "Address", "Kelurahan", "Kecamatan", "Kota"], searchHint: "mis. warung pondok bambu",
      reasons: { ...REASONS, "Toko tidak potensi": ["Toko terlalu kecil", "Penjualan AMDK sangat sedikit", "Tidak menjual AMDK", "Lokasi sepi pembeli", "Toko akan tutup / pindah"] },
      prepare: (o) => { o["Store Name"] = o["Store Name"] || o.name; o._brands = list(o["Brand Presence AMDK"]); o._rev = num(o["Daily Revenue Average"]); },
      selects: [["Tipe Toko", "Store Type"], ["Akses Jalan", "Store Access Type"], ["Komunitas Retail", "Retail Community"], ["Top Seller AMDK", "Top Seller AMDK"]],
      chips: [{ title: "Brand AMDK yang ada", items: BRANDS, test: (o, x) => o._brands.includes(x) },
        { title: "Fasilitas pendingin", items: COOLERS, test: (o, x) => o[x + " Availability"] === "Ya" }],
      photos: ["Storefront Display Photo", "Store-in Display Photo", "Refrigerator Display", "Chiller Display", "Coolbox Display", "Showcase Display", "Standing Cabinet / Shelves Display"],
      photoNames: ["Depan toko", "Dalam toko", "Kulkas", "Chiller", "Coolbox", "Showcase", "Rak"],
      sub: (o) => [o["Store Type"], o["Top Seller AMDK"] && "Top seller " + o["Top Seller AMDK"]].filter(Boolean).join(" · "),
      columns: [["Pemilik", "Store Owner"], ["Tipe", "Store Type"], ["Kecamatan"], ["Kelurahan"], ["Top Seller", "Top Seller AMDK"], ["Omzet/Hari", "_rev", "money"]],
      sorts: [["created_at|desc", "Survei terbaru"], ["Store Name|asc", "Nama toko (A–Z)"], ["_rev|desc", "Omzet tertinggi"]], sort: ["created_at", false], monArea: "Kecamatan",
      kpis: (l, H) => {
        const n = l.length, pct = (k) => H.pct(l.filter((o) => o._brands.includes(k)).length, n);
        const cool = l.filter((o) => COOLERS.some((c) => o[c + " Availability"] === "Ya")).length;
        return [["Rata-rata omzet/hari", H.rupiah(n ? l.reduce((s, o) => s + o._rev, 0) / n : 0), "Daily Revenue Average"],
          ["Punya pendingin", H.pct(cool, n), `${H.fmt.format(cool)} outlet`], ["Ada Aqua / Aquviva", `${pct("Aqua")} / ${pct("Aquviva")}`, "Brand presence"]];
      },
      charts: [["Brand AMDK yang tersedia", (o) => o._brands], ["Top Seller AMDK", (o) => o["Top Seller AMDK"]], ["Sumber pembelian Aqua", (o) => o["AQUA Source Of Purchase Type"]],
        ["Rentang omzet harian", (o) => { const r = o._rev; return !r ? "Tidak diisi" : r < 5e5 ? "< 500 rb" : r < 1e6 ? "500 rb – 1 jt" : r < 2e6 ? "1 – 2 jt" : r < 5e6 ? "2 – 5 jt" : "≥ 5 jt"; }],
        ["Tipe toko", (o) => o["Store Type"]], ["Akses jalan", (o) => o["Store Access Type"]], ["POI terdekat", (o) => o["Nearest POI"]],
        ["Komunitas retail", (o) => o["Retail Community"] || "Tidak diisi"], ["Top 3 kategori yang dijual", (o) => list(o["Top 3 Category Carry"])]],
      noPhoto: (o) => (o.id.startsWith("s2-") ? "Data survei Kota Bekasi tidak menyertakan foto." : ""),
      detail: (o, H) => [
        ["Info toko", [["Pemilik", o["Store Owner"]], ["Tipe toko", o["Store Type"]], ["Komunitas retail", (o["Retail Community"] || "") + (o["Retail Community Others"] ? " – " + o["Retail Community Others"] : "")],
          ["Akses jalan", o["Store Access Type"]], ["POI terdekat", o["Nearest POI"]], ["Luas toko (m²)", o["Shop Area (M2)"]], ["Wilayah", area(o)], ["Disurvei", o.created_at]]],
        ["Penjualan", [["Omzet harian rata-rata", o._rev ? H.rupiah(o._rev) : ""], ["Pembelian AMDK / minggu (karton)", o["Weekly Average Purchase AMDK in Carton (Except Galoon)"]],
          ["Daya beli AMDK (1x belanja)", num(o["AMDK Buying Power Average (1 Time Shopping)"]) ? H.rupiah(num(o["AMDK Buying Power Average (1 Time Shopping)"])) : ""],
          ["Frekuensi belanja / bulan", o["Store Shopping Frequency Average (in 1 month)"]], ["Kategori yang dijual", o["Available Category Carry"]], ["Top 3 kategori", o["Top 3 Category Carry"]]]],
        ["Fasilitas pendingin", COOLERS.map((c) => [c, o[c + " Availability"] === "Ya" ? `Ya (${o[c + " Amount"]})` : o[c + " Availability"]])],
        ["AMDK", [["Brand yang ada", o["Brand Presence AMDK"]], ["Top seller", o["Top Seller AMDK"]]]],
        ...BRAND_COLS.filter((b) => o[b + " SKU Availability"] || o[b + " Source Of Purchase Type"]).map((b) => [b, [["SKU tersedia", o[b + " SKU Availability"]],
          ["Sumber pembelian", o[b + " Source Of Purchase Type"]], ["Nama sumber", o[b + " Source Of Purchase Name"]], ["Lokasi sumber", o[b + " Source Of Purchase Location"]],
          ["Cara order", o[b + " Product Order"]], ["Pengiriman", o[b + " Product Delivery"]]]]),
      ],
      form: [["Pemilik", "Store Owner"], ["Tipe toko", "Store Type"], ["Top seller AMDK", "Top Seller AMDK"], ["Omzet per hari (Rp)", "Daily Revenue Average"]],
    },

    beruang: {
      tab: "Beruang", title: "Maps Beruang", file: "maps_beruang", vessel: GLASS, data: ["data/beruang/hasil-dari-catatan.js", "data/beruang/outlets.js"],
      about: "Outlet Bear Brand yang belum jual S7K & Collagena",
      ls: { key: "maps-beruang-team-key", name: "maps-beruang-name" }, nameCol: "Nama Toko", codeCol: "Kode Outlet",
      search: ["Nama Toko", "Pemilik", "Kelurahan", "Kecamatan", "Kota", "RSM", "Status FU/NOO", "Kode Outlet", "Beli S7K - Nama", "Beli S7K - Lokasi", "Beli BB - Nama", "Grosir BB", "Sales"],
      searchHint: "mis. barokah, PROSES NOO, Pasar Minggu",
      reasons: { ...REASONS, "Toko tidak potensi": ["Toko terlalu kecil", "Penjualan sangat sedikit", "Lokasi sepi pembeli", "Toko akan tutup / pindah"] },
      prepare: (o) => { o._status = up(o["Status FU/NOO"]); },
      selects: [["RSM", "RSM"], ["Segmen", "Segmen"], ["Status FU / NOO", "_status"]],
      chips: [{ title: "Punya data", items: Object.keys(HAS), test: (o, x) => !!o[HAS[x]] }],
      photos: ["Foto Toko", "Foto Chiller"], photoNames: ["Toko", "Chiller"],
      sub: (o) => [o.Pemilik && "Pemilik " + o.Pemilik, o.Segmen, o.RSM, o["Status FU/NOO"]].filter(Boolean).join(" · "),
      columns: [["Pemilik"], ["RSM"], ["Segmen"], ["Kecamatan"], ["Kelurahan"], ["Status FU/NOO"], ["Kode Outlet"], ["Collagena", "Transaksi Collagena"], ["S7K", "Transaksi S7K"],
        ["S7K Kids", "Transaksi S7K Kids"], ["Beli Collagena di"], ["Beli S7K di", (o) => join(o["Beli S7K - Nama"], o["Beli S7K - Lokasi"])],
        ["Beli BB di", (o) => join(o["Beli BB - Nama"] || o["Grosir BB"], o["Beli BB - Alamat"] || o["Lokasi Grosir BB"])]],
      sorts: [["Nama Toko|asc", "Nama toko (A–Z)"], ["RSM|asc", "RSM (A–Z)"]], sort: ["Nama Toko", true], monArea: "RSM",
      kpis: (l, H) => {
        const c = (f) => l.filter(f).length, row = (t, n) => [t, H.fmt.format(n), H.pct(n, l.length) + " dari outlet"];
        return [row("Solus BB", c((o) => o.Segmen === "Solus BB")), row("Ada status FU/NOO", c((o) => o._status)), row("Punya kode outlet", c((o) => o["Kode Outlet"]))];
      },
      charts: [["Outlet per RSM", (o) => o.RSM, 15], ["Segmen", (o) => o.Segmen], ["Status FU / NOO", (o) => o._status || "Tidak diisi", 15],
        ["Transaksi Collagena", (o) => up(o["Transaksi Collagena"]) || "Tidak diisi"], ["Transaksi S7K Kids", (o) => up(o["Transaksi S7K Kids"]) || "Tidak diisi"],
        ["Beli S7K di (nama)", (o) => up(o["Beli S7K - Nama"]), 15], ["Beli S7K di (lokasi)", (o) => up(o["Beli S7K - Lokasi"]), 15],
        ["Beli Bear Brand di", (o) => up(o["Beli BB - Nama"] || o["Grosir BB"]), 15], ["Supplier Bear Brand (Bekasi)", (o) => o["Supplier BB"]], ["Sales (Jaksel 2)", (o) => o.Sales]],
      detail: (o) => [
        ["Info toko", [["Pemilik", o.Pemilik], ["RSM", o.RSM], ["Segmen", o.Segmen], ["Kode outlet", o["Kode Outlet"]], ["Sales", o.Sales], ["Wilayah", area(o)],
          ["Koordinat", `${o.latitude}, ${o.longitude}`], ["Tanggal survei", o["Tanggal Survei"]], ["Sheet asal", o.Sheet]]],
        ["Status & transaksi", [["Status FU / NOO", o["Status FU/NOO"]], ["Transaksi Collagena (ctn)", o["Transaksi Collagena"]], ["Transaksi S7K (ctn)", o["Transaksi S7K"]], ["Transaksi S7K Kids (ctn)", o["Transaksi S7K Kids"]]]],
        ["Sumber pembelian", [["Collagena", o["Beli Collagena di"]], ["S7K", join(o["Beli S7K - Nama"], o["Beli S7K - Lokasi"])], ["Bear Brand", join(o["Beli BB - Nama"], o["Beli BB - Alamat"])],
          ["Supplier Bear Brand", o["Supplier BB"]], ["Grosir Bear Brand", join(o["Grosir BB"], o["Lokasi Grosir BB"])]]],
        ["Brand susu di toko", [["TPH LS", o["TPH LS"]], ["Di rak", o["Brand Susu di Toko"]], ["Di chiller", o["Brand Susu di Chiller"]]]],
      ],
      form: [["Pemilik", "Pemilik"], ["RSM", "RSM", "pilih"], ["Segmen", "Segmen"], ["Status FU/NOO", "Status FU/NOO"]],
    },
  };
})();
