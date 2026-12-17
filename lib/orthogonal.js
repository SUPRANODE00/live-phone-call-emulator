'use strict';

/**
 * Antipodal Polarity & Orthogonal-Origin architecture (AIRLINK).
 *
 * A second antipodal pair (LUNA-03 / ECLIPSE-04, axis Y) intersects
 * the original ZENITH-01 / SOLAR-02 axis (X) at 90 degrees. Each
 * daemon carries a logical polarity (+/-) and a battery-inspired
 * energy model. The axis intersection is a controlled boundary:
 * ORIGIN-INTERSECTION-01 exists only as a separately identified,
 * consent-authorized logical compartment — the injunction gate
 * defaults to DENY and no origin is created without explicit consent.
 *
 * Safety: EMF micro-frequency behavior is synthetic signals/metrics
 * only, never instructions to generate/transmit physical EM energy.
 * Battery metrics are software-generated reference values, not
 * measurements of physical batteries or fields. BLE stays opt-in.
 */
const r2 = (v) => Math.round(v * 100) / 100;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

const POLES = Object.freeze([
  Object.freeze({ daemon_id: 'ZENITH-01', tele_number: 'TEL-001', tele_url: 'tele://zenith-01', axis: 'X', bearing_deg: 0, polarity: '+', pole: 'positive' }),
  Object.freeze({ daemon_id: 'SOLAR-02', tele_number: 'TEL-002', tele_url: 'tele://solar-02', axis: 'X', bearing_deg: 180, polarity: '-', pole: 'negative' }),
  Object.freeze({ daemon_id: 'LUNA-03', tele_number: 'TEL-003', tele_url: 'tele://luna-03', axis: 'Y', bearing_deg: 90, polarity: '+', pole: 'positive', identity: 'Orthogonal Origin Daemon', virtual_os: 'LUNA CORE', role: 'Transmitter', circuit: 'CIRCUIT C' }),
  Object.freeze({ daemon_id: 'ECLIPSE-04', tele_number: 'TEL-004', tele_url: 'tele://eclipse-04', axis: 'Y', bearing_deg: 270, polarity: '-', pole: 'negative', identity: 'Orthogonal Antipode Daemon', virtual_os: 'ECLIPSE KERNEL', role: 'Receiver', circuit: 'CIRCUIT D' }),
]);

const LAYERS = Object.freeze([
  'Injunction and access gate',
  'Metrics and telemetry',
  'Labs and validation',
  'Interfaces and collection',
  'Format and protocol translators',
  'Omni-lingual intelligence',
  'Crypto-lingual processing',
  'Expanding capsule, retention, and revocation',
]);

function batteryModel(pole, nowMs = Date.now()) {
  const phase = pole.bearing_deg * Math.PI / 180;
  const t = nowMs / 1000;
  const wave = Math.sin(t / 23 + phase) * 0.6 + Math.sin(t / 7.1 + phase * 2) * 0.4;
  const soc = Math.round(clamp(65 + wave * 25, 5, 100));
  const capacityMah = 5000;
  const voltage = r2(3.7 + (soc / 100) * 0.5);
  const currentMa = Math.round((pole.polarity === '+' ? 1 : -1) * (180 + wave * 90));
  return {
    model: 'battery-inspired logical polarity (synthetic reference metrics)',
    polarity: pole.polarity,
    voltage_v: voltage,
    current_ma: currentMa,
    direction: currentMa >= 0 ? 'charging-model' : 'discharging-model',
    capacity_mah: capacityMah,
    state_of_charge_percent: soc,
    stored_energy_wh: r2((capacityMah / 1000) * voltage * (soc / 100)),
    synthetic_signal: {
      frequency_hz: r2(7.83 + wave * 0.4),
      amplitude: r2(clamp(0.5 + wave * 0.3, 0, 1)),
      note: 'synthetic micro-frequency metric only — no physical EMF generation or transmission',
    },
  };
}

function antennaModel(pole, nowMs = Date.now()) {
  const phase = pole.bearing_deg * Math.PI / 180;
  const t = nowMs / 1000;
  const wave = Math.sin(t / 17 + phase) * 0.6 + Math.sin(t / 5.3 + phase * 2) * 0.4;
  const rssi = r2(-70 + wave * 14);
  const snr = r2(clamp(12 + wave * 9, 0, 25));
  return {
    rssi_dbm: rssi,
    rsrp_dbm: r2(-95 + wave * 13),
    snr_db: snr,
    link_quality_percent: Math.round(clamp(((rssi + 90) / 40) * 70 + (snr / 25) * 30, 0, 100)),
    selected_chain: wave >= -0.25 ? 'MAIN' : 'DIVERSITY',
    state: 'SIMULATED',
  };
}

function poleView(pole, nowMs = Date.now()) {
  return { ...pole, battery: batteryModel(pole, nowMs), antenna: antennaModel(pole, nowMs), state: 'SIMULATED' };
}

function orthogonalOrigin(nowMs = Date.now()) {
  return {
    module: 'AIRLINK Antipodal Polarity & Orthogonal-Origin',
    state: 'SIMULATED',
    external_actions_enabled: false,
    timestamp_utc: new Date(nowMs).toISOString(),
    axes: [
      { axis: 'X', pair: ['ZENITH-01', 'SOLAR-02'], antipodal: true },
      { axis: 'Y', pair: ['LUNA-03', 'ECLIPSE-04'], antipodal: true },
    ],
    intersection_angle_deg: 90,
    poles: POLES.map((p) => poleView(p, nowMs)),
    intersection: {
      origin_id: 'ORIGIN-INTERSECTION-01',
      injunction: {
        gate: 'DENY_BY_DEFAULT',
        rule: 'A new origin at the axis intersection may be created only as a separately identified, consent-authorized logical compartment.',
        consent_authorized: false,
        origin_created: false,
      },
      encapsulation_layers: LAYERS.map((name, i) => ({ layer: i + 1, name, state: 'defined_not_operational' })),
    },
    safety: 'Synthetic metrics only; no physical EMF generation/transmission; BLE discovery opt-in.',
  };
}

function teleDiagnostic(address, nowMs = Date.now()) {
  const wanted = String(address || '').trim().toUpperCase();
  const pole = POLES.find((p) => p.tele_number === wanted || p.daemon_id === wanted);
  if (!pole) return null;
  return {
    ...poleView(pole, nowMs),
    diagnostic: `/tele/${pole.tele_number}`,
    external_actions_enabled: false,
    timestamp_utc: new Date(nowMs).toISOString(),
  };
}

module.exports = { POLES, LAYERS, batteryModel, orthogonalOrigin, teleDiagnostic };
