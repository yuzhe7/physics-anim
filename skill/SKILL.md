---
name: physics-visual-tutor
description: 物理题可视化讲解。识别物理力学题（图片或文字），提取题型与参数，生成可交互物理动画链接（受力分析 + 运动过程 + 能量曲线），支持改参数验证。用于中学物理力学教学，师生两用。
metadata:
  manage_mode: web
  version: 1.0.0
---

# 物理可视化助教（Physics Visual Tutor）

把物理题变成**能动的动画**，帮助理解受力与运动的关系。学生/老师上传物理题图片或文字描述，本技能判断题型、提取参数，生成一个**可交互动画链接**：点开即可看到受力分析箭头、运动过程、v-t/能量曲线，还能拖动滑块改参数（摩擦系数、初速度等）实时验证「如果……会怎样」。

## 何时使用（激活条件）

- 用户上传**物理题图片**，或描述**力学题**（斜面、平抛、圆周、碰撞、弹簧等）
- 用户要求"演示运动过程""看受力分析""画出动画""理解这道题怎么动"
- 用户想验证"改一下参数会怎样"（如把摩擦系数改成 0）

不要用于：非力学的物理题（电学、光学）、纯计算不要求可视化的题。

## 使用流程

1. **读题**：从图片或文字中提取关键数据（倾角、质量 m、初速度 v₀、摩擦因数 μ、外力 F 的大小与方向）
2. **判断题型**：从下方「题型清单」选最匹配的类型
3. **生成场景 JSON**：按「场景 JSON 格式」组织
4. **生成动画链接**：调用 `scripts/make_link.py`，把场景 JSON 转成动画链接
5. **讲解**：返回链接 + 简短讲解（加速度、关键物理量、解题思路）

## 题型清单

| 题型 | ground | 说明 | 关键参数 |
|---|---|---|---|
| 斜面物块 | inclined | 物块在斜面上，可下滑/受拉力 | angle(倾角), mass, friction, forces |
| 水平面受拉力 | flat | 物块在水平面受拉力/推力 | mass, friction, forces |
| 平抛 | flat | 从高处水平抛出 | height, v₀(水平) |
| 斜抛 | flat | 斜向上抛出 | v₀, angle, height |
| 竖直上抛 | flat | 竖直向上抛出 | v₀ |
| 自由落体 | flat | 从高处静止释放 | height |
| 圆周运动 | none | 匀速圆周 | radius, omega |
| 弹性碰撞 | none | 两球弹性碰撞 | 两球 mass, 速度 |
| 弹簧振子 | none | 水平弹簧简谐 | k, restLength, stretch, mass |
| 竖直弹簧 | none | 竖直弹簧悬挂 | k, restLength, mass |
| 连接体 | flat | 绳连两物块 | 两球 mass, ropeLength, forces |
| 圆弧轨道 | none | 小球沿圆弧下滑 | track{radius,startAngle,endAngle} |
| 摩擦减速 | flat | 水平面初速度滑行 | v₀, friction |
| 有限平面 | flat | 滑出平面边缘(平抛) | xMin, xMax, v₀ |
| 冲上斜面 | inclined | 初速度冲上斜面 | angle, v₀, friction |

## 场景 JSON 格式

世界坐标系：x 向右、y 向上，单位米(m)/牛顿(N)/秒(s)。角度为与 +x 轴夹角（逆时针为正，度）。

```json
{
  "title": "题目标题（可选）",
  "world": { "gravity": 9.8, "duration": 8 },
  "ground": {
    "type": "flat|inclined|none",
    "angle": -30,
    "y": 0,
    "xMin": null,
    "xMax": null
  },
  "objects": [
    {
      "id": "block1",
      "name": "物块",
      "shape": "rect|circle",
      "width": 1,
      "height": 0.6,
      "radius": 0.35,
      "mass": 2,
      "position": { "x": -4, "y": 2.61 },
      "velocity": { "x": 0, "y": 0 },
      "friction": { "static": 0.3, "kinetic": 0.25 },
      "forces": [
        { "id": "F1", "label": "拉力F", "type": "applied", "magnitude": 10, "angle": 150 }
      ]
    }
  ]
}
```

### 关键规则

