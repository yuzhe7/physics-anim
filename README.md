# ⚛️ 物理题动起来 · Physics Anim

把物理大题的**受力分析**和**运动过程**变成可交互动画：上传题目图片 → 多模态大模型识别 → 真实物理引擎模拟 → 在浏览器里动起来，还能改参数验证「如果……会怎样」。

> 纯前端实现（HTML + Canvas + 原生 ES Module），无需构建、无需后端，双击即可运行。

## ✨ 功能特性

- **题目图片识别**：调用 OpenAI 兼容的多模态视觉模型（智谱 GLM-4V / 通义 Qwen-VL / gpt-4o / Ollama 本地）。采用**「元素+关系+布局引擎」架构**——视觉模型只输出元素清单与拓扑关系（斜面/物块/绳/弹簧/轨道/力，谁连谁），由程序自动排布精确几何，**支持组合题（斜面+绳+多物块等），物体自动落位、力方向精确对齐**，从根本上避免模型几何测量不准
- **真实物理引擎**：半隐式欧拉积分 + 固定子步长，模拟重力、支持力、静/动摩擦、斜面约束、匀速圆周、弹性碰撞、**弹簧（简谐运动）**、**不可伸长绳（连接体）**
- **受力分析动画**：力箭头（按类型着色）、合力、速度矢量、**外力正交分解辅助线**（平行四边形/沿斜面切向与法向分解）、弹力箭头
- **运动过程动画**：匀变速直线、斜面下滑、平抛/斜抛、圆周、碰撞、简谐振动、连接体、**圆弧轨道**，带轨迹拖尾
- **物理量实时曲线图**：动画下方同步绘制 v-t / x-t / y-t / 能量（KE·PE·E）图，解题思路可视化
- **丝滑动画**：固定步长 + 帧间插值，消除快速运动时的抖动
- **鼠标交互**：**拖拽物块**（抓取移动、甩出给初速度）、**悬停显示物理量**（速度/加速度/各力大小）、**滚轮缩放**、**拖拽平移**视图
- **真实感**：斜面物块贴合斜面平滑旋转、渐隐曲线轨迹拖尾
- **播放控制**：播放/暂停、单步、重置、速度调节、时间轴拖动回放
- **参数编辑**：右侧面板实时修改质量、位置、初速、摩擦系数、外力大小与角度，改完立即重算
- **内置示例场景**：无 API key 也能玩（斜面物块、水平拉力、平抛、斜抛、圆周、碰撞、弹簧振子、连接体）
- **场景保存与分享**：导出/导入 JSON 文件、生成分享链接（URL 编码）、本机场景列表
- **动画导出**：一键录制当前动画为 WebM 视频，方便放进课件
- **场景 JSON 导入导出**：可查看/编辑/应用原始 JSON

## 🚀 快速开始

### 方式一：直接打开

用任意现代浏览器直接打开 `index.html` 即可（ES Module 通过 `file://` 加载时，部分浏览器会限制，建议用方式二）。

### 方式二：本地静态服务器（推荐）

```bash
cd physics-anim
npx --yes http-server -p 8080 -c-1 .
# 或
python -m http.server 8080
```

然后访问 <http://127.0.0.1:8080>。

## 📖 使用步骤

### 无 API key（体验动画）

1. 打开页面，左侧「② 使用示例场景」下拉选择题型
2. 点击「加载示例」，中间画布出现动画
3. 底部控制条点「▶」播放；右侧面板改参数（如把摩擦系数改成 0 看物块更快下滑）
4. 空格键 = 播放/暂停，`R` 键 = 重置

### 鼠标操作

- **拖动物块**：按住物块拖动可重新摆放，松手时按拖动速度"甩出"给初速度
- **悬停物体**：显示速度、加速度与各力大小
- **滚轮**：缩放视图；**按住空白处拖动**：平移视图

### 有 API key（识别题目图片）

1. 点右上角「⚙️ 设置」，填入 OpenAI 兼容接口的 Base URL、Key、视觉模型名（可用「快速填入」预设）
2. 左侧上传物理大题图片 → 点「识别并生成动画」
3. 识别结果可在右侧参数面板手动修正

