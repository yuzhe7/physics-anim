/**
 * check-ext1.mjs — 第一批扩展自测：曲线图采样、斜抛物理、图表渲染、场景编码
 * 运行：node scripts/check-ext1.mjs
 */
import { sanitizeScene } from '../js/scene.js';
import { PhysicsWorld } from '../js/physics.js';
import { SAMPLES } from '../js/sample-scenes.js';
import { ChartRenderer } from '../js/chart.js';

// mock canvas（measureText 返回 {width}）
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

/* 1. 斜抛物理 */
const scene = sanitizeScene(SAMPLES.find(s => s.id === 'projectile-oblique').scene);
const w = new PhysicsWorld(scene);
const b = w.bodies.get('ball1');
let landT = -1, landX = -1;
for (let i = 0; i < 60 * 6; i++) {
  w.step(1 / 60);
  if (landT < 0 && b.onGround) { landT = w.time; landX = b.pos.x; }
}
const maxY = Math.max(...w.history.map(f => f.objects.ball1.y));
check('斜抛落地时间 ≈2.04s', Math.abs(landT - 2.04) < 0.1, `t=${landT.toFixed(2)}s`);
check('斜抛最大高度 ≈5.45m', Math.abs(maxY - 5.45) < 0.3, `h=${maxY.toFixed(2)}m`);
check('斜抛射程 ≈16.3m', Math.abs(landX - (-8 + 16.33)) < 0.5, `x=${landX.toFixed(2)}m`);

/* 2. 历史采样 */
check('history 采样非空', w.history.length > 10, `${w.history.length} 帧`);
const f0 = w.history[0].objects.ball1;
check('采样含动能/势能/机械能', 'ke' in f0 && 'pe' in f0 && 'te' in f0, '');
check('采样含速度/位置', 'speed' in f0 && 'x' in f0 && 'y' in f0, '');

/* 3. 图表 4 种类型渲染 */
const chart = new ChartRenderer(fakeCanvas);
chart.resize(800, 160);
let err = null;
try {
  for (const type of ['vt', 'xt', 'yt', 'energy']) {
    chart.render(w.history, scene, type, w.time, scene.world.duration);
  }
} catch (e) { err = e; }
check('图表 4 种类型渲染不抛错', err === null, err ? err.message : '');

/* 4. 场景 base64 编码往返（与 main.js 相同逻辑） */
const enc = s => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(s))))
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const dec = str => JSON.parse(new TextDecoder().decode(
  Uint8Array.from(atob(str.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
));
const rt = dec(enc(scene));
check('场景编码往返一致', rt.title === scene.title && rt.objects.length === scene.objects.length && rt.ground.type === scene.ground.type, '');

console.log(failed === 0 ? '\n✅ 第一批扩展验证通过' : `\n❌ ${failed} 项失败`);
process.exit(failed === 0 ? 0 : 1);
