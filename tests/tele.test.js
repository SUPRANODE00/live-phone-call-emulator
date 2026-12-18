'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const WebSocket = require('ws');
const { DAEMONS, resolveTeleAddress, peerOf } = require('../lib/tele-registry');
const { createRelayServer } = require('../server');

test('registry assigns ZENITH-01/TEL-001 and SOLAR-02/TEL-002', () => {
  assert.equal(DAEMONS.length, 2);
  assert.equal(resolveTeleAddress('TEL-001').daemon_id, 'ZENITH-01');
  assert.equal(resolveTeleAddress('tele://solar-02').tele_number, 'TEL-002');
  assert.equal(resolveTeleAddress('zenith-01').tele_url, 'tele://zenith-01');
  assert.equal(resolveTeleAddress('TEL-999'), null);
  assert.equal(peerOf(DAEMONS[0]).daemon_id, 'SOLAR-02');
});

async function withServer(fn) {
  const { server, wss } = createRelayServer();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try { await fn(base); } finally {
    for (const c of wss.clients) c.terminate();
    await new Promise((r) => wss.close(r));
    await new Promise((r) => server.close(r));
  }
}
const nextMsg = (ws, type) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error(`timeout waiting ${type}`)), 3000);
  const on = (raw) => {
    const m = JSON.parse(String(raw));
    if (m.type === type) { clearTimeout(timer); ws.off('message', on); resolve(m); }
  };
  ws.on('message', on);
});

test('diagnostic endpoints report registry and health', async () => {
  await withServer(async (base) => {
    const health = await (await fetch(`${base}/health`)).json();
    assert.equal(health.status, 'ok');
    assert.equal(health.state, 'SIMULATED');
    assert.equal(health.external_actions_enabled, false);

    const reg = await (await fetch(`${base}/api/tele-addresses`)).json();
    assert.deepEqual(reg.daemons.map((d) => d.tele_number), ['TEL-001', 'TEL-002']);

    const zen = await (await fetch(`${base}/tele/TEL-001`)).json();
    assert.equal(zen.daemon_id, 'ZENITH-01');
    assert.equal(zen.virtual_os, 'ZENITH CORE');

    const missing = await fetch(`${base}/tele/TEL-999`);
    assert.equal(missing.status, 404);
  });
});

test('pulse routes by Tele-Number with timestamped ack; offline pulses queue', async () => {
  await withServer(async (base) => {
    const wsBase = base.replace('http:', 'ws:');
    const a = new WebSocket(wsBase);
    await nextMsg(a, 'welcome');
    a.send(JSON.stringify({ type: 'register', address: 'tele://zenith-01' }));
    const regA = await nextMsg(a, 'registered');
    assert.equal(regA.tele_number, 'TEL-001');

    // SOLAR offline -> queued ack, then delivered on register.
    a.send(JSON.stringify({ type: 'pulse', to: 'TEL-002', payload: 'first-pulse' }));
    const ack1 = await nextMsg(a, 'ack');
    assert.equal(ack1.status, 'queued_destination_offline');
    assert.ok(ack1.timestamp_utc.endsWith('Z'));

    const b = new WebSocket(wsBase);
    await nextMsg(b, 'welcome');
    const queuedPulse = nextMsg(b, 'pulse');
    b.send(JSON.stringify({ type: 'register', address: 'TEL-002' }));
    await nextMsg(b, 'registered');
    const qp = await queuedPulse;
    assert.equal(qp.from, 'TEL-001');
    assert.equal(qp.was_queued, true);

    // Now online: delivered both directions.
    const gotByB = nextMsg(b, 'pulse');
    a.send(JSON.stringify({ type: 'pulse', to: 'tele://solar-02', payload: 'second-pulse' }));
    const ack2 = await nextMsg(a, 'ack');
    assert.equal(ack2.status, 'delivered');
    assert.equal((await gotByB).payload, 'second-pulse');

    const gotByA = nextMsg(a, 'pulse');
    b.send(JSON.stringify({ type: 'pulse', to: 'TEL-001', payload: 'reply-pulse' }));
    assert.equal((await nextMsg(b, 'ack')).status, 'delivered');
    assert.equal((await gotByA).from, 'TEL-002');

    // Unknown destination is rejected, never guessed.
    a.send(JSON.stringify({ type: 'pulse', to: 'TEL-999' }));
    assert.equal((await nextMsg(a, 'ack')).status, 'rejected_unknown_destination');

    a.close(); b.close();
  });
});

