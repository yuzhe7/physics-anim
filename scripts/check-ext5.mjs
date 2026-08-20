/**
 * check-ext5.mjs — 圆弧轨道自测：轨道解析、沿轨运动、半径约束、渲染
 * 运行：node scripts/check-ext5.mjs
 */
import { sanitizeScene } from '../js/scene.js';
import { PhysicsWorld } from '../js/physics.js';
import { SAMPLES } from '../js/sample-scenes.js';
import { buildSceneFromRecognition } from '../js/templates.js';
import { Renderer } from '../js/renderer.js';

const noop = () => {};
const mkCtx = () => new Proxy({}, {
  get: (t, p) => (p === 'measureText' ? () => ({ width: 10 }) : (p in t ? t[p] : (t[p] = noop))),
  set: (t, p, v) => { t[p] = v; return true; },
});
const fakeCanvas = { getContext: () => mkCtx(), style: {}, width: 0, height: 0 };
globalThis.window = { devicePixelRatio: 2 };

let failed = 0;
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  → ' + detail : ''}`);
  if (!cond) failed++;
}

/* 1. 轨道场景解析 */
const scene = sanitizeScene(SAMPLES.find(s => s.id === 'track-arc').scene);
check('轨道解析成功（arc, r=4）', scene.track && scene.track.type === 'arc' && scene.track.radius === 4);
check('轨道物体 motion.type=track', scene.objects[0].motion.type === 'track');

/* 2. 沿轨运动：位置始终在圆弧上 */
{
  const w = new PhysicsWorld(scene);
  const b = w.bodies.get('ball1');
  const c = scene.track.center, R = scene.track.radius;
  let maxDrift = 0;
  for (let i = 0; i < 240 * 3; i++) {
    w.step(1 / 240);
    const dr = Math.abs(Math.hypot(b.pos.x - c.x, b.pos.y - c.y) - R);
    if (dr > maxDrift) maxDrift = dr;
  }
  check('小球始终在轨道圆弧上（半径偏差<0.01m）', maxDrift < 0.01, `maxDrift=${maxDrift.toFixed(4)}`);
}

/* 3. 角度约束在 [90°, 270°] 内 */
{
  const w = new PhysicsWorld(scene);
  const b = w.bodies.get('ball1');
  const start = scene.track.startAngle * Math.PI / 180;
  const end = scene.track.endAngle * Math.PI / 180;
  let inRange = true;
  for (let i = 0; i < 240 * 6; i++) {
    w.step(1 / 240);
    if (b.trackAngle < start - 1e-6 || b.trackAngle > end + 1e-6) { inRange = false; break; }
  }
  check('小球角度始终在轨道范围内', inRange, `angle=${(b.trackAngle * 180 / Math.PI).toFixed(1)}°`);
}

/* 4. 模板生成轨道场景 */
{
  const s = sanitizeScene(buildSceneFromRecognition({
    problemType: 'track', params: { radius: 5, startAngle: 0, endAngle: 180, initialAngle: 30, objects: [{ name: '小球', mass: 1 }] },
  }));
  check('模板生成轨道场景', s.track && s.track.radius === 5 && s.objects[0].motion.type === 'track');
}

/* 5. 渲染轨道不抛错 */
{
  const renderer = new Renderer(fakeCanvas);
  renderer.resize(900, 560);
  let err = null;
  try {
    const w = new PhysicsWorld(scene);
    renderer.computeView(scene);
    for (let i = 0; i < 30; i++) {
      w.step(1 / 30);
      renderer.render(w.getSnapshot(1), scene);
    }
  } catch (e) { err = e; }
  check('轨道渲染不抛错', err === null, err ? err.message : '');
}

console.log(failed === 0 ? '\n✅ 圆弧轨道验证通过' : `\n❌ ${failed} 项失败`);
process.exit(failed === 0 ? 0 : 1);
