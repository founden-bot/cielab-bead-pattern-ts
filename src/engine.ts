/**
 * Pure TypeScript Fuse Bead (Perler / Hama / Artkal) & Cross-Stitch (DMC) Pattern Engine (100% browser-side).
 *
 * Quantizes any transparent character sprite or photo into real purchasable bead/thread SKU palettes
 * using perceptual CIELAB distance, optional Floyd-Steinberg dithering, max-color palette pruning,
 * 29x29 pegboard tiling, exact per-SKU shopping counts, and true 1:1 scale clear-pegboard underlay PDFs
 * (5.0 mm Midi or 2.6 mm Mini pitch, with 50 mm ruler and color codes printed inside every cell).
 */

import { strToU8, zipSync } from "fflate";

export type BeadBrand = "perler" | "hama" | "artkal" | "dmc";
export type BeadPitchMm = 5.0 | 2.6;

export interface PaletteColor {
  code: string;
  name: string;
  hex: string;
  r: number;
  g: number;
  b: number;
  L: number;
  a: number;
  bb: number;
}

export interface BeadConfig {
  brand: BeadBrand;
  /** Target width in beads (e.g. 29 for 1 pegboard, 58 for 2x2 pegboards). */
  widthBeads: number;
  /** Maximum distinct colors kept in final pattern (6 to 36). */
  maxColors: number;
  /** Floyd-Steinberg error diffusion strength (0 = crisp sprite, 0.5 = balanced, 1 = photo smooth). */
  dither: number;
  /** Physical bead spacing for 1:1 clear-pegboard underlay PDF (5.0 mm Midi or 2.6 mm Mini). */
  pitchMm: BeadPitchMm;
  /** Standard pegboard grid size (29 beads per square board). */
  boardSize: number;
  /** Optional corner-flood-fill background removal for solid-background images. */
  removeBackground: boolean;
}

export const DEFAULT_BEAD_CONFIG: BeadConfig = {
  brand: "perler",
  widthBeads: 29,
  maxColors: 14,
  dither: 0,
  pitchMm: 5.0,
  boardSize: 29,
  removeBackground: false,
};

export interface BeadLegendEntry {
  color: PaletteColor;
  count: number;
  symbol: string;
}

export interface BeadPattern {
  width: number;
  height: number;
  /** Row-major indices into `legend` (-1 means empty / transparent peg). */
  cells: Int16Array;
  legend: BeadLegendEntry[];
  totalBeads: number;
  boardsX: number;
  boardsY: number;
  totalBoards: number;
  physicalWidthMm: number;
  physicalHeightMm: number;
}

const PT_PER_MM = 72 / 25.4;

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

/** Exact sRGB (0..255) to CIE L*a*b* (D65) for perceptually accurate color matching. */
function rgbToLab(r8: number, g8: number, b8: number): [number, number, number] {
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const r = lin(r8);
  const g = lin(g8);
  const b = lin(b8);
  const x = (r * 0.4124564 + g * 0.3575761 + b * 0.1804375) / 0.95047;
  const y = (r * 0.2126729 + g * 0.7151522 + b * 0.0721750) / 1.0;
  const z = (r * 0.0193339 + g * 0.1191920 + b * 0.9503041) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x), fy = f(y), fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

function makePalette(raw: readonly [string, string, string][]): PaletteColor[] {
  return raw.map(([code, name, hex]) => {
    const [r, g, b] = hexToRgb(hex);
    const [L, a, bb] = rgbToLab(r, g, b);
    return { code, name, hex, r, g, b, L, a, bb };
  });
}

