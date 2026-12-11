/**
 * Stub for `elkjs`, which Mermaid uses for its ELK layout engine.
 *
 * elkjs is dual-licensed EPL-2.0 OR GPL-3.0-or-later. This project only accepts
 * MIT/Apache-2.0/BSD/ISC dependencies, so the ELK bundle is replaced with this
 * stub at build time and Mermaid is configured with `layout: 'dagre'`.
 * Diagrams that hard-require ELK show a readable error instead of rendering.
 */
const ELK_DISABLED_MESSAGE =
  'ELK layout is disabled in this build for licensing reasons. Use a diagram type that supports the dagre layout.';

export default class ELK {
  constructor() {
    throw new Error(ELK_DISABLED_MESSAGE);
  }
}

export { ELK_DISABLED_MESSAGE };
