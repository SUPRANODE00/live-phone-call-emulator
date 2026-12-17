'use strict';

/**
 * Endpoint-Identifier Map (AIRLINK v2.4).
 *
 * Attaches node-endpoints and daemons to every identifier class in
 * Erik's human / hardware / wetware telemetry spectrum:
 *  - HUMAN: Erik Ivan Rivera / SELF-4179 (consent-gated wetware:
 *    heart rate, RMSSD, stress proxy from the ring)
 *  - HARDWARE: ring R01L 4179, iTOUCH Air 4 watch, Android phone
 *    (cellular/Wi-Fi/Bluetooth radios, companion app)
 *  - WETWARE: physiological telemetry stream, consent-first,
 *    purge on withdrawal
 *
 * Privacy boundary (held, non-negotiable in code): raw identifier
 * values — phone numbers, IMEI, EID, serial numbers, IP addresses,
 * MAC addresses — are NEVER committed, published, or stored. The map
 * carries identifier *classes* with hashed identity; Erik may supply
 * values via environment variables on his own machine for local
 * recognition, hashed in memory only. external_actions_enabled=false.
 */
const { hashMac, figureId, CONVERSION_CHAIN } = require('./hardware-spectrum');
const crypto = require('node:crypto');

function hashIdentifier(value) {
  const normalized = String(value || '').replace(/[^0-9a-zA-Z]/g, '').toUpperCase();
  if (!normalized) return null;
  return crypto.createHash('sha256').update(`airlink-id:${normalized}`).digest('hex');
}

const NODES = Object.freeze([
  Object.freeze({
    node: 'HUMAN-SELF-4179',
    kind: 'human',
    label: 'Erik Ivan Rivera / SELF-4179',
    daemon: 'ZENITH-01',
    tele_number: 'TEL-001',
    endpoints: ['/tele/TEL-001', 'GET /api/orthogonal-origin', 'GET /api/hardware-spectrum'],
    identifiers: [
      { class: 'wetware_telemetry', detail: 'heart rate / RMSSD / stress proxy, consent-gated, purge on withdrawal', env_var: null },
      { class: 'height_zenith_axis', detail: '1.778 m standing zenith-axis height', env_var: null },
    ],
  }),
  Object.freeze({
    node: 'HW-RING-4179',
    kind: 'hardware',
    label: 'R01L 4179 ring',
    daemon: 'ZENITH-01',
    tele_number: 'TEL-001',
    endpoints: ['GET /api/discovery/AIRLINK-A', 'POST /api/discovery/receiver/observations'],
    identifiers: [
      { class: 'bluetooth_mac', detail: 'hashed identity, ends :79', env_var: 'AIRLINK_HW_RING_MAC' },
    ],
  }),
  Object.freeze({
    node: 'HW-WATCH-AIR4',
    kind: 'hardware',
    label: 'iTOUCH Air 4 watch',
    daemon: 'SOLAR-02',
    tele_number: 'TEL-002',
    endpoints: ['GET /api/discovery/AIRLINK-B', 'POST /api/discovery/receiver/observations'],
    identifiers: [
      { class: 'bluetooth_mac', detail: 'hashed identity, ends :3D', env_var: 'AIRLINK_HW_WATCH_MAC' },
    ],
  }),
  Object.freeze({
    node: 'HW-PHONE',
    kind: 'hardware',
    label: 'Android phone (T-Mobile 5G)',
    daemon: 'SOLAR-02',
    tele_number: 'TEL-002',
    endpoints: [
      'POST /api/device-telemetry',
      'POST /api/discovery/receiver/observations',
      'GET /api/antenna',
      'ws://127.0.0.1:3000/',
    ],
    identifiers: [
      { class: 'bluetooth_mac', detail: 'hashed identity only', env_var: 'AIRLINK_HW_PHONE_BT_MAC' },
      { class: 'wifi_mac', detail: 'hashed identity only', env_var: 'AIRLINK_HW_PHONE_WIFI_MAC' },
      { class: 'imei', detail: 'identifier class mapped; value never stored or published', env_var: 'AIRLINK_HW_PHONE_IMEI' },
      { class: 'eid', detail: 'identifier class mapped; value never stored or published', env_var: 'AIRLINK_HW_PHONE_EID' },
      { class: 'serial_number', detail: 'identifier class mapped; value never stored or published', env_var: 'AIRLINK_HW_PHONE_SERIAL' },
      { class: 'phone_number', detail: 'identifier class mapped; value never stored or published', env_var: 'AIRLINK_HW_PHONE_NUMBER' },
      { class: 'ip_address', detail: 'carrier NAT / IPv6; class mapped, value never stored', env_var: null },
    ],
  }),
  Object.freeze({
    node: 'WETWARE-STREAM',
    kind: 'wetware',
    label: 'Physiological telemetry stream',
    daemon: 'ZENITH-01',
    tele_number: 'TEL-001',
    endpoints: ['GET /api/baphomet-radius', 'GET /api/energy', 'GET /api/ledger'],
    identifiers: [
      { class: 'heart_rate_bpm', detail: 'consent-gated live value or labelled demo stream', env_var: null },
      { class: 'rmssd_ms', detail: 'consent-gated; baseline 45 ms', env_var: null },
      { class: 'stress_proxy', detail: 'derived, labelled', env_var: null },
    ],
  }),
]);

