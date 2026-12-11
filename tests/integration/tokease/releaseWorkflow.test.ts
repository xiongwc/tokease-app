import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const root = resolve(__dirname, '../../..');
const sandboxes: string[] = [];
afterEach(() => sandboxes.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

function sandbox() {
  const dir = mkdtempSync(join(tmpdir(), 'tokease-release-'));
  sandboxes.push(dir);
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'tokease-app', version: '2.2.2' }));
  mkdirSync(join(dir, 'packages/desktop'), { recursive: true });
  writeFileSync(join(dir, 'packages/desktop/electron-builder.yml'), 'productName: tokease-app\npublish: null\n');
  return dir;
}

function run(script: string, cwd: string, env: Record<string, string> = {}) {
  return spawnSync(process.execPath, [resolve(root, 'scripts/tokease', script)], {
    cwd,
    env: { ...process.env, TOKEASE_RELEASE_REPO: '', TOKEASE_RELEASE_SCOPE: '', GITHUB_REF_TYPE: '', ...env },
    encoding: 'utf8',
  });
}

describe('Tokease release configuration', () => {
  it('configures updates from the fork without copying an API key into the installer', () => {
    const dir = sandbox();
    const result = run('prepareBuild.js', dir, { TOKEASE_RELEASE_REPO: 'example/tokease-app' });
    expect(result.status).toBe(0);
    expect(readFileSync(join(dir, 'packages/desktop/electron-builder.yml'), 'utf8')).toContain(
      'https://github.com/example/tokease-app/releases/latest/download'
    );
  });

  it.each(['iOfficeAI/AionUi', 'https://github.com/example/tokease-app', 'example/repo\nsecret: value'])(
    'rejects an unsafe or upstream repository: %s',
    (repo) => {
      const dir = sandbox();
      expect(run('prepareBuild.js', dir, { TOKEASE_RELEASE_REPO: repo }).status).not.toBe(0);
      expect(readFileSync(join(dir, 'packages/desktop/electron-builder.yml'), 'utf8')).toContain('publish: null');
    }
  );

  it('rejects a release tag that disagrees with the packaged version', () => {
    expect(run('prepareBuild.js', sandbox(), { GITHUB_REF_TYPE: 'tag', GITHUB_REF_NAME: 'v9.0.0' }).status).not.toBe(0);
  });
});

function createArtifacts(dir: string) {
  for (const [platform, os, manifest] of [
    ['macos', 'mac', 'latest-mac.yml'],
    ['windows', 'win', 'latest.yml'],
    ['linux', 'linux', 'latest-linux.yml'],
  ]) {
    for (const arch of ['x64', 'arm64']) {
      const target = join(dir, 'build-artifacts', `tokease-app-${platform}-${arch}`);
      mkdirSync(target, { recursive: true });
      const extensions = os === 'mac' ? ['dmg', 'zip'] : [os === 'win' ? 'exe' : 'deb'];
      const entries = extensions.map((ext) => {
        const artifactArch = os === 'linux' && arch === 'x64' ? 'amd64' : arch;
        const name = `tokease-app-2.2.2-${os}-${artifactArch}.${ext}`;
        const data = Buffer.from(name);
        writeFileSync(join(target, name), data);
        return `  - url: ${name}\n    sha512: ${createHash('sha512').update(data).digest('base64')}`;
      });
      const name = os === 'linux' && arch === 'arm64' ? 'latest-linux-arm64.yml' : manifest;
      writeFileSync(join(target, name), `version: 2.2.2\nfiles:\n${entries.join('\n')}\n`);
    }
  }
}

describe('Tokease release completeness', () => {
  it('requires an explicit scope before accepting a release without Apple Silicon', () => {
    const dir = sandbox();
    createArtifacts(dir);
    rmSync(join(dir, 'build-artifacts/tokease-app-macos-arm64'), { recursive: true });
    expect(run('collectRelease.js', dir).status).not.toBe(0);
    const result = run('collectRelease.js', dir, { TOKEASE_RELEASE_SCOPE: 'without-macos-arm64' });
    expect(result.status, result.stderr).toBe(0);
    expect(readFileSync(join(dir, 'release-assets/SHA256SUMS'), 'utf8').trim().split('\n')).toHaveLength(11);
  });

  it('still rejects missing Windows installers when Apple Silicon is explicitly omitted', () => {
    const dir = sandbox();
    createArtifacts(dir);
    rmSync(join(dir, 'build-artifacts/tokease-app-windows-x64/tokease-app-2.2.2-win-x64.exe'));
    expect(run('collectRelease.js', dir, { TOKEASE_RELEASE_SCOPE: 'without-macos-arm64' }).status).not.toBe(0);
    expect(existsSync(join(dir, 'release-assets'))).toBe(false);
  });

  it('rejects unknown platform scopes', () => {
    const dir = sandbox();
    createArtifacts(dir);
    expect(run('collectRelease.js', dir, { TOKEASE_RELEASE_SCOPE: 'skip-everything' }).status).not.toBe(0);
    expect(existsSync(join(dir, 'release-assets'))).toBe(false);
  });

  it('preserves Debian amd64 installer names and the matching updater URL', () => {
    const dir = sandbox();
    createArtifacts(dir);
    const result = run('collectRelease.js', dir);
    expect(result.status, result.stderr).toBe(0);
    expect(existsSync(join(dir, 'release-assets/tokease-app-2.2.2-linux-amd64.deb'))).toBe(true);
    expect(readFileSync(join(dir, 'release-assets/latest-linux.yml'), 'utf8')).toContain(
      'tokease-app-2.2.2-linux-amd64.deb'
    );
  });

  it('collects all six platforms with distinct updater channels and SHA256 checksums', () => {
    const dir = sandbox();
    createArtifacts(dir);
    const result = run('collectRelease.js', dir);
    expect(result.status, result.stderr).toBe(0);
    expect(existsSync(join(dir, 'release-assets/latest-arm64-mac.yml'))).toBe(true);
    expect(readFileSync(join(dir, 'release-assets/SHA256SUMS'), 'utf8').trim().split('\n')).toHaveLength(14);
  });

  it('refuses a partial release when a Windows installer is missing', () => {
    const dir = sandbox();
    createArtifacts(dir);
    rmSync(join(dir, 'build-artifacts/tokease-app-windows-x64/tokease-app-2.2.2-win-x64.exe'));
    expect(run('collectRelease.js', dir).status).not.toBe(0);
    expect(existsSync(join(dir, 'release-assets'))).toBe(false);
  });

  it('rejects updater metadata whose checksum no longer matches the installer', () => {
    const dir = sandbox();
    createArtifacts(dir);
    writeFileSync(join(dir, 'build-artifacts/tokease-app-macos-x64/tokease-app-2.2.2-mac-x64.zip'), 'changed');
    expect(run('collectRelease.js', dir).status).not.toBe(0);
    expect(existsSync(join(dir, 'release-assets'))).toBe(false);
  });
});