const { antennaRegistry, antennaForAddress, virtualScan } = require('../lib/antenna');

test('antenna registry is synthetic, bounded, and assigned per daemon', () => {
  const reg = antennaRegistry(1766000000000);
  assert.equal(reg.state, 'SIMULATED');
  assert.equal(reg.physical_antenna_access, false);
  assert.equal(reg.rf_transmission, false);
  assert.deepEqual(reg.antennas.map((a) => a.antenna_id), ['ANTENNA-A', 'ANTENNA-B']);
  assert.deepEqual(reg.antennas.map((a) => a.tele_number), ['TEL-001', 'TEL-002']);
  for (const a of reg.antennas) {
    assert.ok(a.metrics.rssi_dbm >= -90 && a.metrics.rssi_dbm <= -50);
    assert.ok(a.metrics.rsrp_dbm >= -115 && a.metrics.rsrp_dbm <= -75);
    assert.ok(a.metrics.snr_db >= 0 && a.metrics.snr_db <= 25);
    assert.ok(a.metrics.link_quality_percent >= 0 && a.metrics.link_quality_percent <= 100);
    assert.ok(['MAIN', 'DIVERSITY'].includes(a.selected_chain));
  }
  const families = reg.radio_families.map((r) => r.family);
  for (const f of ['LTE', '5G NR', 'Wi-Fi 2.4 GHz', 'Wi-Fi 5 GHz', 'Wi-Fi 6 GHz', 'Bluetooth', 'GNSS']) {
    assert.ok(families.includes(f), f);
  }
  // Deterministic: same timestamp, same telemetry.
  assert.deepEqual(antennaForAddress('TEL-001', 1766000000000), antennaForAddress('tele://zenith-01', 1766000000000));
  assert.equal(antennaForAddress('TEL-999'), null);
  const scan = virtualScan('TEL-002', 1766000000000);
  assert.equal(scan.antenna_id, 'ANTENNA-B');
  assert.equal(scan.results.length, families.length);
});

test('GET /api/antenna serves registry, per-daemon telemetry, and scan', async () => {
  await withServer(async (base) => {
    const reg = await (await fetch(`${base}/api/antenna`)).json();
    assert.equal(reg.module, 'AIRLINK Android-Antenna Module');
    assert.equal(reg.antennas.length, 2);
    const a = await (await fetch(`${base}/api/antenna/TEL-001`)).json();
    assert.equal(a.antenna_id, 'ANTENNA-A');
    const scan = await (await fetch(`${base}/api/antenna/TEL-002/scan`)).json();
    assert.equal(scan.kind, 'virtual_scan');
    assert.equal((await fetch(`${base}/api/antenna/TEL-999`)).status, 404);
  });
});

const { antipode, antipodalPair } = require('../lib/antipodal');

test('antipodal pair inverts coordinates and ECEF exactly', () => {
  const pair = antipodalPair();
  assert.equal(pair.origin.point.latitude, 29.7604);
  assert.equal(pair.antipode.point.latitude, -29.7604);
  assert.equal(pair.antipode.point.longitude, 84.6302);
  assert.equal(pair.verification.axis_inversion_exact_at_sea_level, true);
  assert.ok(Math.abs(pair.origin.ecef.x + pair.antipode.ecef.x) < 0.02);
  assert.equal(antipode({ latitude: 0, longitude: 0, altitude_m: 0 }).longitude, 180);
  assert.throws(() => antipode({ latitude: 91, longitude: 0 }), RangeError);
});

