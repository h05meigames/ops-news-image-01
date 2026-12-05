// ops-news-image-01 — "The Sunday World", Sunday 6 December 2026.
// Pure Node (no dependencies). Renders one 1024x1024 PNG newspaper front
// page to $MAKEFUN_OUTPUT_DIR/entry.png (or /output/entry.png). News is embedded below (researched 6 Dec 2026
// from live reporting; each story names its source and its true date).
// Deterministic: no clock, no randomness, no network.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = dirname(fileURLToPath(import.meta.url));
const FONTS: Record<string, any> = JSON.parse(
  readFileSync(join(ROOT, "tools", "fonts.json"), "utf8"),
);

const W = 1024;
const H = 1024;
const PAPER: RGB = [248, 244, 236];
const INK: RGB = [25, 23, 19];
const RED: RGB = [158, 27, 27];
const BLUE: RGB = [30, 58, 95];
const MUTED: RGB = [107, 98, 87];
const RULE: RGB = [25, 23, 19];

type RGB = [number, number, number];

const px = new Uint8Array(W * H * 3);
function fill(c: RGB): void {
  for (let i = 0; i < W * H; i++) {
    px[i * 3] = c[0]; px[i * 3 + 1] = c[1]; px[i * 3 + 2] = c[2];
  }
}
function set(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2];
}
function rect(x: number, y: number, w: number, h: number, c: RGB): void {
  for (let yy = y; yy < y + h; yy++)
    for (let xx = x; xx < x + w; xx++) set(xx, yy, c);
}
function hline(x: number, y: number, w: number, c: RGB, t = 1): void {
  rect(x, y, w, t, c);
}
function vline(x: number, y: number, h: number, c: RGB, t = 1): void {
  rect(x, y, t, h, c);
}
function line(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
  const dx = x1 - x0, dy = y1 - y0;
  const n = Math.max(Math.abs(dx), Math.abs(dy));
  for (let i = 0; i <= n; i++) set(Math.round(x0 + (dx * i) / n), Math.round(y0 + (dy * i) / n), c);
}
function circle(cx: number, cy: number, r: number, c: RGB): void {
  for (let y = -r; y <= r; y++)
    for (let x = -r; x <= r; x++)
      if (x * x + y * y <= r * r) set(cx + x, cy + y, c);
}
function tri(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: RGB): void {
  const minX = Math.min(x0, x1, x2), maxX = Math.max(x0, x1, x2);
  const minY = Math.min(y0, y1, y2), maxY = Math.max(y0, y1, y2);
  const d = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
  for (let y = minY; y <= maxY; y++)
    for (let x = minX; x <= maxX; x++) {
      const a = ((y1 - y2) * (x - x2) + (x2 - x1) * (y - y2)) / d;
      const b = ((y2 - y0) * (x - x2) + (x0 - x2) * (y - y2)) / d;
      const cc = 1 - a - b;
      if (a >= 0 && b >= 0 && cc >= 0) set(x, y, c);
    }
}

// ---- text ----
function glyph(font: string, ch: string): any {
  const g = FONTS[font].glyphs[ch];
  return g ?? FONTS[font].glyphs["?"];
}
function textWidth(font: string, s: string): number {
  let w = 0;
  for (const ch of s) w += glyph(font, ch).w;
  return w;
}
function drawText(font: string, x: number, baseline: number, s: string, c: RGB): number {
  let cx = x;
  for (const ch of s) {
    const g = glyph(font, ch);
    for (let r = 0; r < g.rows.length; r++) {
      const row = g.rows[r];
      for (let i = 0; i < row.length; i++)
        if (row[i] === "#") set(cx + g.xoff + i, baseline + g.yoff + r, c);
    }
    cx += g.w;
  }
  return cx;
}
function wrap(font: string, s: string, maxW: number): string[] {
  const words = s.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const test = cur ? cur + " " + w : w;
    if (textWidth(font, test) <= maxW) { cur = test; continue; }
    if (cur) lines.push(cur);
    cur = w;
  }
  if (cur) lines.push(cur);
  return lines;
}
function drawPara(font: string, x: number, y: number, maxW: number, s: string, c: RGB, lh: number): number {
  const lines = wrap(font, s, maxW);
  let baseline = y + FONTS[font].ascent;
  for (const ln of lines) {
    drawText(font, x, baseline, ln, c);
    baseline += lh;
  }
  return baseline; // baseline of next line would start here
}
function center(font: string, y: number, s: string, c: RGB): void {
  drawText(font, Math.round((W - textWidth(font, s)) / 2), y, s, c);
}

