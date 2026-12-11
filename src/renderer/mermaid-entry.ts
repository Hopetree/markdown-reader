/**
 * Separate ES-module bundle for Mermaid, loaded on demand by the content
 * script and the viewer via chrome.runtime.getURL('mermaid.js').
 * Keeping it out of content.js avoids parsing a multi-megabyte renderer on
 * every Markdown page that has no diagrams.
 */
export { default } from 'mermaid';
