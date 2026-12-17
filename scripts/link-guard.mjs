// link-guard.mjs - build-time guards for links that would 404 on the published site.
//
// The site (https://pokanop.github.io/ai/) serves only the routes sync-docs.mjs
// generates plus public/assets/. The source tree is not published, so a link
// left relative to its source .md file — ](LICENSE), ](NOTICE), ](.github/) —
// resolves against the page URL and 404s. sync-docs.mjs rewrites the forms it
// knows (escapeForMdx, rewriteReferenceLinks, rewriteExampleLinks); two guards
// fail the build for anything that still slipped through:
//
//   findUnresolvedMdxLinks(docsDir)   runs at the end of `bun run sync` on the
//                                     generated MDX. The site isn't built yet,
//                                     so it can't resolve targets; it flags
//                                     every link that isn't external, an anchor,
//                                     a /ai/ site path, or on the allowlist
//                                     below. Install-free, so CI's validate
//                                     job catches a missing rewrite rule at PR
//                                     time.
//   findUnresolvedHtmlLinks(distDir)  runs after `astro build` (see
//                                     check-dist-links.mjs) over dist/**/*.html.
//                                     It resolves each local href/src against
//                                     the files Astro wrote, so it is ground
//                                     truth: no allowlist, and it also sees the
//                                     links Starlight and the page components
//                                     render.
//
// Kept apart from sync-docs.mjs (which runs the whole sync on import) so the
// guards can be unit-tested: see link-guard.test.mjs. Standard fs/path only.

import { readFileSync, readdirSync, statSync, existsSync } from 'fs';
import { join, dirname, relative, resolve, sep } from 'path';

// astro.config.mjs `base`: the site is served from /ai on GitHub Pages.
export const SITE_BASE = '/ai';

// What a link target is, by form alone:
//   absolute  has a scheme (https:, mailto:, data:, …) or is protocol-relative
//             (//host/…) — never this site's path
//   anchor    starts with # — stays on the page
//   internal  a /ai/ site path — on-site by construction
//   relative  anything else. Resolved against the page URL (or the host root
//             when it starts with /) when rendered, so whether it lands on a
//             published page depends on where the page sits — including
//             /root paths outside /ai/, which leave the site on GitHub Pages.
export function classifyLinkTarget(raw) {
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) return 'absolute';
  if (raw.startsWith('//')) return 'absolute';
  if (raw.startsWith('#')) return 'anchor';
  if (raw === SITE_BASE || raw.startsWith(`${SITE_BASE}/`)) return 'internal';
  return 'relative';
}

// Relative forms known to resolve on the published site, each scoped to the
// pages it is known to resolve from (the page is the file path relative to
// docsDir, with forward slashes). The page pattern is part of the entry, not
// just the target: ../x/ from /ai/skills/docs/a/ lands on the sibling skill,
// from /ai/skills/ it lands nowhere. The post-build check is what proves these
// right; a new entry needs a page in dist/ it actually resolves from.
//   ../<skill>/   a SKILL.md linking to a sibling skill; skill pages sit at
//                 /ai/skills/docs/<skill>/, so ../<skill>/ is the sibling.
const KNOWN_RESOLVING_RELATIVE_LINKS = [
  { page: /^skills\/docs\/[^/]+\.mdx$/, target: /^\.\.\/[a-z0-9-]+\/$/ },
];

function findFiles(dir, pattern, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) findFiles(path, pattern, out);
    else if (pattern.test(entry.name)) out.push(path);
  }
  return out;
}

const toPosix = path => path.split(sep).join('/');

// Deterministic diagnostics: readdirSync order varies by filesystem.
const byPage = (a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : (a.line ?? 0) - (b.line ?? 0));

