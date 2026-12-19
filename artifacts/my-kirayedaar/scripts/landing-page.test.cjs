const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const net = require('node:net');
const vm = require('node:vm');
const { isLandingPageRequest, serveLandingPage } = require('../server/landing-page');
const { createDevServer } = require('../server/dev');

test('customer-facing landing keeps pricing and keyboard navigation without developer previews', () => {
  const html = fs.readFileSync(path.join(__dirname, '../server/templates/landing-page.html'), 'utf8');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1]);
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]));
  for (const match of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.has(match[1]), match[1]);
  const external = [...html.matchAll(/href="(https:[^"]+)"/g)].map((match) => match[1]);
  assert.ok(external.every((url) => !/expo\.dev|exps?:|unpkg\.com/.test(url)));
  assert.doesNotMatch(html, /Expo Go|EXPS_URL|qr-code|qr-fallback|#preview|development preview|Preview on your phone/);
  assert.match(html, /href="#download">Get My Kirayedar/);
  assert.match(html, /Google Play/);
  assert.match(html, /App Store/);
  assert.equal((html.match(/class="store-status">Coming soon/g) || []).length, 2);
  assert.equal(scripts.length, 1);
  assert.match(html, /prefers-reduced-motion/);
  assert.match(html, /:focus-visible/);
  assert.doesNotMatch(html, /window\.location/);
  const element = (attrs = {}) => {
    const classes = new Set();
    return {
      attrs, events: {}, textContent: '',
      classList: {
        remove: (name) => classes.delete(name),
        contains: (name) => classes.has(name),
        toggle: (name) => { if (classes.has(name)) { classes.delete(name); return false; } classes.add(name); return true; },
      },
      addEventListener(name, handler) { this.events[name] = handler; },
      getAttribute(name) { return this.attrs[name]; },
      setAttribute(name, value) { this.attrs[name] = value; },
      focus() { this.focused = true; },
      remove() { this.removed = true; },
    };
  };
  const menu = element(), nav = element();
  const monthly = element({ 'data-period': 'm' }), yearly = element({ 'data-period': 'y' });
  const prices = [['₹10', '₹120'], ['₹99', '₹999'], ['₹249', '₹2,499']].map(([m, y]) => {
    const price = element({ 'data-m': m, 'data-y': y });
    price.value = element();
    price.period = element({ 'data-m': '/ month', 'data-y': '/ year' });
    price.querySelector = (name) => name === '.pv-val' ? price.value : price.period;
    return price;
  });
  const document = {
    events: {}, body: element(),
    getElementById: (id) => ({ 'menu-btn': menu, 'nav-links': nav })[id],
    querySelectorAll: (selector) => ({
      '.toggle button': [monthly, yearly], '.plan .price[data-m]': prices,
      '.plan .alt[data-m]': [], '.reveal': [],
    })[selector],
    addEventListener(name, handler) { this.events[name] = handler; },
  };
  vm.runInNewContext(scripts[0], { document, window: {} });
  yearly.events.click();
  assert.deepEqual(prices.map((p) => p.value.textContent), ['₹120', '₹999', '₹2,499']);
  assert.equal(yearly.attrs['aria-pressed'], 'true');
  monthly.events.click();
  assert.deepEqual(prices.map((p) => p.value.textContent), ['₹10', '₹99', '₹249']);
  menu.events.click();
  assert.equal(menu.attrs['aria-expanded'], 'true');
  document.events.keydown({ key: 'Escape' });
  assert.equal(menu.attrs['aria-expanded'], 'false');
  assert.equal(menu.focused, true);
});

test('development proxy preserves manifest headers, bundle URLs, status and websocket upgrades', async (t) => {
  const upstream = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ url: req.url, platform: req.headers['expo-platform'] }));
  });
  upstream.on('upgrade', (_req, socket) => {
    socket.write('HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n');
    socket.on('data', (data) => socket.write(data));
  });
  const connections = new Set();
  upstream.on('connection', (socket) => {
    connections.add(socket);
    socket.on('close', () => connections.delete(socket));
  });
  upstream.listen(0, '127.0.0.1');
  await once(upstream, 'listening');
  const proxy = createDevServer(upstream.address().port);
  proxy.listen(0, '127.0.0.1');
  await once(proxy, 'listening');
  t.after(() => {
    proxy.close();
    for (const socket of connections) socket.destroy();
    upstream.close();
  });
  const port = proxy.address().port;
  const origin = `http://127.0.0.1:${port}`;
  for (const platform of ['ios', 'android']) {
    const response = await fetch(origin, { headers: { accept: 'text/html', 'expo-platform': platform } });
    assert.deepEqual(await response.json(), { url: '/', platform });
  }
  for (const route of ['/status', '/manifest?platform=ios', '/index.bundle?platform=android&dev=true']) {
    assert.deepEqual(await (await fetch(origin + route)).json(), { url: route });
  }
  const landing = await fetch(origin, { headers: { accept: 'text/html' } });
  assert.match(landing.headers.get('content-type'), /text\/html/);
  assert.match(await landing.text(), /My Kirayedar/);
  const socket = net.connect(port, '127.0.0.1');
  await once(socket, 'connect');
  socket.write('GET /hot HTTP/1.1\r\nHost: localhost\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n');
  const [handshake] = await once(socket, 'data');
  assert.match(handshake.toString(), /101 Switching Protocols/);
  socket.write('synthetic-hmr-frame');
  const [echo] = await once(socket, 'data');
  assert.equal(echo.toString(), 'synthetic-hmr-frame');
  socket.destroy();
});

