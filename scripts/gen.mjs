// Gera os painéis SVG do README. Parente do portfólio (coluna escura, a mesma faixa de pixels), mas
// com cara própria: um redemoinho de LED ao lado do "Sobre mim", links com anéis de LED saindo da
// seta, a stack numa tabela por área e o "Tocando agora" com a capa do disco e um espectro de LED.
//
// Ordem (larguras em 1000): topo com sobre mim e redemoinho 100 · três links de 33 · stack 62 +
// tocando agora 38 · rodapé 100. Quem eu sou, onde me achar, o que eu uso, o que estou ouvindo.
// Tudo baixo e lado a lado, para o README inteiro caber na primeira tela do perfil, sem rolar.
//
// Todo o texto vira contorno (scripts/glyphs-*.json, gerados por build-glyphs.mjs), então o README
// renderiza igual em qualquer máquina. A capa vai embutida (data URI): o GitHub não deixa um SVG
// dentro de <img> carregar arquivo de fora.
//
//   node scripts/gen.mjs [pasta_de_saida]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = process.argv[2] || path.join(HERE, "..", "assets");
fs.mkdirSync(OUT, { recursive: true });

// As cores do portfólio (tema escuro) e o "papel" do gráfico de git.
const C = {
  col: "#0b0b0e",
  border: "#26262c",
  rule: "#1d1d22",
  line: "#2a2a31",
  strong: "#3a3a42",
  text: "#f4f4f1",
  dim: "#a1a19b",
  mute: "#86867f",
  chip: "#15151a",
  paper: "#f2f2f0",
  ink: "#0b0b0b",
  edge: "#d6d6d2",
};
const PAD = 44; // margem interna
const EASE = "cubic-bezier(.16,1,.3,1)";
const r = (v) => (Math.round(v * 10) / 10).toString();
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

// ---------- texto em contorno ----------
class Font {
  constructor(name) {
    const d = JSON.parse(fs.readFileSync(path.join(HERE, `glyphs-${name}.json`), "utf8"));
    Object.assign(this, { name, upm: d.upm, g: d.glyphs });
  }
  glyph(c) {
    const g = this.g[c];
    if (!g) throw new Error(`sem glifo para "${c}" em ${this.name}`);
    return g;
  }
  width(s, size) {
    return ([...s].reduce((a, c) => a + this.glyph(c).adv, 0) * size) / this.upm;
  }
  // y é a linha de base
  text(ctx, s, x, y, size, { fill = C.text, anchor = "start" } = {}) {
    const k = size / this.upm;
    if (anchor === "end") x -= this.width(s, size);
    if (anchor === "middle") x -= this.width(s, size) / 2;
    let cx = 0;
    let uses = "";
    for (const c of s) {
      const g = this.glyph(c);
      if (g.d) {
        const id = `${this.name}-${c.codePointAt(0).toString(16)}`;
        ctx.set(id, g.d);
        uses += `<use href="#${id}" x="${r(cx)}"/>`;
      }
      cx += g.adv;
    }
    return `<g fill="${fill}" transform="translate(${r(x)} ${r(y)}) scale(${k.toFixed(5)} ${(-k).toFixed(5)})">${uses}</g>`;
  }
}
const SANS = new Font("sans");
const BOLD = new Font("bold");
const MONO = new Font("mono");
const SERIF = new Font("serif");
const HAND = new Font("hand");

/**
 * Parágrafo com quebra de linha automática. `{Nome}` no texto sai na cor principal (como as
 * tecnologias citadas no "Sobre mim" do portfólio). Devolve o SVG e a altura ocupada.
 */
function para(ctx, text, x, y, size, maxW, { font = SANS, fill = C.dim, hi = C.text, lh = 1.6 } = {}) {
  const words = [];
  for (const [i, part] of text.split(/\{([^}]+)\}/).entries()) {
    for (const w of part.split(/(\s+)/)) if (w) words.push({ w, hi: i % 2 === 1 });
  }
  const space = (w) => /^\s+$/.test(w);
  const lines = [[]];
  let lineW = 0;
  for (const word of words) {
    const ww = font.width(word.w, size);
    if (space(word.w)) {
      if (lines.at(-1).length) {
        lines.at(-1).push(word);
        lineW += ww;
      }
      continue;
    }
    // Pontuação nunca começa uma linha: fica grudada na palavra de antes.
    const glued = /^[,.;:!?)]/.test(word.w);
    if (lineW + ww > maxW && lines.at(-1).length && !glued) {
      while (lines.at(-1).length && space(lines.at(-1).at(-1).w)) lines.at(-1).pop();
      lines.push([]);
      lineW = 0;
    }
    lines.at(-1).push(word);
    lineW += ww;
  }
  let svg = "", endX = x;
  lines.forEach((line, li) => {
    let cx = x;
    const by = y + li * size * lh;
    for (const word of line) {
      if (!space(word.w)) svg += font.text(ctx, word.w, cx, by, size, { fill: word.hi ? hi : fill });
      cx += font.width(word.w, size);
    }
    endX = cx;
  });
  return { svg, height: lines.length * size * lh, endX, endY: y + (lines.length - 1) * size * lh };
}

