'use strict';

/**
 * Dual-Node Spatial Discoverability (AIRLINK, BLE-first).
 *
 * Each daemon/hovercraft pair has an independently identifiable BLE
 * discovery profile. Actual BLE transmission happens only from the
 * Android companion after the user grants Nearby Devices permission
 * and presses START for that daemon — this server module only defines
 * profiles and the advertisement payload codec.
 *
 * Privacy: payload excludes GPS coordinates, phone numbers, IMEI, and
 * stable hardware MAC addresses (Android manages the BLE radio
 * address). Radius/elevation are advertised profile metadata, not
 * guaranteed radio range or geofence enforcement.
 */
const SERVICE_UUID = '7d2a0001-7b5a-4f2d-9a6c-41524c494e4b';
const PROTOCOL_VERSION = 1;

const PROFILES = Object.freeze([
  Object.freeze({ discovery_id: 'AIRLINK-A', daemon_id: 'ZENITH-01', tele_number: 'TEL-001', hovercraft_id: 'HOVERCRAFT-A', radius_ft: 250, elevation_ft: 30, medium: 'Bluetooth LE', daemon_code: 1, hovercraft_code: 1 }),
  Object.freeze({ discovery_id: 'AIRLINK-B', daemon_id: 'SOLAR-02', tele_number: 'TEL-002', hovercraft_id: 'HOVERCRAFT-B', radius_ft: 225, elevation_ft: 25, medium: 'Bluetooth LE', daemon_code: 2, hovercraft_code: 2 }),
  Object.freeze({ discovery_id: 'AIRLINK-C', daemon_id: 'LUNA-03', tele_number: 'TEL-003', hovercraft_id: 'HOVERCRAFT-C', radius_ft: 250, elevation_ft: 30, medium: 'Bluetooth LE', daemon_code: 3, hovercraft_code: 3 }),
  Object.freeze({ discovery_id: 'AIRLINK-D', daemon_id: 'ECLIPSE-04', tele_number: 'TEL-004', hovercraft_id: 'HOVERCRAFT-D', radius_ft: 225, elevation_ft: 25, medium: 'Bluetooth LE', daemon_code: 4, hovercraft_code: 4 }),
]);

// Capability flags: bit0 tele-address, bit1 antenna, bit2 hovercraft,
// bit3 baphomet-radius, bit4 antipodal, bit5 orthogonal
const CAPABILITY_FLAGS = 0b111111;

/** 8-byte service-data payload: ver, daemon, hovercraft, radius u16be, elevation u16be, flags. */
function encodePayload(profile) {
  const buf = Buffer.alloc(8);
  buf[0] = PROTOCOL_VERSION;
  buf[1] = profile.daemon_code;
  buf[2] = profile.hovercraft_code;
  buf.writeUInt16BE(profile.radius_ft, 3);
  buf.writeUInt16BE(profile.elevation_ft, 5);
  buf[7] = CAPABILITY_FLAGS;
  return buf;
}

function decodePayload(buf) {
  if (!Buffer.isBuffer(buf) || buf.length !== 8) throw new Error('payload must be 8 bytes');
  const profile = PROFILES.find((p) => p.daemon_code === buf[1]) || null;
  return {
    protocol_version: buf[0],
    daemon_id: profile ? profile.daemon_id : null,
    tele_number: profile ? profile.tele_number : null,
    hovercraft_id: profile ? profile.hovercraft_id : null,
    radius_ft: buf.readUInt16BE(3),
    elevation_ft: buf.readUInt16BE(5),
    capability_flags: buf[7],
  };
}

function profileView(profile) {
  const payload = encodePayload(profile);
  return {
    ...profile,
    service_uuid: SERVICE_UUID,
    protocol_version: PROTOCOL_VERSION,
    capability_flags: CAPABILITY_FLAGS,
    payload_hex: payload.toString('hex'),
    payload_base64: payload.toString('base64'),
    advertising: 'opt-in only: Android companion, Nearby Devices permission + START button per daemon',
    privacy: 'no GPS, phone number, IMEI, or stable MAC in payload; Android manages BLE radio address',
    range_note: 'radius/elevation are advertised profile metadata, not guaranteed radio range or geofence enforcement',
  };
}

function registry() {
  return {
    module: 'AIRLINK Dual-Node Spatial Discoverability',
    medium: 'Bluetooth LE (primary), Wi-Fi local-network (optional, not enabled)',
    service_uuid: SERVICE_UUID,
    state: 'PROFILE_DEFINED_TRANSMISSION_OPT_IN',
    external_actions_enabled: false,
    timestamp_utc: new Date().toISOString(),
    profiles: PROFILES.map(profileView),
  };
}

function forAddress(address) {
  const wanted = String(address || '').trim().toUpperCase();
  const profile = PROFILES.find((p) =>
    [p.tele_number, p.daemon_id, p.discovery_id].includes(wanted));
  return profile ? profileView(profile) : null;
}

module.exports = { SERVICE_UUID, PROTOCOL_VERSION, PROFILES, CAPABILITY_FLAGS, encodePayload, decodePayload, registry, forAddress };
