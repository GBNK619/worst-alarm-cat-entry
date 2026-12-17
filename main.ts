// World's Worst Alarm Clock: Wake the Cat
// A hopeless little red alarm clock throws everything it has at a giant
// orange cat that simply will not wake up — worse, the cat's paw has
// flopped over one bell and muffled it. No text anywhere in the image:
// the gag is pure pose. Flat editorial cartoon, thick ink outlines,
// limited palette, rendered with 2x supersampling for clean edges.
// Node-only (node:fs / node:path / node:zlib), no dependencies,
// fully deterministic: no Math.random, no Date.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

// ---------------------------------------------------------------- canvas
const W = 1024;
const H = 1024;
const SS = 2; // supersample factor; final image is the 2x2 average
const SW = W * SS;
const SH = H * SS;
const pixels = new Uint8ClampedArray(SW * SH * 4);

type Col = [number, number, number];

const INK: Col = [26, 24, 46]; // outline / near-black plum-navy
const NAVY: Col = [17, 34, 57];
const TEAL: Col = [21, 74, 84];
const FLOOR: Col = [40, 33, 66];
const PLUM: Col = [112, 57, 97];
const PLUM_DARK: Col = [84, 40, 76];
const CREAM: Col = [255, 244, 216];
const SUN: Col = [255, 226, 140];
const SKY: Col = [252, 217, 155];
const ORANGE: Col = [250, 160, 60]; // brightened for thumbnail contrast vs the navy room
const ORANGE_LIGHT: Col = [255, 176, 92];
const ORANGE_DARK: Col = [199, 102, 33];
const PINK: Col = [244, 130, 150];
const RED: Col = [216, 54, 58];
const RED_DARK: Col = [168, 36, 48];
const YELLOW: Col = [250, 196, 64];
const DROP: Col = [140, 220, 232];

function paint(x: number, y: number, c: Col, a: number): void {
  if (x < 0 || y < 0 || x >= SW || y >= SH || a <= 0) return;
  const i = (y * SW + x) * 4;
  const keep = 1 - a;
  pixels[i] = c[0] * a + pixels[i] * keep;
  pixels[i + 1] = c[1] * a + pixels[i + 1] * keep;
  pixels[i + 2] = c[2] * a + pixels[i + 2] * keep;
  pixels[i + 3] = 255;
}

// Every helper below works in the 1024x1024 design space; the bounding
// box scan converts to supersampled pixels and tests pixel centres.
function scan(
  minX: number, minY: number, maxX: number, maxY: number,
  inside: (x: number, y: number) => boolean, c: Col, a = 1,
): void {
  const x0 = Math.max(0, Math.floor(minX * SS));
  const y0 = Math.max(0, Math.floor(minY * SS));
  const x1 = Math.min(SW - 1, Math.ceil(maxX * SS));
  const y1 = Math.min(SH - 1, Math.ceil(maxY * SS));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (inside((x + 0.5) / SS, (y + 0.5) / SS)) paint(x, y, c, a);
    }
  }
}

function rect(x: number, y: number, w: number, h: number, c: Col, a = 1): void {
  scan(x, y, x + w, y + h, (px, py) => px >= x && px < x + w && py >= y && py < y + h, c, a);
}

function ellipse(cx: number, cy: number, rx: number, ry: number, rot: number, c: Col, a = 1): void {
  const reach = Math.max(rx, ry) + 2;
  const cos = Math.cos(-rot);
  const sin = Math.sin(-rot);
  scan(cx - reach, cy - reach, cx + reach, cy + reach, (px, py) => {
    const dx = px - cx;
    const dy = py - cy;
    const lx = dx * cos - dy * sin;
    const ly = dx * sin + dy * cos;
    return (lx * lx) / (rx * rx) + (ly * ly) / (ry * ry) <= 1;
  }, c, a);
}

function disc(cx: number, cy: number, r: number, c: Col, a = 1): void {
  ellipse(cx, cy, r, r, 0, c, a);
}

// Shape plus the consistent thick ink outline used across the whole cast.
function blob(cx: number, cy: number, rx: number, ry: number, rot: number, c: Col, ow = 7): void {
  ellipse(cx, cy, rx + ow, ry + ow, rot, INK);
  ellipse(cx, cy, rx, ry, rot, c);
}

