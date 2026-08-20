/**
 * check-ext4.mjs — 识别重构自测：方向映射、模板几何、新格式解析
 * 运行：node scripts/check-ext4.mjs
 */
import { resolveDirection, buildSceneFromRecognition } from '../js/templates.js';
import { sanitizeScene } from '../js/scene.js';
import { parseLLMOutput } from '../js/llm.js';

let failed = 0;
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  → ' + detail : ''}`);
  if (!cond) failed++;
}

/* 1. 方向映射 */
check('水平向右 → 0°', resolveDirection('水平向右') === 0);
check('竖直向上 → 90°', resolveDirection('竖直向上') === 90);
check('沿斜面向上(30°) → 150°', resolveDirection('沿斜面向上', 30) === 150);
check('沿斜面向下(30°) → -30°', resolveDirection('沿斜面向下', 30) === -30);
check('与水平成30°向上 → 30°', resolveDirection('与水平方向成30°向上') === 30);
check('数字方向直接使用', resolveDirection(45) === 45);

/* 2. incline 模板：几何精确 */
{
  const scene = sanitizeScene(buildSceneFromRecognition({
    problemType: 'incline', title: '斜面', params: {
      groundAngle: 30,
      objects: [{ name: '物块', mass: 2 }],
      friction: { static: 0.3, kinetic: 0.25 },
      forces: [{ target: '物块', label: 'F', magnitude: 10, direction: '沿斜面向上' }],
    },
  }));
  const o = scene.objects[0];
  // 物块应落在斜面上：y ≈ tan(-30°)*(-3) + 0.3 ≈ 2.032
  const expectY = Math.tan(-30 * Math.PI / 180) * -3 + 0.3;
  check('斜面物块落在斜面上', Math.abs(o.position.y - expectY) < 0.05, `y=${o.position.y.toFixed(2)} 期望≈${expectY.toFixed(2)}`);
  check('斜面角度 -30°', scene.ground.angle === -30, `angle=${scene.ground.angle}`);
  check('拉力方向 150°（沿斜面向上）', Math.abs(o.forces[0].angle - 150) < 1, `angle=${o.forces[0].angle}`);
  check('拉力大小 10N', o.forces[0].magnitude === 10);
}

/* 3. projectile 模板 */
{
  const scene = sanitizeScene(buildSceneFromRecognition({
    problemType: 'projectile', params: { launch: { speed: 8, angle: 30 }, height: 5, objects: [{ name: '小球', mass: 0.5 }] },
  }));
  const o = scene.objects[0];
  check('斜抛 vx=8·cos30', Math.abs(o.velocity.x - 8 * Math.cos(Math.PI / 6)) < 1e-6, `vx=${o.velocity.x.toFixed(2)}`);
  check('斜抛 vy=8·sin30', Math.abs(o.velocity.y - 8 * Math.sin(Math.PI / 6)) < 1e-6, `vy=${o.velocity.y.toFixed(2)}`);
  check('初始高度 5m', o.position.y === 5);
}

/* 4. circular / spring / connected 模板 */
{
  const c = sanitizeScene(buildSceneFromRecognition({ problemType: 'circular', params: { radius: 3, omega: 2, objects: [{ name: '小球' }] } }));
  check('圆周：半径3、圆心原点', Math.abs(c.objects[0].position.x - 3) < 1e-9 && c.objects[0].motion.type === 'circular');

  const s = sanitizeScene(buildSceneFromRecognition({ problemType: 'spring', params: { k: 20, restLength: 4, stretch: 2, objects: [{ name: '物块', mass: 1 }] } }));
  check('弹簧：1 根弹簧、劲度20', s.springs.length === 1 && s.springs[0].k === 20);

  const n = sanitizeScene(buildSceneFromRecognition({ problemType: 'connected', params: { objects: [{ name: 'A', mass: 2 }, { name: 'B', mass: 1 }], ropeLength: 1.5 } }));
  check('连接体：2 物体 1 绳', n.objects.length === 2 && n.ropes.length === 1);
}

/* 5. parseLLMOutput 新格式 */
{
  const md = '```json\n{"problemType":"incline","title":"斜面","params":{"groundAngle":30,"objects":[{"name":"物块","mass":2}],"smooth":true,"forces":[{"target":"物块","label":"F","magnitude":10,"direction":"沿斜面向上"}]}}\n```';
  const res = parseLLMOutput(md);
  check('新格式解析成功', res.ok, res.error || '');
  if (res.ok) {
    check('新格式生成场景含物体与力', res.scene.objects.length === 1 && res.scene.objects[0].forces.length === 1);
    check('光滑场景摩擦为0', res.scene.objects[0].friction.static === 0 && res.scene.objects[0].friction.kinetic === 0);
  }
}

/* 6. parseLLMOutput 旧格式仍兼容 */
{
  const old = '{"title":"斜面","world":{"gravity":9.8},"ground":{"type":"inclined","angle":30},"objects":[{"id":"b","name":"块","mass":2,"position":{"x":0,"y":0}}]}';
  const res = parseLLMOutput(old);
  check('旧格式仍兼容', res.ok && res.scene.objects.length === 1, res.error || '');
}

console.log(failed === 0 ? '\n✅ 识别重构验证通过' : `\n❌ ${failed} 项失败`);
process.exit(failed === 0 ? 0 : 1);
