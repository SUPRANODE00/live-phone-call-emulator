# Hardware Spectrum — AIRLINK v2.3

Erik's paired BLE devices as hardware figures in the project
spectrum:

| Figure | Device | Pole | Tele-ID | Discovery |
|---|---|---|---|---|
| RING-4179 | R01L 4179 (SELF-4179 ring) | ZENITH-01 | TEL-001 | AIRLINK-A |
| WATCH-AIR4 | iTOUCH Air 4 watch | SOLAR-02 | TEL-002 | AIRLINK-B |

Each figure runs the process conversion chain:
**analog** (body-surface signal) → **micro** (on-device sensing +
BLE framing) → **digital** (advertisement/GATT decode) →
**protocol** (AIRLINK payload + provenance) → **daemon** (pole
identity, ledger, continuity).

## Privacy boundary

Raw Bluetooth MAC addresses are hardware identifiers. They are
**never committed, published, or stored** by this project — public
identity is a truncated SHA-256 hash plus the last octet pair for
Erik's own recognition. For local recognition on Erik's own
machine only, set the addresses in the server environment; the
relay hashes them in memory and reports match state only:

```bash
export AIRLINK_HW_RING_MAC='<ring address from your Bluetooth settings>'
export AIRLINK_HW_WATCH_MAC='<watch address from your Bluetooth settings>'
npm run start:all
curl http://127.0.0.1:3000/api/hardware-spectrum
```

Dashboard panel and 3D architecture map show both figures wired to
their poles, the discovery receiver, and the Android companion.
`external_actions_enabled=false`.