test('GET /api/antipodal serves the pair and validates coordinates', async () => {
  await withServer(async (base) => {
    const pair = await (await fetch(`${base}/api/antipodal`)).json();
    assert.equal(pair.antipode.daemon_id, 'SOLAR-02');
    assert.equal(pair.state, 'SIMULATED');
    const custom = await (await fetch(`${base}/api/antipodal?lat=10&lon=170&alt=0`)).json();
    assert.equal(custom.antipode.point.longitude, -10);
    assert.equal((await fetch(`${base}/api/antipodal?lat=91&lon=0`)).status, 400);
  });
});

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createDaemonProcess } = require('../lib/daemon-process');

test('independent daemons exchange pulses through the bridge with own queue/ledger/pins', async () => {
  const { server, wss } = createRelayServer();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const bridgeUrl = `ws://127.0.0.1:${server.address().port}`;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'airlink-daemon-'));
  const zenith = createDaemonProcess({ address: 'TEL-001', port: 0, bridgeUrl, ledgerPath: path.join(tmp, 'zenith.jsonl') });
  const solar = createDaemonProcess({ address: 'TEL-002', port: 0, bridgeUrl, ledgerPath: path.join(tmp, 'solar.jsonl') });
  const zAddr = await zenith.start();
  const sAddr = await solar.start();
  try {
    const zBase = `http://127.0.0.1:${zAddr.port}`;
    const sBase = `http://127.0.0.1:${sAddr.port}`;
    // Wait for both bridge registrations.
    for (let i = 0; i < 50 && (zenith.bridgeState !== 'registered' || solar.bridgeState !== 'registered'); i++) {
      await new Promise((r) => setTimeout(r, 50));
    }
    assert.equal(zenith.bridgeState, 'registered');
    assert.equal(solar.bridgeState, 'registered');

    const health = await (await fetch(`${sBase}/health`)).json();
    assert.equal(health.daemon_id, 'SOLAR-02');
    assert.equal(health.virtual_os, 'SOLAR KERNEL');
    assert.equal(health.state, 'SIMULATED');

    const pins = await (await fetch(`${zBase}/pins`)).json();
    assert.ok(pins.pins.some((p) => p.pin === 'ANT-A-MAIN'));
    const circuit = await (await fetch(`${sBase}/circuit`)).json();
    assert.equal(circuit.board, 'CIRCUIT B');

    const sent = await (await fetch(`${zBase}/pulse`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ to: 'tele://solar-02', payload: 'daemon-to-daemon' }),
    })).json();
    assert.equal(sent.status, 'sent_to_bridge');

    let queue;
    for (let i = 0; i < 50; i++) {
      queue = await (await fetch(`${sBase}/queue`)).json();
      if (queue.queue.length) break;
      await new Promise((r) => setTimeout(r, 50));
    }
    assert.equal(queue.queue[0].payload, 'daemon-to-daemon');
    assert.equal(queue.queue[0].from, 'TEL-001');
    assert.equal(queue.queue[0].status, 'processed');

    const ledger = await (await fetch(`${sBase}/ledger`)).json();
    assert.ok(ledger.events.some((e) => e.kind === 'pulse_received'));
    const fileLines = fs.readFileSync(path.join(tmp, 'solar.jsonl'), 'utf8').trim().split('\n');
    assert.ok(fileLines.length >= 2);
    assert.equal(JSON.parse(fileLines[0]).kind, 'daemon_started');

    const rejected = await fetch(`${zBase}/pulse`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ to: 'TEL-999' }),
    });
    assert.equal(rejected.status, 400);
  } finally {
    await zenith.stop(); await solar.stop();
    for (const c of wss.clients) c.terminate();
    await new Promise((r) => wss.close(r));
    await new Promise((r) => server.close(r));
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

const energyHovercraft = require('../lib/energy-hovercraft');
const { sanitizeSnapshot } = require('../lib/device-telemetry');

test('Baphomet Radius: energy, hovercraft feet metrics, circumference, geofence', () => {
  const reg = energyHovercraft.registry(1766000000000);
  assert.equal(reg.state, 'SIMULATED');
  const z = reg.daemons[0];
  assert.equal(z.interface, 'BAPHOMET-RADIUS');
  assert.equal(z.hovercraft.elevation_ft, 144);
  assert.equal(z.hovercraft.shield.radius_ft, 417.9);
  assert.ok(Math.abs(z.hovercraft.shield.circumference_ft - 2 * Math.PI * 417.9) < 0.01);
  assert.equal(z.energy.real_energy_harvesting, false);
  assert.ok(z.energy.amplification_factor >= 1 && z.energy.amplification_factor <= 2.5);
  assert.ok(z.energy.amplified_units >= z.energy.retained_units);
  const daemon = { tele_number: 'TEL-001' };
  assert.equal(energyHovercraft.geofenceContains(daemon, { east_ft: 100, elevation_ft: 100 }).inside, true);
  assert.equal(energyHovercraft.geofenceContains(daemon, { east_ft: 500, elevation_ft: 100 }).inside, false);
  assert.equal(energyHovercraft.geofenceContains(daemon, { east_ft: 0, elevation_ft: 200 }).inside, false);
});

test('device telemetry: pairing key, whitelist, identifier rejection', async () => {
  assert.throws(() => sanitizeSnapshot({ imei: '123' }), /forbidden/);
  const clean = sanitizeSnapshot({ network_type: 'LTE', cellular_dbm: -95, wifi_connected: true, wifi_rssi_dbm: -55, hacker: 'x' });
  assert.equal(clean.network_type, 'LTE');
  assert.equal(clean.hacker, undefined);
  assert.equal(clean.identifiers_collected, false);

  const { server, wss } = createRelayServer({ deviceKey: 'test-key-only' });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    assert.equal((await (await fetch(`${base}/api/device-telemetry`)).json()).status, 'UNAVAILABLE');
    const noKey = await fetch(`${base}/api/device-telemetry`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(noKey.status, 401);
    const ok = await fetch(`${base}/api/device-telemetry`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-AIRLINK-Device-Key': 'test-key-only' },
      body: JSON.stringify({ network_type: '5G NR', cellular_dbm: -88, cellular_level: 3, wifi_connected: true, wifi_rssi_dbm: -50, wifi_link_speed_mbps: 433, android_api_level: 34, timestamp_utc: '2026-12-17T18:25:00Z' }),
    });
    assert.equal(ok.status, 202);
    const latest = await (await fetch(`${base}/api/device-telemetry`)).json();
    assert.equal(latest.status, 'DEVICE_REPORTED');
    assert.equal(latest.snapshot.network_type, '5G NR');
    const baph = await (await fetch(`${base}/api/baphomet-radius/TEL-002`)).json();
    assert.equal(baph.hovercraft.hovercraft_id, 'HOVERCRAFT-SOLAR');
  } finally {
    for (const c of wss.clients) c.terminate();
    await new Promise((r) => wss.close(r));
    await new Promise((r) => server.close(r));
  }
});

