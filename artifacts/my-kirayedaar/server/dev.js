/**
 * One managed service: public marketing documents plus an unchanged Expo server.
 * Expo installs its manifest handler ahead of custom Metro middleware, so the
 * browser-only landing route must be handled before requests reach Expo.
 */
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { isLandingPageRequest, serveLandingPage } = require('./landing-page');

function createDevServer(upstreamPort, basePath = '/') {
  const server = http.createServer((req, res) => {
    try {
      if (isLandingPageRequest(req, basePath)) return serveLandingPage(req, res, basePath);
    } catch {
      res.writeHead(400);
      res.end('Invalid request');
      return;
    }
    const upstream = http.request({
      hostname: '127.0.0.1', port: upstreamPort,
      path: req.url, method: req.method, headers: req.headers,
    }, (response) => {
      res.writeHead(response.statusCode, response.headers);
      response.pipe(res);
      response.on('error', () => res.destroy());
    });
    upstream.on('error', () => {
      if (!res.headersSent) {
        res.writeHead(503, { 'content-type': 'text/plain', 'Retry-After': '2' });
        res.end('Expo preview is starting. Please try again shortly.');
      } else res.destroy();
    });
    req.on('aborted', () => upstream.destroy());
    req.pipe(upstream);
  });
  // Keep Metro's HMR, debugger and development-client websocket protocols intact.
  server.on('upgrade', (req, socket, head) => {
    const upstream = net.connect(upstreamPort, '127.0.0.1', () => {
      const headers = req.rawHeaders.reduce((lines, value, index, all) =>
        index % 2 === 0 ? `${lines}${value}: ${all[index + 1]}\r\n` : lines, '');
      upstream.write(`${req.method} ${req.url} HTTP/${req.httpVersion}\r\n${headers}\r\n`);
      if (head.length) upstream.write(head);
      socket.pipe(upstream).pipe(socket);
    });
    upstream.on('error', () => socket.destroy());
    socket.on('error', () => upstream.destroy());
    socket.on('close', () => upstream.destroy());
    upstream.on('close', () => socket.destroy());
  });
  return server;
}

async function start() {
  // Allocate a private Metro port rather than assuming 8081 is available.
  const reservation = net.createServer();
  reservation.listen(0, '127.0.0.1');
  await once(reservation, 'listening');
  const metroPort = reservation.address().port;
  await new Promise((resolve) => reservation.close(resolve));
  const child = spawn(process.execPath, [
    require.resolve('expo/bin/cli'), 'start', '--localhost', '--port', String(metroPort),
  ], { cwd: path.join(__dirname, '..'), env: process.env, stdio: 'inherit' });
  const server = createDevServer(metroPort, process.env.BASE_PATH || '/');
  server.listen(Number(process.env.PORT || 8081), '0.0.0.0', () => {
    console.log('My Kirayedar website and Expo preview are listening');
  });
  const shutdown = () => {
    child.kill('SIGTERM');
    server.close();
    setTimeout(() => process.exit(), 3000).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
  server.on('error', (error) => {
    console.error(error.message);
    child.kill('SIGTERM');
    process.exitCode = 1;
  });
  child.on('exit', (code) => {
    server.close();
    process.exit(code ?? 1);
  });
}

if (require.main === module) start().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
module.exports = { createDevServer };
