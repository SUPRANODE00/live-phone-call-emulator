#!/usr/bin/env node
'use strict';
/**
 * Start the full AIRLINK stack as three independent processes:
 *   bridge relay   http://127.0.0.1:3000  (server.js)
 *   ZENITH-01      http://127.0.0.1:3101  (daemons/zenith-01.js)
 *   SOLAR-02       http://127.0.0.1:3102  (daemons/solar-02.js)
 * Ctrl-C stops all three. SIMULATED, loopback only.
 */
const { spawn } = require('node:child_process');
const path = require('node:path');

const root = path.join(__dirname, '..');
const children = [
  ['bridge', 'server.js', { PORT: process.env.PORT || '3000' }],
  ['zenith-01', 'daemons/zenith-01.js', {}],
  ['solar-02', 'daemons/solar-02.js', {}],
].map(([name, file, env]) => {
  const child = spawn(process.execPath, [path.join(root, file)], {
    cwd: root, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  const tag = (stream) => stream.on('data', (d) => process.stdout.write(`[${name}] ${d}`));
  tag(child.stdout); tag(child.stderr);
  child.on('exit', (code) => console.log(`[${name}] exited (${code})`));
  return child;
});

const shutdown = () => { children.forEach((c) => c.kill('SIGTERM')); setTimeout(() => process.exit(0), 400); };
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
console.log('AIRLINK stack starting: bridge :3000, ZENITH-01 :3101, SOLAR-02 :3102 (SIMULATED, loopback)');
