/**
 * llm.js — 多模态 LLM 识别模块
 * 把题目图片发送给 OpenAI 兼容的视觉模型，要求返回严格的场景 JSON。
 */

import { sanitizeScene } from './scene.js';
import { buildSceneFromRecognition } from './templates.js';
import { buildSceneFromElements, elementSchemaDescription } from './layout.js';

/**
 * 识别题目图片为物理场景。
 * @param {string} imageDataUrl 图片的 data URL（base64）
 * @param {object} cfg LLM 配置 {baseUrl, apiKey, model}
 * @returns {Promise<{ok:boolean, scene?:object, raw?:string, error?:string}>}
 */
export async function recognizeScene(imageDataUrl, cfg) {
  const url = cfg.baseUrl.replace(/\/+$/, '') + '/chat/completions';
  const messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: USER_PROMPT },
    {
      role: 'user',
      content: [
        { type: 'image_url', image_url: { url: imageDataUrl } },
      ],
    },
  ];

  let resp;
  try {
    resp = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        model: cfg.model,
        messages,
        temperature: 0.1,
        max_tokens: 1024, // glm-4v-flash 等模型的输出上限为 1024
        response_format: { type: 'json_object' }, // 尽量要求 JSON；不支持的服务会忽略或报错
      }),
    });
  } catch (e) {
    return { ok: false, error: `网络请求失败：${e.message || e}` };
  }

  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    // 有些服务不支持 response_format，重试一次不带它
    if (resp.status === 400 && /response_format/i.test(text)) {
      return retryWithoutResponseFormat(url, cfg, messages, imageDataUrl);
    }
    return { ok: false, error: `识别接口错误 HTTP ${resp.status}：${text.slice(0, 200)}` };
  }

  const data = await resp.json().catch(() => null);
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== 'string') {
    return { ok: false, error: '识别接口未返回文本内容' };
  }
  return parseLLMOutput(content);
}

async function retryWithoutResponseFormat(url, cfg, messages) {
  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({ model: cfg.model, messages, temperature: 0.1, max_tokens: 1024 }),
    });
    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      return { ok: false, error: `识别接口错误 HTTP ${resp.status}：${text.slice(0, 200)}` };
    }
    const data = await resp.json().catch(() => null);
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== 'string') return { ok: false, error: '识别接口未返回文本内容' };
    return parseLLMOutput(content);
  } catch (e) {
    return { ok: false, error: `重试失败：${e.message || e}` };
  }
}

/** 从 LLM 文本中提取 JSON 并生成场景（新格式：题型+参数；旧格式：完整场景） */
export function parseLLMOutput(text) {
  let jsonText = text.trim();
  // 去除 markdown 代码块包裹
  const fence = jsonText.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) jsonText = fence[1].trim();
  // 若存在多段，取第一个 { 到最后一个 }
  const first = jsonText.indexOf('{');
  const last = jsonText.lastIndexOf('}');
  if (first >= 0 && last > first) jsonText = jsonText.slice(first, last + 1);

  let raw;
  try {
    raw = JSON.parse(jsonText);
  } catch (e) {
    return { ok: false, raw: text, error: `模型返回的不是有效 JSON：${e.message}` };
  }

  // 新格式（优先）：{ elements:[...] } → 布局引擎生成场景（支持组合题）
  if (raw && Array.isArray(raw.elements) && raw.elements.length > 0) {
    const scene = buildSceneFromElements(raw);
    if (scene) {
      try {
        return { ok: true, scene: sanitizeScene(scene), raw: text };
      } catch (e) {
        return { ok: false, raw: text, error: `元素布局失败：${e.message}` };
      }
    }
    return { ok: false, raw: text, error: '元素清单无效' };
  }

  // 题型格式：{ problemType, title, params } → 模板生成精确场景
  if (raw && typeof raw.problemType === 'string') {
    const scene = buildSceneFromRecognition(raw);
    if (scene) {
      try {
        return { ok: true, scene: sanitizeScene(scene), raw: text };
      } catch (e) {
        return { ok: false, raw: text, error: `模板生成场景失败：${e.message}` };
      }
    }
    return { ok: false, raw: text, error: `未知题型「${raw.problemType}」` };
  }

  // 旧格式：直接是完整场景
  try {
    const scene = sanitizeScene(raw);
    return { ok: true, scene, raw: text };
  } catch (e) {
    return { ok: false, raw: text, error: `场景数据校验失败：${e.message}` };
  }
}

