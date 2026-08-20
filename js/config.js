/**
 * config.js — 识别引擎（LLM）配置管理
 * 存储于 localStorage；提供预设模板与连接测试。
 */

const STORAGE_KEY = 'physics-anim.llm-config';

/**
 * 清洗 API Key：去除复制粘贴时混入的零宽字符、空白与非 ASCII 字符，
 * 避免其进入 HTTP 请求头导致 fetch 报错。
 */
export function cleanApiKey(k) {
  return String(k || '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '') // 零宽字符
    .replace(/[^\x20-\x7E]/g, '')          // 仅保留可打印 ASCII
    .trim();
}

export const PRESETS = {
  zhipu: {
    label: '智谱 GLM-4V',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    model: 'glm-4v-flash',
  },
  qwen: {
    label: '通义 Qwen-VL',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-vl-plus',
  },
  openai: {
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o',
  },
  ollama: {
    label: 'Ollama 本地',
    baseUrl: 'http://localhost:11434/v1',
    model: 'qwen2.5vl',
  },
};

/** 读取配置（未设置则返回默认空配置） */
export function loadConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const c = JSON.parse(raw);
      return {
        baseUrl: c.baseUrl || '',
        apiKey: c.apiKey || '',
        model: c.model || '',
        saveKey: c.saveKey !== false,
      };
    }
  } catch (e) { /* 忽略损坏的配置 */ }
  return { baseUrl: '', apiKey: '', model: '', saveKey: true };
}

/** 保存配置。saveKey=false 时不持久化 apiKey。 */
export function saveConfig(cfg) {
  const toStore = {
    baseUrl: cfg.baseUrl,
    model: cfg.model,
    saveKey: cfg.saveKey,
  };
  if (cfg.saveKey) toStore.apiKey = cfg.apiKey;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(toStore));
}

/** 判断是否已配置完整 */
export function isConfigured(cfg) {
  return !!(cfg && cfg.baseUrl && cfg.apiKey && cfg.model);
}

/**
 * 测试连接：发一个极小的文本请求验证 key 与模型可用。
 * 注意：部分视觉模型不接收纯文本，这里只做连通性检查（返回结果不计较）。
 */
export async function testConnection(cfg) {
  const apiKey = cleanApiKey(cfg.apiKey);
  const baseUrl = String(cfg.baseUrl || '').trim();
  const model = String(cfg.model || '').trim();
  if (!baseUrl || !apiKey || !model) {
    return { ok: false, error: '请先填写 API 地址、Key 与模型名' };
  }
  const url = baseUrl.replace(/\/+$/, '') + '/chat/completions';
  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: 'ping，回复 OK' }],
        max_tokens: 8,
      }),
    });
    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      return { ok: false, error: `HTTP ${resp.status} ${text.slice(0, 160)}` };
    }
    const data = await resp.json().catch(() => null);
    const text = data?.choices?.[0]?.message?.content;
    return { ok: true, reply: typeof text === 'string' ? text.slice(0, 60) : '(无文本返回)' };
  } catch (e) {
    return { ok: false, error: `请求失败：${e.message || e}` };
  }
}
