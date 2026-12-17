package com.capsulecraft.airlinkcompanion

import android.annotation.SuppressLint
import android.bluetooth.BluetoothManager
import android.bluetooth.le.AdvertiseCallback
import android.bluetooth.le.AdvertiseData
import android.bluetooth.le.AdvertiseSettings
import android.bluetooth.le.BluetoothLeAdvertiser
import android.content.Context
import android.os.ParcelUuid
import java.nio.ByteBuffer
import java.util.UUID

/**
 * Opt-in BLE discovery advertising for AIRLINK daemon profiles.
 * Transmission begins only when the user grants Nearby Devices
 * (BLUETOOTH_ADVERTISE) permission and presses START for a daemon.
 * Payload (8 bytes): protocol version, daemon code, hovercraft code,
 * radius ft (u16 BE), elevation ft (u16 BE), capability flags.
 * Excludes GPS, phone numbers, IMEI, and stable MAC addresses;
 * Android manages the BLE radio address. Radius/elevation are
 * advertised profile metadata, not guaranteed range/geofence.
 */
object BleAdvertiser {
    val SERVICE_UUID: UUID = UUID.fromString("7d2a0001-7b5a-4f2d-9a6c-41524c494e4b")

    data class Profile(
        val discoveryId: String, val daemonId: String, val teleId: String,
        val hovercraftId: String, val radiusFt: Int, val elevationFt: Int,
        val daemonCode: Int, val hovercraftCode: Int
    )

    val PROFILES = listOf(
        Profile("AIRLINK-A", "ZENITH-01", "TEL-001", "HOVERCRAFT-A", 250, 30, 1, 1),
        Profile("AIRLINK-B", "SOLAR-02", "TEL-002", "HOVERCRAFT-B", 225, 25, 2, 2),
        Profile("AIRLINK-C", "LUNA-03", "TEL-003", "HOVERCRAFT-C", 250, 30, 3, 3),
        Profile("AIRLINK-D", "ECLIPSE-04", "TEL-004", "HOVERCRAFT-D", 225, 25, 4, 4)
    )

    private val callbacks = mutableMapOf<String, AdvertiseCallback>()

    fun payload(profile: Profile): ByteArray =
        ByteBuffer.allocate(8).apply {
            put(1.toByte()) // protocol version
            put(profile.daemonCode.toByte())
            put(profile.hovercraftCode.toByte())
            putShort(profile.radiusFt.toShort())
            putShort(profile.elevationFt.toShort())
            put(0b111111.toByte()) // capability flags
        }.array()

    @SuppressLint("MissingPermission") // caller checks BLUETOOTH_ADVERTISE first
    fun start(context: Context, profile: Profile, onStatus: (String) -> Unit) {
        val manager = context.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager
        val advertiser: BluetoothLeAdvertiser? = manager.adapter?.bluetoothLeAdvertiser
        if (advertiser == null) { onStatus("${profile.daemonId}: BLE advertising not supported"); return }
        stop(context, profile)
        val settings = AdvertiseSettings.Builder()
            .setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_LOW_POWER)
            .setTxPowerLevel(AdvertiseSettings.ADVERTISE_TX_POWER_LOW)
            .setConnectable(false)
            .build()
        val data = AdvertiseData.Builder()
            .setIncludeDeviceName(false)
            .setIncludeTxPowerLevel(false)
            .addServiceUuid(ParcelUuid(SERVICE_UUID))
            .addServiceData(ParcelUuid(SERVICE_UUID), payload(profile))
            .build()
        val callback = object : AdvertiseCallback() {
            override fun onStartSuccess(settingsInEffect: AdvertiseSettings?) =
                onStatus("${profile.daemonId} beacon advertising (${profile.discoveryId})")
            override fun onStartFailure(errorCode: Int) =
                onStatus("${profile.daemonId} beacon failed: $errorCode")
        }
        callbacks[profile.daemonId] = callback
        advertiser.startAdvertising(settings, data, callback)
    }

    @SuppressLint("MissingPermission")
    fun stop(context: Context, profile: Profile) {
        val manager = context.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager
        callbacks.remove(profile.daemonId)?.let {
            manager.adapter?.bluetoothLeAdvertiser?.stopAdvertising(it)
        }
    }
}
