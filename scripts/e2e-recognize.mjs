/**
 * e2e-recognize.mjs — 端到端识别测试
 * 生成一张「斜面上物块受向右上拉力」示意图 → 发送智谱 glm-4v-flash → 校验输出场景
 * 运行：node scripts/e2e-recognize.mjs
 */
import zlib from 'node:zlib';
import { recognizeScene } from '../js/llm.js';

const KEY = process.env.ZHIPU_KEY || '';
if (!KEY) {
  console.error('请先设置环境变量 ZHIPU_KEY，例如：$env:ZHIPU_KEY="你的key"');
  process.exit(1);
}
const CFG = { baseUrl: 'https://open.bigmodel.cn/api/paas/v4', apiKey: KEY, model: 'glm-4v-flash' };

/* ---------- 最小 PNG 编码器 ---------- */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}
function encodePNG(w, h, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  const stride = w * 4 + 1;
  const raw = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) { raw[y * stride] = 0; rgba.copy(raw, y * stride + 1, y * w * 4, (y + 1) * w * 4); }
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

/* ---------- 简单画布 ---------- */
const W = 512, H = 384;
const px = Buffer.alloc(W * H * 4);
function setP(x, y, r, g, b) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 4;
  px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = 255;
}
function fillRect(x0, y0, x1, y1, r, g, b) {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) setP(x, y, r, g, b);
}
function line(x0, y0, x1, y1, r, g, b, thick = 3) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 0; i <= steps; i++) {
    const x = Math.round(x0 + (x1 - x0) * i / steps);
    const y = Math.round(y0 + (y1 - y0) * i / steps);
    for (let dx = -thick; dx <= thick; dx++) for (let dy = -thick; dy <= thick; dy++) setP(x + dx, y + dy, r, g, b);
  }
}

/* ---------- 绘制示意图 ---------- */
fillRect(0, 0, W, H, 255, 255, 255);          // 白底
// 斜面：从左上(60,90)到右下(450,315)，斜率≈0.577=tan30°，左高右低
const sx0 = 60, sy0 = 90, sx1 = 450, sy1 = 315;
for (let x = 0; x < W; x++) {
  const ySurf = sy0 + (sy1 - sy0) * (x - sx0) / (sx1 - sx0);
  for (let y = Math.round(ySurf); y < H; y++) setP(x, y, 160, 160, 170); // 灰色斜面体
}
line(sx0, sy0, sx1, sy1, 90, 90, 100, 3);    // 斜面轮廓线
// 蓝色物块：60x40，底边落在斜面上（x=260 处斜面高≈205）
const bx = 230, byTop = 165, bw = 60, bh = 40;
fillRect(bx, byTop, bx + bw, byTop + bh, 70, 120, 230);
// 红色箭头（拉力）向右上方，从物块中心(260,185)到(320,110)
line(260, 185, 320, 110, 230, 60, 60, 4);
line(320, 110, 306, 122, 230, 60, 60, 4);     // 箭头头
line(320, 110, 334, 120, 230, 60, 60, 4);
// 绿色箭头（重力）向下，从(260,185)到(260,245)
line(260, 185, 260, 245, 40, 160, 80, 4);
line(260, 245, 250, 235, 40, 160, 80, 4);
line(260, 245, 270, 235, 40, 160, 80, 4);

const png = encodePNG(W, H, px);
const dataUrl = 'data:image/png;base64,' + png.toString('base64');

/* ---------- 调用识别 ---------- */
console.log('正在调用 glm-4v-flash 识别示意图…');
const res = await recognizeScene(dataUrl, CFG);
if (res.ok) {
  const s = res.scene;
  console.log('✅ 识别成功');
  console.log('  标题:', s.title);
  console.log('  地面:', JSON.stringify(s.ground));
  for (const o of s.objects) {
    console.log('  物体:', o.name, o.shape, `m=${o.mass}kg`, `pos=(${o.position.x},${o.position.y})`);
    console.log('  外力:', o.forces.map(f => `${f.label} ${f.magnitude}N @${f.angle}°`).join('; ') || '(无)');
  }
} else {
  console.log('❌ 识别失败:', res.error);
  if (res.raw) console.log('  原始输出前 400 字:', res.raw.slice(0, 400));
}
