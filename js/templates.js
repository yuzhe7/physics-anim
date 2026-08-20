/**
 * templates.js — 题型模板库
 *
 * 识别流程：LLM 只输出「题型 + 从题目文字提取的参数」，
 * 由本模块用标准几何生成精确场景（物体自动落位、力方向精确映射），
 * 从根本上避免 LLM 几何测量不准的问题。
 */

const D2R = d => (d * Math.PI) / 180;

/**
 * 力方向字符串 → 世界角度（度，与 +x 轴夹角，逆时针为正）
 * @param {string|number} dir
 * @param {number} inclineAngle 斜面倾角（正数，度），仅"沿斜面"类方向需要
 */
export function resolveDirection(dir, inclineAngle = 30) {
  if (typeof dir === 'number' && Number.isFinite(dir)) return dir;
  const s = String(dir || '').trim();
  if (s.includes('沿斜面向上') || s.includes('斜面向上') || s === '平行斜面向上') return 180 - inclineAngle;
  if (s.includes('沿斜面向下') || s.includes('斜面向下') || s === '平行斜面向下') return -inclineAngle;
  if (s.includes('水平向右') || s === '向右') return 0;
  if (s.includes('水平向左') || s === '向左') return 180;
  if (s.includes('竖直向上') || s === '向上') return 90;
  if (s.includes('竖直向下') || s === '向下') return 270;
  // 与水平方向成 X°（向上/向下）
  const m = s.match(/(\d+(?:\.\d+)?)\s*[°度]/);
  if (m) {
    const ang = parseFloat(m[1]);
    if (s.includes('向下') || s.includes('右下')) return 360 - ang;
    return ang;
  }
  return 0;
}

/** 提取单个物体的参数 */
function pickObject(params, idx = 0) {
  const o = params?.objects?.[idx] || {};
  return {
    id: o.id || (idx === 0 ? 'block1' : `obj${idx + 1}`),
    name: o.name || (idx === 0 ? '物块' : `物体${idx + 1}`),
    shape: o.shape === 'circle' ? 'circle' : 'rect',
    mass: Number.isFinite(o.mass) && o.mass > 0 ? o.mass : 2,
    radius: Number.isFinite(o.radius) ? o.radius : 0.35,
    width: Number.isFinite(o.width) ? o.width : 1,
    height: Number.isFinite(o.height) ? o.height : 0.6,
    color: o.color || (idx === 0 ? '#4f8cff' : '#f472b6'),
  };
}

/** 摩擦系数（smooth=true 或未提及则 0） */
function pickFriction(params) {
  if (params?.smooth === true) return { static: 0, kinetic: 0 };
  const f = params?.friction || {};
  return {
    static: Number.isFinite(f.static) ? Math.max(0, f.static) : 0.3,
    kinetic: Number.isFinite(f.kinetic) ? Math.max(0, f.kinetic) : 0.25,
  };
}

/** 把外力按 target 分配给各物体 */
function attachForces(scene, params, inclineAngle) {
  const forces = params?.forces || [];
  for (const f of forces) {
    if (!f || !f.magnitude) continue;
    const target = f.target || f.objectId || (scene.objects[0] && scene.objects[0].name);
    const obj = scene.objects.find(o => o.name === target || o.id === target) || scene.objects[0];
    if (!obj) continue;
    obj.forces.push({
      id: f.id || `F${obj.forces.length + 1}`,
      label: f.label || '外力',
      type: 'applied',
      magnitude: Number.isFinite(f.magnitude) ? f.magnitude : 0,
      angle: resolveDirection(f.direction, inclineAngle),
    });
  }
}

/** 基础 annotation */
function ann() {
  return {
    show: { forces: true, decomposition: true, velocity: true, trajectory: true },
    forceScale: 0.9,
    showNetForce: true,
  };
}