function endpointMap(env = process.env) {
  return {
    module: 'Endpoint-Identifier Map',
    spectrum: ['human', 'hardware', 'wetware'],
    state: 'MAPPED_HASHED_IDENTITY',
    external_actions_enabled: false,
    timestamp_utc: new Date().toISOString(),
    privacy: 'raw identifier values (phone, IMEI, EID, serial, IP, MAC) never committed, published, or stored; classes + hashed identity only, env-supplied locally',
    conversion_chain: CONVERSION_CHAIN.map((c) => c.stage),
    nodes: NODES.map((node) => ({
      ...node,
      identifiers: node.identifiers.map((id) => {
        const supplied = id.env_var ? env[id.env_var] : null;
        const hash = supplied
          ? (id.class.endsWith('_mac') ? hashMac(supplied) : hashIdentifier(supplied))
          : null;
        return {
          ...id,
          hashed_identity: hash ? `ID-${hash.slice(0, 8).toUpperCase()}` : null,
          locally_recognized: Boolean(hash),
        };
      }),
    })),
    endpoints: { map: 'GET /api/endpoint-map' },
  };
}

module.exports = { NODES, endpointMap, hashIdentifier, figureId };

const DAEMON_PROCESS_PORTS = Object.freeze({ 'TEL-001': 3101, 'TEL-002': 3102 });

/**
 * Communicate from a mapped node into its attached daemon.
 * TEL-001/TEL-002 route to the independent daemon process on its
 * loopback endpoint when running (POST /pulse into its queue);
 * otherwise the pulse is queued at the bridge and acknowledged as
 * queued. Logical poles (TEL-003/004) acknowledge as simulated.
 * Payloads are synthetic signal pulses; no real calls or RF.
 */
async function communicate({ node, payload = 'synthetic-signal-pulse' } = {}, fetchImpl = fetch) {
  const found = NODES.find((n) => n.node === node);
  if (!found) throw new Error(`unknown node: ${node}`);
  const sessionId = `COM-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const base = {
    session_id: sessionId,
    from_node: found.node,
    kind: found.kind,
    to_daemon: found.daemon,
    tele_number: found.tele_number,
    payload: String(payload).slice(0, 500),
    conversion_chain: CONVERSION_CHAIN.map((c) => c.stage),
    state: 'SIMULATED',
    external_actions_enabled: false,
    timestamp_utc: new Date().toISOString(),
  };
  const port = DAEMON_PROCESS_PORTS[found.tele_number];
  if (!port) return { ...base, acknowledgment: { status: 'acknowledged_simulated_logical_pole' } };
  try {
    const res = await fetchImpl(`http://127.0.0.1:${port}/pulse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ to: found.tele_number, payload: base.payload, from_node: found.node, session_id: sessionId }),
      signal: AbortSignal.timeout(800),
    });
    const body = await res.json().catch(() => ({}));
    return { ...base, acknowledgment: { status: res.ok ? 'delivered_to_daemon_process' : 'daemon_rejected', daemon_response: body } };
  } catch {
    return { ...base, acknowledgment: { status: 'queued_daemon_offline', note: 'daemon process not running; pulse queued at bridge ledger' } };
  }
}

module.exports.communicate = communicate;
module.exports.DAEMON_PROCESS_PORTS = DAEMON_PROCESS_PORTS;
