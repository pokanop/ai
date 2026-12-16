// sync-docs.mjs - Documentation Site Generator
//
// Transforms raw .md source files into rich .mdx pages for Starlight.
// Run before `astro dev` or `astro build` via package.json scripts.
//
// Content type detection is path-based:
//   prompts/images/styles/*.md  -> image prompt parser
//   prompts/videos/styles/*.md  -> generic prompt style page
//   prompts/audio/styles/*.md   -> generic prompt style page
//   prompts/text/styles/*.md    -> generic prompt style page
//   skills/[name]/SKILL.md      -> skill wrapper generator
//   README.md                   -> homepage (hero + library index + README prose)
//   CONTRIBUTING.md             -> static page

import { readFileSync, writeFileSync, mkdirSync, cpSync, existsSync, readdirSync, statSync, rmSync } from 'fs';
import { join, dirname, basename, relative, resolve } from 'path';
import { buildSkillsIndex, serializeIndex, INDEX_PATH, INDEX_REL } from './skills-index.mjs';

const ROOT = resolve(dirname(new URL(import.meta.url).pathname), '..');
const DOCS_OUT = join(ROOT, 'src', 'content', 'docs');
const PUBLIC_ASSETS = join(ROOT, 'public', 'assets');
const ASSETS_SRC = join(ROOT, 'assets');

// ─── Category mapping for image prompt styles ────────────────────────────
// Maps style filenames to their sidebar category subdirectory
const IMAGE_CATEGORIES = {
  'professional': [
    'cinematic-headshots',
    'professional-headshots',
    'modern-avatars',
  ],
  'toy-miniature': [
    'lego-photography',
    'minecraft-voxel',
    '3d-isometric-resin-sculptures',
    'landmark-dioramas',
    'miniature-people',
    'collectible-figurines',
    'fridge-magnet-knolling',
    'movie-diorama-cube',
  ],
  'animation-comics': [
    'pixar-3d-animation',
    'superhero-comic-book',
    'cell-shaded-art',
    'the-simpsons',
    'studio-ghibli-anime',
  ],
  'craft-materials': [
    'yarn-amigurumi',
    'paper-cutout-kirigami',
    'claymation-stop-motion',
    'embroidered-cross-stitch',
    'wooden-marquetry',
    'frosted-glass-ice-sculpture',
    'cloud-smoke-sculpture',
  ],
  'design-graphic': [
    'minimalist-notion-style',
    'art-deco-illustration',
    'wes-anderson-symmetry',
    'brutalist-architecture',
    'vinyl-album-cover',
    'concert-poster',
    'glass-embossed-3d',
    'exploded-product-view',
    'brand-concept-renders',
  ],
  'retro-digital': [
    'pixelated-16-bit',
    'isometric-pixel-city',
    'cyberpunk-noir',
    'steampunk-contraptions',
    'glitch-art',
    'vaporwave-synthwave',
  ],
  'historical-cultural': [
    'art-nouveau-mucha',
    'byzantine-mosaic',
    'soviet-constructivist',
    'illuminated-manuscript',
    'ukiyo-e-woodblock',
    'dia-de-los-muertos',
    'aboriginal-dot-painting',
    'persian-miniature',
    'kente-ankara-portraits',
  ],
  'fine-art-surreal': [
    'double-exposure',
    'stained-glass-windows',
    'impossible-architecture-escher',
    'food-art-portraiture',
    'bioluminescent-underwater',
  ],
  'traditional-art': [
    'pencil-sketch',
    'watercolor-painting',
    'oil-painting-impasto',
    'charcoal-drawing',
    'colored-pencil',
    'soft-pastel',
  ],
  'photography': [
    'cinematic-macro-photography',
    'long-exposure-light-painting',
    'cyanotype-sun-print',
    'tilt-shift-miniature',
    'daguerreotype-tintype',
    'infrared-thermal',
    'x-ray-imaging',
    'frosted-silhouette',
  ],
  'scientific-technical': [
    'botanical-illustration',
    'blueprint-technical-drawing',
    'electron-microscope',
  ],
  'speculative-futurism': [
    'holographic-ui-sci-fi',
    'solarpunk',
    'retrofuturism-raygun-gothic',
  ],
};

// ─── Sidebar ordering for video/audio/text prompt styles ────────────────
// Matches the numbered index tables in each prompts/<type>/README.md.
// Files not listed here still render, sorted after the ordered ones.
const TYPE_STYLE_ORDER = {
  videos: [
    'cinematic-sequence',
    'product-showcase',
    'social-ugc-clip',
    'animation-stylized',
    'drone-establishing-shot',
    'dialogue-scene',
    'action-chase',
    'nature-wildlife',
    'timelapse-hyperlapse',
    'brand-commercial',
  ],
  audio: [
    'pop-anthem',
    'electronic-dance',
    'cinematic-score',
    'lofi-ambient',
    'narration-voiceover',
    'character-dialogue-voice',
    'podcast-jingle',
    'sound-effects',
  ],
  text: [
    'prompt-engineering-guide',
    'system-prompts',
    'creative-writing',
    'technical-documentation',
    'marketing-copy',
    'research-synthesis',
    'summarization-transformation',
  ],
};

// Invert: filename -> category
const STYLE_TO_CATEGORY = {};
for (const [cat, files] of Object.entries(IMAGE_CATEGORIES)) {
  for (const f of files) {
    STYLE_TO_CATEGORY[f] = cat;
  }
}

// ─── Utilities ────────────────────────────────────────────────────────────

function ensureDir(dir) {
  mkdirSync(dir, { recursive: true });
}

function findFiles(dir, pattern) {
  const results = [];
  if (!existsSync(dir)) return results;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...findFiles(fullPath, pattern));
    } else if (pattern.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results;
}

function escapeForJsx(str) {
  return str
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '&quot;')
    .replace(/`/g, '\\`')
    .replace(/\$/g, '\\$')
    .replace(/\{/g, '&lbrace;')
    .replace(/\}/g, '&rbrace;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeForMdx(content) {
  let fixed = content;
  // Self-close <br> tags
  fixed = fixed.replace(/<br\s*>/gi, '<br />');
  // Self-close <img> tags that aren't already
  fixed = fixed.replace(/<img([^>]*[^/])>/gi, '<img$1 />');
  // Fix relative asset paths in HTML src attributes: src="assets/..." -> src="/ai/assets/..."
  fixed = fixed.replace(/src="assets\//g, 'src="/ai/assets/');
  // Fix relative asset paths in markdown images: (assets/...) -> (/ai/assets/...)
  fixed = fixed.replace(/\]\(assets\//g, '](/ai/assets/');
  // Fix relative asset paths with ../ traversal
  fixed = fixed.replace(/\]\(\.\.\/\.\.\/\.\.\/assets\//g, '](/ai/assets/');
  // Rewrite internal skill links: (skills/skill-name/) -> (/ai/skills/docs/skill-name/)
  fixed = fixed.replace(/\]\(skills\/([a-z0-9-]+)\/\)/g, '](/ai/skills/docs/$1/)');
  // Rewrite prompts/images/README.md -> /ai/prompts/images/
  fixed = fixed.replace(/\]\(prompts\/images\/README\.md\)/g, '](/ai/prompts/images/)');
  // Rewrite prompts/type/ links -> /ai/prompts/type/
  fixed = fixed.replace(/\]\(prompts\/(videos|audio|text)\/\)/g, '](/ai/prompts/$1/)');
  // Rewrite CONTRIBUTING.md -> /ai/contributing/
  fixed = fixed.replace(/\]\(CONTRIBUTING\.md\)/g, '](/ai/contributing/)');
  // Rewrite skills/README.md -> /ai/skills/
  fixed = fixed.replace(/\]\(skills\/README\.md\)/g, '](/ai/skills/)');
  return fixed;
}

