# Spatial Discoverability & Orthogonal Origin — AIRLINK v1.7

(Folds in the pasted "v1.5 Discovery" and "v1.6 Orthogonal Origin"
specs; version numbers here continue this repository's sequence,
where v1.5 was Baphomet Radius + Android companion.)

## Dual-node spatial discoverability (BLE-first)

| Discovery ID | Daemon | Tele-ID | Hovercraft | Radius | Elevation | Medium |
|---|---|---|---|---|---|---|
| AIRLINK-A | ZENITH-01 | TEL-001 | HOVERCRAFT-A | 250 ft | 30 ft | Bluetooth LE |
| AIRLINK-B | SOLAR-02 | TEL-002 | HOVERCRAFT-B | 225 ft | 25 ft | Bluetooth LE |
| AIRLINK-C | LUNA-03 | TEL-003 | HOVERCRAFT-C | 250 ft | 30 ft | Bluetooth LE |
| AIRLINK-D | ECLIPSE-04 | TEL-004 | HOVERCRAFT-D | 225 ft | 25 ft | Bluetooth LE |

Service UUID `7d2a0001-7b5a-4f2d-9a6c-41524c494e4b`. Advertisement
service-data payload is 8 bytes: protocol version, daemon code,
hovercraft code, radius ft (u16 BE), elevation ft (u16 BE),
capability flags — codec in `lib/discovery.js`, mirrored in the
Android companion's `BleAdvertiser.kt` with START/STOP controls per
daemon (all four wired) and Nearby Devices permission handling.
Actual BLE transmission begins only after permission + START on the
device; APK compilation and physical BLE tests are pending device
work. Payload excludes GPS, phone numbers, IMEI, and stable MACs;
radius/elevation are advertised metadata, not guaranteed range or
geofence enforcement.

```bash
curl http://127.0.0.1:3000/api/discovery
curl http://127.0.0.1:3000/api/discovery/TEL-001
```

## Antipodal polarity & orthogonal origin

| Daemon | Axis | Bearing | Polarity | Tele-ID |
|---|---|---|---|---|
| ZENITH-01 | X | 0° | + | TEL-001 |
| SOLAR-02 | X | 180° | − | TEL-002 |
| LUNA-03 | Y | 90° | + | TEL-003 |
| ECLIPSE-04 | Y | 270° | − | TEL-004 |

Both axes antipodal, intersecting at 90°. Each pole has a
battery-inspired model (voltage, current, capacity, state of charge,
stored energy, synthetic micro-frequency/amplitude) plus RSSI/RSRP/
SNR/link-quality/chain metrics — software-generated reference values,
not physical battery or EMF measurements.

`ORIGIN-INTERSECTION-01` sits at the axis intersection behind an
injunction gate that defaults to **DENY**: a new origin there may be
created only as a separately identified, consent-authorized logical
compartment. Eight encapsulation layers are defined (injunction gate;
metrics/telemetry; labs/validation; interfaces/collection;
translators; omni-lingual intelligence; crypto-lingual processing;
expanding capsule/retention/revocation), state
`defined_not_operational`.

```bash
curl http://127.0.0.1:3000/api/orthogonal-origin
curl http://127.0.0.1:3000/tele/TEL-003
curl http://127.0.0.1:3000/tele/TEL-004
```

Next milestone: Intersection Intelligence Engine — operational,
permission-controlled compartment with translator adapters,
multilingual routing, cryptographic provenance, and an auditable
data-layer registry; plus a spatial discovery receiver dashboard.
