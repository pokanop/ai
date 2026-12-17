#!/usr/bin/env bun
// Offline markdown link checker: verifies that relative links in source .md
// files point at files or directories that exist on disk, and that no file
// links to an external URL known to be dead (see KNOWN_DEAD_EXTERNAL_LINKS).
// Other external URLs, mailto:, anchors, and absolute /ai/ site paths are
// ignored so CI never depends on the network. Dependency-free (fs/path
// only), like the other validation scripts.

import { readdirSync, statSync, existsSync, readFileSync } from 'node:fs';
import { join, dirname, resolve, sep } from 'node:path';

const ROOT = resolve(dirname(new URL(import.meta.url).pathname), '..');
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', '.astro', 'public', 'src']);

function collectMarkdown(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      if (!SKIP_DIRS.has(entry)) collectMarkdown(full, out);
    } else if (entry.endsWith('.md')) {
      out.push(full);
    }
  }
  return out;
}

// External URLs are not probed, but one kind is dead on arrival and can be
// caught offline: a link to a repo feature that is switched off 404s for
// everyone. pokanop/ai does not enable Discussions (POK-921), and README
// templates often ship a "Join Discussion" footer link, so fail the check
// here rather than on the live site. Remove an entry once its feature is on.
const KNOWN_DEAD_EXTERNAL_LINKS = [
  /^https?:\/\/github\.com\/pokanop\/ai\/discussions(?:[/?#]|$)/i,
];

// Exported for check-links.test.mjs. This is the predicate alone; whether a
// given markdown form reaches it depends on the parser in the main loop below.
export function isKnownDeadExternalLink(target) {
  return KNOWN_DEAD_EXTERNAL_LINKS.some(re => re.test(target));
}

const LINK_RE = /\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;

// `import.meta.main` is Bun's "this file is the entrypoint" flag, so importing
// the module from a test does not run the scan or touch process.exit.
if (import.meta.main) {
  let failures = 0;
  for (const file of collectMarkdown(ROOT)) {
    const rel = file.slice(ROOT.length + sep.length);
    // Strip fenced code blocks and inline code spans so example links inside
    // code aren't treated as real links.
    const text = readFileSync(file, 'utf8')
      .replace(/```[\s\S]*?```/g, '')
      .replace(/`[^`\n]*`/g, '');
    for (const match of text.matchAll(LINK_RE)) {
      let target = match[1];
      if (/^(https?:|mailto:|#|\/)/i.test(target)) {
        if (isKnownDeadExternalLink(target)) {
          failures++;
          console.error(`Dead external link in ${rel}: ${match[1]}`);
        }
        continue;
      }
      target = target.split('#')[0];
      if (!target) continue;
      target = decodeURIComponent(target);
      const resolved = resolve(dirname(file), target);
      if (!existsSync(resolved)) {
        failures++;
        console.error(`Broken link in ${rel}: ${match[1]}`);
      }
    }
  }

  if (failures > 0) {
    console.error(`\n${failures} broken link(s) found.`);
    process.exit(1);
  }
  console.log('All markdown links resolve.');
}