// Reference docs are published one page per file at
//   /ai/skills/docs/<skill>/references/<file>/
// and the shared conventions under skills/_shared/references/ are published at
//   /ai/skills/docs/_shared/references/<file>/
// Several relative-link forms point at them in skill docs and must be rewritten,
// or they 404 on the live site (only SKILL.md and these generated reference
// pages exist there — the raw references/*.md sources are never published):
//   ](references/<file>.md)                 same-skill   (uses currentSkill)
//   ](../<skill>/references/<file>.md)      cross-skill  (skill named in the path)
//   ](<file>.md)                            sibling      (only inside a references/ file)
//   ](_shared/references/<file>.md)         shared, from index / top-level
//   ](../_shared/references/<file>.md)      shared, from a SKILL.md
//   ](../../_shared/references/<file>.md)   shared, from a references/*.md file
// An optional #fragment is preserved and re-attached after the trailing slash.
function rewriteReferenceLinks(content, currentSkill, { sibling = false } = {}) {
  let out = content;

  // Shared references live at a fixed route regardless of the current skill, so
  // match any depth of leading ../ (index uses none, a SKILL.md one, a
  // references/*.md file two) and rewrite to the absolute path. Run first: the
  // cross-skill rule's [a-z0-9-]+ skill segment already can't match the leading
  // underscore, but consuming these up front keeps the intent unambiguous.
  out = out.replace(
    /\]\((?:\.\.\/)*_shared\/references\/([a-z0-9-]+)\.md(#[^)]*)?\)/g,
    (_m, file, frag) => `](/ai/skills/docs/_shared/references/${file}/${frag || ''})`,
  );

  // Cross-skill: ](../<skill>/references/<file>.md[#frag])
  out = out.replace(
    /\]\(\.\.\/([a-z0-9-]+)\/references\/([a-z0-9-]+)\.md(#[^)]*)?\)/g,
    (_m, skill, file, frag) => `](/ai/skills/docs/${skill}/references/${file}/${frag || ''})`,
  );

  // Same-skill: ](references/<file>.md[#frag])
  out = out.replace(
    /\]\(references\/([a-z0-9-]+)\.md(#[^)]*)?\)/g,
    (_m, file, frag) => `](/ai/skills/docs/${currentSkill}/references/${file}/${frag || ''})`,
  );

  // Sibling references (a references/*.md file linking to one next to it):
  // ](<file>.md[#frag]) with no slashes. Run last so the slashed forms above
  // are already consumed.
  if (sibling) {
    out = out.replace(
      /\]\(([a-z0-9-]+)\.md(#[^)]*)?\)/g,
      (_m, file, frag) => `](/ai/skills/docs/${currentSkill}/references/${file}/${frag || ''})`,
    );
  }

  return out;
}

// MDX (unlike CommonMark) reads a bare `<` as the start of a JSX tag and `{`
// as a JS expression. Reference docs use `<` as a less-than sign in prose and
// tables ("< 200ms", "<2min", "S=<1hr"), which makes the MDX compiler throw.
// Escape those in ordinary text while leaving fenced code blocks and inline
// code spans alone — there `<placeholder>` samples are meant to render verbatim.
// A `<` that begins a real tag (`<br`, `</li>`, `<!-- -->`) is preserved so the
// existing <br>/<img> handling in escapeForMdx still applies.
function hardenMdxText(content) {
  const lines = content.split('\n');
  let inFence = false;
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*(```|~~~)/.test(lines[i])) { inFence = !inFence; continue; }
    if (inFence) continue;
    lines[i] = lines[i]
      .split(/(`[^`]*`)/)                                  // keep inline code spans intact
      .map((seg, idx) => (idx % 2 === 1 ? seg : seg
        .replace(/\{/g, '&#123;')
        .replace(/\}/g, '&#125;')
        .replace(/<(?![A-Za-z/!])/g, '&lt;')))             // escape `<` unless a tag/comment
      .join('');
  }
  return lines.join('\n');
}

// Title-case a kebab slug for use as a fallback page title.
function titleFromSlug(slug) {
  return slug
    .split('-')
    .filter(Boolean)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

// Source docs decorate headings with a leading emoji ("## 💡 Tips", "### 🔵 Nano
// Banana 2"). That reads fine on GitHub but fights the site's typography, so the
// generated pages drop it — outside fenced code — and in-page links that pointed
// at the emoji-prefixed slug ("#-tips") are repointed at the clean one ("#tips").
function tidyHeadings(content) {
  const lines = content.split('\n');
  let inFence = false;
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*(```|~~~)/.test(lines[i])) { inFence = !inFence; continue; }
    if (inFence) continue;
    lines[i] = lines[i]
      .replace(/^(#{1,6})\s+(?:[\p{Extended_Pictographic}\u{FE0F}\u{200D}]+\s*)+/u, '$1 ')
      .replace(/\]\(#-+/g, '](#');
  }
  return lines.join('\n');
}

// Hand-written one-line descriptions from a README index table
// ("| 1 | [Title](styles/<slug>.md) | Description |"), keyed by slug. Gallery
// cards use these instead of truncating the style doc's opening paragraph.
function tableDescriptions(table) {
  const out = {};
  for (const m of table.matchAll(/\]\(styles\/([a-z0-9-]+)\.md\)\s*\|\s*([^|\n]+?)\s*\|/g)) {
    out[m[1]] = m[2];
  }
  return out;
}

// The model named in a "> **Sample prompt used to generate the above image
// (Nano Banana 2):**" line. Greedy, so nested parentheses in the credit survive.
function sampleCreditOf(content) {
  const m = content.match(/>\s*\*\*Sample prompt[^*\n(]*\((.+)\)\s*[:：]\s*\*\*/);
  return m ? m[1].trim() : '';
}

function slugify(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

// ─── Parsers ──────────────────────────────────────────────────────────────

/**
 * Parse an image prompt .md file into structured data
 */
function parseImagePrompt(content, filePath) {
  const lines = content.split('\n');
  const data = {
    title: '',
    description: '',
    bestFor: [],
    heroImage: '',
    heroImageAlt: '',
    samplePrompt: '',
    sampleCredit: '',  // model that produced the hero image, e.g. "Nano Banana 2"
    platforms: {},     // { platformName: [{ title, useCase, prompt, negativePrompt? }] }
    img2img: {},       // { platformName: { prompt, pipeline?, denoising?, negativePrompt?, refinements? } }
    tips: [],
    relatedStyles: [],
  };

  // Extract title from first heading
  const titleMatch = content.match(/^# (.+)$/m);
  if (titleMatch) data.title = titleMatch[1].trim();

  // Extract description (paragraph after the nav link line)
  const descStartIdx = lines.findIndex(l => l.startsWith('[← Back'));
  if (descStartIdx !== -1) {
    let descLines = [];
    for (let i = descStartIdx + 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (line === '') {
        if (descLines.length > 0) break;
        continue;
      }
      if (line.startsWith('**Best for:**') || line.startsWith('![') || line.startsWith('#') || line.startsWith('---')) break;
      descLines.push(line);
    }
    data.description = descLines.join(' ');
  }

  // Extract "Best for" line
  const bestForMatch = content.match(/\*\*Best for:\*\*\s*(.+)/);
  if (bestForMatch) {
    data.bestFor = bestForMatch[1].split('·').map(s => s.trim()).filter(Boolean);
  }

  // Extract hero image
  const imgMatch = content.match(/!\[([^\]]*)\]\(([^)]+)\)/);
  if (imgMatch) {
    data.heroImageAlt = imgMatch[1];
    // Convert relative path to /assets/ path
    const imgName = basename(imgMatch[2]);
    data.heroImage = `/ai/assets/${imgName}`;
  }

  // Extract sample prompt (blockquote with code block after image)
  const sampleMatch = content.match(/>\s*\*\*Sample prompt[^*]*\*\*[^`]*```text\n([\s\S]*?)```/);
  if (sampleMatch) {
    // Clean the blockquote markers
    data.samplePrompt = sampleMatch[1]
      .split('\n')
      .map(l => l.replace(/^>\s*/, '').trim())
      .join('\n')
      .trim();
  }
  data.sampleCredit = sampleCreditOf(content);

  // Extract platform sections and their prompts
  const platformSections = extractPlatformSections(content, '## Prompt Variations', '## 🔄');
  data.platforms = platformSections;

  // Extract img2img sections
  const img2imgSections = extractImg2ImgSections(content);
  data.img2img = img2imgSections;

  // Extract tips
  const tipsSection = extractSection(content, '## 💡 Tips');
  if (tipsSection) {
    // "Pairs well with:" is rendered separately as the Related Styles cards.
    data.tips = extractBulletPoints(tipsSection).filter(t => !t.startsWith('**Pairs well with:**'));
  }

  // Extract related styles from "Pairs well with:" line
  const pairsMatch = content.match(/\*\*Pairs well with:\*\*\s*(.+)/);
  if (pairsMatch) {
    const links = [...pairsMatch[1].matchAll(/\[([^\]]+)\]\(([^)]+)\)/g)];
    data.relatedStyles = links.map(m => ({ name: m[1], slug: basename(m[2], '.md') }));
  }

  return data;
}

function extractPlatformSections(content, startHeading, endHeading) {
  const platforms = {};
  const startIdx = content.indexOf(startHeading);
  if (startIdx === -1) return platforms;

  const endIdx = content.indexOf(endHeading, startIdx);
  const section = endIdx !== -1
    ? content.substring(startIdx, endIdx)
    : content.substring(startIdx);

  // Split by H3 headings (### Platform Name)
  const platformRegex = /### (.*?)(?=\n### |\n## |$)/gs;
  let match;
  while ((match = platformRegex.exec(section)) !== null) {
    const heading = match[1].trim();
    const block = match[0];

    let platformName = heading;
    // Normalize platform names
    if (heading.includes('Nano Banana')) platformName = 'Nano Banana 2';
    else if (heading.includes('ChatGPT')) platformName = 'ChatGPT';
    else if (heading.includes('Midjourney')) platformName = 'Midjourney';
    else if (heading.includes('Stable Diffusion')) platformName = 'Stable Diffusion';

    const variations = extractVariations(block);
    if (variations.length > 0) {
      platforms[platformName] = variations;
    }
  }

  return platforms;
}

function extractVariations(block) {
  const variations = [];

  // Pattern 1: **Variation N — Name** _(Use Case)_ followed by code block
  const varRegex = /\*\*Variation \d+\s*[—–-]\s*([^*]+)\*\*\s*(?:_\(([^)]+)\)_)?\s*\n```(?:text)?\n([\s\S]*?)```/g;
  let match;
  while ((match = varRegex.exec(block)) !== null) {
    const variation = {
      title: match[1].trim(),
      useCase: match[2] ? match[2].trim() : '',
      prompt: match[3].trim(),
    };
    variations.push(variation);
  }

  // Pattern 2: Stable Diffusion style with Prompt/Negative Prompt bullets.
  // Must run before the inline pattern: the inline pattern's separator would
  // otherwise consume the "- " bullet and capture a literal "**Prompt:** ..."
  // string while dropping the Negative Prompt line entirely.
  if (variations.length === 0) {
    const sdRegex = /\*\*Variation \d+\s*[—–-]\s*([^*]+)\*\*\s*(?:_\(([^)]+)\)_)?\s*\n-\s*\*\*Prompt:\*\*\s*`([^`]+)`(?:\s*\n-\s*\*\*Negative Prompt:\*\*\s*`([^`]+)`)?/g;
    while ((match = sdRegex.exec(block)) !== null) {
      const variation = {
        title: match[1].trim(),
        useCase: match[2] ? match[2].trim() : '',
        prompt: match[3].trim(),
      };
      if (match[4]) variation.negativePrompt = match[4].trim();
      variations.push(variation);
    }
  }

  // Pattern 3: Inline prompts (shorter docs without code blocks). The
  // separator dash must be on the same line as the variation heading so a
  // bullet list on the next line can never be mistaken for an inline prompt.
  if (variations.length === 0) {
    const inlineRegex = /\*\*Variation \d+\s*[—–-]\s*([^*]+)\*\*[^\S\n]*(?:_\(([^)]+)\)_)?[^\S\n]*[—–-][^\S\n]*(.+)/g;
    while ((match = inlineRegex.exec(block)) !== null) {
      variations.push({
        title: match[1].trim(),
        useCase: match[2] ? match[2].trim() : '',
        prompt: match[3].trim(),
      });
    }
  }

  return variations;
}

