/** Collect a complete desktop release and verify updater hashes before upload. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const yaml = require('js-yaml');

const artifacts = path.resolve(process.argv[2] || 'build-artifacts');
const output = path.resolve(process.argv[3] || 'release-assets');
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
if (fs.existsSync(output)) throw new Error('Output directory already exists; use a new directory');
const scope = process.env.TOKEASE_RELEASE_SCOPE || 'all';
if (!['all', 'without-macos-arm64'].includes(scope)) throw new Error(`Unsupported release scope: ${scope}`);

const targets = [
  ['macos-x64', 'mac', 'x64', ['dmg', 'zip'], 'latest-mac.yml', 'latest-mac.yml'],
  ['macos-arm64', 'mac', 'arm64', ['dmg', 'zip'], 'latest-mac.yml', 'latest-arm64-mac.yml'],
  ['windows-x64', 'win', 'x64', ['exe'], 'latest.yml', 'latest.yml'],
  ['windows-arm64', 'win', 'arm64', ['exe'], 'latest.yml', 'latest-win-arm64.yml'],
  ['linux-x64', 'linux', 'x64', ['deb'], 'latest-linux.yml', 'latest-linux.yml'],
  ['linux-arm64', 'linux', 'arm64', ['deb'], 'latest-linux-arm64.yml', 'latest-linux-arm64.yml'],
];
const copies = new Map();
for (const [platform, os, arch, extensions, inputManifest, outputManifest] of targets) {
  if (scope === 'without-macos-arm64' && platform === 'macos-arm64') continue;
  const dir = path.join(artifacts, `tokease-app-${platform}`);
  // electron-builder uses Debian's architecture name in .deb artifact filenames.
  const artifactArch = os === 'linux' && arch === 'x64' ? 'amd64' : arch;
  const files = extensions.map((ext) => `${pkg.name}-${pkg.version}-${os}-${artifactArch}.${ext}`);
  for (const file of files) {
    const source = path.join(dir, file);
    if (!fs.lstatSync(source).isFile() || fs.statSync(source).size === 0) throw new Error(`Missing installer: ${file}`);
    copies.set(file, source);
  }
  const manifestPath = path.join(dir, inputManifest);
  const manifest = yaml.load(fs.readFileSync(manifestPath, 'utf8'));
  if (manifest?.version !== pkg.version || !Array.isArray(manifest.files) || !manifest.files.length) {
    throw new Error(`Invalid updater metadata: ${manifestPath}`);
  }
  for (const file of manifest.files) {
    if (!files.includes(file.url)) throw new Error(`Unexpected updater asset: ${file.url}`);
    const data = fs.readFileSync(path.join(dir, file.url));
    if (crypto.createHash('sha512').update(data).digest('base64') !== file.sha512) {
      throw new Error(`Updater checksum mismatch: ${file.url}`);
    }
  }
  copies.set(outputManifest, manifestPath);
}
// All validation happens before creating a reviewable output directory.
fs.mkdirSync(output, { recursive: true });
const checksums = [];
for (const [name, source] of [...copies].sort(([a], [b]) => a.localeCompare(b))) {
  fs.copyFileSync(source, path.join(output, name));
  const digest = crypto.createHash('sha256').update(fs.readFileSync(source)).digest('hex');
  checksums.push(`${digest}  ${name}`);
}
fs.writeFileSync(path.join(output, 'SHA256SUMS'), `${checksums.join('\n')}\n`);
console.log(`Validated ${copies.size} release files for ${pkg.name} ${pkg.version}; scope: ${scope}`);