const discovery = require('../lib/discovery');
const orthogonal = require('../lib/orthogonal');

test('discovery profiles and payload codec round-trip without identifiers', () => {
  const reg = discovery.registry();
  assert.equal(reg.service_uuid, '7d2a0001-7b5a-4f2d-9a6c-41524c494e4b');
  assert.equal(reg.profiles.length, 4);
  assert.equal(reg.profiles[0].discovery_id, 'AIRLINK-A');
  assert.equal(reg.profiles[0].radius_ft, 250);
  const decoded = discovery.decodePayload(discovery.encodePayload(discovery.PROFILES[1]));
  assert.deepEqual(
    { d: decoded.daemon_id, t: decoded.tele_number, r: decoded.radius_ft, e: decoded.elevation_ft },
    { d: 'SOLAR-02', t: 'TEL-002', r: 225, e: 25 });
  assert.equal(discovery.forAddress('TEL-003').daemon_id, 'LUNA-03');
});

test('orthogonal origin: four poles, battery model, injunction gate', async () => {
  const o = orthogonal.orthogonalOrigin(1766000000000);
  assert.equal(o.intersection_angle_deg, 90);
  assert.deepEqual(o.poles.map((p) => p.tele_number), ['TEL-001', 'TEL-002', 'TEL-003', 'TEL-004']);
  assert.deepEqual(o.poles.map((p) => p.polarity), ['+', '-', '+', '-']);
  for (const p of o.poles) {
    assert.ok(p.battery.state_of_charge_percent >= 5 && p.battery.state_of_charge_percent <= 100);
    assert.ok(p.battery.voltage_v >= 3.7 && p.battery.voltage_v <= 4.2);
  }
  assert.equal(o.intersection.injunction.gate, 'DENY_BY_DEFAULT');
  assert.equal(o.intersection.injunction.origin_created, false);
  assert.equal(o.intersection.encapsulation_layers.length, 8);
  assert.equal(orthogonal.teleDiagnostic('TEL-004').daemon_id, 'ECLIPSE-04');

  await withServer(async (base) => {
    assert.equal((await (await fetch(`${base}/api/discovery`)).json()).profiles.length, 4);
    assert.equal((await (await fetch(`${base}/api/orthogonal-origin`)).json()).poles.length, 4);
    assert.equal((await (await fetch(`${base}/tele/TEL-003`)).json()).daemon_id, 'LUNA-03');
    assert.equal((await (await fetch(`${base}/tele/TEL-004`)).json()).daemon_id, 'ECLIPSE-04');
  });
});

