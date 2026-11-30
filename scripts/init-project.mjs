#!/usr/bin/env node

// 零依赖项目规范与 Skill 一键分发脚本。
// 将 myskills 中的选定 Skill 与治理模板初始化到任意目标仓库，默认不覆盖已有文件。

import {
    copyFileSync,
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    writeFileSync,
} from "node:fs";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const libraryRoot = resolve(dirname(__filename), "..");
const skillsRoot = join(libraryRoot, "skills");
const templatesRoot = join(libraryRoot, "templates");
const presetsConfig = JSON.parse(readFileSync(join(libraryRoot, "presets.json"), "utf8"));

const SKILL_ROUTE_LABELS = {
    "agent-notes": {
        task: "创建、迁移、更新或审查架构决策笔记（`.agents/notes`）",
        path: ".agents/skills/agent-notes/SKILL.md",
    },
    "bug-record": {
        task: "记录、检索、回写缺陷台账或轮次测试索引（`docs/bug-records`）",
        path: ".agents/skills/bug-record/SKILL.md",
    },
    "code-review": {
        task: "提交 PR 前代码自审或独立审查 diff / 分支",
        path: ".agents/skills/code-review/SKILL.md",
    },
    "database-standards": {
        task: "数据库建模、编写 SQL/ORM 查询、索引设计与 Schema 迁移",
        path: ".agents/skills/database-standards/SKILL.md",
    },
    "git-workflow": {
        task: "分支选择、原子提交、安全推送、worktree 隔离与 PR 交付",
        path: ".agents/skills/git-workflow/SKILL.md",
    },
    "project-docs": {
        task: "编写开发计划、开发日志、OpenAPI/协议文档与文档链接体检",
        path: ".agents/skills/project-docs/SKILL.md",
    },
    "release-notes": {
        task: "起草面向用户的版本发版说明与发布前校验（`docs/releases`）",
        path: ".agents/skills/release-notes/SKILL.md",
    },
    "stable-tests": {
        task: "编写或审查测试代码、异步/并发测试稳定性与静态扫描",
        path: ".agents/skills/stable-tests/SKILL.md",
    },
};

const TEXT_EXTENSIONS = new Set([".md", ".yml", ".yaml", ".json", ".txt", ".mjs", ".html"]);

function usage(exitCode = 0) {
    const presetNames = Object.keys(presetsConfig.presets).join(" | ");
    console.log(
        [
            "用法：node scripts/init-project.mjs --target <目标项目目录> [选项]",
            "",
            "核心选项：",
            `  --preset <${presetNames}>   使用预设组合（默认：full）`,
            "  --skills <a,b,c>            显式指定要安装的 Skill（逗号分隔，覆盖 --preset）",
            "  --project-name <名称>       项目显示名称（默认取目标目录名）",
            "  --project-slug <slug>       项目小写英文标识（用于运维模板命名）",
            "  --default-branch <分支名>   PR 默认目标分支（默认：preview）",
            "  --workspace-router          生成多仓库工作区顶层薄路由 AGENTS.md",
            "  --no-agents-md              不生成根 AGENTS.md 与 CLAUDE.md",
            "",
            "附加治理模板：",
            "  --with-notes                初始化 .agents/notes/ 完整骨架",
            "  --with-bug-record           初始化 docs/bug-records/ 目录与守卫规则",
            "  --with-ops-template         安装脱敏运维 Skill 模板（.agents/skills/<slug>-ops/）",
            "  --with-github               安装 .github/ PR、Issue、AI Review 与 CI 工作流模板",
            "  --with-editorconfig         安装 .editorconfig 与 SECURITY.md",
            "  --with-all-templates        等价于启用以上全部 --with-* 选项",
            "",
            "安全选项：",
            "  --dry-run                   仅预览计划写入/跳过的文件，不落盘",
            "  --force                     覆盖目标目录中已存在的同名文件（默认跳过）",
            "  --list                      列出可用预设与全部 Skill",
            "  -h, --help                  显示帮助",
        ].join("\n"),
    );
    process.exit(exitCode);
}

