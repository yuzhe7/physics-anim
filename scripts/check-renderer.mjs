/**
 * check-renderer.mjs — 渲染器运行时冒烟测试（mock Canvas/Window）
 * 运行：node scripts/check-renderer.mjs
 */

// ---- mock 浏览器环境 ----
const noop = () => {};
const ctxProxy = () => new Proxy({}, {
  get: (t, prop) => {
    if (prop === 'canvas') return {};
    // 任何方法都返回 noop；属性返回可写值
    if (!(prop in t)) t[prop] = noop;
    return t[prop];
  },
  set: (t, prop, v) => { t[prop] = v; return true; },
});

globalThis.window = { devicePixelRatio: 2 };
const fakeCanvas = {
  getContext: () => ctxProxy(),
  style: {},
  width: 0, height: 0,
};

const { Renderer } = await import('../js/renderer.js');
const { PhysicsWorld } = await import('../js/physics.js');
const { sanitizeScene } = await import('../js/scene.js');
const { SAMPLES } = await import('../js/sample-scenes.js');

let failed = 0;
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  → ' + detail : ''}`);
  if (!cond) failed++;
}

const renderer = new Renderer(fakeCanvas);
renderer.resize(900, 560);

for (const s of SAMPLES) {
  const scene = sanitizeScene(s.scene);
  const world = new PhysicsWorld(scene);
  renderer.computeView(scene);
  let err = null;
  try {
    for (let i = 0; i < 30; i++) {
      world.step(1 / 30);
      renderer.render(world.getSnapshot(), scene);
    }
  } catch (e) { err = e; }
  check(`渲染「${s.label}」不抛错`, err === null, err ? err.message : '30 帧正常');
}

console.log(failed === 0 ? '\n✅ 渲染器冒烟测试通过' : `\n❌ ${failed} 项失败`);
process.exit(failed === 0 ? 0 : 1);
