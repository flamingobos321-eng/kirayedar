const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createRequire } = require('node:module');
const { spawnSync } = require('node:child_process');
const YAML = require('yaml');
const { root, verifyPatchMetadata, verifyGeneratorVersion, verifyInstalledValidation } = require('./verify-install.cjs');
const { compareGenerated } = require('./check.cjs');

function temporary(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'kiraydar-gate-fixture-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return directory;
}
function write(directory, name, content) {
  const file = path.join(directory, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}
function metadataFixture(t) {
  const directory = temporary(t);
  for (const name of ['pnpm-lock.yaml', 'pnpm-workspace.yaml', 'patches']) {
    fs.cpSync(path.join(root, name), path.join(directory, name), { recursive: true });
  }
  return directory;
}

test('patch gate rejects an omitted declaration, lock hash drift and unpatched snapshots', t => {
  const directory = metadataFixture(t);
  verifyPatchMetadata(directory);
  const workspacePath = path.join(directory, 'pnpm-workspace.yaml');
  const originalWorkspace = fs.readFileSync(workspacePath, 'utf8');
  const workspace = YAML.parse(originalWorkspace);
  delete workspace.patchedDependencies['deepmerge@4.3.1'];
  fs.writeFileSync(workspacePath, YAML.stringify(workspace));
  assert.throws(() => verifyPatchMetadata(directory), /Missing required patch declaration/);
  fs.writeFileSync(workspacePath, originalWorkspace);
  const lockPath = path.join(directory, 'pnpm-lock.yaml');
  const lock = YAML.parse(fs.readFileSync(lockPath, 'utf8'));
  const originalHash = lock.patchedDependencies['deepmerge@4.3.1'].hash;
  lock.patchedDependencies['deepmerge@4.3.1'].hash = 'incorrect';
  fs.writeFileSync(lockPath, YAML.stringify(lock));
  assert.throws(() => verifyPatchMetadata(directory), /hash mismatch/);
  lock.patchedDependencies['deepmerge@4.3.1'].hash = originalHash;
  delete lock.snapshots[`deepmerge@4.3.1(patch_hash=${originalHash})`];
  fs.writeFileSync(lockPath, YAML.stringify(lock));
  assert.throws(() => verifyPatchMetadata(directory), /resolves an unpatched package/);
});

test('schema gate rejects generator version drift and changed or missing generated output', t => {
  assert.doesNotThrow(() => verifyGeneratorVersion('const config = { zod: { version: 4 } };'));
  assert.throws(() => verifyGeneratorVersion('const config = { zod: { version: 3 } };'), /Zod 4/);
  const directory = temporary(t);
  for (const name of ['expected', 'actual']) write(directory, `${name}/api.ts`, 'export const value = 1;');
  compareGenerated(path.join(directory, 'expected'), path.join(directory, 'actual'));
  write(directory, 'actual/api.ts', 'export const value = 2;');
  assert.throws(() => compareGenerated(path.join(directory, 'expected'), path.join(directory, 'actual')), /Generated schema\/client drift/);
  fs.unlinkSync(path.join(directory, 'actual/api.ts'));
  assert.throws(() => compareGenerated(path.join(directory, 'expected'), path.join(directory, 'actual')), /file list drift/);
});

test('runtime gate rejects a nested validator that differs from the API runtime', t => {
  const directory = temporary(t);
  write(directory, 'lib/api-spec/orval.config.ts', 'const config = { zod: { version: 4 } };');
  write(directory, 'shared-zod/package.json', '{"name":"zod","version":"4.6.7","main":"index.js"}');
  write(directory, 'shared-zod/index.js', 'module.exports = {};');
  for (const consumer of ['artifacts/api-server', 'lib/api-zod', 'lib/db']) {
    write(directory, `${consumer}/package.json`, '{}');
    fs.mkdirSync(path.join(directory, consumer, 'node_modules'));
    fs.symlinkSync(path.join(directory, 'shared-zod'), path.join(directory, consumer, 'node_modules/zod'), 'junction');
  }
  verifyInstalledValidation(directory);
  // A different valid major-4 installation is still a different type/runtime identity.
  write(directory, 'different-zod/package.json', '{"name":"zod","version":"4.6.7","main":"index.js"}');
  write(directory, 'different-zod/index.js', 'module.exports = {};');
  fs.unlinkSync(path.join(directory, 'lib/db/node_modules/zod'));
  fs.symlinkSync(path.join(directory, 'different-zod'), path.join(directory, 'lib/db/node_modules/zod'), 'junction');
  // A new process avoids Node's resolution cache hiding the deliberate change.
  const result = spawnSync(process.execPath, ['-e',
    `require(${JSON.stringify(path.join(__dirname, 'verify-install.cjs'))}).verifyInstalledValidation(${JSON.stringify(directory)})`
  ], { encoding: 'utf8', env: { PATH: process.env.PATH } });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Validation runtime differs/);
});

for (const mode of ['merge', 'decoder']) {
  test(`complete release gate fails for a simulated nested ${mode} regression`, { timeout: 60000 }, t => {
    const directory = temporary(t);
    const mobileRequire = createRequire(path.join(root, 'artifacts/my-kirayedaar/package.json'));
    const expoRequire = createRequire(mobileRequire.resolve('expo/package.json'));
    const configRequire = createRequire(expoRequire.resolve('@expo/config'));
    const routerRequire = createRequire(mobileRequire.resolve('expo-router/package.json'));
    const queryRequire = createRequire(routerRequire.resolve('query-string'));
    const target = mode === 'merge' ? configRequire.resolve('deepmerge') : queryRequire.resolve('decode-uri-component');
    const preload = path.join(directory, 'simulated-regression.cjs');
    // Fault injection is confined to these child processes, not installed files.
    write(directory, 'simulated-regression.cjs', `
      const Module = require('node:module');
      const load = Module._load;
      Module._load = function(name, parent, isMain) {
        if (Module._resolveFilename(name, parent) === ${JSON.stringify(target)}) {
          const original = load.apply(this, arguments);
          return ${JSON.stringify(mode)} === 'merge' ? (a, b) => Object.assign({}, a, b)
            : input => { if (typeof input === 'string' && input.length > 1024) throw Error('Simulated decoder regression'); return original(input); };
        }
        return load.apply(this, arguments);
      };
      const cp = require('node:child_process');
      const execute = cp.execFileSync;
      cp.execFileSync = (command, args, options) =>
        execute(command, command === process.execPath ? ['--require', __filename, ...args] : args, options);
    `);
    const script = `
      const cp = require('node:child_process');
      const execute = cp.execFileSync;
      cp.execFileSync = (command, args, options) => execute(command,
        command === process.execPath && args[0] === '--test'
          ? ['--require', ${JSON.stringify(preload)}, ...args] : args, options);
      try { require(${JSON.stringify(path.join(__dirname, 'check.cjs'))}).check(); }
      catch { console.error('Security gate FAILED as expected'); process.exitCode = 1; }
    `;
    const result = spawnSync(process.execPath, ['-e', script], {
      cwd: root, encoding: 'utf8', timeout: 55000, maxBuffer: 1024 * 1024,
      env: { PATH: process.env.PATH, CI: '1', NO_COLOR: '1' },
    });
    assert.equal(result.status, 1, result.error?.message || result.stderr);
    assert.match(result.stderr, /Security gate FAILED as expected/);
    assert.match(result.stdout + result.stderr, mode === 'merge'
      ? /[✖]|not ok/ : /[✖]|not ok/);
    assert.match(result.stdout + result.stderr, mode === 'merge'
      ? /Expo config merge rejects prototype keys/ : /malformed percent runs/);
  });
}
