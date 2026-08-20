/**
 * check-ext3.mjs — 体验升级自测：插值、角度平滑、坐标变换往返、缩放平移
 * 运行：node scripts/check-ext3.mjs
 */
import { sanitizeScene } from '../js/scene.js';
import { PhysicsWorld } from '../js/physics.js';
import { SAMPLES } from '../js/sample-scenes.js';
import { Renderer } from '../js/renderer.js';

const noop = () => {};
const mkCtx = () => new Proxy({}, {
  get: (t, p) => {
    if (p === 'measureText') return () => ({ width: 10 });
    if (!(p in t)) t[p] = noop;
    return t[p];
  },
  set: (t, p, v) => { t[p] = v; return true; },
});
const fakeCanvas = { getContext: () => mkCtx(), style: {}, width: 0, height: 0 };
globalThis.window = { devicePixelRatio: 2 };

let failed = 0;
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  → ' + detail : ''}`);
  if (!cond) failed++;
}

/* 1. 帧间插值：alpha=0.5 时位置为前后中间值 */
{
  const scene = sanitizeScene(SAMPLES.find(s => s.id === 'projectile').scene);
  const w = new PhysicsWorld(scene);
  const b = w.bodies.get('ball1');
  w.step(1 / 120); // 步进一次，产生 prev/cur
  const cur = w.getSnapshot(1).objects[0].pos;
  const mid = w.getSnapshot(0.5).objects[0].pos;
  const prev = { x: b.prevPos.x, y: b.prevPos.y };
  check('插值 alpha=0.5 为前后中间值', Math.abs(mid.x - (prev.x + cur.x) / 2) < 1e-9, `mid.x=${mid.x.toFixed(4)}`);
}

/* 2. 角度平滑：斜面物块贴合斜面 */
{
  const scene = sanitizeScene(SAMPLES.find(s => s.id === 'incline').scene);
  const w = new PhysicsWorld(scene);
  const b = w.bodies.get('block1');
  for (let i = 0; i < 240; i++) w.step(1 / 240); // 模拟 1 秒
  const ang = w.getSnapshot(1).objects[0].angle;
  check('斜面物块角度贴合斜面（≈-30°）', Math.abs(ang - (-30)) < 3, `angle=${ang.toFixed(1)}°`);
}

/* 3. 坐标变换往返 + 缩放平移 */
{
  const renderer = new Renderer(fakeCanvas);
  renderer.resize(900, 560);
  const scene = sanitizeScene(SAMPLES.find(s => s.id === 'projectile').scene);
  renderer.computeView(scene);

  // 往返：世界 → 屏幕 → 世界
  const w0 = { x: 3.5, y: 2.5 };
  const s = renderer.toScreen(w0.x, w0.y);
  const w1 = renderer.screenToWorld(s.x, s.y);
  check('坐标变换往返一致', Math.abs(w1.x - w0.x) < 1e-6 && Math.abs(w1.y - w0.y) < 1e-6, `(${w1.x.toFixed(4)},${w1.y.toFixed(4)})`);

  // 缩放后往返仍一致
  renderer.zoomBy(2.0);
  const s2 = renderer.toScreen(w0.x, w0.y);
  const w2 = renderer.screenToWorld(s2.x, s2.y);
  check('缩放后往返仍一致', Math.abs(w2.x - w0.x) < 1e-6 && Math.abs(w2.y - w0.y) < 1e-6, '');

  // 平移后往返仍一致
  renderer.panBy(40, -25);
  const s3 = renderer.toScreen(w0.x, w0.y);
  const w3 = renderer.screenToWorld(s3.x, s3.y);
  check('平移后往返仍一致', Math.abs(w3.x - w0.x) < 1e-6 && Math.abs(w3.y - w0.y) < 1e-6, '');

  // 缩放使屏幕距离变大
  renderer.resetView();
  const base = Math.abs(renderer.toScreen(1, 0).x - renderer.toScreen(0, 0).x);
  renderer.zoomBy(2.0);
  const zoomed = Math.abs(renderer.toScreen(1, 0).x - renderer.toScreen(0, 0).x);
  check('缩放 2x 后 1 米对应像素翻倍', Math.abs(zoomed / base - 2) < 1e-6, `${base.toFixed(1)} → ${zoomed.toFixed(1)}px`);
}

/* 4. 渲染冒烟：含旋转/插值快照 */
{
  const renderer = new Renderer(fakeCanvas);
  renderer.resize(900, 560);
  let err = null;
  try {
    for (const id of ['incline', 'projectile', 'spring-oscillator']) {
      const scene = sanitizeScene(SAMPLES.find(s => s.id === id).scene);
      const w = new PhysicsWorld(scene);
      renderer.computeView(scene);
      for (let i = 0; i < 20; i++) {
        w.step(1 / 60);
        renderer.render(w.getSnapshot(0.5), scene);
      }
    }
  } catch (e) { err = e; }
  check('旋转/插值渲染不抛错', err === null, err ? err.message : '');
}

console.log(failed === 0 ? '\n✅ 体验升级验证通过' : `\n❌ ${failed} 项失败`);
process.exit(failed === 0 ? 0 : 1);
