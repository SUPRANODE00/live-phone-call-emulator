'use strict';

/**
 * Independent daemon process (AIRLINK v1.4, SIMULATED).
 *
 * Each daemon runs as its own OS process with its own virtual OS,
 * circuit-board topology, pin registry, signal queue, and timestamped
 * JSONL ledger, listening on its reserved loopback endpoint
 * (ZENITH-01 127.0.0.1:3101, SOLAR-02 127.0.0.1:3102).
 * The WebSocket relay (server.js, port 3000) is their controlled
 * communication bridge: each daemon registers its Tele-Address there,
 * receives routed pulses into its queue, processes them against its
 * pin registry, and records every event in its own ledger.
 *
 * Safety: loopback only, simulated pins/pulses, no RF, no real calls,
 * no physical antenna access. external_actions_enabled=false.
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const WebSocket = require('ws');
const { resolveTeleAddress } = require('./tele-registry');
const { antennaForAddress } = require('./antenna');
const energyHovercraft = require('./energy-hovercraft');

const nowUtc = () => new Date().toISOString();

function pinRegistry(daemon) {
  const a = daemon.tele_number === 'TEL-001';
  return [
    { pin: 'TX', direction: 'out', state: 'idle', simulated: true },
    { pin: 'RX', direction: 'in', state: 'listening', simulated: true },
    { pin: a ? 'ANT-A-MAIN' : 'ANT-B-MAIN', direction: 'io', state: 'selected', simulated: true },
    { pin: a ? 'ANT-A-DIV' : 'ANT-B-DIV', direction: 'io', state: 'standby', simulated: true },
    { pin: 'LEDGER-CLK', direction: 'out', state: 'ticking', simulated: true },
    { pin: 'BRIDGE-WS', direction: 'io', state: 'disconnected', simulated: true },
  ];
}

function circuitTopology(daemon) {
  return {
    board: daemon.circuit,
    virtual_os: daemon.virtual_os,
    nodes: ['PWR-SIM', 'TX', 'RX', daemon.tele_number === 'TEL-001' ? 'ANTENNA-A' : 'ANTENNA-B', 'PIN-REGISTRY', 'SIGNAL-QUEUE', 'LEDGER', 'BRIDGE-WS'],
    edges: [
      ['PWR-SIM', 'TX'], ['PWR-SIM', 'RX'],
      ['TX', daemon.tele_number === 'TEL-001' ? 'ANTENNA-A' : 'ANTENNA-B'],
      ['RX', daemon.tele_number === 'TEL-001' ? 'ANTENNA-A' : 'ANTENNA-B'],
      ['RX', 'SIGNAL-QUEUE'], ['SIGNAL-QUEUE', 'LEDGER'],
      ['PIN-REGISTRY', 'TX'], ['PIN-REGISTRY', 'RX'],
      ['BRIDGE-WS', 'TX'], ['BRIDGE-WS', 'RX'],
    ],
    simulated: true,
  };
}

function createDaemonProcess({ address, port, bridgeUrl = 'ws://127.0.0.1:3000', ledgerPath = null, host = '127.0.0.1' }) {
  const daemon = resolveTeleAddress(address);
  if (!daemon) throw new Error(`unknown Tele-Address: ${address}`);
  if (!['127.0.0.1', 'localhost', '::1'].includes(host)) {
    throw new Error('daemon processes bind loopback only in simulated mode');
  }
  const listenPort = port ?? Number(daemon.local_endpoint.split(':')[1]);
  const startedAt = Date.now();
  const pins = pinRegistry(daemon);
  const queue = [];       // inbound pulses awaiting/after processing
  const outbound = [];    // pulses queued while bridge is offline
  const ledger = [];      // in-memory tail; JSONL file is the durable copy
  let bridge = null;
  let bridgeState = 'disconnected';
  let seq = 0;
  let stopped = false;

  function record(kind, detail) {
    const event = {
      event_id: crypto.randomUUID(), kind,
      daemon_id: daemon.daemon_id, tele_number: daemon.tele_number,
      seq: ++seq, timestamp_utc: nowUtc(), state: 'SIMULATED', ...detail,
    };
    ledger.push(event);
    if (ledger.length > 500) ledger.splice(0, ledger.length - 500);
    if (ledgerPath) {
      fs.mkdirSync(path.dirname(ledgerPath), { recursive: true });
      fs.appendFileSync(ledgerPath, JSON.stringify(event) + '\n', { mode: 0o600 });
    }
    return event;
  }

  function setPin(name, state) {
    const pin = pins.find((p) => p.pin === name);
    if (pin) pin.state = state;
  }

  function processPulse(pulse) {
    setPin('RX', 'receiving');
    const item = { ...pulse, received_at_utc: nowUtc(), processed_at_utc: nowUtc(), status: 'processed' };
    queue.push(item);
    if (queue.length > 200) queue.splice(0, queue.length - 200);
    record('pulse_received', { from: pulse.from, to: pulse.to, payload: pulse.payload, pulse_event_id: pulse.event_id });
    setPin('RX', 'listening');
    return item;
  }

  function sendPulse(to, payload) {
    const dest = resolveTeleAddress(to);
    if (!dest) return { status: 'rejected_unknown_destination', to };
    const msg = { type: 'pulse', to: dest.tele_number, payload: String(payload || 'synthetic-signal-pulse').slice(0, 500), event_id: crypto.randomUUID() };
    setPin('TX', 'transmitting-simulated');
    if (bridge && bridge.readyState === WebSocket.OPEN && bridgeState === 'registered') {
      bridge.send(JSON.stringify(msg));
      record('pulse_sent', { from: daemon.tele_number, to: dest.tele_number, payload: msg.payload, pulse_event_id: msg.event_id, via: 'bridge' });
      setPin('TX', 'idle');
      return { status: 'sent_to_bridge', event_id: msg.event_id, from: daemon.tele_number, to: dest.tele_number, timestamp_utc: nowUtc() };
    }
    outbound.push(msg);
    record('pulse_queued_bridge_offline', { from: daemon.tele_number, to: dest.tele_number, pulse_event_id: msg.event_id });
    setPin('TX', 'idle');
    return { status: 'queued_bridge_offline', event_id: msg.event_id, from: daemon.tele_number, to: dest.tele_number, timestamp_utc: nowUtc() };
  }

  function connectBridge() {
    if (stopped) return;
    bridgeState = 'connecting';
    bridge = new WebSocket(bridgeUrl);
    bridge.on('open', () => bridge.send(JSON.stringify({ type: 'register', address: daemon.tele_number })));
    bridge.on('message', (raw) => {
      let m; try { m = JSON.parse(String(raw)); } catch { return; }
      if (m.type === 'registered') {
        bridgeState = 'registered';
        setPin('BRIDGE-WS', 'connected');
        record('bridge_registered', { bridge: bridgeUrl, session_id: m.session_id });
        while (outbound.length) {
          const msg = outbound.shift();
          bridge.send(JSON.stringify(msg));
          record('pulse_sent', { from: daemon.tele_number, to: msg.to, pulse_event_id: msg.event_id, via: 'bridge_after_reconnect' });
        }
      } else if (m.type === 'pulse') {
        processPulse(m);
      } else if (m.type === 'ack') {
        record('bridge_ack', { ack_status: m.status, from: m.from, to: m.to, pulse_event_id: m.event_id });
      }
    });
    bridge.on('close', () => {
      bridgeState = 'disconnected';
      setPin('BRIDGE-WS', 'disconnected');
      if (!stopped) setTimeout(connectBridge, 1500).unref?.();
    });
    bridge.on('error', () => { try { bridge.close(); } catch { /* retry on close */ } });
  }

  function snapshot() {
    return {
      daemon_id: daemon.daemon_id, identity: daemon.identity,
      tele_number: daemon.tele_number, tele_url: daemon.tele_url,
      virtual_os: daemon.virtual_os, role: daemon.role, circuit: daemon.circuit,
      endpoint: `${host}:${listenPort}`,
      state: 'SIMULATED', external_actions_enabled: false,
      physical_antenna_access: false, rf_transmission: false,
      pid: process.pid,
      uptime_seconds: Math.floor((Date.now() - startedAt) / 1000),
      timestamp_utc: nowUtc(),
      bridge: { url: bridgeUrl, state: bridgeState },
      queue_depth: queue.length, outbound_queued: outbound.length,
      ledger_events: ledger.length,
    };
  }

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const send = (status, body) => {
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      });
      res.end(JSON.stringify(body, null, 2));
    };
    if (req.method === 'OPTIONS') return send(204, {});
    if (url.pathname === '/health' || url.pathname === '/') return send(200, { status: 'ok', ...snapshot() });
    if (url.pathname === '/pins') return send(200, { daemon_id: daemon.daemon_id, tele_number: daemon.tele_number, pins, state: 'SIMULATED', timestamp_utc: nowUtc() });
    if (url.pathname === '/circuit') return send(200, { daemon_id: daemon.daemon_id, ...circuitTopology(daemon), timestamp_utc: nowUtc() });
    if (url.pathname === '/antenna') return send(200, antennaForAddress(daemon.tele_number));
    if (url.pathname === '/energy') return send(200, energyHovercraft.forAddress(daemon.tele_number).energy);
    if (url.pathname === '/hovercraft') return send(200, energyHovercraft.forAddress(daemon.tele_number).hovercraft);
    if (url.pathname === '/baphomet-radius') return send(200, energyHovercraft.forAddress(daemon.tele_number));
    if (url.pathname === '/queue') return send(200, { daemon_id: daemon.daemon_id, queue: queue.slice(-50), outbound_queued: outbound.length, timestamp_utc: nowUtc() });
    if (url.pathname === '/ledger') return send(200, { daemon_id: daemon.daemon_id, events: ledger.slice(-100), timestamp_utc: nowUtc() });
    if (url.pathname === '/pulse' && req.method === 'POST') {
      let body = '';
      req.on('data', (c) => { body += c; if (body.length > 8192) req.destroy(); });
      req.on('end', () => {
        let parsed = {};
        try { parsed = JSON.parse(body || '{}'); } catch { return send(400, { error: 'invalid_json' }); }
        const result = sendPulse(parsed.to, parsed.payload);
        return send(result.status.startsWith('rejected') ? 400 : 202, result);
      });
      return;
    }
    return send(404, { error: 'not_found', path: url.pathname, routes: ['/health', '/pins', '/circuit', '/antenna', '/energy', '/hovercraft', '/baphomet-radius', '/queue', '/ledger', 'POST /pulse'] });
  });

  return {
    daemon, server, snapshot, sendPulse, processPulse,
    get bridgeState() { return bridgeState; },
    start() {
      return new Promise((resolve) => {
        server.listen(listenPort, host, () => {
          record('daemon_started', { endpoint: `${host}:${listenPort}`, virtual_os: daemon.virtual_os, pid: process.pid });
          connectBridge();
          resolve(server.address());
        });
      });
    },
    async stop() {
      stopped = true;
      try { bridge?.close(); } catch { /* already closed */ }
      await new Promise((r) => server.close(r));
    },
  };
}

function runFromCli(address) {
  const daemon = resolveTeleAddress(address);
  const proc = createDaemonProcess({
    address,
    port: process.env.DAEMON_PORT ? Number(process.env.DAEMON_PORT) : undefined,
    bridgeUrl: process.env.BRIDGE_URL || 'ws://127.0.0.1:3000',
    ledgerPath: process.env.LEDGER_PATH || path.join(__dirname, '..', 'data', `${daemon.daemon_id.toLowerCase()}-ledger.jsonl`),
  });
  proc.start().then((addr) => {
    console.log(`${daemon.daemon_id} ${daemon.tele_number} ${daemon.tele_url} (${daemon.virtual_os}) SIMULATED daemon on http://127.0.0.1:${addr.port} pid=${process.pid}`);
    console.log('Routes: /health /pins /circuit /antenna /queue /ledger  POST /pulse {"to":"TEL-002","payload":"..."}');
  });
  const shutdown = () => proc.stop().then(() => process.exit(0));
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

module.exports = { createDaemonProcess, pinRegistry, circuitTopology, runFromCli };