function listAvailable() {
    console.log("可用预设：");
    for (const [name, info] of Object.entries(presetsConfig.presets)) {
        console.log(`  - ${name}: ${info.description}`);
        console.log(`      skills: ${info.skills.join(", ")}`);
    }
    const availableSkills = readdirSync(skillsRoot, { withFileTypes: true })
        .filter((e) => e.isDirectory() && existsSync(join(skillsRoot, e.name, "SKILL.md")))
        .map((e) => e.name)
        .sort();
    console.log("\n可用 Skill：");
    for (const skill of availableSkills) {
        console.log(`  - ${skill}`);
    }
    process.exit(0);
}

function toSlug(input) {
    const cleaned = String(input)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
    return cleaned || "project";
}

function requireArgValue(argv, index, flag) {
    const value = argv[index + 1];
    if (value === undefined || value.startsWith("-")) {
        console.error(`参数 ${flag} 缺少有效取值`);
        usage(2);
    }
    return value;
}

function parseArgs(argv) {
    const options = {
        target: null,
        preset: "full",
        skills: null,
        projectName: null,
        projectSlug: null,
        defaultBranch: "preview",
        workspaceRouter: false,
        noAgentsMd: false,
        withNotes: false,
        withBugRecord: false,
        withOpsTemplate: false,
        withGithub: false,
        withEditorconfig: false,
        dryRun: false,
        force: false,
    };

    for (let i = 0; i < argv.length; i += 1) {
        const arg = argv[i];
        if (arg === "--target") {
            options.target = requireArgValue(argv, i, arg);
            i += 1;
        } else if (arg === "--preset") {
            options.preset = requireArgValue(argv, i, arg);
            i += 1;
        } else if (arg === "--skills") {
            options.skills = requireArgValue(argv, i, arg)
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean);
            i += 1;
        } else if (arg === "--project-name") {
            options.projectName = requireArgValue(argv, i, arg);
            i += 1;
        } else if (arg === "--project-slug") {
            options.projectSlug = requireArgValue(argv, i, arg);
            i += 1;
        } else if (arg === "--default-branch") {
            options.defaultBranch = requireArgValue(argv, i, arg);
            i += 1;
        } else if (arg === "--workspace-router") options.workspaceRouter = true;
        else if (arg === "--no-agents-md") options.noAgentsMd = true;
        else if (arg === "--with-notes") options.withNotes = true;
        else if (arg === "--with-bug-record") options.withBugRecord = true;
        else if (arg === "--with-ops-template") options.withOpsTemplate = true;
        else if (arg === "--with-github") options.withGithub = true;
        else if (arg === "--with-editorconfig") options.withEditorconfig = true;
        else if (arg === "--with-all-templates") {
            options.withNotes = true;
            options.withBugRecord = true;
            options.withOpsTemplate = true;
            options.withGithub = true;
            options.withEditorconfig = true;
        } else if (arg === "--dry-run") options.dryRun = true;
        else if (arg === "--force") options.force = true;
        else if (arg === "--list") listAvailable();
        else if (arg === "--help" || arg === "-h") usage(0);
        else {
            console.error(`未知参数：${arg}`);
            usage(2);
        }
    }
    return options;
}

function resolveSkills(options) {
    let selected;
    if (options.skills) {
        selected = [...new Set(options.skills)];
    } else {
        const preset = presetsConfig.presets[options.preset];
        if (!preset) {
            console.error(`未知预设：${options.preset}（可用：${Object.keys(presetsConfig.presets).join(", ")}）`);
            process.exit(2);
        }
        selected = [...preset.skills];
    }

    for (const skill of selected) {
        if (!existsSync(join(skillsRoot, skill, "SKILL.md"))) {
            console.error(`Skill 不存在：${skill}`);
            process.exit(2);
        }
    }
    return selected;
}

