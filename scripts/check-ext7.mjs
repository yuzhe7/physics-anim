/**
 * check-ext7.mjs — 新增题型自测：自由落体、斜面拉力、竖直弹簧、冲上斜面
 * 运行：node scripts/check-ext7.mjs
 */
import { sanitizeScene } from '../js/scene.js';
import { PhysicsWorld } from '../js/physics.js';
import { SAMPLES } from '../js/sample-scenes.js';

let failed = 0;
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  → ' + detail : ''}`);
  if (!cond) failed++;
}
const sample = id => sanitizeScene(SAMPLES.find(s => s.id === id).scene);

/* 1. 自由落体：落地 */
{
  const w = new PhysicsWorld(sample('free-fall'));
  const b = w.bodies.get('ball1');
  for (let i = 0; i < 60 * 4; i++) w.step(1 / 60);
  check('自由落体落地', b.onGround, `y=${b.pos.y.toFixed(2)}`);
}

/* 2. 斜面拉力：沿斜面向上加速（F=15N > 阻力；向上=向左上，vx<0） */
{
  const w = new PhysicsWorld(sample('incline-pull'));
  const b = w.bodies.get('block1');
  for (let i = 0; i < 240 * 2; i++) w.step(1 / 240);
  check('斜面拉力：物块沿斜面向上（vx<0）', b.vel.x < -0.3, `vx=${b.vel.x.toFixed(2)}`);
}

/* 3. 竖直弹簧：简谐（能量近似守恒） */
{
  const scene = sample('vertical-spring');
  const w = new PhysicsWorld(scene);
  for (let i = 0; i < 240 * 4; i++) w.step(1 / 240);
  const b = w.bodies.get('block1');
  check('竖直弹簧：物块有限运动', Number.isFinite(b.pos.y) && Math.abs(b.pos.y) < 20, `y=${b.pos.y.toFixed(2)}`);
}

/* 4. 冲上斜面：先减速（重力+摩擦沿斜面向下） */
{
  const w = new PhysicsWorld(sample('incline-up'));
  const b = w.bodies.get('block1');
  const v0 = Math.hypot(b.vel.x, b.vel.y);
  for (let i = 0; i < 240; i++) w.step(1 / 240); // 模拟 1 秒
  const v1 = Math.hypot(b.vel.x, b.vel.y);
  check('冲上斜面：速度减小（减速）', v1 < v0, `v=${v0.toFixed(2)} → ${v1.toFixed(2)}`);
}

console.log(failed === 0 ? '\n✅ 新增题型验证通过' : `\n❌ ${failed} 项失败`);
process.exit(failed === 0 ? 0 : 1);
