import { describe, expect, it } from 'vitest';
import { ELK_DISABLED_MESSAGE } from '../src/renderer/shims/elkjs';
import { renderMermaidDiagrams } from '../src/renderer/mermaid';

describe('localized runtime errors', () => {
  it('shows a Chinese ELK-disabled message without English UI copy', () => {
    expect(ELK_DISABLED_MESSAGE).toContain('ELK');
    expect(ELK_DISABLED_MESSAGE).toContain('许可证');
    expect(ELK_DISABLED_MESSAGE).not.toMatch(/disabled|licensing|layout engine/i);
  });

  it('shows a Chinese status when Mermaid is disabled', async () => {
    document.body.innerHTML =
      '<div data-mermaid-index="0"><p class="md-mermaid-status"></p></div>';

    await renderMermaidDiagrams(
      document,
      [{ index: 0, code: 'graph TD; A-->B;' }],
      false,
    );

    expect(document.querySelector('.md-mermaid-status')?.textContent).toBe(
      'Mermaid 图表已在设置中关闭。',
    );
    expect(document.querySelector('.md-mermaid--disabled')).not.toBeNull();
  });
});