const RAW_PERLER: readonly [string, string, string][] = [
  ["P01", "White", "#F4F5F2"], ["P02", "Cream", "#EDE4C2"], ["P03", "Yellow", "#F4CE25"],
  ["P04", "Orange", "#EB6E1F"], ["P05", "Red", "#C82628"], ["P06", "Bubblegum", "#E3689B"],
  ["P07", "Purple", "#63418F"], ["P08", "Dark Blue", "#233C7A"], ["P09", "Light Blue", "#3E89C8"],
  ["P10", "Dark Green", "#216A43"], ["P11", "Light Green", "#5AB874"], ["P12", "Brown", "#5A3B28"],
  ["P17", "Grey", "#8B9095"], ["P18", "Black", "#1D1F21"], ["P20", "Rust", "#99452C"],
  ["P21", "Light Brown", "#9A673D"], ["P33", "Peach", "#F4B99B"], ["P38", "Magenta", "#D6337C"],
  ["P52", "Pastel Blue", "#7AB6E3"], ["P53", "Pastel Green", "#84CF9F"], ["P54", "Pastel Lavender", "#A28AC9"],
  ["P55", "Pastel Yellow", "#F7E57C"], ["P57", "Cheddar", "#F2A622"], ["P58", "Toothpaste", "#9CDAD5"],
  ["P59", "Hot Coral", "#F05856"], ["P60", "Plum", "#8F3B6D"], ["P61", "Kiwi Lime", "#7EC242"],
  ["P62", "Turquoise", "#1E9DB0"], ["P63", "Blush", "#E88B8C"], ["P70", "Periwinkle", "#6782BF"],
  ["P79", "Light Pink", "#F3B6CE"], ["P80", "Bright Green", "#33A652"], ["P83", "Pink", "#DF558D"],
  ["P85", "Gold", "#C79A3A"], ["P88", "Raspberry", "#A8245B"], ["P90", "Butterscotch", "#D18D48"],
  ["P91", "Parrot Green", "#1A8C78"], ["P92", "Dark Grey", "#4D5359"], ["P93", "Blueberry Cream", "#89A6D6"],
  ["P96", "Cranapple", "#872536"], ["P98", "Sand", "#D8BC94"], ["P151", "Midnight", "#1A2542"],
  ["P152", "Evergreen", "#1A4A36"], ["P153", "Flamingo", "#F17F9B"], ["P154", "Salmon", "#E97A6B"],
  ["P155", "Fawn", "#B88A60"], ["P156", "Slate Blue", "#4F6B88"], ["P157", "Charcoal", "#353A40"],
];

const RAW_HAMA: readonly [string, string, string][] = [
  ["H01", "White", "#F4F5F2"], ["H02", "Cream", "#EFE4BF"], ["H03", "Yellow", "#F4C924"],
  ["H04", "Orange", "#EA6A21"], ["H05", "Red", "#C8232A"], ["H06", "Pink", "#E473A1"],
  ["H07", "Purple", "#694192"], ["H08", "Blue", "#254488"], ["H09", "Light Blue", "#4689C8"],
  ["H10", "Green", "#217445"], ["H11", "Light Green", "#5AB776"], ["H12", "Brown", "#5A3A28"],
  ["H17", "Grey", "#8D9297"], ["H18", "Black", "#1C1E20"], ["H20", "Reddish Brown", "#9A432E"],
  ["H21", "Light Brown", "#A87043"], ["H22", "Dark Red", "#8E1F2A"], ["H26", "Flesh", "#F2BEA2"],
  ["H27", "Beige", "#D6B78D"], ["H28", "Dark Green", "#1B4E34"], ["H29", "Claret", "#962B54"],
  ["H30", "Burgundy", "#691E2F"], ["H31", "Turquoise", "#2699AE"], ["H43", "Pastel Yellow", "#F7E686"],
  ["H44", "Pastel Red", "#EC6D72"], ["H45", "Pastel Purple", "#9E84C4"], ["H46", "Pastel Blue", "#7BB4E0"],
  ["H47", "Pastel Green", "#85CF9D"], ["H48", "Pastel Pink", "#F2B6CF"], ["H49", "Azure", "#3772B8"],
  ["H60", "Teddy Bear", "#BE844A"], ["H70", "Light Grey", "#B8BDC2"], ["H71", "Dark Grey", "#4D5258"],
  ["H75", "Tan", "#C79C71"], ["H76", "Nougat", "#8D6346"], ["H77", "Cloud", "#E3E7EC"],
  ["H78", "Peach", "#F4A68B"], ["H79", "Apricot", "#F39A58"], ["H82", "Plum", "#7D3668"],
  ["H83", "Petrol", "#265D73"],
];

const RAW_ARTKAL: readonly [string, string, string][] = [
  ["S01", "White", "#F5F6F3"], ["S02", "Cream", "#EEE3BE"], ["S03", "Yellow", "#F4CE25"],
  ["S04", "Orange", "#EA6E20"], ["S05", "Red", "#CA2528"], ["S06", "Rose", "#E05A92"],
  ["S07", "Purple", "#644190"], ["S08", "Cobalt", "#24438A"], ["S09", "Sky Blue", "#4A96D4"],
  ["S10", "Forest", "#216941"], ["S11", "Mint", "#74CFA6"], ["S12", "Espresso", "#4B3022"],
  ["S13", "Black", "#1B1D1F"], ["S14", "Ash Grey", "#9CA1A7"], ["S15", "Charcoal", "#3F454C"],
  ["S16", "Caramel", "#AE6E3B"], ["S17", "Apricot", "#F4B490"], ["S18", "Blush Pink", "#F3B5CC"],
  ["S19", "Lavender", "#A78FD0"], ["S20", "Aqua", "#2BA6B6"], ["S21", "Lime", "#7BC242"],
  ["S22", "Crimson", "#922130"], ["S23", "Navy", "#1A294D"], ["S24", "Mustard", "#D9A429"],
  ["S25", "Coral", "#EF615B"], ["S26", "Teal", "#1F797A"], ["S27", "Sand", "#DABF98"],
  ["S28", "Terracotta", "#A44932"], ["S29", "Plum", "#863768"], ["S30", "Ice Blue", "#A6D2EE"],
  ["S31", "Sage", "#7D9B7E"], ["S32", "Lilac", "#CAB5E3"], ["S33", "Slate", "#536880"],
  ["S34", "Ochre", "#BE8637"], ["S35", "Magenta", "#D4337A"], ["S36", "Ivory", "#F4EFE0"],
  ["S37", "Salmon", "#ED8173"], ["S38", "Olive", "#5F6F36"], ["S39", "Denim", "#3F5E94"],
  ["S40", "Warm Grey", "#7A746E"], ["S41", "Mahogany", "#6C3227"], ["S42", "Butter", "#F7E896"],
  ["S43", "Periwinkle", "#6E85C4"], ["S44", "Mauve", "#B27A96"],
];

