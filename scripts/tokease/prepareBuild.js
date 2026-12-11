/** Prepare updater metadata for a Tokease fork without embedding credentials. */
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(process.argv[2] || '.');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
if (pkg.name !== 'tokease-app') throw new Error('Expected package name tokease-app');
if (process.env.GITHUB_REF_TYPE === 'tag' && process.env.GITHUB_REF_NAME !== `v${pkg.version}`) {
  throw new Error(`Release tag must match package.json: v${pkg.version}`);
}

const repo = process.env.TOKEASE_RELEASE_REPO?.trim();
if (repo) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || repo.toLowerCase() === 'iofficeai/aionui') {
    throw new Error('TOKEASE_RELEASE_REPO must identify your own GitHub fork');
  }
  const configPath = path.join(root, 'packages/desktop/electron-builder.yml');
  const config = fs.readFileSync(configPath, 'utf8');
  if (!/^publish: null$/m.test(config)) throw new Error('Expected unconfigured publish settings');
  fs.writeFileSync(
    configPath,
    config.replace(
      /^publish: null$/m,
      `publish:\n  provider: generic\n  url: https://github.com/${repo}/releases/latest/download`
    )
  );
}
console.log(`Preparing ${pkg.name} ${pkg.version}; updates ${repo ? `from ${repo}` : 'disabled'}`);
