# Adaptive Multimodal Transmission & Continuity Pipeline — AIRLINK v1.9

(Folded in from the pasted "v1.8" spec.) **RAT = Radio Access
Technology** in this architecture — explicitly not a Remote Access
Tool; no remote device access or administration is built.

| Component | Function |
|---|---|
| Agent | Coordinates transmission tasks and routing |
| Broker | Selects transport and destination (adapts by modality/distance) |
| Client | Receives, acknowledges, reports delivery |
| Daemons | Independent node identity and continuity (TEL-001…004) |
| Subwoofer / acoustic | Audio-frequency modeling/diagnostics (simulated, no sound emitted) |
| Sonar | Acoustic ranging/echo interface model |
| O-RAN | Radio access network integration — **UNAVAILABLE** without authorized operator hardware |
| Infrared | Optical interface model (line-of-sight assumed) |
| Analog / micro / digital | Conversion/processing stage model |

Each pole runs eight increments: source/identity, signal
conditioning, protocol translation, transport selection, authorized
transmission interface, destination detection, delivery
acknowledgment, continuity/recovery — in the loop
Backend → adapter → transmission interface → destination →
acknowledgment → backend, with hash-chain provenance and a resume
token for interrupted sessions where authorized.

```bash
curl http://127.0.0.1:3000/api/multimodal
curl -X POST http://127.0.0.1:3000/api/multimodal/transmit \
  -H 'Content-Type: application/json' \
  -d '{"from":"TEL-001","to":"TEL-004","modality":"sonar","payload":"echo"}'
```

Physical RF/acoustic/optical transmission requires authorized
hardware and compliant power limits; simulation alone provides no
real-world transmission capability. `external_actions_enabled=false`.
