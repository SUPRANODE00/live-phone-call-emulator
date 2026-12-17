# Endpoint-Identifier Map — AIRLINK v2.5

Node-endpoints and daemons attached to every identifier class in
the human / hardware / wetware telemetry spectrum:

| Node | Kind | Daemon | Identifier classes |
|---|---|---|---|
| HUMAN-SELF-4179 | human | ZENITH-01 / TEL-001 | wetware telemetry, zenith-axis height |
| HW-RING-4179 | hardware | ZENITH-01 / TEL-001 | Bluetooth MAC (hashed) |
| HW-WATCH-AIR4 | hardware | SOLAR-02 / TEL-002 | Bluetooth MAC (hashed) |
| HW-PHONE | hardware | SOLAR-02 / TEL-002 | Bluetooth/Wi-Fi MAC, IMEI, EID, serial, phone number, IP (all hashed/class-only) |
| WETWARE-STREAM | wetware | ZENITH-01 / TEL-001 | heart rate, RMSSD, stress proxy (consent-gated) |

`GET /api/endpoint-map` returns the full registry with endpoints
per node and the analog → micro → digital → protocol → daemon
conversion chain.

## Privacy boundary

Raw identifier values are **never committed, published, or
stored** — not in this repository, not in memory files, not in
release packages. Screenshots showing identifier values should not
be shared publicly. For local recognition on Erik's own machine,
values may be supplied via environment variables
(`AIRLINK_HW_PHONE_IMEI`, `AIRLINK_HW_PHONE_NUMBER`, etc.); the
relay hashes them in memory and reports recognized state only.
`external_actions_enabled=false`.

## Communicating with the daemons (v2.5)

Every mapped node can communicate into its attached daemon:

```bash
curl -X POST http://127.0.0.1:3000/api/endpoint-map/communicate \
  -H 'Content-Type: application/json' \
  -d '{"node":"HW-PHONE","payload":"synthetic-signal-pulse"}'
```

TEL-001/TEL-002 pulses deliver into the independent daemon
process queue on 127.0.0.1:3101/:3102 when running
(`delivered_to_daemon_process`), otherwise they queue at the
bridge ledger (`queued_daemon_offline`). Dashboard cards carry a
**Communicate with daemon** button per node. Synthetic pulses
only — no real calls or RF.
