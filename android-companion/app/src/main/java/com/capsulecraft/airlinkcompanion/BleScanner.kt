package com.capsulecraft.airlinkcompanion

import android.annotation.SuppressLint
import android.bluetooth.BluetoothManager
import android.bluetooth.le.BluetoothLeScanner
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanFilter
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.content.Context
import android.os.ParcelUuid
import java.nio.ByteBuffer

/**
 * Spatial Discovery Receiver: opt-in BLE scanning for AIRLINK service
 * advertisements. Scanning begins only when the user grants Nearby
 * Devices (BLUETOOTH_SCAN) permission and presses START SCAN.
 * Decodes the 8-byte payload, identifies daemon + hovercraft, and
 * reports {payload_hex, rssi_dbm} observations to the relay.
 * Device MAC addresses are never read into reports or stored.
 */
object BleScanner {
    data class Observation(
        val discoveryId: String, val daemonId: String, val teleId: String,
        val hovercraftId: String, val radiusFt: Int, val elevationFt: Int,
        val rssiDbm: Int, val payloadHex: String
    )

    private var callback: ScanCallback? = null

    fun decode(payload: ByteArray, rssiDbm: Int): Observation? {
        if (payload.size != 8) return null
        val profile = BleAdvertiser.PROFILES.firstOrNull { it.daemonCode == payload[1].toInt() } ?: return null
        val buffer = ByteBuffer.wrap(payload)
        return Observation(
            discoveryId = profile.discoveryId,
            daemonId = profile.daemonId,
            teleId = profile.teleId,
            hovercraftId = profile.hovercraftId,
            radiusFt = buffer.getShort(3).toInt() and 0xFFFF,
            elevationFt = buffer.getShort(5).toInt() and 0xFFFF,
            rssiDbm = rssiDbm,
            payloadHex = payload.joinToString("") { "%02x".format(it) }
        )
    }

    @SuppressLint("MissingPermission") // caller checks BLUETOOTH_SCAN first
    fun start(context: Context, onObservation: (Observation) -> Unit, onStatus: (String) -> Unit) {
        val manager = context.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager
        val scanner: BluetoothLeScanner? = manager.adapter?.bluetoothLeScanner
        if (scanner == null) { onStatus("BLE scanning not supported on this device"); return }
        stop(context)
        val filter = ScanFilter.Builder()
            .setServiceUuid(ParcelUuid(BleAdvertiser.SERVICE_UUID))
            .build()
        val settings = ScanSettings.Builder()
            .setScanMode(ScanSettings.SCAN_MODE_LOW_POWER)
            .build()
        callback = object : ScanCallback() {
            override fun onScanResult(callbackType: Int, result: ScanResult) {
                val data = result.scanRecord?.getServiceData(ParcelUuid(BleAdvertiser.SERVICE_UUID)) ?: return
                decode(data, result.rssi)?.let(onObservation)
            }
            override fun onScanFailed(errorCode: Int) {
                onStatus("BLE scan failed: error $errorCode")
            }
        }
        scanner.startScan(listOf(filter), settings, callback)
        onStatus("Scanning for AIRLINK beacons (low power)…")
    }

    @SuppressLint("MissingPermission")
    fun stop(context: Context) {
        val manager = context.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager
        callback?.let { manager.adapter?.bluetoothLeScanner?.stopScan(it) }
        callback = null
    }
}
