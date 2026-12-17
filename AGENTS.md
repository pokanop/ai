# AGENTS.md

Guidance for AI coding agents working in this repo. Human-facing docs live in `README.md`, `CONTRIBUTING.md`, and `skills/README.md`.

## What this repo is

Two things coexist here:

1. **Content** — curated prompt libraries (`prompts/`) and agent skills (`skills/`). These are the product.
2. **A Starlight docs site** that renders that content, deployed to GitHub Pages at `https://pokanop.github.io/ai/`.

The content is the source of truth. The site is generated from it.

## Use Bun, not npm/node/pnpm

Enforced by `.cursor/rules/use-bun-instead-of-node-vite-npm-pnpm.mdc`. CI also uses Bun.

- `bun install` (not `npm install`) — `bun.lock` is the lockfile
- `bun run dev` / `bun run build` / `bun run sync` / `bun run preview`
- `bunx <pkg>` instead of `npx`

There is no `package-lock.json`, no `npm` scripts beyond what's in `package.json`.

Node.js is still required at build time: the `astro` CLI runs under Node, and Astro 7 refuses to start on anything older than **22.23.4** (CI uses Node 24). `bun run sync`, `bun run validate`, and `bun run test` need only Bun.

## Build pipeline and generated paths (read this before editing)

`scripts/sync-docs.mjs` transforms source `.md` files into `.mdx` pages that Starlight then builds. `bun run dev` and `bun run build` both invoke it first.

**Do not edit these paths — they are wiped on every build:**

- `src/content/docs/` — generated MDX (gitignored)
- `public/assets/` — copied from `/assets/` (gitignored)
- `dist/` — Astro build output (gitignored)

**Source of truth for site content:**

| Site page | Source file |
|---|---|
| Homepage (`/ai/`) | Hero + library index built by `generateHomeMdx` in `sync-docs.mjs` (counts come from the files on disk), followed by `README.md` prose |
| Contributing | `CONTRIBUTING.md` |
| Platform Guide | `## Platform Guide` section of `prompts/images/README.md` |
| Image prompt style page | `prompts/images/styles/<slug>.md` |
| Skills index | `skills/README.md` |
| Individual skill page | `skills/<name>/SKILL.md` |

After changing any source `.md`, run `bun run sync` to regenerate, or just `bun run dev`.

Spell em dashes as ` — ` in Markdown prose (as the skill docs do). The site renders Markdown with Sätteri, whose smart punctuation turns a spaced ` -- ` into an en dash; ` --` inside code spans and fences is left alone.

## Site design

The look of the site lives in three places — change it there, not in generated MDX:

