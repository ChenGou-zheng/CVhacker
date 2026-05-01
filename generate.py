#!/usr/bin/env python3
"""成果追踪系统 — 多格式简历生成器

用法:
    python generate.py --scene 国奖 --format md
    python generate.py --scene 保研 --format latex
    python generate.py --scene 求职-技术 --format txt
    python generate.py --scene all --format md --stage all

数据源: achievements.csv (日常 Excel 维护)
个人信息: basics.yaml (可选，几乎不改)
"""

import argparse
import csv
import os
import sys
from datetime import datetime
from collections import defaultdict

from jinja2 import Environment, FileSystemLoader


SCENES = {
    "国奖":        {"audience": "国奖",       "title": "国家奖学金申请简历"},
    "保研":        {"audience": "保研",       "title": "保研申请简历"},
    "求职-技术":   {"audience": "求职-技术",  "title": "技术岗位简历"},
    "求职-综合":   {"audience": "求职-综合",  "title": "综合岗位简历"},
    "交换生":      {"audience": "交换生",     "title": "交换生申请简历"},
    "all":         {"audience": None,         "title": "个人简历"},
}

CATEGORY_ORDER = [
    "学科竞赛", "荣誉表彰", "学术科研",
    "学生工作", "志愿实践", "体育竞技", "文艺活动", "其他",
]

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
TEMPLATE_DIR = os.path.join(BASE_DIR, "templates")
CSV_PATH = os.path.join(BASE_DIR, "achievements.csv")
BASICS_PATH = os.path.join(BASE_DIR, "basics.yaml")


# ── 数据加载 ────────────────────────────────────────────────

def load_csv(path):
    """读取 CSV，自动处理列表字段和类型转换。"""
    records = []
    with open(path, "r", encoding="utf-8-sig") as f:
        for row in csv.DictReader(f):
            # 列表字段: CSV 内逗号分隔 → Python 列表
            for field in ("audiences", "tags"):
                val = row.get(field, "")
                row[field] = [s.strip() for s in val.split(",") if s.strip()]
            # 数字字段
            try:
                row["priority"] = int(row.get("priority", 0) or 0)
            except (ValueError, TypeError):
                row["priority"] = 0
            # 布尔/状态字段
            proof = (row.get("proof") or "").strip().lower()
            if proof in ("true", "yes", "1"):
                row["proof"] = True
            elif proof in ("false", "no", "0", ""):
                row["proof"] = False
            else:
                row["proof"] = proof  # 保留 "ongoing" 等
            records.append(row)
    return records


def load_basics(path=BASICS_PATH):
    """加载个人信息 YAML，不存在则返回默认值。"""
    if os.path.exists(path):
        import yaml
        with open(path, "r", encoding="utf-8") as f:
            return yaml.safe_load(f)
    return {
        "name": "",
        "school": "",
        "college": "",
        "email": "",
        "phone": "",
    }


# ── 筛选 / 分组 ─────────────────────────────────────────────

def filter_achievements(achievements, scene, max_items, stage):
    audience = SCENES[scene]["audience"]

    result = []
    for a in achievements:
        if stage != "all" and a.get("stage", "大学") != stage:
            continue
        if audience is None or audience in a.get("audiences", []):
            result.append(a)

    result.sort(key=lambda a: (-a.get("priority", 0), a.get("date", "")))

    if max_items:
        result = result[:max_items]

    return result


def group_by_category(achievements):
    groups = defaultdict(list)
    for a in achievements:
        groups[a.get("category", "其他")].append(a)

    ordered = {}
    for cat in CATEGORY_ORDER:
        if cat in groups:
            ordered[cat] = groups[cat]
    for cat in groups:
        if cat not in ordered:
            ordered[cat] = groups[cat]
    return ordered


def gather_tags(achievements):
    seen = set()
    tags = []
    for a in achievements:
        for t in a.get("tags", []):
            if t not in seen:
                seen.add(t)
                tags.append(t)
    return tags


# ── 生成 ────────────────────────────────────────────────────

FORMAT_MAP = {
    "latex": {"ext": ".tex", "template": "awesome-cv.tex.j2"},
    "md":    {"ext": ".md",  "template": "resume.md.j2"},
    "txt":   {"ext": ".txt", "template": "ats.txt.j2"},
}


def generate(basics, achievements, scene, fmt, output_path, max_items, stage):
    records = filter_achievements(achievements, scene, max_items, stage)
    grouped = group_by_category(records)
    tags = gather_tags(records)

    if not records:
        print(f"警告: 场景 '{scene}' / 阶段 '{stage}' 下无匹配条目")
        return 1

    env = Environment(
        loader=FileSystemLoader(TEMPLATE_DIR),
        keep_trailing_newline=True,
    )

    template = env.get_template(FORMAT_MAP[fmt]["template"])

    context = {
        "basics": basics,
        "groups": grouped,
        "tags": tags,
        "scene": SCENES[scene],
        "total_count": len(records),
        "date": datetime.now().strftime("%Y-%m-%d"),
    }

    rendered = template.render(**context)

    if output_path is None:
        ts = datetime.now().strftime("%Y%m%d")
        output_path = f"{scene}_简历_{ts}{FORMAT_MAP[fmt]['ext']}"

    with open(output_path, "w", encoding="utf-8") as f:
        f.write(rendered)

    print(f"已生成: {output_path}")
    print(f"  场景: {scene} | 格式: {fmt} | 条目: {len(records)}")

    if fmt == "latex":
        print(f"  下一步: lualatex {output_path}")
    elif fmt == "txt":
        print(f"  可直接复制粘贴到网申系统文本框中")

    return 0


# ── CLI ─────────────────────────────────────────────────────

def main():
    parser = argparse.ArgumentParser(
        description="成果追踪系统 — 简历生成器",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
示例:
  python generate.py --scene 国奖 --format md
  python generate.py --scene 保研 --format latex
  python generate.py --scene 求职-技术 --format txt
  python generate.py --scene all --stage 高中 --format md
  python generate.py --scene all --format md -n 10
        """,
    )
    parser.add_argument("--scene", default="all", choices=list(SCENES.keys()),
                        help="目标场景 (默认: all)")
    parser.add_argument("--format", "-f", default="md", choices=["latex", "md", "txt"],
                        help="输出格式 (默认: md)")
    parser.add_argument("--output", "-o", help="输出文件路径")
    parser.add_argument("--max-items", "-n", type=int, help="最大条目数")
    parser.add_argument("--stage", default="大学", choices=["大学", "高中", "初中", "all"],
                        help="学习阶段筛选 (默认: 大学)")
    parser.add_argument("--csv", default=CSV_PATH, help="CSV 数据文件路径")
    parser.add_argument("--basics", default=BASICS_PATH, help="个人信息 YAML 路径")

    args = parser.parse_args()

    if not os.path.exists(args.csv):
        print(f"错误: 找不到 CSV 文件 {args.csv}")
        sys.exit(1)

    basics = load_basics(args.basics)
    records = load_csv(args.csv)
    sys.exit(generate(basics, records, args.scene, args.format,
                      args.output, args.max_items, args.stage))


if __name__ == "__main__":
    main()
