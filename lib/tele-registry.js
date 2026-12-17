'use strict';

/**
 * TELE-ADDRESS REGISTRY v1.0
 * Internal, proposed addresses only — not public telephone numbers,
 * not carrier-assigned URLs, and not reachable outside this emulator.
 * The 127.0.0.1:3101 / :3102 endpoints are reserved logical addresses
 * for the future independent-daemon milestone; in v1.1 both daemons
 * share the single relay server (default port 3000).
 */
const DAEMONS = Object.freeze([
  Object.freeze({
    daemon_id: 'ZENITH-01',
    identity: 'Origin Daemon',
    tele_number: 'TEL-001',
    tele_url: 'tele://zenith-01',
    local_endpoint: '127.0.0.1:3101',
    virtual_os: 'ZENITH CORE',
    role: 'Transmitter',
    circuit: 'CIRCUIT A',
    direction: 'CW',
  }),
  Object.freeze({
    daemon_id: 'SOLAR-02',
    identity: 'Receiver Daemon',
    tele_number: 'TEL-002',
    tele_url: 'tele://solar-02',
    local_endpoint: '127.0.0.1:3102',
    virtual_os: 'SOLAR KERNEL',
    role: 'Receiver',
    circuit: 'CIRCUIT B',
    direction: 'CCW',
  }),
]);

function normalize(address) {
  return String(address == null ? '' : address).trim().toLowerCase();
}

/** Resolve TEL-001, tele://zenith-01, or ZENITH-01 to a daemon record. */
function resolveTeleAddress(address) {
  const wanted = normalize(address);
  if (!wanted) return null;
  return (
    DAEMONS.find(
      (d) =>
        normalize(d.tele_number) === wanted ||
        normalize(d.tele_url) === wanted ||
        normalize(d.daemon_id) === wanted
    ) || null
  );
}

function peerOf(daemon) {
  if (!daemon) return null;
  return DAEMONS.find((d) => d.tele_number !== daemon.tele_number) || null;
}

module.exports = { DAEMONS, resolveTeleAddress, peerOf };