function extractImg2ImgSections(content) {
  const img2img = {};
  const startIdx = content.indexOf('## 🔄');
  if (startIdx === -1) return img2img;

  const endIdx = content.indexOf('\n## ', startIdx + 5);
  const section = endIdx !== -1
    ? content.substring(startIdx, endIdx)
    : content.substring(startIdx);

  // Extract platform blocks within img2img
  const platforms = [
    { name: 'Nano Banana 2', pattern: /\*\*Nano Banana 2\*\*[^`]*```(?:text)?\n([\s\S]*?)```/s },
    { name: 'ChatGPT', pattern: /\*\*ChatGPT\*\*[^`]*```(?:text)?\n([\s\S]*?)```/s },
    { name: 'Midjourney', pattern: /\*\*Midjourney\*\*[^`]*```(?:text)?\n([\s\S]*?)```/s },
    { name: 'Stable Diffusion', pattern: /\*\*Stable Diffusion\*\*[\s\S]*?(?:-\s*\*\*Pipeline:\*\*\s*(.+)\n)?(?:-\s*\*\*Prompt:\*\*\s*`([^`]+)`\n)?(?:-\s*\*\*Negative Prompt:\*\*\s*`([^`]+)`)?/s },
  ];

  for (const { name, pattern } of platforms) {
    const match = section.match(pattern);
    if (match) {
      if (name === 'Stable Diffusion') {
        img2img[name] = {
          pipeline: match[1] ? match[1].trim() : '',
          prompt: match[2] ? match[2].trim() : '',
          negativePrompt: match[3] ? match[3].trim() : '',
        };
      } else {
        img2img[name] = {
          prompt: match[1].trim(),
        };
      }
    }
  }

  // Extract follow-up refinements for NB2
  const refinementsMatch = section.match(/>\s*💡\s*\*\*Follow-up refinements:\*\*([\s\S]*?)(?=\n\*\*|\n---|\n##|$)/);
  if (refinementsMatch && img2img['Nano Banana 2']) {
    const refinements = [...refinementsMatch[1].matchAll(/>\s*-\s*"([^"]+)"/g)].map(m => m[1]);
    img2img['Nano Banana 2'].refinements = refinements;
  }

  return img2img;
}

function extractSection(content, heading) {
  const startIdx = content.indexOf(heading);
  if (startIdx === -1) return null;
  const endIdx = content.indexOf('\n## ', startIdx + heading.length);
  return endIdx !== -1
    ? content.substring(startIdx, endIdx)
    : content.substring(startIdx);
}

function extractBulletPoints(section) {
  return section
    .split('\n')
    .filter(l => l.match(/^-\s+/))
    .map(l => l.replace(/^-\s+/, '').trim());
}

// ─── MDX Generators ──────────────────────────────────────────────────────

function generateImagePromptMdx(data) {
  const lines = [];

  // Frontmatter
  lines.push('---');
  lines.push(`title: "${escapeForJsx(data.title)}"`);
  if (data.description) {
    const desc = data.description.substring(0, 160).replace(/"/g, '\\"');
    lines.push(`description: "${desc}"`);
  }
  if (data.sidebarOrder) {
    lines.push('sidebar:');
    lines.push(`  order: ${data.sidebarOrder}`);
  }
  lines.push('---');
  lines.push('');
  lines.push("import { Tabs, TabItem } from '@astrojs/starlight/components';");
  lines.push("import Gallery from '@components/Gallery.astro';");
  lines.push("import GalleryCard from '@components/GalleryCard.astro';");
  lines.push("import PromptBlock from '@components/PromptBlock.astro';");
  lines.push("import StyleHero from '@components/StyleHero.astro';");
  lines.push('');

  // Hero section: sample plate, description, best-for, and the sample's prompt
  lines.push('<StyleHero');
  lines.push('  kind="image"');
  if (data.heroImage) lines.push(`  image="${data.heroImage}"`);
  lines.push(`  alt="${escapeForJsx(`${data.title} — sample image`)}"`);
  if (data.bestFor.length > 0) {
    lines.push(`  bestFor={${JSON.stringify(data.bestFor)}}`);
  }
  if (data.samplePrompt) {
    lines.push(`  samplePrompt="${escapeForJsx(data.samplePrompt)}"`);
  }
  if (data.sampleCredit) {
    lines.push(`  sampleCredit="${escapeForJsx(data.sampleCredit)}"`);
  }
  lines.push(...heroClose(data.description));
  lines.push('');

  // Platform prompt variations
  const platformOrder = ['Nano Banana 2', 'ChatGPT', 'Midjourney', 'Stable Diffusion'];
  const hasPlatforms = platformOrder.some(p => data.platforms[p]?.length > 0);

  if (hasPlatforms) {
    lines.push('## Prompt Variations');
    lines.push('');
    lines.push('<Tabs>');

    for (const platform of platformOrder) {
      const variations = data.platforms[platform];
      if (!variations || variations.length === 0) continue;

      const icon = platform === 'Nano Banana 2' ? ' icon="star"' : '';
      lines.push(`  <TabItem label="${platform}"${icon}>`);

      for (const v of variations) {
        const useCaseAttr = v.useCase ? ` useCase="${escapeForJsx(v.useCase)}"` : '';
        const negPromptAttr = v.negativePrompt ? ` negativePrompt="${escapeForJsx(v.negativePrompt)}"` : '';
        lines.push(`    <PromptBlock title="${escapeForJsx(v.title)}"${useCaseAttr} prompt="${escapeForJsx(v.prompt)}"${negPromptAttr} platform="${platform}" />`);
      }

      lines.push('  </TabItem>');
    }

    lines.push('</Tabs>');
    lines.push('');
  }

  // Image-to-Image section
  const hasImg2Img = Object.keys(data.img2img).length > 0;
  if (hasImg2Img) {
    lines.push('## Image-to-Image Transformations');
    lines.push('');
    lines.push('<Tabs>');

    for (const platform of platformOrder) {
      const i2i = data.img2img[platform];
      if (!i2i) continue;

      const icon = platform === 'Nano Banana 2' ? ' icon="star"' : '';
      lines.push(`  <TabItem label="${platform}"${icon}>`);

      if (platform === 'Stable Diffusion' && i2i.pipeline) {
        lines.push(`    <PromptBlock prompt="${escapeForJsx(i2i.prompt)}" negativePrompt="${escapeForJsx(i2i.negativePrompt || '')}" platform="${platform}" useCase="${escapeForJsx(i2i.pipeline)}" />`);
      } else {
        lines.push(`    <PromptBlock prompt="${escapeForJsx(i2i.prompt || '')}" platform="${platform}" />`);
      }

      if (i2i.refinements && i2i.refinements.length > 0) {
        lines.push('');
        lines.push('    :::tip[Follow-up refinements]');
        for (const r of i2i.refinements) {
          lines.push(`    - "${r}"`);
        }
        lines.push('    :::');
      }

      lines.push('  </TabItem>');
    }

    lines.push('</Tabs>');
    lines.push('');
  }

  // Tips section
  if (data.tips.length > 0) {
    lines.push('## Tips & Best Practices');
    lines.push('');
    for (let tip of data.tips) {
      // Rewrite internal .md links to Starlight paths
      tip = tip.replace(/\[([^\]]+)\]\(([a-z0-9-]+)\.md\)/g, (match, text, slug) => {
        const cat = STYLE_TO_CATEGORY[slug];
        if (cat) return `[${text}](/ai/prompts/images/styles/${cat}/${slug}/)`;
        return match;
      });
      lines.push(`- ${tip}`);
    }
    lines.push('');
  }

  // Related styles
  if (data.relatedStyles.length > 0) {
    lines.push('## Related Styles');
    lines.push('');
    lines.push('<Gallery>');
    for (const rs of data.relatedStyles) {
      const category = STYLE_TO_CATEGORY[rs.slug] || 'professional';
      const thumb = imageStyleThumb(rs.slug);
      const imageAttr = thumb ? ` image="${thumb}"` : '';
      lines.push(`  <GalleryCard title="${escapeForJsx(rs.name)}" href="/ai/prompts/images/styles/${category}/${rs.slug}/"${imageAttr} />`);
    }
    lines.push('</Gallery>');
    lines.push('');
  }

  return lines.join('\n');
}

// Sample image of an image style (the hero in its source doc), for the Related
// Styles cards. Undefined when the style or its image doesn't exist.
const imageThumbCache = new Map();
function imageStyleThumb(slug) {
  if (!imageThumbCache.has(slug)) {
    const file = join(ROOT, 'prompts', 'images', 'styles', `${slug}.md`);
    const m = existsSync(file) ? readFileSync(file, 'utf-8').match(/!\[[^\]]*\]\(([^)]+)\)/) : null;
    imageThumbCache.set(slug, m ? `/ai/assets/${basename(m[1])}` : undefined);
  }
  return imageThumbCache.get(slug);
}

// Closing of a <StyleHero ...> tag: self-closing when there is no description,
// otherwise the description rendered as markdown in the component's slot.
function heroClose(description) {
  if (!description) return ['/>'];
  return ['>', '', escapeForMdx(hardenMdxText(description)), '', '</StyleHero>'];
}

// What a skill does, without the "Use when the user asks …" trigger list that
// follows it in the frontmatter description (the triggers are shown separately).
function skillSummary(description) {
  const cut = description.search(/\s+Use (?:when|this|it)\b/);
  return (cut > 0 ? description.slice(0, cut) : description).trim();
}

// `entry` is the skill's record from skills/index.json (see skills-index.mjs).
function generateSkillMdx(content, skillName, entry) {
  const fmMatch = content.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!fmMatch) return null;

  let body = fmMatch[2].replace(/^\s+/, '');

  // The doc's own H1 ("# Code Review") becomes the page title; the sidebar
  // keeps the skill's slug, which is the name people type to invoke it.
  let title = titleFromSlug(skillName);
  const lead = body.match(/^#\s+(.+?)[ \t]*\r?\n/);
  if (lead) {
    title = lead[1].trim();
    body = body.slice(lead[0].length);
  }

  const summary = skillSummary(entry?.description || '');

  const lines = [];
  lines.push('---');
  lines.push(`title: ${JSON.stringify(title)}`);
  if (summary) lines.push(`description: ${JSON.stringify(summary.substring(0, 160))}`);
  lines.push('sidebar:');
  lines.push(`  label: ${JSON.stringify(skillName)}`);
  lines.push('---');
  lines.push('');
  lines.push("import SkillHeader from '@components/SkillHeader.astro';");
  lines.push('');
  lines.push('<SkillHeader');
  lines.push(`  install="npx skills add pokanop/ai --skill ${skillName}"`);
  if (entry?.triggers?.length) lines.push(`  triggers={${JSON.stringify(entry.triggers)}}`);
  if (entry?.version) lines.push(`  version="${escapeForJsx(String(entry.version))}"`);
  lines.push('>');
  lines.push('');
  lines.push(escapeForMdx(hardenMdxText(summary)));
  lines.push('');
  lines.push('</SkillHeader>');
  lines.push('');
  // Pass through the body as-is (it's standard markdown), rewriting links to
  // references/ docs into their published Starlight routes first.
  body = rewriteReferenceLinks(body, skillName);
  lines.push(escapeForMdx(tidyHeadings(body)));

  return lines.join('\n');
}

// Generate an MDX page for a single references/<file>.md. Published at
// /ai/skills/docs/<skillName>/references/<refSlug>/ so the links in SKILL.md
// (and between reference files) resolve on the live site.
function generateReferenceMdx(content, skillName, refSlug) {
  // Title from a leading H1 if present, else a title-cased slug. A leading H1
  // is stripped so it isn't duplicated under Starlight's frontmatter title.
  let title = titleFromSlug(refSlug);
  let body = content;
  const lead = body.match(/^#\s+(.+?)[ \t]*\r?\n/);
  if (lead) {
    title = lead[1].trim();
    body = body.slice(lead[0].length);
  }

  body = rewriteReferenceLinks(body, skillName, { sibling: true });
  body = hardenMdxText(tidyHeadings(body));
  body = escapeForMdx(body);

  const lines = [];
  lines.push('---');
  lines.push(`title: "${escapeForJsx(title)}"`);
  lines.push('---');
  lines.push('');
  lines.push(body);

  return lines.join('\n');
}

function generateGenericMdx(content, title) {
  const lines = [];
  lines.push('---');
  lines.push(`title: "${escapeForJsx(title)}"`);
  lines.push('---');
  lines.push('');

  // Strip the first heading if it matches the title
  let body = content;
  const headingMatch = body.match(/^# .+\n/);
  if (headingMatch) {
    body = body.substring(headingMatch[0].length);
  }

  // Strip nav links
  body = body.replace(/\[← Back[^\]]*\]\([^)]*\)\s*\n*/g, '');

  // Fix HTML for MDX
  body = escapeForMdx(tidyHeadings(body));

  lines.push(body);

  return lines.join('\n');
}

// Samples shown across the homepage hero. Chosen to span print, photographic
// and technical styles; each links to its style page.
const HOME_PLATES = [
  'ukiyo-e-woodblock',
  'cyanotype-sun-print',
  'botanical-illustration',
  'long-exposure-light-painting',
];

// Homepage: a designed hero and library index, followed by the README's prose.
// The README opens with GitHub presentation (centred logo, banner, badges, an
// HTML feature table) that doesn't belong on the site, so that is dropped and
// replaced with components fed by real counts from this build.
function generateHomeMdx(readme, counts) {
  const imagesDir = join(ROOT, 'prompts', 'images', 'styles');
  const plates = HOME_PLATES
    .filter(slug => existsSync(join(imagesDir, `${slug}.md`)) && STYLE_TO_CATEGORY[slug])
    .map(slug => {
      const parsed = parseImagePrompt(readFileSync(join(imagesDir, `${slug}.md`), 'utf-8'));
      return {
        title: parsed.title,
        href: `/ai/prompts/images/styles/${STYLE_TO_CATEGORY[slug]}/${slug}/`,
        image: parsed.heroImage,
      };
    })
    .filter(p => p.image);

  const promptCount = (counts.images || 0) + (counts.videos || 0) + (counts.audio || 0) + (counts.text || 0);
  const categoryCount = Object.keys(IMAGE_CATEGORIES).length;

  const library = [
    {
      count: counts.images, unit: 'styles', title: 'Image prompts', href: '/ai/prompts/images/',
      description: `${categoryCount} categories, from cinematic headshots to ukiyo-e woodblock — every style shown with the image it produced.`,
      platforms: 'Nano Banana 2 · ChatGPT · Midjourney · Stable Diffusion',
    },
    {
      count: counts.videos, unit: 'styles', title: 'Video prompts', href: '/ai/prompts/videos/',
      description: 'Shot-by-shot prompts with camera moves, timing and native audio cues, each with a generated clip.',
      platforms: 'Veo 3.1 · Sora 2 · Runway · Kling · Pika',
    },
    {
      count: counts.audio, unit: 'styles', title: 'Audio prompts', href: '/ai/prompts/audio/',
      description: 'Songs, scores, voiceover, character voices and sound effects, each with a recording to listen to.',
      platforms: 'Suno · Udio · ElevenLabs',
    },
    {
      count: counts.text, unit: 'templates', title: 'Text prompts', href: '/ai/prompts/text/',
      description: 'System prompts, writing, documentation, research and summarisation templates, plus a prompt-engineering guide.',
      platforms: 'Claude · ChatGPT · Gemini · open models',
    },
    {
      count: counts.skills, unit: 'skills', title: 'Agent skills', href: '/ai/skills/',
      description: 'A software-delivery workflow for coding agents — idea to PRD, design, tasks, code, review and release — that leaves reviewable files behind.',
      platforms: 'Claude Code · Codex · Cursor · Devin',
    },
  ].filter(entry => entry.count > 0);

  // README prose, minus the GitHub-only presentation.
  let body = readme;
  body = body.replace(/^\s*<div align="center">[\s\S]*?<\/div>\s*(?:---\s*)?/, '');   // logo, banner, badges
  body = body.replace(/^# .+\n/, '');
  body = body.replace(/## What's Inside\n[\s\S]*?(?=\n## )/, '');                      // HTML feature table
  body = body.replace(/^\s*<img src="assets\/(?:logo|hero-banner|features-icons|icon-[a-z]+)\.svg"[^>]*>\s*$/gm, '');
  body = body.replace(/^\s*<\/?div[^>]*>\s*$/gm, '');
  body = body.replace(/(?:^---\s*\n\s*)+/, '');                                         // leading rule
  body = body.replace(/\n{3,}/g, '\n\n');

  const lines = [];
  lines.push('---');
  lines.push('title: "AI Prompts & Skills"');
  lines.push('description: "Copy-ready prompts for image, video, audio and text models, and agent skills that take software from idea to release."');
  lines.push('hero:');
  lines.push('  title: "Prompts and agent skills, ready to use"');
  lines.push(`  tagline: ${JSON.stringify(`${promptCount} prompt styles for image, video, audio and text models — each shown with the sample it produced — and ${counts.skills} agent skills that take a feature from idea to release.`)}`);
  lines.push('  actions:');
  lines.push('    - text: Browse image prompts');
  lines.push('      link: /ai/prompts/images/');
  lines.push('      variant: primary');
  lines.push('    - text: Install the skills');
  lines.push('      link: /ai/skills/#installation');
  lines.push('      variant: secondary');
  if (plates.length > 0) {
    lines.push('plates:');
    for (const p of plates) {
      lines.push(`  - title: ${JSON.stringify(p.title)}`);
      lines.push(`    href: ${JSON.stringify(p.href)}`);
      lines.push(`    image: ${JSON.stringify(p.image)}`);
    }
  }
  lines.push('---');
  lines.push('');
  lines.push("import LibraryIndex from '@components/LibraryIndex.astro';");
  lines.push('');
  lines.push("## What's inside");
  lines.push('');
  lines.push(`<LibraryIndex entries={${JSON.stringify(library)}} />`);
  lines.push('');
  lines.push(escapeForMdx(tidyHeadings(body)));

  return lines.join('\n');
}

function generateCategoryIndexMdx(content, title, allStyles) {
  const lines = [];
  lines.push('---');
  lines.push(`title: "${escapeForJsx(title)}"`);
  lines.push('---');
  lines.push('');
  lines.push("import Gallery from '@components/Gallery.astro';");
  lines.push("import GalleryCard from '@components/GalleryCard.astro';");
  lines.push('');

  let body = content;

  // Strip first heading
  body = body.replace(/^# .+\n/, '');
  // Strip nav links
  body = body.replace(/\[← Back[^\]]*\]\([^)]*\)\s*\n*/g, '');

  // Find all category markdown tables and replace them with CardGrid components
  body = body.replace(/\| # \| Style \| Description \|\r?\n(?:\|[^\n]*\r?\n?)+/g, (match) => {
    // Extract the style slugs from the table rows
    const slugs = [...match.matchAll(/\]\(styles\/([a-z0-9-]+)\.md\)/g)].map(m => m[1]);
    if (slugs.length === 0) return match;
    
    // We already know the category by checking the first slug
    const category = STYLE_TO_CATEGORY[slugs[0]];
    if (!category) return match;

    const descriptions = tableDescriptions(match);
    let gridHtml = '<Gallery>\n';
    for (const slug of slugs) {
      const style = allStyles?.find(s => s.slug === slug);
      if (!style) continue;

      let attrs = `title="${escapeForJsx(style.title)}" href="/ai/prompts/images/styles/${category}/${style.slug}/" description="${escapeForJsx(descriptions[slug] || '')}"`;
      if (style.heroImage) {
        attrs += ` image="${escapeForJsx(style.heroImage)}"`;
      }
      gridHtml += `  <GalleryCard ${attrs} />\n`;
    }
    gridHtml += '</Gallery>\n\n';
    return gridHtml;
  });

  // Rewrite remaining internal links to .md files to use Starlight slug routing
  body = body.replace(/\(styles\/([^)]+)\.md\)/g, (match, slug) => {
    const category = STYLE_TO_CATEGORY[slug];
    if (category) {
      return `(/ai/prompts/images/styles/${category}/${slug}/)`;
    }
    return match;
  });

  // Fix HTML for MDX
  body = escapeForMdx(tidyHeadings(body));

  lines.push(body);
  return lines.join('\n');
}

// Fallback card/poster art for a video or audio style whose sample has no
// poster yet (see assets/placeholder-*-style.svg). Text templates have no
// visual sample, so their cards and pages are text-only.
const TYPE_PLACEHOLDER_IMAGE = {
  videos: '/ai/assets/placeholder-video-style.svg',
  audio: '/ai/assets/placeholder-audio-style.svg',
};

// Per-style sample thumbnail: real generated art when a
// assets/placeholder-<slug>.jpg poster exists (video poster frame or audio
// waveform art), falling back to the generic type placeholder (undefined for
// text templates).
function typeStyleThumb(type, slug) {
  const jpg = join(ASSETS_SRC, `placeholder-${slug}.jpg`);
  if (existsSync(jpg)) return `/ai/assets/placeholder-${slug}.jpg`;
  const jpeg = join(ASSETS_SRC, `placeholder-${slug}.jpeg`);
  if (existsSync(jpeg)) return `/ai/assets/placeholder-${slug}.jpeg`;
  return TYPE_PLACEHOLDER_IMAGE[type];
}

// Index page for a video/audio/text prompt type: the type's README with the
// numbered style table replaced by a GalleryCard grid (matching the image
// prompts index) and remaining styles/<slug>.md links rewritten.
function generatePromptTypeIndexMdx(content, title, type, typeStyles) {
  let body = content;

  // Replace the "| # | Style/Template | Description |" index table with a CardGrid
  body = body.replace(/\| # \| (?:Style|Template) \| Description \|\r?\n(?:\|[^\n]*\r?\n?)+/g, (match) => {
    const slugs = [...match.matchAll(/\]\(styles\/([a-z0-9-]+)\.md\)/g)].map(m => m[1]);
    if (slugs.length === 0) return match;
    const descriptions = tableDescriptions(match);
    let grid = '<Gallery>\n';
    for (const slug of slugs) {
      const style = typeStyles?.find(s => s.slug === slug);
      if (!style) continue;
      const thumb = typeStyleThumb(type, slug);
      const imageAttr = thumb ? ` image="${thumb}"` : '';
      grid += `  <GalleryCard title="${escapeForJsx(style.title)}" href="/ai/prompts/${type}/styles/${slug}/" description="${escapeForJsx(descriptions[slug] || '')}"${imageAttr} />\n`;
    }
    grid += '</Gallery>\n\n';
    return grid;
  });

  body = body.replace(
    /\]\(styles\/([a-z0-9-]+)\.md\)/g,
    `](/ai/prompts/${type}/styles/$1/)`,
  );

  const mdx = generateGenericMdx(hardenMdxText(body), title);
  // Inject component imports right after the frontmatter block
  return mdx.replace(
    /^(---\n[\s\S]*?\n---\n)/,
    "$1\nimport Gallery from '@components/Gallery.astro';\nimport GalleryCard from '@components/GalleryCard.astro';\n",
  );
}

// ─── Video/Audio/Text style page parsing ─────────────────────────────────
//
// These docs share the image-style skeleton (# Title, back-link, description,
// **Best for:**, ## Prompt Variations, ## 💡 Tips, **Pairs well with:**) but
// their platform sections are richer: optional blockquote notes, variations
// with multiple fenced prompts (optionally preceded by a "Label:" line),
// `- **Negative prompt:**` bullets, and prose notes between blocks.

function cleanPlatformHeading(heading) {
  const featured = /\(Featured/i.test(heading);
  const name = heading
    .replace(/_\([^)]*\)_\s*$/, '')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2190}-\u{2BFF}\u{FE0F}]/gu, '')
    .trim();
  return { name, featured };
}

// Parse the body of one platform section (or the whole variations section
// when a doc has no ### platform headings) into intro lines + variations.
function parseTypeVariations(block) {
  const intro = [];
  const variations = [];
  let current = null;
  let pendingLabel = null;
  let inFence = false;
  let fenceLines = [];

  for (const line of block.split('\n')) {
    if (/^\s*```/.test(line)) {
      if (!inFence) {
        inFence = true;
        fenceLines = [];
      } else {
        inFence = false;
        if (current) {
          current.blocks.push({ label: pendingLabel, prompt: fenceLines.join('\n').trim() });
          pendingLabel = null;
        }
      }
      continue;
    }
    if (inFence) { fenceLines.push(line); continue; }

    const varMatch = line.match(/^\*\*Variation \d+\s*[—–-]\s*([^*]+)\*\*\s*(?:_\(([^)]+)\)_)?\s*$/);
    if (varMatch) {
      current = {
        title: varMatch[1].trim(),
        useCase: varMatch[2] ? varMatch[2].trim() : '',
        blocks: [],
        notes: [],
      };
      variations.push(current);
      pendingLabel = null;
      continue;
    }

    if (line.trim() === '' || line.trim() === '---') continue;

    const negMatch = line.match(/^-\s*\*\*Negative [Pp]rompt:\*\*\s*`([^`]+)`\s*$/);
    if (negMatch && current && current.blocks.length > 0) {
      current.blocks[current.blocks.length - 1].negativePrompt = negMatch[1].trim();
      continue;
    }

    // A short "Label:" line naming the next fenced prompt (e.g. Suno's
    // "Style of Music:" / "Lyrics:")
    const labelMatch = line.match(/^([A-Z][A-Za-z /&-]{1,30}):\s*$/);
    if (labelMatch && current) {
      pendingLabel = labelMatch[1].trim();
      continue;
    }

    if (current) current.notes.push(line);
    else intro.push(line);
  }

  return { intro, variations };
}

// Parse a video/audio/text style doc into structured data mirroring
// parseImagePrompt. Sections other than the known ones pass through verbatim.
function parseTypeStyle(content) {
  const data = {
    title: '',
    description: '',
    bestFor: [],
    platforms: [],      // [{ name, featured, intro, variations }]
    tips: [],
    relatedStyles: [],
    otherSections: [],  // raw markdown of unrecognized ## sections
    hasVariations: false,
    heroMedia: '',      // /ai/assets/sample-<slug>.mp4|.mp3 when the doc has a media hero
    heroMediaAlt: '',
    samplePrompt: '',   // full text of the "> **Sample prompt...**" blockquote
    sampleCredit: '',   // e.g. "Google Veo 3.1" from "(Google Veo 3.1):"
  };

  const titleMatch = content.match(/^# (.+)$/m);
  if (titleMatch) data.title = titleMatch[1].trim();

  const lines = content.split('\n');
  const descStartIdx = lines.findIndex(l => l.startsWith('[← Back'));
  if (descStartIdx !== -1) {
    const descLines = [];
    for (let i = descStartIdx + 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (line === '') {
        if (descLines.length > 0) break;
        continue;
      }
      if (line.startsWith('**Best for:**') || line.startsWith('#') || line.startsWith('---')) break;
      descLines.push(line);
    }
    data.description = descLines.join(' ');
  }

  const bestForMatch = content.match(/\*\*Best for:\*\*\s*(.+)/);
  if (bestForMatch) {
    data.bestFor = bestForMatch[1].split('·').map(s => s.trim()).filter(Boolean);
  }

  // Extract hero media (video/audio sample, image-style convention):
  // ![Alt](../../../assets/sample-<slug>.mp4) or .mp3
  const mediaMatch = content.match(/!\[([^\]]*)\]\(([^)]+\.(?:mp4|mp3))\)/);
  if (mediaMatch) {
    data.heroMediaAlt = mediaMatch[1];
    data.heroMedia = `/ai/assets/${basename(mediaMatch[2])}`;
  }

  // Extract sample prompt blockquote (image-style convention):
  // > **Sample prompt used to generate the above video (Platform):**
  const sampleMatch = content.match(/>\s*\*\*Sample prompt[^*]*\*\*[^`]*```text\n([\s\S]*?)```/);
  if (sampleMatch) {
    data.samplePrompt = sampleMatch[1]
      .split('\n')
      .map(l => l.replace(/^>\s*/, '').trim())
      .join('\n')
      .trim();
  }
  data.sampleCredit = sampleCreditOf(content);

  const variationsSection = extractSection(content, '## Prompt Variations');
  if (variationsSection) {
    data.hasVariations = true;
    const body = variationsSection.replace(/^## Prompt Variations\s*\n/, '');
    const platformBlocks = [...body.matchAll(/### (.*?)(?=\n### |$)/gs)];
    if (platformBlocks.length > 0) {
      for (const m of platformBlocks) {
        const heading = m[0].split('\n')[0].replace(/^###\s*/, '').trim();
        const { name, featured } = cleanPlatformHeading(heading);
        const parsed = parseTypeVariations(m[0].split('\n').slice(1).join('\n'));
        data.platforms.push({ name, featured, ...parsed });
      }
    } else {
      const parsed = parseTypeVariations(body);
      data.platforms.push({ name: '', featured: false, ...parsed });
    }
  }

  const tipsSection = extractSection(content, '## 💡 Tips');
  if (tipsSection) {
    data.tips = extractBulletPoints(tipsSection).filter(t => !t.startsWith('**Pairs well with:**'));
  }

  const pairsMatch = content.match(/\*\*Pairs well with:\*\*\s*(.+)/);
  if (pairsMatch) {
    const links = [...pairsMatch[1].matchAll(/\[([^\]]+)\]\(([^)]+)\)/g)];
    data.relatedStyles = links.map(m => ({ name: m[1], slug: basename(m[2], '.md') }));
  }

  return data;
}

// Render prose lines from a platform intro or variation notes as markdown,
// with sibling links rewritten and MDX-hostile characters escaped.
function renderTypeProse(linesArr, type) {
  if (!linesArr || linesArr.length === 0) return [];
  let text = linesArr.join('\n');
  text = text.replace(
    /\]\((?:styles\/)?([a-z0-9-]+)\.md\)/g,
    `](/ai/prompts/${type}/styles/$1/)`,
  );
  return [escapeForMdx(hardenMdxText(text)), ''];
}

