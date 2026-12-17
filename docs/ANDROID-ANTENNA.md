# AIRLINK v1.2 — Android-Antenna Module

A simulated hardware/telemetry layer modeling the essentials of an
Android device's antenna subsystem, connected to the ZENITH-01 /
SOLAR-02 daemon model. It runs on the webpage as a live-updating panel
and through the local relay API.

**Boundary:** this module generates synthetic antenna telemetry. It
does not access the phone's actual antenna, modem, or cellular signal,
and it transmits no radio signals. `physical_antenna_access=false`,
`rf_transmission=false`, `external_actions_enabled=false`. A
real-device integration would require a separate Android companion
application using supported Android APIs and user-granted permissions.

| Component | Function |
|---|---|
| ANTENNA-A | Virtual antenna model for ZENITH-01 (TEL-001) |
| ANTENNA-B | Virtual antenna model for SOLAR-02 (TEL-002) |
| MAIN / DIVERSITY | Antenna-chain selection model |
| LTE / 5G NR | Cellular radio-family simulation |
| Wi-Fi 2.4 / 5 / 6 GHz | Wireless-band simulation |
| Bluetooth / GNSS | Additional modeled radio families |
| RSSI | Synthetic received-signal-strength indicator (dBm) |
| RSRP | Synthetic reference-signal power (dBm) |
| SNR | Synthetic signal-to-noise ratio (dB) |
| Link quality | Derived percentage indicator |
| Orientation | Simulated azimuth and tilt |
| Virtual scan | Timestamped band-scan events |

Telemetry is deterministic from the timestamp, so diagnostics are
reproducible and testable.

## API (local relay running)

| Endpoint | Purpose |
|---|---|
| `GET /api/antenna` | Antenna registry, radio families, module assignments, current synthetic telemetry |
| `GET /api/antenna/TEL-001` | ANTENNA-A telemetry |
| `GET /api/antenna/TEL-002` | ANTENNA-B telemetry |
| `GET /api/antenna/TEL-001/scan` | Timestamped virtual band scan (also recorded in the signal ledger) |

```bash
curl http://127.0.0.1:3000/api/antenna
```

## Next stage

A native Android companion module that can report permitted
device-level signal information to the AIRLINK daemon registry. Until
then, every antenna value here is labelled synthetic/simulated.
