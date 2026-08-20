/**
 * physics.js — 2D 物理引擎
 *
 * 世界坐标系：x 向右，y 向上，单位米(m)、牛顿(N)、秒(s)。
 * 采用半隐式欧拉积分 + 固定子步长，处理：
 *   - 重力、显式外力
 *   - 地面/斜面接触约束（支持力）
 *   - 静摩擦与动摩擦
 *   - 匀速圆周运动（参数化）
 *   - 两物体间的圆碰撞（可选，弹性）
 */

const SUBSTEP_DT = 1 / 240; // 固定物理子步长
const CONTACT_EPS = 1e-4;   // 接触判定容差

const deg2rad = d => (d * Math.PI) / 180;

export class PhysicsWorld {
  /**
   * @param {object} scene 已通过 sanitizeScene 规范化的场景
   */
  constructor(scene) {
    this.scene = scene;
    this.t = 0;
    this.time = 0;            // 逻辑时间（受 timeScale 影响）
    this.accum = 0;           // 渲染帧时间累积
    this.bodies = new Map();
    this.trails = new Map();  // id -> [{x,y},...]
    // 物理量历史采样（供图表）
    this.history = [];        // [{t, objects: {id: {x,y,vx,vy,speed,ke,pe,te,ax,ay}}}]
    this.sampleInterval = 0.02; // 采样间隔（秒，模拟时间）
    this._lastSampleTime = -1;
    this._initBodies();
  }

  _initBodies() {
    this.bodies.clear();
    this.trails.clear();
    for (const def of this.scene.objects) {
      const p = { ...def.position };
      this.bodies.set(def.id, {
        def,
        pos: p,
        vel: { ...def.velocity },
        forces: [],          // 当前受力向量（渲染用）
        onGround: false,
        sliding: false,
        normalMag: 0,
        angle: 0,            // 物体朝向（度）
        prevPos: { ...p },   // 上一状态（渲染插值用）
        prevAngle: 0,
        // 圆周运动的初始相位
        phase: 0,
      });
      this.trails.set(def.id, [{ ...def.position }]);
    }
    // 计算圆周运动初始相位
    for (const b of this.bodies.values()) {
      if (b.def.motion.type === 'circular') {
        const c = b.def.motion.circular.center;
        const dx = b.pos.x - c.x;
        const dy = b.pos.y - c.y;
        b.phase = Math.atan2(dy, dx);
        const r = Math.hypot(dx, dy) || 1;
        const omega = b.def.motion.circular.omega;
        b.vel = { x: -omega * r * Math.sin(b.phase), y: omega * r * Math.cos(b.phase) };
      } else if (b.def.motion.type === 'track') {
        // 圆弧轨道：按初始角度/角速度定位
        const t = this.scene.track;
        if (t) {
          b.trackAngle = (b.def.motion.track.angle * Math.PI) / 180;
          b.trackOmega = b.def.motion.track.omega;
          const c = t.center, R = t.radius;
          b.pos = { x: c.x + R * Math.cos(b.trackAngle), y: c.y + R * Math.sin(b.trackAngle) };
          b.prevPos = { ...b.pos };
          b.vel = {
            x: -b.trackOmega * R * Math.sin(b.trackAngle),
            y: b.trackOmega * R * Math.cos(b.trackAngle),
          };
        }
      }
    }
  }

  /** 重置到初始状态 */
  reset() {
    this.t = 0;
    this.time = 0;
    this.accum = 0;
    this.history = [];
    this._lastSampleTime = -1;
    this._initBodies();
    this._sample(); // 记录 t=0 初始点
  }

