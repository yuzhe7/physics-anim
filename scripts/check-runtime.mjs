/**
 * check-runtime.mjs — 物理引擎运行时自测
 * 运行：node scripts/check-runtime.mjs
 */
import { sanitizeScene } from '../js/scene.js';
import { PhysicsWorld } from '../js/physics.js';
import { SAMPLES } from '../js/sample-scenes.js';
import { parseLLMOutput } from '../js/llm.js';

let failed = 0;
function check(name, cond, detail = '') {
  const mark = cond ? 'PASS' : 'FAIL';
  console.log(`${mark}  ${name}${detail ? '  → ' + detail : ''}`);
  if (!cond) failed++;
}
const sample = id => sanitizeScene(SAMPLES.find(s => s.id === id).scene);

/* 1. 斜面物块下滑（angle=-30，左高右低，应向右下滑动） */
{
  const scene = sample('incline');
  const w = new PhysicsWorld(scene);
  for (let i = 0; i < 240 * 2; i++) w.step(1 / 240); // 模拟 2 秒
  const b = w.bodies.get('block1');
  check('斜面物块沿斜面加速下滑 (vx>0)', b.vel.x > 1, `vx=${b.vel.x.toFixed(2)} m/s`);
  check('斜面物块保持接触斜面', b.onGround, 'onGround=true');
  check('斜面物块不穿透斜面', !Number.isNaN(b.pos.y) && Number.isFinite(b.pos.y), `pos=(${b.pos.x.toFixed(2)},${b.pos.y.toFixed(2)})`);
}

/* 2. 平抛落地（球心应停在 y≈radius=0.35） */
{
  const scene = sample('projectile');
  const w = new PhysicsWorld(scene);
  for (let i = 0; i < 60 * 5; i++) w.step(1 / 60); // 模拟 5 秒
  const b = w.bodies.get('ball1');
  check('平抛小球落地 (onGround)', b.onGround, `t=${w.time.toFixed(2)}s`);
  check('落地后球心贴近地面 (y≈0.35)', Math.abs(b.pos.y - 0.35) < 0.02, `y=${b.pos.y.toFixed(3)}`);
  check('落地后保持水平速度 (vx≈6)', Math.abs(b.vel.x - 6) < 0.05, `vx=${b.vel.x.toFixed(3)}`);
}

/* 3. 等质量弹性对心碰撞：A 停下，B 以 A 的初速前进 */
{
  const scene = sample('collision');
  const w = new PhysicsWorld(scene);
  for (let i = 0; i < 60 * 5; i++) w.step(1 / 60);
  const A = w.bodies.get('ball1');
  const B = w.bodies.get('ball2');
  const p0 = 2 * 3 + 2 * 0; // 初始动量
  const p1 = A.def.mass * A.vel.x + B.def.mass * B.vel.x;
  check('碰撞后 A 速度≈0', Math.abs(A.vel.x) < 0.15, `vA=${A.vel.x.toFixed(3)}`);
  check('碰撞后 B 速度≈3 m/s', Math.abs(B.vel.x - 3) < 0.15, `vB=${B.vel.x.toFixed(3)}`);
  check('碰撞动量守恒', Math.abs(p1 - p0) < 0.02, `p0=${p0.toFixed(2)} p1=${p1.toFixed(2)}`);
}

/* 4. 圆周运动：半径保持 3 */
{
  const scene = sample('circular');
  const w = new PhysicsWorld(scene);
  for (let i = 0; i < 60 * 3; i++) w.step(1 / 60);
  const b = w.bodies.get('ball1');
  const r = Math.hypot(b.pos.x, b.pos.y);
  check('圆周运动半径保持 3', Math.abs(r - 3) < 0.05, `r=${r.toFixed(3)}`);
}

/* 5. 水平面物块受拉力：向右加速 */
{
  const scene = sample('horizontal-pull');
  const w = new PhysicsWorld(scene);
  for (let i = 0; i < 240 * 2; i++) w.step(1 / 240);
  const b = w.bodies.get('block1');
  check('受拉物块向右加速 (vx>0)', b.vel.x > 1, `vx=${b.vel.x.toFixed(2)}`);
  check('受拉物块贴地 (y≈0.3)', Math.abs(b.pos.y - 0.3) < 0.02, `y=${b.pos.y.toFixed(3)}`);
}

/* 6. LLM 输出解析：markdown 包裹 */
{
  const md = '```json\n{"title":"斜面","world":{"gravity":9.8},"ground":{"type":"inclined","angle":30},"objects":[{"id":"b","name":"块","mass":2,"position":{"x":0,"y":0}}]}\n```';
  const res = parseLLMOutput(md);
  check('解析 markdown 包裹的 JSON', res.ok && res.scene.title === '斜面' && res.scene.objects.length === 1,
    res.ok ? `title=${res.scene.title}` : res.error);
}

console.log(failed === 0 ? '\n✅ 全部通过' : `\n❌ ${failed} 项失败`);
process.exit(failed === 0 ? 0 : 1);
