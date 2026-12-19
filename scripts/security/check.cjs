const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createRequire } = require('node:module');
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { root, verifyPatchMetadata, verifyInstalledValidation } = require('./verify-install.cjs');

// No provider/database/auth credentials, inherited NODE_OPTIONS or .env loading.
const env = { CI: '1', NODE_ENV: 'test', NO_COLOR: '1' };
for (const name of ['PATH', 'TMPDIR', 'TEMP', 'SystemRoot']) {
  if (process.env[name]) env[name] = process.env[name];
}
const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';

function run(command, args, cwd = root) {
  execFileSync(command, args, { cwd, env, stdio: 'inherit', timeout: 120000 });
}

function files(directory, prefix = '') {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const name = path.join(prefix, entry.name);
    return entry.isDirectory() ? files(path.join(directory, entry.name), name) : [name];
  }).sort();
}

function compareGenerated(expected, actual) {
  assert.deepEqual(files(actual), files(expected), `Generated file list drift: ${expected}`);
  for (const name of files(expected)) {
    const hash = directory => crypto.createHash('sha256')
      .update(fs.readFileSync(path.join(directory, name), 'utf8').replace(/\r\n/g, '\n')).digest('hex');
    assert.equal(hash(actual), hash(expected),
      `Generated schema/client drift: ${name}. Run pnpm --filter @workspace/api-spec run codegen.`);
  }
}

function check() {
  console.log('Security gate: checking required patches, lock hashes and actual validation consumers');
  verifyPatchMetadata(root);
  verifyInstalledValidation(root);
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'kiraydar-security-'));
  env.HOME = temporary;
  try {
    // Generate in an isolated miniature workspace: stale committed output fails
    // without rewriting the developer's real generated files.
    const spec = path.join(temporary, 'lib/api-spec');
    fs.mkdirSync(spec, { recursive: true });
    for (const name of ['package.json', 'orval.config.ts', 'openapi.yaml']) {
      fs.copyFileSync(path.join(root, 'lib/api-spec', name), path.join(spec, name));
    }
    fs.symlinkSync(path.join(root, 'lib/api-spec/node_modules'), path.join(spec, 'node_modules'), 'junction');
    const client = path.join(temporary, 'lib/api-client-react/src');
    fs.mkdirSync(client, { recursive: true });
    fs.copyFileSync(path.join(root, 'lib/api-client-react/src/custom-fetch.ts'), path.join(client, 'custom-fetch.ts'));
    console.log('Security gate: regenerating schemas and client in temporary storage');
    run(pnpm, ['exec', 'orval', '--config', './orval.config.ts'], spec);
    for (const library of ['api-zod', 'api-client-react']) {
      compareGenerated(path.join(root, 'lib', library, 'src/generated'),
        path.join(temporary, 'lib', library, 'src/generated'));
    }

    console.log('Security gate: running credential-free validation and consumer-resolved regressions');
    const apiRequire = createRequire(path.join(root, 'artifacts/api-server/package.json'));
    const testBundle = path.join(temporary, 'validationMigration.test.mjs');
    const result = apiRequire('esbuild').buildSync({
      entryPoints: [path.join(root, 'artifacts/api-server/src/lib/validationMigration.test.ts')],
      bundle: true, platform: 'node', format: 'esm', outfile: testBundle,
      absWorkingDir: root, metafile: true,
    });
    for (const input of Object.keys(result.metafile.inputs)) {
      assert.ok(input === 'artifacts/api-server/src/lib/validationMigration.test.ts' ||
        input.startsWith('lib/api-zod/src/') || /^node_modules\/\.pnpm\/zod@4[^/]*\//.test(input),
        `Pure validation test imported an unapproved dependency: ${input}`);
    }
    for (const output of Object.values(result.metafile.outputs)) {
      for (const imported of output.imports.filter(item => item.external)) {
        assert.ok(['node:test', 'node:assert/strict'].includes(imported.path),
          `Pure validation test imported an unapproved external: ${imported.path}`);
      }
    }
    run(process.execPath, ['--test', testBundle,
      path.join(root, 'artifacts/my-kirayedaar/scripts/dependency-security.test.cjs'),
      path.join(root, 'artifacts/my-kirayedaar/scripts/expo-plugin-security.test.cjs'),
      path.join(root, 'artifacts/my-kirayedaar/scripts/release-safety.test.cjs')]);
    console.log('Security gate passed. This does not certify a clean dependency audit or approve publishing.');
  } finally {
    fs.rmSync(temporary, { recursive: true, force: true });
  }
}

if (require.main === module) {
  try { check(); }
  catch (error) {
    console.error('Security gate FAILED:', error.message);
    process.exitCode = 1;
  }
}
module.exports = { check, compareGenerated };