  /** 推进逻辑时间 dt 秒（内部做固定子步） */
  step(dt) {
    this._savePrev();
    const steps = Math.max(1, Math.round(dt / SUBSTEP_DT));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) this._substep(h);
    this.time += dt;
    this.t = this.time;
    this._sample();
  }

  /** 保存上一状态（供帧间插值） */
  _savePrev() {
    for (const b of this.bodies.values()) {
      b.prevPos.x = b.pos.x;
      b.prevPos.y = b.pos.y;
      b.prevAngle = b.angle;
    }
  }

  /** 按固定间隔采样物理量（供图表绘制） */
  _sample() {
    if (this.time - this._lastSampleTime < this.sampleInterval) return;
    this._lastSampleTime = this.time;
    const frame = { t: this.time, objects: {} };
    for (const b of this.bodies.values()) {
      const m = b.def.mass;
      const speed = Math.hypot(b.vel.x, b.vel.y);
      const ke = 0.5 * m * speed * speed;
      const pe = m * this.scene.world.gravity * b.pos.y; // 重力势能（相对 y=0）
      const a = b._active ? { x: b._active.x / m, y: b._active.y / m } : { x: 0, y: 0 };
      frame.objects[b.def.id] = {
        x: b.pos.x, y: b.pos.y,
        vx: b.vel.x, vy: b.vel.y, speed,
        ke, pe, te: ke + pe,
        ax: a.x, ay: a.y,
      };
    }
    // 弹性势能：均摊到相连物体
    for (const s of (this.scene.springs || [])) {
      const pA = this._springEndPos(s.endA);
      const pB = this._springEndPos(s.endB);
      const L = Math.hypot(pB.x - pA.x, pB.y - pA.y);
      const spe = 0.5 * s.k * (L - s.restLength) ** 2;
      const ids = [];
      if (s.endA.type === 'object') ids.push(s.endA.objectId);
      if (s.endB.type === 'object') ids.push(s.endB.objectId);
      if (ids.length === 0) continue;
      const share = spe / ids.length;
      for (const id of ids) {
        const d = frame.objects[id];
        if (d) { d.pe += share; d.te = d.ke + d.pe; }
      }
    }
    this.history.push(frame);
    if (this.history.length > 20000) this.history.shift();
  }

  _substep(h) {
    this.t += h;
    const bodies = [...this.bodies.values()];

    // 1) 计算每个物体的主动力（重力 + 显式外力），并做初步积分
    for (const b of bodies) {
      if (b.def.motion.type === 'circular' || b.def.motion.type === 'track') continue;
      const m = b.def.mass;
      const g = this.scene.world.gravity;

      // 重力
      const W = { x: 0, y: -m * g };
      // 显式外力
      const applied = { x: 0, y: 0 };
      for (const f of b.def.forces) {
        if (!f.enabled || f.magnitude === 0) continue;
        const a = deg2rad(f.angle);
        applied.x += f.magnitude * Math.cos(a);
        applied.y += f.magnitude * Math.sin(a);
      }
      b._active = { x: W.x + applied.x, y: W.y + applied.y };
    }

    // 1.5) 弹簧力叠加到主动力
    this._applySpringForces();

    // 半隐式欧拉（临时）
    const MAX_SPEED = 1e5;
    for (const b of bodies) {
      if (b.def.motion.type === 'circular' || b.def.motion.type === 'track') continue;
      const m = b.def.mass;
      b.vel.x += (b._active.x / m) * h;
      b.vel.y += (b._active.y / m) * h;
      // NaN/Infinity/超速防护
      if (!Number.isFinite(b.vel.x)) b.vel.x = 0;
      if (!Number.isFinite(b.vel.y)) b.vel.y = 0;
      const sp = Math.hypot(b.vel.x, b.vel.y);
      if (sp > MAX_SPEED) { b.vel.x *= MAX_SPEED / sp; b.vel.y *= MAX_SPEED / sp; }
      b.pos.x += b.vel.x * h;
      b.pos.y += b.vel.y * h;
      if (!Number.isFinite(b.pos.x)) b.pos.x = 0;
      if (!Number.isFinite(b.pos.y)) b.pos.y = 0;
    }

    // 2) 接触解析（地面/斜面）
    for (const b of bodies) {
      if (b.def.motion.type === 'circular' || b.def.motion.type === 'track') continue;
      this._resolveGroundContact(b, h);
    }

    // 3) 圆周运动参数化
    for (const b of bodies) {
      if (b.def.motion.type !== 'circular') continue;
      const c = b.def.motion.circular.center;
      const omega = b.def.motion.circular.omega;
      const r = Math.hypot(b.pos.x - c.x, b.pos.y - c.y) || 1;
      b.phase += omega * h;
      b.pos = { x: c.x + r * Math.cos(b.phase), y: c.y + r * Math.sin(b.phase) };
      b.vel = { x: -omega * r * Math.sin(b.phase), y: omega * r * Math.cos(b.phase) };
    }

    // 3.5) 圆弧轨道运动
    this._stepTracks(h);

    // 4) 物体间圆碰撞（可选，弹性）
    this._resolveBodyCollisions(bodies);

    // 4.5) 绳约束（不可伸长）
    this._resolveRopes();

    // 4.8) 物体朝向：斜面接触时贴合斜面，平滑过渡
    for (const b of bodies) {
      if (b.def.motion.type === 'circular' || b.def.motion.type === 'track') continue;
      const target = (b.onGround && this.scene.ground.type === 'inclined') ? this.scene.ground.angle : 0;
      b.angle += (target - b.angle) * Math.min(1, 10 * h);
    }

    // 5) 汇总每个物体的受力向量（供渲染），并记录轨迹
    for (const b of bodies) this._collectForces(b);

    for (const b of bodies) {
      const tr = this.trails.get(b.def.id);
      tr.push({ ...b.pos });
      const maxLen = 240;
      if (tr.length > maxLen) tr.shift();
    }
  }

  /** 圆弧轨道运动：重力切向驱动 + 角度范围约束 */
  _stepTracks(h) {
    const t = this.scene.track;
    if (!t) return;
    const g = this.scene.world.gravity;
    const R = t.radius;
    const start = (t.startAngle * Math.PI) / 180;
    const end = (t.endAngle * Math.PI) / 180;
    for (const b of this.bodies.values()) {
      if (b.def.motion.type !== 'track') continue;
      // 竖直平面圆弧轨道：切向角加速度 α = -(g/R)·cosθ
      const alpha = -(g / R) * Math.cos(b.trackAngle);
      b.trackOmega += alpha * h;
      b.trackAngle += b.trackOmega * h;
      // NaN 防护
      if (!Number.isFinite(b.trackAngle)) b.trackAngle = 0;
      if (!Number.isFinite(b.trackOmega)) b.trackOmega = 0;
      // 角度范围约束（到端点停住）
      if (b.trackAngle < start) { b.trackAngle = start; if (b.trackOmega < 0) b.trackOmega = 0; }
      if (b.trackAngle > end) { b.trackAngle = end; if (b.trackOmega > 0) b.trackOmega = 0; }
      const c = t.center;
      b.pos = { x: c.x + R * Math.cos(b.trackAngle), y: c.y + R * Math.sin(b.trackAngle) };
      b.vel = {
        x: -b.trackOmega * R * Math.sin(b.trackAngle),
        y: b.trackOmega * R * Math.cos(b.trackAngle),
      };
    }
  }

  /** 计算弹簧力并叠加到两端物体的主动力上 */
  _applySpringForces() {
    const springs = this.scene.springs || [];
    for (const s of springs) {
      const pA = this._springEndPos(s.endA);
      const pB = this._springEndPos(s.endB);
      const dx = pB.x - pA.x, dy = pB.y - pA.y;
      const L = Math.hypot(dx, dy) || 1e-9;
      const ux = dx / L, uy = dy / L;
      const F = -s.k * (L - s.restLength); // 沿 u（A→B）方向作用于 B 的力
      const fx = F * ux, fy = F * uy;
      if (s.endB.type === 'object') {
        const b = this.bodies.get(s.endB.objectId);
        if (b && b.def.motion.type !== 'circular') {
          b._active.x += fx; b._active.y += fy;
          b._springVec = { x: fx, y: fy };
        }
      }
      if (s.endA.type === 'object') {
        const b = this.bodies.get(s.endA.objectId);
        if (b && b.def.motion.type !== 'circular') {
          b._active.x -= fx; b._active.y -= fy;
          b._springVec = { x: -fx, y: -fy };
        }
      }
    }
  }

  _springEndPos(end) {
    if (end.type === 'object') {
      const b = this.bodies.get(end.objectId);
      return b ? { x: b.pos.x, y: b.pos.y } : { x: 0, y: 0 };
    }
    return { x: end.position.x, y: end.position.y };
  }

  /**
   * 地面/斜面接触与摩擦。法向 n 指向物体应处的自由空间一侧；
   * 接触面切向 t 沿 "斜面向上 / 地面 +x" 方向。
   */
  _resolveGroundContact(b, h) {
    const g = this.scene.ground;
    if (g.type === 'none') { b.onGround = false; b.sliding = false; b.normalMag = 0; return; }

    let n, t, foot; // foot = 物体接触点（底部中心）
    const halfH = b.def.shape === 'circle' ? b.def.radius : b.def.height / 2;
    const footX = b.pos.x;
    const footY = b.pos.y - halfH;

    if (g.type === 'flat') {
      n = { x: 0, y: 1 };
      t = { x: 1, y: 0 };
      foot = footY - g.y;
    } else { // inclined
      const th = deg2rad(g.angle);
      n = { x: -Math.sin(th), y: Math.cos(th) };
      t = { x: Math.cos(th), y: Math.sin(th) };
      // 有符号距离：底部点相对斜面（过 (0,g.y)）沿法向 n 的偏移，正=在自由空间
      foot = footX * n.x + (footY - g.y) * n.y;
    }

    // 有限平面：物体超出平面 x 范围则不受约束（滑出边缘会掉落/飞出）
    if (g.xMin != null && footX < g.xMin) { b.onGround = false; b.sliding = false; b.normalMag = 0; return; }
    if (g.xMax != null && footX > g.xMax) { b.onGround = false; b.sliding = false; b.normalMag = 0; return; }

    // 未接触（自由空间）
    if (foot > CONTACT_EPS) {
      b.onGround = false; b.sliding = false; b.normalMag = 0;
      return;
    }

    b.onGround = true;
    // 法向主动力大小（压向地面为正）
    const m = b.def.mass;
    const Fn = -(b._active.x * n.x + b._active.y * n.y);
    const N = Math.max(0, Fn);
    b.normalMag = N;

    // 位置修正：把物体推回接触面
    const depth = -foot;
    b.pos.x += n.x * depth;
    b.pos.y += n.y * depth;

    // 法向速度约束（非弹性，恢复系数 0；可后续扩展）
    const vn = b.vel.x * n.x + b.vel.y * n.y;
    if (vn < 0) {
      b.vel.x -= vn * n.x;
      b.vel.y -= vn * n.y;
    }

    // 切向分量与摩擦
    const vt = b.vel.x * t.x + b.vel.y * t.y;       // 当前切向速度
    const Ft = b._active.x * t.x + b._active.y * t.y; // 切向主动力

    const muS = b.def.friction.static;
    const muK = b.def.friction.kinetic;
    const fSmax = muS * N;
    const fK = muK * N;

    let fFriction = 0; // 摩擦力（沿 t 方向为正）
    let sliding = false;

    if (Math.abs(vt) > 1e-6) {
      // 有滑动 → 动摩擦
      sliding = true;
      const dir = Math.sign(vt);
      fFriction = -dir * fK;
      // 动摩擦减速度
      const dv = (fFriction / m) * h;
      const newVt = vt + dv;
      if (Math.sign(newVt) !== Math.sign(vt)) {
        b.vel.x -= vt * t.x; b.vel.y -= vt * t.y;
        fFriction = -vt / h * m; // 使刚好停下（近似）
      } else {
        b.vel.x += dv * t.x; b.vel.y += dv * t.y;
      }
    } else if (Math.abs(Ft) <= fSmax) {
      // 静止且静摩擦可平衡
      sliding = false;
      fFriction = -Ft;
      // 切向速度保持 0
      b.vel.x -= (b.vel.x * t.x + b.vel.y * t.y) * t.x;
      b.vel.y -= (b.vel.x * t.x + b.vel.y * t.y) * t.y;
    } else {
      // 静摩擦不足以平衡 → 开始滑动
      sliding = true;
      const dir = Math.sign(Ft);
      fFriction = -dir * fK;
      const dv = (fFriction / m) * h;
      b.vel.x += dv * t.x; b.vel.y += dv * t.y;
    }

    b.sliding = sliding;
    b._frictionVec = { x: fFriction * t.x, y: fFriction * t.y };
    b._normalVec = { x: N * n.x, y: N * n.y };
  }

  /** 物体间弹性圆碰撞（等效半径） */
  _resolveBodyCollisions(bodies) {
    const arr = bodies.filter(b => b.def.motion.type !== 'circular' && b.def.motion.type !== 'track');
    for (let i = 0; i < arr.length; i++) {
      for (let j = i + 1; j < arr.length; j++) {
        const A = arr[i], B = arr[j];
        const rA = this._effectiveRadius(A.def);
        const rB = this._effectiveRadius(B.def);
        const dx = B.pos.x - A.pos.x;
        const dy = B.pos.y - A.pos.y;
        const d = Math.hypot(dx, dy);
        const minD = rA + rB;
        if (d === 0 || d >= minD) continue;

        const nx = dx / d, ny = dy / d;
        const overlap = minD - d;
        const mA = A.def.mass, mB = B.def.mass;
        const total = mA + mB;
        // 分离
        A.pos.x -= nx * overlap * (mB / total);
        A.pos.y -= ny * overlap * (mB / total);
        B.pos.x += nx * overlap * (mA / total);
        B.pos.y += ny * overlap * (mA / total);
        // 一维弹性碰撞（沿法向交换速度分量）
        const vAn = A.vel.x * nx + A.vel.y * ny;
        const vBn = B.vel.x * nx + B.vel.y * ny;
        const vAn2 = ((mA - mB) * vAn + 2 * mB * vBn) / total;
        const vBn2 = ((mB - mA) * vBn + 2 * mA * vAn) / total;
        A.vel.x += (vAn2 - vAn) * nx; A.vel.y += (vAn2 - vAn) * ny;
        B.vel.x += (vBn2 - vBn) * nx; B.vel.y += (vBn2 - vBn) * ny;
      }
    }
  }

  /** 绳约束：不可伸长（只能拉不能推），用投影法修正位置与速度 */
  _resolveRopes() {
    const ropes = this.scene.ropes || [];
    for (let iter = 0; iter < 3; iter++) {
      for (const r of ropes) {
        const pA = this._springEndPos(r.endA);
        const pB = this._springEndPos(r.endB);
        const dx = pB.x - pA.x, dy = pB.y - pA.y;
        const d = Math.hypot(dx, dy) || 1e-9;
        if (d <= r.length) continue; // 松弛
        const nx = dx / d, ny = dy / d;
        const overlap = d - r.length;
        const bA = r.endA.type === 'object' ? this.bodies.get(r.endA.objectId) : null;
        const bB = r.endB.type === 'object' ? this.bodies.get(r.endB.objectId) : null;
        const invA = bA ? 1 / bA.def.mass : 0;
        const invB = bB ? 1 / bB.def.mass : 0;
        const invTotal = invA + invB || 1;
        if (bA) { bA.pos.x += nx * overlap * (invA / invTotal); bA.pos.y += ny * overlap * (invA / invTotal); }
        if (bB) { bB.pos.x -= nx * overlap * (invB / invTotal); bB.pos.y -= ny * overlap * (invB / invTotal); }

        // 速度修正（仅首次迭代，避免过度修正）
        if (iter === 0) {
          const vAn = bA ? bA.vel.x * nx + bA.vel.y * ny : 0;
          const vBn = bB ? bB.vel.x * nx + bB.vel.y * ny : 0;
          const relVn = vBn - vAn;
          if (relVn > 0) {
            const vnAvg = (invA * vAn + invB * vBn) / invTotal;
            if (bA) { bA.vel.x += (vnAvg - vAn) * nx; bA.vel.y += (vnAvg - vAn) * ny; }
            if (bB) { bB.vel.x += (vnAvg - vBn) * nx; bB.vel.y += (vnAvg - vBn) * ny; }
          }
        }
      }
    }
  }

  _effectiveRadius(def) {
    if (def.shape === 'circle') return def.radius;
    return (def.width / 2 + def.height / 2) / 2;
  }

  /** 汇总每个物体当前受力向量（渲染用） */
  _collectForces(b) {
    const m = b.def.mass;
    const g = this.scene.world.gravity;

    if (b.def.motion.type === 'circular') {
      // 圆周运动：向心力 = m ω² r，指向圆心
      const c = b.def.motion.circular.center;
      const omega = b.def.motion.circular.omega;
      const rx = c.x - b.pos.x, ry = c.y - b.pos.y;
      const r = Math.hypot(rx, ry) || 1;
      const Fc = m * omega * omega * r;
      b.forces = [
        { label: '向心力', type: 'applied', x: (rx / r) * Fc, y: (ry / r) * Fc },
        { label: '速度', type: 'velocity', x: b.vel.x, y: b.vel.y },
      ];
      return;
    }

    if (b.def.motion.type === 'track') {
      // 圆弧轨道：重力 + 轨道支持力（法向，指向圆心）+ 速度
      const t = this.scene.track;
      if (!t) { b.forces = []; return; }
      const R = t.radius;
      const th = b.trackAngle;
      const nx = Math.cos(th), ny = Math.sin(th); // 圆心→物体
      const N = Math.max(0, m * g * Math.sin(th) + m * b.trackOmega * b.trackOmega * R);
      b.forces = [
        { label: '重力', type: 'gravity', x: 0, y: -m * g },
        { label: '支持力', type: 'normal', x: -N * nx, y: -N * ny },
        { label: '速度', type: 'velocity', x: b.vel.x, y: b.vel.y },
      ];
      return;
    }

    const list = [];
    const push = (label, type, x, y) => list.push({ label, type, x, y });
    push('重力', 'gravity', 0, -m * g);
    for (const f of b.def.forces) {
      if (!f.enabled || f.magnitude === 0) continue;
      const a = deg2rad(f.angle);
      push(f.label, 'applied', f.magnitude * Math.cos(a), f.magnitude * Math.sin(a));
    }
    if (b._springVec && (Math.abs(b._springVec.x) > 1e-9 || Math.abs(b._springVec.y) > 1e-9)) {
      push('弹力', 'applied', b._springVec.x, b._springVec.y);
    }
    if (b.onGround) {
      if (b._normalVec) push('支持力', 'normal', b._normalVec.x, b._normalVec.y);
      if (b._frictionVec && (Math.abs(b._frictionVec.x) > 1e-9 || Math.abs(b._frictionVec.y) > 1e-9)) {
        push('摩擦力', 'friction', b._frictionVec.x, b._frictionVec.y);
      }
    }
    let net = { x: 0, y: 0 };
    for (const f of list) { net.x += f.x; net.y += f.y; }
    if (this.scene.annotation.showNetForce) push('合力', 'net', net.x, net.y);
    push('速度', 'velocity', b.vel.x, b.vel.y);
    b.forces = list;
  }

  /** 渲染快照：返回每个物体的实时状态；alpha∈[0,1] 为帧间插值系数 */
  getSnapshot(alpha = 1) {
    const a = Math.max(0, Math.min(1, alpha));
    const objects = [];
    for (const b of this.bodies.values()) {
      objects.push({
        def: b.def,
        pos: {
          x: b.prevPos.x + (b.pos.x - b.prevPos.x) * a,
          y: b.prevPos.y + (b.pos.y - b.prevPos.y) * a,
        },
        angle: b.prevAngle + (b.angle - b.prevAngle) * a,
        vel: b.vel,
        forces: b.forces,
        onGround: b.onGround,
        sliding: b.sliding,
        normalMag: b.normalMag,
        trail: this.trails.get(b.def.id),
      });
    }
    return { t: this.time, objects };
  }

  /** 拖拽：设置物体位置（世界坐标） */
  setBodyPosition(id, x, y) {
    const b = this.bodies.get(id);
    if (!b) return;
    b.pos.x = x;
    b.pos.y = y;
    b.prevPos.x = x;
    b.prevPos.y = y;
  }

  /** 拖拽：设置物体速度 */
  setBodyVelocity(id, vx, vy) {
    const b = this.bodies.get(id);
    if (b) { b.vel.x = vx; b.vel.y = vy; }
  }

  /** 是否已到达场景时长 */
  get finished() {
    return this.time >= this.scene.world.duration;
  }
}
