/**
 * check-ext2.mjs — 第二批扩展自测：弹簧简谐、连接体绳约束、渲染冒烟
 * 运行：node scripts/check-ext2.mjs
 */
import { sanitizeScene } from '../js/scene.js';
import { PhysicsWorld } from '../js/physics.js';
import { SAMPLES } from '../js/sample-scenes.js';
import { Renderer } from '../js/renderer.js';

// mock canvas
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

/* 1. 弹簧振子：简谐周期与能量守恒 */
{
  const scene = sanitizeScene(SAMPLES.find(s => s.id === 'spring-oscillator').scene);
  check('弹簧场景解析出 1 根弹簧', scene.springs.length === 1, `springs=${scene.springs.length}`);
  const w = new PhysicsWorld(scene);
  const b = w.bodies.get('block1');
  const T = 2 * Math.PI * Math.sqrt(1 / 20); // 理论周期 ≈1.405s
  const stepsPerPeriod = Math.round(T / (1 / 240));
  for (let i = 0; i < stepsPerPeriod; i++) w.step(1 / 240);
  check('简谐周期正确（一个周期后回到 x≈0）', Math.abs(b.pos.x - 0) < 0.15, `x=${b.pos.x.toFixed(3)} (期望≈0)`);

  // 能量守恒：初始弹性势能 40J，模拟中 TE 应保持
  const teArr = w.history.map(f => f.objects.block1.te);
  const teMax = Math.max(...teArr), teMin = Math.min(...teArr);
  check('弹簧能量守恒（TE 波动<10%）', (teMax - teMin) / 40 < 0.10, `TE∈[${teMin.toFixed(2)},${teMax.toFixed(2)}]`);
}

/* 2. 连接体：绳约束保持距离、整体加速度 */
{
  const scene = sanitizeScene(SAMPLES.find(s => s.id === 'connected-blocks').scene);
  check('连接体场景解析出 1 根绳', scene.ropes.length === 1, `ropes=${scene.ropes.length}`);
  const w = new PhysicsWorld(scene);
  const A = w.bodies.get('A'), B = w.bodies.get('B');
  for (let i = 0; i < 240 * 2; i++) w.step(1 / 240); // 模拟 2 秒
  const dist = Math.hypot(A.pos.x - B.pos.x, A.pos.y - B.pos.y);
  check('绳约束保持距离≈1.5m', Math.abs(dist - 1.5) < 0.08, `d=${dist.toFixed(3)}`);
  check('两物块一起加速（整体 a≈4 m/s²）', Math.abs(A.vel.x - 8) < 0.6 && Math.abs(B.vel.x - 8) < 0.6,
    `vA=${A.vel.x.toFixed(2)}, vB=${B.vel.x.toFixed(2)}`);
}

/* 3. 渲染冒烟：弹簧 + 绳 */
{
  const renderer = new Renderer(fakeCanvas);
  renderer.resize(900, 560);
  let err = null;
  try {
    for (const id of ['spring-oscillator', 'connected-blocks']) {
      const scene = sanitizeScene(SAMPLES.find(s => s.id === id).scene);
      const w = new PhysicsWorld(scene);
      renderer.computeView(scene);
      for (let i = 0; i < 30; i++) {
        w.step(1 / 30);
        renderer.render(w.getSnapshot(), scene);
      }
    }
  } catch (e) { err = e; }
  check('弹簧/绳场景渲染不抛错', err === null, err ? err.message : '');
}

console.log(failed === 0 ? '\n✅ 第二批扩展验证通过' : `\n❌ ${failed} 项失败`);
process.exit(failed === 0 ? 0 : 1);
