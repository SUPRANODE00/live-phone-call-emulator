# live-phone-call-emulator

**D3M13N 𖤐 CAPSULECRAFT — Erik Ivan Rivera, DBA D3M13N CAPSULECRAFT**

A simulated dual-daemon phone-call emulator. Two virtual daemons —
**ZENITH-01** (Origin / Transmitter) and **SOLAR-02** (Receiver) — each
with its own Tele-Address, exchange bidirectional synthetic signal
pulses through a controlled Node.js WebSocket bridge, with session
identifiers, timestamped UTC events, delivery acknowledgments, and a
signal ledger.

- **Live page:** https://supranode00.github.io/live-phone-call-emulator/
  (static hosting: tabs use a SIMULATED in-browser bridge)
- **Repository:** https://github.com/SUPRANODE00/live-phone-call-emulator

> **Safety boundary:** All pins and energy pulses are **simulated**.
> Actual phone calls, RF transmissions, and physical electrical
> conduction require separate authorized integrations and do not happen
> here. Tele-Numbers are internal proposed addresses, not public
> telephone numbers or carrier-assigned URLs.
> `external_actions_enabled=false`.

## Tele-Address Registry v1.0

| Property | ZENITH-01 | SOLAR-02 |
|---|---|---|
| Identity | Origin Daemon | Receiver Daemon |
| Tele-Number | TEL-001 | TEL-002 |
| Tele-URL | tele://zenith-01 | tele://solar-02 |
| Local endpoint | 127.0.0.1:3101 | 127.0.0.1:3102 |
| Virtual OS | ZENITH CORE | SOLAR KERNEL |
| Role | Transmitter | Receiver |

The `:3101` / `:3102` endpoints are logical, reserved addresses. In
v1.1 both daemons have separate logical identities but share one
WebSocket server. Detail: [docs/TELE-ADDRESS-REGISTRY.md](docs/TELE-ADDRESS-REGISTRY.md).

## Run locally / in Termux

```bash
cd ~/live-phone-call-emulator
pkg update -y          # Termux only
pkg install -y nodejs git   # Termux only
npm install
npm start
```

Open http://localhost:3000 in **two browser tabs**: set one tab to
ZENITH-01 · TEL-001 and the other to SOLAR-02 · TEL-002, then dial by
Tele-Number (`TEL-002`) or Tele-URL (`tele://solar-02`) and send pulses
either way. Each pulse returns a timestamped ack: `delivered`, or
`queued_destination_offline` if that daemon has no tab connected yet
(it is delivered when the daemon registers).

Diagnostics while the relay runs:

```bash
curl http://127.0.0.1:3000/health
curl http://127.0.0.1:3000/api/tele-addresses
curl http://127.0.0.1:3000/tele/TEL-001
curl http://127.0.0.1:3000/tele/TEL-002
```

## Layout

```
live-phone-call-emulator/
├── index.html          # GitHub Pages entry (simulated tab bridge)
├── package.json
├── server.js           # Node.js WebSocket relay + diagnostics
├── lib/
│   └── tele-registry.js
├── public/
│   ├── index.html      # served by the local relay
│   ├── app.js
│   └── style.css
├── docs/
│   └── TELE-ADDRESS-REGISTRY.md
└── tests/
    └── tele.test.js
```

## Test

```bash
npm test
```

## Next milestone

**v1.2 — TELE-ROUTING / Independent Dual Daemon Processes:** separate
ZENITH-01 and SOLAR-02 processes, each with its own virtual OS,
circuit-board topology, pin registry, signal queue, and timestamp
ledger, listening on its reserved local endpoint. The WebSocket server
becomes their controlled communication bridge.

## License

MIT — see [LICENSE](LICENSE).
