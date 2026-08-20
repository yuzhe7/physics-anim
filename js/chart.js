/**
 * chart.js — 物理量实时曲线图渲染器
 * 在动画下方绘制 v-t / x-t / y-t / 能量 图，支持多物体与当前时刻指示。
 */

const ENERGY_COLORS = { ke: '#f87171', pe: '#34d399', te: '#22d3ee' };

export class ChartRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cssW = 0;
    this.cssH = 0;
  }

  resize(w, h) {
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.cssW = w;
    this.cssH = h;
  }

  /**
   * @param {Array} history PhysicsWorld.history
   * @param {object} scene 场景
   * @param {string} type 'vt' | 'xt' | 'yt' | 'energy'
   * @param {number} time 当前逻辑时间
   * @param {number} duration 场景时长
   */
  render(history, scene, type, time, duration) {
    const ctx = this.ctx;
    const w = this.cssW, h = this.cssH;
    ctx.clearRect(0, 0, w, h);
    if (!history || history.length === 0 || !scene) return;

    // ---- 边距 ----
    const left = 46, right = 10, top = 22, bottom = 22;
    const pw = w - left - right;
    const ph = h - top - bottom;
    if (pw < 40 || ph < 20) return;

    // ---- 提取序列 ----
    const series = this._extractSeries(history, scene, type);
    if (series.length === 0) return;

    // ---- y 范围 ----
    let yMin = Infinity, yMax = -Infinity;
    for (const s of series) {
      for (const [, val] of s.data) {
        if (val < yMin) yMin = val;
        if (val > yMax) yMax = val;
      }
    }
    if (!Number.isFinite(yMin)) { yMin = 0; yMax = 1; }
    if (yMax - yMin < 1e-9) { yMin -= 1; yMax += 1; }
    const pad = (yMax - yMin) * 0.12;
    yMin -= pad; yMax += pad;

    const sx = t => left + (t / duration) * pw;
    const sy = v => top + ph - ((v - yMin) / (yMax - yMin)) * ph;

    // ---- 网格与刻度 ----
    ctx.strokeStyle = 'rgba(140,160,200,0.12)';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#8fa0c0';
    ctx.font = '10px "Consolas", monospace';
    const yTicks = 4;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= yTicks; i++) {
      const val = yMin + (yMax - yMin) * i / yTicks;
      const y = sy(val);
      ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(left + pw, y); ctx.stroke();
      ctx.fillText(fmt(val), left - 5, y);
    }
    const xTicks = 5;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let i = 0; i <= xTicks; i++) {
      const val = duration * i / xTicks;
      const x = sx(val);
      ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, top + ph); ctx.stroke();
      ctx.fillText(fmt(val, 1) + 's', x, top + ph + 4);
    }

    // ---- 轴线 ----
    ctx.strokeStyle = 'rgba(140,160,200,0.5)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(left, top); ctx.lineTo(left, top + ph);
    ctx.lineTo(left + pw, top + ph);
    ctx.stroke();

    // ---- 曲线 ----
    for (const s of series) {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      let started = false;
      for (const [t, val] of s.data) {
        const x = sx(t), y = sy(val);
        if (!started) { ctx.moveTo(x, y); started = true; }
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // ---- 当前时刻竖线 ----
    const cx = sx(Math.min(time, duration));
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(cx, top); ctx.lineTo(cx, top + ph); ctx.stroke();
    ctx.setLineDash([]);

    // ---- 图例 ----
    ctx.font = '10px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    let lx = left;
    for (const s of series) {
      const tw = ctx.measureText(s.label).width + 16;
      ctx.fillStyle = s.color;
      ctx.fillRect(lx, 4, 8, 8);
      ctx.fillText(s.label, lx + 11, 8);
      lx += tw;
      if (lx > left + pw - 40) break;
    }
  }

  _extractSeries(history, scene, type) {
    const objs = scene.objects;
    if (type === 'energy') {
      const keys = ['ke', 'pe', 'te'];
      const labels = { ke: '动能 KE', pe: '势能 PE', te: '机械能 E' };
      const sums = { ke: [], pe: [], te: [] };
      for (const fr of history) {
        let ke = 0, pe = 0, te = 0;
        for (const o of objs) {
          const d = fr.objects[o.id];
          if (!d) continue;
          ke += d.ke; pe += d.pe; te += d.te;
        }
        sums.ke.push([fr.t, ke]);
        sums.pe.push([fr.t, pe]);
        sums.te.push([fr.t, te]);
      }
      return keys.map(k => ({ label: labels[k], color: ENERGY_COLORS[k], data: sums[k] }));
    }

    const field = { vt: 'speed', xt: 'x', yt: 'y' }[type];
    if (!field) return [];
    return objs.map(o => ({
      label: type === 'vt' ? `${o.name} v` : type === 'xt' ? `${o.name} x` : `${o.name} y`,
      color: o.color,
      data: history.map(fr => {
        const d = fr.objects[o.id];
        return [fr.t, d ? d[field] : 0];
      }),
    }));
  }
}

function fmt(v, digits) {
  if (digits == null) {
    const a = Math.abs(v);
    digits = a >= 100 ? 0 : a >= 10 ? 1 : a >= 1 ? 1 : 2;
  }
  return v.toFixed(digits);
}
