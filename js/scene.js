/**
 * scene.js — 物理场景数据模型
 *
 * 世界坐标系约定（物理惯例）：
 *   x 向右为正，y 向上为正，单位米(m)。
 *   angle 一律表示与 +x 轴的夹角，逆时针为正，单位度。
 *
 * 场景 JSON（v1）结构：
 * {
 *   schemaVersion: 1,
 *   title: "场景名称",
 *   world: { gravity: 9.8, duration: 10, timeScale: 1 },
 *   ground: { type: "flat"|"inclined"|"none", angle, y, length },
 *   objects: [ {
 *     id, name, shape: "rect"|"circle",
 *     width, height, radius,
 *     mass,
 *     position: {x,y}, velocity: {x,y},
 *     color,
 *     friction: { static, kinetic },
 *     forces: [ { id, label, type:"applied", magnitude, angle } ],
 *     motion: { type: "free"|"circular", circular: {center, omega} }
 *   } ],
 *   annotation: { show:{...}, forceScale, showNetForce, showAcceleration }
 * }
 */

export const SCHEMA_VERSION = 1;

/** 生成一个默认空场景 */
export function defaultScene() {
  return {
    schemaVersion: SCHEMA_VERSION,
    title: '未命名场景',
    world: { gravity: 9.8, duration: 12, timeScale: 1 },
    ground: { type: 'flat', angle: 0, y: 0, length: 20, xMin: null, xMax: null },
    objects: [],
    springs: [],
    ropes: [],
    track: null,
    annotation: {
      show: { forces: true, decomposition: true, velocity: true, trajectory: true },
      forceScale: 0.5,
      showNetForce: true,
      showAcceleration: false,
    },
  };
}

const SHAPES = ['rect', 'circle'];
const GROUND_TYPES = ['flat', 'inclined', 'none'];
const MOTION_TYPES = ['free', 'circular', 'track'];

function isNum(v) { return typeof v === 'number' && Number.isFinite(v); }
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

/** 深度克隆（JSON 安全） */
export function cloneScene(scene) {
  return JSON.parse(JSON.stringify(scene));
}

