/**
 * main.js — 应用入口：串联 UI、识别、物理引擎与渲染器。
 */

import { Renderer } from './renderer.js';
import { ChartRenderer } from './chart.js';
import { PhysicsWorld } from './physics.js';
import { sanitizeScene, parseSceneJson, serializeScene, summarizeScene, cloneScene } from './scene.js';
import { recognizeScene, recognizeWithSegments } from './llm.js';
import { loadConfig, saveConfig, isConfigured, testConnection, PRESETS, cleanApiKey } from './config.js';
import { renderEditor } from './editor.js';
import { SAMPLES } from './sample-scenes.js';
import { EXAM_BANK } from './exam-bank.js';
import { loadSAM, segmentWithBox } from './sam.js';
import { buildSceneFromElements } from './layout.js';

/* ---------- DOM 引用 ---------- */
const $ = id => document.getElementById(id);
const canvas = $('scene-canvas');
const hoverTooltip = $('hover-tooltip');
const canvasEmpty = $('canvas-empty');
const axisLegend = $('axis-legend');
const forceLegend = $('force-legend');
const controlsBar = $('controls');
const dropzone = $('dropzone');
const fileInput = $('file-input');
const imagePreviewWrap = $('image-preview-wrap');
const imagePreview = $('image-preview');
const btnViewImage = $('btn-view-image');
const btnRemoveImage = $('btn-remove-image');
const btnRecognize = $('btn-recognize');
const recognizeHint = $('recognize-hint');
const sampleSelect = $('sample-select');
const btnLoadSample = $('btn-load-sample');
const examSelect = $('exam-select');
const btnLoadExam = $('btn-load-exam');
const examQuestion = $('exam-question');
const sceneSummary = $('scene-summary');
const editorPanel = $('editor');
const btnPlay = $('btn-play');
const btnStep = $('btn-step');
const btnReset = $('btn-reset');
const btnBgOverlay = $('btn-bg-overlay');
const bgOverlay = $('bg-overlay');
const btnExportVideo = $('btn-export-video');
const speedSlider = $('speed-slider');
const speedValue = $('speed-value');
const timelineSlider = $('timeline-slider');
const timeDisplay = $('time-display');
const llmStatus = $('llm-status');
const btnSettings = $('btn-settings');
const settingsModal = $('settings-modal');
const btnCloseSettings = $('btn-close-settings');
const jsonModal = $('json-modal');
const btnCloseJson = $('btn-close-json');
const jsonEditor = $('json-editor');
const btnRawJson = $('btn-raw-json');
const btnFormatJson = $('btn-format-json');
const btnApplyJson = $('btn-apply-json');
const jsonError = $('json-error');
const toast = $('toast');
const imageModal = $('image-modal');
const imageViewer = $('image-viewer');
const imageViewerImg = $('image-viewer-img');
const btnCloseImage = $('btn-close-image');
const btnImgZoomIn = $('btn-img-zoom-in');
const btnImgZoomOut = $('btn-img-zoom-out');
const btnImgReset = $('btn-img-reset');
const btnImgSegment = $('btn-img-segment');
const btnImgClearSeg = $('btn-img-clear-seg');
const btnImgRecognizeSeg = $('btn-img-recognize-seg');
const segmentCanvas = $('segment-canvas');
const chartPanel = $('chart-panel');
const chartCanvas = $('chart-canvas');
const chartTypeSelect = $('chart-type');
const btnSaveLocal = $('btn-save-local');
const btnExport = $('btn-export');
const btnImport = $('btn-import');
const importInput = $('import-input');
const btnShare = $('btn-share');
const savedList = $('saved-list');

/* ---------- 状态 ---------- */
const state = {
  scene: null,       // 规范化后的场景
  world: null,       // PhysicsWorld
  renderer: new Renderer(canvas),
  chart: new ChartRenderer(chartCanvas),
  chartType: 'vt',
  playing: false,
  speed: 1,
  imageDataUrl: null,
  lastFrame: 0,
  recognizing: false,
  exporting: false,
  accumulator: 0,   // 固定步长累加器
  drag: null,       // 拖拽状态 {id, offsetX, offsetY, lastWx, lastWy, lastT, vx, vy}
  panning: null,    // 视图平移状态 {lastX, lastY}
  hoverId: null,    // 悬停的物体 id
  segmentMode: false, // 是否在框选分割模式
  segStart: null,   // 框选起点（viewer 坐标）
  segCur: null,     // 框选当前点
  segMasks: [],     // 分割结果（掩码 + 边界框）
};

let llmConfig = loadConfig();

/* ---------- 初始化 ---------- */
function init() {
  bindUI();
  populateSamples();
  populateExams();
  refreshLLMStatus();
  setupCanvasResize();
  renderSavedList();
  loadSceneFromHash();
  requestAnimationFrame(loop);
}

/* ---------- 场景加载 ---------- */
function loadScene(rawScene, { silent = false } = {}) {
  try {
    const scene = sanitizeScene(rawScene);
    state.scene = scene;
    state.world = new PhysicsWorld(scene);
    state.renderer.computeView(scene);
    state.playing = false;
    updatePlayButton();
    syncTimelineUI();
    renderEditor(editorPanel, scene, onSceneEdited);
    sceneSummary.innerHTML = summarizeScene(scene);
    canvasEmpty.style.display = 'none';
    axisLegend.hidden = false;
    forceLegend.hidden = false;
    controlsBar.hidden = false;
    chartPanel.hidden = false;
    state.renderer.render(state.world.getSnapshot(), scene);
    renderChart();
    if (!silent) toastMsg('场景已加载', 'ok');
  } catch (e) {
    toastMsg(`场景加载失败：${e.message}`, 'err');
  }
}

