/**
 * sample-scenes.js — 内置经典题型示例
 * 用于无 API key 时体验动画，也作为识别场景的参考模板。
 */

export const SAMPLES = [
  {
    id: 'incline',
    label: '斜面上物块下滑（有摩擦）',
    scene: {
      title: '斜面上的物块',
      world: { gravity: 9.8, duration: 8, timeScale: 1 },
      ground: { type: 'inclined', angle: -30, y: 0, length: 16 },
      objects: [
        {
          id: 'block1',
          name: '物块',
          shape: 'rect',
          width: 1, height: 0.6,
          mass: 2,
          position: { x: -5, y: 3.19 }, // 落在斜面（左高右低）上
          velocity: { x: 0, y: 0 },
          color: '#4f8cff',
          friction: { static: 0.3, kinetic: 0.25 },
          forces: [],
          motion: { type: 'free' },
        },
      ],
      annotation: { show: { forces: true, decomposition: true, velocity: true, trajectory: true }, forceScale: 0.9, showNetForce: true },
    },
  },
  {
    id: 'horizontal-pull',
    label: '水平面物块受拉力',
    scene: {
      title: '水平面物块受斜拉力',
      world: { gravity: 9.8, duration: 10, timeScale: 1 },
      ground: { type: 'flat', angle: 0, y: 0, length: 20 },
      objects: [
        {
          id: 'block1',
          name: '物块',
          shape: 'rect',
          width: 1, height: 0.6,
          mass: 2,
          position: { x: -6, y: 0.3 },
          velocity: { x: 0, y: 0 },
          color: '#4f8cff',
          friction: { static: 0.4, kinetic: 0.3 },
          forces: [
            { id: 'F1', label: '拉力F', type: 'applied', magnitude: 12, angle: 30 },
          ],
          motion: { type: 'free' },
        },
      ],
      annotation: { show: { forces: true, decomposition: true, velocity: true, trajectory: true }, forceScale: 0.9, showNetForce: true },
    },
  },
  {
    id: 'projectile',
    label: '平抛运动',
    scene: {
      title: '平抛运动',
      world: { gravity: 9.8, duration: 4, timeScale: 1 },
      ground: { type: 'flat', angle: 0, y: 0, length: 30 },
      objects: [
        {
          id: 'ball1',
          name: '小球',
          shape: 'circle',
          radius: 0.35,
          mass: 0.5,
          position: { x: -8, y: 5 },
          velocity: { x: 6, y: 0 },
          color: '#f472b6',
          friction: { static: 0, kinetic: 0 },
          forces: [],
          motion: { type: 'free' },
        },
      ],
      annotation: { show: { forces: true, decomposition: false, velocity: true, trajectory: true }, forceScale: 0.9, showNetForce: true },
    },
  },
  {
    id: 'projectile-oblique',
    label: '斜抛运动',
    scene: {
      title: '斜抛运动',
      world: { gravity: 9.8, duration: 6, timeScale: 1 },
      ground: { type: 'flat', angle: 0, y: 0, length: 30 },
      objects: [
        {
          id: 'ball1',
          name: '小球',
          shape: 'circle',
          radius: 0.35,
          mass: 0.5,
          position: { x: -8, y: 0.35 },
          velocity: { x: 8, y: 10 }, // 斜向上抛
          color: '#f472b6',
          friction: { static: 0, kinetic: 0 },
          forces: [],
          motion: { type: 'free' },
        },
      ],
      annotation: { show: { forces: true, decomposition: false, velocity: true, trajectory: true }, forceScale: 0.9, showNetForce: true },
    },
  },
  {
    id: 'circular',
    label: '匀速圆周运动',
    scene: {
      title: '匀速圆周运动',
      world: { gravity: 0, duration: 6, timeScale: 1 }, // 桌面俯视，忽略重力
      ground: { type: 'none', angle: 0, y: 0, length: 0 },
      objects: [
        {
          id: 'ball1',
          name: '小球',
          shape: 'circle',
          radius: 0.4,
          mass: 1,
          position: { x: 3, y: 0 },
          velocity: { x: 0, y: 6 },
          color: '#34d399',
          friction: { static: 0, kinetic: 0 },
          forces: [],
          motion: { type: 'circular', circular: { center: { x: 0, y: 0 }, omega: 2 } },
        },
      ],
      annotation: { show: { forces: true, decomposition: false, velocity: true, trajectory: true }, forceScale: 1.0, showNetForce: false },
    },
  },
  {
    id: 'collision',
    label: '两球弹性碰撞',
    scene: {
      title: '两球对心弹性碰撞',
      world: { gravity: 0, duration: 6, timeScale: 1 },
      ground: { type: 'none', angle: 0, y: 0, length: 0 },
      objects: [
        {
          id: 'ball1', name: '小球A', shape: 'circle', radius: 0.5, mass: 2,
          position: { x: -6, y: 0 }, velocity: { x: 3, y: 0 }, color: '#4f8cff',
          friction: { static: 0, kinetic: 0 }, forces: [], motion: { type: 'free' },
        },
        {
          id: 'ball2', name: '小球B', shape: 'circle', radius: 0.5, mass: 2,
          position: { x: 0, y: 0 }, velocity: { x: 0, y: 0 }, color: '#f472b6',
          friction: { static: 0, kinetic: 0 }, forces: [], motion: { type: 'free' },
        },
      ],
      annotation: { show: { forces: false, decomposition: false, velocity: true, trajectory: true }, forceScale: 0.8, showNetForce: false },
    },
  },
  {
    id: 'spring-oscillator',
    label: '弹簧振子（简谐运动）',
    scene: {
      title: '水平弹簧振子',
      world: { gravity: 0, duration: 10, timeScale: 1 },
      ground: { type: 'none', angle: 0, y: 0, length: 0 },
      objects: [
        {
          id: 'block1', name: '物块', shape: 'rect', width: 1, height: 0.6, mass: 1,
          position: { x: 0, y: 0 }, velocity: { x: 0, y: 0 }, color: '#4f8cff',
          friction: { static: 0, kinetic: 0 }, forces: [], motion: { type: 'free' },
        },
      ],
      springs: [
        {
          id: 's1', k: 20, restLength: 4,
          endA: { type: 'anchor', position: { x: -6, y: 0 } },
          endB: { type: 'object', objectId: 'block1' },
        },
      ],
      annotation: { show: { forces: true, decomposition: false, velocity: true, trajectory: true }, forceScale: 0.9, showNetForce: true },
    },
  },
  {
    id: 'connected-blocks',
    label: '连接体（绳连两物块）',
    scene: {
      title: '水平连接体',
      world: { gravity: 9.8, duration: 8, timeScale: 1 },
      ground: { type: 'flat', angle: 0, y: 0, length: 30 },
      objects: [
        {
          id: 'A', name: '物块A', shape: 'rect', width: 1, height: 0.6, mass: 2,
          position: { x: -6, y: 0.3 }, velocity: { x: 0, y: 0 }, color: '#4f8cff',
          friction: { static: 0, kinetic: 0 },
          forces: [ { id: 'F', label: '拉力F', type: 'applied', magnitude: 12, angle: 0 } ],
          motion: { type: 'free' },
        },
        {
          id: 'B', name: '物块B', shape: 'rect', width: 1, height: 0.6, mass: 1,
          position: { x: -4.5, y: 0.3 }, velocity: { x: 0, y: 0 }, color: '#f472b6',
          friction: { static: 0, kinetic: 0 }, forces: [], motion: { type: 'free' },
        },
      ],
      ropes: [
        { id: 'r1', length: 1.5, endA: { type: 'object', objectId: 'A' }, endB: { type: 'object', objectId: 'B' } },
      ],
      annotation: { show: { forces: true, decomposition: false, velocity: true, trajectory: true }, forceScale: 0.9, showNetForce: true },
    },
  },
  {
    id: 'track-arc',
    label: '圆弧轨道（小球下滑）',
    scene: {
      title: '圆弧轨道',
      world: { gravity: 9.8, duration: 6, timeScale: 1 },
      ground: { type: 'none', angle: 0, y: 0, length: 0 },
      track: {
        type: 'arc',
        center: { x: 0, y: -3 },
        radius: 4,
        startAngle: 90,
        endAngle: 270,
        color: '#8b9dc3',
      },
      objects: [
        {
          id: 'ball1', name: '小球', shape: 'circle', radius: 0.4, mass: 1,
          position: { x: 0, y: 1 }, velocity: { x: 0, y: 0 }, color: '#f472b6',
          friction: { static: 0, kinetic: 0 }, forces: [],
          motion: { type: 'track', track: { angle: 100, omega: 0 } },
        },
      ],
      annotation: { show: { forces: true, decomposition: false, velocity: true, trajectory: true }, forceScale: 0.9, showNetForce: true },
    },
  },
  {
    id: 'vertical-throw',
    label: '竖直上抛',
    scene: {
      title: '竖直上抛',
      world: { gravity: 9.8, duration: 4, timeScale: 1 },
      ground: { type: 'flat', angle: 0, y: 0, length: 20 },
      objects: [
        {
          id: 'ball1', name: '小球', shape: 'circle', radius: 0.35, mass: 0.5,
          position: { x: -4, y: 0.35 }, velocity: { x: 0, y: 10 }, color: '#f472b6',
          friction: { static: 0, kinetic: 0 }, forces: [], motion: { type: 'free' },
        },
      ],
      annotation: { show: { forces: true, decomposition: false, velocity: true, trajectory: true }, forceScale: 0.9, showNetForce: true },
    },
  },
  {
    id: 'slide-decelerate',
    label: '水平面摩擦减速',
    scene: {
      title: '水平面物块减速',
      world: { gravity: 9.8, duration: 6, timeScale: 1 },
      ground: { type: 'flat', angle: 0, y: 0, length: 30 },
      objects: [
        {
          id: 'block1', name: '物块', shape: 'rect', width: 1, height: 0.6, mass: 2,
          position: { x: -12, y: 0.3 }, velocity: { x: 8, y: 0 }, color: '#4f8cff',
          friction: { static: 0.3, kinetic: 0.25 }, forces: [], motion: { type: 'free' },
        },
      ],
      annotation: { show: { forces: true, decomposition: true, velocity: true, trajectory: true }, forceScale: 0.9, showNetForce: true },
    },
  },
  {
    id: 'free-fall',
    label: '自由落体',
    scene: {
      title: '自由落体',
      world: { gravity: 9.8, duration: 3, timeScale: 1 },
      ground: { type: 'flat', angle: 0, y: 0, length: 20 },
      objects: [
        {
          id: 'ball1', name: '小球', shape: 'circle', radius: 0.35, mass: 0.5,
          position: { x: 0, y: 10 }, velocity: { x: 0, y: 0 }, color: '#f472b6',
          friction: { static: 0, kinetic: 0 }, forces: [], motion: { type: 'free' },
        },
      ],
      annotation: { show: { forces: true, decomposition: false, velocity: true, trajectory: true }, forceScale: 0.9, showNetForce: true },
    },
  },
  {
    id: 'incline-pull',
    label: '斜面上物块受拉力',
    scene: {
      title: '斜面上物块受拉力',
      world: { gravity: 9.8, duration: 8, timeScale: 1 },
      ground: { type: 'inclined', angle: -30, y: 0, length: 18 },
      objects: [
        {
          id: 'block1', name: '物块', shape: 'rect', width: 1, height: 0.6, mass: 2,
          position: { x: -4, y: 2.61 }, velocity: { x: 0, y: 0 }, color: '#4f8cff',
          friction: { static: 0.3, kinetic: 0.25 },
          forces: [ { id: 'F', label: '拉力F', type: 'applied', magnitude: 15, angle: 150 } ],
          motion: { type: 'free' },
        },
      ],
      annotation: { show: { forces: true, decomposition: true, velocity: true, trajectory: true }, forceScale: 0.9, showNetForce: true },
    },
  },
  {
    id: 'vertical-spring',
    label: '竖直弹簧振子',
    scene: {
      title: '竖直弹簧振子',
      world: { gravity: 9.8, duration: 8, timeScale: 1 },
      ground: { type: 'none', angle: 0, y: 0, length: 0 },
      objects: [
        {
          id: 'block1', name: '物块', shape: 'rect', width: 1, height: 0.6, mass: 1,
          position: { x: 0, y: -2 }, velocity: { x: 0, y: 0 }, color: '#4f8cff',
          friction: { static: 0, kinetic: 0 }, forces: [], motion: { type: 'free' },
        },
      ],
      springs: [
        { id: 's1', k: 20, restLength: 4, endA: { type: 'anchor', position: { x: 0, y: 2 } }, endB: { type: 'object', objectId: 'block1' } },
      ],
      annotation: { show: { forces: true, decomposition: false, velocity: true, trajectory: true }, forceScale: 0.9, showNetForce: true },
    },
  },
  {
    id: 'incline-up',
    label: '物块冲上斜面',
    scene: {
      title: '物块冲上斜面',
      world: { gravity: 9.8, duration: 6, timeScale: 1 },
      ground: { type: 'inclined', angle: -30, y: 0, length: 18 },
      objects: [
        {
          id: 'block1', name: '物块', shape: 'rect', width: 1, height: 0.6, mass: 2,
          position: { x: 2, y: -0.85 }, velocity: { x: -4.33, y: 2.5 }, color: '#4f8cff',
          friction: { static: 0.3, kinetic: 0.25 }, forces: [], motion: { type: 'free' },
        },
      ],
      annotation: { show: { forces: true, decomposition: true, velocity: true, trajectory: true }, forceScale: 0.9, showNetForce: true },
    },
  },
  {
    id: 'finite-plane',
    label: '有限平面（滑出边缘）',
    scene: {
      title: '物块滑出平面边缘',
      world: { gravity: 9.8, duration: 4, timeScale: 1 },
      ground: { type: 'flat', angle: 0, y: 0, length: 10, xMin: -8, xMax: 2 },
      objects: [
        {
          id: 'block1', name: '物块', shape: 'rect', width: 1, height: 0.6, mass: 2,
          position: { x: -7, y: 0.3 }, velocity: { x: 6, y: 0 }, color: '#4f8cff',
          friction: { static: 0, kinetic: 0 }, forces: [], motion: { type: 'free' },
        },
      ],
      annotation: { show: { forces: true, decomposition: false, velocity: true, trajectory: true }, forceScale: 0.9, showNetForce: true },
    },
  },
];

export function getSampleById(id) {
  return SAMPLES.find(s => s.id === id) || null;
}
