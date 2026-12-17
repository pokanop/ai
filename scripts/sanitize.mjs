// sanitize.mjs - escaping helpers for the generated .mdx pages.
//
// Kept apart from sync-docs.mjs (which runs the whole sync on import) so the
// helpers can be unit-tested: see sanitize.test.mjs. Everything here is pure
// string handling with no imports: CI runs `bun run test` and `bun run sync`
// without `bun install`.

// Serialise a string as a YAML double-quoted scalar for generated frontmatter.
// JSON string syntax is a subset of YAML's double-quoted style, so
// JSON.stringify escapes everything that needs it — the backslash as well as
// the quote. Escaping only `"` lets a source backslash merge with the next
// character into a YAML escape sequence, or a trailing one swallow the closing
// quote and break out of the scalar.
export function yamlString(str) {
  return JSON.stringify(str);
}

// Remove HTML comments, which are invalid in MDX. A single pass is not enough:
// deleting a comment can splice a new opener together from the text around it
// ("<!<!-- x -->-- y -->"), so repeat until nothing more matches.
export function stripHtmlComments(text) {
  let previous;
  do {
    previous = text;
    text = text.replace(/<!--[\s\S]*?-->\n?/g, '');
  } while (text !== previous);
  return text;
}

// Fix up a block of source markdown so MDX accepts it and every relative link
// resolves on the published site. The site is served from /ai/ and only the
// generated routes and public/assets/ exist there, so a link left relative to
// the source file 404s. Each rule below targets one form the source .md files
// use; a form that slips through is a dead link, and the build-time guard in
// link-guard.mjs (findUnresolvedMdxLinks) fails the build on any it finds.
export function escapeForMdx(content) {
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
  // Rewrite LICENSE -> the file on GitHub. It has no .md extension so the
  // build-time .md guard never saw it, and it is not published on the site.
  fixed = fixed.replace(/\]\(LICENSE\)/g, '](https://github.com/pokanop/ai/blob/main/LICENSE)');
  return fixed;
}
