import { sanitizeScene } from '../js/scene.js';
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

function verifyInclineVisible(scene, label) {
  const r = new Renderer(fakeCanvas);
  r.resize(900, 560);
  r.computeView(scene);
  const th = scene.ground.angle * Math.PI / 180;
  // 斜面两端
  const xL = -scene.ground.length / 2, xR = scene.ground.length / 2;
  const yL = scene.ground.y + Math.tan(th) * xL;
  const yR = scene.ground.y + Math.tan(th) * xR;
  const pL = r.toScreen(xL, yL);
  const pR = r.toScreen(xR, yR);
  const inView = pt => pt.x >= 0 && pt.x <= 900 && pt.y >= 0 && pt.y <= 560;
  check(`${label}：斜面左端在画布内`, inView(pL), `(${pL.x.toFixed(0)},${pL.y.toFixed(0)})`);
  check(`${label}：斜面右端在画布内`, inView(pR), `(${pR.x.toFixed(0)},${pR.y.toFixed(0)})`);
}

// 内置示例
verifyInclineVisible(sanitizeScene(SAMPLES.find(s => s.id === 'incline').scene), '示例斜面');

// 模板生成的斜面（识别结果）
verifyInclineVisible(sanitizeScene(buildSceneFromRecognition({
  problemType: 'incline', params: { groundAngle: 30, objects: [{ name: '物块', mass: 2 }] },
})), '识别斜面');

// 左低右高（正角度）
verifyInclineVisible(sanitizeScene(buildSceneFromRecognition({
  problemType: 'incline', params: { groundAngle: -20, objects: [{ name: '物块', mass: 2 }] },
})), '左低右高斜面');

console.log(failed === 0 ? '\n✅ 斜面可见性验证通过' : `\n❌ ${failed} 项失败`);
process.exit(failed === 0 ? 0 : 1);