const { createIntersectionEngine, translate, provenanceEnvelope } = require('../lib/intersection-engine');

test('intersection engine: consent gate, revoke, translators, provenance', async () => {
  const engine = createIntersectionEngine();
  assert.throws(() => engine.createCompartment({ name: 'x', purpose: 'y' }), /consent_required/);
  const cmp = engine.createCompartment({ name: 'telemetry-lab', purpose: 'validation', data_schema: { fields: ['rssi'] }, consent: true });
  assert.equal(cmp.data_collection_enabled, false);
  assert.equal(cmp.provenance.signing, 'UNCONFIGURED');
  assert.equal(cmp.provenance.encryption, 'UNCONFIGURED');
  assert.equal(engine.revokeCompartment(cmp.id).status, 'revoked');
  assert.equal(engine.revokeCompartment('CMP-NOPE'), null);
  assert.equal(translate('csv', [{ a: 1, b: 'x,y' }]).output, 'a,b\n"1","x,y"');
  assert.equal(translate('xml', {}).status, 'profile_only');
  const env = provenanceEnvelope({ a: 1 });
  assert.equal(env.content_hash_sha256.length, 64);

  await withServer(async (base) => {
    const snap = await (await fetch(`${base}/api/intersection-engine`)).json();
    assert.equal(snap.translators.adapters.length, 5);
    assert.equal(snap.translators.languages.length, 10);
    const denied = await fetch(`${base}/api/intersection-engine/compartments`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'no-consent', purpose: 'test' }),
    });
    assert.equal(denied.status, 403);
    const created = await (await fetch(`${base}/api/intersection-engine/compartments`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'lab', purpose: 'validation', consent: true }),
    })).json();
    assert.ok(created.id.startsWith('CMP-'));
    const revoked = await (await fetch(`${base}/api/intersection-engine/compartments/${created.id}`, { method: 'DELETE' })).json();
    assert.equal(revoked.status, 'revoked');
  });
});

const { createPipeline, brokerSelect, MODALITIES } = require('../lib/multimodal-pipeline');