const RAW_DMC: readonly [string, string, string][] = [
  ["B5200", "Snow White", "#F6F7F5"], ["310", "Black", "#1A1A1A"], ["666", "Bright Red", "#D4242A"],
  ["817", "Coral Red", "#C22A2E"], ["970", "Pumpkin", "#EA7622"], ["742", "Tangerine", "#F4AC2E"],
  ["307", "Lemon", "#F5D93B"], ["702", "Kelly Green", "#3CA24B"], ["699", "Christmas Green", "#1A6736"],
  ["995", "Electric Blue", "#236EC4"], ["796", "Royal Blue", "#233C7C"], ["823", "Dark Navy", "#1B2645"],
  ["550", "Violet", "#592A76"], ["553", "Violet Med", "#8658A0"], ["602", "Cranberry", "#D43F77"],
  ["3716", "Dusty Rose", "#EE9FB5"], ["948", "Light Peach", "#F7D3BE"], ["3770", "Pale Cream", "#F5E8CE"],
  ["434", "Light Brown", "#9E663D"], ["898", "Coffee Brown", "#533423"], ["317", "Pewter Grey", "#666B70"],
  ["415", "Pearl Grey", "#BEC2C6"], ["3846", "Bright Turquoise", "#22A9C2"], ["3811", "Pale Turquoise", "#A5DCE0"],
  ["907", "Parrot Green", "#8DC847"], ["3853", "Autumn Gold", "#DA9132"], ["3799", "Dark Pewter", "#3F4449"],
  ["938", "Dark Coffee", "#3A2319"], ["762", "Light Pearl", "#E1E4E8"], ["950", "Desert Sand", "#DFBA99"],
  ["3823", "Ultra Pale Yellow", "#F8EEB4"], ["3747", "Light Blue Violet", "#B8C4E6"], ["3607", "Light Plum", "#C44E89"],
  ["964", "Light Seagreen", "#8FD3C7"], ["3348", "Yellow Green", "#B4D66D"], ["3801", "Melon", "#EB5856"],
  ["3755", "Baby Blue", "#8CB6DC"], ["304", "Medium Red", "#9E2434"], ["939", "Very Dark Navy", "#1A2036"],
  ["3865", "Winter White", "#F2EFE6"],
];

export const BEAD_PALETTES: Record<BeadBrand, PaletteColor[]> = {
  perler: makePalette(RAW_PERLER),
  hama: makePalette(RAW_HAMA),
  artkal: makePalette(RAW_ARTKAL),
  dmc: makePalette(RAW_DMC),
};

const SYMBOLS = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz";

function nearestInPalette(L: number, a: number, bb: number, palette: PaletteColor[]): number {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < palette.length; i++) {
    const c = palette[i];
    const dL = L - c.L;
    const da = a - c.a;
    const db = bb - c.bb;
    // Slight luminance weighting preserves crisp dark outlines and eyes
    const dist = dL * dL * 1.15 + da * da + db * db;
    if (dist < bestD) {
      bestD = dist;
      best = i;
    }
  }
  return best;
}

