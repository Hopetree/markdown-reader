import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();

async function readJson(path: string): Promise<Record<string, unknown>> {
  return JSON.parse(await readFile(join(root, path), 'utf8')) as Record<string, unknown>;
}

describe('manifest.json', () => {
  it('declares Manifest V3 and a module service worker', async () => {
    const manifest = await readJson('manifest.json');
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.background).toMatchObject({ service_worker: 'background.js', type: 'module' });
  });

  it('requests only storage and file URL access', async () => {
    const manifest = await readJson('manifest.json');
    expect(manifest.permissions).toEqual(['storage']);
    expect(manifest.host_permissions).toEqual(['file:///*']);
    expect(JSON.stringify(manifest)).not.toContain('<all_urls>');
  });

  it('wires every UI entry point and content script', async () => {
    const manifest = await readJson('manifest.json');
    expect(manifest.action).toMatchObject({ default_popup: 'popup.html' });
    expect(manifest.options_ui).toMatchObject({ page: 'options.html', open_in_tab: true });
    expect(manifest.content_scripts).toEqual([
      expect.objectContaining({
        matches: ['file:///*'],
        js: ['content.js'],
        css: ['content.css'],
        all_frames: false,
      }),
    ]);
    expect(manifest.web_accessible_resources).toEqual([
      { resources: ['mermaid.js'], matches: ['file:///*'] },
    ]);
  });

  it('has all four icon sizes', async () => {
    const manifest = await readJson('manifest.json');
    expect(Object.keys(manifest.icons as object).sort()).toEqual(['128', '16', '32', '48']);
  });

  it('keeps a strict extension CSP', async () => {
    const manifest = await readJson('manifest.json');
    const csp = (manifest.content_security_policy as { extension_pages?: string }).extension_pages;
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toMatch(/unsafe-eval|unsafe-inline/);
  });
});

describe('package.json', () => {
  it('pins every dependency to an exact version', async () => {
    const pkg = await readJson('package.json');
    const groups = ['dependencies', 'devDependencies'] as const;
    for (const group of groups) {
      for (const [name, version] of Object.entries(pkg[group] as Record<string, string>)) {
        expect(version, `${name} must be exact`).toMatch(/^\d+\.\d+\.\d+$/);
      }
    }
  });

  it('exposes the required scripts', async () => {
    const pkg = await readJson('package.json');
    const scripts = pkg.scripts as Record<string, string>;
    for (const name of ['typecheck', 'test', 'build', 'zip', 'dev', 'version:check', 'release']) {
      expect(scripts[name], `missing script ${name}`).toBeTruthy();
    }
  });
});

describe('CI workflow static checks', () => {
  it('uses the repository scripts and pins actions to full SHAs', async () => {
    const workflow = await readFile(join(root, '.github/workflows/ci.yml'), 'utf8');
    for (const command of [
      'npm ci',
      'npm run typecheck',
      'npm test',
      'npm run build',
      'npm run zip',
      'npm run version:check',
      'npm run release',
    ]) {
      expect(workflow).toContain(command);
    }
    for (const line of workflow.split('\n').filter((entry) => entry.trim().startsWith('uses:'))) {
      expect(line).toMatch(/@[0-9a-f]{40}\s+#/);
    }
  });

  it('runs only on push, pull_request and v* tags, with write access limited to release', async () => {
    const workflow = await readFile(join(root, '.github/workflows/ci.yml'), 'utf8');
    expect(workflow).toContain('pull_request:');
    expect(workflow).toContain("tags:\n      - 'v*'");
    expect(workflow).toContain('contents: read');
    expect(workflow).toContain('contents: write');
    expect(workflow).toContain("if: startsWith(github.ref, 'refs/tags/v')");
  });

  it('pins a Node version and never hardcodes the extension version', async () => {
    const workflow = await readFile(join(root, '.github/workflows/ci.yml'), 'utf8');
    expect(workflow).toContain("node-version: '22.20.0'");
    expect(workflow).not.toMatch(/markdown-reader-0\.\d+\.\d+\.zip/);
  });
});