test('multimodal pipeline: broker, increments, ack, continuity, O-RAN unavailable', async () => {
  assert.equal(brokerSelect({}).selected, 'websocket-bridge');
  assert.equal(brokerSelect({ modality: 'o-ran' }).status, 'unavailable');
  assert.ok(MODALITIES.some((m) => m.id === 'subwoofer-acoustic'));
  const pipeline = createPipeline();
  const session = pipeline.transmit({ from: 'TEL-001', to: 'TEL-004', modality: 'sonar', payload: 'echo' });
  assert.equal(session.increments.length, 8);
  assert.equal(session.acknowledgment.status, 'acknowledged_simulated');
  assert.ok(session.continuity.resume_token);
  assert.ok(session.provenance.chain_hash_sha256);
  const blocked = pipeline.transmit({ from: 'TEL-003', to: 'TEL-002', modality: 'o-ran' });
  assert.equal(blocked.acknowledgment.status, 'not_delivered');
  assert.throws(() => pipeline.transmit({ from: 'TEL-999', to: 'TEL-001' }), /TEL-001/);

  await withServer(async (base) => {
    const snap = await (await fetch(`${base}/api/multimodal`)).json();
    assert.match(snap.rat_interpretation, /Radio Access Technology/);
    const sent = await (await fetch(`${base}/api/multimodal/transmit`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: 'TEL-001', to: 'TEL-002' }),
    })).json();
    assert.equal(sent.broker_route.selected, 'websocket-bridge');
    const fetched = await (await fetch(`${base}/api/multimodal/sessions/${sent.session_id}`)).json();
    assert.equal(fetched.session_id, sent.session_id);
  });
});

const { createReceiver, estimateDistanceFt } = require('../lib/discovery-receiver');

test('discovery receiver: decode, simulated scan, identifier rejection, auth', async () => {
  const receiver = createReceiver();
  const obs = receiver.ingest({ payload_hex: '01010100fa001e3f', rssi_dbm: -65 });
  assert.equal(obs.daemon_id, 'ZENITH-01');
  assert.equal(obs.hovercraft_id, 'HOVERCRAFT-A');
  assert.equal(obs.radius_ft, 250);
  assert.ok(obs.estimated_distance_ft > 0);
  assert.throws(() => receiver.ingest({ discovery_id: 'AIRLINK-B', mac_address: 'AA:BB' }), /identifier/);
  assert.equal(receiver.simulatedScan(12345).length, 4);
  assert.equal(receiver.snapshot().beacons.filter((b) => b.observed).length, 4);
  assert.ok(estimateDistanceFt(-59) > 3 && estimateDistanceFt(-59) < 3.6);

  await withServer(async (base) => {
    const snap = await (await fetch(`${base}/api/discovery/receiver`)).json();
    assert.equal(snap.beacons.length, 4);
    const scan = await (await fetch(`${base}/api/discovery/receiver/simulated-scan`, { method: 'POST' })).json();
    assert.equal(scan.state, 'SIMULATED');
    assert.equal(scan.observations.length, 4);
    const unauth = await fetch(`${base}/api/discovery/receiver/observations`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ discovery_id: 'AIRLINK-A', rssi_dbm: -60 }),
    });
    assert.ok([401, 503].includes(unauth.status));
  });
});

test('3D architecture map: cubicle origin, real endpoints only', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const html = fs.readFileSync(path.join(__dirname, '..', 'architecture.html'), 'utf8');
  assert.match(html, /Cubicle Origin/);
  assert.match(html, /ZENITH-01/);
  assert.match(html, /\/api\/discovery\/receiver/);
  assert.doesNotMatch(html, /\/api\/core\//);
  assert.doesNotMatch(html, /heart\.html/);
  const pub = fs.readFileSync(path.join(__dirname, '..', 'public', 'architecture.html'), 'utf8');
  assert.equal(pub, html);
});

