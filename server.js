'use strict';

/**
 * live-phone-call-emulator v1.3 — AIRLINK Tele-Address + Android-Antenna + Antipodal Tunnel + Daemon Processes (simulated)
 * D3M13N CAPSULECRAFT — Erik Ivan Rivera
 *
 * One Node.js WebSocket relay shared by two virtual daemon identities:
 *   ZENITH-01  TEL-001  tele://zenith-01  (Origin / Transmitter)
 *   SOLAR-02   TEL-002  tele://solar-02   (Receiver)
 *
 * Safety boundary: every pin and energy pulse here is SIMULATED.
 * No actual phone calls, RF transmissions, or physical electrical
 * conduction occur. Tele-Numbers are internal proposed addresses,
 * not public telephone numbers or carrier-assigned URLs.
 * external_actions_enabled=false.
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { WebSocketServer } = require('ws');
const { DAEMONS, resolveTeleAddress } = require('./lib/tele-registry');
const { antennaRegistry, antennaForAddress, virtualScan } = require('./lib/antenna');
const { antipodalPair } = require('./lib/antipodal');
const energyHovercraft = require('./lib/energy-hovercraft');
const { keyMatches, createDeviceTelemetryStore } = require('./lib/device-telemetry');
const discovery = require('./lib/discovery');
const orthogonal = require('./lib/orthogonal');
const { createIntersectionEngine } = require('./lib/intersection-engine');
const { createPipeline } = require('./lib/multimodal-pipeline');
const { createReceiver } = require('./lib/discovery-receiver');
const hardwareSpectrum = require('./lib/hardware-spectrum');
const { endpointMap, communicate } = require('./lib/endpoint-map');
const { connectivity } = require('./lib/connectivity');
const { addressRegistry, resolveAddress, fileDataTree } = require('./lib/address-scheme');
const { ossRegistry, runOssCommand } = require('./lib/oss');

const PUBLIC_DIR = path.join(__dirname, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};
const LEDGER_LIMIT = 500;
const QUEUE_LIMIT = 100;

const nowUtc = () => new Date().toISOString();

function createRelayServer({ deviceKey = process.env.AIRLINK_DEVICE_KEY || null } = {}) {
  const deviceTelemetry = createDeviceTelemetryStore();
  const intersectionEngine = createIntersectionEngine();
  const multimodalPipeline = createPipeline();
  const discoveryReceiver = createReceiver();
  const startedAt = Date.now();
  const ledger = [];
  const clients = new Map(); // session_id -> { ws, tele_number, daemon_id, connected_at }
  const queues = new Map(DAEMONS.map((d) => [d.tele_number, []]));

  function record(event) {
    ledger.push(event);
    if (ledger.length > LEDGER_LIMIT) ledger.splice(0, ledger.length - LEDGER_LIMIT);
    return event;
  }

  function presence() {
    return DAEMONS.map((d) => {
      const sessions = [...clients.entries()]
        .filter(([, c]) => c.tele_number === d.tele_number)
        .map(([session_id, c]) => ({ session_id, connected_at: c.connected_at }));
      return { ...d, online: sessions.length > 0, sessions, queued_pulses: queues.get(d.tele_number).length };
    });
  }

  function sendJson(res, status, body) {
    const text = JSON.stringify(body, null, 2);
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(text);
  }

  const server = http.createServer((req, res) => {
    let url;
    try { url = new URL(req.url, 'http://localhost'); } catch { return sendJson(res, 400, { error: 'bad_url' }); }
    const pathname = decodeURIComponent(url.pathname);

    if (pathname === '/health') {
      return sendJson(res, 200, {
        status: 'ok',
        service: 'live-phone-call-emulator',
        version: '2.9.0',
        antenna_module: 'AIRLINK Android-Antenna v1.2 (SIMULATED, no physical antenna access)',
        state: 'SIMULATED',
        external_actions_enabled: false,
        timestamp_utc: nowUtc(),
        uptime_seconds: Math.floor((Date.now() - startedAt) / 1000),
        connections: clients.size,
        ledger_events: ledger.length,
        daemons: presence().map(({ daemon_id, tele_number, tele_url, online }) => ({ daemon_id, tele_number, tele_url, online })),
      });
    }
    if (pathname === '/api/tele-addresses') {
      return sendJson(res, 200, {
        registry: 'TELE-ADDRESS REGISTRY v1.0',
        note: 'Internal proposed addresses only — not public telephone numbers or carrier-assigned URLs. Logical endpoints 127.0.0.1:3101/:3102 are reserved for independent daemon processes; v1.1 shares this relay.',
        state: 'SIMULATED',
        external_actions_enabled: false,
        timestamp_utc: nowUtc(),
        daemons: presence(),
      });
    }
    if (pathname === '/api/antenna') {
      return sendJson(res, 200, antennaRegistry());
    }
    if (pathname.startsWith('/api/antenna/')) {
      const rest = pathname.slice('/api/antenna/'.length);
      const [address, action] = rest.split('/');
      if (action === 'scan') {
        const scan = virtualScan(address);
        if (!scan) return sendJson(res, 404, { error: 'unknown_tele_address', address });
        record({ event_id: crypto.randomUUID(), kind: 'virtual_scan', from: scan.tele_number, to: null, antenna_id: scan.antenna_id, timestamp_utc: scan.timestamp_utc, state: 'SIMULATED' });
        return sendJson(res, 200, scan);
      }
      const telemetry = antennaForAddress(address);
      if (!telemetry) return sendJson(res, 404, { error: 'unknown_tele_address', address, known: DAEMONS.map((d) => d.tele_number) });
      return sendJson(res, 200, telemetry);
    }
    if (pathname === '/api/antipodal') {
      const lat = Number(url.searchParams.get('lat'));
      const lon = Number(url.searchParams.get('lon'));
      const alt = Number(url.searchParams.get('alt') || 15);
      try {
        const origin = url.searchParams.has('lat') && url.searchParams.has('lon')
          ? { latitude: lat, longitude: lon, altitude_m: alt } : undefined;
        return sendJson(res, 200, antipodalPair(origin));
      } catch (e) { return sendJson(res, 400, { error: 'invalid_coordinates', detail: e.message }); }
    }
    if (pathname === '/api/device-telemetry' && req.method === 'GET') {
      return sendJson(res, 200, deviceTelemetry.latest());
    }
    if (pathname === '/api/device-telemetry' && req.method === 'POST') {
      if (!deviceKey) return sendJson(res, 503, { error: 'pairing_not_configured', note: 'Set AIRLINK_DEVICE_KEY in the server environment to enable companion pairing.' });
      if (!keyMatches(req.headers['x-airlink-device-key'], deviceKey)) return sendJson(res, 401, { error: 'invalid_pairing_key' });
      let body = '';
      req.on('data', (c) => { body += c; if (body.length > 8192) req.destroy(); });
      req.on('end', () => {
        try {
          const snapshot = deviceTelemetry.submit(JSON.parse(body || '{}'));
          record({ event_id: crypto.randomUUID(), kind: 'device_telemetry', from: 'ANDROID-COMPANION', to: null, network_type: snapshot.network_type, timestamp_utc: snapshot.received_at_utc, state: 'DEVICE_REPORTED' });
          return sendJson(res, 202, { status: 'accepted', snapshot });
        } catch (e) { return sendJson(res, 400, { error: 'invalid_snapshot', detail: e.message }); }
      });
      return;
    }
    for (const [prefix, pick] of [['/api/energy', (b) => b.energy], ['/api/hovercraft', (b) => b.hovercraft], ['/api/baphomet-radius', (b) => b]]) {
      if (pathname === prefix) return sendJson(res, 200, energyHovercraft.registry());
      if (pathname.startsWith(prefix + '/')) {
        const found = energyHovercraft.forAddress(pathname.slice(prefix.length + 1));
        if (!found) return sendJson(res, 404, { error: 'unknown_tele_address' });
        return sendJson(res, 200, pick(found));
      }
    }
    if (pathname === '/api/oss' && req.method === 'GET') {
      return sendJson(res, 200, ossRegistry());
    }
    if (pathname === '/api/oss/command' && req.method === 'POST') {
      let body = '';
      req.on('data', (c) => { body += c; if (body.length > 8192) req.destroy(); });
      req.on('end', () => {
        try {
          const result = runOssCommand(JSON.parse(body || '{}').command);
          return sendJson(res, result.ok ? 200 : 400, result);
        } catch (e) { return sendJson(res, 400, { error: 'invalid_json', detail: e.message }); }
      });
      return;
    }
    if (pathname === '/api/address-scheme' && req.method === 'GET') {
      return sendJson(res, 200, addressRegistry());
    }
    if (pathname === '/api/address-scheme/resolve' && req.method === 'POST') {
      let body = '';
      req.on('data', (c) => { body += c; if (body.length > 8192) req.destroy(); });
      req.on('end', () => {
        try {
          const resolved = resolveAddress(JSON.parse(body || '{}').address);
          return sendJson(res, resolved.ok ? 200 : 400, resolved);
        } catch (e) { return sendJson(res, 400, { error: 'invalid_json', detail: e.message }); }
      });
      return;
    }
    if (pathname === '/api/file-tree' && req.method === 'GET') {
      return sendJson(res, 200, fileDataTree(__dirname));
    }
    if (pathname === '/api/connectivity' && req.method === 'GET') {
      return sendJson(res, 200, connectivity());
    }
    if (pathname === '/api/endpoint-map' && req.method === 'GET') {
      return sendJson(res, 200, endpointMap());
    }
    if (pathname === '/api/endpoint-map/communicate' && req.method === 'POST') {
      let body = '';
      req.on('data', (c) => { body += c; if (body.length > 8192) req.destroy(); });
      req.on('end', async () => {
        try {
          const session = await communicate(JSON.parse(body || '{}'));
          record({ event_id: crypto.randomUUID(), kind: 'node_daemon_communication', from: session.from_node, to: session.tele_number, session_id: session.session_id, ack: session.acknowledgment.status, timestamp_utc: session.timestamp_utc, state: 'SIMULATED' });
          return sendJson(res, 202, session);
        } catch (e) { return sendJson(res, 400, { error: 'communicate_failed', detail: e.message }); }
      });
      return;
    }
    if (pathname === '/api/hardware-spectrum' && req.method === 'GET') {
      return sendJson(res, 200, hardwareSpectrum.spectrum());
    }
    if (pathname === '/api/discovery/receiver' && req.method === 'GET') {
      return sendJson(res, 200, discoveryReceiver.snapshot());
    }
    if (pathname === '/api/discovery/receiver/simulated-scan' && req.method === 'POST') {
      const results = discoveryReceiver.simulatedScan();
      record({ event_id: crypto.randomUUID(), kind: 'discovery_simulated_scan', from: 'DISCOVERY-RECEIVER', to: null, beacons: results.length, timestamp_utc: new Date().toISOString(), state: 'SIMULATED' });
      return sendJson(res, 200, { state: 'SIMULATED', observations: results });
    }
    if (pathname === '/api/discovery/receiver/observations' && req.method === 'POST') {
      if (!deviceKey) return sendJson(res, 503, { error: 'pairing_not_configured', note: 'Set AIRLINK_DEVICE_KEY in the server environment to enable companion pairing.' });
      if (!keyMatches(req.headers['x-airlink-device-key'], deviceKey)) return sendJson(res, 401, { error: 'invalid_pairing_key' });
      let body = '';
      req.on('data', (c) => { body += c; if (body.length > 8192) req.destroy(); });
      req.on('end', () => {
        try {
          const observation = discoveryReceiver.ingest(JSON.parse(body || '{}'));
          record({ event_id: crypto.randomUUID(), kind: 'discovery_observation', from: observation.discovery_id, to: null, rssi_dbm: observation.rssi_dbm, timestamp_utc: observation.last_seen_utc, state: 'DEVICE_REPORTED' });
          return sendJson(res, 202, { status: 'accepted', observation });
        } catch (e) { return sendJson(res, 400, { error: e.code || 'invalid_observation', detail: e.message }); }
      });
      return;
    }
    if (pathname === '/api/discovery') return sendJson(res, 200, discovery.registry());
    if (pathname.startsWith('/api/discovery/')) {
      const found = discovery.forAddress(pathname.slice('/api/discovery/'.length));
      return found ? sendJson(res, 200, found) : sendJson(res, 404, { error: 'unknown_discovery_profile' });
    }
    if (pathname === '/api/orthogonal-origin') return sendJson(res, 200, orthogonal.orthogonalOrigin());
    if (pathname === '/api/intersection-engine' && req.method === 'GET') {
      return sendJson(res, 200, intersectionEngine.snapshot());
    }
    if (pathname === '/api/intersection-engine/compartments' && req.method === 'POST') {
      let body = '';
      req.on('data', (c) => { body += c; if (body.length > 16384) req.destroy(); });
      req.on('end', () => {
        try {
          const compartment = intersectionEngine.createCompartment(JSON.parse(body || '{}'));
          record({ event_id: crypto.randomUUID(), kind: 'compartment_created', from: 'ORIGIN-INTERSECTION-01', to: null, compartment_id: compartment.id, timestamp_utc: compartment.created_at_utc, state: 'SIMULATED' });
          return sendJson(res, 201, compartment);
        } catch (e) {
          return sendJson(res, e.code === 'consent_required' ? 403 : 400, { error: e.code || 'invalid_compartment', detail: e.message });
        }
      });
      return;
    }
    if (pathname.startsWith('/api/intersection-engine/compartments/') && req.method === 'DELETE') {
      const id = pathname.slice('/api/intersection-engine/compartments/'.length);
      const revoked = intersectionEngine.revokeCompartment(id);
      return revoked ? sendJson(res, 200, revoked) : sendJson(res, 404, { error: 'unknown_compartment', id });
    }
    if (pathname === '/api/intersection-engine/translate' && req.method === 'POST') {
      let body = '';
      req.on('data', (c) => { body += c; if (body.length > 16384) req.destroy(); });
      req.on('end', () => {
        try {
          const { adapter, input } = JSON.parse(body || '{}');
          return sendJson(res, 200, intersectionEngine.translate(adapter, input));
        } catch (e) { return sendJson(res, 400, { error: 'translate_failed', detail: e.message }); }
      });
      return;
    }
    if (pathname === '/api/multimodal' && req.method === 'GET') {
      return sendJson(res, 200, multimodalPipeline.snapshot());
    }
    if (pathname === '/api/multimodal/transmit' && req.method === 'POST') {
      let body = '';
      req.on('data', (c) => { body += c; if (body.length > 16384) req.destroy(); });
      req.on('end', () => {
        try {
          const session = multimodalPipeline.transmit(JSON.parse(body || '{}'));
          record({ event_id: crypto.randomUUID(), kind: 'multimodal_transmit', from: session.from, to: session.to, session_id: session.session_id, route: session.broker_route.selected, timestamp_utc: session.timestamp_utc, state: 'SIMULATED' });
          return sendJson(res, 202, session);
        } catch (e) { return sendJson(res, 400, { error: 'transmit_failed', detail: e.message }); }
      });
      return;
    }
    if (pathname.startsWith('/api/multimodal/sessions/') && req.method === 'GET') {
      const id = pathname.slice('/api/multimodal/sessions/'.length);
      const session = multimodalPipeline.sessions.get(id);
      return session ? sendJson(res, 200, session) : sendJson(res, 404, { error: 'unknown_session', id });
    }
    if (pathname === '/api/ledger') {
      return sendJson(res, 200, { state: 'SIMULATED', timestamp_utc: nowUtc(), events: ledger.slice(-100) });
    }
    if (pathname.startsWith('/tele/')) {
      const daemon = resolveTeleAddress(pathname.slice('/tele/'.length));
      if (!daemon) {
        const ortho = orthogonal.teleDiagnostic(pathname.slice('/tele/'.length));
        if (ortho) return sendJson(res, 200, ortho);
        return sendJson(res, 404, { error: 'unknown_tele_address', address: pathname.slice('/tele/'.length), known: [...DAEMONS.map((d) => d.tele_number), 'TEL-003', 'TEL-004'] });
      }
      const diag = presence().find((d) => d.tele_number === daemon.tele_number);
      return sendJson(res, 200, {
        ...diag,
        state: 'SIMULATED',
        external_actions_enabled: false,
        timestamp_utc: nowUtc(),
        recent_events: ledger.filter((e) => e.from === daemon.tele_number || e.to === daemon.tele_number).slice(-25),
      });
    }

    // Static files from public/ only, with traversal guard.
    const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const filePath = path.resolve(PUBLIC_DIR, rel);
    if (!filePath.startsWith(PUBLIC_DIR + path.sep) && filePath !== path.join(PUBLIC_DIR, 'index.html')) {
      return sendJson(res, 403, { error: 'forbidden' });
    }
    fs.readFile(filePath, (err, data) => {
      if (err) return sendJson(res, 404, { error: 'not_found', path: pathname });
      res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(data);
    });
  });

  const wss = new WebSocketServer({ server });

  function wsSend(ws, obj) {
    if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(obj));
  }

  wss.on('connection', (ws) => {
    const session_id = crypto.randomUUID();
    clients.set(session_id, { ws, tele_number: null, daemon_id: null, connected_at: nowUtc() });
    wsSend(ws, {
      type: 'welcome',
      session_id,
      timestamp_utc: nowUtc(),
      state: 'SIMULATED',
      external_actions_enabled: false,
      registry: DAEMONS,
      hint: 'Send {"type":"register","address":"TEL-001"} then {"type":"pulse","to":"TEL-002","payload":"..."}.',
    });

    ws.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(String(raw)); } catch {
        return wsSend(ws, { type: 'error', error: 'invalid_json', session_id, timestamp_utc: nowUtc() });
      }
      const client = clients.get(session_id);

      if (msg.type === 'ping') {
        return wsSend(ws, { type: 'pong', session_id, timestamp_utc: nowUtc() });
      }

      if (msg.type === 'register') {
        const daemon = resolveTeleAddress(msg.address || msg.tele_number || msg.daemon_id);
        if (!daemon) {
          return wsSend(ws, { type: 'error', error: 'unknown_tele_address', address: msg.address || null, session_id, timestamp_utc: nowUtc() });
        }
        client.tele_number = daemon.tele_number;
        client.daemon_id = daemon.daemon_id;
        const event = record({
          event_id: crypto.randomUUID(), kind: 'register', from: daemon.tele_number, to: null,
          daemon_id: daemon.daemon_id, session_id, timestamp_utc: nowUtc(), state: 'SIMULATED',
        });
        wsSend(ws, { type: 'registered', ...daemon, session_id, timestamp_utc: event.timestamp_utc, event_id: event.event_id });
        // Deliver anything queued while this daemon was offline.
        const queued = queues.get(daemon.tele_number).splice(0);
        for (const pulse of queued) wsSend(ws, { ...pulse, delivered_at_utc: nowUtc(), was_queued: true });
        return;
      }

      if (msg.type === 'pulse') {
        const dest = resolveTeleAddress(msg.to);
        const event_id = typeof msg.event_id === 'string' && msg.event_id ? msg.event_id : crypto.randomUUID();
        if (!client.tele_number) {
          return wsSend(ws, { type: 'ack', event_id, status: 'rejected_unregistered', error: 'Register a Tele-Address before sending pulses.', session_id, timestamp_utc: nowUtc() });
        }
        if (!dest) {
          return wsSend(ws, { type: 'ack', event_id, status: 'rejected_unknown_destination', to: msg.to || null, session_id, timestamp_utc: nowUtc() });
        }
        const pulse = {
          type: 'pulse',
          event_id,
          from: client.tele_number,
          from_daemon: client.daemon_id,
          to: dest.tele_number,
          to_daemon: dest.daemon_id,
          to_tele_url: dest.tele_url,
          payload: typeof msg.payload === 'string' ? msg.payload.slice(0, 500) : 'synthetic-signal-pulse',
          timestamp_utc: nowUtc(),
          state: 'SIMULATED',
          external_actions_enabled: false,
        };
        let delivered = 0;
        for (const [, c] of clients) {
          if (c.tele_number === dest.tele_number && c.ws !== ws) { wsSend(c.ws, pulse); delivered += 1; }
        }
        let status = 'delivered';
        if (delivered === 0) {
          const q = queues.get(dest.tele_number);
          if (q.length < QUEUE_LIMIT) q.push(pulse);
          status = 'queued_destination_offline';
        }
        record({ event_id, kind: 'pulse', from: pulse.from, to: pulse.to, status, delivered_sessions: delivered, session_id, timestamp_utc: pulse.timestamp_utc, state: 'SIMULATED' });
        return wsSend(ws, {
          type: 'ack', event_id, status, from: pulse.from, to: pulse.to,
          delivered_sessions: delivered, session_id, timestamp_utc: nowUtc(), state: 'SIMULATED',
        });
      }

      return wsSend(ws, { type: 'error', error: 'unknown_message_type', session_id, timestamp_utc: nowUtc() });
    });

    ws.on('close', () => clients.delete(session_id));
    ws.on('error', () => clients.delete(session_id));
  });

  return { server, wss, ledger, clients, queues };
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '127.0.0.1';
  const { server } = createRelayServer();
  server.listen(port, host, () => {
    console.log(`live-phone-call-emulator v2.9 SIMULATED relay on http://${host}:${port}`);
    console.log('ZENITH-01 TEL-001 tele://zenith-01 | SOLAR-02 TEL-002 tele://solar-02');
    console.log('Diagnostics: /health  /api/tele-addresses  /tele/TEL-001  /tele/TEL-002  /api/antenna  /api/antipodal');
  });
}

module.exports = { createRelayServer };
