/**
 * Heading outline for the reader. Kept free of Chrome APIs so it can be unit
 * tested in jsdom.
 */

export interface OutlineEntry {
  id: string;
  level: number;
  text: string;
}

/** Turns heading text into a stable, URL-safe id (Unicode letters kept). */
export function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * Assigns unique ids to every heading under `root` and returns the outline in
 * document order. Existing ids are replaced so switching documents cannot
 * leave duplicate anchors behind.
 */
export function collectOutline(root: ParentNode): OutlineEntry[] {
  const headings = Array.from(
    root.querySelectorAll<HTMLHeadingElement>('h1, h2, h3, h4, h5, h6'),
  );
  const used = new Set<string>();

  return headings.map((heading, index) => {
    const text = (heading.textContent ?? '').trim();
    const base = slugifyHeading(text) || `section-${index + 1}`;
    let id = base;
    let suffix = 2;
    while (used.has(id)) {
      id = `${base}-${suffix}`;
      suffix += 1;
    }
    used.add(id);
    heading.id = id;

    return {
      id,
      level: Number(heading.tagName.slice(1)),
      text: text || `Section ${index + 1}`,
    };
  });
}