const hardwareSpectrum = require('../lib/hardware-spectrum');

test('hardware spectrum: hashed figures, conversion chain, no raw MAC stored', async () => {
  assert.equal(hardwareSpectrum.normalizeMac('aa-bb-cc-dd-ee-ff'), 'AA:BB:CC:DD:EE:FF');
  assert.equal(hardwareSpectrum.normalizeMac('nope'), null);
  const snap = hardwareSpectrum.spectrum({ AIRLINK_HW_RING_MAC: 'AA:BB:CC:DD:EE:79' });
  assert.equal(snap.figures.length, 2);
  assert.equal(snap.figures[0].locally_recognized, true);
  assert.ok(snap.figures[0].figure_id.startsWith('HW-'));
  assert.ok(!JSON.stringify(snap).includes('AA:BB:CC:DD:EE:79'));
  assert.deepEqual(snap.conversion_chain.map((c) => c.stage),
    ['analog', 'micro', 'digital', 'protocol', 'daemon']);
  await withServer(async (base) => {
    const live = await (await fetch(`${base}/api/hardware-spectrum`)).json();
    assert.equal(live.figures[0].device_name, 'R01L 4179');
    assert.equal(live.figures[1].device_name, 'iTOUCH Air 4');
  });
});

const { endpointMap } = require('../lib/endpoint-map');

test('endpoint map: human/hardware/wetware nodes, hashed identifiers only', async () => {
  const snap = endpointMap({ AIRLINK_HW_PHONE_IMEI: '000000000000000' });
  assert.deepEqual(snap.spectrum, ['human', 'hardware', 'wetware']);
  assert.equal(snap.nodes.length, 5);
  const phone = snap.nodes.find((n) => n.node === 'HW-PHONE');
  assert.ok(phone.identifiers.some((i) => i.class === 'imei' && i.locally_recognized));
  assert.ok(!JSON.stringify(snap).includes('000000000000000'));
  for (const node of snap.nodes) {
    assert.ok(node.daemon && node.tele_number && node.endpoints.length);
  }
  await withServer(async (base) => {
    const live = await (await fetch(`${base}/api/endpoint-map`)).json();
    assert.equal(live.nodes.length, 5);
  });
});

const { communicate } = require('../lib/endpoint-map');

