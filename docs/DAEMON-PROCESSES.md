# Independent Dual Daemon Processes — AIRLINK v1.4

ZENITH-01 and SOLAR-02 now run as independent OS processes. The
WebSocket relay is their controlled communication bridge.

| Process | Tele-Address | Virtual OS | Circuit | Endpoint |
|---|---|---|---|---|
| `daemons/zenith-01.js` | TEL-001 · tele://zenith-01 | ZENITH CORE | CIRCUIT A | 127.0.0.1:3101 |
| `daemons/solar-02.js` | TEL-002 · tele://solar-02 | SOLAR KERNEL | CIRCUIT B | 127.0.0.1:3102 |
| `server.js` (bridge) | — | — | — | 127.0.0.1:3000 |

Each daemon process has its own:

- **Virtual OS** identity (ZENITH CORE / SOLAR KERNEL)
- **Circuit-board topology** — `GET /circuit` (nodes/edges: PWR-SIM,
  TX, RX, ANTENNA-A/B, PIN-REGISTRY, SIGNAL-QUEUE, LEDGER, BRIDGE-WS)
- **Pin registry** — `GET /pins` (TX, RX, ANT-*-MAIN/DIV, LEDGER-CLK,
  BRIDGE-WS; all simulated)
- **Signal queue** — `GET /queue`; inbound pulses are processed and
  recorded, outbound pulses queue while the bridge is offline and
  flush on reconnect
- **Timestamp ledger** — `GET /ledger`, durable JSONL at
  `data/zenith-01-ledger.jsonl` / `data/solar-02-ledger.jsonl`
  (mode 600, gitignored)
- **Antenna telemetry** — `GET /antenna` (its own ANTENNA-A/B model)

## Run

```bash
npm run start:all        # bridge :3000 + ZENITH-01 :3101 + SOLAR-02 :3102
# or individually, in separate Termux sessions:
npm start                # bridge
npm run daemon:zenith
npm run daemon:solar
```

Send a daemon-to-daemon pulse through the bridge:

```bash
curl -X POST http://127.0.0.1:3101/pulse -H 'Content-Type: application/json' \
  -d '{"to":"TEL-002","payload":"independent-process-pulse"}'
curl http://127.0.0.1:3102/queue
curl http://127.0.0.1:3102/ledger
curl http://127.0.0.1:3101/pins
curl http://127.0.0.1:3101/circuit
```

Environment overrides: `DAEMON_PORT`, `BRIDGE_URL`, `LEDGER_PATH`.

**Boundary:** loopback only (non-loopback bind is refused), simulated
pins and pulses, no RF, no real calls, no physical antenna access.
`external_actions_enabled=false`. The webpage shows live process
status when run locally; on GitHub Pages the processes are unreachable
and the panel says so.
