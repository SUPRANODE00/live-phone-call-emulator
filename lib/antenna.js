'use strict';

/**
 * AIRLINK v1.2 — Android-Antenna Module (SIMULATED)
 *
 * Models the essentials of an Android device's antenna subsystem as a
 * synthetic hardware/telemetry layer for ZENITH-01 and SOLAR-02.
 *
 * This module does NOT access the phone's actual antenna, modem, or
 * cellular signal, and it transmits no radio signals. Every value is
 * generated deterministically from the timestamp so diagnostics are
 * reproducible. A real-device integration would require a separate
 * Android companion application using supported Android APIs and
 * user-granted permissions.
 */
const { DAEMONS, resolveTeleAddress } = require('./tele-registry');

const RADIO_FAMILIES = Object.freeze([
  Object.freeze({ family: 'LTE', kind: 'cellular', bands: ['B2', 'B4', 'B12', 'B66'] }),
  Object.freeze({ family: '5G NR', kind: 'cellular', bands: ['n71', 'n41', 'n78'] }),
  Object.freeze({ family: 'Wi-Fi 2.4 GHz', kind: 'wlan', bands: ['2.4 GHz'] }),
  Object.freeze({ family: 'Wi-Fi 5 GHz', kind: 'wlan', bands: ['5 GHz'] }),
  Object.freeze({ family: 'Wi-Fi 6 GHz', kind: 'wlan', bands: ['6 GHz'] }),
  Object.freeze({ family: 'Bluetooth', kind: 'short-range', bands: ['2.4 GHz'] }),
  Object.freeze({ family: 'GNSS', kind: 'positioning', bands: ['L1', 'L5'] }),
]);

const ANTENNAS = Object.freeze([
  Object.freeze({ antenna_id: 'ANTENNA-A', daemon_id: 'ZENITH-01', tele_number: 'TEL-001', chains: ['MAIN', 'DIVERSITY'] }),
  Object.freeze({ antenna_id: 'ANTENNA-B', daemon_id: 'SOLAR-02', tele_number: 'TEL-002', chains: ['MAIN', 'DIVERSITY'] }),
]);

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const round1 = (v) => Math.round(v * 10) / 10;

/** Deterministic synthetic telemetry for one antenna at a given time. */
function antennaTelemetry(antenna, nowMs = Date.now()) {
  const phase = antenna.antenna_id === 'ANTENNA-A' ? 0 : 2.1;
  const t = nowMs / 1000;
  const wave = Math.sin(t / 17 + phase) * 0.6 + Math.sin(t / 5.3 + phase * 2) * 0.4; // -1..1
  const rssi_dbm = round1(-70 + wave * 14);          // synthetic, approx -84..-56
  const rsrp_dbm = round1(-95 + wave * 13);          // synthetic, approx -108..-82
  const snr_db = round1(clamp(12 + wave * 9, 0, 25));
  const link_quality_percent = Math.round(clamp(((rssi_dbm + 90) / 40) * 70 + (snr_db / 25) * 30, 0, 100));
  const selected_chain = wave >= -0.25 ? 'MAIN' : 'DIVERSITY';
  const daemon = DAEMONS.find((d) => d.daemon_id === antenna.daemon_id);
  return {
    antenna_id: antenna.antenna_id,
    daemon_id: antenna.daemon_id,
    tele_number: antenna.tele_number,
    tele_url: daemon ? daemon.tele_url : null,
    state: 'SIMULATED',
    physical_antenna_access: false,
    rf_transmission: false,
    external_actions_enabled: false,
    timestamp_utc: new Date(nowMs).toISOString(),
    chains: antenna.chains.map((chain) => ({
      chain,
      selected: chain === selected_chain,
      rssi_dbm: chain === selected_chain ? rssi_dbm : round1(rssi_dbm - 6),
    })),
    selected_chain,
    metrics: {
      rssi_dbm,
      rsrp_dbm,
      snr_db,
      link_quality_percent,
      note: 'Synthetic indicators only — not read from a physical Android antenna, modem, or cellular signal.',
    },
    orientation: {
      azimuth_deg: Math.round(((t / 9 + phase * 40) % 360 + 360) % 360),
      tilt_deg: round1(Math.sin(t / 11 + phase) * 35),
      note: 'Simulated orientation.',
    },
    radio_families: RADIO_FAMILIES.map((r) => r.family),
  };
}

function antennaRegistry(nowMs = Date.now()) {
  return {
    module: 'AIRLINK Android-Antenna Module',
    version: '1.2.0',
    state: 'SIMULATED',
    physical_antenna_access: false,
    rf_transmission: false,
    external_actions_enabled: false,
    timestamp_utc: new Date(nowMs).toISOString(),
    note: 'Synthetic antenna telemetry only. Does not read the physical Android antenna, modem, or cellular signal. Real-device integration requires a separate Android companion app using supported Android APIs and user-granted permissions.',
    radio_families: RADIO_FAMILIES,
    antennas: ANTENNAS.map((a) => antennaTelemetry(a, nowMs)),
  };
}

function antennaForAddress(address, nowMs = Date.now()) {
  const daemon = resolveTeleAddress(address);
  if (!daemon) return null;
  const antenna = ANTENNAS.find((a) => a.tele_number === daemon.tele_number);
  return antenna ? antennaTelemetry(antenna, nowMs) : null;
}

/** A timestamped virtual band-scan event across the modeled families. */
function virtualScan(address, nowMs = Date.now()) {
  const telemetry = antennaForAddress(address, nowMs);
  if (!telemetry) return null;
  return {
    kind: 'virtual_scan',
    antenna_id: telemetry.antenna_id,
    daemon_id: telemetry.daemon_id,
    tele_number: telemetry.tele_number,
    state: 'SIMULATED',
    timestamp_utc: new Date(nowMs).toISOString(),
    results: RADIO_FAMILIES.map((r, i) => ({
      family: r.family,
      bands: r.bands,
      synthetic_rssi_dbm: round1(telemetry.metrics.rssi_dbm - i * 3),
      detected: 'simulated',
    })),
  };
}

module.exports = { RADIO_FAMILIES, ANTENNAS, antennaTelemetry, antennaRegistry, antennaForAddress, virtualScan };
