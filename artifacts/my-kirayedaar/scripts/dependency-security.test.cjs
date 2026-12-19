const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const { execFileSync } = require('node:child_process');

// Resolve through the actual consumers: a root dependency can hide a broken
// pnpm override or leave Expo using an unpatched nested copy.
const expoRequire = createRequire(require.resolve('expo/package.json'));
const configRequire = createRequire(expoRequire.resolve('@expo/config'));
const routerRequire = createRequire(require.resolve('expo-router/package.json'));
const queryRequire = createRequire(routerRequire.resolve('query-string'));
const merge = configRequire('deepmerge');
const decodePath = queryRequire.resolve('decode-uri-component');
const decode = queryRequire('decode-uri-component');
const query = routerRequire('query-string');

test('Expo config merge rejects prototype keys from both the target and the source', () => {
  const dangerous = JSON.parse('{"__proto__":{"poisoned":true},"constructor":{"prototype":{"poisoned":true}},"prototype":{"poisoned":true},"nested":{"__proto__":{"poisoned":true}}}');
  for (const result of [merge(dangerous, { safe: 1 }), merge({}, dangerous), merge(Object.create(null), dangerous)]) {
    assert.equal(Object.getPrototypeOf(result), Object.prototype);
    for (const key of ['__proto__', 'constructor', 'prototype']) {
      assert.equal(Object.hasOwn(result, key), false, key);
    }
    assert.equal(result.poisoned, undefined);
    assert.equal(Object.hasOwn(result.nested, '__proto__'), false);
  }
  assert.equal({}.poisoned, undefined);
});

test('Expo config merge retains arrays, nested records and custom merging', () => {
  assert.deepEqual(merge({ plugins: ['a'], ios: { a: 1 } }, { plugins: ['b'], ios: { b: 2 } }),
    { plugins: ['a', 'b'], ios: { a: 1, b: 2 } });
  assert.deepEqual(merge({ plugins: ['a'] }, { plugins: ['b'] }, { arrayMerge: (_, source) => source }),
    { plugins: ['b'] });
  assert.deepEqual(merge({ ios: { a: 1 } }, { ios: { b: 2 } }, {
    customMerge: key => key === 'ios' ? (_, source) => source : undefined,
  }), { ios: { b: 2 } });
});

test('URI decoder remains callable CommonJS and preserves tolerant UTF-8 behaviour', () => {
  assert.equal(typeof decode, 'function');
  const fixtures = [
    ['rent+paid', 'rent paid'], ['a%2Bb', 'a+b'], ['%E0%A4%95', 'क'],
    ['%F0%9F%92%A9', '💩'], ['%C3%A9', 'é'], ['%FE%FF', '\uFFFD\uFFFD'],
    ['%FF%FE', '\uFFFD\uFFFD'], ['%C2', '\uFFFD'], ['%C2%41', '\uFFFDA'],
    ['%E0%A4%FF', '%E0%A4%FF'], ['%41%FF%42', 'A%FFB'], ['%G0%', '%G0%'],
    ['%252F', '%2F'], ['plain', 'plain'],
  ];
  for (const [input, expected] of fixtures) assert.equal(decode(input), expected, input);
  assert.throws(() => decode(null), TypeError);
});

test('malformed percent runs cannot trigger the old recursive decoding explosion', () => {
  execFileSync(process.execPath, ['-e',
    `const d=require(${JSON.stringify(decodePath)});const s='%E0%A4%FF'.repeat(5000);if(d(s)!==s)process.exit(1);`
  ], { timeout: 5000, stdio: 'pipe' });
});

test('Expo Router query strings retain duplicate keys, spaces, UTF-8 and encoded redirect URLs', () => {
  assert.deepEqual({ ...query.parse('name=Nandini+Kulkarni&name=Harish&place=%E0%A4%95&bad=%E0%A4%FF') },
    { name: ['Nandini Kulkarni', 'Harish'], place: 'क', bad: '%E0%A4%FF' });
  const redirect = 'my-kirayedaar://sign-in?return_to=%2Fmanage%3Fmonth%3D2026-10';
  const parsed = query.parseUrl(redirect);
  assert.equal(parsed.url, 'my-kirayedaar://sign-in');
  assert.equal(parsed.query.return_to, '/manage?month=2026-10');
  assert.equal(query.parse(query.stringify({ amount: 99, label: 'Rent paid' })).label, 'Rent paid');
});