function buildSkillRoutesMarkdown(selectedSkills, opsSlug) {
    const lines = [];
    for (const skill of selectedSkills) {
        const meta = SKILL_ROUTE_LABELS[skill];
        if (meta) {
            lines.push(`- **${meta.task}**：先读 [${skill}](${meta.path})`);
        } else {
            lines.push(`- **${skill}**：先读 [${skill}](.agents/skills/${skill}/SKILL.md)`);
        }
    }
    if (opsSlug) {
        lines.push(
            `- **部署、发版、日志排查与远端运维**：先读 [${opsSlug}-ops](.agents/skills/${opsSlug}-ops/SKILL.md)`,
        );
    }
    return lines.join("\n");
}

function buildVerificationTable(selectedSkills) {
    const rows = [
        "| 改动类型 | 最小验证命令 |",
        "| :--- | :--- |",
    ];
    if (selectedSkills.includes("agent-notes")) {
        rows.push("| 决策笔记（`.agents/notes`） | `node .agents/skills/agent-notes/scripts/verify-agent-notes.mjs` |");
    }
    if (selectedSkills.includes("project-docs")) {
        rows.push("| 文档与链接（`docs`、`.agents`） | `node .agents/skills/project-docs/scripts/check-docs-links.mjs` |");
    }
    if (selectedSkills.includes("stable-tests")) {
        rows.push("| 测试代码稳定性静态扫描 | `node .agents/skills/stable-tests/scripts/verify-test-stability.mjs` |");
    }
    rows.push("| 业务代码与测试 | `<!-- 替换为本项目实际构建与测试命令 -->` |");
    return rows.join("\n");
}

function renderPlaceholders(content, vars) {
    let rendered = content;
    for (const [key, value] of Object.entries(vars)) {
        rendered = rendered.replaceAll(`{{${key}}}`, () => value);
    }
    return rendered;
}

