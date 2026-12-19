const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { createRequire } = require('node:module');
const assert = require('node:assert/strict');
const YAML = require('yaml');
const ts = require('typescript');

const requiredPatches = ['decode-uri-component@0.2.2', 'deepmerge@4.3.1', '@expo/cli@57.0.32'];
const root = path.resolve(__dirname, '../..');

function verifyPatchMetadata(projectRoot) {
  const workspace = YAML.parse(fs.readFileSync(path.join(projectRoot, 'pnpm-workspace.yaml'), 'utf8'));
  const lock = YAML.parse(fs.readFileSync(path.join(projectRoot, 'pnpm-lock.yaml'), 'utf8'));
  for (const name of requiredPatches) {
    const relative = `patches/${name.replace('/', '__')}.patch`;
    assert.equal(workspace.patchedDependencies?.[name], relative, `Missing required patch declaration: ${name}`);
    const contents = fs.readFileSync(path.join(projectRoot, relative));
    const hash = crypto.createHash('sha256').update(contents).digest('hex');
    assert.equal(lock.patchedDependencies?.[name]?.path, relative, `Missing lockfile patch: ${name}`);
    assert.equal(lock.patchedDependencies[name].hash, hash, `Patch/lockfile hash mismatch: ${name}`);
    const snapshot = `${name}(patch_hash=${hash})`;
    assert.ok(Object.keys(lock.snapshots || {}).some(key => key === snapshot || key.startsWith(`${snapshot}(`)),
      `Lockfile resolves an unpatched package: ${name}`);
  }
}

function verifyGeneratorVersion(source) {
  const tree = ts.createSourceFile('orval.config.ts', source, ts.ScriptTarget.Latest, true);
  let aligned = false;
  function visit(node) {
    if (ts.isPropertyAssignment(node) && node.name.getText(tree) === 'zod' &&
        ts.isObjectLiteralExpression(node.initializer)) {
      aligned ||= node.initializer.properties.some(property =>
        ts.isPropertyAssignment(property) && property.name.getText(tree) === 'version' &&
        ts.isNumericLiteral(property.initializer) && property.initializer.text === '4');
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  assert.ok(aligned, 'Orval must explicitly generate Zod 4 schemas');
}

function verifyInstalledValidation(projectRoot) {
  let runtimePath;
  for (const directory of ['artifacts/api-server', 'lib/api-zod', 'lib/db']) {
    const consumer = createRequire(path.join(projectRoot, directory, 'package.json'));
    const version = consumer('zod/package.json').version;
    const [major, minor, patch] = version.split('.').map(Number);
    assert.ok(major === 4 && (minor > 6 || (minor === 6 && patch >= 7)),
      `${directory} must resolve patched Zod 4, found ${version}`);
    const resolved = fs.realpathSync(consumer.resolve('zod'));
    runtimePath ||= resolved;
    assert.equal(resolved, runtimePath, `Validation runtime differs for ${directory}`);
  }
  verifyGeneratorVersion(fs.readFileSync(path.join(projectRoot, 'lib/api-spec/orval.config.ts'), 'utf8'));
}

module.exports = { root, requiredPatches, verifyPatchMetadata, verifyGeneratorVersion, verifyInstalledValidation };