// ---------- ícones (os mesmos do portfólio: Lucide nos títulos, simple-icons nas ferramentas) ----------
const ICONS = JSON.parse(fs.readFileSync(path.join(HERE, "icons.json"), "utf8"));
function lucide(name, x, y, size, color = C.text, sw = 1.6) {
  const k = size / 24;
  const nodes = ICONS.lucide[name]
    .map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).map(([a, v]) => `${a}="${v}"`).join(" ")}/>`)
    .join("");
  return `<g transform="translate(${r(x)} ${r(y)}) scale(${k})" fill="none" stroke="${color}" stroke-width="${r(sw / k)}" stroke-linecap="round" stroke-linejoin="round">${nodes}</g>`;
}
function brand(name, x, y, size, color = C.dim) {
  return `<path transform="translate(${r(x)} ${r(y)}) scale(${size / 24})" fill="${color}" d="${ICONS.brands[name]}"/>`;
}

// ---------- peças comuns ----------
/** O painel: a "coluna" escura do portfólio, com a borda fina. */
const panel = (w, h, fill = C.col, stroke = C.border) =>
  `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>`;
const clipPanel = (id, w, h) => `<clipPath id="${id}"><rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="8"/></clipPath>`;

/** Título de seção: ícone, nome e um dado curto à direita (como no portfólio). */
function head(ctx, w, y, icon, title, aside) {
  let s = lucide(icon, PAD, y - 21, 25) + BOLD.text(ctx, title, PAD + 38, y, 25);
  if (aside) s += SANS.text(ctx, aside, w - PAD, y - 2, 15, { fill: C.mute, anchor: "end" });
  return s;
}

// Entrada: cada bloco sobe e aparece uma vez; sem animação, o estado final é o de base.
const IN = `
    .in { animation: in .9s ${EASE} backwards; }
    @keyframes in { from { opacity: 0; transform: translateY(12px); } }`;
const delay = (s) => `style="animation-delay:${s}s"`;

// Pixels que piscam (a faixa do topo e os brilhinhos dos cantos).
const TWINKLE = `
    .t1 { animation: tw 3.2s ease-in-out infinite; }
    .t2 { animation: tw 4.1s ease-in-out .7s infinite; }
    .t3 { animation: tw 2.6s ease-in-out 1.3s infinite; }
    .t4 { animation: tw 5s ease-in-out 2s infinite; }
    @keyframes tw { 50% { opacity: .2; } }`;

function write(name, w, h, { label, body, style = "", defs = "", ctx }) {
  const glyphs = [...ctx].map(([id, d]) => `<path id="${id}" d="${d}"/>`).join("");
  const out = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">
  <defs>${glyphs}${defs}</defs>
  <style>${style}
    @media (prefers-reduced-motion: reduce) { * { animation: none !important; } }
  </style>
${body}
</svg>
`;
  fs.writeFileSync(path.join(OUT, `${name}.svg`), out);
  console.log(`${name}.svg  ${w}x${h}  ${(out.length / 1024).toFixed(1)} KB`);
}

const embed = (file, type) =>
  `data:image/${type};base64,${fs.readFileSync(path.join(HERE, file)).toString("base64")}`;

// ---------- aleatório determinístico (o mesmo desenho a cada geração) ----------
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

/**
 * A faixa de pixels: as mesmas contas do PixelDrip do portfólio (src/components/landing/PixelDrip.tsx),
 * congeladas num instante. Borda em onda com colunas que pingam fundo (a ponta delas acesa), nuvens
 * de densidade, pontilhado Bayer, meio-tom (o quadrado encolhe perto da ponta), tom contínuo entre
 * grafite e quase branco com manchas de luz, e a opacidade subindo com a densidade.
 *
 * O que no portfólio é animado vira CSS: faíscas acendendo de vez em quando, o reflexo diagonal, uma
 * mancha de luz passeando devagar e gotas pequenas caindo das colunas que pingam.
 *
 * `rows` é a altura da faixa em células (a do portfólio tem 250 px, células de 6 px); com `up` ela
 * sobe do pé do painel. A célula aqui tem 7 unidades: o README mostra o SVG de 1000 em ~850 px, então
 * na tela ela fica com os mesmos ~6 px do portfólio.
 */