// Scan generated MDX for link targets that would not resolve on the published
// site: anything relative that no rewrite rule turned into a /ai/ path or an
// absolute URL, unless it is on the allowlist above. Returns { file, line,
// target } per offender. Targets inside fenced code blocks and inline code
// spans are skipped: they are literal text, not live links.
export function findUnresolvedMdxLinks(docsDir) {
  const offenders = [];
  for (const file of findFiles(docsDir, /\.mdx$/)) {
    const page = toPosix(relative(docsDir, file));
    const lines = readFileSync(file, 'utf-8').split('\n');
    let inFence = false;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^\s*(```|~~~)/.test(line)) { inFence = !inFence; continue; }
      if (inFence) continue;
      // Inline code spans are literal text too: an example link shown in
      // backticks is not a live one.
      const prose = line.replace(/`[^`]*`/g, '');

      const targets = [];
      // Markdown links and images: ](target) — target runs up to whitespace or ')'
      for (const m of prose.matchAll(/\]\(\s*([^)\s]+)/g)) targets.push(m[1]);
      // HTML attributes: href="target" / src="target"
      for (const m of prose.matchAll(/\b(?:href|src)\s*=\s*"([^"]+)"/g)) targets.push(m[1]);

      for (const raw of targets) {
        if (resolvesByForm(raw, page)) continue;
        offenders.push({ file: page, line: i + 1, target: raw });
      }
    }
  }
  return offenders.sort(byPage);
}

function resolvesByForm(raw, page) {
  const path = raw.replace(/[#?].*$/, '');            // drop #fragment / ?query
  // Classify the stripped path so a site path carrying an anchor or query
  // (/ai#top, /ai?from=nav) is still a site path, as resolveInDist sees it;
  // a bare anchor is kept as is, since stripping would leave nothing.
  if (raw.startsWith('#') || classifyLinkTarget(path) !== 'relative') return true;
  return KNOWN_RESOLVING_RELATIVE_LINKS.some(e => e.page.test(page) && e.target.test(path));
}

// Scan built HTML for local href/src targets and resolve each one against the
// files Astro wrote. GitHub Pages serves /ai/<route>/ from <route>/index.html
// and /ai/<file> from <file>; a path outside /ai/ leaves the site. Returns
// { file, target } per distinct offender on a page (file is relative to
// distDir). Throws when distDir holds no HTML: an empty dist/ would otherwise
// pass vacuously.
//
// Boundary: this reads double-quoted href/src only. Astro and the page
// components emit nothing else — no srcset, single-quoted attributes or
// url() — so none is parsed; extend the regex here if that ever changes.
export function findUnresolvedHtmlLinks(distDir) {
  const root = resolve(distDir);                     // no trailing slash, so the containment check in resolveInDist is exact
  const pages = findFiles(root, /\.html$/);
  if (pages.length === 0) throw new Error(`no .html files under ${root} — did astro build run?`);
  const offenders = [];
  for (const page of pages) {
    const seen = new Set();
    for (const m of readFileSync(page, 'utf-8').matchAll(/\b(?:href|src)\s*=\s*"([^"]*)"/g)) {
      const target = m[1];
      const kind = classifyLinkTarget(target);
      if (kind === 'absolute' || kind === 'anchor') continue;
      const key = `${page}\u0000${target}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (resolveInDist(root, page, target)) continue;
      offenders.push({ file: toPosix(relative(root, page)), target });
    }
  }
  return offenders.sort(byPage);
}

// The built file a local link target leads to, or null if it leads off the
// site or to nothing.
function resolveInDist(distDir, page, raw) {
  let path = raw.replace(/[?#].*$/, '');              // drop #fragment / ?query
  try { path = decodeURIComponent(path); } catch { /* not valid percent-encoding; check it as written */ }
  // A host-root path is on the site only under /ai/ (the base). Anything else
  // from the root — /favicon.png with the base forgotten — lives beside it,
  // whatever file of that name happens to exist under dist/.
  if (path.startsWith('/') && classifyLinkTarget(path) !== 'internal') return null;
  // Under /ai/ the base is stripped to map onto dist/; with no leading / the
  // path is relative to the page's directory.
  const abs = path.startsWith('/') ? join(distDir, path.slice(SITE_BASE.length)) : resolve(dirname(page), path);
  // ../ from the root page, or a /ai/../ that join normalises away, climbs
  // out of dist/ to sit beside the built site, not in it.
  if (abs !== distDir && !abs.startsWith(distDir + sep)) return null;
  // Directory routes: /foo/ is served from foo/index.html. A path without a
  // trailing slash may be a file (/favicon.png) or a route GitHub Pages
  // redirects (/foo -> /foo/), so accept either.
  const candidates = path.endsWith('/') ? [join(abs, 'index.html')] : [abs, join(abs, 'index.html')];
  return candidates.find(c => existsSync(c) && statSync(c).isFile()) || null;
}
