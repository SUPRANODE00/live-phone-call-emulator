# Intersection Intelligence Engine — AIRLINK v1.8

(Folded in from the pasted "v1.7" spec; this repository's v1.7 was
Discovery + Orthogonal Origin.)

ORIGIN-INTERSECTION-01 as a permission-controlled compartment
registry at the X⊥Y axis intersection:

- **Consent-gated compartments:** creation requires explicit
  `consent: true` (403 otherwise), each with name, purpose, and data
  schema; independently revocable; data collection disabled by
  default.
- **Translators:** JSON, CSV, and plain-text adapters operational;
  XML and application-event adapters profile-only; ten
  language-routing profiles (en, es, fr, de, pt, it, nl, ja, ko, zh)
  with omni-lingual integration points, translation engine
  UNCONFIGURED.
- **Crypto-lingual provenance:** SHA-256 hash-chain envelopes.
  Signing and encryption explicitly **UNCONFIGURED** — no fabricated
  security guarantees.
- **Dashboard:** compartment registry, consent checkbox, create/revoke
  controls, adapter status (server-backed on localhost, local model
  on the static page, labelled as such).

```bash
curl http://127.0.0.1:3000/api/intersection-engine
curl -X POST http://127.0.0.1:3000/api/intersection-engine/compartments \
  -H 'Content-Type: application/json' \
  -d '{"name":"telemetry-lab","purpose":"validation","data_schema":{},"consent":true}'
curl -X DELETE http://127.0.0.1:3000/api/intersection-engine/compartments/CMP-XXXXXXXX
curl -X POST http://127.0.0.1:3000/api/intersection-engine/translate \
  -H 'Content-Type: application/json' -d '{"adapter":"csv","input":[{"a":1}]}'
```