/** 对任意对象做修正补全，返回规范化的场景；无法修正时抛错（信息为中文）。 */
export function sanitizeScene(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('场景数据不是有效对象');
  const s = defaultScene();

  if (typeof raw.title === 'string') s.title = raw.title.slice(0, 60);

  // ---- world ----
  const w = raw.world || {};
  if (isNum(w.gravity) && w.gravity >= 0) s.world.gravity = clamp(w.gravity, 0, 100);
  if (isNum(w.duration) && w.duration > 0.5) s.world.duration = clamp(w.duration, 0.5, 600);
  if (isNum(w.timeScale) && w.timeScale > 0) s.world.timeScale = clamp(w.timeScale, 0.05, 10);

  // ---- ground ----
  const g = raw.ground || {};
  if (GROUND_TYPES.includes(g.type)) s.ground.type = g.type;
  if (isNum(g.angle)) s.ground.angle = clamp(g.angle, -80, 80);
  if (isNum(g.y)) s.ground.y = clamp(g.y, -1e4, 1e4);
  if (isNum(g.length)) s.ground.length = clamp(Math.max(1, g.length), 1, 1e4);
  if (isNum(g.xMin)) s.ground.xMin = clamp(g.xMin, -1e4, 1e4);
  if (isNum(g.xMax)) s.ground.xMax = clamp(g.xMax, -1e4, 1e4);

  // ---- objects ----
  if (!Array.isArray(raw.objects)) throw new Error('缺少 objects 数组');
  if (raw.objects.length === 0) throw new Error('objects 为空，没有可模拟的物体');

  const ids = new Set();
  s.objects = raw.objects.map((o, idx) => {
    if (!o || typeof o !== 'object') throw new Error(`第 ${idx + 1} 个物体无效`);
    const obj = {
      id: typeof o.id === 'string' && o.id ? o.id.slice(0, 20) : `obj${idx + 1}`,
      name: typeof o.name === 'string' && o.name ? o.name.slice(0, 20) : `物体${idx + 1}`,
      shape: SHAPES.includes(o.shape) ? o.shape : 'rect',
      width: isNum(o.width) && o.width > 0 ? clamp(o.width, 0.05, 50) : 1,
      height: isNum(o.height) && o.height > 0 ? clamp(o.height, 0.05, 50) : 0.6,
      radius: isNum(o.radius) && o.radius > 0 ? clamp(o.radius, 0.05, 50) : 0.5,
      mass: isNum(o.mass) && o.mass > 0 ? clamp(o.mass, 0.01, 1e4) : 1,
      position: {
        x: isNum(o.position?.x) ? clamp(o.position.x, -1e4, 1e4) : 0,
        y: isNum(o.position?.y) ? clamp(o.position.y, -1e4, 1e4) : 0,
      },
      velocity: {
        x: isNum(o.velocity?.x) ? clamp(o.velocity.x, -1e4, 1e4) : 0,
        y: isNum(o.velocity?.y) ? clamp(o.velocity.y, -1e4, 1e4) : 0,
      },
      color: typeof o.color === 'string' ? o.color : '#4f8cff',
      friction: {
        static: isNum(o.friction?.static) ? clamp(Math.max(0, o.friction.static), 0, 10) : 0,
        kinetic: isNum(o.friction?.kinetic) ? clamp(Math.max(0, o.friction.kinetic), 0, 10) : 0,
      },
      forces: [],
      motion: { type: 'free', circular: { center: { x: 0, y: 0 }, omega: 0 } },
    };

    if (ids.has(obj.id)) throw new Error(`物体 id 重复：${obj.id}`);
    ids.add(obj.id);

    // ---- forces ----
    if (Array.isArray(o.forces)) {
      obj.forces = o.forces
        .filter(f => f && typeof f === 'object' && (isNum(f.magnitude) || isNum(f.angle) || f.label))
        .map((f, fi) => {
          const force = {
            id: typeof f.id === 'string' && f.id ? f.id : `${obj.id}-f${fi + 1}`,
            label: typeof f.label === 'string' && f.label ? f.label.slice(0, 12) : `力${fi + 1}`,
            type: 'applied',
            magnitude: isNum(f.magnitude) ? clamp(Math.abs(f.magnitude), 0, 1e7) : 0,
            angle: isNum(f.angle) ? f.angle : 0,
            enabled: f.enabled !== false,
          };
          return force;
        });
    }

    // ---- motion ----
    const m = o.motion || {};
    if (MOTION_TYPES.includes(m.type)) obj.motion.type = m.type;
    if (m.circular && typeof m.circular === 'object') {
      obj.motion.circular = {
        center: {
          x: isNum(m.circular.center?.x) ? clamp(m.circular.center.x, -1e4, 1e4) : 0,
          y: isNum(m.circular.center?.y) ? clamp(m.circular.center.y, -1e4, 1e4) : 0,
        },
        omega: isNum(m.circular.omega) ? clamp(m.circular.omega, -1e3, 1e3) : 0,
      };
    }
    if (m.track && typeof m.track === 'object') {
      obj.motion.track = {
        angle: isNum(m.track.angle) ? clamp(m.track.angle, -3600, 3600) : 0,
        omega: isNum(m.track.omega) ? clamp(m.track.omega, -1e3, 1e3) : 0,
      };
    }
    return obj;
  });

  // ---- springs ----
  s.springs = [];
  if (Array.isArray(raw.springs)) {
    for (const sp of raw.springs) {
      if (!sp || typeof sp !== 'object') continue;
      s.springs.push({
        id: typeof sp.id === 'string' && sp.id ? sp.id.slice(0, 20) : `spring${s.springs.length + 1}`,
        k: isNum(sp.k) && sp.k > 0 ? clamp(sp.k, 0.01, 1e6) : 50,
        restLength: isNum(sp.restLength) && sp.restLength >= 0 ? clamp(sp.restLength, 0, 1e3) : 1,
        endA: normalizeSpringEnd(sp.endA),
        endB: normalizeSpringEnd(sp.endB),
      });
    }
  }

  // ---- ropes（不可伸长绳，只能拉不能推）----
  s.ropes = [];
  if (Array.isArray(raw.ropes)) {
    for (const rp of raw.ropes) {
      if (!rp || typeof rp !== 'object') continue;
      s.ropes.push({
        id: typeof rp.id === 'string' && rp.id ? rp.id.slice(0, 20) : `rope${s.ropes.length + 1}`,
        length: isNum(rp.length) && rp.length > 0 ? clamp(rp.length, 0.1, 1e3) : 1,
        endA: normalizeSpringEnd(rp.endA),
        endB: normalizeSpringEnd(rp.endB),
      });
    }
  }

  // ---- track（圆弧轨道）----
  s.track = null;
  if (raw.track && typeof raw.track === 'object') {
    s.track = {
      type: raw.track.type === 'arc' ? 'arc' : 'arc',
      center: {
        x: isNum(raw.track.center?.x) ? clamp(raw.track.center.x, -1e4, 1e4) : 0,
        y: isNum(raw.track.center?.y) ? clamp(raw.track.center.y, -1e4, 1e4) : 0,
      },
      radius: isNum(raw.track.radius) && raw.track.radius > 0 ? clamp(raw.track.radius, 0.1, 100) : 4,
      startAngle: isNum(raw.track.startAngle) ? clamp(raw.track.startAngle, -3600, 3600) : 90,
      endAngle: isNum(raw.track.endAngle) ? clamp(raw.track.endAngle, -3600, 3600) : 270,
      color: typeof raw.track.color === 'string' ? raw.track.color : '#8b9dc3',
    };
  }

  // ---- annotation ----
  const a = raw.annotation || {};
  const show = a.show || {};
  s.annotation = {
    show: {
      forces: show.forces !== false,
      decomposition: show.decomposition !== false,
      velocity: show.velocity !== false,
      trajectory: show.trajectory !== false,
    },
    forceScale: isNum(a.forceScale) && a.forceScale > 0 ? a.forceScale : 0.5,
    showNetForce: a.showNetForce !== false,
    showAcceleration: a.showAcceleration === true,
  };

  return s;
}

