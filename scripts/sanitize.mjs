// sanitize.mjs - escaping helpers for the generated .mdx pages.
//
// Kept apart from sync-docs.mjs (which runs the whole sync on import) so the
// helpers can be unit-tested: see sanitize.test.mjs.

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