/** 编辑器修改回调：重建模拟并立即刷新 */
function onSceneEdited(scene) {
  if (!scene.objects || scene.objects.length === 0) {
    toastMsg('至少需要一个物体', 'err');
    return;
  }
  state.world = new PhysicsWorld(scene);
  state.playing = false;
  updatePlayButton();
  syncTimelineUI();
  sceneSummary.innerHTML = summarizeScene(scene);
  state.renderer.computeView(scene);
  state.renderer.render(state.world.getSnapshot(), scene);
  renderChart();
}

/* ---------- 动画循环 ---------- */
const PHYS_DT = 1 / 120; // 固定物理步长（插值基准）

function loop(now) {
  requestAnimationFrame(loop);
  if (state.exporting) return; // 导出时由导出循环独占渲染
  if (!state.world || !state.scene) return;

  const dt = Math.min(0.05, (now - state.lastFrame) / 1000 || 0);
  state.lastFrame = now;

  if (state.playing) {
    const world = state.world;
    state.accumulator += dt * state.speed;
    let guard = 0;
    while (state.accumulator >= PHYS_DT && !world.finished && guard < 10000) {
      guard++;
      try {
        world.step(PHYS_DT);
      } catch (e) {
        console.error('[物理步进错误]', e);
        state.playing = false;
        state.accumulator = 0;
        updatePlayButton();
        break;
      }
      state.accumulator -= PHYS_DT;
    }
    if (guard >= 10000) state.accumulator = 0; // 防御性：防止异常卡死
    if (world.finished) {
      state.playing = false;
      state.accumulator = 0;
      updatePlayButton();
    }
    syncTimelineUI();
  } else {
    state.accumulator = 0;
  }
  const alpha = state.playing ? state.accumulator / PHYS_DT : 1;
  state.renderer.render(state.world.getSnapshot(alpha), state.scene);
  renderChart();
}

/** 渲染物理量曲线图 */
function renderChart() {
  if (!state.world || !state.scene || chartPanel.hidden) return;
  state.chart.render(
    state.world.history,
    state.scene,
    state.chartType,
    state.world.time,
    state.scene.world.duration
  );
}

