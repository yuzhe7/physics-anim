#!/usr/bin/env python3
"""
make_link.py — 把物理场景 JSON 转成可交互动画链接

用法：
    python make_link.py scene.json                 # 从文件
    echo '<json>' | python make_link.py            # 从标准输入
    python make_link.py scene.json --base https://example.com/physics-anim/

输出：
    完整的动画链接，形如：
    https://<base>/#scene=<base64url编码的场景JSON>

编码与 physics-anim 前端（encodeSceneToHash）兼容：
    UTF-8 JSON → base64 → 替换 +/ → -_ → 去掉尾部 =
"""

import argparse
import base64
import json
import sys

DEFAULT_BASE = "https://your-domain.github.io/physics-anim/"


def encode_scene_to_hash(scene: dict) -> str:
    """场景对象 → URL-safe base64 字符串（与前端兼容）"""
    data = json.dumps(scene, ensure_ascii=False).encode("utf-8")
    b64 = base64.b64encode(data).decode("ascii")
    # URL-safe：+ → -，/ → _，去掉尾部 =
    return b64.replace("+", "-").replace("/", "_").rstrip("=")


def make_link(scene: dict, base: str = DEFAULT_BASE) -> str:
    """场景对象 → 完整动画链接"""
    base = base.rstrip("/") + "/" if not base.endswith("/") else base
    return f"{base}#scene={encode_scene_to_hash(scene)}"


def load_scene(args) -> dict:
    if args.file and args.file != "-":
        with open(args.file, "r", encoding="utf-8") as f:
            return json.load(f)
    data = sys.stdin.read()
    if not data.strip():
        raise ValueError("没有输入场景 JSON（请提供文件或标准输入）")
    return json.loads(data)


def main():
    parser = argparse.ArgumentParser(description="场景 JSON → 动画链接")
    parser.add_argument("file", nargs="?", help="场景 JSON 文件路径（缺省从标准输入读取）")
    parser.add_argument("--base", default=DEFAULT_BASE, help="动画部署地址（默认 GitHub Pages）")
    args = parser.parse_args()

    try:
        scene = load_scene(args)
        link = make_link(scene, args.base)
        print(link)
    except json.JSONDecodeError as e:
        print(f"❌ 场景 JSON 无效：{e}", file=sys.stderr)
        sys.exit(1)
    except (OSError, ValueError) as e:
        print(f"❌ {e}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
