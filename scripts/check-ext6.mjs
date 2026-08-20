/**
 * check-ext6.mjs — 元素布局引擎自测：组合题（斜面+绳+物块）、轨道、弹簧、力方向
 * 运行：node scripts/check-ext6.mjs
 */
import { buildSceneFromElements } from '../js/layout.js';
import { sanitizeScene } from '../js/scene.js';
import { parseLLMOutput } from '../js/llm.js';

let failed = 0;
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  → ' + detail : ''}`);
  if (!cond) failed++;
}

/* 1. 组合题：斜面 + 物块A在斜面上 + 物块B在地面 + 绳连两物块 + 拉力 */
{
  const scene = sanitizeScene(buildSceneFromElements({
    title: '斜面连接体',
    elements: [
      { type: 'ramp', angle: 30 },
      { type: 'block', id: 'b1', name: '物块A', mass: 2, place: 'ramp' },
      { type: 'block', id: 'b2', name: '物块B', mass: 1, place: 'ground' },
      { type: 'rope', a: 'b1', b: 'b2' },
      { type: 'force', target: 'b1', label: 'F', magnitude: 10, direction: '沿斜面向上' },
    ],
    friction: { smooth: true },
  }));
  check('组合题：2 个物体', scene.objects.length === 2, `${scene.objects.length} 个`);
  check('组合题：斜面 ground', scene.ground.type === 'inclined' && scene.ground.angle === -30);
  const b1 = scene.objects.find(o => o.id === 'b1');
  const b2 = scene.objects.find(o => o.id === 'b2');
  // b1 在斜面上：y ≈ tan(-30)*(-4) + 0.3 ≈ 2.61
  const expectY = Math.tan(-30 * Math.PI / 180) * -4 + 0.3;
  check('物块A落在斜面上', Math.abs(b1.position.y - expectY) < 0.05, `y=${b1.position.y.toFixed(2)}`);
  check('物块B在地面（y=半高0.3）', Math.abs(b2.position.y - 0.3) < 0.01, `y=${b2.position.y.toFixed(2)}`);
  check('绳连接两物块', scene.ropes.length === 1 && scene.ropes[0].endA.objectId === 'b1' && scene.ropes[0].endB.objectId === 'b2');
  check('拉力方向 150°（沿斜面向上）', Math.abs(b1.forces[0].angle - 150) < 1, `angle=${b1.forces[0].angle}`);
  check('光滑：摩擦为 0', b1.friction.static === 0 && b1.friction.kinetic === 0);
}

/* 2. 圆弧轨道元素 */
{
  const scene = sanitizeScene(buildSceneFromElements({
    title: '圆弧轨道',
    elements: [
      { type: 'track', radius: 5, startAngle: 0, endAngle: 180, initialAngle: 30 },
      { type: 'ball', id: 'b1', name: '小球', mass: 1 },
    ],
  }));
  check('轨道场景：track 解析', scene.track && scene.track.radius === 5);
  check('轨道场景：球在轨道上', scene.objects[0].motion.type === 'track');
}

/* 3. 弹簧元素 */
{
  const scene = sanitizeScene(buildSceneFromElements({
    title: '弹簧',
    elements: [
      { type: 'spring', a: 'b1', k: 30, restLength: 5, stretch: 2 },
      { type: 'block', id: 'b1', name: '物块', mass: 1, place: 'ground' },
    ],
  }));
  check('弹簧场景：1 根弹簧', scene.springs.length === 1 && scene.springs[0].k === 30);
}

/* 4. parseLLMOutput 元素格式 */
{
  const md = '```json\n{"title":"斜面连接体","elements":[{"type":"ramp","angle":30},{"type":"block","id":"b1","name":"A","mass":2,"place":"ramp"},{"type":"block","id":"b2","name":"B","mass":1,"place":"ground"},{"type":"rope","a":"b1","b":"b2"}],"friction":{"smooth":true}}\n```';
  const res = parseLLMOutput(md);
  check('元素格式解析成功', res.ok, res.error || '');
  if (res.ok) {
    check('元素格式生成 2 物体 1 绳', res.scene.objects.length === 2 && res.scene.ropes.length === 1);
  }
}

console.log(failed === 0 ? '\n✅ 元素布局引擎验证通过' : `\n❌ ${failed} 项失败`);
process.exit(failed === 0 ? 0 : 1);