## 🔑 识别引擎配置

| 服务 | Base URL | 模型示例 | 说明 |
|---|---|---|---|
| 智谱 | `https://open.bigmodel.cn/api/paas/v4` | `glm-4v-flash` | 有免费额度，推荐起步（已验证可用） |
| 通义 | `https://dashscope.aliyuncs.com/compatible-mode/v1` | `qwen-vl-plus` | 阿里系 |
| OpenAI | `https://api.openai.com/v1` | `gpt-4o` | 自备 key |
| Ollama | `http://localhost:11434/v1` | `qwen2.5vl` | 本地部署，需先跑模型 |

> 注意：`glm-4v-flash` 的 `max_tokens` 上限为 1024，代码已适配。识别结果若与题目图有偏差（位置、角度、力大小），可直接在右侧参数面板手动修正，动画实时重算。
>
> API Key 只存本机浏览器 localStorage，勾选「在本机保存」才持久化；不勾选则仅本次会话有效，关闭页面即清除。

## 🧩 场景 JSON 格式

识别与内置示例都使用统一的场景描述（`js/scene.js` 中定义 schema 并校验）。世界坐标 **x 向右、y 向上**，单位米/牛顿/秒：

```json
{
  "title": "斜面上的物块",
  "world": { "gravity": 9.8, "duration": 8, "timeScale": 1 },
  "ground": { "type": "inclined", "angle": -30, "y": 0, "length": 16 },
  "objects": [
    {
      "id": "block1",
      "name": "物块",
      "shape": "rect",
      "width": 1, "height": 0.6,
      "mass": 2,
      "position": { "x": -5, "y": 3.19 },
      "velocity": { "x": 0, "y": 0 },
      "color": "#4f8cff",
      "friction": { "static": 0.3, "kinetic": 0.25 },
      "forces": [ { "id": "F1", "label": "拉力", "type": "applied", "magnitude": 10, "angle": 30 } ],
      "motion": { "type": "free" }
    }
  ],
  "annotation": {
    "show": { "forces": true, "decomposition": true, "velocity": true, "trajectory": true },
    "forceScale": 0.9,
    "showNetForce": true
  }
}
```

要点：
- `forces` 只写题目中的**显式外力**；重力、支持力、摩擦力、弹力由引擎自动计算
- `ground.type`：`flat` 水平 / `inclined` 斜面（`angle` 为沿 +x 上升的角度，负值即左高右低）/ `none` 无地面
- `motion.type`：`free` 牛顿力学积分 / `circular` 匀速圆周（配合 `motion.circular`）
- 角度为力与 +x 轴夹角，逆时针为正
- `springs`：弹簧，`k` 劲度系数、`restLength` 原长，端点 `{type:"anchor",position}` 或 `{type:"object",objectId}`
- `ropes`：不可伸长绳（只能拉不能推），`length` 绳长，端点同上
- `track`：圆弧轨道，`{type:"arc", center, radius, startAngle, endAngle}`，角度从 +x 轴逆时针（度）；配合物体 `motion.type="track"`、`motion.track:{angle, omega}`

```json
"springs": [
  { "id": "s1", "k": 20, "restLength": 4,
    "endA": { "type": "anchor", "position": { "x": -6, "y": 0 } },
    "endB": { "type": "object", "objectId": "block1" } }
],
"ropes": [
  { "id": "r1", "length": 1.5,
    "endA": { "type": "object", "objectId": "A" },
    "endB": { "type": "object", "objectId": "B" } }
]
```

## 📁 项目结构

