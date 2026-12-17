# TELE-ADDRESS REGISTRY v1.0

Each daemon has its own Tele-Address — a telephone-number-like identity
combined with a network endpoint — for connection testing, signal
troubleshooting, event tracing, and routing.

| Property | ZENITH-01 | SOLAR-02 |
|---|---|---|
| Identity | Origin Daemon | Receiver Daemon |
| Tele-Number | TEL-001 | TEL-002 |
| Tele-URL | tele://zenith-01 | tele://solar-02 |
| Local endpoint | 127.0.0.1:3101 | 127.0.0.1:3102 |
| Virtual OS | ZENITH CORE | SOLAR KERNEL |
| Role | Transmitter | Receiver |

These are proposed internal addresses, not public telephone numbers or
carrier-assigned URLs. The `:3101` / `:3102` endpoints are logical,
reserved addresses: in v1.1 both daemons share one WebSocket relay
(default `127.0.0.1:3000`). Independent daemon processes listening on
their own endpoints are the next milestone.

## Architecture

```
TELE-ADDRESS REGISTRY
          |
  SIGNAL ROUTING ENGINE
          |
    WEBSOCKET BRIDGE
          |
   +------+------+
   |             |
ZENITH-01     SOLAR-02
TEL-001       TEL-002
tele://       tele://
zenith-01     solar-02
   |             |
VIRTUAL OS    VIRTUAL OS
CIRCUIT A     CIRCUIT B
TX / RX       TX / RX
   +------+------+
          |
    SIGNAL LEDGER
```

## Troubleshooting endpoints (local relay running)

| Endpoint | Purpose |
|---|---|
| `http://localhost:3000/tele/TEL-001` | Inspect ZENITH-01 |
| `http://localhost:3000/tele/TEL-002` | Inspect SOLAR-02 |
| `http://localhost:3000/api/tele-addresses` | View both daemons + presence |
| `http://localhost:3000/health` | Check relay health |
| `http://localhost:3000/api/ledger` | Recent timestamped events |

## Routing (v1.1, toward TELE-ROUTING v1.2)

Either daemon can address the other by Tele-Number or Tele-URL and
receives a timestamped acknowledgment: `delivered`,
`queued_destination_offline` (delivered when that daemon registers), or
`rejected_unknown_destination`. Source and destination Tele-Numbers are
embedded in every signal event in the ledger.