// Rich style page for a video/audio/text prompt doc, mirroring the image
// style pages: StyleHero (placeholder art + Best-for badges), platform Tabs
// of PromptBlocks, Tips, and Related Styles. Docs without a ## Prompt
// Variations section (e.g. the prompt-engineering guide) keep their body
// as-is under the hero.
function generatePromptTypeStyleMdx(content, title, type, slug) {
  const data = parseTypeStyle(content);

  const lines = [];
  lines.push('---');
  lines.push(`title: "${escapeForJsx(title)}"`);
  if (data.description) {
    const desc = data.description.substring(0, 160).replace(/"/g, '\\"');
    lines.push(`description: "${desc}"`);
  }
  const order = (TYPE_STYLE_ORDER[type] || []).indexOf(slug) + 1;
  if (order > 0) {
    lines.push('sidebar:');
    lines.push(`  order: ${order}`);
  }
  lines.push('---');
  lines.push('');
  lines.push("import { Tabs, TabItem } from '@astrojs/starlight/components';");
  lines.push("import Gallery from '@components/Gallery.astro';");
  lines.push("import GalleryCard from '@components/GalleryCard.astro';");
  lines.push("import PromptBlock from '@components/PromptBlock.astro';");
  lines.push("import StyleHero from '@components/StyleHero.astro';");
  lines.push('');

  // Hero: the generated sample when the doc has one (video/audio), otherwise
  // just the description and best-for notes (text templates).
  lines.push('<StyleHero');
  if (data.heroMedia) {
    const poster = typeStyleThumb(type, slug);
    lines.push(`  kind="${type === 'videos' ? 'video' : 'audio'}"`);
    lines.push(`  media="${data.heroMedia}"`);
    if (poster) lines.push(`  image="${poster}"`);
    lines.push(`  alt="${escapeForJsx(`${title} — sample cover art`)}"`);
  }
  if (data.bestFor.length > 0) {
    lines.push(`  bestFor={${JSON.stringify(data.bestFor)}}`);
  }
  if (data.heroMedia && data.samplePrompt) {
    lines.push(`  samplePrompt="${escapeForJsx(data.samplePrompt)}"`);
    if (data.sampleCredit) {
      lines.push(`  sampleCredit="${escapeForJsx(data.sampleCredit)}"`);
    }
  }
  lines.push(...heroClose(data.description));
  lines.push('');

  if (!data.hasVariations) {
    // Guide-style doc: render everything after the hero generically
    let body = content;
    body = body.replace(/^# .+\n/, '');
    body = body.replace(/\[← Back[^\]]*\]\([^)]*\)\s*\n*/g, '');
    body = body.replace(/^[\s\S]*?\*\*Best for:\*\*[^\n]*\n+(?:---\n+)?/, '');
    body = body.replace(
      /\]\((?:styles\/)?([a-z0-9-]+)\.md\)/g,
      `](/ai/prompts/${type}/styles/$1/)`,
    );
    lines.push(escapeForMdx(hardenMdxText(tidyHeadings(body))));
    return lines.join('\n');
  }

  const renderVariations = (platform, indent) => {
    const out = [];
    for (const prose of renderTypeProse(platform.intro, type)) {
      out.push(prose ? indent + prose.split('\n').join('\n' + indent) : '');
    }
    for (const v of platform.variations) {
      v.blocks.forEach((b, i) => {
        let blockTitle = '';
        if (i === 0) blockTitle = b.label ? `${v.title} — ${b.label}` : v.title;
        else if (b.label) blockTitle = b.label;
        const titleAttr = blockTitle ? ` title="${escapeForJsx(blockTitle)}"` : '';
        const useCaseAttr = i === 0 && v.useCase ? ` useCase="${escapeForJsx(v.useCase)}"` : '';
        const negAttr = b.negativePrompt ? ` negativePrompt="${escapeForJsx(b.negativePrompt)}"` : '';
        const platformAttr = platform.name ? ` platform="${escapeForJsx(platform.name)}"` : '';
        out.push(`${indent}<PromptBlock${titleAttr}${useCaseAttr} prompt="${escapeForJsx(b.prompt)}"${negAttr}${platformAttr} />`);
      });
      for (const prose of renderTypeProse(v.notes, type)) {
        out.push(prose ? indent + prose.split('\n').join('\n' + indent) : '');
      }
    }
    return out;
  };

  lines.push('## Prompt Variations');
  lines.push('');

  const tabbed = data.platforms.length > 1 || (data.platforms.length === 1 && data.platforms[0].name);
  if (tabbed) {
    lines.push('<Tabs>');
    for (const platform of data.platforms) {
      const icon = platform.featured ? ' icon="star"' : '';
      lines.push(`  <TabItem label="${escapeForJsx(platform.name)}"${icon}>`);
      lines.push(...renderVariations(platform, '    '));
      lines.push('  </TabItem>');
    }
    lines.push('</Tabs>');
    lines.push('');
  } else if (data.platforms.length === 1) {
    lines.push(...renderVariations(data.platforms[0], ''));
    lines.push('');
  }

  if (data.tips.length > 0) {
    lines.push('## Tips & Best Practices');
    lines.push('');
    for (let tip of data.tips) {
      tip = tip.replace(
        /\]\((?:styles\/)?([a-z0-9-]+)\.md\)/g,
        `](/ai/prompts/${type}/styles/$1/)`,
      );
      lines.push(`- ${escapeForMdx(hardenMdxText(tip))}`);
    }
    lines.push('');
  }

  if (data.relatedStyles.length > 0) {
    lines.push('## Related Styles');
    lines.push('');
    lines.push('<Gallery>');
    for (const rs of data.relatedStyles) {
      const thumb = typeStyleThumb(type, rs.slug);
      const imageAttr = thumb ? ` image="${thumb}"` : '';
      lines.push(`  <GalleryCard title="${escapeForJsx(rs.name)}" href="/ai/prompts/${type}/styles/${rs.slug}/"${imageAttr} />`);
    }
    lines.push('</Gallery>');
    lines.push('');
  }

  return lines.join('\n');
}