function main() {
    const options = parseArgs(process.argv.slice(2));
    if (!options.target) {
        console.error("缺少必填参数：--target <目标项目目录>");
        usage(2);
    }

    const targetRoot = resolve(options.target);
    const projectName = options.projectName || basename(targetRoot);
    const projectSlug = options.projectSlug ? toSlug(options.projectSlug) : toSlug(projectName);
    const selectedSkills = resolveSkills(options);

    const vars = {
        PROJECT_NAME: projectName,
        PROJECT_SLUG: projectSlug,
        DEFAULT_BRANCH: options.defaultBranch,
        SKILL_ROUTES: buildSkillRoutesMarkdown(
            selectedSkills,
            options.withOpsTemplate ? projectSlug : null,
        ),
    };

    const stats = { created: 0, overwritten: 0, skipped: 0 };

    function emitFile(destPath, writeAction) {
        const rel = relative(targetRoot, destPath).replaceAll("\\", "/");
        const exists = existsSync(destPath);
        if (exists && !options.force) {
            stats.skipped += 1;
            console.log(`  [skip]  ${rel}（已存在）`);
            return;
        }
        const tag = exists ? "update" : "create";
        if (exists) stats.overwritten += 1;
        else stats.created += 1;
        console.log(`  [${tag}] ${rel}`);
        if (!options.dryRun) {
            mkdirSync(dirname(destPath), { recursive: true });
            writeAction();
        }
    }

    function copyFileItem(srcPath, destPath, applyTemplates = false) {
        emitFile(destPath, () => {
            if (applyTemplates && TEXT_EXTENSIONS.has(extname(srcPath).toLowerCase())) {
                const content = renderPlaceholders(readFileSync(srcPath, "utf8"), vars);
                writeFileSync(destPath, content, "utf8");
            } else {
                copyFileSync(srcPath, destPath);
            }
        });
    }

    function copyDirectory(srcDir, destDir, applyTemplates = false, filterFn = null) {
        for (const entry of readdirSync(srcDir, { withFileTypes: true })) {
            const srcPath = join(srcDir, entry.name);
            const destPath = join(destDir, entry.name);
            if (filterFn && !filterFn(srcPath, entry)) continue;
            if (entry.isDirectory()) {
                copyDirectory(srcPath, destPath, applyTemplates, filterFn);
            } else if (entry.isFile()) {
                copyFileItem(srcPath, destPath, applyTemplates);
            }
        }
    }

    console.log(
        `${options.dryRun ? "[DRY-RUN] " : ""}正在初始化 ${projectName} → ${targetRoot}`,
    );
    console.log(`选定 Skill (${selectedSkills.length}): ${selectedSkills.join(", ")}\n`);

    // 1. 安装选定 Skills
    for (const skill of selectedSkills) {
        copyDirectory(
            join(skillsRoot, skill),
            join(targetRoot, ".agents", "skills", skill),
            false,
        );
    }

    // 2. 安装 AGENTS.md 与 CLAUDE.md
    if (!options.noAgentsMd) {
        const agentsTemplateName = options.workspaceRouter
            ? "AGENTS.workspace-router.md"
            : "AGENTS.single-repo.md";
        const agentsDest = join(targetRoot, "AGENTS.md");
        emitFile(agentsDest, () => {
            let content = renderPlaceholders(
                readFileSync(join(templatesRoot, agentsTemplateName), "utf8"),
                vars,
            );
            if (!options.workspaceRouter) {
                content = content.replace(
                    /\| 改动类型 \| 最小验证命令 \|[\s\S]*$/,
                    () => `${buildVerificationTable(selectedSkills)}\n`,
                );
            }
            writeFileSync(agentsDest, content, "utf8");
        });
        copyFileItem(join(templatesRoot, "CLAUDE.md"), join(targetRoot, "CLAUDE.md"), false);
    }

    // 3. 可选：.agents/notes/ 骨架
    if (options.withNotes) {
        copyDirectory(
            join(templatesRoot, "notes-skeleton"),
            join(targetRoot, ".agents", "notes"),
            true,
        );
    }

    // 4. 可选：docs/bug-records/ 守卫骨架
    if (options.withBugRecord) {
        copyFileItem(
            join(templatesRoot, "bug-record-skeleton", "AGENTS.md"),
            join(targetRoot, "docs", "bug-records", "AGENTS.md"),
            true,
        );
        emitFile(join(targetRoot, "docs", "bug-records", "assets", ".gitkeep"), () => {
            writeFileSync(join(targetRoot, "docs", "bug-records", "assets", ".gitkeep"), "", "utf8");
        });
    }

    // 5. 可选：脱敏运维 Skill 模板
    if (options.withOpsTemplate) {
        const opsDestDir = join(targetRoot, ".agents", "skills", `${projectSlug}-ops`);
        copyFileItem(
            join(templatesRoot, "ops-runbook", "SKILL.template.md"),
            join(opsDestDir, "SKILL.md"),
            true,
        );
        copyFileItem(
            join(templatesRoot, "ops-runbook", "references", "deployment-and-ops.template.md"),
            join(opsDestDir, "references", "deployment-and-ops.md"),
            true,
        );
    }

    // 6. 可选：.github/ 治理模板包（按实际安装的 Skill 自动过滤对应工作流）
    if (options.withGithub) {
        copyDirectory(
            join(templatesRoot, "github"),
            join(targetRoot, ".github"),
            true,
            (_srcPath, entry) => {
                if (
                    (entry.name === "verify-agent-notes.yml" ||
                        entry.name === "deploy-agent-notes-board.yml") &&
                    !selectedSkills.includes("agent-notes")
                ) {
                    return false;
                }
                if (entry.name === "verify-docs.yml" && !selectedSkills.includes("project-docs")) {
                    return false;
                }
                return true;
            },
        );
    }

    // 7. 可选：.editorconfig 与 SECURITY.md
    if (options.withEditorconfig) {
        copyFileItem(join(templatesRoot, ".editorconfig"), join(targetRoot, ".editorconfig"), false);
        copyFileItem(join(templatesRoot, "SECURITY.md"), join(targetRoot, "SECURITY.md"), true);
    }

    console.log(
        `\n完成：新增 ${stats.created} 个，更新 ${stats.overwritten} 个，跳过 ${stats.skipped} 个${options.dryRun ? "（未写入磁盘）" : ""}。`,
    );
}

main();
