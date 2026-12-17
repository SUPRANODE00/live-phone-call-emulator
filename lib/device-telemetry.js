'use strict';

/**
 * Android companion device telemetry (AIRLINK v1.5).
 *
 * The companion app sends a snapshot ONLY when the user initiates
 * transmission, authenticated with a private pairing key
 * (AIRLINK_DEVICE_KEY, set in the server environment — never in chat,
 * never committed). Privacy boundary: no IMEI, subscriber identifiers,
 * phone numbers, call audio, or cell-tower identifiers are accepted;
 * unknown fields are dropped by whitelist, identifier-like fields are
 * rejected outright. The companion does not control modem or antenna.
 */
const crypto = require('node:crypto');

const FORBIDDEN = ['imei', 'imsi', 'iccid', 'phone_number', 'subscriber_id', 'cell_id', 'tower_id', 'lac', 'tac', 'pci', 'earfcn', 'audio'];
const NETWORK_TYPES = ['LTE', '5G NR', 'UMTS', 'GSM', 'CDMA', 'UNKNOWN'];

function keyMatches(provided, expected) {
  if (!expected || !provided) return false;
  const a = Buffer.from(String(provided));
  const b = Buffer.from(String(expected));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function sanitizeSnapshot(input) {
  if (!input || typeof input !== 'object') throw new Error('snapshot must be an object');
  for (const key of Object.keys(input)) {
    if (FORBIDDEN.includes(key.toLowerCase())) {
      throw new Error(`forbidden identifier field rejected: ${key}`);
    }
  }
  const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null);
  const networkType = NETWORK_TYPES.includes(String(input.network_type || '').toUpperCase())
    ? String(input.network_type).toUpperCase() : 'UNKNOWN';
  return {
    source: 'ANDROID_COMPANION_DEVICE_REPORTED',
    network_type: networkType,
    cellular_dbm: num(input.cellular_dbm, -160, -30),
    cellular_level: num(input.cellular_level, 0, 4),
    wifi_connected: input.wifi_connected === true,
    wifi_rssi_dbm: num(input.wifi_rssi_dbm, -120, 0),
    wifi_link_speed_mbps: num(input.wifi_link_speed_mbps, 0, 10000),
    android_api_level: num(input.android_api_level, 1, 100),
    device_timestamp_utc: typeof input.timestamp_utc === 'string' ? input.timestamp_utc.slice(0, 40) : null,
    received_at_utc: new Date().toISOString(),
    identifiers_collected: false,
  };
}

function createDeviceTelemetryStore() {
  let latest = null;
  return {
    submit(input) { latest = sanitizeSnapshot(input); return latest; },
    latest() {
      if (!latest) {
        return {
          status: 'UNAVAILABLE',
          note: 'No Android companion snapshot received yet. Pair the companion with AIRLINK_DEVICE_KEY and send a snapshot from the app.',
          identifiers_collected: false,
          timestamp_utc: new Date().toISOString(),
        };
      }
      const ageSeconds = Math.floor((Date.now() - Date.parse(latest.received_at_utc)) / 1000);
      return { status: ageSeconds > 300 ? 'STALE' : 'DEVICE_REPORTED', age_seconds: ageSeconds, snapshot: latest };
    },
  };
}

module.exports = { keyMatches, sanitizeSnapshot, createDeviceTelemetryStore, FORBIDDEN };
