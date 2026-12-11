/**
 * Stub for `elkjs`, which Mermaid uses for its ELK layout engine.
 *
 * elkjs is dual-licensed EPL-2.0 OR GPL-3.0-or-later. This project only accepts
 * MIT/Apache-2.0/BSD/ISC dependencies, so the ELK bundle is replaced with this
 * stub at build time and Mermaid is configured with `layout: 'dagre'`.
 * Diagrams that hard-require ELK show a readable error instead of rendering.
 */
const ELK_DISABLED_MESSAGE =
  '当前构建因许可证原因禁用了 ELK 布局；请改用支持 dagre 布局的图表类型。';

export default class ELK {
  constructor() {
    throw new Error(ELK_DISABLED_MESSAGE);
  }
}

export { ELK_DISABLED_MESSAGE };
