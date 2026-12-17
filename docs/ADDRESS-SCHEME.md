# Node-Daemon @ Address Scheme + File Data Tree (v2.8)

Active address form for every mapped node:

```
<node>@<daemon>          hw-phone@solar-02
tele://<daemon>/<node>   tele://solar-02/hw-phone
```

| Address | Node | Daemon | Tele-Number |
|---|---|---|---|
| `human-self-4179@zenith-01` | HUMAN-SELF-4179 | ZENITH-01 | TEL-001 |
| `hw-ring-4179@zenith-01` | HW-RING-4179 | ZENITH-01 | TEL-001 |
| `wetware-stream@zenith-01` | WETWARE-STREAM | ZENITH-01 | TEL-001 |
| `hw-watch-air4@solar-02` | HW-WATCH-AIR4 | SOLAR-02 | TEL-002 |
| `hw-phone@solar-02` | HW-PHONE | SOLAR-02 | TEL-002 |

Resolution validates node, daemon, and home-daemon match
(mismatch returns the canonical address). Internal routing only:
loopback daemon process or logical-pole simulated ack.
`external_actions_enabled=false`; no carrier, DNS, or mail
delivery is implied by the @ form.

Endpoints:

- `GET /api/address-scheme` — active address registry
- `POST /api/address-scheme/resolve {address}` — resolve one address
- `GET /api/file-tree` — loop-automated file data tree

## Loop-automated file data tree

Deterministic recursive walk of the project tree, regenerated on
each request (the loop): every file with byte size and SHA-256,
directory roll-up hashes, file count, total bytes, and a root
hash that changes if any file changes. `node_modules`, `data`,
`.git`, and caches are skipped. Read-only.

## Domain mapping (Erik's IONOS panel step)

Proposed public forms on Erik's domain:

- Subdomain: `airlink.houstonsataniccouncil.com` -> webspace
  folder `airlink/` (document root), so the API answers at
  `https://airlink.houstonsataniccouncil.com/api/?route=health`
- Mailbox: `node-daemon@houstonsataniccouncil.com`
- Node mail forms mirror the @ scheme, e.g.
  `hw-phone.solar-02@houstonsataniccouncil.com` (alias/forwarder)

Creation is in Erik's IONOS panel (Domains -> Subdomains;
Email -> Create email address). Muse has no IONOS access, so
these are not created until Erik creates them; no DNS changed
by this repository.