1. **斜面 angle**：左高右低取**负**（如 -30），左低右高取**正**。物块位置必须落在斜面上：`y = tan(angle)×x + 半高`
2. **forces 只写显式外力**（拉力 F、推力等）。**不要写重力、支持力、摩擦力**——引擎自动计算
3. **力方向 angle**（度）：水平向右=0，水平向左=180，竖直向上=90，竖直向下=270；沿斜面向上=`180-|倾角|`，沿斜面向下=`-|倾角|`
4. **摩擦**：题目说"光滑"→ `{"static":0,"kinetic":0}`；未提摩擦→ 默认 `{"static":0.3,"kinetic":0.25}`
5. **有限平面**：平面只到 xMax，物块滑出后自由下落/平抛
6. 题目没给的数值用合理默认（质量 2kg、倾角 30°、g=9.8）

### 特殊题型

**圆弧轨道**（track）：
```json
{
  "world": { "gravity": 9.8, "duration": 8 },
  "ground": { "type": "none" },
  "track": { "type": "arc", "center": { "x": 0, "y": -3 }, "radius": 4, "startAngle": 90, "endAngle": 270 },
  "objects": [{
    "id": "ball1", "name": "小球", "shape": "circle", "radius": 0.4, "mass": 1,
    "position": { "x": 0, "y": 1 }, "velocity": { "x": 0, "y": 0 },
    "friction": { "static": 0, "kinetic": 0 }, "forces": [],
    "motion": { "type": "track", "track": { "angle": 100, "omega": 0 } }
  }]
}
```

**弹簧**（springs 数组）：
```json
"springs": [
  { "id": "s1", "k": 20, "restLength": 4,
    "endA": { "type": "anchor", "position": { "x": -6, "y": 0 } },
    "endB": { "type": "object", "objectId": "block1" } }
]
```

**连接体**（ropes 数组）：
```json
"ropes": [
  { "id": "r1", "length": 1.5,
    "endA": { "type": "object", "objectId": "A" },
    "endB": { "type": "object", "objectId": "B" } }
]
```

## 生成动画链接

调用脚本（在 skill 目录下）：

```bash
# 方式一：从 JSON 文件
python scripts/make_link.py scene.json

# 方式二：从标准输入
echo '{"world":{"gravity":9.8},...}' | python scripts/make_link.py
```

脚本输出完整动画链接，直接返回给用户即可。链接格式：
`https://<部署地址>/#scene=<base64url编码的场景JSON>`

## 典型示例

**示例 1**：用户说「物块 m=2kg 在倾角 30° 的斜面上，动摩擦因数 0.25，静止释放，求加速度」

场景 JSON：
```json
{
  "world": { "gravity": 9.8, "duration": 8 },
  "ground": { "type": "inclined", "angle": -30, "y": 0, "length": 16 },
  "objects": [{
    "id": "block1", "name": "物块", "shape": "rect", "width": 1, "height": 0.6, "mass": 2,
    "position": { "x": -4, "y": 2.61 }, "velocity": { "x": 0, "y": 0 },
    "friction": { "static": 0.25, "kinetic": 0.25 }, "forces": []
  }]
}
```
→ 生成链接，并讲解：沿斜面方向 `a = g(sinθ − μcosθ) = 9.8×(0.5−0.25×0.866) ≈ 2.78 m/s²`

**示例 2**：用户说「小球从 5m 高处水平抛出，初速度 6 m/s」
```json
{
  "world": { "gravity": 9.8, "duration": 3 },
  "ground": { "type": "flat", "y": 0 },
  "objects": [{
    "id": "ball1", "name": "小球", "shape": "circle", "radius": 0.35, "mass": 0.5,
    "position": { "x": -4, "y": 5 }, "velocity": { "x": 6, "y": 0 },
    "friction": { "static": 0, "kinetic": 0 }, "forces": []
  }]
}
```
→ 生成链接，并讲解：落地时间 `t=√(2h/g)≈1.01s`，射程 `x=v₀t≈6.06m`

## 错误处理

- **无法判断题型**：提示用户补充题目信息（"请描述物体运动环境：斜面/水平面/空中？"）
- **图片识别不清**：请用户提供文字描述，或更清晰的图片
- **链接打不开**：检查场景 JSON 是否合法（用 `python -c "import json; json.load(open('scene.json'))"` 验证），重新生成
- **物体位置不在平面上**：按规则 1 重新计算 `y = tan(angle)×x + 半高`

## 与其他能力的关系

- 本技能只负责**生成动画链接与讲解**；如用户要求完整解题步骤，可结合通用解题能力
- 动画页面支持：播放/暂停、改参数、时间轴回放、导出视频，均可引导用户自行操作