const SYSTEM_PROMPT = `你是物理题目解析器。看一张物理力学大题图片，用「元素清单」描述图中所有元素及其关系，输出一个 JSON 对象：

格式：
{
  "title": "简短标题",
  "elements": [
    {"type":"ramp","angle":30},
    {"type":"block","id":"b1","name":"物块A","mass":2,"place":"ramp"},
    {"type":"block","id":"b2","name":"物块B","mass":1,"place":"ground"},
    {"type":"rope","a":"b1","b":"b2"},
    {"type":"force","target":"b1","label":"F","magnitude":10,"direction":"沿斜面向上"}
  ],
  "friction": {"smooth": true}
}

只输出一个 JSON 对象，不要 markdown、不要解释。

【元素 type 说明】
${elementSchemaDescription()}

【关键规则——务必遵守】
1. 把图中【每一个】结构都列成元素：斜面(ramp)、物块(block)、小球(ball)、绳(rope)、弹簧(spring)、圆弧轨道(track)、外力(force)。组合题（如斜面+绳+两物块）就列多个元素。
2. 绝对不要输出坐标、位置、尺寸的几何测量值——位置由程序自动布局，你只描述"有哪些元素、谁和谁相连、物块放在斜面上还是地面上"。
3. 所有数值从题目【文字】提取（角度、质量、力大小、劲度系数、半径），图只用于判断元素和关系。题目没给的数值用合理默认值。
4. rope 的 a/b、force 的 target、spring 的 a 都是物体 id，必须与 block/ball 的 id 对应。
5. direction 用中文：沿斜面向上、沿斜面向下、水平向右、水平向左、竖直向上、竖直向下、与水平方向成X°向上（或向下）。
6. force 元素【只】写题目中明确标注的【人为外力】（拉力 F、推力、牵引力等），绝对不要写重力、支持力、摩擦力、向心力——这些由引擎自动计算。
7. 光滑或无摩擦 → "friction":{"smooth":true}；有摩擦 → "friction":{"static":0.3,"kinetic":0.25}。
8. 只输出一个 JSON 对象。`;

const USER_PROMPT = '请分析这张物理题目图片，用元素清单描述图中所有元素及关系，输出 JSON。';

/**
 * 基于分割框识别：图上有带编号的框，LLM 判断每个框的物理语义与关系。
 * @returns {Promise<{ok:boolean, elements?:Array, title?:string, raw?:string, error?:string}>}
 */
export async function recognizeWithSegments(imageDataUrl, cfg, segCount) {
  const url = cfg.baseUrl.replace(/\/+$/, '') + '/chat/completions';
  const messages = [
    { role: 'system', content: SEGMENT_PROMPT },
    { role: 'user', content: `图上有 ${segCount} 个带编号的框（编号 1~${segCount}），每个框是一个分割出的物理元素。请判断每个框是什么、以及它们之间的关系，输出元素清单 JSON。` },
    { role: 'user', content: [{ type: 'image_url', image_url: { url: imageDataUrl } }] },
  ];

  let resp;
  try {
    resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${cfg.apiKey}` },
      body: JSON.stringify({ model: cfg.model, messages, temperature: 0.1, max_tokens: 1024, response_format: { type: 'json_object' } }),
    });
  } catch (e) {
    return { ok: false, error: `网络请求失败：${e.message || e}` };
  }
  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    return { ok: false, error: `识别接口错误 HTTP ${resp.status}：${text.slice(0, 200)}` };
  }
  const data = await resp.json().catch(() => null);
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== 'string') return { ok: false, error: '识别接口未返回文本内容' };
  const raw = extractJSONObject(content);
  if (!raw) return { ok: false, error: '模型返回的不是有效 JSON', raw: content };
  return { ok: true, elements: raw.elements || [], title: raw.title || '物理场景', raw: content };
}

function extractJSONObject(text) {
  let s = text.trim();
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a >= 0 && b > a) s = s.slice(a, b + 1);
  try { return JSON.parse(s); } catch (e) { return null; }
}

const SEGMENT_PROMPT = `你是物理题目解析器。图上有若干带编号的框（编号 1..N），每个框是分割出的物理元素（物块、小球、斜面、滑轮等）。

请判断每个框是什么物理元素，以及元素间的关系，输出元素清单 JSON：

{"title":"简短标题","elements":[{"type":"block","box":1,"id":"b1","name":"物块","mass":2},{"type":"ramp","angle":30},{"type":"rope","a":"b1","b":"b2"}]}

规则：
1. 带 box 字段的元素引用图中的编号框（1..N），其位置由该框决定，绝对不要写坐标。
2. 图中存在但没被框住的元素（如斜面、绳、地面）也要列出，不加 box 字段。
3. type 可选：ramp/block/ball/rope/spring/track/force。
4. 数值从题目文字提取，缺省用合理默认值。
5. 只输出一个 JSON 对象，不要 markdown、不要解释。`;