/* ---------- 画布鼠标交互 ---------- */
function getCanvasPos(e) {
  const rect = canvas.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

function hitTest(sx, sy) {
  if (!state.world || !state.scene) return null;
  const snap = state.world.getSnapshot(1);
  for (const o of snap.objects) {
    const c = state.renderer.toScreen(o.pos.x, o.pos.y);
    const s = c.scale;
    const def = o.def;
    let halfW, halfH;
    if (def.shape === 'circle') { halfW = halfH = def.radius * s; }
    else { halfW = def.width * s / 2; halfH = def.height * s / 2; }
    const r = Math.max(12, Math.hypot(halfW, halfH) * 0.85);
    if (Math.hypot(sx - c.x, sy - c.y) <= r) return o;
  }
  return null;
}

function onCanvasMouseDown(e) {
  if (!state.world || !state.scene) return;
  if (e.button !== 0) return; // 仅左键
  const p = getCanvasPos(e);
  const hit = hitTest(p.x, p.y);
  if (hit) {
    const w = state.renderer.screenToWorld(p.x, p.y);
    state.drag = {
      id: hit.def.id,
      offsetX: hit.pos.x - w.x,
      offsetY: hit.pos.y - w.y,
      lastWx: w.x, lastWy: w.y,
      lastT: performance.now(),
      vx: 0, vy: 0,
    };
    state.playing = false;
    updatePlayButton();
    hideHover();
  } else {
    state.panning = { lastX: p.x, lastY: p.y };
  }
}

function onCanvasMouseMove(e) {
  const p = getCanvasPos(e);
  if (state.drag) {
    const w = state.renderer.screenToWorld(p.x, p.y);
    state.world.setBodyPosition(state.drag.id, w.x + state.drag.offsetX, w.y + state.drag.offsetY);
    const now = performance.now();
    const dt = (now - state.drag.lastT) / 1000;
    if (dt > 0.016) {
      state.drag.vx = (w.x - state.drag.lastWx) / dt;
      state.drag.vy = (w.y - state.drag.lastWy) / dt;
      state.drag.lastWx = w.x; state.drag.lastWy = w.y; state.drag.lastT = now;
    }
  } else if (state.panning) {
    state.renderer.panBy(p.x - state.panning.lastX, p.y - state.panning.lastY);
    state.panning.lastX = p.x; state.panning.lastY = p.y;
  } else {
    updateHover(p.x, p.y);
  }
}

function onCanvasMouseUp() {
  if (state.drag) {
    state.world.setBodyVelocity(state.drag.id, state.drag.vx || 0, state.drag.vy || 0);
    state.drag = null;
  }
  state.panning = null;
}

function onCanvasWheel(e) {
  if (!state.world || !state.scene) return;
  e.preventDefault();
  state.renderer.zoomBy(Math.exp(-e.deltaY * 0.0012));
}

function updateHover(sx, sy) {
  const hit = hitTest(sx, sy);
  if (hit) {
    hoverTooltip.innerHTML = buildTooltip(hit);
    hoverTooltip.hidden = false;
    const rect = canvas.getBoundingClientRect();
    let tx = sx + 16, ty = sy - 10;
    const tw = hoverTooltip.offsetWidth, th = hoverTooltip.offsetHeight;
    if (tx + tw > rect.width) tx = sx - tw - 16;
    if (ty + th > rect.height) ty = rect.height - th - 8;
    if (ty < 0) ty = 8;
    hoverTooltip.style.left = tx + 'px';
    hoverTooltip.style.top = ty + 'px';
  } else {
    hideHover();
  }
}

function hideHover() {
  state.hoverId = null;
  hoverTooltip.hidden = true;
}

function buildTooltip(o) {
  const def = o.def;
  const speed = Math.hypot(o.vel.x, o.vel.y);
  const lines = [];
  lines.push(`<div class="tt-title">${def.name}（m=${def.mass}kg）</div>`);
  lines.push(`速度 <b>${speed.toFixed(2)}</b> m/s`);
  const net = o.forces.find(f => f.type === 'net');
  if (net) {
    lines.push(`加速度 <b>${(Math.hypot(net.x, net.y) / def.mass).toFixed(2)}</b> m/s²`);
  }
  const rows = o.forces.filter(f => f.type !== 'velocity' && f.type !== 'net');
  if (rows.length) {
    lines.push(`<span class="tt-muted">── 受力 ──</span>`);
    for (const f of rows) {
      lines.push(`<span class="tt-force">${f.label}</span> ${Math.hypot(f.x, f.y).toFixed(1)} N`);
    }
  }
  return lines.join('<br>');
}

/* ---------- 原图叠加校准 ---------- */
function showBgOverlay() {
  if (!state.imageDataUrl) return;
  bgOverlay.src = state.imageDataUrl;
  bgOverlay.hidden = false;
  btnBgOverlay.classList.add('btn-on');
}

function hideBgOverlay() {
  bgOverlay.hidden = true;
  btnBgOverlay.classList.remove('btn-on');
}

function toggleBgOverlay() {
  if (!state.imageDataUrl) { toastMsg('请先上传题目图片', 'err'); return; }
  if (bgOverlay.hidden) {
    showBgOverlay();
    toastMsg('已叠加原图：拖拽物体对照校准，再点一次关闭', 'ok');
  } else {
    hideBgOverlay();
  }
}

/** 导出动画为 WebM 视频（MediaRecorder 录屏 canvas） */
async function exportAnimation() {
  if (!state.world || !state.scene) { toastMsg('请先加载场景', 'err'); return; }
  if (state.exporting) { toastMsg('正在导出中，请稍候', 'err'); return; }
  if (!canvas.captureStream || typeof MediaRecorder === 'undefined') {
    toastMsg('当前浏览器不支持视频导出', 'err');
    return;
  }

  state.exporting = true;
  state.playing = false;
  updatePlayButton();
  const world = state.world;
  world.reset();
  syncTimelineUI();

  const stream = canvas.captureStream(60);
  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';
  let recorder;
  try {
    recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 5_000_000 });
  } catch (e) {
    recorder = new MediaRecorder(stream);
  }
  const chunks = [];
  recorder.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  const stopped = new Promise(res => { recorder.onstop = res; });
  recorder.start();

  toastMsg('🎬 正在导出动画（实时渲染中）…', 'ok');

  const duration = state.scene.world.duration;
  const stepDt = 1 / 30; // 30fps 采样
  await new Promise(resolve => {
    const tick = () => {
      if (world.time >= duration) { resolve(); return; }
      world.step(stepDt);
      state.renderer.render(world.getSnapshot(), state.scene);
      renderChart();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  recorder.stop();
  await stopped;

  const blob = new Blob(chunks, { type: 'video/webm' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${state.scene.title || 'physics-anim'}.webm`;
  a.click();
  URL.revokeObjectURL(url);

  state.exporting = false;
  syncTimelineUI();
  toastMsg('✅ 动画已导出为 WebM 视频', 'ok');
}

function updatePlayButton() {
  btnPlay.textContent = state.playing ? '⏸' : '▶';
  btnPlay.title = state.playing ? '暂停' : '播放';
}

function syncTimelineUI() {
  const world = state.world;
  if (!world || !state.scene) return;
  const duration = state.scene.world.duration;
  const frac = Math.min(1, world.time / duration);
  timelineSlider.value = String(Math.round(frac * 1000));
  timeDisplay.textContent = `t = ${world.time.toFixed(2)} s`;
}

/** 跳转到指定时刻（重置后快进，确定性重放） */
function seekTo(t) {
  const world = state.world;
  if (!world) return;
  const duration = state.scene.world.duration;
  const target = Math.min(duration, Math.max(0, t));
  world.reset();
  if (target > 0) world.step(target);
  state.accumulator = 0;
  state.lastFrame = performance.now();
  syncTimelineUI();
  state.renderer.render(world.getSnapshot(), state.scene);
  renderChart();
}

/* ---------- UI 绑定 ---------- */
function bindUI() {
  // 播放控制
  btnPlay.addEventListener('click', () => {
    if (!state.world) return;
    if (state.world.finished) { state.world.reset(); syncTimelineUI(); }
    state.playing = !state.playing;
    updatePlayButton();
  });
  btnStep.addEventListener('click', () => {
    if (!state.world) return;
    state.world.step((1 / 60) * state.speed);
    state.playing = false;
    updatePlayButton();
    syncTimelineUI();
  });
  btnReset.addEventListener('click', () => {
    if (!state.world) return;
    state.world.reset();          // 物理回到初始
    state.renderer.resetView();   // 视图缩放/平移回到初始
    state.playing = false;
    state.accumulator = 0;
    updatePlayButton();
    syncTimelineUI();
    state.renderer.render(state.world.getSnapshot(1), state.scene);
    renderChart();
  });
  btnExportVideo.addEventListener('click', exportAnimation);
  btnBgOverlay.addEventListener('click', toggleBgOverlay);
  speedSlider.addEventListener('input', () => {
    state.speed = parseFloat(speedSlider.value);
    speedValue.textContent = state.speed.toFixed(1) + '×';
  });
  timelineSlider.addEventListener('input', () => {
    if (!state.world || !state.scene) return;
    const frac = parseFloat(timelineSlider.value) / 1000;
    seekTo(frac * state.scene.world.duration);
  });

  // 图表类型切换
  chartTypeSelect.addEventListener('change', () => {
    state.chartType = chartTypeSelect.value;
    renderChart();
  });

  // 上传
  dropzone.addEventListener('click', () => fileInput.click());
  dropzone.addEventListener('dragover', e => { e.preventDefault(); dropzone.classList.add('dragover'); });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
  dropzone.addEventListener('drop', e => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    const f = e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) handleFile(f);
  });
  fileInput.addEventListener('change', () => {
    if (fileInput.files && fileInput.files[0]) handleFile(fileInput.files[0]);
  });
  btnRemoveImage.addEventListener('click', () => {
    state.imageDataUrl = null;
    imagePreviewWrap.hidden = true;
    btnRecognize.disabled = true;
    dropzone.style.display = '';
  });

  // 题目原图查看器
  imagePreview.addEventListener('click', openImageViewer);
  btnViewImage.addEventListener('click', openImageViewer);
  btnCloseImage.addEventListener('click', closeImageViewer);
  imageModal.addEventListener('click', e => { if (e.target === imageModal) closeImageViewer(); });
  btnImgZoomIn.addEventListener('click', () => imgZoom(1.25));
  btnImgZoomOut.addEventListener('click', () => imgZoom(1 / 1.25));
  btnImgReset.addEventListener('click', resetImgView);
  btnImgSegment.addEventListener('click', toggleSegmentMode);
  btnImgClearSeg.addEventListener('click', clearSegments);
  btnImgRecognizeSeg.addEventListener('click', runSegmentedRecognition);
  segmentCanvas.addEventListener('mousedown', onSegMouseDown);
  window.addEventListener('mousemove', onSegMouseMove);
  window.addEventListener('mouseup', onSegMouseUp);
  imageViewer.addEventListener('wheel', onImgWheel, { passive: false });
  imageViewer.addEventListener('mousedown', onImgMouseDown);
  window.addEventListener('mousemove', onImgMouseMove);
  window.addEventListener('mouseup', onImgMouseUp);
  imageViewer.addEventListener('dblclick', resetImgView);

  // 识别
  btnRecognize.addEventListener('click', doRecognize);

  // 示例
  btnLoadSample.addEventListener('click', () => {
    const id = sampleSelect.value;
    const sample = SAMPLES.find(s => s.id === id);
    if (!sample) { toastMsg('请选择一个示例场景', 'err'); return; }
    loadScene(cloneScene(sample.scene));
  });

  // 真题库
  btnLoadExam.addEventListener('click', loadExam);

  // 设置弹窗
  btnSettings.addEventListener('click', openSettings);
  btnCloseSettings.addEventListener('click', () => settingsModal.hidden = true);
  settingsModal.addEventListener('click', e => { if (e.target === settingsModal) settingsModal.hidden = true; });
  document.querySelectorAll('.preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const p = PRESETS[btn.dataset.preset];
      if (p) {
        $('cfg-base-url').value = p.baseUrl;
        $('cfg-model').value = p.model;
      }
    });
  });
  $('btn-save-settings').addEventListener('click', saveSettings);
  $('btn-test-llm').addEventListener('click', doTestLLM);

  // JSON 弹窗
  btnRawJson.addEventListener('click', openJson);
  btnCloseJson.addEventListener('click', () => jsonModal.hidden = true);
  jsonModal.addEventListener('click', e => { if (e.target === jsonModal) jsonModal.hidden = true; });
  btnFormatJson.addEventListener('click', () => {
    try { jsonEditor.value = JSON.stringify(JSON.parse(jsonEditor.value), null, 2); jsonError.textContent = ''; }
    catch (e) { jsonError.textContent = 'JSON 格式错误：' + e.message; }
  });
  btnApplyJson.addEventListener('click', () => {
    const res = parseSceneJson(jsonEditor.value);
    if (res.ok) { jsonError.textContent = ''; jsonModal.hidden = true; loadScene(res.scene); }
    else jsonError.textContent = res.error;
  });

  // 保存 / 分享
  btnSaveLocal.addEventListener('click', saveLocalScene);
  btnExport.addEventListener('click', exportSceneFile);
  btnImport.addEventListener('click', () => importInput.click());
  importInput.addEventListener('change', () => {
    if (importInput.files && importInput.files[0]) importSceneFile(importInput.files[0]);
    importInput.value = '';
  });
  btnShare.addEventListener('click', shareScene);

  // 画布鼠标交互：拖拽物块 / 平移视图 / hover
  canvas.addEventListener('mousedown', onCanvasMouseDown);
  window.addEventListener('mousemove', onCanvasMouseMove);
  window.addEventListener('mouseup', onCanvasMouseUp);
  canvas.addEventListener('wheel', onCanvasWheel, { passive: false });
  canvas.addEventListener('mouseleave', () => { hideHover(); });

  window.addEventListener('keydown', e => {
    if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    if (e.code === 'Space') { e.preventDefault(); btnPlay.click(); }
    if (e.key === 'r' || e.key === 'R') btnReset.click();
  });
}

function populateSamples() {
  for (const s of SAMPLES) {
    const opt = document.createElement('option');
    opt.value = s.id;
    opt.textContent = s.label;
    sampleSelect.appendChild(opt);
  }
}

function populateExams() {
  for (const e of EXAM_BANK) {
    const opt = document.createElement('option');
    opt.value = e.id;
    opt.textContent = `${e.title}`;
    examSelect.appendChild(opt);
  }
}

function loadExam() {
  const id = examSelect.value;
  const exam = EXAM_BANK.find(e => e.id === id);
  if (!exam) { toastMsg('请选择一道真题', 'err'); return; }
  const sample = SAMPLES.find(s => s.id === exam.sampleId);
  if (!sample) { toastMsg('真题场景缺失', 'err'); return; }
  loadScene(cloneScene(sample.scene));
  examQuestion.innerHTML =
    `<div class="exam-source">${escHtml(exam.source)} · ${escHtml(exam.title)}</div>` +
    `<div>${escHtml(exam.question)}</div>` +
    `<div class="exam-key">🔑 ${escHtml(exam.keyPoints)}</div>`;
}

function escHtml(s) {
  return String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
}

function setupCanvasResize() {
  const wrap = canvas.parentElement;
  const resize = () => {
    const r = wrap.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      state.renderer.resize(r.width, r.height);
      if (state.scene) state.renderer.render(state.world.getSnapshot(), state.scene);
    }
    const cr = chartPanel.getBoundingClientRect();
    if (cr.width > 0 && cr.height > 0) {
      state.chart.resize(cr.width, cr.height);
      renderChart();
    }
  };
  if (window.ResizeObserver) {
    new ResizeObserver(resize).observe(wrap);
  } else {
    window.addEventListener('resize', resize);
  }
  resize();
}

/* ---------- 图片处理 ---------- */
const MAX_IMAGE_DIM = 1280; // 上传图片最长边限制（避免超大图传给 LLM 导致崩溃）

function handleFile(file) {
  if (!file.type.startsWith('image/')) { toastMsg('请选择图片文件', 'err'); return; }
  const reader = new FileReader();
  reader.onload = () => {
    compressImage(reader.result, dataUrl => {
      state.imageDataUrl = dataUrl;
      imagePreview.src = dataUrl;
      imagePreviewWrap.hidden = false;
      dropzone.style.display = 'none';
      btnRecognize.disabled = false;
      updateRecognizeHint();
    });
  };
  reader.readAsDataURL(file);
}

/** 压缩图片到合理尺寸（最长边 ≤ MAX_IMAGE_DIM），减小传给 LLM 的体积 */
function compressImage(srcDataUrl, done) {
  const img = new Image();
  img.onload = () => {
    try {
      let w = img.width, h = img.height;
      if (Math.max(w, h) > MAX_IMAGE_DIM) {
        const scale = MAX_IMAGE_DIM / Math.max(w, h);
        w = Math.round(w * scale);
        h = Math.round(h * scale);
      }
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      c.getContext('2d').drawImage(img, 0, 0, w, h);
      done(c.toDataURL('image/jpeg', 0.88));
    } catch (e) {
      // 压缩失败则用原图兜底
      done(srcDataUrl);
    }
  };
  img.onerror = () => done(srcDataUrl);
  img.src = srcDataUrl;
}

/* ---------- 题目原图查看器 ---------- */
const imgView = { scale: 1, tx: 0, ty: 0, dragging: false, lastX: 0, lastY: 0 };

function openImageViewer() {
  if (!state.imageDataUrl) return;
  imageViewerImg.src = state.imageDataUrl;
  resetImgView();
  if (state.segmentMode) { state.segmentMode = false; segmentCanvas.classList.remove('segmenting'); btnImgSegment.classList.remove('btn-on'); }
  clearSegmentOverlay();
  imageModal.hidden = false;
}

function closeImageViewer() {
  imageModal.hidden = true;
  imgView.dragging = false;
  imageViewer.classList.remove('dragging');
  if (state.segmentMode) { state.segmentMode = false; segmentCanvas.classList.remove('segmenting'); btnImgSegment.classList.remove('btn-on'); }
  clearSegmentOverlay();
}

function resetImgView() {
  imgView.scale = 1;
  imgView.tx = 0;
  imgView.ty = 0;
  applyImgTransform();
}

function applyImgTransform() {
  imageViewerImg.style.transform = `translate(${imgView.tx}px, ${imgView.ty}px) scale(${imgView.scale})`;
}

function imgZoom(factor) {
  imgView.scale = Math.max(0.2, Math.min(8, imgView.scale * factor));
  applyImgTransform();
}

function onImgWheel(e) {
  if (state.segmentMode) return; // 分割模式下不缩放
  e.preventDefault();
  imgZoom(Math.exp(-e.deltaY * 0.0012));
}

function onImgMouseDown(e) {
  if (imageModal.hidden) return;
  if (state.segmentMode) return; // 分割模式下不平移图片（用于框选）
  imgView.dragging = true;
  imgView.lastX = e.clientX;
  imgView.lastY = e.clientY;
  imageViewer.classList.add('dragging');
}

function onImgMouseMove(e) {
  if (!imgView.dragging) return;
  imgView.tx += e.clientX - imgView.lastX;
  imgView.ty += e.clientY - imgView.lastY;
  imgView.lastX = e.clientX;
  imgView.lastY = e.clientY;
  applyImgTransform();
}

function onImgMouseUp() {
  imgView.dragging = false;
  imageViewer.classList.remove('dragging');
}

/* ---------- 框选分割（SAM） ---------- */
function toggleSegmentMode() {
  state.segmentMode = !state.segmentMode;
  state.segStart = null;
  state.segCur = null;
  if (state.segmentMode) {
    resetImgView(); // 分割前重置缩放平移，保证坐标对齐
    segmentCanvas.classList.add('segmenting');
    btnImgSegment.classList.add('btn-on');
    toastMsg('✂️ 分割模式：在图上按住拖拽框选一个物体', 'ok');
  } else {
    segmentCanvas.classList.remove('segmenting');
    btnImgSegment.classList.remove('btn-on');
    clearSegmentOverlay();
    toastMsg('已退出分割模式', 'ok');
  }
}

function clearSegmentOverlay() {
  state.segMasks = [];
  state.segStart = null;
  state.segCur = null;
  const ctx = segmentCanvas.getContext('2d');
  ctx.clearRect(0, 0, segmentCanvas.width, segmentCanvas.height);
}

function onSegMouseDown(e) {
  if (!state.segmentMode) return;
  const rect = segmentCanvas.getBoundingClientRect();
  state.segStart = { x: e.clientX - rect.left, y: e.clientY - rect.top };
  state.segCur = { ...state.segStart };
}

function onSegMouseMove(e) {
  if (!state.segmentMode || !state.segStart) return;
  const rect = segmentCanvas.getBoundingClientRect();
  state.segCur = { x: e.clientX - rect.left, y: e.clientY - rect.top };
  drawSegmentOverlay();
}

async function onSegMouseUp(e) {
  if (!state.segmentMode || !state.segStart || !state.segCur) return;
  const x1 = Math.min(state.segStart.x, state.segCur.x);
  const y1 = Math.min(state.segStart.y, state.segCur.y);
  const x2 = Math.max(state.segStart.x, state.segCur.x);
  const y2 = Math.max(state.segStart.y, state.segCur.y);
  state.segStart = null;
  state.segCur = null;
  if (x2 - x1 < 8 || y2 - y1 < 8) { toastMsg('框选太小，请重新框选物体', 'err'); return; }
  await runSegmentation(x1, y1, x2, y2);
}

async function runSegmentation(vx1, vy1, vx2, vy2) {
  try {
    toastMsg('⏳ 正在加载分割模型（首次较慢）…', 'ok');
    const natW = imageViewerImg.naturalWidth;
    const natH = imageViewerImg.naturalHeight;
    const p1 = viewerToImage(vx1, vy1);
    const p2 = viewerToImage(vx2, vy2);
    const box = [
      Math.max(0, Math.min(p1.x, p2.x)),
      Math.max(0, Math.min(p1.y, p2.y)),
      Math.min(natW, Math.max(p1.x, p2.x)),
      Math.min(natH, Math.max(p1.y, p2.y)),
    ];
    const masks = await segmentWithBox(state.imageDataUrl, box, natW, natH);
    // 累积分割结果（多个物体）
    const found = masks.filter(m => m.bbox);
    if (found.length === 0) {
      toastMsg('未分割到物体，换个框选范围试试', 'err');
      return;
    }
    const best = found.sort((a, b) => b.score - a.score)[0];
    best.natW = natW;
    best.natH = natH;
    state.segMasks.push(best);
    if (state.segMasks.length > 10) state.segMasks.shift();
    drawSegmentOverlay();
    toastMsg(`✅ 已分割第 ${state.segMasks.length} 个物体（${best.bbox.w}×${best.bbox.h}px）。可继续框选，或点「识别生成」`, 'ok');
  } catch (e) {
    console.error('[分割错误]', e);
    toastMsg('分割失败：' + (e && e.message ? e.message : e), 'err');
  }
}

/** 清空已分割的物体 */
function clearSegments() {
  state.segMasks = [];
  drawSegmentOverlay();
  toastMsg('已清空分割结果', 'ok');
}

/** 生成标注图：原图 + 分割框编号，供 LLM 理解 */
function buildAnnotatedImage() {
  const natW = imageViewerImg.naturalWidth, natH = imageViewerImg.naturalHeight;
  const c = document.createElement('canvas');
  c.width = natW;
  c.height = natH;
  const ctx = c.getContext('2d');
  ctx.drawImage(imageViewerImg, 0, 0);
  const colors = ['#ff0000', '#00ff00', '#0066ff', '#ff00ff', '#ffff00', '#00ffff'];
  state.segMasks.forEach((m, i) => {
    const b = m.bbox;
    ctx.strokeStyle = colors[i % colors.length];
    ctx.lineWidth = Math.max(3, natW / 200);
    ctx.strokeRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = colors[i % colors.length];
    ctx.font = `bold ${Math.max(16, natW / 40)}px sans-serif`;
    ctx.fillText(String(i + 1), b.x + 4, Math.max(b.y - 8, 24));
  });
  return c.toDataURL('image/jpeg', 0.9);
}

/** 分割框 → 世界坐标（图片归一化 → 世界范围） */
function boxToWorld(m) {
  const b = m.bbox;
  const nx = b.cx / m.natW; // 0..1
  const ny = b.cy / m.natH; // 0..1（图片 y 向下）
  return {
    x: (nx - 0.5) * 12,     // -6..6
    y: (0.5 - ny) * 8,      // 4..-4
    width: Math.max(0.4, (b.w / m.natW) * 12),
    height: Math.max(0.3, (b.h / m.natH) * 8),
  };
}

/** 用分割结果 + LLM 理解生成动画 */
async function runSegmentedRecognition() {
  if (state.segMasks.length === 0) { toastMsg('请先框选分割至少一个物体', 'err'); return; }
  if (!isConfigured(llmConfig)) { toastMsg('请先配置识别引擎', 'err'); return; }
  try {
    toastMsg('🔍 正在用分割结果 + AI 理解生成动画…', 'ok');
    const annotated = buildAnnotatedImage();
    const res = await recognizeWithSegments(annotated, llmConfig, state.segMasks.length);
    if (!res.ok) { toastMsg('识别失败：' + res.error, 'err'); return; }

    // 把 box 引用映射为世界坐标
    const elements = (res.elements || []).map(el => {
      if (el && (el.type === 'block' || el.type === 'ball') && typeof el.box === 'number'
        && el.box >= 1 && el.box <= state.segMasks.length) {
        const w = boxToWorld(state.segMasks[el.box - 1]);
        return { ...el, position: { x: w.x, y: w.y }, width: el.width || w.width, height: el.height || w.height };
      }
      return el;
    });

    const scene = buildSceneFromElements({ title: res.title, elements });
    if (!scene) { toastMsg('场景生成失败', 'err'); return; }
    loadScene(scene);
    hideBgOverlay();
    closeImageViewer();
    toastMsg('✅ 分割识别完成，动画已生成', 'ok');
  } catch (e) {
    console.error('[分割识别异常]', e);
    toastMsg('分割识别异常：' + (e && e.message ? e.message : e), 'err');
  }
}

function drawSegmentOverlay() {
  const ctx = segmentCanvas.getContext('2d');
  const rect = segmentCanvas.getBoundingClientRect();
  if (segmentCanvas.width !== rect.width || segmentCanvas.height !== rect.height) {
    segmentCanvas.width = rect.width;
    segmentCanvas.height = rect.height;
  }
  ctx.clearRect(0, 0, segmentCanvas.width, segmentCanvas.height);

  // 框选虚线矩形
  if (state.segStart && state.segCur) {
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(
      Math.min(state.segStart.x, state.segCur.x),
      Math.min(state.segStart.y, state.segCur.y),
      Math.abs(state.segCur.x - state.segStart.x),
      Math.abs(state.segCur.y - state.segStart.y)
    );
    ctx.setLineDash([]);
  }

  // 分割结果边界框
  const colors = ['#f87171', '#34d399', '#fbbf24', '#818cf8', '#f472b6'];
  state.segMasks.forEach((m, i) => {
    const v1 = imageToViewer(m.bbox.x, m.bbox.y);
    const v2 = imageToViewer(m.bbox.x + m.bbox.w, m.bbox.y + m.bbox.h);
    ctx.strokeStyle = colors[i % colors.length];
    ctx.lineWidth = 2.5;
    ctx.strokeRect(v1.x, v1.y, v2.x - v1.x, v2.y - v1.y);
    ctx.fillStyle = colors[i % colors.length];
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(`${i + 1}`, v1.x + 3, v1.y + 14);
  });
}

function viewerToImage(vx, vy) {
  const natW = imageViewerImg.naturalWidth;
  const natH = imageViewerImg.naturalHeight;
  const vw = imageViewer.clientWidth, vh = imageViewer.clientHeight;
  if (!natW || !natH || !vw || !vh) return { x: 0, y: 0 };
  const scale = Math.min(vw / natW, vh / natH);
  const dispW = natW * scale, dispH = natH * scale;
  const ox = (vw - dispW) / 2, oy = (vh - dispH) / 2;
  return { x: (vx - ox) / scale, y: (vy - oy) / scale };
}

function imageToViewer(px, py) {
  const natW = imageViewerImg.naturalWidth;
  const natH = imageViewerImg.naturalHeight;
  const vw = imageViewer.clientWidth, vh = imageViewer.clientHeight;
  if (!natW || !natH || !vw || !vh) return { x: 0, y: 0 };
  const scale = Math.min(vw / natW, vh / natH);
  const dispW = natW * scale, dispH = natH * scale;
  const ox = (vw - dispW) / 2, oy = (vh - dispH) / 2;
  return { x: ox + px * scale, y: oy + py * scale };
}

function updateRecognizeHint() {
  if (!isConfigured(llmConfig)) {
    recognizeHint.textContent = '⚠️ 识别引擎未配置：可点击右上角「设置」填入视觉模型 API，或先加载示例场景。';
    recognizeHint.classList.add('error-text');
  } else {
    recognizeHint.textContent = '已配置识别引擎，点击按钮自动识别题目并生成动画。';
    recognizeHint.classList.remove('error-text');
  }
}

/* ---------- 识别流程 ---------- */
async function doRecognize() {
  if (state.recognizing) return;
  if (!state.imageDataUrl) { toastMsg('请先上传题目图片', 'err'); return; }
  if (!isConfigured(llmConfig)) { openSettings(); toastMsg('请先配置识别引擎（API 地址/Key/模型）', 'err'); return; }

  state.recognizing = true;
  btnRecognize.disabled = true;
  btnRecognize.textContent = '⏳ 识别中…';
  try {
    toastMsg('📤 正在发送图片给模型…', 'ok');
    const res = await recognizeScene(state.imageDataUrl, llmConfig);
    if (res.ok) {
      loadScene(res.scene);
      showBgOverlay(); // 自动叠加原图，便于对照校准
      toastMsg('✅ 识别成功：已叠加原图，可拖拽物体校准', 'ok');
    } else {
      toastMsg(`识别失败：${res.error}`, 'err');
    }
  } catch (e) {
    console.error('[识别异常]', e);
    toastMsg('识别异常：' + (e && e.message ? e.message : e), 'err');
  } finally {
    state.recognizing = false;
    btnRecognize.disabled = false;
    btnRecognize.textContent = '🤖 识别并生成动画';
  }
}

/* ---------- 设置 ---------- */
function openSettings() {
  $('cfg-base-url').value = llmConfig.baseUrl || '';
  $('cfg-api-key').value = llmConfig.apiKey || '';
  $('cfg-model').value = llmConfig.model || '';
  $('cfg-save-key').checked = llmConfig.saveKey !== false;
  $('llm-test-result').textContent = '';

  // 实时显示清洗后的 key 长度，帮助发现粘贴异常
  const keyInput = $('cfg-api-key');
  const lenEl = $('api-key-len');
  const updateLen = () => {
    const n = cleanApiKey(keyInput.value).length;
    lenEl.textContent = `（清洗后 ${n} 字符，智谱 key 应为 51）`;
    lenEl.className = 'field-note' + (n > 0 && n !== 51 ? ' field-warn' : '');
  };
  keyInput.removeEventListener('input', updateLen);
  keyInput.addEventListener('input', updateLen);
  updateLen();

  settingsModal.hidden = false;
}

function saveSettings() {
  llmConfig = {
    baseUrl: $('cfg-base-url').value.trim(),
    apiKey: cleanApiKey($('cfg-api-key').value),
    model: $('cfg-model').value.trim(),
    saveKey: $('cfg-save-key').checked,
  };
  saveConfig(llmConfig);
  refreshLLMStatus();
  updateRecognizeHint();
  settingsModal.hidden = true;
  toastMsg('设置已保存', 'ok');
}

async function doTestLLM() {
  const cfg = {
    baseUrl: $('cfg-base-url').value.trim(),
    apiKey: cleanApiKey($('cfg-api-key').value),
    model: $('cfg-model').value.trim(),
  };
  const r = $('llm-test-result');
  r.textContent = '测试中…';
  r.classList.remove('error-text');
  const res = await testConnection(cfg);
  r.textContent = res.ok ? `✅ 连接成功：${res.reply}` : `❌ ${res.error}`;
  if (!res.ok) r.classList.add('error-text');
}

function refreshLLMStatus() {
  if (isConfigured(llmConfig)) {
    llmStatus.textContent = `识别引擎：${llmConfig.model}`;
    llmStatus.className = 'status-pill status-on';
  } else {
    llmStatus.textContent = '识别引擎未配置';
    llmStatus.className = 'status-pill status-off';
  }
}

/* ---------- JSON 弹窗 ---------- */
function openJson() {
  if (!state.scene) { toastMsg('请先加载场景', 'err'); return; }
  jsonEditor.value = serializeScene(state.scene);
  jsonError.textContent = '';
  jsonModal.hidden = false;
}

/* ---------- 场景保存 / 分享 ---------- */
const SAVED_KEY = 'physics-anim.saved-scenes';

function encodeSceneToHash(scene) {
  const bytes = new TextEncoder().encode(JSON.stringify(scene));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeSceneFromHash(str) {
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

function getSavedScenes() {
  try {
    const raw = localStorage.getItem(SAVED_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch (e) { return []; }
}

function persistSavedScenes(arr) {
  localStorage.setItem(SAVED_KEY, JSON.stringify(arr));
}

function exportSceneFile() {
  if (!state.scene) { toastMsg('请先加载场景', 'err'); return; }
  const blob = new Blob([serializeScene(state.scene)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${state.scene.title || 'physics-scene'}.json`;
  a.click();
  URL.revokeObjectURL(url);
  toastMsg('已导出 JSON 文件', 'ok');
}

function importSceneFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    const res = parseSceneJson(reader.result);
    if (res.ok) { loadScene(res.scene); }
    else toastMsg(`导入失败：${res.error}`, 'err');
  };
  reader.readAsText(file);
}

async function shareScene() {
  if (!state.scene) { toastMsg('请先加载场景', 'err'); return; }
  const hash = encodeSceneToHash(state.scene);
  const url = `${location.origin}${location.pathname}#scene=${hash}`;
  try {
    await navigator.clipboard.writeText(url);
    toastMsg('分享链接已复制到剪贴板', 'ok');
  } catch (e) {
    // 剪贴板不可用时提示手动复制
    window.prompt('复制以下链接分享：', url);
    toastMsg('已生成分享链接', 'ok');
  }
}

function saveLocalScene() {
  if (!state.scene) { toastMsg('请先加载场景', 'err'); return; }
  const list = getSavedScenes();
  list.push({ id: Date.now().toString(36), title: state.scene.title, json: serializeScene(state.scene) });
  persistSavedScenes(list);
  renderSavedList();
  toastMsg('已保存到本机', 'ok');
}

function loadSavedScene(id) {
  const s = getSavedScenes().find(x => x.id === id);
  if (!s) { toastMsg('场景不存在', 'err'); return; }
  const res = parseSceneJson(s.json);
  if (res.ok) loadScene(res.scene);
  else toastMsg(`加载失败：${res.error}`, 'err');
}

function deleteSavedScene(id) {
  persistSavedScenes(getSavedScenes().filter(x => x.id !== id));
  renderSavedList();
}

function renderSavedList() {
  const list = getSavedScenes();
  savedList.innerHTML = '';
  if (list.length === 0) {
    savedList.innerHTML = '<p class="placeholder-text">暂无保存的场景</p>';
    return;
  }
  for (const s of list) {
    const row = document.createElement('div');
    row.className = 'saved-item';
    const name = document.createElement('span');
    name.className = 'saved-name';
    name.textContent = s.title;
    name.title = s.title;
    const loadBtn = document.createElement('button');
    loadBtn.className = 'btn';
    loadBtn.textContent = '▶';
    loadBtn.title = '加载';
    loadBtn.addEventListener('click', () => loadSavedScene(s.id));
    const delBtn = document.createElement('button');
    delBtn.className = 'btn btn-ghost';
    delBtn.textContent = '✕';
    delBtn.title = '删除';
    delBtn.addEventListener('click', () => deleteSavedScene(s.id));
    row.appendChild(name);
    row.appendChild(loadBtn);
    row.appendChild(delBtn);
    savedList.appendChild(row);
  }
}

/** 页面加载时若 URL 带 #scene= 则还原场景 */
function loadSceneFromHash() {
  const m = location.hash.match(/^#scene=([A-Za-z0-9\-_]+)/);
  if (!m) return;
  try {
    const scene = decodeSceneFromHash(m[1]);
    loadScene(scene, { silent: true });
    toastMsg('已从分享链接恢复场景', 'ok');
  } catch (e) {
    toastMsg('分享链接无效或已损坏', 'err');
  }
}

/* ---------- Toast ---------- */
let toastTimer = null;
function toastMsg(msg, type = 'ok') {
  toast.textContent = msg;
  toast.className = 'toast ' + (type === 'err' ? 'err' : 'ok');
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 4000);
}

/* ---------- 全局错误兜底 ---------- */
window.addEventListener('error', e => {
  console.error('[全局错误]', e.error || e.message);
  try { toastMsg('页面出错了：' + (e.message || '未知错误'), 'err'); } catch (_) { /* noop */ }
});
window.addEventListener('unhandledrejection', e => {
  console.error('[未处理 Promise 拒绝]', e.reason);
  try { toastMsg('操作出错了：' + (e.reason?.message || '未知错误'), 'err'); } catch (_) { /* noop */ }
});

/* ---------- 启动 ---------- */
init();
