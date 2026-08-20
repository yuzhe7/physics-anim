/**
 * renderer.js — Canvas 渲染器
 *
 * 负责：世界坐标 → 屏幕坐标变换、地面/斜面、物体、力箭头、
 * 合力、速度矢量、力的分解辅助线、运动轨迹。
 * 屏幕坐标系：x 向右，y 向下（Canvas 默认）；世界坐标 y 向上，渲染时翻转。
 */

const FORCE_COLORS = {
  gravity: '#f87171',
  normal: '#34d399',
  friction: '#fbbf24',
  applied: '#818cf8',
  net: '#22d3ee',
  velocity: '#f472b6',
};
const FORCE_LABELS = {
  gravity: '重力', normal: '支持力', friction: '摩擦力',
  applied: '外力', net: '合力', velocity: '速度',
};

const PX_PER_NEWTON = 9;      // 力箭头基础比例（px/N，受 forceScale 调节）
const PX_PER_MPS = 9;         // 速度矢量比例（px/(m/s)）
const ARROW_HEAD = 7;         // 箭头头部尺寸
const TRAIL_LEN = 200;        // 轨迹点显示数量

export class Renderer {
  /**
   * @param {HTMLCanvasElement} canvas
   */
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.view = null; // {minX,maxX,minY,maxY,scale,ox,oy}
  }

  /** 根据 CSS 尺寸与 devicePixelRatio 调整画布 */
  resize(cssW, cssH) {
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
    this.canvas.style.width = cssW + 'px';
    this.canvas.style.height = cssH + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.cssW = cssW;
    this.cssH = cssH;
  }

  /** 场景加载时调用：根据初始包围盒计算固定世界视窗 */
  computeView(scene) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const o of scene.objects) {
      const half = o.shape === 'circle' ? o.radius : Math.max(o.width, o.height) / 2;
      minX = Math.min(minX, o.position.x - half);
      maxX = Math.max(maxX, o.position.x + half);
      minY = Math.min(minY, o.position.y - half);
      maxY = Math.max(maxY, o.position.y + half);
      if (o.motion.type === 'circular') {
        const c = o.motion.circular.center;
        const r = Math.hypot(o.position.x - c.x, o.position.y - c.y) || 1;
        minX = Math.min(minX, c.x - r); maxX = Math.max(maxX, c.x + r);
        minY = Math.min(minY, c.y - r); maxY = Math.max(maxY, c.y + r);
      }
    }
    const g = scene.ground;
    if (g.type !== 'none') {
      const gx1 = g.xMin != null ? g.xMin : -g.length / 2;
      const gx2 = g.xMax != null ? g.xMax : g.length / 2;
      minX = Math.min(minX, gx1);
      maxX = Math.max(maxX, gx2);
      minY = Math.min(minY, g.y);
      maxY = Math.max(maxY, g.y);
      if (g.type === 'inclined') {
        // 斜面两端高度都纳入视图（左高右低/左低右高都正确）
        const th = (g.angle * Math.PI) / 180;
        const yLeft = g.y + Math.tan(th) * gx1;
        const yRight = g.y + Math.tan(th) * gx2;
        minY = Math.min(minY, yLeft, yRight);
        maxY = Math.max(maxY, yLeft, yRight);
      }
    }
    // 圆弧轨道纳入视图
    if (scene.track) {
      const t = scene.track;
      minX = Math.min(minX, t.center.x - t.radius);
      maxX = Math.max(maxX, t.center.x + t.radius);
      minY = Math.min(minY, t.center.y - t.radius);
      maxY = Math.max(maxY, t.center.y + t.radius);
    }
    if (!Number.isFinite(minX)) { minX = -6; maxX = 6; minY = -2; maxY = 6; }
    // 留边距，保证最小范围
    const padX = 2.5, padY = 1.5;
    minX -= padX; maxX += padX; minY -= padY; maxY += padY;
    const minW = 12, minH = 7;
    if (maxX - minX < minW) { const c = (minX + maxX) / 2; minX = c - minW / 2; maxX = c + minW / 2; }
    if (maxY - minY < minH) { const c = (minY + maxY) / 2; minY = c - minH / 2; maxY = c + minH / 2; }
    this.view = { minX, maxX, minY, maxY, zoom: 1, panX: 0, panY: 0 };
  }

  /** 世界 → 屏幕（含缩放平移） */
  toScreen(wx, wy) {
    const v = this.view;
    const scale = this._baseScale() * v.zoom;
    const cx = (v.minX + v.maxX) / 2;
    const cy = (v.minY + v.maxY) / 2;
    const ox = this.cssW / 2 + v.panX;
    const oy = this.cssH / 2 + v.panY;
    return {
      x: ox + (wx - cx) * scale,
      y: oy - (wy - cy) * scale, // 翻转 y
      scale,
    };
  }

  /** 屏幕 → 世界（含缩放平移），供拖拽/悬停/缩放使用 */
  screenToWorld(sx, sy) {
    const v = this.view;
    const scale = this._baseScale() * v.zoom;
    const cx = (v.minX + v.maxX) / 2;
    const cy = (v.minY + v.maxY) / 2;
    const ox = this.cssW / 2 + v.panX;
    const oy = this.cssH / 2 + v.panY;
    return {
      x: cx + (sx - ox) / scale,
      y: cy - (sy - oy) / scale,
      scale,
    };
  }

  /** 基础缩放（像素/米，不含 zoom） */
  _baseScale() {
    const v = this.view;
    return Math.min(this.cssW / (v.maxX - v.minX), this.cssH / (v.maxY - v.minY));
  }

  /** 滚轮缩放（围绕屏幕中心） */
  zoomBy(factor) {
    const v = this.view;
    v.zoom = Math.max(0.3, Math.min(6, v.zoom * factor));
  }

  /** 平移视图（屏幕像素） */
  panBy(dx, dy) {
    this.view.panX += dx;
    this.view.panY += dy;
  }

  /** 重置视图 */
  resetView() {
    this.view.zoom = 1;
    this.view.panX = 0;
    this.view.panY = 0;
  }

  /** 主渲染入口 */
  render(snapshot, scene) {
    this._scene = scene;
    const ctx = this.ctx;
    const w = this.cssW, h = this.cssH;
    ctx.clearRect(0, 0, w, h);

    // 网格背景
    this._drawGrid();

    // 地面
    this._drawGround(scene);

    // 轨道（圆弧）
    this._drawTrack(scene);

    // 轨迹（先画，在物体下层）
    if (scene.annotation.show.trajectory) {
      for (const o of snapshot.objects) this._drawTrail(o);
    }

    // 弹簧
    this._drawSprings(snapshot, scene);

    // 绳
    this._drawRopes(snapshot, scene);

    // 物体与力
    for (const o of snapshot.objects) {
      this._drawObject(o, scene);
    }
  }

  /** 绘制所有弹簧（锯齿线） */
  _drawSprings(snapshot, scene) {
    if (!scene.springs || scene.springs.length === 0) return;
    for (const s of scene.springs) {
      const pA = this._springEndScreen(s.endA, snapshot);
      const pB = this._springEndScreen(s.endB, snapshot);
      this._drawSpringLine(pA, pB);
    }
  }

  _springEndScreen(end, snapshot) {
    if (end.type === 'object') {
      const o = snapshot.objects.find(x => x.def.id === end.objectId);
      if (o) return this.toScreen(o.pos.x, o.pos.y);
      return this.toScreen(0, 0);
    }
    return this.toScreen(end.position.x, end.position.y);
  }

  _drawSpringLine(pA, pB) {
    const ctx = this.ctx;
    const dx = pB.x - pA.x, dy = pB.y - pA.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-3) return;
    const ux = dx / len, uy = dy / len;
    const nx = -uy, ny = ux; // 法向
    const coils = 8, amp = 7, lead = 7;
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pA.x, pA.y);
    ctx.lineTo(pA.x + ux * lead, pA.y + uy * lead);
    const start = lead, end = len - lead;
    if (end > start) {
      const step = (end - start) / coils;
      for (let i = 0; i <= coils; i++) {
        const t = start + step * i;
        const sign = i % 2 === 0 ? 1 : -1;
        ctx.lineTo(pA.x + ux * t + nx * amp * sign, pA.y + uy * t + ny * amp * sign);
      }
    }
    ctx.lineTo(pB.x, pB.y);
    ctx.stroke();
  }

  /** 绘制所有绳子（虚线） */
  _drawRopes(snapshot, scene) {
    if (!scene.ropes || scene.ropes.length === 0) return;
    for (const r of scene.ropes) {
      const pA = this._springEndScreen(r.endA, snapshot);
      const pB = this._springEndScreen(r.endB, snapshot);
      this._drawRopeLine(pA, pB);
    }
  }

  _drawRopeLine(pA, pB) {
    const ctx = this.ctx;
    ctx.strokeStyle = '#e2c08d';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([8, 4]);
    ctx.beginPath();
    ctx.moveTo(pA.x, pA.y);
    ctx.lineTo(pB.x, pB.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  _drawGrid() {
    const ctx = this.ctx;
    const v = this.view;
    const s = this.toScreen(0, 0).scale;
    ctx.strokeStyle = 'rgba(140,160,200,0.06)';
    ctx.lineWidth = 1;
    const step = 1; // 每米一条线
    const x0 = Math.ceil(v.minX / step) * step;
    ctx.beginPath();
    for (let x = x0; x <= v.maxX; x += step) {
      const p = this.toScreen(x, 0);
      ctx.moveTo(p.x, 0); ctx.lineTo(p.x, this.cssH);
    }
    const y0 = Math.ceil(v.minY / step) * step;
    for (let y = y0; y <= v.maxY; y += step) {
      const p = this.toScreen(0, y);
      ctx.moveTo(0, p.y); ctx.lineTo(this.cssW, p.y);
    }
    ctx.stroke();
  }

  _drawGround(scene) {
    const g = scene.ground;
    if (g.type === 'none') return;
    const ctx = this.ctx;
    ctx.strokeStyle = '#5b6b8c';
    ctx.fillStyle = 'rgba(80,100,140,0.25)';
    ctx.lineWidth = 3;

    // 有限平面范围（未设置则画满视图）
    const x1 = g.xMin != null ? Math.max(g.xMin, this.view.minX) : this.view.minX;
    const x2 = g.xMax != null ? Math.min(g.xMax, this.view.maxX) : this.view.maxX;
    if (x2 <= x1) return; // 平面完全在视图外

    if (g.type === 'flat') {
      const p1 = this.toScreen(x1, g.y);
      const p2 = this.toScreen(x2, g.y);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
      // 地面填充
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.lineTo(p2.x, this.cssH);
      ctx.lineTo(p1.x, this.cssH);
      ctx.closePath();
      ctx.fill();
      this._drawHatch(p1, p2, 24);
      // 平面端点标记
      this._drawEdgeMarker(p1);
      this._drawEdgeMarker(p2);
    } else {
      // inclined：画到有限范围
      const th = (g.angle * Math.PI) / 180;
      const yAt = x => g.y + Math.tan(th) * x;
      const p1 = this.toScreen(x1, yAt(x1));
      const p2 = this.toScreen(x2, yAt(x2));
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.lineTo(p2.x, this.cssH);
      ctx.lineTo(p1.x, this.cssH);
      ctx.closePath();
      ctx.fill();
      this._drawHatch(p1, p2, 24);
      this._drawEdgeMarker(p1);
      this._drawEdgeMarker(p2);
    }
  }

  /** 平面端点标记（小圆点，提示平面在此结束） */
  _drawEdgeMarker(p) {
    const ctx = this.ctx;
    ctx.fillStyle = '#e2c08d';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  /** 绘制圆弧轨道 */
  _drawTrack(scene) {
    const t = scene.track;
    if (!t) return;
    const ctx = this.ctx;
    ctx.strokeStyle = t.color || '#8b9dc3';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    const start = (t.startAngle * Math.PI) / 180;
    const end = (t.endAngle * Math.PI) / 180;
    const steps = Math.max(16, Math.round(Math.abs(end - start) / (Math.PI / 60)));
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const a = start + (end - start) * (i / steps);
      const p = this.toScreen(
        t.center.x + t.radius * Math.cos(a),
        t.center.y + t.radius * Math.sin(a)
      );
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }

  _drawHatch(p1, p2, spacing) {
    const ctx = this.ctx;
    const dx = p2.x - p1.x, dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy);
    const nx = -dy / len, ny = dx / len;
    ctx.strokeStyle = 'rgba(120,140,180,0.15)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < len; i += spacing) {
      const bx = p1.x + (dx / len) * i;
      const by = p1.y + (dy / len) * i;
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + nx * 8, by + ny * 8);
    }
    ctx.stroke();
  }

  _drawTrail(o) {
    const ctx = this.ctx;
    const trail = o.trail || [];
    const n = Math.min(trail.length, TRAIL_LEN);
    if (n < 2) return;
    const start = trail.length - n;
    // 渐隐曲线：分段连线，从旧到新透明度和线宽递增
    for (let i = start; i < trail.length - 1; i++) {
      const p0 = this.toScreen(trail[i].x, trail[i].y);
      const p1 = this.toScreen(trail[i + 1].x, trail[i + 1].y);
      const k = (i - start) / (n - 1); // 0..1 旧→新
      ctx.strokeStyle = o.def.color;
      ctx.globalAlpha = 0.08 + 0.7 * k;
      ctx.lineWidth = 1 + 2.6 * k;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  _drawObject(o, scene) {
    const ctx = this.ctx;
    const def = o.def;
    const c = this.toScreen(o.pos.x, o.pos.y);
    const s = c.scale;

    // 物体本体
    ctx.fillStyle = def.color;
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.5;
    if (def.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(c.x, c.y, def.radius * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      const wpx = def.width * s, hpx = def.height * s;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(-((o.angle || 0) * Math.PI) / 180); // 世界角度 → 屏幕旋转（y 翻转取负）
      ctx.fillRect(-wpx / 2, -hpx / 2, wpx, hpx);
      ctx.strokeRect(-wpx / 2, -hpx / 2, wpx, hpx);
      ctx.restore();
    }
    // 名称标签
    ctx.fillStyle = '#e6ebf5';
    ctx.font = '12px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    const labelY = c.y - (def.shape === 'circle' ? def.radius * s : def.height * s / 2) - 8;
    ctx.fillText(`${def.name} (m=${def.mass}kg)`, c.x, labelY);

    // 受力箭头
    if (scene.annotation.show.forces) {
      for (const f of o.forces) {
        if (f.type === 'velocity') {
          if (scene.annotation.show.velocity) this._drawArrow(o, f, s, true);
          continue;
        }
        this._drawArrow(o, f, s, false);
      }
      // 力的分解辅助线（对显式外力）
      if (scene.annotation.show.decomposition) {
        for (const f of o.forces) {
          if (f.type === 'applied') this._drawDecomposition(o, f, s);
        }
      }
    }
  }

  /** 画一个箭头。isVelocity 为 true 时使用速度比例与样式。 */
  _drawArrow(o, f, s, isVelocity) {
    const ctx = this.ctx;
    const color = FORCE_COLORS[f.type] || '#ccc';
    // 作用点：支持力/摩擦力画在底部接触点，其余画在中心
    let ox = o.pos.x, oy = o.pos.y;
    if (f.type === 'normal' || f.type === 'friction') {
      const halfH = o.def.shape === 'circle' ? o.def.radius : o.def.height / 2;
      oy = o.pos.y - halfH;
    }
    const start = this.toScreen(ox, oy);

    let lenPx;
    if (isVelocity) {
      const mag = Math.hypot(f.x, f.y);
      if (mag < 1e-6) return;
      lenPx = mag * PX_PER_MPS; // 速度矢量与视图缩放解耦
    } else {
      const mag = Math.hypot(f.x, f.y);
      if (mag < 1e-6) return;
      lenPx = mag * PX_PER_NEWTON * this._forceScale(o, s);
    }

    const mag = Math.hypot(f.x, f.y) || 1;
    const ux = f.x / mag, uy = f.y / mag; // 世界方向
    const endX = start.x + ux * lenPx;
    const endY = start.y - uy * lenPx; // 屏幕 y 翻转

    // 速度矢量用虚线样式
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = isVelocity ? 1.6 : 2.2;
    ctx.setLineDash(isVelocity ? [5, 4] : []);
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    ctx.setLineDash([]);

    // 箭头头部
    const ang = Math.atan2(endY - start.y, endX - start.x);
    ctx.beginPath();
    ctx.moveTo(endX, endY);
    ctx.lineTo(endX - ARROW_HEAD * Math.cos(ang - 0.4), endY - ARROW_HEAD * Math.sin(ang - 0.4));
    ctx.lineTo(endX - ARROW_HEAD * Math.cos(ang + 0.4), endY - ARROW_HEAD * Math.sin(ang + 0.4));
    ctx.closePath();
    ctx.fill();

    // 标签
    if (isVelocity) {
      const vmag = Math.hypot(f.x, f.y);
      this._drawLabel(`${f.label} ${vmag.toFixed(1)} m/s`, endX, endY, color);
    } else if (f.type !== 'net') {
      const fmag = Math.hypot(f.x, f.y);
      this._drawLabel(`${f.label} ${fmag.toFixed(1)} N`, endX, endY, color);
    } else {
      const fmag = Math.hypot(f.x, f.y);
      this._drawLabel(`合力 ${fmag.toFixed(1)} N`, endX, endY, color);
    }
  }

  /** 力的尺度：与视图缩放解耦，保持箭头大小稳定 */
  _forceScale(o, s) {
    return (this._scene && this._scene.annotation.forceScale) || 1.0;
  }

  _drawLabel(text, x, y, color) {
    const ctx = this.ctx;
    ctx.fillStyle = color;
    ctx.font = 'bold 11px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.strokeStyle = 'rgba(10,14,24,0.7)';
    ctx.lineWidth = 3;
    ctx.strokeText(text, x + 6, y - 4);
    ctx.fillText(text, x + 6, y - 4);
  }

  /** 显式外力的正交分解辅助线（沿地面切向/法向或水平/竖直） */
  _drawDecomposition(o, f, s) {
    const ctx = this.ctx;
    const scene = this._scene;
    if (!scene) return;

    const g = scene.ground;
    let tx, ty, nx, ny;
    if (g.type === 'inclined') {
      const th = (g.angle * Math.PI) / 180;
      tx = Math.cos(th); ty = Math.sin(th);
      nx = -Math.sin(th); ny = Math.cos(th);
    } else {
      tx = 1; ty = 0; nx = 0; ny = 1;
    }

    const Fx = f.x, Fy = f.y;
    const Ft = Fx * tx + Fy * ty;  // 切向分量
    const Fn = Fx * nx + Fy * ny;  // 法向分量
    if (Math.abs(Ft) < 1e-6 && Math.abs(Fn) < 1e-6) return;

    const start = this.toScreen(o.pos.x, o.pos.y);
    const len = Math.hypot(f.x, f.y);
    const k = PX_PER_NEWTON * this._forceScale(o, s) / len;

    // 分量端点（从作用点出发）
    const ftEndX = start.x + tx * Ft * k;
    const ftEndY = start.y - ty * Ft * k;
    const fnEndX = start.x + nx * Fn * k;
    const fnEndY = start.y - ny * Fn * k;
    // 合力端点
    const fEndX = start.x + f.x * k;
    const fEndY = start.y - f.y * k;

    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 4]);

    // 从合力端点到两个分量端点的虚线（平行四边形）
    ctx.beginPath();
    ctx.moveTo(fEndX, fEndY); ctx.lineTo(ftEndX, ftEndY);
    ctx.moveTo(fEndX, fEndY); ctx.lineTo(fnEndX, fnEndY);
    ctx.stroke();

    // 分量轴线（虚线延长）
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.moveTo(start.x, start.y); ctx.lineTo(ftEndX, ftEndY);
    ctx.moveTo(start.x, start.y); ctx.lineTo(fnEndX, fnEndY);
    ctx.stroke();
    ctx.setLineDash([]);

    // 分量标注
    const cT = '#34d399', cN = '#f472b6';
    if (Math.abs(Ft) > 1e-6) this._drawLabel(`F∥=${Ft.toFixed(1)}N`, ftEndX, ftEndY, cT);
    if (Math.abs(Fn) > 1e-6) this._drawLabel(`F⊥=${Fn.toFixed(1)}N`, fnEndX, fnEndY, cN);
  }
}
