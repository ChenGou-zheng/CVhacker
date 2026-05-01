# 成果追踪与展示系统

**核心原则**：`achievements.csv` 是唯一数据源（Excel 日常维护），所有输出均由 `generate.py` 自动生成。

## 文件结构

```
achievements.csv          ← 唯一数据源（Excel / WPS 直接编辑）
basics.yaml               ← 个人信息（姓名、学校、邮箱，几乎不改）
generate.py               ← 生成器引擎
templates/
  ├── resume.md.j2        ← Markdown 简历模板
  ├── ats.txt.j2          ← ATS 纯文本模板（网申粘贴）
  └── awesome-cv.tex.j2   ← LaTeX 学术 CV 模板（套磁用）
scholarship_autofill.js   ← Tampermonkey 自动填表脚本
```

## 快速开始

```bash
# 安装依赖（一次性，basics.yaml 需要 pyyaml，不写可不装）
pip install jinja2

# 生成国奖申请简历 (Markdown)
python generate.py --scene 国奖 --format md

# 生成保研简历 (限制 10 条)
python generate.py --scene 保研 --format md -n 10

# 生成 ATS 纯文本（实习网申直接粘贴）
python generate.py --scene 求职-技术 --format txt

# 生成 LaTeX 学术 CV（科研套磁用）
python generate.py --scene 保研 --format latex

# 只看高中阶段成就
python generate.py --scene all --stage 高中 --format md
```

## 可用场景

| 场景 | 命令 | 筛选逻辑 |
|------|------|----------|
| `国奖` | `--scene 国奖` | `audiences` 列包含 "国奖" |
| `保研` | `--scene 保研` | `audiences` 列包含 "保研" |
| `求职-技术` | `--scene 求职-技术` | `audiences` 列包含 "求职-技术" |
| `求职-综合` | `--scene 求职-综合` | `audiences` 列包含 "求职-综合" |
| `交换生` | `--scene 交换生` | `audiences` 列包含 "交换生" |
| `all` | `--scene all` | 全部（默认） |

## 可用格式

| 格式 | 命令 | 用途 |
|------|------|------|
| `md` | `--format md` | 通用简历，可打印/转 PDF |
| `txt` | `--format txt` | ATS 友好的纯文本，直接粘贴网申 |
| `latex` | `--format latex` | 学术 CV，`lualatex` 编译出 PDF |

## 数据维护工作流

```
事件发生后 → 打开 achievements.csv（Excel/WPS），添加新行
    ↓
追踪确认  → 补充 description、proof 列
    ↓
归档完成  → 填 audiences（逗号分隔）和 priority
    ↓
需要时    → python generate.py --scene xxx --format xxx
              ↑ 零人工介入，一键出稿
```

## CSV 列名说明

用 Excel / WPS 打开 `achievements.csv`，按以下列名维护：

| 列名 | 说明 | 示例 |
|------|------|------|
| `title` | 成就标题 | `第18届挑战杯广东省一等奖` |
| `category` | 分类 | `学科竞赛` / `荣誉表彰` / `学术科研` / `学生工作` / `志愿实践` / `体育竞技` / `文艺活动` / `其他` |
| `date` | 日期 | `2025-06` |
| `organization` | 颁发/主办单位 | `广东省教育厅` |
| `level` | 级别 | `国家级` / `省级` / `市级` / `校级` / `院级` |
| `rank` | 排名/等次 | `一等奖` / `二等奖` / ... |
| `role` | 角色 | `个人` / `核心成员` / `团队成员` |
| `description` | 补充描述 | `伏羲飞天：生成式文物修复AI国产大模型` |
| `audiences` | 适用场景（逗号分隔） | `国奖,保研,求职-技术` |
| `tags` | 技能标签（逗号分隔） | `学科竞赛,创新创业,AI` |
| `priority` | 优先级 1-5 | `5` |
| `proof` | 证明材料状态 | `true` / `false` / `ongoing` |
| `stage` | 学习阶段 | `大学` / `高中` / `初中` |

> **注意**：`audiences` 和 `tags` 列包含逗号时，Excel 会自动加双引号包裹，属正常行为。

## basics.yaml（可选）

如果希望生成的文件自动包含个人信息，创建 `basics.yaml`：

```yaml
name: "你的姓名"
school: 南方科技大学
college: 树仁书院
email: "xxx@mail.sustech.edu.cn"
phone: "138xxxx"
```

不创建该文件也可以正常运行，个人信息留空即可。

## LaTeX 学术 CV 编译

```bash
# 1. 下载 awesome-cv.cls 放到生成目录
#    https://raw.githubusercontent.com/posquit0/Awesome-CV/master/awesome-cv.cls

# 2. 确保安装 LaTeX (MiKTeX / TeX Live)，支持 lualatex

# 3. 编译
lualatex 保研_简历_20260501.tex
```

## Tampermonkey 自动填表

1. 安装 [Tampermonkey](https://www.tampermonkey.net/)
2. 新建脚本，粘贴 `scholarship_autofill.js`
3. 打开申报系统页面，点击右下角按钮
4. 粘贴 CSV 数据并加载
5. 选择记录，点击「一键填充」

## 扩展新场景

编辑 `generate.py` 中的 `SCENES` 字典，然后在 CSV 的 `audiences` 列加上新标签即可。
