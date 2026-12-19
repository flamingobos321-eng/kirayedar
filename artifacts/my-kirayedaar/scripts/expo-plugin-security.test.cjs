const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const { execFileSync } = require('node:child_process');
const path = require('node:path');

const expoRequire = createRequire(require.resolve('expo/package.json'));
const cliRoot = path.dirname(expoRequire.resolve('@expo/cli/package.json'));
const cliRequire = createRequire(path.join(cliRoot, 'package.json'));
const schemaPath = path.join(cliRoot, 'build/src/start/server/DevToolsPlugin.schema.js');
const resultsPath = path.join(cliRoot, 'build/src/start/server/DevToolsPluginCliExtensionResults.js');
const { PluginSchema, DevToolsPluginOutputSchema } = require(schemaPath);
const { DevToolsPluginCliExtensionResults: Results } = require(resultsPath);
const { LIMITS } = require(path.join(cliRoot, 'build/src/start/server/DevToolsPluginLimits.js'));
const plugin = () => ({ packageName: 'synthetic-plugin', packageRoot: '/synthetic',
  cliExtensions: { description: 'Synthetic metadata', entryPoint: './index.js',
    commands: [{ name: 'inspect', title: 'Inspect synthetic fixture', environments: ['cli', 'mcp'],
      parameters: [{ name: 'fixture', type: 'text', description: 'Not customer data' }] }] } });

test('actual Expo CLI retains Zod 3 contract and accepts normal metadata and text/audio/image output', () => {
  assert.match(cliRequire('zod/package.json').version, /^3\./);
  const parsed = PluginSchema.parse({ ...plugin(), webpageRoot: undefined, unrelated: 'stripped' });
  assert.equal(parsed.unrelated, undefined);
  assert.ok(Object.isFrozen(parsed.cliExtensions.commands[0].environments));
  assert.equal(PluginSchema.safeParse({ ...plugin(), packageName: '' }).success, false);
  const { createMCPDevToolsExtensionSchema } = require(path.join(cliRoot, 'build/src/start/server/createMCPDevToolsExtensionSchema.js'));
  const commandSchema = createMCPDevToolsExtensionSchema(parsed);
  assert.deepEqual(commandSchema.parse({ command: 'inspect', fixture: 'synthetic' }),
    { command: 'inspect', fixture: 'synthetic' });
  assert.equal(commandSchema.safeParse({ command: 'inspect', fixture: ['not a scalar'] }).success, false);
  const output = [{ type: 'text', text: 'Synthetic', level: 'info' },
    { type: 'image', url: 'https://example.invalid/image.png', text: 'Synthetic' },
    { type: 'audio', url: 'https://example.invalid/audio.wav' }];
  assert.deepEqual(DevToolsPluginOutputSchema.parse(output), output);
  assert.equal(DevToolsPluginOutputSchema.safeParse([{ type: 'invalid' }]).success, false);
  const streamed = [];
  const collector = new Results(chunk => streamed.push(...chunk));
  collector.append(JSON.stringify(output));
  collector.append('plain synthetic text\nsecond line', 'warning');
  collector.exit(7);
  assert.equal(collector.getOutput().length, 6);
  assert.deepEqual(streamed, collector.getOutput());
  assert.equal(collector.isTruncated(), false);
});

test('legacy plugin schema rejects huge invalid collections before issue accumulation within a 64MB heap', () => {
  execFileSync(process.execPath, ['--max-old-space-size=64', '-e', `
    const assert=require('node:assert/strict');
    const {PluginSchema,DevToolsPluginOutputSchema}=require(${JSON.stringify(schemaPath)});
    const huge=Array(1000000).fill(null);
    for(const [schema,value] of [[DevToolsPluginOutputSchema,huge],
      [PluginSchema,{packageName:'synthetic',packageRoot:'/synthetic',cliExtensions:{description:'x',entryPoint:'x',commands:huge}}]]) {
      const result=schema.safeParse(value);
      assert.equal(result.success,false);assert.equal(result.error.issues.length,1);
      assert.match(result.error.issues[0].message,/validation limits/);
    }
  `], { timeout: 6000, stdio: 'pipe' });
});

test('metadata and output enforce depth, total nodes/characters, per-string limits, cycles and accessor safety', () => {
  const oversized = plugin();
  oversized.cliExtensions.commands[0].parameters = Array.from({ length: 1000 }, () => ({
    name: 'x', type: 'text', description: 'x'.repeat(2048)
  }));
  assert.equal(PluginSchema.safeParse(oversized).error.issues.length, 1);
  const deep = {};
  let current = deep;
  for (let i = 0; i < 50; i++) current = current.next = {};
  assert.equal(PluginSchema.safeParse({ ...plugin(), extra: deep }).success, false);
  const cycle = plugin(); cycle.extra = cycle;
  assert.equal(PluginSchema.safeParse(cycle).success, false);
  const getter = plugin();
  Object.defineProperty(getter, 'extra', { enumerable: true, get() { throw new Error('must not invoke'); } });
  assert.equal(PluginSchema.safeParse(getter).success, false);
  assert.equal(DevToolsPluginOutputSchema.safeParse([{ type: 'text', level: 'info', text: 'x'.repeat(LIMITS.string + 1) }]).success, false);
});

test('plugin output is bounded before JSON parsing, across empty chunks, records and cumulative characters', () => {
  for (const mode of ['bytes', 'chunks', 'records', 'characters']) {
    const collector = new Results();
    if (mode === 'bytes') collector.append('अ'.repeat(100000));
    if (mode === 'chunks') for (let i = 0; i <= LIMITS.chunks; i++) collector.append('');
    if (mode === 'records') for (let i = 0; i < 10; i++) collector.append('x\n'.repeat(512));
    if (mode === 'characters') for (let i = 0; i < 34; i++) collector.append('x'.repeat(LIMITS.string));
    assert.equal(collector.isTruncated(), true, mode);
    assert.ok(collector.getOutput().length <= LIMITS.outputRecords + 1);
    const length = collector.getOutput().length;
    collector.append('must not grow');
    assert.equal(collector.getOutput().length, length);
  }
  const direct = new Results();
  assert.equal(direct.parseOutputText('['.repeat(LIMITS.chunkBytes + 1))[0].level, 'error');
  assert.equal(direct.parseOutputText('\n'.repeat(LIMITS.array + 1))[0].level, 'error');
});

test('actual project discovers no development-tool plugins without executing plugin commands', async () => {
  const Manager = require(path.join(cliRoot, 'build/src/start/server/DevToolsPluginManager.js')).default;
  const plugins = await new Manager(path.resolve(__dirname, '..')).queryPluginsAsync();
  assert.deepEqual(plugins.map(p => p.packageName), [], 'New development plugins require an explicit exposure review.');
});