```
physics-anim/
├── index.html            主页面（三栏布局 + 图表区）
├── css/style.css         样式
├── js/
│   ├── main.js           入口：串联 UI、识别、引擎、渲染、保存/分享、导出
│   ├── scene.js          场景数据模型（schema / 校验 / 概览）
│   ├── physics.js        2D 物理引擎（积分、接触、摩擦、碰撞、弹簧、绳）
│   ├── renderer.js       Canvas 渲染（力箭头、分解辅助线、轨迹、弹簧、绳）
│   ├── chart.js          物理量曲线图（v-t / x-t / y-t / 能量）
│   ├── llm.js            多模态识别（OpenAI 兼容 + JSON 解析）
│   ├── layout.js         元素布局引擎（元素+关系→精确几何）
│   ├── templates.js      题型模板库（几何精确、自动落位、力方向映射）
│   ├── config.js         LLM 配置管理（预设、localStorage、连接测试）
│   ├── editor.js         参数编辑面板
│   └── sample-scenes.js  内置示例场景
├── scripts/
│   ├── check-runtime.mjs 物理引擎自测
│   ├── check-renderer.mjs 渲染器冒烟测试
│   ├── check-ext1.mjs    曲线图/斜抛/场景编码自测
│   ├── check-ext2.mjs    弹簧/连接体自测
│   ├── check-ext3.mjs    插值/角度/坐标变换自测
│   ├── check-ext4.mjs    识别重构（方向映射/模板几何）自测
│   ├── check-ext5.mjs    圆弧轨道自测
│   └── check-ext6.mjs    元素布局引擎（组合题）自测
└── package.json
```

## 🧪 测试

```bash
node scripts/check-runtime.mjs     # 物理引擎：斜面/平抛/碰撞/圆周/拉力 13 项断言
node scripts/check-renderer.mjs    # 渲染器：8 个示例场景逐帧渲染冒烟
node scripts/check-ext1.mjs        # 曲线图采样/斜抛物理/场景编码往返
node scripts/check-ext2.mjs        # 弹簧简谐周期·能量守恒/连接体绳约束
node scripts/check-ext3.mjs        # 帧间插值/角度平滑/坐标变换往返
node scripts/check-ext4.mjs        # 识别重构：方向映射/题型模板几何
node scripts/check-ext5.mjs        # 圆弧轨道：沿轨运动/半径约束
node scripts/check-ext6.mjs        # 元素布局引擎：组合题布局
```

## 🔭 技术实现要点

- **半隐式欧拉 + 固定子步长（1/240s）**：稳定性好，帧率无关
- **帧间插值**：固定步长累加器 + 前后状态线性插值，消除渲染抖动
- **视图变换**：世界/屏幕坐标双向变换支持 zoom/pan，滚轮缩放、拖拽平移
- **接触约束**：沿接触面法向修正位置、清零法向速度；切向按「静摩擦平衡 → 滑动阈值 → 动摩擦」分支处理
- **斜面通用性**：接触判定统一为「底部点到过 `(0, ground.y)` 斜面的法向有符号距离」
- **弹簧**：胡克定律 `F = -k·ΔL`，弹性势能 `½kΔL²` 计入能量图
- **绳约束**：位置基动力学（PBD）投影法，按质量反比修正两端，法向相对速度归零，实现不可伸长绳
- **确定性重放**：时间轴拖动 = 重置后快进到目标时刻，物理可复现
- **渲染解耦**：力/速度箭头长度与视图缩放解耦，避免镜头缩放导致箭头失真

## ⚠️ 已知限制与后续计划

- **识别准确率依赖视觉模型**：题型判断与文字数值提取仍依赖模型能力，复杂题目可能判断错题型或漏读数值；识别后可在右侧面板人工修正。题型模板已保证几何精确，但**题型覆盖有限**（目前 6 类），滑轮/传送带等复杂题型待补充
- 物体间碰撞目前为**等效圆弹性碰撞**，未做矩形-矩形碰撞
- 绳约束为**直线绳**，定滑轮（绕过滑轮的绳）尚未实现，后续可扩展
- 轨道目前仅支持**圆弧轨道**，弯曲轨道/传送带/曲面待补充；轨道端点处物体停住（未实现脱离轨道飞出的判定）
- 圆周运动为参数化匀速圆周，暂不支持变速圆周
- 动画导出目前为 **WebM 视频**，GIF 导出后续可加（需引入 gif.js）

## 📄 许可证

MIT
