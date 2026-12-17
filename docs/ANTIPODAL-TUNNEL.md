# Antipodal Tunnel — origin ↔ antipode (SIMULATED)

Two antipodal daemon models linked over a symmetric, full-duplex
transport channel with deterministic state-mirroring and heartbeat
checks.

| Node | Daemon | Pole | Point | Loopback listener |
|---|---|---|---|---|
| Node A | ZENITH-01 · TEL-001 | ORIGIN | (φ, λ, h) | 127.0.0.1:9101 |
| Node B | SOLAR-02 · TEL-002 | ANTIPODE | (−φ, λ ± 180°, h) | 127.0.0.1:9102 |

λ_antipode = λ − 180° if λ > 0, else λ + 180°.

Default example: Houston origin (29.7604, −95.3698, 15 m) →
antipode (−29.7604, 84.6302, 15 m), Indian Ocean. ECEF verifies exact
axis inversion: ECEF(antipode) = −ECEF(origin).

## Mechanics

- **Full-duplex framing:** concurrent reader/writer over a persistent
  socket; length-prefixed JSON frames (4-byte big-endian length).
- **Loop prevention:** every frame carries `source_pole`
  (ORIGIN/ANTIPODE) and a monotonic `seq`; own-pole echoes and stale
  sequences are dropped, and mirrored peer state is passive — it never
  triggers an automatic reply, so no feedback storms.
- **Frame types:** `TELEMETRY`, `STATE_MIRROR`, `HEARTBEAT`.
- **Asymmetric port binding:** each daemon binds its own listener
  (9101 / 9102) while dialing the peer's, avoiding half-open
  collisions.
- **Governance gate:** `simulated_mode=True` refuses any non-loopback
  bind or peer address. Live sockets beyond 127.0.0.1, mutual-TLS, or
  WireGuard encapsulation require explicit approval and a separate
  integration. `external_actions_enabled=false`.

## Run it

```bash
python3 python/antipodal_tunnel_daemon.py --cycles 3
python3 python/antipodal_tunnel_daemon.py --lat 29.7604 --lon -95.3698 --alt 15
curl http://127.0.0.1:3000/api/antipodal            # with npm start running
curl "http://127.0.0.1:3000/api/antipodal?lat=29.7604&lon=-95.3698&alt=15"
```

The webpage shows both poles with ECEF coordinates and a heartbeat
frame button; on localhost the panel reads `GET /api/antipodal`, on
GitHub Pages it computes the same model in-browser. Coordinates are a
model input, not a tracked live location.
