# Baphomet Radius, EMF Hovercraft Shield & Android Companion — AIRLINK v1.5

## Energy retention / amplifier (simulated)

Each daemon retains synthetic energy-current units derived from its
simulated antenna telemetry (RSRP/SNR/link quality) at 82% symbolic
retention efficiency, then applies a symbolic amplification factor
(×1.00–×2.50). **No real energy is harvested, retained, or amplified
from cellular towers** — units are model units, not watts.

## Receptive EMF hovercraft radius shield (simulated)

| Hovercraft | Daemon | Elevation | Shield radius | Circumference |
|---|---|---|---|---|
| HOVERCRAFT-ZENITH | ZENITH-01 · TEL-001 | 144 ft | 417.9 ft | 2π·417.9 ≈ 2625.74 ft |
| HOVERCRAFT-SOLAR | SOLAR-02 · TEL-002 | 120 ft | 360 ft | 2π·360 ≈ 2261.95 ft |

Each hovercraft model sits above its daemon on the zenith axis (+Z),
sweeping its shield radius at 12°/s. The circular geofence is centered
on the daemon zenith axis with radius = shield radius and elevation
ceiling = hovercraft elevation; `geofenceContains` tests points in
feet. No EMF is generated or measured; no physical hovercraft exists.

## Baphomet Radius interface

Per-daemon capability interface bundling energy + hovercraft +
radius tiers (core/inner/shield):

```bash
curl http://127.0.0.1:3000/api/baphomet-radius
curl http://127.0.0.1:3000/api/baphomet-radius/TEL-001
curl http://127.0.0.1:3000/api/energy/TEL-002
curl http://127.0.0.1:3000/api/hovercraft/TEL-001
curl http://127.0.0.1:3101/baphomet-radius   # daemon-local
```

The webpage renders both Baphomet Radius cards live (server values on
localhost, in-browser simulated model on GitHub Pages).

## Android companion telemetry (device-reported)

`android-companion/` is a Kotlin scaffold reporting network type,
cellular dBm/level, Wi-Fi status/RSSI/link speed, Android API level,
and UTC timestamp — only when the user taps Send, authenticated by
`AIRLINK_DEVICE_KEY` (server environment only; never chat/committed).
The server whitelists fields and rejects identifier-like fields
(IMEI/IMSI/cell IDs/etc.) outright. `GET /api/device-telemetry`
returns `UNAVAILABLE` until a snapshot arrives, then
`DEVICE_REPORTED` (or `STALE` after 5 minutes), displayed on the
dashboard beside the virtual antenna modules with its source labelled.
APK compilation is not performed in the Muse workspace (no Android
SDK); build in Android Studio. See `android-companion/README.md`.
