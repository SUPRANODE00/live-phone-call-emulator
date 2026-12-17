'use strict';

/**
 * Antipodal coordinate pair (SIMULATED model).
 * Origin (phi, lambda, h) <-> antipode (-phi, lambda +/- 180, h).
 * ECEF verification: at h=0, ECEF(antipode) = -ECEF(origin).
 * Default origin is the supplied Houston example; coordinates are a
 * model input, not a tracked live location.
 */
const DEFAULT_ORIGIN = Object.freeze({ latitude: 29.7604, longitude: -95.3698, altitude_m: 15 });

function validate(point) {
  if (!(point.latitude >= -90 && point.latitude <= 90)) throw new RangeError(`latitude out of range: ${point.latitude}`);
  if (!(point.longitude >= -180 && point.longitude <= 180)) throw new RangeError(`longitude out of range: ${point.longitude}`);
  return point;
}

function antipode(point) {
  validate(point);
  let lon = point.longitude > 0 ? point.longitude - 180 : point.longitude + 180;
  if (lon === -180 && point.longitude === 0) lon = 180;
  const r6 = (v) => Math.round(v * 1e6) / 1e6;
  return { latitude: r6(-point.latitude), longitude: r6(lon), altitude_m: point.altitude_m || 0 };
}

function toEcef(point, radiusM = 6371000) {
  const r = radiusM + (point.altitude_m || 0);
  const lat = (point.latitude * Math.PI) / 180;
  const lon = (point.longitude * Math.PI) / 180;
  const r2 = (v) => Math.round(v * 100) / 100;
  return {
    x: r2(r * Math.cos(lat) * Math.cos(lon)),
    y: r2(r * Math.cos(lat) * Math.sin(lon)),
    z: r2(r * Math.sin(lat)),
  };
}

function antipodalPair(origin = DEFAULT_ORIGIN) {
  const anti = antipode(origin);
  const originEcef = toEcef(origin);
  const antiEcef = toEcef(anti);
  const seaLevelOrigin = toEcef({ ...origin, altitude_m: 0 });
  const seaLevelAnti = toEcef({ ...anti, altitude_m: 0 });
  const axisInversionExact =
    Math.abs(seaLevelOrigin.x + seaLevelAnti.x) < 0.02 &&
    Math.abs(seaLevelOrigin.y + seaLevelAnti.y) < 0.02 &&
    Math.abs(seaLevelOrigin.z + seaLevelAnti.z) < 0.02;
  return {
    state: 'SIMULATED',
    external_actions_enabled: false,
    transport: 'loopback TCP / WebSocket model — live sockets, mTLS, or WireGuard require explicit approval',
    timestamp_utc: new Date().toISOString(),
    origin: { daemon_id: 'ZENITH-01', tele_number: 'TEL-001', pole: 'ORIGIN', point: origin, ecef: originEcef, listen: '127.0.0.1:9101' },
    antipode: { daemon_id: 'SOLAR-02', tele_number: 'TEL-002', pole: 'ANTIPODE', point: anti, ecef: antiEcef, listen: '127.0.0.1:9102' },
    verification: {
      formula: 'antipode = (-phi, lambda +/- 180, h); ECEF(antipode) = -ECEF(origin) at h=0',
      axis_inversion_exact_at_sea_level: axisInversionExact,
    },
    framing: {
      format: 'length-prefixed JSON (4-byte big-endian length)',
      fields: ['source_id', 'target_id', 'source_pole', 'seq', 'timestamp', 'frame_type', 'coordinates', 'payload'],
      frame_types: ['TELEMETRY', 'STATE_MIRROR', 'HEARTBEAT'],
      loop_prevention: 'source_pole tag + monotonic seq; mirrored state is passive, never re-emitted',
    },
  };
}

module.exports = { DEFAULT_ORIGIN, antipode, toEcef, antipodalPair };