- `src/styles/custom.css` — the theme: colour tokens for dark and light, type scale, and overrides for Starlight's chrome (sidebar, table of contents, tabs, tables, asides). Starlight's own CSS is in cascade layers, so rules here win without `!important`.
- `src/components/` — the page furniture `sync-docs.mjs` emits: `StyleHero` (sample image/video/audio, description, best-for, the sample's prompt), `PromptBlock` (one copyable prompt), `Gallery` + `GalleryCard` (index and related-style grids), `SkillHeader` (install command and trigger phrases), `Hero` + `LibraryIndex` (homepage), `CopyButton` (shared).
- `astro.config.mjs` — fonts (self-hosted via `@fontsource-variable/*`, listed in `customCss`), code-block theme (`expressiveCode`), and the `Hero` component override.

Conventions: use the tokens (`--sl-color-*`, `--line`, `--surface`, `--mark`, `--font-display`) rather than literal colours so both themes stay in step; `--mark` (vermilion) is reserved for `[PLACEHOLDER]` slots and featured markers; verify changes in both themes and at phone width. Source `.md` headings may keep their leading emoji for GitHub — `tidyHeadings` in `sync-docs.mjs` strips them for the site.

## Adding a new image-prompt style (non-obvious)

A new `prompts/images/styles/<slug>.md` file alone is **not enough**. You must also:

1. Add `<slug>` to a category array in `IMAGE_CATEGORIES` in `scripts/sync-docs.mjs`. Files not listed there land in `uncategorized/` and aren't routed.
2. If creating a new category, add a matching sidebar entry in `astro.config.mjs` (look for `autogenerate: { directory: 'prompts/images/styles/<category>' }`).
3. Follow the existing `.md` structure — `parseImagePrompt` in `sync-docs.mjs` relies on specific markers: `# Title`, `**Best for:**`, a hero `![alt](path)`, a `> **Sample prompt...** ... ```text``` block, `## Prompt Variations` with `### Platform` subsections, `**Variation N — Name** _(Use Case)_` blocks, `## 🔄` for img2img, `## 💡 Tips`, and `**Pairs well with:**` for related styles. Breaking this structure silently drops content from the generated page.

## Internal links must use the `/ai/` base path

The site is served from `/ai` (see `astro.config.mjs` `base: '/ai'`). `sync-docs.mjs` rewrites many links automatically, but when authoring new content use absolute `/ai/...` paths for anything you want to land in the generated site (e.g. `/ai/prompts/images/styles/<cat>/<slug>/`, `/ai/skills/docs/<name>/`).

Two guards back this up, both in `scripts/link-guard.mjs`. `bun run sync` fails on any generated link that is not external, an anchor, a `/ai/` path, or on the short allowlist of relative forms known to resolve (today `../<skill>/` from a skill page) — the source tree is not published, so `](LICENSE)` or `](.github/)` left as written would 404. `bun run build` then runs `check-dist-links.mjs` after `astro build`, which resolves every local `href`/`src` in `dist/` against the built files and fails on any that leads nowhere. When one fires, point the link at a `/ai/` path or an absolute URL, or add a rewrite rule (`escapeForMdx` in `sanitize.mjs`, `rewriteReferenceLinks` / `rewriteExampleLinks` in `sync-docs.mjs`).

## Skills: spec compliance matters

Every skill in `skills/<name>/` must have a `SKILL.md` with YAML frontmatter where:

- `name` is lowercase `a-z0-9-`, 1–64 chars, no leading/trailing/consecutive hyphens
- `name` **exactly matches** the directory name (the sync script and the agentskills.io spec both depend on this)
- `description` is 1–1024 chars and includes trigger keywords (skills are discovered by keyword matching on description)

See `skills/README.md` for the catalog and the chained workflow (`idea-to-prd → prd-to-design → design-to-tasks → tasks-to-code ⇄ code-review → release-checklist → plan-retrospective`, plus the audit skills and `next-step` router). The canonical lifecycle/routing definition lives in `skills/_shared/references/conventions.md`.

## Quality gates

No `lint`, `typecheck`, or `format` scripts exist — don't fabricate them. The only meaningful verification commands are:

- `bun run test` — `bun:test` unit tests for the escaping helpers in `scripts/sanitize.mjs` and the link guards in `scripts/link-guard.mjs` (the only tests in the repo; runs in CI)
- `bun run sync` — regenerates the MDX and fails if any link in it would not resolve on the published site (install-free, so CI runs it on every PR)
- `bun run build` — full sync + Astro build + `check-dist-links.mjs`, which resolves every local link in `dist/`; fails on bad MDX, broken frontmatter, missing content, or a dead link
- `python3 scripts/verify-placeholders.py` — flags image paths referenced in `.md` files that don't exist on disk
- `python3 scripts/resize-image.py -i <path>` — normalizes image heights (400px landscape / 500px portrait); requires Pillow

**Comparing two builds** (e.g. to prove a dependency bump is output-neutral): `dist/pagefind/index/*.pf_index`, `dist/pagefind/*.pf_meta` and `dist/pagefind/pagefind-entry.json` change on every build of the same commit, so exclude them:

```sh
diff -rq a/dist b/dist --exclude='*.pf_index' --exclude='*.pf_meta' --exclude='pagefind-entry.json'
```

Pagefind numbers pages in directory-walk order and bakes those numbers into the chunk files, so the chunks' content-hashed names differ per build even from identical HTML. Pagefind 1.5.2 has no flag for this (the upstream fix, [Pagefind/pagefind#1441](https://github.com/Pagefind/pagefind/pull/1441), is still an open PR). Everything the command above still compares must match — including `dist/pagefind/fragment/`, the per-page search content, which is byte-identical for identical HTML — and so must the chunk count (`ls dist/pagefind/index | wc -l`; 17 today).

TypeScript is `astro/tsconfigs/strict` but there's no standalone typecheck script; errors surface only during `bun run build`.

## Deployment

`.github/workflows/deploy.yml` runs `bun run build` on push to `main` and publishes `dist/` to GitHub Pages. No preview deploys, no staging. Keep `main` shippable.

## Don't

- Don't commit `node_modules/`, `dist/`, `.astro/`, `src/content/docs/`, `public/assets/` — all gitignored intentionally. `bun.lock` IS committed — keep it in sync by committing it after any dependency change.
- Don't edit generated `.mdx` under `src/content/docs/` — edit the source `.md` and re-run sync.
- Don't add a new prompts type without also wiring it in `sync-docs.mjs` (the `videos`/`audio`/`text` branches show how) and the `astro.config.mjs` sidebar.
