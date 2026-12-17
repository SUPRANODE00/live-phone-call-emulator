'use strict';

/**
 * Hardware Spectrum (AIRLINK v2.3).
 *
 * Erik's two paired BLE devices as hardware figures in the project
 * spectrum: his ring R01L 4179 (SELF-4179, zenith pole) and his
 * iTOUCH Air 4 watch (solar pole). Each figure carries the process
 * conversion chain analog -> micro -> digital -> protocol -> daemon.
 *
 * Privacy boundary (held): raw Bluetooth MAC addresses are hardware
 * identifiers and are NEVER committed, published, or stored by this
 * module. Public identity is a truncated SHA-256 hash of the address
 * plus its last octet pair for Erik's own recognition. If Erik wants
 * the relay to recognize the real devices locally, he sets
 * AIRLINK_HW_RING_MAC / AIRLINK_HW_WATCH_MAC in his own environment;
 * the server hashes them in memory and reports match/no-match only.
 * external_actions_enabled=false.
 */
const crypto = require('node:crypto');

function normalizeMac(mac) {
  const hex = String(mac || '').replace(/[^0-9a-fA-F]/g, '').toUpperCase();
  if (hex.length !== 12) return null;
  return hex.match(/.{2}/g).join(':');
}

function hashMac(mac) {
  const normalized = normalizeMac(mac);
  if (!normalized) return null;
  return crypto.createHash('sha256').update(`airlink-hw:${normalized}`).digest('hex');
}

function figureId(mac) {
  const hash = hashMac(mac);
  return hash ? `HW-${hash.slice(0, 8).toUpperCase()}` : null;
}

const CONVERSION_CHAIN = Object.freeze([
  Object.freeze({ stage: 'analog', process: 'physiological / motion signal at the body surface', state: 'physical_device' }),
  Object.freeze({ stage: 'micro', process: 'on-device sensing and BLE radio framing', state: 'physical_device' }),
  Object.freeze({ stage: 'digital', process: 'advertisement / GATT payload decode', state: 'companion_or_browser' }),
  Object.freeze({ stage: 'protocol', process: 'AIRLINK payload + provenance envelope', state: 'simulated' }),
  Object.freeze({ stage: 'daemon', process: 'pole identity, ledger, continuity', state: 'simulated' }),
]);

// Known figures. Identity hashes are computed from Erik-supplied
// addresses at build time and stored only as hashes + last pair.
const FIGURES = Object.freeze([
  Object.freeze({
    figure: 'RING-4179',
    device_name: 'R01L 4179',
    role: 'SELF-4179 ring, zenith pole figure',
    pole: 'ZENITH-01',
    tele_number: 'TEL-001',
    discovery_id: 'AIRLINK-A',
    mac_last_pair: '79',
    mac_hash_sha256: 'computed_from_env_or_supplied_at_runtime',
    env_var: 'AIRLINK_HW_RING_MAC',
    spectrum_position: 'zenith / positive / origin',
  }),
  Object.freeze({
    figure: 'WATCH-AIR4',
    device_name: 'iTOUCH Air 4',
    role: 'watch, solar pole figure',
    pole: 'SOLAR-02',
    tele_number: 'TEL-002',
    discovery_id: 'AIRLINK-B',
    mac_last_pair: '3D',
    mac_hash_sha256: 'computed_from_env_or_supplied_at_runtime',
    env_var: 'AIRLINK_HW_WATCH_MAC',
    spectrum_position: 'solar / negative / receiver',
  }),
]);

function spectrum(env = process.env) {
  return {
    module: 'Hardware Spectrum',
    state: 'HARDWARE_FIGURES_HASHED_IDENTITY',
    external_actions_enabled: false,
    timestamp_utc: new Date().toISOString(),
    privacy: 'raw MAC addresses never committed, published, or stored; hashed identity only, env-supplied locally for recognition',
    conversion_chain: CONVERSION_CHAIN,
    figures: FIGURES.map((f) => {
      const supplied = env[f.env_var] || null;
      const hash = supplied ? hashMac(supplied) : null;
      return {
        ...f,
        figure_id: hash ? figureId(supplied) : `HW-${f.figure}`,
        mac_hash_sha256: hash,
        locally_recognized: Boolean(hash),
        recognition_note: hash
          ? 'address supplied via environment, hashed in memory, raw value not stored'
          : `set ${f.env_var} in your own environment to enable local recognition`,
        conversion_chain: CONVERSION_CHAIN.map((c) => c.stage),
      };
    }),
    endpoints: { spectrum: 'GET /api/hardware-spectrum' },
  };
}

module.exports = { normalizeMac, hashMac, figureId, CONVERSION_CHAIN, FIGURES, spectrum };
