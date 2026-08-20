# 部署说明 — 让动画链接可被点击

SKILL.md 生成的动画链接指向 physics-anim 的部署地址。项目是纯前端，免费部署到 GitHub Pages 即可。

## 一、部署到 GitHub Pages（约 10 分钟）

1. **创建 GitHub 仓库**（如 `physics-anim`），把整个项目推上去：
   ```bash
   git init
   git add .
   git commit -m "physics-anim"
   git branch -M main
   git remote add origin https://github.com/<你的用户名>/physics-anim.git
   git push -u origin main
   ```

2. **开启 Pages**：仓库 → Settings → Pages → Source 选 `Deploy from a branch` → 分支 `main` → 目录 `/ (root)` → Save

3. **等 1~2 分钟**，访问：
   ```
   https://<你的用户名>.github.io/physics-anim/
   ```
   能打开页面即部署成功。

## 二、更新 Skill 里的部署地址

把 SKILL.md 和 make_link.py 里的默认地址改成你的：

- `skill/scripts/make_link.py` 顶部 `DEFAULT_BASE`
- 生成链接时也可临时指定：`python make_link.py scene.json --base https://<你的用户名>.github.io/physics-anim/`

## 三、验证闭环

```bash
# 1. 生成链接
python skill/scripts/make_link.py skill/scene_test.json

# 2. 打开链接，应能看到斜面物块动画
```

## 备选部署方式

| 平台 | 优点 | 地址 |
|---|---|---|
| GitHub Pages | 免费、稳定 | 推荐 |
| Vercel | 免费、快、支持自动部署 | vercel.com |
| 本地服务器 | 演示用 | `python -m http.server 8321` → `http://127.0.0.1:8321/` |

## 注意事项

- 动画链接里的场景数据经过 base64 编码，**不包含隐私**，可安全分享
- 链接长度：典型场景约 1~3KB，浏览器 URL 完全容纳
- 演示前建议先本地验证链接可打开，再放入 Skill 配置