test('development intercepts browser documents only, never native manifests or Metro resources', () => {
  const req = (url, headers = {}, method = 'GET') => ({
    url, method, headers: { accept: 'text/html', ...headers },
  });
  assert.ok(isLandingPageRequest(req('/')));
  assert.ok(isLandingPageRequest(req('/rental/'), '/rental/'));
  for (const r of [
    req('/', { 'expo-platform': 'ios' }),
    req('/', { 'expo-platform': 'android' }),
    req('/', { 'expo-protocol-version': '1' }),
    req('/', { accept: 'application/expo+json' }),
    req('/', { accept: '*/*' }),
    req('/manifest'), req('/status'), req('/index.bundle'), req('/privacy'),
    req('/', {}, 'POST'),
  ]) assert.equal(isLandingPageRequest(r), false, JSON.stringify(r));
});

test('preview URLs are origin-validated and safely escaped in HTML and scripts', () => {
  const render = (host) => {
    const response = { writeHead(status) { this.status = status; }, end(body) { this.body = body; } };
    serveLandingPage({ headers: { host } }, response, '/rental/', 'EXPS_URL_ATTRIBUTE_PLACEHOLDER|EXPS_URL_JSON_PLACEHOLDER|APP_NAME_PLACEHOLDER');
    return response;
  };
  for (const host of ['example.com/path', 'example.com?query', 'name:pass@example.com', undefined]) {
    assert.equal(render(host).status, 400);
  }
  assert.match(render('preview.example.com').body, /^exps:\/\/preview.example.com\/rental\|"exps:\/\/preview.example.com\/rental"\|My Kirayedar$/);
  const escaped = render('a\'b.example.com').body;
  assert.ok(escaped.includes('a&#39;b.example.com'));
});

test('production landing preserves both platform manifests, static files and security boundaries', async (t) => {
  // Never overwrite a real static build or read real app/tenant data.
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'kiraydar-landing-'));
  const source = path.join(__dirname, '..');
  fs.cpSync(path.join(source, 'server'), path.join(fixture, 'server'), { recursive: true });
  fs.writeFileSync(path.join(fixture, 'app.json'), JSON.stringify({ expo: { name: 'My Kirayedar' } }));
  for (const platform of ['ios', 'android']) {
    fs.mkdirSync(path.join(fixture, 'static-build', platform), { recursive: true });
    fs.writeFileSync(path.join(fixture, 'static-build', platform, 'manifest.json'), JSON.stringify({ platform, fixture: true }));
  }
  fs.writeFileSync(path.join(fixture, 'static-build', 'bundle.js'), '/* synthetic bundle */');
  fs.writeFileSync(path.join(fixture, 'outside.txt'), 'must stay private');
  fs.symlinkSync(path.join(fixture, 'outside.txt'), path.join(fixture, 'static-build', 'leak.txt'));
  const reservation = http.createServer();
  reservation.listen(0, '127.0.0.1');
  await once(reservation, 'listening');
  const port = reservation.address().port;
  await new Promise((resolve) => reservation.close(resolve));
  const child = spawn(process.execPath, [path.join(fixture, 'server', 'serve.js')], {
    env: { PATH: process.env.PATH, PORT: String(port), BASE_PATH: '/rental' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  t.after(async () => {
    child.kill();
    await once(child, 'exit');
    fs.rmSync(fixture, { recursive: true, force: true });
  });
  await Promise.race([
    once(child.stdout, 'data'),
    once(child, 'exit').then(() => { throw new Error('Fixture server exited before listening'); }),
    new Promise((_, reject) => setTimeout(() => reject(new Error('Fixture server did not start')), 5000).unref()),
  ]);
  const origin = `http://127.0.0.1:${port}`;
  const landing = await fetch(`${origin}/rental/`, {
    headers: { 'x-forwarded-host': 'preview.example.com', accept: 'text/html' },
  });
  assert.equal(landing.status, 200);
  assert.equal(landing.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(landing.headers.get('referrer-policy'), 'no-referrer');
  const html = await landing.text();
  assert.match(html, /My Kirayedar/);
  assert.doesNotMatch(html, /exps?:\/\/|Expo Go|qr-code|Preview on your phone/);
  assert.match(html, /id="download"/);
  assert.doesNotMatch(html, /(?:EXPS_URL|APP_NAME|BASE_URL)_\w*PLACEHOLDER/);
  for (const platform of ['ios', 'android']) {
    for (const route of ['/rental/', '/rental/manifest']) {
      const response = await fetch(origin + route, { headers: { 'expo-platform': platform } });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('expo-protocol-version'), '1');
      assert.deepEqual(await response.json(), { platform, fixture: true });
    }
  }
  const bundle = await fetch(`${origin}/rental/bundle.js`);
  assert.equal(bundle.headers.get('content-type'), 'application/javascript; charset=utf-8');
  assert.equal(await bundle.text(), '/* synthetic bundle */');
  assert.equal((await fetch(`${origin}/rental/missing.js`)).status, 404);
  assert.equal((await fetch(`${origin}/rental/leak.txt`)).status, 403);
  assert.equal((await fetch(`${origin}/rental/%00`)).status, 403);
  assert.equal((await fetch(`${origin}/rental/`, { headers: { 'x-forwarded-host': 'example.com/bad' } })).status, 400);
});