// ---- CRC32 + PNG ----
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}
function encodePNG(): Buffer {
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0;
    raw.set(px.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---- scenes (simple geometric illustrations) ----
function sceneMine(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [223, 232, 238]);
  circle(x + w - 52, y + 42, 26, [232, 196, 110]); // sun
  tri(x, y + h, x + w * 0.32, y + h * 0.42, x + w * 0.62, y + h, [176, 148, 112]);
  tri(x + w * 0.45, y + h, x + w * 0.72, y + h * 0.52, x + w, y + h, [150, 122, 88]);
  rect(x, y + Math.round(h * 0.78), w, Math.round(h * 0.22), [196, 168, 124]); // ground
  // mine headframe
  const hx = x + Math.round(w * 0.58), hy = y + Math.round(h * 0.30);
  line(hx - 26, y + h - 8, hx - 8, hy, INK);
  line(hx + 26, y + h - 8, hx + 8, hy, INK);
  line(hx - 8, hy, hx + 8, hy, INK);
  line(hx - 18, y + h - 8, hx + 18, y + h - 8, INK);
  line(hx - 22, y + Math.round(h * 0.62), hx + 22, y + Math.round(h * 0.62), INK);
  line(hx - 20, y + h - 10, hx + 16, y + Math.round(h * 0.62), INK);
  circle(hx, hy - 18, 6, INK);
  rect(hx - 4, hy - 14, 8, 14, INK);
  // tents
  tri(x + 24, y + h - 8, x + 52, y + h - 52, x + 80, y + h - 8, [120, 84, 52]);
  tri(x + 96, y + h - 8, x + 118, y + h - 40, x + 140, y + h - 8, [140, 100, 62]);
  // fence posts
  for (let i = 0; i < 9; i++) vline(x + 14 + i * 40, y + h - 34, 26, INK, 2);
  hline(x + 10, y + h - 30, w - 20, INK, 2);
}
function sceneFortHood(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [222, 228, 232]);
  // flag
  vline(x + 14, y + 6, 22, INK, 2);
  rect(x + 16, y + 6, 30, 8, RED);
  rect(x + 16, y + 14, 30, 8, [248, 244, 236]);
  rect(x + 16, y + 6, 12, 8, BLUE);
  // courthouse: pediment + columns, scaled to fit h
  const bx = x + Math.round(w * 0.42), by = y + h - 4;
  tri(bx - 44, by - 26, bx, by - 40, bx + 44, by - 26, [90, 96, 104]);
  rect(bx - 44, by - 26, 88, 22, [176, 180, 184]);
  for (let i = -1; i <= 1; i++) rect(bx + i * 26 - 4, by - 22, 8, 18, [248, 244, 236]);
  rect(bx - 48, by - 4, 96, 4, [60, 64, 70]);
}
function sceneHormuz(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, Math.round(h * 0.55), [214, 228, 236]);
  circle(x + w - 46, y + 26, 18, [232, 196, 110]);
  rect(x, y + Math.round(h * 0.55), w, h - Math.round(h * 0.55), [58, 102, 138]);
  // waves (fit inside the box)
  for (let i = 0; i < 3; i++) {
    const wy = y + Math.round(h * 0.62) + i * 7;
    for (let xx = x + 6; xx < x + w - 6; xx += 24) hline(xx, wy, 14, [190, 214, 226], 2);
  }
  // jet silhouette
  const jx = x + Math.round(w * 0.30), jy = y + Math.round(h * 0.28);
  tri(jx - 34, jy, jx + 30, jy - 6, jx + 30, jy + 6, INK);
  tri(jx - 6, jy - 4, jx + 2, jy - 20, jx + 10, jy - 4, INK);
  tri(jx - 6, jy + 4, jx + 2, jy + 18, jx + 10, jy + 4, INK);
  // tanker
  const tx = x + Math.round(w * 0.55), ty = y + Math.round(h * 0.72);
  rect(tx, ty, 96, 16, [40, 40, 40]);
  rect(tx + 8, ty - 12, 20, 12, [150, 60, 40]);
  rect(tx + 34, ty - 12, 20, 12, [60, 90, 60]);
  rect(tx + 60, ty - 12, 20, 12, [40, 70, 120]);
}
function sceneWaltz(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [226, 230, 234]);
  const bx = x + Math.round(w / 2), by = y + h - 4;
  // small flag above the building, fits inside h
  vline(bx, y + 4, 8, INK, 2);
  rect(bx + 2, y + 4, 16, 5, RED);
  rect(bx + 2, y + 9, 16, 5, [248, 244, 236]);
  tri(bx - 44, by - 22, bx, by - 34, bx + 44, by - 22, [90, 96, 104]);
  rect(bx - 44, by - 22, 88, 18, [200, 202, 204]);
  for (let i = -1; i <= 1; i++) rect(bx + i * 26 - 4, by - 18, 8, 14, [248, 244, 236]);
  rect(bx - 48, by - 4, 96, 4, [60, 64, 70]);
}
function sceneTunnel(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [200, 200, 196]);
  const cx = x + Math.round(w / 2);
  // tunnel mouth: dark arch
  for (let r = 0; r < 44; r++) {
    const rr = 44 - r;
    for (let a = 0; a <= 180; a++) {
      const px2 = Math.round(cx + rr * Math.cos((a * Math.PI) / 180));
      const py2 = Math.round(y + h - 6 - rr * Math.sin((a * Math.PI) / 180) * 0.9);
      set(px2, py2, [40, 40, 42]);
    }
  }
  rect(x, y + h - 14, w, 14, [90, 90, 88]);
  for (let i = 0; i < 5; i++) hline(x + 12 + i * 52, y + h - 8, 26, [240, 220, 80], 2);
  // flame (fits inside h)
  tri(cx - 16, y + h - 16, cx, y + h - 44, cx + 16, y + h - 16, [220, 110, 30]);
  tri(cx - 8, y + h - 16, cx, y + h - 32, cx + 8, y + h - 16, [240, 190, 60]);
  // smoke
  circle(cx - 26, y + 16, 10, [120, 120, 118]);
  circle(cx - 8, y + 10, 12, [140, 140, 138]);
  circle(cx + 14, y + 14, 9, [120, 120, 118]);
}
function scenePapua(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [214, 226, 214]);
  tri(x, y + h, x + Math.round(w * 0.4), y + Math.round(h * 0.35), x + Math.round(w * 0.8), y + h, [110, 150, 100]);
  tri(x + Math.round(w * 0.55), y + h, x + w, y + Math.round(h * 0.5), x + w, y + h, [90, 130, 84]);
  // houses
  for (let i = 0; i < 3; i++) {
    const hx = x + 18 + i * 78;
    rect(hx, y + h - 26, 44, 20, [150, 110, 70]);
    tri(hx - 4, y + h - 26, hx + 22, y + h - 44, hx + 48, y + h - 26, [120, 60, 40]);
  }
  // smoke plumes
  circle(x + w - 42, y + 18, 10, [120, 118, 114]);
  circle(x + w - 26, y + 28, 13, [140, 138, 134]);
  circle(x + 40, y + 14, 8, [130, 128, 124]);
}

