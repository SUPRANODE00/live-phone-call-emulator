# AIRLINK Android Companion

Permission-based Android telemetry snapshot app for
live-phone-call-emulator. Reports network type (LTE / 5G NR / other),
cellular dBm + Android signal level, Wi-Fi status/RSSI/link speed,
Android API level, and a UTC timestamp — **only when you tap Send**.

Privacy boundary: no IMEI, subscriber identifiers, phone numbers,
call audio, or cell-tower identifiers. Does not control the modem or
antenna. The server also rejects identifier-like fields outright.

## Build & pair

1. Open this `android-companion` directory in Android Studio, build
   and install the app. (APK compilation has not been performed in the
   Muse workspace — no Android SDK there; this is a scaffold to build
   on your machine/device.)
2. Start the relay with a private pairing key you choose yourself —
   never paste it in chat or commit it:

   ```bash
   cd ~/live-phone-call-emulator
   export AIRLINK_DEVICE_KEY='YOUR_PRIVATE_RANDOM_KEY'
   npm install
   npm run start:all
   ```

3. In the app enter Server `http://127.0.0.1:3000` (same device) and
   the same pairing key, grant the phone-state permission, tap
   **Send snapshot**.
4. Retrieve: `curl http://127.0.0.1:3000/api/device-telemetry`

Cleartext HTTP is enabled for same-device loopback pairing; use a
TLS-terminating setup before sending over any other network.
