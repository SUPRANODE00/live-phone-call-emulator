package com.capsulecraft.airlinkcompanion

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.pm.PackageManager
import android.net.wifi.WifiManager
import android.os.Build
import android.os.Bundle
import android.telephony.TelephonyManager
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.time.Instant
import kotlin.concurrent.thread

/**
 * AIRLINK Android Companion (permission-based telemetry snapshot).
 *
 * Sends a snapshot ONLY when the user taps "Send snapshot".
 * Collects: network type, cellular dBm/level, Wi-Fi status/RSSI/link
 * speed, Android API level, UTC timestamp.
 * Never collects: IMEI, subscriber identifiers, phone numbers, call
 * audio, or cell-tower identifiers. Does not control modem/antenna.
 */
class MainActivity : Activity() {
    private lateinit var serverInput: EditText
    private lateinit var keyInput: EditText
    private lateinit var statusView: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val layout = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(48, 48, 48, 48) }
        layout.addView(TextView(this).apply { text = "AIRLINK Android Companion"; textSize = 22f })
        layout.addView(TextView(this).apply {
            text = "Sends cellular/Wi-Fi signal metadata only when you tap Send. " +
                "No IMEI, subscriber ID, phone number, call audio, or cell-tower ID."
        })
        serverInput = EditText(this).apply { hint = "Server (http://127.0.0.1:3000)"; setText("http://127.0.0.1:3000") }
        keyInput = EditText(this).apply { hint = "Pairing key (AIRLINK_DEVICE_KEY)" }
        val sendButton = Button(this).apply { text = "Send snapshot" }
        statusView = TextView(this)
        layout.addView(serverInput); layout.addView(keyInput)
        layout.addView(sendButton)
        // Opt-in BLE discovery beacons, one START/STOP pair per daemon.
        for (profile in BleAdvertiser.PROFILES) {
            val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
            row.addView(Button(this).apply {
                text = "Start ${profile.daemonId} beacon"
                setOnClickListener {
                    if (Build.VERSION.SDK_INT >= 31 &&
                        checkSelfPermission(Manifest.permission.BLUETOOTH_ADVERTISE) != PackageManager.PERMISSION_GRANTED) {
                        requestPermissions(arrayOf(Manifest.permission.BLUETOOTH_ADVERTISE), 2)
                        statusView.text = "Grant Nearby Devices permission, then press Start again."
                    } else {
                        BleAdvertiser.start(this@MainActivity, profile) { statusView.text = it }
                    }
                }
            })
            row.addView(Button(this).apply {
                text = "Stop ${profile.daemonId} beacon"
                setOnClickListener {
                    BleAdvertiser.stop(this@MainActivity, profile)
                    statusView.text = "${profile.daemonId} beacon stopped"
                }
            })
            layout.addView(row)
        }
        // Spatial Discovery Receiver: opt-in BLE scan for AIRLINK beacons.
        val scanRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        scanRow.addView(Button(this).apply {
            text = "Start scan"
            setOnClickListener {
                if (Build.VERSION.SDK_INT >= 31 &&
                    checkSelfPermission(Manifest.permission.BLUETOOTH_SCAN) != PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(arrayOf(Manifest.permission.BLUETOOTH_SCAN), 3)
                    statusView.text = "Grant Nearby Devices permission, then press Start scan again."
                } else {
                    BleScanner.start(this@MainActivity, { obs ->
                        runOnUiThread {
                            statusView.text = "${obs.discoveryId} ${obs.daemonId}/${obs.hovercraftId} " +
                                "radius ${obs.radiusFt} ft elev ${obs.elevationFt} ft RSSI ${obs.rssiDbm} dBm"
                        }
                        reportObservation(obs)
                    }, { statusView.text = it })
                }
            }
        })
        scanRow.addView(Button(this).apply {
            text = "Stop scan"
            setOnClickListener {
                BleScanner.stop(this@MainActivity)
                statusView.text = "Scan stopped"
            }
        })
        layout.addView(scanRow)
        layout.addView(statusView)
        setContentView(layout)

        if (checkSelfPermission(Manifest.permission.READ_PHONE_STATE) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(arrayOf(Manifest.permission.READ_PHONE_STATE), 1)
        }
        sendButton.setOnClickListener { sendSnapshot() }
    }

    private fun reportObservation(obs: BleScanner.Observation) {
        val base = serverInput.text.toString().trim().trimEnd('/')
        val key = keyInput.text.toString()
        if (base.isEmpty() || key.isEmpty()) return
        Thread {
            try {
                val conn = java.net.URL("$base/api/discovery/receiver/observations")
                    .openConnection() as java.net.HttpURLConnection
                conn.requestMethod = "POST"
                conn.setRequestProperty("Content-Type", "application/json")
                conn.setRequestProperty("X-Airlink-Device-Key", key)
                conn.doOutput = true
                val body = JSONObject()
                    .put("payload_hex", obs.payloadHex)
                    .put("rssi_dbm", obs.rssiDbm)
                    .toString()
                conn.outputStream.use { it.write(body.toByteArray()) }
                conn.responseCode // observation accepted or rejected server-side
                conn.disconnect()
            } catch (e: Exception) {
                // Relay unreachable: observation stays local to the status view.
            }
        }.start()
    }

    private fun snapshot(): JSONObject {
        val tm = getSystemService(Context.TELEPHONY_SERVICE) as TelephonyManager
        val networkType = when (tm.dataNetworkType) {
            TelephonyManager.NETWORK_TYPE_LTE -> "LTE"
            TelephonyManager.NETWORK_TYPE_NR -> "5G NR"
            TelephonyManager.NETWORK_TYPE_UMTS, TelephonyManager.NETWORK_TYPE_HSDPA,
            TelephonyManager.NETWORK_TYPE_HSUPA, TelephonyManager.NETWORK_TYPE_HSPA -> "UMTS"
            TelephonyManager.NETWORK_TYPE_GPRS, TelephonyManager.NETWORK_TYPE_EDGE,
            TelephonyManager.NETWORK_TYPE_GSM -> "GSM"
            TelephonyManager.NETWORK_TYPE_CDMA, TelephonyManager.NETWORK_TYPE_EVDO_0,
            TelephonyManager.NETWORK_TYPE_EVDO_A -> "CDMA"
            else -> "UNKNOWN"
        }
        var cellularDbm: Int? = null
        var cellularLevel: Int? = null
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val strength = tm.signalStrength
            cellularLevel = strength?.level
            cellularDbm = strength?.cellSignalStrengths?.firstOrNull()?.dbm
        }
        val wifi = applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
        @Suppress("DEPRECATION") val info = wifi.connectionInfo
        return JSONObject().apply {
            put("network_type", networkType)
            cellularDbm?.let { put("cellular_dbm", it) }
            cellularLevel?.let { put("cellular_level", it) }
            put("wifi_connected", info != null && info.networkId != -1)
            info?.let {
                put("wifi_rssi_dbm", it.rssi)
                put("wifi_link_speed_mbps", it.linkSpeed)
            }
            put("android_api_level", Build.VERSION.SDK_INT)
            put("timestamp_utc", Instant.now().toString())
        }
    }

    private fun sendSnapshot() {
        val server = serverInput.text.toString().trim().trimEnd('/')
        val key = keyInput.text.toString().trim()
        statusView.text = "Sending…"
        thread {
            try {
                val conn = URL("$server/api/device-telemetry").openConnection() as HttpURLConnection
                conn.requestMethod = "POST"
                conn.setRequestProperty("Content-Type", "application/json")
                conn.setRequestProperty("X-AIRLINK-Device-Key", key)
                conn.doOutput = true
                conn.outputStream.use { it.write(snapshot().toString().toByteArray()) }
                val code = conn.responseCode
                runOnUiThread { statusView.text = "Server responded $code" }
            } catch (e: Exception) {
                runOnUiThread { statusView.text = "Failed: ${e.message}" }
            }
        }
    }
}