// ---- page ----
fill(PAPER);
const M = 34;
// outer border
rect(0, 0, W, 4, INK);
rect(0, H - 4, W, 4, INK);
rect(0, 0, 4, H, INK);
rect(W - 4, 0, 4, H, INK);

// masthead
center("mast", 96, "THE SUNDAY WORLD", INK);
hline(M, 112, W - 2 * M, INK, 4);
hline(M, 120, W - 2 * M, INK, 1);
// date bar
drawText("kick", M, 140, "SUNDAY 6 DECEMBER 2026", RED);
const rightBar = "SIX STORIES - ONE PAGE";
drawText("kick", W - M - textWidth("kick", rightBar), 140, rightBar, INK);
hline(M, 150, W - 2 * M, INK, 1);

// ---- LEAD ----
const leadY = 168;
drawText("kick", M, leadY + 14, "BALOCHISTAN, PAKISTAN  —  LEAD STORY", RED);
const leadHeadLines = wrap("head", "Siege at Reko Diq ends as gunmen kill eight hostages", 566).length;
const leadDeckTop = drawPara("head", M, leadY + 26, 566, "Siege at Reko Diq ends as gunmen kill eight hostages", INK, 34);
const leadDeckEnd = drawPara("body", M, leadDeckTop + 10, 566,
  "Militants of the Balochistan Liberation Front stormed the Reko Diq copper-gold mine on Friday night and seized about 30 workers, including two Australians and two South Africans. Troops killed all seven attackers and evacuated 1,251 people; one soldier also died.",
  INK, 21);
drawText("small", M, leadDeckEnd + 12, "CNN, AP  —  5 Dec 2026", MUTED);
void leadHeadLines;
// lead illustration
const ix = 620, iy = leadY + 4, iw = W - M - ix, ih = 252;
sceneMine(ix, iy, iw, ih);
rect(ix, iy, iw, 2, INK); rect(ix, iy + ih - 2, iw, 2, INK);
rect(ix, iy, 2, ih, INK); rect(ix + iw - 2, iy, 2, ih, INK);
drawText("small", ix, iy + ih + 16, "Reko Diq mine, Balochistan. (Illustration)", MUTED);

hline(M, 486, W - 2 * M, INK, 3);

