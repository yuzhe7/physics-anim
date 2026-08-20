/**
 * exam-bank.js — 内置高考真题库
 * 每道真题：题目文字 + 关键物理量 + 对应场景（引用 sample-scenes 的精确场景）。
 */

export const EXAM_BANK = [
  {
    id: 'exam-incline',
    title: '斜面上物块下滑',
    source: '经典例题',
    question: '质量 m = 2 kg 的物块放在倾角 θ = 30° 的斜面上，物块与斜面间动摩擦因数 μ = 0.25。物块由静止释放，求物块沿斜面下滑的加速度大小 a。',
    sampleId: 'incline',
    keyPoints: '沿斜面：a = g(sinθ − μcosθ) = 9.8×(0.5 − 0.25×0.866) ≈ 2.78 m/s²',
  },
  {
    id: 'exam-projectile',
    title: '平抛运动',
    source: '经典例题',
    question: '小球从高度 h = 5 m 处水平抛出，初速度 v₀ = 6 m/s。求小球落地时间 t 和水平射程 x。（g = 9.8 m/s²）',
    sampleId: 'projectile',
    keyPoints: 't = √(2h/g) ≈ 1.01 s；x = v₀t ≈ 6.06 m',
  },
  {
    id: 'exam-oblique',
    title: '斜抛运动',
    source: '经典例题',
    question: '小球以 v₀ = 10 m/s、与水平方向成 θ 角的初速度斜向上抛出，落在水平地面上。观察其轨迹与最高点、射程。',
    sampleId: 'projectile-oblique',
    keyPoints: '竖直上抛分量决定飞行时间；水平匀速决定射程',
  },
  {
    id: 'exam-vertical',
    title: '竖直上抛',
    source: '经典例题',
    question: '小球以 v₀ = 10 m/s 的初速度竖直向上抛出。求上升的最大高度 H 和上升到最高点的时间 t。（g = 9.8 m/s²）',
    sampleId: 'vertical-throw',
    keyPoints: 't = v₀/g ≈ 1.02 s；H = v₀²/(2g) ≈ 5.10 m',
  },
  {
    id: 'exam-freefall',
    title: '自由落体',
    source: '经典例题',
    question: '小球从高度 h = 10 m 处由静止自由释放。求落地时间 t 和落地速度 v。（g = 9.8 m/s²）',
    sampleId: 'free-fall',
    keyPoints: 't = √(2h/g) ≈ 1.43 s；v = √(2gh) ≈ 14.0 m/s',
  },
  {
    id: 'exam-collision',
    title: '弹性碰撞（动量守恒）',
    source: '经典例题',
    question: '质量均为 m = 2 kg 的两球，A 球以 v = 3 m/s 正碰静止的 B 球，碰撞为完全弹性。求碰后两球的速度。',
    sampleId: 'collision',
    keyPoints: '等质量弹性对心碰撞：速度交换，vA = 0，vB = 3 m/s',
  },
  {
    id: 'exam-connected',
    title: '连接体（绳连两物块）',
    source: '经典例题',
    question: 'mA = 2 kg、mB = 1 kg 的两物块用轻绳相连，放在光滑水平面上。用 F = 12 N 的水平力拉 A，求整体加速度和绳的张力。',
    sampleId: 'connected-blocks',
    keyPoints: '整体：a = F/(mA+mB) = 4 m/s²；张力 T = mB·a = 4 N',
  },
  {
    id: 'exam-spring',
    title: '弹簧振子（简谐运动）',
    source: '经典例题',
    question: '质量 m = 1 kg 的物块连在劲度系数 k = 20 N/m 的轻弹簧上，在光滑水平面上振动。弹簧被拉伸 2 m 后释放，求振动周期 T。',
    sampleId: 'spring-oscillator',
    keyPoints: 'T = 2π√(m/k) = 2π√(1/20) ≈ 1.40 s',
  },
  {
    id: 'exam-incline-up',
    title: '物块冲上斜面',
    source: '经典例题',
    question: '质量 m = 2 kg 的物块以 v₀ = 5 m/s 沿倾角 30° 的斜面向上运动，动摩擦因数 μ = 0.25。求物块沿斜面上升的最大距离。',
    sampleId: 'incline-up',
    keyPoints: '沿斜面向上减速：a = g(sinθ + μcosθ) ≈ 7.02 m/s²；上升距离 s = v₀²/(2a)',
  },
  {
    id: 'exam-decelerate',
    title: '水平面摩擦减速',
    source: '经典例题',
    question: '质量 m = 2 kg 的物块以 v₀ = 8 m/s 的初速度在水平面上滑行，动摩擦因数 μ = 0.25。求物块滑行的距离。',
    sampleId: 'slide-decelerate',
    keyPoints: 'a = μg = 2.45 m/s²；s = v₀²/(2a) ≈ 13.1 m',
  },
  {
    id: 'exam-finite',
    title: '滑出平面边缘',
    source: '经典例题',
    question: '物块在光滑水平面上以 v₀ = 6 m/s 向右滑行，平面右端有限。物块滑出平面边缘后做平抛运动，观察其轨迹。',
    sampleId: 'finite-plane',
    keyPoints: '离开平面后：水平匀速 + 竖直自由落体（平抛）',
  },
];

export function getExamById(id) {
  return EXAM_BANK.find(e => e.id === id) || null;
}
