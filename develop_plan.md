# 重构计划：YAML 驱动的成果追踪系统

## 架构总览

```
resume.yaml          ← 唯一人工维护点
    │
    ▼
generate.py          ← 新脚本（替换 generate_resume.py）
    │
    ├─► Jinja2 → awesome-cv.tex → lualatex → 学术套磁CV.pdf
    ├─► Jinja2 → resume.md       → 通用简历 Markdown
    └─► Jinja2 → ats_resume.txt  → ATS 实习投递纯文本
```

## 任务拆解

| # | 任务 | 内容 |
|---|------|------|
| 1 | 删除旧文件 | 删除 `README.md` 和 `generate_resume.py`（来自之前工具的产物） |
| 2 | 数据迁移 | 将 `achievements.csv` 92 条记录去重、清洗、标准化后转为 `resume.yaml`。合并同一条经历的多个碎片行（如挑战杯省一等奖在 CSV 中出现了 3 次），统一字段命名和值 |
| 3 | YAML Schema 设计 | 设计合理的层级结构：`basics` / `education` / `achievements` / `skills` / `projects`，每条 achievement 带 `audiences`（国奖/保研/求职-技术）和 `tags`（学科竞赛/志愿服务...） |
| 4 | 生成脚本 `generate.py` | 用 `click`/`argparse` + `jinja2` + `pyyaml`，支持 `--scene` 筛选 + `--format latex/md/txt` 多格式输出 |
| 5 | LaTeX 模板 | 基于 awesome-cv 的 Jinja2 模板，支持中英文、自动分节（获奖/科研/项目/志愿）、`--max-items` 控制条目数 |
| 6 | 更新 Tampermonkey 脚本 | 字段映射对齐新 YAML schema |
| 7 | README / Makefile | 写上真实可用的命令：`python generate.py --scene 国奖 --format pdf` 等 |

## 关键设计点

- YAML 中每项成就保留 `audiences` 列表，一次录入、多场景复用
- 生成逻辑与模板分离，加新格式只需加一个 `.j2` 模板文件
- awesome-cv 模板用 `lualatex` 编译，原生支持中文（无需额外中文字体配置）
- ATS 纯文本输出自动按关键词密度排序，无任何格式符号