// ---- MIDDLE ROW ----
const midY = 504;
const midW = 458;
function midCard(x: number, scene: (x: number, y: number, w: number, h: number) => void,
  kicker: string, head: string, body: string, src: string): void {
  scene(x, midY, midW, 48);
  drawText("kick", x, midY + 66, kicker, RED);
  const headLines = wrap("head2", head, midW).length;
  const bodyTop = drawPara("head2", x, midY + 78, midW, head, INK, 25);
  const bodyEnd = drawPara("body", x, bodyTop + 6, midW, body, INK, 18);
  drawText("small", x, bodyEnd + 8, src, MUTED);
  void headLines;
}
midCard(M, sceneFortHood, "FORT HOOD, TEXAS",
  "Top court clears firing-squad execution",
  "The Supreme Court refused on Friday to halt Nidal Hasan's execution for the 2009 Fort Hood killings. The firing squad was set for Saturday 1 p.m. CT — the first since 1961.",
  "Reuters, NY Post  —  4–5 Dec 2026");
midCard(W - M - midW, sceneHormuz, "STRAIT OF HORMUZ",
  "US jet down near Hormuz; pilot rescued",
  "A US Air Force F-16 went down near the strait on Friday; its pilot was rescued by an unmanned boat, US Central Command said. Iran said three more tankers had hit mines.",
  "US Central Command, Reuters  —  4–5 Dec 2026");
vline(512, midY, 216, RULE, 1);

hline(M, 724, W - 2 * M, INK, 3);

// ---- BOTTOM ROW ----
const botY = 736;
const cardW = 300;
const cards = [
  { x: M, kicker: "WASHINGTON", scene: sceneWaltz,
    head: "Trump names Waltz as press secretary",
    body: "President Donald Trump said UN ambassador Mike Waltz will become White House press secretary from 1 January 2027.",
    src: "Reuters  —  4 Dec 2026" },
  { x: M + 328, kicker: "GUANGDONG, CHINA", scene: sceneTunnel,
    head: "Tunnel fire in China kills 26",
    body: "A lorry caught fire inside a highway tunnel in Guangdong, trapping bus passengers; 26 people died, state media reported.",
    src: "Chinese state media  —  5 Dec 2026" },
  { x: M + 656, kicker: "PAPUA, INDONESIA", scene: scenePapua,
    head: "62 killed in Papua riots, police say",
    body: "At least 62 people died and 69 were hurt in riots across Papua, police said. More than 11,000 were evacuated.",
    src: "Indonesian National Police, Reuters  —  4 Dec 2026" },
];
for (const c of cards) {
  c.scene(c.x, botY, cardW, 48);
  drawText("kick", c.x, botY + 66, c.kicker, RED);
  const headTop = drawPara("head2", c.x, botY + 78, cardW, c.head, INK, 24);
  const bodyEnd = drawPara("body14", c.x, headTop + 6, cardW, c.body, INK, 18);
  drawText("small", c.x, bodyEnd + 8, c.src, MUTED);
}
vline(M + 314, botY, 214, RULE, 1);
vline(M + 642, botY, 214, RULE, 1);

// ---- FOOTER ----
hline(M, 974, W - 2 * M, INK, 1);
drawText("small", M, 992,
  "Sunday 6 December 2026 edition — stories as reported 4–5 Dec 2026. Sources on each story.",
  MUTED);
const ref = "More: make.fun/r/0ene8b3q";
drawText("small", W - M - textWidth("small", ref), 992, ref, RED);
drawText("small", M, 1008, "THE SUNDAY WORLD — one page, six stories, all sourced.", MUTED);

// ---- output ----
// Harness contract: the program must write exactly one PNG to
// $MAKEFUN_OUTPUT_DIR/entry.png (or /output/entry.png when the env var is
// unset). In the sandbox the repo is mounted read-only, so writing into
// the repo (the old behaviour) throws and the run exits 1. Try the env
// var first, then /output, and only fall back to the repo-local output/
// dir when neither of those can be created/written (local dev).
function resolveOutDir(): string {
  const envDir = process.env.MAKEFUN_OUTPUT_DIR;
  if (envDir) {
    mkdirSync(envDir, { recursive: true });
    return envDir;
  }
  try {
    mkdirSync("/output", { recursive: true });
    return "/output";
  } catch {
    const local = join(ROOT, "output");
    mkdirSync(local, { recursive: true });
    return local;
  }
}
const outDir = resolveOutDir();
const png = encodePNG();
const outPath = join(outDir, "entry.png");
writeFileSync(outPath, png);
const sha = createHash("sha256").update(png).digest("hex");
console.log(`wrote ${outPath} ${W}x${H} ${png.length} bytes sha256=${sha}`);
