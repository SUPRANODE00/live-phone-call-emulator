'use strict';

/**
 * Spatial Discovery Receiver (AIRLINK v2.0).
 *
 * The receiving half of Dual-Node Spatial Discoverability: scans for
 * AIRLINK BLE service advertisements, decodes the 8-byte payload,
 * identifies daemon + hovercraft, and tracks advertised radius /
 * elevation profiles with observed RSSI and last-seen state.
 *
 * Real scanning happens only in the Android companion after the user
 * grants Nearby Devices permission and presses START SCAN; observed
 * advertisements are reported to POST /api/discovery/receiver/observations
 * with the pairing key. This module also provides a clearly labelled
 * simulated scan for the dashboard. No GPS, phone numbers, IMEI, or
 * stable MAC addresses are stored — observations carrying identifier
 * fields are rejected. external_actions_enabled=false.
 */
const discovery = require('./discovery');

const FORBIDDEN_FIELDS = ['imei', 'imsi', 'mac', 'mac_address', 'phone', 'phone_number', 'gps', 'latitude', 'longitude', 'cell_id'];

function estimateDistanceFt(rssiDbm) {
  if (typeof rssiDbm !== 'number' || !Number.isFinite(rssiDbm)) return null;
  // Log-distance path-loss model, tx power -59 dBm at 1 m, n=2. Model only.
  const meters = Math.pow(10, (-59 - rssiDbm) / 20);
  return Math.round(meters * 3.28084 * 10) / 10;
}

function createReceiver() {
  const observations = new Map(); // discovery_id -> latest observation

  function ingest(input = {}, source = 'device-reported') {
    for (const field of FORBIDDEN_FIELDS) {
      if (field in input) {
        const err = new Error(`identifier field rejected: ${field}`);
        err.code = 'identifier_rejected';
        throw err;
      }
    }
    let decoded;
    if (input.payload_hex) {
      decoded = discovery.decodePayload(Buffer.from(String(input.payload_hex), 'hex'));
    } else if (input.discovery_id) {
      const profile = discovery.PROFILES.find((p) => p.discovery_id === input.discovery_id);
      if (!profile) throw new Error(`unknown discovery_id: ${input.discovery_id}`);
      decoded = discovery.decodePayload(discovery.encodePayload(profile));
    } else {
      throw new Error('payload_hex or discovery_id required');
    }
    if (!decoded.daemon_id) throw new Error('unrecognized AIRLINK payload');
    const profile = discovery.PROFILES.find((p) => p.daemon_id === decoded.daemon_id);
    const rssi = typeof input.rssi_dbm === 'number' ? input.rssi_dbm : null;
    const distance = estimateDistanceFt(rssi);
    const observation = {
      discovery_id: profile.discovery_id,
      daemon_id: decoded.daemon_id,
      tele_number: decoded.tele_number,
      hovercraft_id: decoded.hovercraft_id,
      radius_ft: decoded.radius_ft,
      elevation_ft: decoded.elevation_ft,
      capability_flags: decoded.capability_flags,
      rssi_dbm: rssi,
      estimated_distance_ft: distance,
      within_advertised_radius: distance === null ? null : distance <= decoded.radius_ft,
      source,
      state: source === 'simulated' ? 'SIMULATED' : 'DEVICE_REPORTED',
      last_seen_utc: new Date().toISOString(),
      seen_count: (observations.get(profile.discovery_id)?.seen_count || 0) + 1,
    };
    observations.set(profile.discovery_id, observation);
    return observation;
  }

  function simulatedScan(seed = Date.now()) {
    // Deterministic-ish synthetic RSSI per profile, labelled SIMULATED.
    return discovery.PROFILES.map((profile, i) => {
      const rssi = -55 - ((seed >> (i * 4)) % 35);
      return ingest({ discovery_id: profile.discovery_id, rssi_dbm: rssi }, 'simulated');
    });
  }

  function snapshot() {
    const now = Date.now();
    return {
      receiver: 'Spatial Discovery Receiver',
      service_uuid: discovery.SERVICE_UUID,
      state: 'RECEIVER_READY_SCAN_OPT_IN',
      external_actions_enabled: false,
      timestamp_utc: new Date().toISOString(),
      scan_note: 'Real BLE scanning only in the Android companion after Nearby Devices permission + START SCAN; simulated scan is labelled SIMULATED.',
      privacy: 'no GPS, phone number, IMEI, or stable MAC stored; identifier fields rejected',
      beacons: discovery.PROFILES.map((profile) => {
        const obs = observations.get(profile.discovery_id) || null;
        return {
          discovery_id: profile.discovery_id,
          daemon_id: profile.daemon_id,
          tele_number: profile.tele_number,
          hovercraft_id: profile.hovercraft_id,
          advertised_radius_ft: profile.radius_ft,
          advertised_elevation_ft: profile.elevation_ft,
          observed: obs !== null,
          stale: obs ? (now - Date.parse(obs.last_seen_utc) > 5 * 60 * 1000) : null,
          observation: obs,
        };
      }),
      endpoints: {
        receiver: 'GET /api/discovery/receiver',
        simulated_scan: 'POST /api/discovery/receiver/simulated-scan',
        observations: 'POST /api/discovery/receiver/observations (pairing key required)',
      },
    };
  }

  return { ingest, simulatedScan, snapshot, observations };
}

module.exports = { createReceiver, estimateDistanceFt, FORBIDDEN_FIELDS };