function polygon(points: Array<[number, number]>, c: Col, a = 1): void {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of points) {
    minX = Math.min(minX, x); minY = Math.min(minY, y);
    maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
  }
  scan(minX, minY, maxX, maxY, (px, py) => {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [xi, yi] = points[i];
      const [xj, yj] = points[j];
      if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) {
        inside = !inside;
      }
    }
    return inside;
  }, c, a);
}

function segment(x1: number, y1: number, x2: number, y2: number, w: number, c: Col, a = 1): void {
  const hw = w / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy || 1;
  scan(
    Math.min(x1, x2) - hw - 2, Math.min(y1, y2) - hw - 2,
    Math.max(x1, x2) + hw + 2, Math.max(y1, y2) + hw + 2,
    (px, py) => {
      let t = ((px - x1) * dx + (py - y1) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const qx = x1 + t * dx - px;
      const qy = y1 + t * dy - py;
      return qx * qx + qy * qy <= hw * hw;
    }, c, a,
  );
}

function stroke(points: Array<[number, number]>, w: number, c: Col, a = 1): void {
  for (let i = 0; i + 1 < points.length; i++) {
    segment(points[i][0], points[i][1], points[i + 1][0], points[i + 1][1], w, c, a);
  }
}

// Outlined polygon: fill, then ink stroke around the closed edge.
function outlinedPolygon(points: Array<[number, number]>, c: Col, ow = 7): void {
  polygon(points, c);
  stroke([...points, points[0]], ow, INK);
}

// Stroked arc; angles in radians, 0 = east, clockwise (screen y is down).
function arc(cx: number, cy: number, r: number, start: number, end: number, w: number, c: Col, a = 1): void {
  const hw = w / 2;
  scan(cx - r - hw - 2, cy - r - hw - 2, cx + r + hw + 2, cy + r + hw + 2, (px, py) => {
    const dx = px - cx;
    const dy = py - cy;
    if (Math.abs(Math.sqrt(dx * dx + dy * dy) - r) > hw) return false;
    let ang = Math.atan2(dy, dx);
    let e = end;
    while (e < start) e += Math.PI * 2;
    while (ang < start) ang += Math.PI * 2;
    while (ang >= start + Math.PI * 2) ang -= Math.PI * 2;
    return ang >= start && ang <= e;
  }, c, a);
}

// Flying sweat drop: round body with a pointed top, tilted by `tilt`.
function sweatDrop(cx: number, cy: number, size: number, tilt: number): void {
  const tipX = cx + Math.sin(tilt) * size * 1.9;
  const tipY = cy - Math.cos(tilt) * size * 1.9;
  polygon([[tipX, tipY], [cx - size * 0.85, cy + size * 0.35], [cx + size * 0.85, cy + size * 0.35]], DROP);
  disc(cx, cy + size * 0.3, size * 0.85, DROP);
  disc(cx - size * 0.3, cy + size * 0.1, size * 0.28, CREAM, 0.85);
}

// ------------------------------------------------------------------ room
// Navy-to-teal dawn gradient.
for (let y = 0; y < H; y++) {
  const t = y / H;
  rect(0, y, W, 1, [
    Math.round(NAVY[0] + (TEAL[0] - NAVY[0]) * t),
    Math.round(NAVY[1] + (TEAL[1] - NAVY[1]) * t),
    Math.round(NAVY[2] + (TEAL[2] - NAVY[2]) * t),
  ]);
}
// A few leftover stars on the left, fading as morning wins.
for (const [sx, sy, sr] of [[90, 90, 5], [210, 150, 4], [330, 80, 5], [450, 140, 4], [150, 260, 4], [390, 240, 3]] as const) {
  disc(sx, sy, sr, CREAM, 0.55);
}

// Big arched window, upper right, with the pale sunrise inside it.
function arch(cx: number, top: number, halfW: number, bottom: number): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= 28; i++) {
    const ang = Math.PI + (i / 28) * Math.PI;
    pts.push([cx + Math.cos(ang) * halfW, top + halfW + Math.sin(ang) * halfW]);
  }
  pts.push([cx + halfW, bottom], [cx - halfW, bottom]);
  return pts;
}
polygon(arch(790, 40, 192, 438), INK);
polygon(arch(790, 54, 178, 424), CREAM);
polygon(arch(790, 68, 164, 410), SKY);
disc(790, 336, 96, SUN); // sun still low in the arch
disc(790, 336, 96, SUN, 0.0);
arc(790, 336, 96, Math.PI, Math.PI * 2, 6, ORANGE_DARK, 0.55);
segment(790, 82, 790, 410, 10, CREAM); // window mullions
segment(632, 300, 948, 300, 10, CREAM);
segment(790, 82, 790, 410, 3, INK, 0.35);
segment(632, 300, 948, 300, 3, INK, 0.35);
// Soft diagonal light spilling down-left across the room.
polygon([[640, 420], [950, 420], [560, 1024], [180, 1024]], SUN, 0.07);
polygon([[700, 420], [860, 420], [430, 1024], [300, 1024]], SUN, 0.06);