/** 解析弹簧端点：object（连物体）或 anchor（固定点） */
function normalizeSpringEnd(end) {
  if (end && end.type === 'object' && typeof end.objectId === 'string') {
    return { type: 'object', objectId: end.objectId };
  }
  return {
    type: 'anchor',
    position: {
      x: isNum(end?.position?.x) ? end.position.x : 0,
      y: isNum(end?.position?.y) ? end.position.y : 0,
    },
  };
}

/** 校验 JSON 字符串，返回 { ok, scene?, error? } */
export function parseSceneJson(text) {
  try {
    const raw = JSON.parse(text);
    const scene = sanitizeScene(raw);
    return { ok: true, scene };
  } catch (e) {
    return { ok: false, error: e.message || String(e) };
  }
}

/**
 * 生成场景的简短文字概览，用于左侧「场景概览」面板。
 * @returns {string} HTML 片段
 */
export function summarizeScene(scene) {
  if (!scene || !scene.objects || scene.objects.length === 0) {
    return '<p class="placeholder-text">尚未加载场景。</p>';
  }
  const g = scene.ground;
  let groundDesc = '无地面（自由空间）';
  if (g.type === 'flat') groundDesc = '水平地面';
  else if (g.type === 'inclined') groundDesc = `斜面（倾角 ${g.angle}°）`;

  const lines = [`<div><span class="muted">标题：</span><span class="obj-line">${esc(scene.title)}</span></div>`];
  lines.push(`<div><span class="muted">环境：</span>g=${scene.world.gravity} m/s² · ${groundDesc}</div>`);
  lines.push(`<div><span class="muted">物体：</span>${scene.objects.length} 个</div>`);
  for (const o of scene.objects) {
    const forces = o.forces.filter(f => f.enabled && f.magnitude > 0);
    const fDesc = forces.length
      ? forces.map(f => `${esc(f.label)} ${f.magnitude}N`).join('、')
      : '无显式外力';
    lines.push(
      `<div class="obj-line" style="margin-left:10px">▸ ${esc(o.name)}：m=${o.mass}kg · ${fDesc}</div>`
    );
  }
  return lines.join('');
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

/** 序列化场景（保留可读的 JSON） */
export function serializeScene(scene) {
  return JSON.stringify(scene, null, 2);
}
