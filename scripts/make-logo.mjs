// One-off: crop the Adsidol logo into transparent black/white PNGs.
import sharp from "sharp";
import path from "node:path";

const src = "/Users/himanshucr14/Pitchdeck + case study/Adsidol Logo.png";
const out = path.resolve("public/brand");
const { data, info } = await sharp(src).flatten({background:"#fff"}).greyscale().raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height;
let minx = W, miny = H, maxx = 0, maxy = 0;
const col = new Array(W).fill(0);
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++)
    if (data[y * W + x] < 200) {
      col[x]++;
      if (x < minx) minx = x;
      if (x > maxx) maxx = x;
      if (y < miny) miny = y;
      if (y > maxy) maxy = y;
    }
let x = minx, gapStart = -1;
while (x <= maxx) {
  if (col[x] === 0) { gapStart = x; break; }
  x++;
}
console.log({ minx, miny, maxx, maxy, gapStart });

async function make(box, name, keep = () => true) {
  const { width, height } = box;
  const g = await sharp(src).flatten({background:"#fff"}).extract(box).greyscale().raw().toBuffer();
  for (const [v, suffix] of [[0, "black"], [255, "white"]]) {
    const rgba = Buffer.alloc(width * height * 4);
    for (let i = 0; i < width * height; i++) {
      const a = !keep(i % width, Math.floor(i / width)) ? 0 : Math.min(255, Math.max(0, Math.round(((255 - g[i]) * 255) / 235)));
      rgba[i * 4] = v; rgba[i * 4 + 1] = v; rgba[i * 4 + 2] = v; rgba[i * 4 + 3] = a;
    }
    await sharp(rgba, { raw: { width, height, channels: 4 } }).png().toFile(`${out}/${name}-${suffix}.png`);
  }
}
const pad = 4;
await make({ left: minx - pad, top: miny - pad, width: maxx - minx + 1 + 2 * pad, height: maxy - miny + 1 + 2 * pad }, "adsidol-lockup");
// mark = crescent + fingers + triangle; mask out the "A" of the wordmark that sits below/right of the triangle
const ox = minx - pad, oy = miny - pad;
await make({ left: ox, top: oy, width: 345, height: 340 }, "adsidol-mark", (x, y) => !(x > 285 && y > 150));