// Floor and the big plum rug the cat has claimed.
rect(0, 786, W, H - 786, FLOOR);
segment(0, 786, W, 786, 6, INK, 0.6);
ellipse(668, 852, 398, 134, 0, INK);
ellipse(668, 852, 390, 127, 0, PLUM);
ellipse(668, 852, 330, 100, 0, PLUM_DARK, 0.55);
ellipse(668, 856, 300, 88, 0, PLUM, 0.8);
// Ground shadows.
ellipse(680, 888, 330, 62, 0, INK, 0.35);
ellipse(218, 852, 165, 34, 0, INK, 0.35);

// ------------------------------------------------------------- giant cat
// Curled tail first, sweeping around the right side of the rug.
const tail: Array<[number, number]> = [
  [905, 700], [962, 762], [948, 838], [862, 884], [762, 888],
];
stroke(tail, 62, INK);
stroke(tail, 46, ORANGE);
segment(940, 790, 900, 822, 16, ORANGE_DARK); // tail stripes
segment(878, 856, 838, 838, 16, ORANGE_DARK);
disc(762, 888, 24, CREAM); // pale tail tip

// Hind legs stretched out in total relaxation.
blob(888, 782, 98, 47, -0.42, ORANGE);
blob(782, 856, 92, 42, 0.16, ORANGE_LIGHT);
segment(922, 748, 946, 782, 6, INK, 0.7); // toe separations
segment(896, 736, 916, 774, 6, INK, 0.7);
segment(824, 832, 842, 868, 6, INK, 0.7);

// The enormous body, rolled onto its back, belly to the ceiling.
blob(692, 628, 332, 242, -0.14, ORANGE, 9);
ellipse(716, 566, 270, 150, -0.14, ORANGE_LIGHT, 0.5); // top light
// Dark tabby stripes down the flank.
arc(880, 560, 120, -0.5, 0.75, 20, ORANGE_DARK, 0.9);
arc(915, 600, 105, -0.45, 0.8, 18, ORANGE_DARK, 0.9);
arc(620, 430, 150, -1.25, -0.55, 18, ORANGE_DARK, 0.85);
// Big cream belly, rising with each unbothered breath.
blob(700, 672, 208, 152, -0.1, CREAM, 6);
arc(700, 672, 26, 0.4, Math.PI * 1.7, 6, ORANGE_DARK, 0.65); // belly-button swirl
// One front paw draped contentedly across the belly.
blob(612, 612, 76, 44, 0.55, ORANGE);
disc(566, 650, 13, PINK, 0.9);
disc(592, 664, 11, PINK, 0.9);

// Ears, drawn before the head so their bases tuck underneath.
outlinedPolygon([[452, 392], [486, 252], [578, 344]], ORANGE, 8);
outlinedPolygon([[592, 338], [692, 244], [724, 386]], ORANGE, 8);
polygon([[486, 356], [504, 292], [548, 340]], PINK);
polygon([[624, 330], [678, 286], [692, 356]], PINK);

