# AIRLINK IONOS Webspace Scheme — folder file tree (v2.6)

Domain hosting target: **HoustonSatanicCouncil.com** on IONOS Web
Hosting Plus (MariaDB, phpMyAdmin). Muse has no IONOS access;
deployment is Erik's step, by Termux SFTP or the IONOS file
manager. Credentials are entered only on the server / in Termux,
never in chat, never committed.

## File tree

```
ionos/
├── README-DEPLOY.md                  this runbook
├── sql/
│   └── 001_airlink_schema.sql        phpMyAdmin import (idempotent)
├── public_html/                      upload contents to webspace root
│   └── airlink/
│       ├── index.php                 webspace landing page
│       ├── config.example.php        copy to config.php ON SERVER
│       ├── .htaccess                 deny config.php web access
│       └── api/
│           └── index.php             ?route=health|endpoint-map|
│                                     hardware-spectrum|communicate|ledger
└── scripts/
    └── verify.sh                     curl checks after deploy
```

Resulting URLs once deployed:

- `https://houstonsataniccouncil.com/airlink/`
- `https://houstonsataniccouncil.com/airlink/api/?route=health`
- `https://houstonsataniccouncil.com/airlink/api/?route=endpoint-map`

## Deploy steps (Erik)

1. **phpMyAdmin:** IONOS panel → Databases → the MariaDB database
   for HoustonSatanicCouncil.com → phpMyAdmin → select the
   database → Import → `sql/001_airlink_schema.sql` → Go.
   Expect 8 `airlink_*` tables with seed daemons/nodes.
2. **Upload:** copy `public_html/airlink/` into the webspace root
   (IONOS file manager or Termux SFTP), so `airlink/index.php`
   sits beside the existing homepage files. Do not overwrite the
   existing homepage.
3. **Configure on server only:** copy `config.example.php` to
   `config.php` inside `airlink/`, fill in the database host /
   name / user / password from the IONOS panel and invent a long
   random `api_token`. `config.php` is gitignored; never commit it.
4. **Verify:** run `scripts/verify.sh` or open the health URL.
   `{"status":"ok",...}` means schema + config are live.
5. **Communicate test:**
   `curl -X POST 'https://houstonsataniccouncil.com/airlink/api/?route=communicate' -H 'X-Airlink-Token: <your token>' -H 'Content-Type: application/json' -d '{"node":"HW-PHONE","payload":"synthetic-signal-pulse"}'`

## Boundaries

Raw identifier values (phone, IMEI, EID, serial, IP, MAC) are
never stored in SQL or files — identifier classes + hashed
identity only; the API rejects identifier fields in requests.
All SIMULATED; `external_actions_enabled=false`. Write route
requires the server-side token.

## API token recall

The `api_token` placeholder in `config.example.php`
(`REPLACE_WITH_LONG_RANDOM_TOKEN`) is replaced only in the
server-side `config.php`. The real token value is never committed
to this repository, written in notes, or shared in chat. Recall it
from your password manager; if a token value is ever pasted into
chat or a public place, treat it as exposed and rotate it in
`config.php` on the server immediately.
