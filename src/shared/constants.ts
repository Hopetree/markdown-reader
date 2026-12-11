/** Storage key holding the single settings record in chrome.storage.local. */
export const APP_NAME = 'Markdown Reader';
export const SETTINGS_STORAGE_KEY = 'settings';

/** Version of the persisted settings shape. Bump only with a migration. */
export const SETTINGS_SCHEMA_VERSION = 1 as const;

/** Extensions treated as Markdown when a local file is opened or dropped. */
export const MARKDOWN_EXTENSIONS = ['.md', '.markdown', '.mdown', '.mkd'] as const;

/** Hard cap for rendering. Larger files are left untouched / rejected with a message. */
export const MAX_FILE_BYTES = 5 * 1024 * 1024;

/** Extension pages (relative to the extension root). */
export const VIEWER_PAGE = 'viewer.html';
export const OPTIONS_PAGE = 'options.html';

/** Root element created by the content script on a Markdown file page. */
export const CONTENT_ROOT_ID = 'md-reader-root';

/** Attribute marking a document already processed by the content script. */
export const CONTENT_RENDERED_ATTRIBUTE = 'data-md-reader-processed';

/** Upper bound for a runtime message round-trip. */
export const MESSAGE_TIMEOUT_MS = 10_000;