// Head, blissfully asleep.
blob(572, 472, 158, 146, 0.05, ORANGE, 9);
ellipse(572, 540, 104, 72, 0, CREAM, 0.92); // pale muzzle patch
// Forehead stripes.
segment(530, 344, 524, 392, 15, ORANGE_DARK);
segment(576, 338, 576, 390, 15, ORANGE_DARK);
segment(620, 348, 630, 394, 15, ORANGE_DARK);
// Closed, curved, utterly content eyes.
arc(498, 462, 36, Math.PI * 0.12, Math.PI * 0.88, 10, INK);
arc(648, 462, 36, Math.PI * 0.12, Math.PI * 0.88, 10, INK);
// Pink nose and a tiny satisfied smile.
ellipse(573, 512, 21, 15, 0, PINK);
arc(552, 522, 22, Math.PI * 0.05, Math.PI * 0.8, 7, INK);
arc(596, 522, 22, Math.PI * 0.2, Math.PI * 0.95, 7, INK);
// Blush and whiskers.
ellipse(462, 522, 30, 17, -0.2, PINK, 0.55);
ellipse(686, 522, 30, 17, 0.2, PINK, 0.55);
stroke([[492, 512], [404, 492]], 5, INK, 0.75);
stroke([[494, 534], [410, 540]], 5, INK, 0.75);
stroke([[656, 512], [744, 492]], 5, INK, 0.75);
stroke([[654, 534], [738, 540]], 5, INK, 0.75);
// Transparent sleep bubbles drifting from the nose (no letters, ever).
for (const [bx, by, br] of [[516, 438, 15], [478, 398, 22], [430, 348, 30]] as const) {
  disc(bx, by, br, DROP, 0.28);
  arc(bx, by, br, 0, Math.PI * 2, 4, CREAM, 0.8);
  disc(bx - br * 0.35, by - br * 0.35, br * 0.22, CREAM, 0.9);
}

// ------------------------------------------------------- hopeless clock
const CX = 218;
const CY = 628;
// Braced little legs, leaning into the effort.
segment(152, 748, 106, 834, 20, INK);
segment(152, 748, 106, 834, 12, RED_DARK);
segment(288, 748, 338, 828, 20, INK);
segment(288, 748, 338, 828, 12, RED_DARK);
blob(100, 842, 34, 15, 0.1, RED);
blob(346, 836, 34, 15, -0.1, RED);

// Left arm raised high, gripping a small hammer.
segment(92, 612, 52, 508, 17, INK);
segment(52, 508, 34, 428, 13, PLUM_DARK); // handle
outlinedPolygon([[2, 396], [84, 382], [92, 434], [10, 448]], [150, 158, 178], 7);
disc(52, 508, 14, RED); // fist

// Bell stems and bells. The right bell is about to be muffled by paw.
segment(150, 508, 128, 470, 14, INK);
segment(288, 508, 306, 470, 14, INK);
blob(124, 474, 64, 47, -0.62, RED, 8); // left bell, cracked from overuse
ellipse(104, 452, 24, 13, -0.62, CREAM, 0.5);
stroke([[140, 438], [122, 464], [142, 482], [120, 506]], 6, INK); // crack
blob(308, 474, 64, 47, 0.62, YELLOW, 8); // right bell (doomed)
disc(96, 428, 13, YELLOW);
disc(96, 428, 13, INK, 0.0);
arc(96, 428, 13, 0, Math.PI * 2, 5, INK);

// Round red body, cream face.
blob(CX, CY, 150, 150, 0, RED, 9);
disc(CX, CY, 121, CREAM);
arc(CX, CY, 121, 0, Math.PI * 2, 5, RED_DARK, 0.7);
ellipse(CX - 62, CY - 92, 52, 26, -0.7, CREAM, 0.35); // rim shine
// Marker dots only — no numerals on this clock.
for (let i = 0; i < 12; i++) {
  const ang = (i / 12) * Math.PI * 2 - Math.PI / 2;
  disc(CX + Math.cos(ang) * 104, CY + Math.sin(ang) * 104, i % 3 === 0 ? 8 : 5, INK);
}
// Hands pointing at morning: hour near seven, minute just past twelve.
segment(CX, CY + 4, CX - 44, CY + 40, 13, INK);
segment(CX, CY + 4, CX + 16, CY - 66, 10, INK);
disc(CX, CY + 4, 11, RED);

// Panicked bulging eyes, staring at the unmoving cat.
blob(166, 574, 35, 39, 0, [255, 255, 255], 6);
blob(268, 574, 35, 39, 0, [255, 255, 255], 6);
disc(182, 562, 11, INK); // pupils dragged up-right toward the cat
disc(284, 562, 11, INK);
disc(186, 558, 4, CREAM);
disc(288, 558, 4, CREAM);
segment(128, 520, 196, 540, 11, INK); // desperate brows
segment(306, 520, 240, 540, 11, INK);
// Wide-open shouting mouth.
blob(CX, CY + 66, 36, 44, 0, [122, 26, 40], 6);
ellipse(CX, CY + 88, 24, 17, 0, PINK); // tongue
rect(CX - 30, CY + 28, 60, 13, CREAM); // top teeth