export const TEMPLATES = {
  /** 斜面上物块（左高右低，倾角 groundAngle） */
  incline: {
    label: '斜面上的物块',
    build(params) {
      const angle = Number.isFinite(params.groundAngle) ? Math.abs(params.groundAngle) : 30;
      const obj = pickObject(params, 0);
      const friction = pickFriction(params);
      const groundAngle = -angle; // 左高右低
      const halfH = obj.shape === 'circle' ? obj.radius : obj.height / 2;
      const x0 = -3;
      const y0 = Math.tan(D2R(groundAngle)) * x0 + 0 + halfH; // 落在斜面上
      const scene = {
        title: params.title || '斜面上的物块',
        world: { gravity: params.gravity || 9.8, duration: 10 },
        ground: { type: 'inclined', angle: groundAngle, y: 0, length: 18 },
        objects: [{
          id: obj.id, name: obj.name, shape: obj.shape,
          width: obj.width, height: obj.height, radius: obj.radius,
          mass: obj.mass,
          position: { x: x0, y: y0 },
          velocity: { x: 0, y: 0 },
          color: obj.color,
          friction,
          forces: [],
          motion: { type: 'free' },
        }],
        annotation: ann(),
      };
      attachForces(scene, params, angle);
      return scene;
    },
  },

  /** 水平面物块（受拉力/推力） */
  horizontal: {
    label: '水平面物块受外力',
    build(params) {
      const obj = pickObject(params, 0);
      const friction = pickFriction(params);
      const halfH = obj.shape === 'circle' ? obj.radius : obj.height / 2;
      const scene = {
        title: params.title || '水平面物块受外力',
        world: { gravity: params.gravity || 9.8, duration: 10 },
        ground: { type: 'flat', angle: 0, y: 0, length: 24 },
        objects: [{
          id: obj.id, name: obj.name, shape: obj.shape,
          width: obj.width, height: obj.height, radius: obj.radius,
          mass: obj.mass,
          position: { x: -6, y: halfH },
          velocity: { x: 0, y: 0 },
          color: obj.color,
          friction,
          forces: [],
          motion: { type: 'free' },
        }],
        annotation: ann(),
      };
      attachForces(scene, params, 0);
      return scene;
    },
  },

  /** 抛体运动（平抛/斜抛/竖直上抛） */
  projectile: {
    label: '抛体运动',
    build(params) {
      const obj = pickObject(params, 0);
      const launch = params.launch || {};
      const speed = Number.isFinite(launch.speed) ? launch.speed : (params.initialSpeed || 6);
      const ang = Number.isFinite(launch.angle) ? launch.angle : 0; // 与水平夹角，向上为正
      const height = Number.isFinite(params.height) ? params.height : 5;
      const scene = {
        title: params.title || '抛体运动',
        world: { gravity: params.gravity || 9.8, duration: 8 },
        ground: { type: 'flat', angle: 0, y: 0, length: 40 },
        objects: [{
          id: obj.id, name: obj.name || '小球', shape: 'circle',
          radius: obj.radius, mass: obj.mass,
          position: { x: -8, y: height },
          velocity: { x: speed * Math.cos(D2R(ang)), y: speed * Math.sin(D2R(ang)) },
          color: obj.color,
          friction: { static: 0, kinetic: 0 },
          forces: [],
          motion: { type: 'free' },
        }],
        annotation: {
          show: { forces: true, decomposition: false, velocity: true, trajectory: true },
          forceScale: 0.9,
          showNetForce: true,
        },
      };
      return scene;
    },
  },

  /** 匀速圆周运动 */
  circular: {
    label: '匀速圆周运动',
    build(params) {
      const obj = pickObject(params, 0);
      const radius = Number.isFinite(params.radius) ? params.radius : 3;
      const omega = Number.isFinite(params.omega) ? params.omega : 2;
      const scene = {
        title: params.title || '匀速圆周运动',
        world: { gravity: 0, duration: 6 },
        ground: { type: 'none', angle: 0, y: 0, length: 0 },
        objects: [{
          id: obj.id, name: obj.name || '小球', shape: 'circle',
          radius: obj.radius, mass: obj.mass,
          position: { x: radius, y: 0 },
          velocity: { x: 0, y: omega * radius },
          color: obj.color,
          friction: { static: 0, kinetic: 0 },
          forces: [],
          motion: { type: 'circular', circular: { center: { x: 0, y: 0 }, omega } },
        }],
        annotation: {
          show: { forces: true, decomposition: false, velocity: true, trajectory: true },
          forceScale: 1.0,
          showNetForce: false,
        },
      };
      return scene;
    },
  },

  /** 弹簧振子（水平） */
  spring: {
    label: '弹簧振子',
    build(params) {
      const obj = pickObject(params, 0);
      const k = Number.isFinite(params.k) ? params.k : 20;
      const restLength = Number.isFinite(params.restLength) ? params.restLength : 4;
      const stretch = Number.isFinite(params.stretch) ? params.stretch : 2; // 初始拉伸量
      const scene = {
        title: params.title || '弹簧振子',
        world: { gravity: 0, duration: 10 },
        ground: { type: 'none', angle: 0, y: 0, length: 0 },
        objects: [{
          id: obj.id, name: obj.name, shape: obj.shape,
          width: obj.width, height: obj.height, radius: obj.radius,
          mass: obj.mass,
          position: { x: restLength + stretch - 6, y: 0 }, // anchor 在 -6
          velocity: { x: 0, y: 0 },
          color: obj.color,
          friction: { static: 0, kinetic: 0 },
          forces: [],
          motion: { type: 'free' },
        }],
        springs: [{
          id: 's1', k, restLength,
          endA: { type: 'anchor', position: { x: -6, y: 0 } },
          endB: { type: 'object', objectId: obj.id },
        }],
        annotation: {
          show: { forces: true, decomposition: false, velocity: true, trajectory: true },
          forceScale: 0.9,
          showNetForce: true,
        },
      };
      return scene;
    },
  },

  /** 连接体（绳连两物块，水平面光滑） */
  connected: {
    label: '连接体（绳连两物块）',
    build(params) {
      const A = pickObject(params, 0);
      const B = pickObject(params, 1);
      const ropeLen = Number.isFinite(params.ropeLength) ? params.ropeLength : 1.5;
      const halfH = (A.shape === 'circle' ? A.radius : A.height / 2);
      const scene = {
        title: params.title || '连接体',
        world: { gravity: params.gravity || 9.8, duration: 8 },
        ground: { type: 'flat', angle: 0, y: 0, length: 30 },
        objects: [
          {
            id: A.id, name: A.name, shape: A.shape,
            width: A.width, height: A.height, radius: A.radius,
            mass: A.mass,
            position: { x: -6, y: halfH },
            velocity: { x: 0, y: 0 },
            color: A.color,
            friction: pickFriction(params),
            forces: [],
            motion: { type: 'free' },
          },
          {
            id: B.id, name: B.name, shape: B.shape,
            width: B.width, height: B.height, radius: B.radius,
            mass: B.mass,
            position: { x: -6 + ropeLen, y: halfH },
            velocity: { x: 0, y: 0 },
            color: B.color,
            friction: pickFriction(params),
            forces: [],
            motion: { type: 'free' },
          },
        ],
        ropes: [{ id: 'r1', length: ropeLen, endA: { type: 'object', objectId: A.id }, endB: { type: 'object', objectId: B.id } }],
        annotation: {
          show: { forces: true, decomposition: false, velocity: true, trajectory: true },
          forceScale: 0.9,
          showNetForce: true,
        },
      };
      attachForces(scene, params, 0);
      return scene;
    },
  },

  /** 圆弧轨道（小球沿轨道下滑） */
  track: {
    label: '圆弧轨道',
    build(params) {
      const obj = pickObject(params, 0);
      const radius = Number.isFinite(params.radius) ? params.radius : 4;
      const center = params.center && Number.isFinite(params.center.x) && Number.isFinite(params.center.y)
        ? { ...params.center }
        : { x: 0, y: -radius + 1 };
      const startAngle = Number.isFinite(params.startAngle) ? params.startAngle : 90;
      const endAngle = Number.isFinite(params.endAngle) ? params.endAngle : 270;
      const initAngle = Number.isFinite(params.initialAngle) ? params.initialAngle : startAngle + 10;
      const scene = {
        title: params.title || '圆弧轨道',
        world: { gravity: params.gravity || 9.8, duration: 8 },
        ground: { type: 'none', angle: 0, y: 0, length: 0 },
        track: { type: 'arc', center, radius, startAngle, endAngle, color: '#8b9dc3' },
        objects: [{
          id: obj.id, name: obj.name || '小球', shape: 'circle',
          radius: obj.radius, mass: obj.mass,
          position: {
            x: center.x + radius * Math.cos((initAngle * Math.PI) / 180),
            y: center.y + radius * Math.sin((initAngle * Math.PI) / 180),
          },
          velocity: { x: 0, y: 0 },
          color: obj.color,
          friction: { static: 0, kinetic: 0 },
          forces: [],
          motion: { type: 'track', track: { angle: initAngle, omega: 0 } },
        }],
        annotation: {
          show: { forces: true, decomposition: false, velocity: true, trajectory: true },
          forceScale: 0.9,
          showNetForce: true,
        },
      };
      return scene;
    },
  },
};

/**
 * 根据识别结果生成精确场景。
 * @param {object} result { problemType, title, params }
 * @returns {object|null} 场景对象（未规范化）
 */
export function buildSceneFromRecognition(result) {
  if (!result || typeof result !== 'object') return null;
  const t = TEMPLATES[result.problemType];
  if (!t) return null;
  try {
    return t.build({ ...(result.params || {}), title: result.title });
  } catch (e) {
    return null;
  }
}

/** 供识别 prompt 使用的题型清单描述 */
export function templateListDescription() {
  return Object.entries(TEMPLATES)
    .map(([id, t]) => `- ${id}：${t.label}`)
    .join('\n');
}
