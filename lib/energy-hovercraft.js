'use strict';

/**
 * Energy retention/amplifier + EMF hovercraft radius shield +
 * Baphomet Radius interface (AIRLINK v1.5, SIMULATED / SYMBOLIC).
 *
 * Each daemon model "retains" synthetic energy-current units derived
 * from its simulated antenna telemetry and applies a symbolic
 * amplification factor. A receptive hovercraft model hovers above each
 * daemon on the zenith axis, projecting a radius-sweep EMF shield with
 * elevation, shield radius, and circumference in feet, plus a circular
 * geofence. The Baphomet Radius interface exposes these capabilities
 * per daemon.
 *
 * Boundary: no real energy is harvested, retained, or amplified from
 * cellular towers; no EMF is generated or measured; no physical
 * hovercraft exists. All values are deterministic synthetic model
 * units for visualization and interface testing.
 * external_actions_enabled=false.
 */
const { DAEMONS, resolveTeleAddress } = require('./tele-registry');
const { antennaForAddress } = require('./antenna');

const FT_PER_M = 3.28084;
const r2 = (v) => Math.round(v * 100) / 100;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

const HOVERCRAFT = Object.freeze([
  Object.freeze({ hovercraft_id: 'HOVERCRAFT-ZENITH', daemon_id: 'ZENITH-01', tele_number: 'TEL-001', elevation_ft: 144, shield_radius_ft: 417.9 }),
  Object.freeze({ hovercraft_id: 'HOVERCRAFT-SOLAR', daemon_id: 'SOLAR-02', tele_number: 'TEL-002', elevation_ft: 120, shield_radius_ft: 360 }),
]);

function energyModel(daemon, nowMs = Date.now()) {
  const antenna = antennaForAddress(daemon.tele_number, nowMs);
  // Synthetic tower-current input derived from simulated RSRP/SNR.
  const inputUnits = r2(clamp((antenna.metrics.rsrp_dbm + 120) * 1.6 + antenna.metrics.snr_db * 1.2, 0, 100));
  const retentionEfficiency = 0.82; // symbolic model constant
  const retainedUnits = r2(inputUnits * retentionEfficiency);
  const amplificationFactor = r2(1 + (antenna.metrics.link_quality_percent / 100) * 1.5); // x1.00–x2.50 symbolic
  const amplifiedUnits = r2(retainedUnits * amplificationFactor);
  return {
    source: 'simulated cellular-tower energy current (model units, not watts)',
    real_energy_harvesting: false,
    input_units: inputUnits,
    retention_efficiency: retentionEfficiency,
    retained_units: retainedUnits,
    amplification_factor: amplificationFactor,
    amplified_units: amplifiedUnits,
    reserve_percent: Math.round(clamp(amplifiedUnits, 0, 100)),
    derived_from: { rsrp_dbm: antenna.metrics.rsrp_dbm, snr_db: antenna.metrics.snr_db, link_quality_percent: antenna.metrics.link_quality_percent },
  };
}

function hovercraftModel(daemon, nowMs = Date.now()) {
  const craft = HOVERCRAFT.find((h) => h.tele_number === daemon.tele_number);
  const sweepDeg = Math.round(((nowMs / 1000) * 12 + (daemon.tele_number === 'TEL-001' ? 0 : 180)) % 360);
  const circumferenceFt = r2(2 * Math.PI * craft.shield_radius_ft);
  return {
    hovercraft_id: craft.hovercraft_id,
    daemon_id: daemon.daemon_id,
    tele_number: daemon.tele_number,
    state: 'SIMULATED',
    physical_hovercraft: false,
    emf_generated_or_measured: false,
    position: 'above daemon on zenith axis (+Z)',
    elevation_ft: craft.elevation_ft,
    elevation_m: r2(craft.elevation_ft / FT_PER_M),
    shield: {
      type: 'receptive EMF radius-sweep shield (simulated)',
      radius_ft: craft.shield_radius_ft,
      radius_m: r2(craft.shield_radius_ft / FT_PER_M),
      circumference_ft: circumferenceFt,
      circumference_m: r2(circumferenceFt / FT_PER_M),
      zenith_axis_circumference_ft: circumferenceFt,
      sweep_angle_deg: sweepDeg,
      sweep_rate_deg_per_sec: 12,
    },
    geofence: {
      type: 'circular, centered on daemon zenith axis',
      radius_ft: craft.shield_radius_ft,
      elevation_ceiling_ft: craft.elevation_ft,
      contains_daemon: true,
    },
  };
}

/** Point-in-geofence test in feet relative to the daemon zenith axis. */
function geofenceContains(daemon, { east_ft = 0, north_ft = 0, elevation_ft = 0 } = {}) {
  const craft = HOVERCRAFT.find((h) => h.tele_number === daemon.tele_number);
  const horizontalFt = Math.hypot(east_ft, north_ft);
  return {
    inside: horizontalFt <= craft.shield_radius_ft && elevation_ft >= 0 && elevation_ft <= craft.elevation_ft,
    horizontal_distance_ft: r2(horizontalFt),
    radius_ft: craft.shield_radius_ft,
    elevation_ft,
    elevation_ceiling_ft: craft.elevation_ft,
  };
}

function baphometRadius(daemon, nowMs = Date.now()) {
  const hovercraft = hovercraftModel(daemon, nowMs);
  return {
    interface: 'BAPHOMET-RADIUS',
    capability: 'initiated',
    daemon_id: daemon.daemon_id,
    tele_number: daemon.tele_number,
    tele_url: daemon.tele_url,
    state: 'SIMULATED',
    external_actions_enabled: false,
    timestamp_utc: new Date(nowMs).toISOString(),
    energy: energyModel(daemon, nowMs),
    hovercraft,
    radius_tiers_ft: [
      { tier: 'core', radius_ft: r2(hovercraft.shield.radius_ft * 0.25) },
      { tier: 'inner', radius_ft: r2(hovercraft.shield.radius_ft * 0.5) },
      { tier: 'shield', radius_ft: hovercraft.shield.radius_ft },
    ],
    endpoints: {
      energy: `/api/energy/${daemon.tele_number}`,
      hovercraft: `/api/hovercraft/${daemon.tele_number}`,
      baphomet_radius: `/api/baphomet-radius/${daemon.tele_number}`,
      daemon_local: `http://${daemon.local_endpoint}/baphomet-radius`,
    },
  };
}

function forAddress(address, nowMs = Date.now()) {
  const daemon = resolveTeleAddress(address);
  return daemon ? baphometRadius(daemon, nowMs) : null;
}

function registry(nowMs = Date.now()) {
  return {
    module: 'AIRLINK Energy / Hovercraft / Baphomet Radius',
    version: '1.5.0',
    state: 'SIMULATED',
    note: 'Symbolic model only: no real energy harvesting/amplification from cellular towers, no EMF generated or measured, no physical hovercraft.',
    external_actions_enabled: false,
    timestamp_utc: new Date(nowMs).toISOString(),
    daemons: DAEMONS.map((d) => baphometRadius(d, nowMs)),
  };
}

module.exports = { HOVERCRAFT, energyModel, hovercraftModel, geofenceContains, baphometRadius, forAddress, registry };
