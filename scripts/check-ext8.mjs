/**
 * check-ext8.mjs — 有限平面自测：物块滑出平面边缘后下落
 * 运行：node scripts/check-ext8.mjs
 */
import { sanitizeScene } from '../js/scene.js';
import { PhysicsWorld } from '../js/physics.js';
import { SAMPLES } from '../js/sample-scenes.js';

let failed = 0;
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  → ' + detail : ''}`);
  if (!cond) failed++;
}

const scene = sanitizeScene(SAMPLES.find(s => s.id === 'finite-plane').scene);
const w = new PhysicsWorld(scene);
const b = w.bodies.get('block1');

let leftPlane = false, fellOff = false, wasOnGround = false;
for (let i = 0; i < 60 * 3; i++) {
  w.step(1 / 60);
  if (b.onGround) wasOnGround = true;
  if (!leftPlane && b.pos.x > 2.5) leftPlane = true;
  if (leftPlane && !fellOff && b.pos.y < -0.2) fellOff = true;
}

check('物块初始在平面上（onGround）', wasOnGround, '');
check('物块滑出平面边缘（x>2.5）', leftPlane, `x=${b.pos.x.toFixed(2)}`);
check('滑出后下落（y<0）', fellOff, `y=${b.pos.y.toFixed(2)}`);

console.log(failed === 0 ? '\n✅ 有限平面验证通过' : `\n❌ ${failed} 项失败`);
process.exit(failed === 0 ? 0 : 1);
