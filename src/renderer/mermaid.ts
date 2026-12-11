import type { MermaidDiagram } from './markdown';

type MermaidModule = typeof import('mermaid');
type MermaidInstance = MermaidModule['default'];

let mermaidPromise: Promise<MermaidInstance> | null = null;
let renderSequence = 0;

/**
 * Loads Mermaid lazily and configures it once.
 * `securityLevel: 'strict'` keeps labels as text (no raw HTML/click handlers),
 * and `layout: 'dagre'` avoids the EPL/GPL-licensed ELK bundle.
 */
export function loadMermaid(): Promise<MermaidInstance> {
  mermaidPromise ??= import(/* @vite-ignore */ chrome.runtime.getURL('mermaid.js'))
    .then((module: { default: MermaidInstance }) => {
      const mermaid = module.default;
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        theme: 'default',
        layout: 'dagre',
        suppressErrorRendering: true,
        fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
      });
      return mermaid;
    })
    .catch((error: unknown) => {
      // Allow a later attempt to retry after a transient chunk-load failure.
      mermaidPromise = null;
      throw error;
    });

  return mermaidPromise;
}

function setStatus(container: HTMLElement, message: string): void {
  const status = container.querySelector<HTMLElement>('.md-mermaid-status');
  if (status !== null) {
    status.textContent = message;
  }
}

function errorText(error: unknown): string {
  if (error instanceof Error && error.message !== '') {
    return error.message;
  }
  return typeof error === 'string' ? error : 'unknown rendering error';
}

/**
 * Replaces each Mermaid placeholder's source view with the rendered SVG.
 * On failure the escaped source remains visible and a readable error is shown.
 * Never throws: a broken diagram must not break the rest of the document.
 */
export async function renderMermaidDiagrams(
  root: ParentNode,
  diagrams: readonly MermaidDiagram[],
  enabled: boolean,
): Promise<void> {
  if (diagrams.length === 0) {
    return;
  }

  const placeholders = diagrams
    .map((diagram) =>
      root.querySelector<HTMLElement>(`[data-mermaid-index="${diagram.index}"]`),
    )
    .filter((element): element is HTMLElement => element !== null);

  if (!enabled) {
    for (const element of placeholders) {
      element.classList.add('md-mermaid--disabled');
      setStatus(element, 'Mermaid diagrams are disabled in settings.');
    }
    return;
  }

  let mermaid: MermaidInstance;
  try {
    mermaid = await loadMermaid();
  } catch (error) {
    for (const element of placeholders) {
      element.classList.add('md-mermaid--error');
      setStatus(element, `Could not load the diagram renderer: ${errorText(error)}`);
    }
    return;
  }

  for (const diagram of diagrams) {
    const element = root.querySelector<HTMLElement>(
      `[data-mermaid-index="${diagram.index}"]`,
    );
    if (element === null) {
      continue;
    }

    renderSequence += 1;
    const renderId = `md-mermaid-${Date.now()}-${renderSequence}`;
    try {
      setStatus(element, 'Rendering diagram…');
      const { svg } = await mermaid.render(renderId, diagram.code);
      element.innerHTML = svg;
      element.classList.add('md-mermaid--rendered');
    } catch (error) {
      element.classList.add('md-mermaid--error');
      setStatus(element, `Diagram error: ${errorText(error)}`);
    }
  }
}
