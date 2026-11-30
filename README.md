# MySkills — 通用工程规范、文档模板与 Agent Skill 资产库

本仓库沉淀了一套与具体业务、语言和框架解耦的 AI 协作工程规范、Skill 套件、零依赖校验脚本及仓库治理模板，方便在新项目或已有仓库中快速复用。

## 一、Skill 清单（`skills/`）

所有 Skill 均遵循标准 `skills/<name>/SKILL.md` 结构，完全自包含，可直接单目录拷贝、按预设分发，或作为插件/全局 Skill 挂载。

| Skill | 定位与核心能力 | 内置脚本 / 模板 |
| :--- | :--- | :--- |
| [agent-notes](skills/agent-notes/SKILL.md) | 架构决策笔记体系（4 生命周期 × 6 分类 + 「先讲人话」写作规范 + 渐进式检索） | `verify-agent-notes.mjs`、`build-agent-notes-board.mjs`、交互式 HTML 看板、3 套模板 |
| [bug-record](skills/bug-record/SKILL.md) | 缺陷记录、跨端归因（`B/F/X` 或 `BUG` 编号）、事实/推断分级与同文件修复回写 | `bug-entry.md`、`test-round-index.md` |
| [code-review](skills/code-review/SKILL.md) | 提交前本地代码自审（P0–P3 分级、≥80% 置信度、只追本次引入、成熟能力复用审查） | `review-policy.md`、`finding-severity.md`、`local-review.md`、`output-template.md` |
| [database-standards](skills/database-standards/SKILL.md) | **通用数据库规范**（不限于 MySQL：建表/命名/类型/索引/查询/并发/迁移只追加/破坏性操作三步法） | `dialect-notes.md`（MySQL / PostgreSQL / SQLite / Redis / ES 速查） |
| [git-workflow](skills/git-workflow/SKILL.md) | Conventional Commits、分支模型、原子提交、提 PR 前授权与安全推送纪律 | `safe-delivery.md`（worktree 隔离、单目的地核验、`--force-with-lease`、`merge-tree`） |
| [project-docs](skills/project-docs/SKILL.md) | `docs/` 分类结构、开发计划/日志/OpenAPI 3.1/协议/交接文档工作流 | `check-docs-links.mjs`、计划/日志/OpenAPI 模板 |
| [release-notes](skills/release-notes/SKILL.md) | 面向终端用户的双语/中文发版说明编写、贡献者核验与发布前检查 | `release-note-template.md` |
| [stable-tests](skills/stable-tests/SKILL.md) | 跨语言测试稳定性不变量（有界等待、禁 `sleep` 同步、资源必清理、豁免注解） | `verify-test-stability.mjs`（TS/Java/Rust/Swift/Go）、多栈指南 |

## 二、项目骨架与治理模板（`templates/`）

| 路径 | 用途 |
| :--- | :--- |
| [AGENTS.single-repo.md](templates/AGENTS.single-repo.md) | 单仓库标准 `AGENTS.md` 入口模板（任务路由、诚实交付、进程清理、Git 授权与验证矩阵） |
| [AGENTS.workspace-router.md](templates/AGENTS.workspace-router.md) | 多仓库工作区顶层薄路由 `AGENTS.md` 模板 |
| [CLAUDE.md](templates/CLAUDE.md) | 转发至 `AGENTS.md` 的薄入口 |
| [notes-skeleton/](templates/notes-skeleton/AGENTS.md) | `.agents/notes/` 完整初始化骨架（`manifest.json` + 4 生命周期 × 6 分类） |
| [bug-record-skeleton/](templates/bug-record-skeleton/AGENTS.md) | `docs/bug-records/AGENTS.md` 目录守卫 |
| [ops-runbook/](templates/ops-runbook/SKILL.template.md) | **脱敏运维 Skill 模板**（触发词表、只读 vs 变更红线、发版/回滚与凭据隔离框架） |
| [github/](templates/github/pull_request_template.md) | PR 模板、双语 Issue 表单、AI PR 审查 Prompt/Schema 与 3 条 GitHub Actions 校验/看板工作流 |
| [.editorconfig](templates/.editorconfig) / [SECURITY.md](templates/SECURITY.md) | 跨语言格式基线与安全漏洞私密报告说明 |

## 三、三种复用方式

### 方式 1：一键初始化到新项目（推荐，团队随库共享）

使用内置零依赖脚本 [scripts/init-project.mjs](scripts/init-project.mjs)（需 Node.js ≥ 18），默认**不覆盖**目标目录已有文件：

```bash
# 查看全部预设与 Skill
node scripts/init-project.mjs --list

# 预览模式（--dry-run，不落盘）
node scripts/init-project.mjs \
  --target /path/to/new-project \
  --preset full \
  --project-name "MyApp" \
  --default-branch preview \
  --with-all-templates \
  --dry-run

# 正式初始化（按需开启 --with-notes / --with-bug-record / --with-ops-template / --with-github / --with-editorconfig）
node scripts/init-project.mjs \
  --target /path/to/new-project \
  --preset backend \
  --project-name "MyApp" \
  --with-notes \
  --with-bug-record \
  --with-github \
  --with-editorconfig

# 仅挑选个别 Skill 追加到已有项目
node scripts/init-project.mjs \
  --target /path/to/existing-project \
  --skills database-standards,code-review \
  --no-agents-md
```

### 方式 2：单目录拷贝

每个 `skills/<name>/` 均完全自包含，直接把需要的目录复制到目标项目的 `.agents/skills/`（或 `.claude/skills/`）下即可生效。

### 方式 3：作为插件或全局 Skill 零拷贝挂载

- 本仓库根目录已包含 [plugin.json](plugin.json)，可在 Antigravity 中通过 `plugins.json` 或全局配置直接引用本目录。
- 所有内置校验脚本（`verify-agent-notes.mjs`、`build-agent-notes-board.mjs`、`check-docs-links.mjs`、`verify-test-stability.mjs`）均支持**从当前工作目录自动向上探测目标仓库根目录**（也支持显式传入 `--root <目标仓库>`），即使全局挂载也能直接对当前项目执行校验。

## 四、本库自检命令

修改本仓库内容后，可运行以下命令核验所有文档内部链接完整：

```bash
node skills/project-docs/scripts/check-docs-links.mjs \
  --root . \
  --dirs skills,templates \
  --prefixes skills/,templates/,scripts/
```
