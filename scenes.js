// Adegan beranimasi di kepala halaman, satu per program. Setiap adegan mengikuti persentase
// outlet yang sudah didatangi (0–1, lewat set) bila ada bagiannya, dan bereaksi saat diketuk.
window.SCENES = (function () {
  const LM = "img/leminerale.webp";
  const BODY = "M62 96h238v226H62zM112 32h138v70H112z";
  const SHOP = `<path d="${BODY}M44 118h276v50H44z" fill="#fff" stroke="#fff" stroke-width="30" stroke-linejoin="round"/><path d="${BODY}" fill="#1259c3"/><path d="M62 96h34v226H62z" fill="#0b3f94"/>
    <circle cx="181" cy="68" r="27" fill="#fff"/><path d="M181 48q16 20 16 29a16 16 0 0 1-32 0q0-9 16-29Z" fill="#2f9bff"/><path d="M116 196h76v80h-76z" fill="#bfe3ff"/><path d="M116 196h76l-76 60Z" fill="#fff" opacity=".5"/><path d="M212 196h62v126h-62z" fill="#8cc8ff"/><circle cx="224" cy="262" r="5" fill="#0b3f94"/><path d="M44 118h46v34a23 23 0 0 1-46 0Z" fill="#2f9bff"/><path d="M90 118h46v34a23 23 0 0 1-46 0Z" fill="#cfe8ff"/><path d="M136 118h46v34a23 23 0 0 1-46 0Z" fill="#2f9bff"/><path d="M182 118h46v34a23 23 0 0 1-46 0Z" fill="#cfe8ff"/><path d="M228 118h46v34a23 23 0 0 1-46 0Z" fill="#2f9bff"/><path d="M274 118h46v34a23 23 0 0 1-46 0Z" fill="#cfe8ff"/><path d="M40 322h282" stroke="#0b3f94" stroke-width="14" stroke-linecap="round"/>`;
  const eyes = (l, r, y, s) => [l, r].map((x) => `<g class="eye"><circle cx="${x}" cy="${y}" r="${s}" fill="#fff" stroke="#0a2540" stroke-width="3"/><circle class="pupil" cx="${x + s * 0.3}" cy="${y + s * 0.15}" r="${s * 0.48}" fill="#0a2540"/></g>`).join("");
  const svg = (cls, body) => `<svg class="scene ${cls}" viewBox="0 0 260 190" aria-hidden="true">${body}</svg>`;

  // AHS: Le Minerale memakan toko. Logo dibelah di bawah tulisannya, jadi utuh saat mulut menutup.
  const ahs = {
    label: "Le Minerale sedang makan. Ketuk untuk memberi makan",
    html: (u) => svg("s-makan", `<defs>
        <clipPath id="${u}up"><path d="M-20-20h300v205H-20z"/></clipPath><clipPath id="${u}dn"><path d="M-20 183h300v80H-20z"/></clipPath>
        <mask id="${u}m" maskUnits="userSpaceOnUse" x="-10" y="-10" width="400" height="400"><path d="M-10-10h400v400H-10z" fill="#fff"/><g data-bite><path d="M-420-10H0v400h-420z"/>${[18, 74, 128, 184, 240, 296, 346].map((y, i) => `<circle cx="${i % 2 ? -4 : 4}" cy="${y}" r="33"/>`).join("")}</g></mask></defs>
      <g transform="translate(121 58) scale(.37)"><g class="come"><g data-shop><g class="nudge"><g mask="url(#${u}m)">${SHOP}</g></g></g></g></g>
      <g class="gulp"><g transform="translate(-14 28) scale(.66)">
        <path class="maw" d="M48 184 206 126q22 58 0 112Z" fill="#7a0f1d"/><path class="maw" d="M110 190q50-20 92 4 0 26-24 34-40 4-68-38Z" fill="#f2637a"/>
        <g class="jaw dn"><image href="${LM}" width="248" height="238" clip-path="url(#${u}dn)"/><path class="maw" d="M118 185l11-15 11 15 11-15 11 15 11-15 11 15Z" fill="#fff"/></g>
        <g class="jaw up"><image href="${LM}" width="248" height="238" clip-path="url(#${u}up)"/><path class="maw" d="M112 183l11 16 11-16 11 16 11-16 11 16 11-16 11 16 10-16Z" fill="#fff"/>${eyes(88, 130, 78, 17)}</g>
      </g></g>
      ${[0, 1, 2, 3, 4, 5].map((i) => `<circle class="crumb" cx="128" cy="150" r="${3 + (i % 3)}" fill="${["#2a8cf0", "#8fd0ff", "#5fd08a"][i % 3]}" style="--x:${[34, 14, -8, 46, 24, 2][i]}px;--y:${[-46, -60, -40, -22, -34, -66][i]}px"/>`).join("")}`),
    // Setiap mulut menutup = satu gigitan. Setelah habis, toko berikutnya datang.
    start(el) {
      const shop = el.querySelector("[data-shop]"), bite = el.querySelector("[data-bite]"), eaten = [0, 0.27, 0.6, 1.1];
      let n = 0;
      const put = () => { const x = eaten[n] * 330; shop.setAttribute("transform", `translate(${-x} 0)`); bite.setAttribute("transform", `translate(${n ? x : -60} 0)`); el.querySelector(".scene").classList.toggle("empty", n === 3); };
      put();
      el.querySelector(".jaw.up").addEventListener("animationiteration", () => {
        n = (n + 1) % 4; put();
        if (!n) { const c = el.querySelector(".come"); c.classList.remove("in"); c.getBoundingClientRect(); c.classList.add("in"); }
      });
    },
    set() {},
  };

  // LM: logo di podium juara. Isi podium mengikuti persentase.
  const lm = {
    label: "Le Minerale juara. Ketuk untuk merayakan",
    html: (u) => svg("s-juara", `<g class="rays">${Array.from({ length: 12 }, (_, i) => `<path d="M130 84 118-60h24Z" transform="rotate(${i * 30} 130 84)"/>`).join("")}</g>
      ${[0, 1].map((s) => `<g transform="${s ? "translate(260 0) scale(-1 1)" : ""}"><g class="laurel">${[[40, 128, 30], [28, 106, 8], [26, 82, -12], [34, 58, -32], [50, 38, -52]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="7" ry="14" transform="rotate(${r} ${x} ${y})"/>`).join("")}</g></g>`).join("")}
      <clipPath id="${u}p"><rect x="50" y="148" width="160" height="42" rx="9"/></clipPath>
      <g clip-path="url(#${u}p)"><path d="M50 148h160v42H50z" fill="var(--glass)"/><rect data-fill x="50" y="148" width="0" height="42" fill="var(--liquid)"/><path d="M50 148h160v8H50z" fill="#fff" opacity=".35"/></g>
      <text x="130" y="178" text-anchor="middle" class="s-text">JUARA 1</text>
      <g class="hop"><image href="${LM}" x="55" y="20" width="136" height="131"/><g class="crown"><path d="M84 24 78-4l16 11L107-13l13 20 16-11-6 28Z" fill="#ffd43b" stroke="#b87900" stroke-width="3" stroke-linejoin="round"/><circle cx="107" cy="14" r="4" fill="#e5383b"/><circle cx="92" cy="15" r="3" fill="#2b8a3e"/><circle cx="122" cy="15" r="3" fill="#2b8a3e"/></g></g>
      ${Array.from({ length: 16 }, (_, i) => `<rect class="conf" x="${8 + ((i * 47) % 244)}" y="-14" width="7" height="11" rx="2" fill="${["#ffd43b", "#ff6b6b", "#63e6be", "#fff"][i % 4]}" style="animation-delay:${-i * 0.41}s"/>`).join("")}`),
    set(el, k) { el.querySelector("[data-fill]").setAttribute("width", 160 * k); },
  };

  // Beruang: lesu. Makin banyak outlet didatangi, makin berat kelopak matanya.
  const F = "#8a5a33", D = "#6d4425", C = "#e8c79a";
  const beruang = {
    label: "Beruang lesu. Ketuk untuk membangunkan",
    html: (u) => svg("s-lesu", `<ellipse cx="124" cy="178" rx="92" ry="9" fill="#000" opacity=".16"/>
      <g class="can"><path d="M212 160l34-8 6 24-34 8Z" fill="#fff" stroke="#3b1f0c" stroke-width="3" stroke-linejoin="round"/><path d="M222 158l8-2 6 24-8 2Z" fill="var(--glass)"/><path d="M210 184q-20 2-24-4 10-6 26-6Z" fill="#fff"/></g>
      <g class="breath"><path d="M70 176q-12-78 54-82 66 4 54 82Z" fill="${F}"/><path d="M94 176q-6-50 30-54 36 4 30 54Z" fill="${C}"/></g>
      <path d="M78 122q-26 18-24 48 12 10 20-2 0-20 16-34Z" fill="${D}"/><path d="M170 122q26 18 24 48-12 10-20-2 0-20-16-34Z" fill="${D}"/>
      ${[84, 164].map((x) => `<g><ellipse cx="${x}" cy="172" rx="22" ry="15" fill="${F}"/><ellipse cx="${x}" cy="174" rx="11" ry="8" fill="${C}"/></g>`).join("")}
      <g class="droop"><circle cx="84" cy="36" r="16" fill="${F}"/><circle cx="84" cy="36" r="8" fill="${C}"/><circle cx="164" cy="36" r="16" fill="${F}"/><circle cx="164" cy="36" r="8" fill="${C}"/>
        <path d="M66 74q0-52 58-52t58 52-58 48-58-48Z" fill="${F}"/><ellipse cx="124" cy="92" rx="30" ry="22" fill="${C}"/><ellipse cx="124" cy="82" rx="10" ry="7" fill="#3b1f0c"/>
        <path class="sad" d="M110 104q14-11 28 0" fill="none" stroke="#3b1f0c" stroke-width="4" stroke-linecap="round"/><ellipse class="oh" cx="124" cy="102" rx="6" ry="8" fill="#3b1f0c"/>
        ${[98, 150].map((x, i) => `<clipPath id="${u}e${i}"><circle cx="${x}" cy="66" r="12"/></clipPath><circle cx="${x}" cy="66" r="12" fill="#fff"/><circle cx="${x}" cy="70" r="6" fill="#3b1f0c"/><g clip-path="url(#${u}e${i})"><path class="lid" data-lid d="M${x - 14} 40h28v27q-14 5-28 0Z" fill="${D}"/></g>
          <path d="M${x - 11} 82q11 6 22 0" fill="none" stroke="${D}" stroke-width="3" stroke-linecap="round"/><path class="brow" d="${i ? "M140 44l20 8" : "M108 44l-20 8"}" stroke="#3b1f0c" stroke-width="4" stroke-linecap="round"/>`).join("")}
        <path class="sweat" d="M176 40q10 14 0 18-10-4 0-18Z" fill="#7cc8f5"/></g>
      ${[[184, 46, 15], [202, 28, 20], [224, 8, 26]].map(([x, y, s], i) => `<text class="zz" x="${x}" y="${y}" font-size="${s}" style="animation-delay:${i * 0.5}s">z</text>`).join("")}
      <text class="hey" x="206" y="44" font-size="44">!</text>`),
    set(el, k) { el.querySelectorAll("[data-lid]").forEach((l) => l.setAttribute("transform", `translate(0 ${Math.round(k * 9)})`)); },
  };
  return { ahs, lm, beruang };
})();
