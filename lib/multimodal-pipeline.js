'use strict';

/**
 * Adaptive Multimodal Transmission & Continuity Pipeline (AIRLINK v1.9;
 * pasted as "v1.8"). RAT here = Radio Access Technology (cellular /
 * O-RAN context) — explicitly NOT a Remote Access Tool; no remote
 * device access or administration is built.
 *
 * Agent coordinates, Broker selects transport/destination, Client
 * receives/acknowledges/reports delivery, Daemons keep independent
 * identity/continuity. Modalities are simulated interfaces:
 * subwoofer/acoustic, sonar, O-RAN, infrared, analog/micro/digital
 * conversion stages. Physical RF/acoustic/optical transmission would
 * require authorized hardware and compliant power limits — software
 * simulation alone provides no real-world transmission capability.
 * external_actions_enabled=false.
 */
const crypto = require('node:crypto');
const { provenanceEnvelope } = require('./intersection-engine');
const orthogonal = require('./orthogonal');

const INCREMENTS = Object.freeze([
  'Source and identity',
  'Signal conditioning',
  'Protocol translation',
  'Transport selection',
  'Authorized transmission interface',
  'Destination detection',
  'Delivery acknowledgment',
  'Continuity and recovery',
]);

const MODALITIES = Object.freeze([
  Object.freeze({ id: 'websocket-bridge', name: 'WebSocket bridge (existing relay)', kind: 'digital', status: 'operational_local', simulated_range_ft: null }),
  Object.freeze({ id: 'ble-discovery', name: 'Bluetooth LE discovery', kind: 'radio-access-technology', status: 'opt_in_android_only', simulated_range_ft: 250 }),
  Object.freeze({ id: 'subwoofer-acoustic', name: 'Subwoofer / acoustic', kind: 'acoustic', status: 'simulated_model', simulated_range_ft: 60, note: 'audio-frequency signal modeling and diagnostics only; no sound emitted by this software' }),
  Object.freeze({ id: 'sonar', name: 'Sonar', kind: 'acoustic', status: 'simulated_model', simulated_range_ft: 300, note: 'acoustic ranging/echo-processing interface model only' }),
  Object.freeze({ id: 'o-ran', name: 'O-RAN', kind: 'radio-access-technology', status: 'UNAVAILABLE', simulated_range_ft: null, note: 'radio access network integration requires authorized operator hardware/interfaces; not connected' }),
  Object.freeze({ id: 'infrared', name: 'Infrared', kind: 'optical', status: 'simulated_model', simulated_range_ft: 30, note: 'optical transmission/receiver interface model only; line-of-sight assumed in model' }),
  Object.freeze({ id: 'analog-micro-digital', name: 'Analog / micro / digital', kind: 'conversion', status: 'simulated_model', simulated_range_ft: null, note: 'signal conversion and processing stages model' }),
]);

function brokerSelect({ modality, distance_ft } = {}) {
  if (modality) {
    const found = MODALITIES.find((m) => m.id === modality);
    if (!found) throw new Error(`unknown modality: ${modality}`);
    if (found.status === 'UNAVAILABLE') {
      return { selected: null, requested: modality, status: 'unavailable', reason: found.note };
    }
    return { selected: found.id, status: 'selected', reason: 'explicit modality request' };
  }
  const distance = typeof distance_ft === 'number' ? distance_ft : 0;
  const candidates = MODALITIES.filter((m) =>
    m.status !== 'UNAVAILABLE' && (m.simulated_range_ft === null || distance <= m.simulated_range_ft));
  const preferred = ['websocket-bridge', 'ble-discovery', 'sonar', 'subwoofer-acoustic', 'infrared'];
  const chosen = preferred.map((id) => candidates.find((m) => m.id === id)).find(Boolean);
  return {
    selected: chosen ? chosen.id : null,
    status: chosen ? 'selected' : 'no_route',
    reason: `broker adaptation for simulated distance ${distance} ft`,
  };
}

function createPipeline() {
  const sessions = new Map();
  let lastChainHash = null;

  function transmit({ from, to, payload = 'synthetic-signal-pulse', modality, distance_ft } = {}) {
    const poles = orthogonal.POLES;
    const source = poles.find((p) => p.tele_number === from || p.daemon_id === from);
    const dest = poles.find((p) => p.tele_number === to || p.daemon_id === to);
    if (!source || !dest) throw new Error('from/to must be TEL-001..TEL-004 daemon identities');
    const route = brokerSelect({ modality, distance_ft });
    const sessionId = `TX-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const now = new Date().toISOString();
    const increments = INCREMENTS.map((name, i) => ({
      increment: i + 1,
      name,
      status: route.selected ? 'completed_simulated' : (i < 3 ? 'completed_simulated' : 'blocked_no_route'),
      timestamp_utc: now,
      metrics: { simulated: true },
    }));
    const session = {
      session_id: sessionId,
      agent: 'AIRLINK-AGENT',
      broker_route: route,
      client: dest.daemon_id,
      from: source.tele_number,
      to: dest.tele_number,
      payload: String(payload).slice(0, 500),
      increments,
      loop: 'Backend -> adapter -> transmission interface -> destination -> acknowledgment -> backend',
      acknowledgment: route.selected
        ? { status: 'acknowledged_simulated', by: dest.daemon_id, timestamp_utc: now }
        : { status: 'not_delivered', reason: route.reason },
      continuity: {
        resume_token: crypto.randomUUID(),
        resumable: true,
        note: 'Interrupted sessions may resume where authorized; token is a model identifier.',
      },
      state: 'SIMULATED',
      external_actions_enabled: false,
      timestamp_utc: now,
    };
    session.provenance = provenanceEnvelope(
      { session_id: sessionId, from: session.from, to: session.to, route: route.selected }, lastChainHash);
    lastChainHash = session.provenance.chain_hash_sha256;
    sessions.set(sessionId, session);
    return session;
  }

  function snapshot() {
    return {
      pipeline: 'Adaptive Multimodal Transmission & Continuity Pipeline',
      rat_interpretation: 'Radio Access Technology (not Remote Access Tool; no remote device access built)',
      state: 'SIMULATED',
      external_actions_enabled: false,
      timestamp_utc: new Date().toISOString(),
      components: {
        agent: 'Coordinates transmission tasks and routing',
        broker: 'Selects the appropriate transport and destination',
        client: 'Receives, acknowledges, and reports delivery',
        daemons: orthogonal.POLES.map((p) => `${p.daemon_id} ${p.tele_number}`),
      },
      modalities: MODALITIES,
      increments: INCREMENTS.map((name, i) => ({ increment: i + 1, name })),
      loop: 'Backend -> adapter -> transmission interface -> destination -> acknowledgment -> backend',
      sessions: [...sessions.values()].slice(-20),
      endpoints: {
        pipeline: 'GET /api/multimodal',
        transmit: 'POST /api/multimodal/transmit {from,to,payload,modality?,distance_ft?}',
        session: 'GET /api/multimodal/sessions/:id',
      },
      safety: 'Physical RF/acoustic/optical transmission requires authorized hardware and compliant power limits; simulation alone provides no real-world transmission capability.',
    };
  }

  return { transmit, snapshot, sessions, brokerSelect };
}

module.exports = { INCREMENTS, MODALITIES, brokerSelect, createPipeline };