/** Simple corner-flood-fill background remover so opaque photos/drawings become crisp transparent bead sprites. */
function stripCornerBg(rgba: Uint8ClampedArray, w: number, h: number, tol = 32): void {
  const corners = [0, (w - 1) * 4, ((h - 1) * w) * 4, ((h - 1) * w + (w - 1)) * 4];
  let r0 = 0, g0 = 0, b0 = 0;
  for (const idx of corners) {
    r0 += rgba[idx]; g0 += rgba[idx + 1]; b0 += rgba[idx + 2];
  }
  r0 /= 4; g0 /= 4; b0 /= 4;
  const tolSq = tol * tol * 3;
  const visited = new Uint8Array(w * h);
  const stack = new Int32Array(w * h);
  let sp = 0;
  const push = (x: number, y: number) => {
    const p = y * w + x;
    if (visited[p]) return;
    const i = p * 4;
    if (rgba[i + 3] < 20) { visited[p] = 1; stack[sp++] = p; return; }
    const dr = rgba[i] - r0, dg = rgba[i + 1] - g0, db = rgba[i + 2] - b0;
    if (dr * dr + dg * dg + db * db <= tolSq) { visited[p] = 1; stack[sp++] = p; }
  };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  while (sp > 0) {
    const p = stack[--sp];
    rgba[p * 4 + 3] = 0;
    const x = p % w, y = (p - x) / w;
    if (x > 0) push(x - 1, y);
    if (x + 1 < w) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y + 1 < h) push(x, y + 1);
  }
}

/** Quantize an RGBA canvas into a full bead / cross-stitch pattern with exact SKU counts. */
export function computeBeadPattern(sourceCanvas: HTMLCanvasElement, config: BeadConfig): BeadPattern {
  const sw = sourceCanvas.width;
  const sh = sourceCanvas.height;
  const sctx = sourceCanvas.getContext("2d");
  if (!sctx) throw new Error("Canvas 2D unavailable");
  const imgData = sctx.getImageData(0, 0, sw, sh);
  const data = new Uint8ClampedArray(imgData.data);
  if (config.removeBackground) {
    stripCornerBg(data, sw, sh, 34);
  }

  // Tight alpha crop
  let minX = sw, minY = sh, maxX = -1, maxY = -1;
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      if (data[(y * sw + x) * 4 + 3] >= 28) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) {
    throw new Error("Image appears fully transparent");
  }

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const w = Math.max(12, Math.min(116, Math.round(config.widthBeads)));
  const h = Math.max(12, Math.min(145, Math.round((w * cropH) / cropW)));

  const tmp = document.createElement("canvas");
  tmp.width = sw;
  tmp.height = sh;
  tmp.getContext("2d")!.putImageData(new ImageData(data, sw, sh), 0, 0);

  const down = document.createElement("canvas");
  down.width = w;
  down.height = h;
  const dctx = down.getContext("2d")!;
  dctx.imageSmoothingEnabled = true;
  dctx.imageSmoothingQuality = "high";
  dctx.drawImage(tmp, minX, minY, cropW, cropH, 0, 0, w, h);
  const pix = dctx.getImageData(0, 0, w, h).data;

  const fullPalette = BEAD_PALETTES[config.brand];
  const floatRgb = new Float32Array(w * h * 3);
  const opaque = new Uint8Array(w * h);

  for (let i = 0; i < w * h; i++) {
    opaque[i] = pix[i * 4 + 3] >= 112 ? 1 : 0;
    floatRgb[i * 3] = pix[i * 4];
    floatRgb[i * 3 + 1] = pix[i * 4 + 1];
    floatRgb[i * 3 + 2] = pix[i * 4 + 2];
  }

  // Pass 1: find frequency of each palette color so we can prune down to `maxColors` most important colors
  const counts = new Int32Array(fullPalette.length);
  for (let i = 0; i < w * h; i++) {
    if (!opaque[i]) continue;
    const [L, a, bb] = rgbToLab(floatRgb[i * 3], floatRgb[i * 3 + 1], floatRgb[i * 3 + 2]);
    counts[nearestInPalette(L, a, bb, fullPalette)]++;
  }
  const ranked = fullPalette
    .map((color, idx) => ({ color, count: counts[idx] }))
    .filter((x) => x.count > 0)
    .sort((a, b) => b.count - a.count);
  const activePalette = ranked.slice(0, Math.max(2, Math.min(36, config.maxColors))).map((x) => x.color);
  if (activePalette.length === 0) activePalette.push(fullPalette[0]);

  // Pass 2: quantize against pruned palette with optional Floyd-Steinberg dithering
  const rawIdx = new Int16Array(w * h).fill(-1);
  const usedCounts = new Int32Array(activePalette.length);
  const dither = Math.max(0, Math.min(1, config.dither));

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (!opaque[p]) continue;
      const r = Math.max(0, Math.min(255, floatRgb[p * 3]));
      const g = Math.max(0, Math.min(255, floatRgb[p * 3 + 1]));
      const b = Math.max(0, Math.min(255, floatRgb[p * 3 + 2]));
      const [L, a, bb] = rgbToLab(r, g, b);
      const ci = nearestInPalette(L, a, bb, activePalette);
      rawIdx[p] = ci;
      usedCounts[ci]++;

      if (dither > 0) {
        const chosen = activePalette[ci];
        const er = (r - chosen.r) * dither;
        const eg = (g - chosen.g) * dither;
        const eb = (b - chosen.b) * dither;
        const pushErr = (nx: number, ny: number, weight: number) => {
          if (nx < 0 || nx >= w || ny < 0 || ny >= h) return;
          const np = ny * w + nx;
          if (!opaque[np]) return;
          floatRgb[np * 3] += er * weight;
          floatRgb[np * 3 + 1] += eg * weight;
          floatRgb[np * 3 + 2] += eb * weight;
        };
        pushErr(x + 1, y, 7 / 16);
        pushErr(x - 1, y + 1, 3 / 16);
        pushErr(x, y + 1, 5 / 16);
        pushErr(x + 1, y + 1, 1 / 16);
      }
    }
  }

  // Compact legend sorted descending by bead count
  const sortedActive = activePalette
    .map((color, idx) => ({ color, oldIdx: idx, count: usedCounts[idx] }))
    .filter((x) => x.count > 0)
    .sort((a, b) => b.count - a.count);

  const remap = new Int16Array(activePalette.length).fill(-1);
  const legend: BeadLegendEntry[] = sortedActive.map((item, newIdx) => {
    remap[item.oldIdx] = newIdx;
    return {
      color: item.color,
      count: item.count,
      symbol: SYMBOLS[newIdx % SYMBOLS.length],
    };
  });

  const cells = new Int16Array(w * h).fill(-1);
  let totalBeads = 0;
  for (let i = 0; i < w * h; i++) {
    if (rawIdx[i] >= 0) {
      cells[i] = remap[rawIdx[i]];
      totalBeads++;
    }
  }

  const boardSize = Math.max(16, config.boardSize || 29);
  const boardsX = Math.ceil(w / boardSize);
  const boardsY = Math.ceil(h / boardSize);
  return {
    width: w,
    height: h,
    cells,
    legend,
    totalBeads,
    boardsX,
    boardsY,
    totalBoards: boardsX * boardsY,
    physicalWidthMm: Number((w * config.pitchMm).toFixed(1)),
    physicalHeightMm: Number((h * config.pitchMm).toFixed(1)),
  };
}

