# Spatial Discovery Receiver — AIRLINK v2.0

The receiving half of Dual-Node Spatial Discoverability. Compatible
devices scan for the AIRLINK BLE service
(`7d2a0001-7b5a-4f2d-9a6c-41524c494e4b`), decode the 8-byte payload,
identify daemon + hovercraft, and track advertised radius/elevation
with observed RSSI, model-estimated distance (log-distance path
loss, tx −59 dBm @ 1 m), within-radius state, and last-seen/stale
status.

- **Android companion:** `BleScanner.kt` + Start/Stop scan buttons,
  `BLUETOOTH_SCAN` (neverForLocation). Scanning only after Nearby
  Devices permission + START SCAN; observations reported as
  `{payload_hex, rssi_dbm}` with the pairing key. MAC addresses are
  never read into reports.
- **Server:** `GET /api/discovery/receiver`,
  `POST /api/discovery/receiver/simulated-scan` (labelled SIMULATED),
  `POST /api/discovery/receiver/observations` (pairing key required;
  identifier fields — IMEI/MAC/GPS/etc. — rejected).
- **Dashboard:** receiver panel with simulated scan; device-reported
  observations appear when the companion reports them.

```bash
curl http://127.0.0.1:3000/api/discovery/receiver
curl -X POST http://127.0.0.1:3000/api/discovery/receiver/simulated-scan
```

Radius/elevation remain advertised metadata, not guaranteed range
or geofence enforcement. Physical scan test pending on device.
`external_actions_enabled=false`.