// ─── Worked examples (examples/) ──────────────────────────────────────

// Pipeline order for example artifacts, used for sidebar ordering.
const EXAMPLE_ARTIFACT_ORDER = [
  'prd', 'design', 'tasks', 'decisions', 'review', 'release-checklist', 'retro',
];

// Rewrite the relative links used inside examples/ docs to published routes.
// `dirPath` is the file's directory relative to examples/ ('' for the README).
function rewriteExampleLinks(content, dirPath) {
  let out = content;

  // Skill entrypoints: any depth of ../ then skills/<name>/SKILL.md
  out = out.replace(
    /\]\((?:\.\.\/)+skills\/([a-z0-9-]+)\/SKILL\.md(#[^)]*)?\)/g,
    (_m, skill, frag) => `](/ai/skills/docs/${skill}/${frag || ''})`,
  );

  // Skill reference docs: ../skills/<name>/references/<file>.md
  out = out.replace(
    /\]\((?:\.\.\/)+skills\/([a-z0-9-]+)\/references\/([a-z0-9-]+)\.md(#[^)]*)?\)/g,
    (_m, skill, file, frag) => `](/ai/skills/docs/${skill}/references/${file}/${frag || ''})`,
  );

  // Shared conventions: ../skills/_shared/references/<file>.md
  out = out.replace(
    /\]\((?:\.\.\/)+skills\/_shared\/references\/([a-z0-9-]+)\.md(#[^)]*)?\)/g,
    (_m, file, frag) => `](/ai/skills/docs/_shared/references/${file}/${frag || ''})`,
  );

  // Sibling / descendant artifacts: (path/to/file.md) relative to this file's dir
  out = out.replace(
    /\]\((?!https?:\/\/|\/)([a-z0-9-]+(?:\/[a-z0-9-]+)*)\.md(#[^)]*)?\)/g,
    (_m, relPath, frag) => {
      const base = dirPath ? `${dirPath}/` : '';
      return `](/ai/examples/${base}${relPath}/${frag || ''})`;
    },
  );

  return out;
}

// Page for one examples/ artifact (e.g. examples/dark-mode-toggle/prd.md).
function generateExampleMdx(content, dirPath, slug) {
  let title = titleFromSlug(slug);
  // HTML comments are invalid in MDX; drop them (they may precede the H1).
  let body = content.replace(/<!--[\s\S]*?-->\n?/g, '').replace(/^\s+/, '');
  const lead = body.match(/^#\s+(.+?)[ \t]*\r?\n/);
  if (lead) {
    title = lead[1].trim();
    body = body.slice(lead[0].length);
  }

  body = rewriteExampleLinks(body, dirPath);
  body = hardenMdxText(tidyHeadings(body));
  body = escapeForMdx(body);

  const lines = [];
  lines.push('---');
  lines.push(`title: "${escapeForJsx(title)}"`);
  const order = EXAMPLE_ARTIFACT_ORDER.indexOf(slug) + 1;
  if (order > 0) {
    lines.push('sidebar:');
    lines.push(`  order: ${order}`);
  }
  lines.push('---');
  lines.push('');
  lines.push(body);
  return lines.join('\n');
}

function generatePlaceholderMdx(title, description) {
  return `---
title: "${title}"
---

${description}

:::note
This section is coming soon. Check back for updates!
:::
`;
}

// ─── Main Pipeline ────────────────────────────────────────────────────────

function main() {
  console.log('🔄 sync-docs: Starting documentation sync...');

  // Clean output directory
  if (existsSync(DOCS_OUT)) {
    rmSync(DOCS_OUT, { recursive: true });
  }
  ensureDir(DOCS_OUT);

  // Copy assets to public/
  console.log('  📁 Copying assets to public/assets/...');
  if (existsSync(ASSETS_SRC)) {
    ensureDir(PUBLIC_ASSETS);
    cpSync(ASSETS_SRC, PUBLIC_ASSETS, { recursive: true });
  }

  let pageCount = 0;

  // ── 1. Root pages ────────────────────────────────────────────────────
  console.log('  📄 Generating root pages...');

  // The homepage is generated last (section 7) so it can cite real counts.
  const libraryCounts = {};
  const skillsIndex = buildSkillsIndex();
  const skillEntries = Object.fromEntries(skillsIndex.skills.map(sk => [sk.name, sk]));

  // Contributing
  const contribContent = readFileSync(join(ROOT, 'CONTRIBUTING.md'), 'utf-8');
  const contribMdx = generateGenericMdx(contribContent, 'Contributing');
  writeOut(join(DOCS_OUT, 'contributing.mdx'), contribMdx);
  pageCount++;

  // Platform Guide (extracted from images README or standalone)
  const imagesReadme = readFileSync(join(ROOT, 'prompts', 'images', 'README.md'), 'utf-8');
  const platformGuideSection = extractSection(imagesReadme, '## Platform Guide');
  if (platformGuideSection) {
    // Drop the section's own "## Platform Guide" heading — it repeats the page title.
    const guideBody = platformGuideSection.replace(/^## Platform Guide[ \t]*\n+/, '');
    const guideMdx = generateGenericMdx(guideBody, 'Platform Guide');
    ensureDir(join(DOCS_OUT, 'guides'));
    writeOut(join(DOCS_OUT, 'guides', 'platform-guide.mdx'), guideMdx);
    pageCount++;
  }

  // ── 2. Image Prompts ────────────────────────────────────────────────
  console.log('  🖼️  Generating image prompt pages...');

  // Image prompts index moved below

  // Individual style pages
  const stylesDir = join(ROOT, 'prompts', 'images', 'styles');
  const styleFiles = findFiles(stylesDir, /\.md$/);

  const allStyles = [];

  for (const styleFile of styleFiles) {
    const slug = basename(styleFile, '.md');
    const category = STYLE_TO_CATEGORY[slug] || 'uncategorized';
    const content = readFileSync(styleFile, 'utf-8');

    const parsed = parseImagePrompt(content, styleFile);

    allStyles.push({
      slug,
      category,
      title: parsed.title,
      description: parsed.description,
      heroImage: parsed.heroImage
    });

    const categoryArray = IMAGE_CATEGORIES[category] || [];
    const sortOrder = categoryArray.indexOf(slug) + 1;
    if (sortOrder > 0) {
      parsed.sidebarOrder = sortOrder;
    }

    const mdx = generateImagePromptMdx(parsed);

    const outDir = join(DOCS_OUT, 'prompts', 'images', 'styles', category);
    ensureDir(outDir);
    writeOut(join(outDir, `${slug}.mdx`), mdx);
    pageCount++;
  }

  libraryCounts.images = allStyles.length;

  // Image prompts index (Overview page with dynamic gallery injection)
  const imgIndexMdx = generateCategoryIndexMdx(imagesReadme, 'Image Generation Prompts', allStyles);
  ensureDir(join(DOCS_OUT, 'prompts', 'images'));
  writeOut(join(DOCS_OUT, 'prompts', 'images', 'index.mdx'), imgIndexMdx);
  pageCount++;

  // ── 3. Video/Audio/Text Prompts ─────────────────────────────────────
  console.log('  📋 Generating video/audio/text prompt pages...');

  for (const [type, title, desc] of [
    ['videos', 'Video Prompts', 'Master prompts for Veo, Runway Gen-3, Pika Labs, Sora, and more. Video prompt styles will be added here with platform-specific variations and motion control techniques.'],
    ['audio', 'Audio Prompts', 'Prompts for music generation, voice synthesis, sound effects, and podcast content. Audio prompt styles will be added here with platform-specific variations for Suno, Udio, ElevenLabs, and more.'],
    ['text', 'Text Prompts', 'Expert prompts for creative writing, technical documentation, marketing copy, and research synthesis. Text prompt templates will be added here with variations for Claude, ChatGPT, Gemini, and Llama.'],
  ]) {
    const dir = join(DOCS_OUT, 'prompts', type);
    ensureDir(dir);

    // Individual style pages (collect metadata for the index gallery)
    const typeStyles = [];
    const typeStylesDir = join(ROOT, 'prompts', type, 'styles');
    if (existsSync(typeStylesDir)) {
      const typeStyleFiles = findFiles(typeStylesDir, /\.md$/);
      for (const f of typeStyleFiles) {
        const slug = basename(f, '.md');
        const content = readFileSync(f, 'utf-8');
        const titleMatch = content.match(/^# (.+)$/m);
        const docTitle = titleMatch ? titleMatch[1] : titleFromSlug(slug);
        const parsed = parseTypeStyle(content);
        typeStyles.push({ slug, title: docTitle, description: parsed.description });
        const mdx = generatePromptTypeStyleMdx(content, docTitle, type, slug);
        ensureDir(join(dir, 'styles'));
        writeOut(join(dir, 'styles', `${slug}.mdx`), mdx);
        pageCount++;
      }
    }

    libraryCounts[type] = typeStyles.length;

    // Index page from the type's README (placeholder if it doesn't exist yet)
    const readmePath = join(ROOT, 'prompts', type, 'README.md');
    if (existsSync(readmePath)) {
      const readmeContent = readFileSync(readmePath, 'utf-8');
      writeOut(join(dir, 'index.mdx'), generatePromptTypeIndexMdx(readmeContent, title, type, typeStyles));
    } else {
      writeOut(join(dir, 'index.mdx'), generatePlaceholderMdx(title, desc));
    }
    pageCount++;
  }

  // ── 4. Agent Skills ─────────────────────────────────────────────────
  console.log('  🤖 Generating skill pages...');

  // Skills index (with link rewriting)
  const skillsReadme = readFileSync(join(ROOT, 'skills', 'README.md'), 'utf-8');
  let skillsBody = skillsReadme;
  // Rewrite skill directory links: (idea-to-prd/) -> (/ai/skills/docs/idea-to-prd/)
  skillsBody = skillsBody.replace(/\]\(([a-z0-9-]+)\/\)/g, '](/ai/skills/docs/$1/)');
  // Rewrite shared-reference links (the index links to _shared/references/*). It
  // sits in no skill, so only the _shared forms apply; null currentSkill is fine
  // because the index has no same-skill/sibling references/ links.
  skillsBody = rewriteReferenceLinks(skillsBody, null);
  const skillsIndexMdx = generateGenericMdx(skillsBody, 'Agent Skills');
  ensureDir(join(DOCS_OUT, 'skills'));
  writeOut(join(DOCS_OUT, 'skills', 'index.mdx'), skillsIndexMdx);
  pageCount++;

  // Individual skill pages
  const skillDirs = readdirSync(join(ROOT, 'skills'), { withFileTypes: true })
    .filter(d => d.isDirectory())
    .map(d => d.name);

  const skillDocsDir = join(DOCS_OUT, 'skills', 'docs');
  ensureDir(skillDocsDir);

  for (const skillName of skillDirs) {
    const skillMdPath = join(ROOT, 'skills', skillName, 'SKILL.md');
    if (!existsSync(skillMdPath)) continue;

    const content = readFileSync(skillMdPath, 'utf-8');
    const mdx = generateSkillMdx(content, skillName, skillEntries[skillName]);
    if (mdx) {
      writeOut(join(skillDocsDir, `${skillName}.mdx`), mdx);
      pageCount++;
    }

    // Publish a page per references/*.md so links in SKILL.md resolve instead
    // of 404ing. Output: skills/docs/<skill>/references/<file>.mdx
    //   -> route /ai/skills/docs/<skill>/references/<file>/
    const refDir = join(ROOT, 'skills', skillName, 'references');
    if (existsSync(refDir)) {
      for (const refFile of findFiles(refDir, /\.md$/)) {
        const refSlug = basename(refFile, '.md');
        const refContent = readFileSync(refFile, 'utf-8');
        const refMdx = generateReferenceMdx(refContent, skillName, refSlug);
        const outDir = join(skillDocsDir, skillName, 'references');
        ensureDir(outDir);
        writeOut(join(outDir, `${refSlug}.mdx`), refMdx);
        pageCount++;
      }
    }
  }

  // Shared references (skills/_shared/references/*.md). This dir has no SKILL.md
  // so the loop above skips it, but many skills link to its conventions via the
  // _shared/ forms — publish a page per file so those links resolve. Output:
  // skills/docs/_shared/references/<file>.mdx -> /ai/skills/docs/_shared/references/<file>/
  const sharedRefDir = join(ROOT, 'skills', '_shared', 'references');
  if (existsSync(sharedRefDir)) {
    console.log('  📚 Generating shared reference pages...');
    for (const refFile of findFiles(sharedRefDir, /\.md$/)) {
      const refSlug = basename(refFile, '.md');
      const refContent = readFileSync(refFile, 'utf-8');
      const refMdx = generateReferenceMdx(refContent, '_shared', refSlug);
      const outDir = join(skillDocsDir, '_shared', 'references');
      ensureDir(outDir);
      writeOut(join(outDir, `${refSlug}.mdx`), refMdx);
      pageCount++;
    }
  }

  // ── 5. Skills changelog ────────────────────────────────────────
  const changelogPath = join(ROOT, 'skills', 'CHANGELOG.md');
  if (existsSync(changelogPath)) {
    console.log('  📜 Generating skills changelog page...');
    let changelog = readFileSync(changelogPath, 'utf-8');
    // Links are relative to skills/: README.md is the skills index
    changelog = changelog.replace(/\]\(README\.md\)/g, '](/ai/skills/)');
    const changelogMdx = generateGenericMdx(hardenMdxText(changelog), 'Skills Changelog');
    writeOut(join(DOCS_OUT, 'skills', 'changelog.mdx'), changelogMdx);
    pageCount++;
  }

  // ── 6. Worked examples ────────────────────────────────────────────
  const examplesDir = join(ROOT, 'examples');
  if (existsSync(examplesDir)) {
    console.log('  🧪 Generating worked example pages...');

    const examplesReadme = readFileSync(join(examplesDir, 'README.md'), 'utf-8');
    const examplesIndexMdx = generateGenericMdx(
      hardenMdxText(rewriteExampleLinks(examplesReadme, '')),
      'Worked Examples',
    );
    ensureDir(join(DOCS_OUT, 'examples'));
    writeOut(join(DOCS_OUT, 'examples', 'index.mdx'), examplesIndexMdx);
    pageCount++;

    for (const file of findFiles(examplesDir, /\.md$/)) {
      const rel = relative(examplesDir, file);
      if (rel === 'README.md') continue;
      const slug = basename(file, '.md');
      const dirPath = dirname(rel) === '.' ? '' : dirname(rel);
      const mdx = generateExampleMdx(readFileSync(file, 'utf-8'), dirPath, slug);
      const outDir = join(DOCS_OUT, 'examples', dirPath);
      ensureDir(outDir);
      writeOut(join(outDir, `${slug}.mdx`), mdx);
      pageCount++;
    }
  }

  // ── 7. Homepage ───────────────────────────────────────────────────
  libraryCounts.skills = skillsIndex.skills.length;
  const readmeContent = readFileSync(join(ROOT, 'README.md'), 'utf-8');
  writeOut(join(DOCS_OUT, 'index.mdx'), generateHomeMdx(readmeContent, libraryCounts));
  pageCount++;

  console.log(`✅ sync-docs: Generated ${pageCount} pages in src/content/docs/`);

  // ── 5. Machine-readable skill catalog ───────────────────────────────
  // Emit skills/index.json from each SKILL.md's frontmatter so discovery has a
  // structured source of truth instead of the drift-prone README table. This
  // file is committed to the repo; validate-skills.mjs fails CI if it ever
  // falls out of sync with the skills/ directory (see scripts/skills-index.mjs).
  writeFileSync(INDEX_PATH, serializeIndex(skillsIndex), 'utf-8');
  console.log(`📇 sync-docs: wrote ${INDEX_REL} (${skillsIndex.skills.length} skills)`);

  // Build-time guard: fail if any unrewritten relative .md link survived in the
  // generated MDX. Such a link 404s on the published site. This runs as part of
  // `bun run build` (and the CI validate job) so a missing rewrite rule breaks
  // the build loudly instead of shipping dead links.
  const brokenLinks = findUnrewrittenMdLinks(DOCS_OUT);
  if (brokenLinks.length > 0) {
    console.error(`\n❌ sync-docs: ${brokenLinks.length} unrewritten relative .md link(s) in generated MDX:`);
    for (const b of brokenLinks) {
      console.error(`   ${b.file}:${b.line}  →  ${b.target}`);
    }
    console.error('\nThese would 404 on the published site. Add a rewrite rule in sync-docs.mjs');
    console.error('(see rewriteReferenceLinks) or point the link at an absolute https:// URL.');
    process.exit(1);
  }
  console.log('🔗 sync-docs: link check passed — no unrewritten relative .md links.');
}

// Scan generated MDX for relative links whose target ends in .md — these never
// resolve on the site (the source .md files are not published). Absolute
// http(s) links ending in .md (e.g. a GitHub source URL) are allowed. Targets
// inside fenced code blocks are skipped: they are literal text, not live links.
function findUnrewrittenMdLinks(dir) {
  const offenders = [];
  for (const file of findFiles(dir, /\.mdx$/)) {
    const lines = readFileSync(file, 'utf-8').split('\n');
    let inFence = false;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^\s*(```|~~~)/.test(line)) { inFence = !inFence; continue; }
      if (inFence) continue;

      const targets = [];
      // Markdown links: ](target) — target runs up to whitespace or ')'
      for (const m of line.matchAll(/\]\(\s*([^)\s]+)/g)) targets.push(m[1]);
      // HTML attributes: href="target" / src="target"
      for (const m of line.matchAll(/\b(?:href|src)\s*=\s*"([^"]+)"/g)) targets.push(m[1]);

      for (const raw of targets) {
        const path = raw.replace(/[#?].*$/, '');       // drop #fragment / ?query
        if (!/\.md$/i.test(path)) continue;            // not a .md link
        if (/^https?:\/\//i.test(raw)) continue;       // external URL is fine
        offenders.push({ file: relative(DOCS_OUT, file), line: i + 1, target: raw });
      }
    }
  }
  return offenders;
}


function writeOut(path, content) {
  ensureDir(dirname(path));
  writeFileSync(path, content, 'utf-8');
}

main();