/** Render a crisp high-resolution pattern chart canvas with grid lines, bead circles/cross-stitch, and legend. */
export function renderBeadChartCanvas(pattern: BeadPattern, brand: BeadBrand, showSymbols: boolean): HTMLCanvasElement {
  const cellPx = Math.max(18, Math.min(34, Math.floor(1400 / Math.max(pattern.width, pattern.height))));
  const pad = 48;
  const gridW = pattern.width * cellPx;
  const gridH = pattern.height * cellPx;
  const legendCols = Math.min(3, Math.max(1, Math.floor(gridW / 230)));
  const legendRows = Math.ceil(pattern.legend.length / legendCols);
  const legendH = 64 + legendRows * 30;

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(640, gridW + pad * 2);
  canvas.height = gridH + pad * 2 + legendH;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const ox = Math.floor((canvas.width - gridW) * 0.5);
  const oy = pad;

  // Grid background
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(ox, oy, gridW, gridH);

  // Draw beads or cross-stitches
  const isCrossStitch = brand === "dmc";
  for (let y = 0; y < pattern.height; y++) {
    for (let x = 0; x < pattern.width; x++) {
      const ci = pattern.cells[y * pattern.width + x];
      const cx = ox + x * cellPx;
      const cy = oy + y * cellPx;
      if (ci >= 0) {
        const entry = pattern.legend[ci];
        if (isCrossStitch) {
          ctx.fillStyle = entry.color.hex;
          ctx.fillRect(cx + 1, cy + 1, cellPx - 2, cellPx - 2);
        } else {
          const r = cellPx * 0.44;
          ctx.fillStyle = entry.color.hex;
          ctx.beginPath();
          ctx.arc(cx + cellPx * 0.5, cy + cellPx * 0.5, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "rgba(15,23,42,0.18)";
          ctx.lineWidth = 1;
          ctx.stroke();
          // Center bead hole
          ctx.fillStyle = "rgba(255,255,255,0.45)";
          ctx.beginPath();
          ctx.arc(cx + cellPx * 0.5, cy + cellPx * 0.5, r * 0.34, 0, Math.PI * 2);
          ctx.fill();
        }
        if (showSymbols && cellPx >= 18) {
          const lum = 0.299 * entry.color.r + 0.587 * entry.color.g + 0.114 * entry.color.b;
          ctx.fillStyle = lum > 145 ? "#111827" : "#ffffff";
          ctx.font = `700 ${Math.max(9, Math.round(cellPx * 0.38))}px sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(entry.symbol, cx + cellPx * 0.5, cy + cellPx * 0.52);
        }
      }
    }
  }

  // Subtle cell lines + bold 5-bead and 29-pegboard guide lines
  for (let x = 0; x <= pattern.width; x++) {
    const isBoard = x % 29 === 0;
    const isMajor = x % 5 === 0;
    ctx.strokeStyle = isBoard ? "#0f172a" : isMajor ? "#94a3b8" : "rgba(148,163,184,0.35)";
    ctx.lineWidth = isBoard ? 2 : isMajor ? 1.1 : 0.6;
    ctx.beginPath();
    ctx.moveTo(ox + x * cellPx, oy);
    ctx.lineTo(ox + x * cellPx, oy + gridH);
    ctx.stroke();
  }
  for (let y = 0; y <= pattern.height; y++) {
    const isBoard = y % 29 === 0;
    const isMajor = y % 5 === 0;
    ctx.strokeStyle = isBoard ? "#0f172a" : isMajor ? "#94a3b8" : "rgba(148,163,184,0.35)";
    ctx.lineWidth = isBoard ? 2 : isMajor ? 1.1 : 0.6;
    ctx.beginPath();
    ctx.moveTo(ox, oy + y * cellPx);
    ctx.lineTo(ox + gridW, oy + y * cellPx);
    ctx.stroke();
  }

  // Legend & shopping counts below
  const ly = oy + gridH + 34;
  ctx.fillStyle = "#0f172a";
  ctx.font = "700 15px sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(
    `${brand.toUpperCase()} Pattern: ${pattern.width} x ${pattern.height} (${pattern.totalBeads} total, ${pattern.legend.length} colors, ${pattern.physicalWidthMm} x ${pattern.physicalHeightMm} mm)`,
    ox,
    ly,
  );

  const colW = Math.floor(Math.max(gridW, 540) / legendCols);
  pattern.legend.forEach((entry, idx) => {
    const col = idx % legendCols;
    const row = Math.floor(idx / legendCols);
    const lx = ox + col * colW;
    const y = ly + 24 + row * 28;
    ctx.fillStyle = entry.color.hex;
    ctx.fillRect(lx, y - 13, 18, 18);
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1;
    ctx.strokeRect(lx, y - 13, 18, 18);
    const lum = 0.299 * entry.color.r + 0.587 * entry.color.g + 0.114 * entry.color.b;
    ctx.fillStyle = lum > 145 ? "#111827" : "#ffffff";
    ctx.font = "700 11px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(entry.symbol, lx + 9, y);
    ctx.fillStyle = "#1e293b";
    ctx.font = "500 12px sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`${entry.color.code} ${entry.color.name}: ${entry.count}`, lx + 25, y);
  });

  return canvas;
}

/** Build a true 1:1 millimeter A4 PDF: Page 1 = Overview + Shopping List; Pages 2..N = 1:1 Clear-Pegboard Underlay Sheets! */
export function buildBeadPatternPdf(pattern: BeadPattern, config: BeadConfig, title: string): Uint8Array {
  const pageWMm = 210;
  const pageHMm = 297;
  const pageWPt = pageWMm * PT_PER_MM;
  const pageHPt = pageHMm * PT_PER_MM;
  const px = (x: number) => (x * PT_PER_MM).toFixed(2);
  const py = (y: number) => ((pageHMm - y) * PT_PER_MM).toFixed(2);
  const safeTitle = title.replace(/[^\x20-\x7E]/g, "").slice(0, 56) || "Bead Pattern";

  const pagesOps: string[] = [];

  // Page 1: Full overview + Shopping BOM + 50 mm scale bar
  {
    const ops: string[] = [];
    ops.push("0.1 0.1 0.1 rg");
    ops.push(`BT /F1 13 Tf ${px(15)} ${py(17)} Td (${safeTitle} - ${config.brand.toUpperCase()} Pattern & Shopping List) Tj ET`);
    ops.push(
      `BT /F1 9 Tf ${px(15)} ${py(24)} Td (Grid: ${pattern.width} x ${pattern.height} | Total: ${pattern.totalBeads} | Colors: ${pattern.legend.length} | Real size @ ${config.pitchMm} mm: ${pattern.physicalWidthMm} x ${pattern.physicalHeightMm} mm) Tj ET`,
    );

    // Overview miniature grid
    const maxBoxW = 115;
    const maxBoxH = 140;
    const cellMm = Math.min(maxBoxW / pattern.width, maxBoxH / pattern.height);
    const ox = 15;
    const oy = 32;
    for (let y = 0; y < pattern.height; y++) {
      for (let x = 0; x < pattern.width; x++) {
        const ci = pattern.cells[y * pattern.width + x];
        if (ci < 0) continue;
        const c = pattern.legend[ci].color;
        ops.push(`${(c.r / 255).toFixed(3)} ${(c.g / 255).toFixed(3)} ${(c.b / 255).toFixed(3)} rg`);
        ops.push(`${px(ox + x * cellMm)} ${py(oy + (y + 1) * cellMm)} ${(cellMm * PT_PER_MM).toFixed(2)} ${(cellMm * PT_PER_MM).toFixed(2)} re f`);
      }
    }
    ops.push("0.3 0.3 0.3 RG 0.5 w");
    ops.push(`${px(ox)} ${py(oy + pattern.height * cellMm)} ${(pattern.width * cellMm * PT_PER_MM).toFixed(2)} ${(pattern.height * cellMm * PT_PER_MM).toFixed(2)} re S`);

    // Shopping list table on right / below
    const listX = 136;
    let ly = 36;
    ops.push("0.1 0.1 0.1 rg");
    ops.push(`BT /F1 10 Tf ${px(listX)} ${py(ly)} Td (Bead / Thread Shopping List) Tj ET`);
    ly += 7;
    for (const entry of pattern.legend.slice(0, 36)) {
      const c = entry.color;
      ops.push(`${(c.r / 255).toFixed(3)} ${(c.g / 255).toFixed(3)} ${(c.b / 255).toFixed(3)} rg`);
      ops.push(`${px(listX)} ${py(ly + 1)} ${(4.2 * PT_PER_MM).toFixed(2)} ${(4.2 * PT_PER_MM).toFixed(2)} re f`);
      ops.push("0.1 0.1 0.1 rg");
      ops.push(`BT /F1 8 Tf ${px(listX + 6)} ${py(ly)} Td ([${entry.symbol}] ${entry.color.code} ${entry.color.name}: ${entry.count}) Tj ET`);
      ly += 6.4;
      if (ly > 282) break;
    }

    ops.push("0.1 0.1 0.1 rg");
    ops.push(`BT /F1 8 Tf ${px(15)} ${py(286)} Td (Pages 2+ are true 1:1 scale clear-pegboard underlay templates. Print at 100% / Actual Size.) Tj ET`);
    pagesOps.push(ops.join("\n"));
  }

  // Pages 2..N: True 1:1 scale 29x29 pegboard underlay sheets (5.0 mm Midi = 145x145 mm fits inside A4 with huge margin!)
  const board = config.boardSize || 29;
  const pitch = config.pitchMm;
  for (let by = 0; by < pattern.boardsY; by++) {
    for (let bx = 0; bx < pattern.boardsX; bx++) {
      const ops: string[] = [];
      const x0 = bx * board;
      const y0 = by * board;
      const bw = Math.min(board, pattern.width - x0);
      const bh = Math.min(board, pattern.height - y0);

      ops.push("0.1 0.1 0.1 rg");
      ops.push(`BT /F1 11 Tf ${px(15)} ${py(16)} Td (${safeTitle} - 1:1 Pegboard Tile (${bx + 1}, ${by + 1}) of (${pattern.boardsX} x ${pattern.boardsY})) Tj ET`);
      ops.push(`BT /F1 8 Tf ${px(15)} ${py(22)} Td (Print at 100% / Actual Size and place directly under a clear ${board}x${board} pegboard. Pitch: ${pitch.toFixed(1)} mm) Tj ET`);

      // 50 mm calibration ruler
      ops.push("0.1 0.1 0.1 RG 0.7 w");
      ops.push(`${px(15)} ${py(29)} m ${px(65)} ${py(29)} l S`);
      for (let m = 0; m <= 50; m += 10) {
        ops.push(`${px(15 + m)} ${py(27)} m ${px(15 + m)} ${py(31)} l S`);
      }
      ops.push(`BT /F1 7 Tf ${px(68)} ${py(30)} Td (50 mm check bar) Tj ET`);

      const tileWMm = bw * pitch;
      const startX = Math.max(15, (pageWMm - tileWMm) * 0.5);
      const startY = 40;

      for (let y = 0; y < bh; y++) {
        for (let x = 0; x < bw; x++) {
          const ci = pattern.cells[(y0 + y) * pattern.width + (x0 + x)];
          const cellX = startX + x * pitch;
          const cellY = startY + y * pitch;
          if (ci >= 0) {
            const entry = pattern.legend[ci];
            const c = entry.color;
            ops.push(`${(c.r / 255).toFixed(3)} ${(c.g / 255).toFixed(3)} ${(c.b / 255).toFixed(3)} rg`);
            ops.push(`${px(cellX + 0.35)} ${py(cellY + pitch - 0.35)} ${((pitch - 0.7) * PT_PER_MM).toFixed(2)} ${((pitch - 0.7) * PT_PER_MM).toFixed(2)} re f`);
            if (pitch >= 4.0) {
              const lum = 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
              ops.push(lum > 145 ? "0.1 0.1 0.1 rg" : "1 1 1 rg");
              ops.push(`BT /F1 6 Tf ${px(cellX + pitch * 0.35)} ${py(cellY + pitch * 0.68)} Td (${entry.symbol}) Tj ET`);
            }
          }
        }
      }

      // Grid lines
      ops.push("0.75 0.75 0.8 RG 0.3 w");
      for (let x = 0; x <= bw; x++) {
        ops.push(`${px(startX + x * pitch)} ${py(startY)} m ${px(startX + x * pitch)} ${py(startY + bh * pitch)} l S`);
      }
      for (let y = 0; y <= bh; y++) {
        ops.push(`${px(startX)} ${py(startY + y * pitch)} m ${px(startX + bw * pitch)} ${py(startY + y * pitch)} l S`);
      }

      pagesOps.push(ops.join("\n"));
    }
  }

  // Assemble valid multi-page PDF 1.4
  const objects: string[] = [];
  const pageCount = pagesOps.length;
  // Obj 1: Catalog, Obj 2: Pages, Obj 3: Helvetica Font, then pairs (Page, Content) starting at Obj 4
  const pageIds = Array.from({ length: pageCount }, (_, i) => `${4 + i * 2} 0 R`).join(" ");
  objects.push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  objects.push(`2 0 obj\n<< /Type /Pages /Kids [${pageIds}] /Count ${pageCount} >>\nendobj\n`);
  objects.push("3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n");

  for (let i = 0; i < pageCount; i++) {
    const pageObjId = 4 + i * 2;
    const contentObjId = 5 + i * 2;
    const stream = pagesOps[i];
    objects.push(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWPt.toFixed(2)} ${pageHPt.toFixed(2)}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`,
    );
    objects.push(`${contentObjId} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`);
  }

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }
  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return strToU8(pdf);
}

/** Export bead pattern CSV shopping list. */
export function buildBeadShoppingCsv(pattern: BeadPattern, brand: BeadBrand): string {
  const lines = ["Symbol,Brand,Code,ColorName,Hex,Count"];
  for (const entry of pattern.legend) {
    lines.push(`${entry.symbol},${brand.toUpperCase()},${entry.color.code},"${entry.color.name}",${entry.color.hex},${entry.count}`);
  }
  return `${lines.join("\n")}\n`;
}

export type BeadExportKind = "pdf" | "png" | "zip";

export async function exportBeadOutput(
  pattern: BeadPattern,
  config: BeadConfig,
  kind: BeadExportKind,
  rawName: string,
): Promise<{ bytes: Uint8Array; filename: string; mime: string }> {
  const stem = rawName.replace(/[^\p{L}\p{N}_-]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 48) || `${config.brand}-bead-pattern`;

  if (kind === "pdf") {
    return {
      bytes: buildBeadPatternPdf(pattern, config, stem),
      filename: `${stem}-${config.brand}-1to1-pegboard.pdf`,
      mime: "application/pdf",
    };
  }

  const chartCanvas = renderBeadChartCanvas(pattern, config.brand, true);
  const pngBlob = await new Promise<Blob | null>((resolve) => chartCanvas.toBlob(resolve, "image/png"));
  if (!pngBlob) throw new Error("Could not encode pattern chart PNG");
  const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());

  if (kind === "png") {
    return {
      bytes: pngBytes,
      filename: `${stem}-${config.brand}-chart.png`,
      mime: "image/png",
    };
  }

  const files: Record<string, Uint8Array> = {
    [`${stem}-1to1-pegboard.pdf`]: buildBeadPatternPdf(pattern, config, stem),
    [`${stem}-pattern-chart.png`]: pngBytes,
    [`${stem}-shopping-list.csv`]: strToU8(buildBeadShoppingCsv(pattern, config.brand)),
    "README.txt": strToU8(
      [
        `Almighty ${config.brand.toUpperCase()} Fuse Bead / Cross-Stitch Pattern`,
        `Grid: ${pattern.width} x ${pattern.height} (${pattern.totalBeads} total, ${pattern.legend.length} colors)`,
        `Pegboards needed (${config.boardSize}x${config.boardSize}): ${pattern.boardsX} x ${pattern.boardsY} (${pattern.totalBoards} boards)`,
        `Finished physical size (${config.pitchMm.toFixed(1)} mm pitch): ${pattern.physicalWidthMm} x ${pattern.physicalHeightMm} mm`,
        `Print the PDF at 100% / Actual Size and verify the 50 mm scale bar before placing it under a clear pegboard.`,
        `Made with Almighty (https://almighty.you/bead-pattern-maker)`,
      ].join("\n"),
    ),
  };

  return {
    bytes: zipSync(files, { level: 0 }),
    filename: `${stem}-${config.brand}-pattern-pack.zip`,
    mime: "application/zip",
  };
}