function pixelStrip({ id, w, rows, up = false, seed = 0, height, drips = {} }) {
  const CELL = 7, DOT = 6; // o portfólio usa 6 e 5 px
  const cols = Math.ceil(w / CELL);
  const BG = [11, 11, 14]; // C.col
  const FROM = 52, TO = 214, GLOW = [244, 244, 241];
  const t = seed + 7.3; // o instante congelado (no portfólio, segundos desde que a página abriu)

  const hash = (n) => {
    const s = Math.sin(n * 127.1) * 43758.5453;
    return s - Math.floor(s);
  };
  const noise = (x) => {
    const i = Math.floor(x), f = x - i, k = (1 - Math.cos(f * Math.PI)) / 2;
    return hash(i) * (1 - k) + hash(i + 1) * k;
  };
  const noise2p = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const h = (a, b) => hash(a * 57.3 + b * 113.1);
    const top = h(i, j) * (1 - u) + h(i + 1, j) * u;
    const bottom = h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u;
    return top * (1 - v) + bottom * v;
  };

  // Pixels agrupados por tamanho, cor e classe: um <path> por grupo, em vez de um <rect> por pixel.
  const groups = new Map();
  const add = (x, y, size, rgb, cls = "") => {
    const off = (CELL - size) / 2;
    const row = up ? rows - 1 - y : y;
    const top = up ? height - rows * CELL : 0;
    const q = (c) => Math.max(0, Math.min(255, Math.round(c / 3) * 3));
    const hex = "#" + rgb.map((c) => q(c).toString(16).padStart(2, "0")).join("");
    const key = `${size}|${hex}|${cls}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(`M${r(x * CELL + off)} ${r(top + row * CELL + off)}h${size}v${size}h-${size}z`);
  };
  // A cor final já com a opacidade aplicada sobre o fundo do painel.
  const over = (rgb, a) => rgb.map((c, i) => BG[i] + (c - BG[i]) * Math.min(1, a));

  const sparks = [];
  const dripCols = [];
  for (let x = 0; x < cols; x++) {
    const wave = 0.5 + 0.15 * Math.sin(x * 0.045 + t * 0.35) + 0.12 * noise(x * 0.11 + t * 0.25) + 0.09 * noise(x * 0.37 - t * 0.6);
    const dripSeed = hash(x * 3.7 + seed);
    // `drips` força uma coluna a pingar (coluna → fundura), para tapar buraco onde o acaso não pingou nada.
    const drip = drips[x] ?? (dripSeed > 0.8 ? Math.max(0, Math.sin(t * (0.35 + dripSeed * 0.5) + x)) * 0.4 : 0);
    const d = Math.min(1, wave + drip) * rows;
    if (drip > 0.2) dripCols.push({ x, d });
    for (let y = 0; y < d; y++) {
      const v = 1 - (y / d) ** 2.2;
      const cloud = noise2p(x * 0.09 + t * 0.12, y * 0.17 - t * 0.08);
      const density = v * (0.5 + 0.75 * cloud);
      const flicker = 0.06 * Math.sin(t * 3 + x * 1.3 + y * 0.7);
      if (density * 1.15 + flicker < BAYER[((y & 3) << 2) | (x & 3)]) continue;
      const edge = 1 - v;
      const shine = noise2p(x * 0.045 - t * 0.07, y * 0.07 + 40);
      const mix = Math.min(1, Math.max(0, v * 0.45 + shine * 0.7 - 0.12)) ** 1.5;
      const lum = FROM + (TO - FROM) * mix;
      const base = drip > 0.12 && edge > 0.78 ? GLOW : [lum, lum, lum + 4];
      // Meio-tom: o quadrado encolhe perto da ponta (na escala da célula daqui).
      const size = Math.min(DOT, Math.max(1, Math.round(((1.5 + 3.5 * density) * CELL) / 6)));
      const alpha = 0.45 + 0.55 * Math.min(1, density * 1.6);
      // Alguns pixels piscam devagar, como o "flicker" do portfólio.
      const h = hash(x * 13.1 + y * 7.7 + seed);
      const cls = h > 0.9 ? `t${1 + Math.floor(((h - 0.9) / 0.1) * 4) % 4}` : "";
      add(x, y, size, over(base, alpha), cls);
      // Faísca: de vez em quando um pixel acende no branco por um instante.
      if (hash(x * 5.3 + y * 11.9 + seed + 1) > 0.992) sparks.push({ x, y });
    }
  }

  let paths = "";
  for (const [key, ds] of groups) {
    const [, hex, cls] = key.split("|");
    paths += `<path fill="${hex}"${cls ? ` class="${cls}"` : ""} d="${ds.join("")}"/>`;
  }
  const cellY = (row) => (up ? height - (row + 1) * CELL : row * CELL);
  const pick = rng(seed + 1000);
  let fx = "";
  sparks.forEach(({ x, y }) => {
    fx += `<rect class="sp" x="${r(x * CELL + 0.5)}" y="${r(cellY(y) + 0.5)}" width="${DOT}" height="${DOT}" fill="#f4f4f1" style="animation-delay:-${r(pick() * 6)}s"/>`;
  });
  // Gotas: um quadradinho de 3 cai da ponta das colunas que pingam e some.
  dripCols.forEach(({ x, d }) => {
    const y = Math.min(rows - 1, Math.floor(d));
    fx += `<rect class="drop" x="${r(x * CELL + 2)}" y="${r(cellY(y) + 2)}" width="3" height="3" fill="#f4f4f1" style="animation-delay:${r(pick() * 4)}s;animation-duration:${r(2.6 + pick() * 1.6)}s"/>`;
  });

  const band = rows * CELL;
  const bandTop = up ? height - band : 0;
  // Reflexo diagonal (x + 0,8·y no portfólio): uma faixa inclinada que atravessa e volta a cada 9 s.
  const skew = up ? 38.7 : -38.7;
  const svg = `<g id="${id}">${paths}</g>
  <g mask="url(#${id}-m)">
    <ellipse class="shine" cx="0" cy="${r(bandTop + band * 0.35)}" rx="260" ry="${r(band * 0.7)}" fill="url(#${id}-s)"/>
    <g transform="translate(0 ${bandTop}) skewX(${skew})"><rect class="glint" x="-200" y="0" width="70" height="${band}" fill="url(#${id}-g)"/></g>
  </g>
  ${fx}`;
  const defs = `<mask id="${id}-m"><use href="#${id}"/></mask>
  <linearGradient id="${id}-g" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".75"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
  <radialGradient id="${id}-s"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>`;
  const fall = up ? -46 : 46;
  const style = `${TWINKLE}
    .glint { animation: glint 9s linear 1s infinite; }
    @keyframes glint { 0% { transform: translateX(0); } 28%, 100% { transform: translateX(${w + 600}px); } }
    .shine { animation: shine 34s ease-in-out infinite alternate; }
    @keyframes shine { from { transform: translateX(${r(w * 0.1)}px); } to { transform: translateX(${r(w * 0.9)}px); } }
    .sp { opacity: 0; animation: sp 6s ease-in-out infinite; }
    @keyframes sp { 0%, 92%, 100% { opacity: 0; } 96% { opacity: 1; } }
    .drop { opacity: 0; animation-name: drop; animation-timing-function: cubic-bezier(.55,0,1,.6); animation-iteration-count: infinite; }
    @keyframes drop { 0% { opacity: 0; transform: translateY(0); } 8% { opacity: 1; } 70% { opacity: .5; } 100% { opacity: 0; transform: translateY(${fall}px); } }`;
  return { svg, defs, style };
}


// ======================================================================================
// Topo (100%): a faixa de pixels escorrendo com a estrela cadente, o "Sobre mim" à esquerda e, no
// fundo do painel à direita, o redemoinho de LED, solto e sem moldura, como um buraco negro puxando
// tudo. Um painel só, para o começo do README caber numa olhada.
// ======================================================================================

/**
 * Redemoinho: um disco de LED inclinado, como uma galáxia vista de lado, com os pixels cinza da
 * faixa do topo e três braços girando e puxando para o centro. Cada LED acende quando um braço passa
 * por ele (a fase dele no redemoinho vira o atraso da animação), e as voltas de dentro giram mais
 * rápido que as de fora, então os braços vão se enrolando. O miolo fica escuro, como um buraco; na
 * borda os LEDs encolhem (o mesmo meio-tom da faixa) e somem no fundo do painel.
 */
function spiral({ cx, cy, RX, RY, tilt, W, H, fade: [F0, F1] }) {
  const CELL = 7; // a mesma grade da faixa do topo, para os pixels das duas caírem nas mesmas casas
  const PHASES = 32, ARMS = 3, TWIST = 1.3;
  // Faixas de raio (0 = miolo, 7 = borda): o brilho máximo de cada LED e quanto a faixa leva para
  // dar a volta. Buraco escuro no meio, mais claro no anel do meio, apagando na borda.
  const BANDS = ["#3a3a42", "#8a8a8c", "#d4d4d0", "#eeeee9", "#d4d4d0", "#b4b4b0", "#8a8a8c", "#5e5e63"];
  const SPIN = (b) => r(2 + b * 0.45);
  const ca = Math.cos((tilt * Math.PI) / 180), sa = Math.sin((tilt * Math.PI) / 180);
  const ext = Math.max(RX, RY) + CELL;

  let leds = "";
  for (let y = Math.max(0, Math.floor((cy - ext) / CELL) * CELL); y + CELL <= Math.min(H - 2, cy + ext); y += CELL) {
    for (let x = Math.max(Math.ceil(F0 / CELL) * CELL, Math.floor((cx - ext) / CELL) * CELL); x + CELL <= Math.min(W - 2, cx + ext); x += CELL) {
      const dx = x + CELL / 2 - cx, dy = y + CELL / 2 - cy;
      // No plano do disco (desfazendo a inclinação e o achatamento).
      const u = (dx * ca + dy * sa) / RX, v = (-dx * sa + dy * ca) / RY;
      const q = Math.hypot(u, v); // 0 no centro, 1 na borda
      if (q > 1) continue;
      // Meio-tom: o LED encolhe perto da borda.
      const size = Math.max(2, Math.round(6 - 4 * Math.max(0, (q - 0.55) / 0.45)));
      const o = (CELL - size) / 2;
      if (x % CELL) throw new Error("grade desalinhada");
      const rect = (cls) => `<rect${cls ? ` class="${cls}"` : ""} x="${r(x + o)}" y="${r(y + o)}" width="${size}" height="${size}" rx="1"/>`;
      if (q < 0.05) {
        leds += rect(""); // o buraco: no miolo, só LEDs apagados
        continue;
      }
      const rho = q * (RX / CELL);
      let phase = (TWIST * Math.log(rho) - (ARMS * Math.atan2(v, u)) / (2 * Math.PI)) % 1;
      if (phase < 0) phase += 1;
      const p = Math.floor(phase * PHASES) % PHASES;
      const b = Math.min(BANDS.length - 1, Math.floor(q * BANDS.length));
      leds += rect(`p${p} b${b}`);
    }
  }

  let style = `
    /* O LED acende no tom da faixa dele quando o braço passa e vai apagando atrás; o atraso anda com
       a fase, então o redemoinho gira e puxa para o centro, mais rápido por dentro. */
    .v rect[class] { animation: arm var(--t) linear infinite; animation-delay: calc(var(--ph) * var(--t) * -1); }
    @keyframes arm { 0%, 10% { fill: var(--hi); } 26% { fill: var(--mid); } 44%, 100% { fill: #121216; } }`;
  for (let p = 0; p < PHASES; p++) style += `\n    .v .p${p} { --ph: ${r((((PHASES - p) % PHASES) / PHASES) * 1000) / 1000}; }`;
  BANDS.forEach((hi, b) => (style += `\n    .v .b${b} { --hi: ${hi}; --mid: ${b === 0 || b === BANDS.length - 1 ? "#1f1f24" : "#2e2e34"}; --t: ${SPIN(b)}s; }`));

  // Sem moldura: o disco vai apagando na borda até virar o fundo do painel (a máscara segue a elipse)
  // e, da direita para a esquerda, some quase todo antes de chegar atrás do texto.
  const k = RY / RX;
  const defs = `<radialGradient id="spf" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${RX}" gradientTransform="rotate(${tilt} ${cx} ${cy}) translate(${cx} ${cy}) scale(1 ${r(k * 1000) / 1000}) translate(${-cx} ${-cy})"><stop offset=".72" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
  <mask id="spm" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="url(#spf)"/></mask>
  <linearGradient id="spx" gradientUnits="userSpaceOnUse" x1="${F0}" x2="${F1}" y1="0" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".14"/><stop offset="1" stop-color="#fff"/></linearGradient>
  <mask id="spl" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="url(#spx)"/></mask>`;
  // Matéria caindo: grãos de pixel entram pelo meio do disco e descem em espiral até sumir no
  // miolo, girando no mesmo sentido dos braços. Cada um mora no plano do disco (a mesma inclinação e
  // o mesmo achatamento), então a queda acompanha a elipse.
  const pick = rng(4242);
  let dust = "";
  for (let i = 0; i < 16; i++) {
    const a = r(pick() * 360), r0 = r(RX * (0.42 + pick() * 0.24));
    dust += `<g transform="rotate(${a})"><g class="fall" style="animation-delay:-${r(pick() * 9)}s;animation-duration:${r(7 + pick() * 4)}s"><rect x="${r0}" y="-2" width="4" height="4" fill="#f4f4f1"/></g></g>`;
  }
  style += `
    .fall { opacity: 0; animation: fall 9s cubic-bezier(.5,0,.85,.55) infinite; }
    @keyframes fall { 0% { opacity: 0; transform: rotate(0deg) scale(1); } 12%, 78% { opacity: .85; } 100% { opacity: 0; transform: rotate(-420deg) scale(.05); } }`;
  const disk = `<g transform="translate(${cx} ${cy}) rotate(${tilt}) scale(1 ${r((RY / RX) * 1000) / 1000})">${dust}</g>`;
  const svg = `<g mask="url(#spl)"><g mask="url(#spm)"><g class="v" fill="#121216">${leds}</g>${disk}</g></g>`;
  return { svg, style, defs };
}

{
  const ctx = new Map();
  const W = 1000;
  const ROWS = 10, BAND = ROWS * 7; // a faixa de pixels: 70 de altura
  const LW = 724; // coluna do texto
  const TW = LW - PAD;

  // Título: "Oi, prazer! Me chamo Eduardo".
  const H = 342; // a altura que a bola precisa para caber inteira abaixo da faixa
  let y = BAND + 52;
  const HS = 45;
  const hi1 = "Oi, prazer! Me chamo ";
  if (SERIF.width(hi1 + "Eduardo", HS) > TW) throw new Error("o título não cabe na coluna");
  let body = `<g class="in" ${delay(0.1)}>${SERIF.text(ctx, hi1, PAD, y, HS, { fill: C.dim })}${SERIF.text(ctx, "Eduardo", PAD + SERIF.width(hi1, HS), y, HS)}</g>`;

  // Quem eu sou e o que fiz, num parágrafo só.
  y += 45;
  const intro = para(
    ctx,
    "Dev full stack de Florianópolis. Passei dois anos na {UDESC} criando e mantendo sistemas internos em {PHP} e {JavaScript}, do banco de dados até a tela.",
    PAD,
    y,
    18,
    TW,
    { lh: 1.6 },
  );
  if (intro.height > 18 * 1.6 * 2 + 1) throw new Error("o parágrafo passou de duas linhas");
  body += `<g class="in" ${delay(0.2)}>${intro.svg}</g>`;

  // Formação: uma lista curta, como num currículo. O período numa coluna em mono, o curso ao lado
  // e a escola mais apagada; do mais recente para o mais antigo.
  let edu = "";
  let ey = H - 88;
  const YC = 98; // largura da coluna do período
  for (const [when, name, where] of [
    ["agora", "Curso.dev", "Filipe Deschamps"],
    ["2024 – 2026", "Tecnólogo em Análise e Desenvolvimento de Sistemas", "SESI SENAI"],
    ["2022 – 2024", "Técnico em Desenvolvimento de Sistemas", "SESI SENAI"],
  ]) {
    edu += MONO.text(ctx, when, PAD, ey, 11.5, { fill: C.mute });
    edu += SANS.text(ctx, name, PAD + YC, ey, 14.5, { fill: C.dim });
    edu += SANS.text(ctx, `· ${where}`, PAD + YC + SANS.width(name + " ", 14.5), ey, 13.5, { fill: C.mute });
    ey += 25;
  }
  body += `<g class="in" ${delay(0.3)}>${edu}</g>`;

  // O redemoinho é o fundo da metade direita: enorme, cortado pelas bordas do painel, com a faixa
  // passando por cima.
  const SPIRAL = { cx: 790, cy: 172, RX: 380, RY: 225, tilt: -14 };
  const bh = spiral({ ...SPIRAL, W, H, fade: [620, 850] });

  const strip = pixelStrip({ id: "px", w: W, rows: ROWS, seed: 0, height: H, drips: { 50: 0.36 } });
  const star = [0, 1, 2, 3, 4, 5].map((i) => `<rect x="${-i * 8}" y="${-i * 4}" width="6" height="6" rx="1" fill="#fff" opacity="${r(1 - i * 0.17)}"/>`).join("");
  write("panel-intro", W, H, {
    label: "Sobre mim. Oi, prazer! Me chamo Eduardo, dev full stack de Florianópolis. Passei dois anos na UDESC criando e mantendo sistemas internos em PHP e JavaScript, do banco de dados até a tela. Formação: Tecnólogo em ADS (SESI SENAI, 2024 a 2026), Técnico em Desenvolvimento de Sistemas (SESI SENAI, 2022 a 2024), Curso.dev (em andamento).",
    body: `${panel(W, H)}
  <g clip-path="url(#hc)"><g class="in">${bh.svg}</g><g mask="url(#hdm)">${strip.svg}<g class="star">${star}</g></g></g>
  ${body}`,
    ctx,
    // A faixa fica inteira em cima do texto e some aos poucos ao entrar no contorno do redemoinho.
    defs:
      clipPanel("hc", W, H) +
      strip.defs +
      bh.defs +
      `<radialGradient id="hdg" gradientUnits="userSpaceOnUse" cx="${SPIRAL.cx}" cy="${SPIRAL.cy}" r="${SPIRAL.RX}" gradientTransform="rotate(${SPIRAL.tilt} ${SPIRAL.cx} ${SPIRAL.cy}) translate(${SPIRAL.cx} ${SPIRAL.cy}) scale(1 ${r(SPIRAL.RY / SPIRAL.RX)}) translate(${-SPIRAL.cx} ${-SPIRAL.cy})"><stop offset=".62" stop-color="#fff" stop-opacity="0"/><stop offset=".86" stop-color="#fff" stop-opacity=".55"/><stop offset="1.05" stop-color="#fff"/></radialGradient>
  <mask id="hdm" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="url(#hdg)"/></mask>`,
    style:
      IN +
      strip.style +
      bh.style +
      `
    /* Estrela cadente: atravessa a faixa do topo em diagonal de vez em quando. */
    .star { opacity: 0; animation: star 11s linear 2.5s infinite; }
    @keyframes star { 0% { opacity: 0; transform: translate(120px, 14px); } 1% { opacity: 1; } 9% { opacity: 1; } 12%, 100% { opacity: 0; transform: translate(${W - 140}px, ${BAND - 10}px); } }`,
  });
}

// ======================================================================================
// Links (3 × 33%, logo abaixo do "Sobre mim"): um cartão por link, com o ícone, o nome e o endereço.
// Da seta sai uma onda de LED (a mesma grade e o mesmo jeito de acender do redemoinho, em anéis indo
// para fora), só no canto, sumindo antes de chegar ao texto.
// ======================================================================================
function linkCard(name, { title, sub, icon, offset }) {
  const ctx = new Map();
  const W = 333, H = 90;
  const CELL = 8, SIZE = 6;
  const IS = 46, IX = 21, IY = (H - IS) / 2; // o quadrado do ícone
  const AX = W - 34, AY = 13; // a seta, no canto de cima
  const ocx = AX + 9, ocy = AY + 9; // o centro dos anéis
  const T = 3.6, WAVE = 30, PHASES = 24, RMAX = 100, RMASK = 80;
  const BANDS = ["#77777a", "#5e5e63", "#4a4a50", "#3a3a40", "#2e2e34", "#25252b"];

  let leds = "";
  for (let y = 10; y + SIZE <= H - 10; y += CELL) {
    for (let x = 10; x + SIZE <= W - 10; x += CELL) {
      const rho = Math.hypot(x + SIZE / 2 - ocx, y + SIZE / 2 - ocy);
      if (rho > RMAX) {
        leds += `<rect x="${x}" y="${y}" width="${SIZE}" height="${SIZE}" rx="1"/>`;
        continue;
      }
      const p = Math.floor(((rho / WAVE) % 1) * PHASES);
      const band = Math.min(BANDS.length - 1, Math.floor((rho / RMAX) * BANDS.length));
      leds += `<rect class="p${p} b${band}" x="${x}" y="${y}" width="${SIZE}" height="${SIZE}" rx="1"/>`;
    }
  }
  let style = `
    .v rect[class] { animation: ring ${T}s linear infinite; }
    @keyframes ring { 0%, 6% { fill: var(--hi); } 22% { fill: var(--mid); } 40%, 100% { fill: #131317; } }`;
  // Quanto mais longe da seta, mais tarde o LED acende: os anéis andam para fora.
  for (let p = 0; p < PHASES; p++) style += `
    .v rect.p${p} { animation-delay: -${r((((PHASES - p) / PHASES) * T + offset) % T)}s; }`;
  BANDS.forEach((hi, b) => (style += `\n    .b${b} { --hi: ${hi}; --mid: #1e1e23; }`));

  let body = `<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="8" fill="${C.col}" stroke="${C.border}" stroke-width="1.5"/>`;
  body += `<g mask="url(#fade)"><g class="v" fill="#131317">${leds}</g></g>`;
  body += `<rect x="${IX}" y="${IY}" width="${IS}" height="${IS}" rx="4" fill="${C.chip}" stroke="${C.line}" stroke-width="1.2"/>`;
  const IK = 20, IO = (IS - IK) / 2; // o ícone, centrado no quadrado
  body += icon.lucide ? lucide(icon.lucide, IX + IO, IY + IO, IK, C.text, 1.7) : brand(icon.brand, IX + IO, IY + IO, IK, C.text);
  body += lucide("arrow-up-right", AX, AY, 18, C.mute, 1.6);
  const tx = IX + IS + 16;
  body += BOLD.text(ctx, title, tx, H / 2 - 9, 21);
  sub.forEach((line, i) => (body += SANS.text(ctx, line, tx, H / 2 + 13 + i * 18, 14.5, { fill: C.mute })));

  // A máscara: o LED só aparece num anel em volta da seta (respiro colado nela, sumindo antes do texto).
  const defs = `<radialGradient id="fg" gradientUnits="userSpaceOnUse" cx="${ocx}" cy="${ocy}" r="${RMASK}"><stop offset=".3" stop-color="#000"/><stop offset=".42" stop-color="#fff"/><stop offset=".62" stop-color="#fff" stop-opacity=".7"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
  <mask id="fade" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="url(#fg)"/></mask>`;
  write(name, W, H, { label: `${title}: ${sub.join("")}`, body, ctx, style, defs });
}
linkCard("link-portfolio", { title: "Portfólio", sub: ["portfolio-xi-orcin-59", ".vercel.app"], icon: { lucide: "globe" }, offset: 0 });
linkCard("link-linkedin", { title: "LinkedIn", sub: ["in/eduardo-teixeira-", "virissimo"], icon: { brand: "linkedin" }, offset: 1.2 });
linkCard("link-email", { title: "E-mail", sub: ["eduardoteixeiravirissimo", "@gmail.com"], icon: { lucide: "mail" }, offset: 2.4 });

// ======================================================================================
// Stack (62%) e tocando agora (38%) lado a lado, com a mesma altura: assim o README inteiro cabe na
// primeira tela do perfil, sem rolar.
// ======================================================================================
const ROW_H = 290; // altura da linha stack + música
const STACK_W = 620, MUSIC_W = 380;

// ---------- Stack: uma linha por área, só os ícones (o nome de cada um vai no texto alternativo) ----------
{
  const ctx = new Map();
  const W = STACK_W, H = ROW_H, P = 26;
  const areas = [
    ["front-end", "monitor", [["JavaScript", "javascript"], ["TypeScript", "typescript"], ["HTML", "html"], ["CSS", "css"], ["React", "react"], ["Next.js", "nextjs"], ["Redux", "redux"], ["Tailwind", "tailwind"], ["Bootstrap", "bootstrap"], ["jQuery", "jquery"], ["Vite", "vite"]]],
    ["back-end", "server", [["Node.js", "nodejs"], ["Express", "express"], ["PHP", "php"], ["Java", "java"], ["Spring Boot", "springboot"]]],
    ["banco de dados", "database", [["SQL", "sql"], ["MySQL", "mysql"], ["PostgreSQL", "postgresql"], ["SQLite", "sqlite"], ["MongoDB", "mongodb"], ["Redis", "redis"], ["Firebase", "firebase"], ["Supabase", "supabase"], ["Prisma", "prisma"]]],
    // A AWS não tem ícone no simple-icons (a Amazon pediu para tirar): vai a nuvem do Lucide.
    ["ferramentas", "wrench", [["Git", "git"], ["GitLab", "gitlab"], ["npm", "npm"], ["Docker", "docker"], ["Linux", "linux"], ["Vercel", "vercel"], ["AWS", "lucide:cloud"], ["Postman", "postman"], ["Jest", "jest"], ["Figma", "figma"], ["Notion", "notion"], ["Trello", "trello"], ["Jira", "jira"]]],
  ];
  // Cada área numa faixa da mesma altura, com um fio entre elas; os ícones em quadradinhos.
  // Como só cabem os ícones, um destaque passeia por eles, um de cada vez, e o nome do que está
  // aceso aparece embaixo do nome da área (no README não dá para passar o mouse num ícone só).
  const BAND = (H - P * 2 + 12) / areas.length, TILE = 30, GAP = 3.3, CX0 = P + 138;
  const STEP = 1.6; // segundos que cada nome fica na tela
  let body = "", style = IN + `
    .nm { opacity: 0; animation-timing-function: linear; animation-iteration-count: infinite; }`;
  const counts = new Set();
  areas.forEach(([area, areaIcon, items], i) => {
    const top = P - 6 + i * BAND, mid = top + BAND / 2;
    const N = items.length, cycle = N * STEP, lag = i * 0.4;
    counts.add(N);
    let row = i ? `<path d="M${P} ${r(top)} H${W - P}" stroke="${C.rule}" stroke-width="1.2"/>` : "";
    row += lucide(areaIcon, P, mid - 18, 16, C.mute, 1.6);
    row += SANS.text(ctx, area, P + 22, mid - 6, 15, { fill: C.dim });
    const anim = (j) => `style="animation-name:s${N};animation-duration:${r(cycle)}s;animation-delay:${r(lag + j * STEP - cycle)}s"`;
    items.forEach(([name], j) => {
      row += `<g class="nm" ${anim(j)}>${SANS.text(ctx, name, P + 22, mid + 15, 14.5, { fill: C.text })}</g>`;
    });
    items.forEach(([name, icon], j) => {
      const x = CX0 + j * (TILE + GAP), y = mid - TILE / 2;
      row += `<g class="in" ${delay(0.15 + i * 0.1 + j * 0.03)}>`;
      row += `<rect x="${r(x)}" y="${r(y)}" width="${TILE}" height="${TILE}" rx="4" fill="url(#chip)" stroke="${C.line}" stroke-width="1.1"/>`;
      const k = 16, o = (TILE - k) / 2;
      row += icon.startsWith("lucide:") ? lucide(icon.slice(7), x + o, y + o, k, C.text, 1.8) : brand(icon, x + o, y + o, k, C.text);
      row += `<rect class="nm" ${anim(j)} x="${r(x + 0.6)}" y="${r(y + 0.6)}" width="${TILE - 1.2}" height="${TILE - 1.2}" rx="3.5" fill="#fff" fill-opacity=".07" stroke="${C.text}" stroke-width="1.3"/>`;
      row += "</g>";
    });
    body += `<g class="in" ${delay(0.1 + i * 0.1)}>${row}</g>`;
  });
  // Um keyframe por tamanho de área: aceso na fatia 1/N do ciclo, com um fade curto nas pontas.
  for (const N of counts) {
    const s = 100 / N, f = s * 0.1;
    style += `
    @keyframes s${N} { 0% { opacity: 0; } ${r(f)}%, ${r(s - f)}% { opacity: 1; } ${r(s)}%, 100% { opacity: 0; } }`;
  }
  const label = areas.map(([area, , items]) => `${area[0].toUpperCase() + area.slice(1)}: ${items.map(([n]) => n).join(", ")}.`).join(" ");

  write("panel-stack", W, H, {
    label: `Stack. ${label}`,
    body: panel(W, H) + body,
    ctx,
    defs: `<linearGradient id="chip" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a1a20"/><stop offset="1" stop-color="#111115"/></linearGradient>`,
    style,
  });
}

// ---------- Tocando agora: a capa, o nome da música em itálico (como o "Oi!"), uma barra de
// progresso de LED com o tempo contando e, embaixo, um analisador de espectro de LED. ----------
{
  const ctx = new Map();
  const W = MUSIC_W, H = ROW_H, P = 24;
  const SONG = { title: "Sour Girl", artist: "Stone Temple Pilots", album: "No. 4 · 1999", len: 256, at: 72 }; // 4:16, começa em 1:12
  const mmss = (t) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;

  const CS = 124, CX = P, CY = P; // a capa
  const capa = `<clipPath id="capa"><rect x="${CX}" y="${CY}" width="${CS}" height="${CS}" rx="4"/></clipPath>
  <image href="${embed("capa.jpg", "jpeg")}" x="${CX}" y="${CY}" width="${CS}" height="${CS}" preserveAspectRatio="xMidYMid slice" clip-path="url(#capa)"/>
  <rect x="${CX + 0.6}" y="${CY + 0.6}" width="${CS - 1.2}" height="${CS - 1.2}" rx="3.5" fill="none" stroke="${C.line}" stroke-width="1.2"/>`;

  // ---- título, artista, disco ----
  const TX = CX + CS + 18;
  let info = SERIF.text(ctx, SONG.title, TX, CY + 33, 35);
  info += SANS.text(ctx, SONG.artist, TX, CY + 59, 16, { fill: C.dim });
  info += MONO.text(ctx, SONG.album, TX, CY + 79, 12, { fill: C.mute });

  // ---- progresso: uma fileira de LEDs acesa até o ponto da música, andando junto com ela ----
  const PBX = TX, PBW = W - P - TX, PBY = CY + 98, PB = 5, PBP = 7;
  const NPB = Math.floor((PBW + PBP - PB) / PBP);
  const pbw = NPB * PBP - (PBP - PB);
  let prog = `<rect x="${PBX}" y="${PBY}" width="${pbw}" height="${PB}" fill="url(#pg)"/>`;
  prog += `<rect class="pcv" x="${PBX}" y="${PBY}" width="${pbw}" height="${PB}" fill="#18181d"/>`;
  for (let i = 1; i < NPB; i++) prog += `<rect x="${PBX + i * PBP - (PBP - PB)}" y="${PBY}" width="${PBP - PB}" height="${PB}" fill="${C.col}"/>`;
  // m:ss contando: cada dígito é uma fita vertical que sobe um número por vez, numa janelinha.
  const ty = CY + CS, size = 12, adv = MONO.width("0", size), step = 14;
  const tape = (cls, digits, cx) =>
    `<g clip-path="url(#clk)"><g class="${cls}">${digits.map((d, i) => MONO.text(ctx, String(d), cx, ty + i * step, size, { fill: C.mute })).join("")}</g></g>`;
  prog += `<clipPath id="clk"><rect x="${PBX - 1}" y="${ty - 11.5}" width="${r(adv * 4 + 2)}" height="14"/></clipPath>`;
  prog += tape("dm", [0, 1, 2, 3, 4], PBX) + MONO.text(ctx, ":", PBX + adv, ty, size, { fill: C.mute });
  prog += tape("dt", [0, 1, 2, 3, 4, 5], PBX + adv * 2) + tape("du", [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], PBX + adv * 3);
  prog += MONO.text(ctx, mmss(SONG.len), PBX + pbw, ty, size, { fill: C.mute, anchor: "end" });

  // ---- o espectro ----
  // Cada barra é a escala inteira já acesa (o degradê vai do cinza escuro embaixo ao branco no topo,
  // na altura absoluta, como num VU) e uma "tampa" apagada por cima que encolhe e cresce; uma grade
  // fixa da cor do painel recorta tudo em segmentos. O pico de cada barra segura um instante e desce
  // de segmento em segmento.
  const GX = P, GW = W - P * 2;
  const SEG = 6, SEGH = 4;
  const base = H - P - 24;
  const NSEG = Math.floor((base - (CY + CS + 18)) / SEG);
  const top = base - NSEG * SEG;
  const BARS = 22, BARW = 11;
  const gap = (GW - BARS * BARW) / (BARS - 1);
  const barX = (b) => GX + b * (BARW + gap);
  // A música: batidas a cada BEAT segundos; o bumbo pesa nos graves, o chimbal nos agudos.
  const BEAT = 0.4, HITS = 12, LOOP = BEAT * HITS;
  const rand = rng(1971);
  const pct = (t) => `${r((t / LOOP) * 1000) / 10}%`;
  let bars = "", grid = "", peaks = "", anim = "";
  for (let b = 0; b < BARS; b++) {
    const f = b / (BARS - 1); // 0 = grave, 1 = agudo
    const env = 0.95 - 0.5 * f ** 1.3 + 0.12 * Math.exp(-(((f - 0.35) / 0.15) ** 2));
    const L = [], F = [];
    for (let i = 0; i < HITS; i++) {
      const kick = i % 4 === 0 ? 1 : i % 4 === 2 ? 0.8 : 0.45;
      const hat = i % 2 ? 1 : 0.6;
      const accent = (1 - f) * kick + f * hat;
      const lv = env * (0.45 + 0.55 * accent) * (0.78 + 0.3 * rand());
      L.push(Math.max(3, Math.min(NSEG, Math.round(lv * NSEG))));
      F.push(Math.max(1, Math.round(L.at(-1) * (0.38 + 0.14 * rand()))));
    }
    // Tampa: sobe rápido na batida e desce um segmento por vez até o piso.
    const cover = (n) => `transform:scaleY(${r(((NSEG - n) / NSEG) * 1000) / 1000})`;
    let kf = `0%{${cover(F[HITS - 1])}}`;
    for (let i = 0; i < HITS; i++) {
      const t = i * BEAT;
      if (i) kf += `${pct(t)}{${cover(F[i - 1])}}`;
      kf += `${pct(t + 0.05)}{${cover(L[i])};animation-timing-function:steps(${L[i] - F[i]},end)}`;
    }
    kf += `100%{${cover(F[HITS - 1])}}`;
    // Pico: vai ao topo da batida, segura e cai DROP segmentos até a próxima. Roda a volta até
    // repetir igual, para o 0% e o 100% baterem.
    const DROP = 2;
    let Q = L[HITS - 1], Pk = [];
    for (let pass = 0; pass < 20; pass++) {
      let q = Q;
      Pk = [];
      for (let i = 0; i < HITS; i++) {
        Pk.push(Math.max(L[i], q - 1));
        q = Math.max(1, Pk[i] - DROP);
      }
      if (q === Q) break;
      Q = q;
    }
    const peak = (n) => `transform:translateY(${-(n - 1) * SEG}px)`;
    let pk = `0%{${peak(Q)}}`;
    for (let i = 0; i < HITS; i++) {
      const t = i * BEAT;
      if (i) pk += `${pct(t)}{${peak(Math.max(1, Pk[i - 1] - DROP))}}`;
      pk += `${pct(t + 0.05)}{${peak(Pk[i])}}`;
      const drop = Pk[i] - Math.max(1, Pk[i] - DROP);
      pk += `${pct(t + 0.25)}{${peak(Pk[i])}${drop ? `;animation-timing-function:steps(${drop},end)` : ""}}`;
    }
    pk += `100%{${peak(Q)}}`;
    anim += `
    .c${b} { animation-name: c${b}; } @keyframes c${b} {${kf}}
    .k${b} { animation-name: k${b}; } @keyframes k${b} {${pk}}`;

    const x = r(barX(b));
    bars += `<rect x="${x}" y="${top}" width="${BARW}" height="${NSEG * SEG}" fill="url(#lv)"/>`;
    bars += `<rect class="cv c${b}" x="${x}" y="${top}" width="${BARW}" height="${NSEG * SEG}" fill="#18181d"/>`;
    peaks += `<rect class="pk k${b}" x="${x}" y="${base - SEGH}" width="${BARW}" height="${SEGH}" fill="${C.text}"/>`;
  }
  for (let k = 0; k < NSEG; k++) grid += `<rect x="${GX}" y="${base - (k + 1) * SEG}" width="${GW}" height="${SEG - SEGH}"/>`;
  // O eixo de frequência embaixo (as marcas caem no meio das barras).
  let axis = `<path d="M${GX} ${base + 5.5} H${GX + GW}" stroke="${C.line}" stroke-width="1"/>`;
  for (const [b, label] of [[0, "60"], [6, "250"], [11, "1k"], [16, "4k"], [21, "16k"]]) {
    const cx = barX(b) + BARW / 2;
    axis += `<path d="M${r(cx)} ${base + 5.5} V${base + 9}" stroke="${C.strong}" stroke-width="1"/>`;
    axis += MONO.text(ctx, label, cx, base + 23, 11, { fill: C.mute, anchor: "middle" });
  }

  const body = `${panel(W, H)}
  <g class="in" ${delay(0.1)}>${capa}</g>
  <g class="in" ${delay(0.2)}>${info}${prog}</g>
  <g class="in" ${delay(0.3)}>${bars}<g fill="${C.col}">${grid}</g>${peaks}${axis}</g>`;
  const style = `${IN}
    .cv { transform-box: fill-box; transform-origin: center top; animation: ${LOOP}s linear infinite; }
    .pk { animation: ${LOOP}s linear infinite; }${anim}
    .pcv { transform-box: fill-box; transform-origin: right center; animation: pcv ${SONG.len}s linear -${SONG.at}s infinite; }
    @keyframes pcv { from { transform: scaleX(1); } to { transform: scaleX(0); } }
    .du { animation: du 10s steps(10, end) -${SONG.at % 10}s infinite; }
    @keyframes du { from { transform: translateY(0); } to { transform: translateY(-${step * 10}px); } }
    .dt { animation: dt 60s steps(6, end) -${SONG.at % 60}s infinite; }
    @keyframes dt { from { transform: translateY(0); } to { transform: translateY(-${step * 6}px); } }
    .dm { animation: dm ${SONG.len}s step-end -${SONG.at}s infinite; }
    @keyframes dm { ${[0, 1, 2, 3, 4].map((m) => `${r(((m * 60) / SONG.len) * 100)}% { transform: translateY(-${m * step}px); }`).join(" ")} 100% { transform: translateY(-${4 * step}px); } }`;
  write("panel-music", W, H, {
    label: `Tocando agora: ${SONG.title}, de ${SONG.artist} (${SONG.album.replace(" · ", ", ")}).`,
    body,
    ctx,
    defs:
      `<linearGradient id="pg" gradientUnits="userSpaceOnUse" x1="${PBX}" x2="${PBX + pbw}" y1="0" y2="0"><stop offset="0" stop-color="#4a4a50"/><stop offset="1" stop-color="${C.text}"/></linearGradient>` +
      `<linearGradient id="lv" gradientUnits="userSpaceOnUse" x1="0" y1="${base}" x2="0" y2="${top}"><stop offset="0" stop-color="#4a4a50"/><stop offset=".55" stop-color="#9a9a98"/><stop offset="1" stop-color="${C.text}"/></linearGradient>`,
    style,
  });
}

// ======================================================================================
// Rodapé (100%, fino): o © e o nome em letra de mão, e os pixels subindo do fundo, fechando o
// README como a faixa do topo abre.
// ======================================================================================
{
  const ctx = new Map();
  const W = 1000, H = 90;
  const strip = pixelStrip({ id: "pf", w: W, rows: 6, up: true, seed: 400, height: H });
  const SY = 47, sx = PAD + 22;
  let body = `${panel(W, H)}<g clip-path="url(#fc)">${strip.svg}</g>`;
  body += SANS.text(ctx, "©", PAD, SY - 4, 15, { fill: C.mute });
  // A assinatura aparece da esquerda para a direita quando a página abre, como se fosse escrita na hora.
  const sw = HAND.width("Eduardo Viríssimo", 30);
  body += `<clipPath id="ink"><rect class="ink" x="${sx - 4}" y="${SY - 40}" width="${r(sw + 12)}" height="56"/></clipPath>`;
  body += `<g clip-path="url(#ink)"><g transform="rotate(-3 ${sx} ${SY - 10})">${HAND.text(ctx, "Eduardo Viríssimo", sx, SY, 30, { fill: C.dim })}</g></g>`;
  write("panel-footer", W, H, {
    label: "© Eduardo Viríssimo.",
    body,
    ctx,
    defs: clipPanel("fc", W, H) + strip.defs,
    style:
      strip.style +
      `
    .ink { transform-box: fill-box; transform-origin: left center; animation: ink 2.6s cubic-bezier(.45,.05,.35,1) .8s backwards; }
    @keyframes ink { from { transform: scaleX(0); } }`,
  });
}
