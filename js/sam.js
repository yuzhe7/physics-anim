/**
 * sam.js — 浏览器端 SAM 分割模块
 *
 * 用 Transformers.js 在浏览器加载 Segment Anything（Xenova/sam-vit-base），
 * 做「提示式分割」：用户框选/点选物体，SAM 精确分割出物体掩码。
 * 掩码的边界框即物体的精确位置与尺寸，用于替代 LLM 猜坐标。
 */

let segmenter = null;
let loadingPromise = null;

const TRANSFORMERS_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.0';
const MODEL_ID = 'Xenova/sam-vit-base';

/**
 * 加载 SAM 模型（首次约几十秒，之后缓存）。
 * @param {(info:object)=>void} onProgress 进度回调
 */
export async function loadSAM(onProgress) {
  if (segmenter) return segmenter;
  if (loadingPromise) return loadingPromise;
  loadingPromise = (async () => {
    const { pipeline, env } = await import(TRANSFORMERS_URL);
    env.allowLocalModels = false;
    // 国内镜像（HuggingFace 直连较慢）
    try { env.remoteHost = 'https://hf-mirror.com'; } catch (e) { /* noop */ }
    if (onProgress) env.onProgress = onProgress;
    segmenter = await pipeline('mask-generation', MODEL_ID, { quantized: true });
    return segmenter;
  })().catch(e => {
    loadingPromise = null;
    throw e;
  });
  return loadingPromise;
}

export function isSAMLoaded() {
  return !!segmenter;
}

/**
 * 框选分割：box = [x1, y1, x2, y2]（像素）。
 * @returns {Promise<Array<{mask:Uint8Array, score:number}>>} 掩码列表
 */
export async function segmentWithBox(imageInput, box, width, height) {
  const seg = await loadSAM();
  const output = await seg({
    input_image: imageInput,
    input_boxes: [box],
  });
  return normalizeMasks(output, width, height);
}

/**
 * 点选分割：point = [x, y]（像素），label 1=前景。
 */
export async function segmentWithPoint(imageInput, point, width, height) {
  const seg = await loadSAM();
  const output = await seg({
    input_image: imageInput,
    point_coords: [point],
    point_labels: [1],
  });
  return normalizeMasks(output, width, height);
}

function normalizeMasks(output, width, height) {
  const masks = (output && output.masks) || [];
  return masks
    .filter(m => m && m.mask)
    .map((m, i) => ({
      mask: m.mask,
      score: m.scores ? m.scores[0] : (m.score || 0),
      // 计算掩码的边界框
      bbox: maskBBox(m.mask, width, height),
      index: i,
    }));
}

function maskBBox(mask, width, height) {
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (mask[y * width + x] > 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX) return null;
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
}
