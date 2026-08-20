/**
 * layout.js — 元素布局引擎
 *
 * 识别流程：LLM 只输出「元素清单 + 拓扑关系」（不输出坐标），
 * 本模块把这些元素自动排布成精确几何（斜面放左、物块落位、绳连接、轨道居中）。
 * 支持任意元素组合，从而覆盖「斜面+绳+物块」等组合题。
 */

import { resolveDirection } from './templates.js';

const D2R = d => (d * Math.PI) / 180;

const COLORS = ['#4f8cff', '#f472b6', '#34d399', '#fbbf24', '#818cf8', '#22d3ee'];

function isNum(v) { return typeof v === 'number' && Number.isFinite(v); }

/** 从元素清单生成场景对象 */
export function buildSceneFromElements(result) {
  const elements = Array.isArray(result?.elements) ? result.elements : [];
  const title = result.title || '物理场景';

  // ---- 收集元素 ----
  const ramps = elements.filter(e => e && e.type === 'ramp');
  const blocks = elements.filter(e => e && (e.type === 'block' || e.type === 'ball'));
  const ropes = elements.filter(e => e && e.type === 'rope');
  const springs = elements.filter(e => e && e.type === 'spring');
  const tracks = elements.filter(e => e && e.type === 'track');
  const forces = elements.filter(e => e && e.type === 'force');

  const ramp = ramps[0] || null;
  const angle = ramp && isNum(ramp.angle) ? Math.abs(ramp.angle) : 30;
  const groundAngle = ramp ? -angle : 0;

  // ---- 摩擦 ----
  const friction = pickFriction(result.friction);

  // ---- 分配物体 ----
  const objects = [];
  const objIndex = new Map(); // id -> object
  let groundX = ramp ? 2 : -4; // 地面物块起始 x（有斜面则从斜面右侧开始）

  blocks.forEach((blk, i) => {
    const id = blk.id || `obj${i + 1}`;
    const shape = blk.type === 'ball' ? 'circle' : (blk.shape === 'circle' ? 'circle' : 'rect');
    const halfH = shape === 'circle' ? (isNum(blk.radius) ? blk.radius : 0.35) : ((isNum(blk.height) ? blk.height : 0.6) / 2);
    const mass = isNum(blk.mass) && blk.mass > 0 ? blk.mass : 2;

    let x, y;
    if (blk.position && isNum(blk.position.x) && isNum(blk.position.y)) {
      // 元素自带世界坐标（来自分割框映射），优先使用
      x = blk.position.x;
      y = blk.position.y;
    } else {
      const onRamp = blk.place === 'ramp' || blk.place === '斜面' || (!ramp ? false : i === 0);
      if (ramp && onRamp) {
        // 放在斜面上（左高右低）
        x = -4;
        y = Math.tan(D2R(groundAngle)) * x + 0 + halfH;
      } else {
        // 放地面
        x = groundX;
        y = halfH;
        groundX += 2.5;
      }
    }

    const obj = {
      id,
      name: blk.name || `物体${i + 1}`,
      shape,
      width: isNum(blk.width) ? blk.width : 1,
      height: isNum(blk.height) ? blk.height : 0.6,
      radius: isNum(blk.radius) ? blk.radius : 0.35,
      mass,
      position: { x, y },
      velocity: { x: 0, y: 0 },
      color: blk.color || COLORS[i % COLORS.length],
      friction: { ...friction },
      forces: [],
      motion: { type: 'free' },
    };
    objects.push(obj);
    objIndex.set(id, obj);
  });

  // ---- 力 ----
  for (const f of forces) {
    const obj = objIndex.get(f.target) || objects[0];
    if (!obj || !isNum(f.magnitude)) continue;
    obj.forces.push({
      id: f.id || `F${obj.forces.length + 1}`,
      label: f.label || '外力',
      type: 'applied',
      magnitude: f.magnitude,
      angle: resolveDirection(f.direction, angle),
    });
  }

  // ---- 绳 ----
  const ropeList = [];
  for (const r of ropes) {
    const a = objIndex.get(r.a) || objIndex.get(r.from);
    const b = objIndex.get(r.b) || objIndex.get(r.to);
    if (!a || !b) continue;
    const len = Math.hypot(b.position.x - a.position.x, b.position.y - a.position.y);
    ropeList.push({ id: r.id || `rope${ropeList.length + 1}`, length: Math.max(0.5, len), endA: { type: 'object', objectId: a.id }, endB: { type: 'object', objectId: b.id } });
  }

  // ---- 弹簧 ----
  const springList = [];
  for (const s of springs) {
    const obj = objIndex.get(s.a) || objIndex.get(s.objectId) || objects[0];
    if (!obj) continue;
    const k = isNum(s.k) ? s.k : 20;
    const restLength = isNum(s.restLength) ? s.restLength : 4;
    const anchorX = obj.position.x - restLength - (isNum(s.stretch) ? s.stretch : 0);
    const anchor = { type: 'anchor', position: { x: anchorX, y: obj.position.y } };
    springList.push({ id: s.id || `spring${springList.length + 1}`, k, restLength, endA: anchor, endB: { type: 'object', objectId: obj.id } });
  }

  // ---- 轨道 ----
  let track = null;
  if (tracks[0]) {
    const t = tracks[0];
    const radius = isNum(t.radius) ? t.radius : 4;
    const center = t.center && isNum(t.center.x) && isNum(t.center.y)
      ? { ...t.center }
      : { x: 0, y: -radius + 1 };
    track = {
      type: 'arc', center, radius,
      startAngle: isNum(t.startAngle) ? t.startAngle : 90,
      endAngle: isNum(t.endAngle) ? t.endAngle : 270,
      color: t.color || '#8b9dc3',
    };
    // 轨道上的球（若有球且未分配位置）
    const ball = objects.find(o => o.shape === 'circle');
    if (ball && track) {
      const initAngle = isNum(t.initialAngle) ? t.initialAngle : track.startAngle + 10;
      ball.position = {
        x: center.x + radius * Math.cos(D2R(initAngle)),
        y: center.y + radius * Math.sin(D2R(initAngle)),
      };
      ball.motion = { type: 'track', track: { angle: initAngle, omega: 0 } };
    }
  }

  // ---- 地面 ----
  let groundType = 'flat';
  if (ramp) groundType = 'inclined';
  else if (objects.length === 0) groundType = 'none';
  else if (track && objects.every(o => o.motion.type === 'track')) groundType = 'none';

  return {
    title,
    world: { gravity: isNum(result.gravity) ? result.gravity : 9.8, duration: 10 },
    ground: { type: groundType, angle: groundAngle, y: 0, length: ramp ? 16 : 24 },
    objects,
    springs: springList,
    ropes: ropeList,
    track,
    annotation: {
      show: { forces: true, decomposition: true, velocity: true, trajectory: true },
      forceScale: 0.9,
      showNetForce: true,
    },
  };
}

function pickFriction(fr) {
  if (fr && fr.smooth === true) return { static: 0, kinetic: 0 };
  if (fr && (isNum(fr.static) || isNum(fr.kinetic))) {
    return { static: isNum(fr.static) ? Math.max(0, fr.static) : 0, kinetic: isNum(fr.kinetic) ? Math.max(0, fr.kinetic) : 0 };
  }
  return { static: 0.3, kinetic: 0.25 };
}

/** 供识别 prompt 使用的元素说明 */
export function elementSchemaDescription() {
  return `元素 type 可选：
- ramp：斜面 {"type":"ramp","angle":30}
- block：物块 {"type":"block","id":"b1","name":"物块","mass":2,"place":"ramp"|"ground"}
- ball：小球 {"type":"ball","id":"b1","name":"小球","mass":1}
- rope：绳 {"type":"rope","a":"b1","b":"b2"}（a、b 为物体 id）
- spring：弹簧 {"type":"spring","a":"b1","k":20,"restLength":4}
- track：圆弧轨道 {"type":"track","radius":4,"startAngle":90,"endAngle":270}
- force：外力 {"type":"force","target":"b1","label":"F","magnitude":10,"direction":"沿斜面向上"}`;
}
