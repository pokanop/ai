<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="src/assets/logo-dark.svg">
  <img src="src/assets/logo-light.svg" alt="AI Prompts &amp; Skills" width="144" height="144">
</picture>

# AI Prompts & Skills

**The Ultimate Foundation for AI-Powered Creativity**

*A curated collection of expertly crafted prompts and agent skills for every AI use case*

[![skills.sh](https://skills.sh/b/pokanop/ai)](https://skills.sh/pokanop/ai)
[![License](https://img.shields.io/badge/License-MIT-purple.svg)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)
[![AI Prompts](https://img.shields.io/badge/AI-Prompts-blue.svg)](prompts/)
[![Skills](https://img.shields.io/badge/Agent-Skills-green.svg)](skills/)

</div>

---

## Why This Repository?

In the rapidly evolving world of AI, **the right prompt can unlock extraordinary results**. This repository serves as your definitive resource for:

- **High-quality prompts** tested across multiple AI platforms
- **Agent Skills** following the [Agent Skills specification](https://agentskills.io) and discoverable via [skills.sh](https://skills.sh) — install with `npx skills add pokanop/ai` or as a [Claude Code plugin](skills/README.md)
- **Best practices** distilled from real-world usage
- **Foundation patterns** applicable to any AI use case

Whether you're generating stunning visuals, crafting compelling videos, synthesizing audio, or building intelligent agents — this is your toolkit.

### Why this suite

Plenty of collections offer prompts or agent skills. This one is built on three commitments that most don't make:

- **Artifact-driven.** Every lifecycle skill emits real, reviewable filesystem artifacts in `plans/` — PRDs, designs, ADRs, task lists, decision logs, retros. The work leaves a paper trail you can read, diff, and audit, not just a chat transcript.
- **Auditable.** Deterministic plan validation (`plan-validate.py`, `plan-metrics.py`) checks task lists mechanically instead of by eye, shared [verification gates](https://github.com/pokanop/ai/blob/main/skills/_shared/references/verification-gates.md) require evidence before any completion claim, and an eval harness plus CI checks keep the skills themselves honest.
- **Multimodal.** The SDLC skills live alongside curated image, video, audio, and text prompt libraries — one repository, one docs site, covering both how agents build software and how they generate media.

---

## What's Inside

| Library | What you get | Platforms |
|---------|--------------|----------|
| **[Image prompts](prompts/images/)** | Style packs from cinematic headshots to ukiyo-e woodblock — every style shown with the image it produced | Nano Banana 2 · ChatGPT · Midjourney · Stable Diffusion |
| **[Video prompts](prompts/videos/)** | Shot-by-shot prompts with camera moves, timing and native audio cues, each with a generated clip | Veo 3.1 · Sora 2 · Runway · Kling · Pika |
| **[Audio prompts](prompts/audio/)** | Songs, scores, voiceover, character voices and sound effects, each with a recording | Suno · Udio · ElevenLabs |
| **[Text prompts](prompts/text/)** | System prompts, creative writing, technical documentation, marketing copy, research and summarisation templates, plus a prompt-engineering guide | Claude · ChatGPT · Gemini · open models |
| **[Agent skills](skills/)** | A software-delivery workflow for coding agents — idea to PRD, design, tasks, code, review and release — that leaves reviewable files behind | Claude Code · Codex · Cursor · Devin |

Every prompt uses `[PLACEHOLDERS]` you swap for your own subject, and each library's README opens with a platform guide explaining how the same prompt adapts to each model.

---

## Agentic Skills

Skills in this repository follow the **[Agent Skills Specification](https://agentskills.io/specification)** — an open format for giving AI agents new capabilities and expertise. Skills are discoverable and installable via the [skills.sh](https://skills.sh) registry.

### What are Agent Skills?

Agent Skills are folders containing instructions, scripts, and resources that agents can discover and use to perform tasks more accurately and efficiently. Each skill is a self-contained directory with a `SKILL.md` file.

### Available Skills

| Skill | Description |
|-------|-------------|
| [`code-review`](skills/code-review/) | Structured code review process with actionable feedback |
| [`debug-and-fix`](skills/debug-and-fix/) | Systematic debugging and root-cause analysis |
| [`dependency-upgrade`](skills/dependency-upgrade/) | Safe, staged dependency and major-version upgrades |
| [`design-to-tasks`](skills/design-to-tasks/) | Break a design (or PRD) into actionable engineering tasks |
| [`idea-to-prd`](skills/idea-to-prd/) | Create a Product Requirements Document from a feature idea |
| [`incident-postmortem`](skills/incident-postmortem/) | Blameless incident postmortem with routed action items |
| [`next-step`](skills/next-step/) | Report plan status and route to the right skill |
| [`performance-review`](skills/performance-review/) | Measurement-driven whole-system performance sweep |
| [`plan-retrospective`](skills/plan-retrospective/) | Reflect on completed work and capture learnings |
| [`prd-to-design`](skills/prd-to-design/) | Turn a PRD into a technical design and ADRs |
| [`refactor`](skills/refactor/) | Restructure code safely without changing behavior |
| [`release-checklist`](skills/release-checklist/) | Pre-release verification and deployment checklist |
| [`security-review`](skills/security-review/) | Lightweight threat model and security posture sweep |
| [`setup-pokanop-skills`](skills/setup-pokanop-skills/) | One-time repo onboarding for the skill suite |
| [`tasks-to-code`](skills/tasks-to-code/) | Implement engineering tasks from a task list |
| [`ui-design-audit`](skills/ui-design-audit/) | Audit UI components for design consistency |
| [`write-tests`](skills/write-tests/) | Add or backfill test coverage without changing behavior |

See the [Skills README](skills/README.md) for complete documentation, recommended order of operations, and workflow details.

### Skill Directory Structure

Each skill lives in its own directory inside `skills/`:

```
skills/
└── skill-name/
    ├── SKILL.md           # Required: main instructions + frontmatter
    ├── scripts/           # Optional: executable helper scripts
    ├── references/        # Optional: additional documentation
    └── assets/            # Optional: static resources
```

### SKILL.md Format

Every `SKILL.md` must include YAML frontmatter with at minimum `name` and `description`:

```yaml
---
name: skill-name
description: >
  What this skill does and when to use it. Include specific keywords
  that help agents identify when the skill is relevant.
license: MIT
metadata:
  author: pokanop
  version: "1.0"
---

# Skill Instructions

Detailed instructions and guidance for the agent...
```

#### Frontmatter Fields

| Field | Required | Description |
|-------|----------|-------------|
| `name` | ✅ Yes | Lowercase alphanumeric + hyphens only. Must match the directory name. |
| `description` | ✅ Yes | What the skill does and when to use it (1–1024 chars). |
| `license` | No | License name or reference (e.g. `MIT`, `Apache-2.0`). |
| `compatibility` | No | Environment requirements, target agent products, or required tools. |
| `metadata` | No | A map of arbitrary string keys/values (e.g. `author`, `version`). |
| `allowed-tools` | No | List of tools the skill is permitted to use. |

> **`name` rules:** 1–64 characters, lowercase `a-z` and `-` only, must not start or end with `-`, no consecutive `--`. Must match the parent directory name exactly.

### Adding a Skill

1. Create a directory in `skills/` using lowercase letters and hyphens (e.g. `skills/my-skill/`)
2. Add a `SKILL.md` with valid frontmatter and instructions
3. Optionally include `scripts/`, `references/`, or `assets/` subdirectories

**Install any skill from this repo via the CLI:**

```bash
npx skills add pokanop/ai
```

Supported by: Claude Code, Codex, Cursor, Devin, and [70+ other agents](https://github.com/vercel-labs/skills#supported-agents).

See the [Agent Skills Specification](https://agentskills.io/specification) for the complete format reference.

---

## Repository Structure

```
ai/
├── prompts/
│   ├── images/            # Image prompt styles — one markdown file per style, plus a README
│   ├── videos/            # Video prompt styles
│   ├── audio/             # Audio prompt styles
│   └── text/              # Text prompt templates
├── skills/                # Agent skills (agentskills.io format) — one directory per skill
│   ├── skill-name/        # SKILL.md, plus optional scripts/, references/ and assets/
│   ├── _shared/           # Conventions, verification gates and plan scripts used by every skill
│   └── index.json         # Machine-readable catalog generated from each SKILL.md
├── examples/              # Worked examples: the skills applied end to end, with the artifacts they produce
├── evals/                 # Scenarios and a runner that grade skill outputs
├── assets/                # Sample images, poster frames and audio/video clips shown on the site
├── scripts/               # Docs generator, skills validator, link and image checks
├── src/                   # Astro/Starlight docs site (components, styles, logo)
├── public/                # Favicons for the docs site
├── CONTRIBUTING.md
├── LICENSE
└── README.md
```

---

## Quick Start

### Using Prompts

```bash
# Clone the repository
git clone https://github.com/pokanop/ai.git

# Navigate to a prompt library (images, videos, audio or text)
cd ai/prompts/images
```

### Installing Skills

Install all skills in this repository directly into your project:

```bash
npx skills add pokanop/ai
```

Or browse and install individual skills from the [skills.sh leaderboard](https://skills.sh).

---

## The Possibilities

This repository is designed to be the **foundation for all AI use cases**:

### For Creators
- Generate consistent brand imagery
- Create video content at scale
- Produce original music and soundtracks
- Write engaging content effortlessly

### For Developers
- Build intelligent agents with specialized skills
- Automate repetitive coding tasks
- Create AI-powered workflows
- Integrate prompts into applications

### For Businesses
- Standardize AI interactions across teams
- Maintain brand voice consistency
- Scale content production
- Reduce AI iteration time

### For Researchers
- Study prompt engineering patterns
- Benchmark AI model performance
- Contribute to collective knowledge
- Share reproducible experiments

---

## Prompt Engineering Best Practices

### Structure of a Great Prompt

```
[CONTEXT] - Who/what is involved
[TASK] - What needs to be done
[CONSTRAINTS] - Limitations and requirements
[STYLE] - Tone, format, aesthetic
[EXAMPLES] - Reference outputs (optional)
```

### Tips by Category

| Category | Key Tips |
|----------|----------|
| **Images** | Be specific about style, lighting, composition |
| **Videos** | Describe motion, transitions, timing |
| **Audio** | Specify mood, tempo, instruments |
| **Text** | Define audience, tone, length |
| **Agents** | Set clear goals, constraints, success criteria |

---

## Contributing

We welcome contributions! Here's how to help:

1. **Add prompts** - Share your best-performing prompts
2. **Create skills** - Build reusable agent capabilities following the [specification](https://agentskills.io/specification)
3. **Improve docs** - Enhance explanations and examples
4. **Report issues** - Found something that doesn't work? Let us know

See [CONTRIBUTING.md](CONTRIBUTING.md) for detailed guidelines.

---

## Roadmap

- [ ] Interactive prompt playground
- [ ] Prompt effectiveness ratings
- [ ] Multi-language support
- [ ] AI model compatibility matrix
- [ ] Community prompt sharing
- [ ] Video tutorials

---

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

---

<div align="center">

## Connect & Contribute

Made with care for the AI community

**Star this repo if you find it useful!**

[Report Bug](https://github.com/pokanop/ai/issues) · [Request Feature](https://github.com/pokanop/ai/issues) · [Join Discussion](https://github.com/pokanop/ai/discussions)

*Building the future of AI, one prompt at a time*

</div>

---

## ☕ Support This Project

If this project helped you, consider supporting its development:

<a href="https://github.com/sponsors/pokanop" target="_blank"><img src="https://img.shields.io/badge/GitHub%20Sponsors-ea4aaa?style=for-the-badge&logo=github" alt="GitHub Sponsors" height="28"></a>
<a href="https://ko-fi.com/pokanop" target="_blank"><img src="https://img.shields.io/badge/Ko--fi-Support%20Me-FF5E5B?style=for-the-badge&logo=ko-fi&logoColor=white" alt="Ko-fi" height="28"></a>
<a href="https://www.buymeacoffee.com/pokanopapps" target="_blank"><img src="https://img.shields.io/badge/Buy%20Me%20a%20Coffee-FFDD00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black" alt="Buy Me a Coffee" height="28"></a>