// Right arm thrusting a little yellow trumpet at the cat's ear.
segment(348, 668, 404, 618, 17, INK);
disc(404, 618, 14, RED); // fist on the trumpet
outlinedPolygon([[392, 606], [512, 540], [528, 634]], YELLOW, 7);
blob(522, 587, 26, 52, 0.32, YELLOW, 7); // flared bell of the trumpet
ellipse(528, 587, 13, 34, 0.32, ORANGE_DARK);
segment(404, 618, 446, 596, 10, ORANGE_DARK); // valves
segment(424, 606, 462, 582, 10, ORANGE_DARK);
// Vibration arcs: effort radiating off the clock and trumpet.
arc(566, 587, 34, -0.9, 0.9, 7, CREAM, 0.85);
arc(584, 587, 56, -0.85, 0.85, 7, CREAM, 0.55);
arc(CX, CY, 178, Math.PI * 0.72, Math.PI * 1.28, 8, CREAM, 0.8);
arc(CX, CY, 204, Math.PI * 0.78, Math.PI * 1.22, 8, CREAM, 0.5);
arc(124, 474, 86, Math.PI * 0.9, Math.PI * 1.55, 7, CREAM, 0.7);
// Sweat flying in every direction.
sweatDrop(58, 452, 17, -0.7);
sweatDrop(352, 412, 15, 0.8);
sweatDrop(88, 706, 14, -1.1);
sweatDrop(366, 726, 13, 1.0);
sweatDrop(214, 396, 13, 0.15);

// ------------------------- the gag: one sleepy paw muffles the bell
segment(512, 552, 322, 478, 88, INK);
segment(512, 552, 322, 478, 70, ORANGE);
segment(452, 522, 420, 500, 15, ORANGE_DARK); // stripe on the stretched arm
blob(298, 466, 76, 58, -0.28, ORANGE, 8); // paw flopped over the bell
ellipse(262, 492, 17, 13, -0.3, PINK); // toe beans peeking out
ellipse(298, 502, 19, 14, 0, PINK);
ellipse(334, 492, 17, 13, 0.3, PINK);
segment(268, 448, 282, 476, 6, INK, 0.65); // toe separations
segment(312, 442, 318, 472, 6, INK, 0.65);

// ------------------------------------------- failed props on the floor
// Snapped feather tickler.
segment(386, 918, 500, 892, 9, CREAM);
segment(532, 886, 604, 872, 9, CREAM);
ellipse(420, 896, 52, 17, -0.5, TEAL);
ellipse(448, 884, 46, 15, -0.5, DROP, 0.85);
ellipse(574, 858, 38, 13, -0.45, TEAL);
segment(386, 918, 500, 892, 4, INK, 0.6);
// Overturned cymbal, dented and done.
blob(128, 916, 82, 23, 0.04, YELLOW, 7);
blob(128, 904, 34, 17, 0, YELLOW, 6);
stroke([[84, 912], [116, 922], [150, 910]], 5, ORANGE_DARK);

// ------------------------------------------------------------ PNG output
function downsample(): Uint8ClampedArray {
  const out = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const oi = (y * W + x) * 4;
      for (let ch = 0; ch < 4; ch++) {
        let sum = 0;
        for (let dy = 0; dy < SS; dy++) {
          for (let dx = 0; dx < SS; dx++) {
            sum += pixels[((y * SS + dy) * SW + x * SS + dx) * 4 + ch];
          }
        }
        out[oi + ch] = sum / (SS * SS);
      }
    }
  }
  return out;
}

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(data: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePng(rgba: Uint8ClampedArray): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type: RGBA
  const stride = 1 + W * 4;
  const raw = Buffer.alloc(H * stride);
  for (let y = 0; y < H; y++) {
    raw[y * stride] = 0; // filter type: none
    Buffer.from(rgba.buffer, rgba.byteOffset + y * W * 4, W * 4)
      .copy(raw, y * stride + 1);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "entry.png"), encodePng(downsample()));
