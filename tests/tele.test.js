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