test('node-daemon communication: queued offline, delivered, unknown node', async () => {
  const offline = await communicate({ node: 'HW-PHONE', payload: 'ping' },
    async () => { throw new Error('offline'); });
  assert.equal(offline.acknowledgment.status, 'queued_daemon_offline');
  assert.equal(offline.to_daemon, 'SOLAR-02');
  const delivered = await communicate({ node: 'HUMAN-SELF-4179' },
    async () => ({ ok: true, json: async () => ({ queued: true }) }));
  assert.equal(delivered.acknowledgment.status, 'delivered_to_daemon_process');
  await assert.rejects(() => communicate({ node: 'NOPE' }), /unknown node/);
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/endpoint-map/communicate`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ node: 'WETWARE-STREAM', payload: 'telemetry-pulse' }),
    });
    const session = await res.json();
    assert.equal(res.status, 202);
    assert.ok(session.session_id.startsWith('COM-'));
  });
});

test('ionos scheme: file tree, schema tables, no raw identifiers, config gitignored', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const root = path.join(__dirname, '..', 'ionos');
  for (const rel of ['README-DEPLOY.md', 'sql/001_airlink_schema.sql',
    'public_html/airlink/index.php', 'public_html/airlink/config.example.php',
    'public_html/airlink/api/index.php', 'public_html/airlink/.htaccess',
    'scripts/verify.sh']) {
    assert.ok(fs.existsSync(path.join(root, rel)), rel);
  }
  const sql = fs.readFileSync(path.join(root, 'sql/001_airlink_schema.sql'), 'utf8');
  for (const table of ['airlink_daemons', 'airlink_nodes', 'airlink_identifiers',
    'airlink_endpoints', 'airlink_communications', 'airlink_observations',
    'airlink_compartments', 'airlink_ledger']) {
    assert.match(sql, new RegExp(`CREATE TABLE IF NOT EXISTS ${table}`));
  }
  assert.doesNotMatch(sql, /\b\d{15}\b/); // no IMEI-length values
  const gitignore = fs.readFileSync(path.join(__dirname, '..', '.gitignore'), 'utf8');
  assert.match(gitignore, /ionos\/public_html\/airlink\/config\.php/);
  assert.ok(!fs.existsSync(path.join(root, 'public_html/airlink/config.php')));
});

const { connectivity } = require('../lib/connectivity');

test('connectivity registry: true where real, safety false held with reasons', async () => {
  const snap = connectivity();
  assert.ok(snap.summary.true >= 11);
  const held = snap.links.filter((l) => !l.enabled);
  assert.ok(held.every((l) => l.reason));
  assert.equal(snap.links.find((l) => l.link === 'external_actions_enabled').enabled, false);
  assert.equal(snap.links.find((l) => l.link === 'github_pages').enabled, true);
  await withServer(async (base) => {
    const live = await (await fetch(`${base}/api/connectivity`)).json();
    assert.equal(live.module, 'Connectivity Registry');
  });
});

const { resolveAddress, addressRegistry, fileDataTree } = require('../lib/address-scheme');

test('node-daemon @ address scheme resolves active addresses', async () => {
  assert.equal(resolveAddress('hw-phone@solar-02').ok, true);
  assert.equal(resolveAddress('tele://zenith-01/human-self-4179').tele_number, 'TEL-001');
  const mismatch = resolveAddress('hw-phone@zenith-01');
  assert.equal(mismatch.ok, false);
  assert.equal(mismatch.canonical_address, 'hw-phone@solar-02');
  assert.equal(resolveAddress('not an address').ok, false);
  assert.equal(addressRegistry().addresses.length, 5);
  await withServer(async (base) => {
    const reg = await (await fetch(`${base}/api/address-scheme`)).json();
    assert.ok(reg.addresses.every((a) => a.active));
    const res = await fetch(`${base}/api/address-scheme/resolve`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ address: 'hw-ring-4179@zenith-01' }),
    });
    assert.equal((await res.json()).node_id, 'HW-RING-4179');
  });
});

test('loop-automated file data tree hashes the project', async () => {
  const tree = fileDataTree(require('node:path').join(__dirname, '..'));
  assert.ok(tree.file_count >= 50);
  assert.match(tree.root_sha256, /^[0-9a-f]{64}$/);
  await withServer(async (base) => {
    const live = await (await fetch(`${base}/api/file-tree`)).json();
    assert.equal(live.loop, 'regenerated_on_request');
    assert.ok(live.total_bytes > 0);
  });
});

const { ossRegistry, runOssCommand } = require('../lib/oss');

test('OSS essentials registry and commands', async () => {
  const snap = ossRegistry();
  assert.equal(snap.essentials.tasks.length, 7);
  assert.equal(snap.continuity.reservation_tiers.length, 5);
  assert.equal(snap.baphomet_complex.embodiment.left_shoulder, 'digital');
  assert.equal(snap.baphomet_complex.embodiment.right_shoulder, 'physical');
  assert.equal(snap.external_actions_enabled, false);
  assert.equal(runOssCommand('oss emit zenith').ok, true);
  assert.equal(runOssCommand('oss bogus').ok, false);
  const vars = JSON.parse(require('node:fs').readFileSync(
    require('node:path').join(__dirname, '..', 'oss', 'variables', 'oss.variables.json'), 'utf8'));
  assert.equal(vars.EXTERNAL_ACTIONS_ENABLED, false);
  await withServer(async (base) => {
    const live = await (await fetch(`${base}/api/oss`)).json();
    assert.equal(live.module, 'Operable Synthesis Server (OSS)');
  });
});
