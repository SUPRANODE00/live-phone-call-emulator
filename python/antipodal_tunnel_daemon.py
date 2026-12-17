#!/usr/bin/env python3
"""Antipodal tunnel daemon — AIRLINK / D3M13N CAPSULECRAFT (SIMULATED).

Two antipodal daemon models — origin (phi, lambda, h) and antipode
(-phi, lambda +/- 180, h) — linked over a symmetric, full-duplex,
length-prefixed JSON frame channel with deterministic state-mirroring
and heartbeat checks.

Governance / safety gate: simulated_mode=True (the default) refuses any
non-loopback bind or peer address. Live sockets beyond 127.0.0.1,
mutual-TLS, or WireGuard encapsulation require explicit approval and a
separate integration; nothing here transmits RF or places calls.
external_actions_enabled=false.
"""
import argparse
import asyncio
import json
import math
import time
from dataclasses import dataclass, asdict
from typing import Any, Dict, Optional

MAX_FRAME_BYTES = 65536
LOOPBACK = {"127.0.0.1", "localhost", "::1"}


@dataclass(frozen=True)
class SphericalPoint:
    latitude: float   # degrees [-90, 90]
    longitude: float  # degrees [-180, 180]
    altitude_m: float = 0.0

    def __post_init__(self):
        if not -90.0 <= self.latitude <= 90.0:
            raise ValueError(f"latitude out of range: {self.latitude}")
        if not -180.0 <= self.longitude <= 180.0:
            raise ValueError(f"longitude out of range: {self.longitude}")

    def antipode(self) -> "SphericalPoint":
        anti_lat = -self.latitude
        anti_lon = self.longitude - 180.0 if self.longitude > 0 else self.longitude + 180.0
        if anti_lon == -180.0 and self.longitude == 0.0:
            anti_lon = 180.0
        return SphericalPoint(round(anti_lat, 6), round(anti_lon, 6), self.altitude_m)

    def to_cartesian_ecef(self, radius_m: float = 6_371_000.0):
        r = radius_m + self.altitude_m
        lat, lon = math.radians(self.latitude), math.radians(self.longitude)
        return (
            round(r * math.cos(lat) * math.cos(lon), 2),
            round(r * math.cos(lat) * math.sin(lon), 2),
            round(r * math.sin(lat), 2),
        )


@dataclass
class TunnelFrame:
    source_id: str
    target_id: str
    source_pole: str  # "ORIGIN" | "ANTIPODE" — loop-prevention tag
    seq: int          # monotonic per sender
    timestamp: float
    frame_type: str   # "TELEMETRY" | "STATE_MIRROR" | "HEARTBEAT"
    coordinates: Dict[str, Any]
    payload: Dict[str, Any]

    def encode(self) -> bytes:
        raw = json.dumps(asdict(self)).encode("utf-8")
        return len(raw).to_bytes(4, "big") + raw

    @staticmethod
    async def decode(reader: asyncio.StreamReader) -> Optional["TunnelFrame"]:
        try:
            header = await reader.readexactly(4)
        except asyncio.IncompleteReadError:
            return None
        length = int.from_bytes(header, "big")
        if length > MAX_FRAME_BYTES:
            raise ValueError(f"frame too large: {length}")
        body = await reader.readexactly(length)
        return TunnelFrame(**json.loads(body.decode("utf-8")))


class AntipodalDaemon:
    def __init__(self, node_id, role, point, listen_host="127.0.0.1", listen_port=9101,
                 peer_host="127.0.0.1", peer_port=9102, simulated_mode=True):
        if role not in ("ORIGIN", "ANTIPODE"):
            raise ValueError(f"role must be ORIGIN or ANTIPODE: {role}")
        if simulated_mode and (listen_host not in LOOPBACK or peer_host not in LOOPBACK):
            raise ValueError("simulated_mode refuses non-loopback addresses; "
                             "live sockets require explicit approval")
        self.node_id, self.role, self.point = node_id, role, point
        self.listen_host, self.listen_port = listen_host, listen_port
        self.peer_host, self.peer_port = peer_host, peer_port
        self.simulated_mode = simulated_mode
        self.seq = 0
        self.last_peer_seq = 0
        self.frames_received = 0
        self.state: Dict[str, Any] = {
            "status": "INITIALIZED",
            "mode": "SIMULATED" if simulated_mode else "LIVE",
            "ecef": point.to_cartesian_ecef(),
            "mirrored_peer_state": None,
        }
        self._writer: Optional[asyncio.StreamWriter] = None
        self._running = False

    async def _handle_inbound(self, reader, writer):
        try:
            while self._running:
                frame = await TunnelFrame.decode(reader)
                if frame is None:
                    break
                self._process_frame(frame)
        except (asyncio.IncompleteReadError, ConnectionResetError, ValueError):
            pass
        finally:
            writer.close()
            try:
                await writer.wait_closed()
            except Exception:
                pass

    def _process_frame(self, frame: TunnelFrame):
        # Loop prevention: ignore own-pole echoes and stale sequences.
        if frame.source_pole == self.role or frame.seq <= self.last_peer_seq:
            return
        self.last_peer_seq = frame.seq
        self.frames_received += 1
        # Passive mirror only — never re-emits, so no echo storms.
        self.state["mirrored_peer_state"] = {
            "peer_id": frame.source_id,
            "peer_pole": frame.source_pole,
            "peer_seq": frame.seq,
            "peer_coords": frame.coordinates,
            "peer_payload": frame.payload,
            "received_at": time.time(),
        }
        print(f"[{self.node_id} | {self.role}] <- RX seq={frame.seq} "
              f"from {frame.source_id} ({frame.frame_type}): {frame.payload}")

    async def connect_to_peer(self, retries=50, delay=0.1):
        for _ in range(retries):
            try:
                _, writer = await asyncio.open_connection(self.peer_host, self.peer_port)
                self._writer = writer
                self.state["status"] = "TUNNEL_ESTABLISHED"
                return
            except ConnectionRefusedError:
                await asyncio.sleep(delay)
        raise RuntimeError(f"{self.node_id} failed to bind bidirectional tunnel to peer.")

    async def transmit(self, frame_type, payload, target_id="ANTIPODAL_PAIR"):
        if not self._writer:
            return
        self.seq += 1
        frame = TunnelFrame(
            source_id=self.node_id, target_id=target_id, source_pole=self.role,
            seq=self.seq, timestamp=time.time(), frame_type=frame_type,
            coordinates=asdict(self.point), payload=payload,
        )
        self._writer.write(frame.encode())
        await self._writer.drain()

    async def run(self, cycles=3):
        self._running = True
        server = await asyncio.start_server(self._handle_inbound, self.listen_host, self.listen_port)
        try:
            await self.connect_to_peer()
            for i in range(cycles):
                await self.transmit("STATE_MIRROR", {
                    "cycle": i + 1,
                    "axis_vector": self.point.to_cartesian_ecef(),
                    "pole_polarity": "+1" if self.role == "ORIGIN" else "-1",
                })
                await self.transmit("HEARTBEAT", {"cycle": i + 1, "status": self.state["status"]})
                await asyncio.sleep(0.2)
            await asyncio.sleep(0.4)
        finally:
            self._running = False
            if self._writer:
                self._writer.close()
                try:
                    await self._writer.wait_closed()
                except Exception:
                    pass
            server.close()
            await server.wait_closed()


async def main_async(args):
    origin_pt = SphericalPoint(args.lat, args.lon, args.alt)
    antipode_pt = origin_pt.antipode()
    origin = AntipodalDaemon("ZENITH-01", "ORIGIN", origin_pt,
                             listen_port=args.origin_port, peer_port=args.antipode_port,
                             simulated_mode=True)
    antipode = AntipodalDaemon("SOLAR-02", "ANTIPODE", antipode_pt,
                               listen_port=args.antipode_port, peer_port=args.origin_port,
                               simulated_mode=True)
    print(f"Origin   ZENITH-01 TEL-001: {origin_pt} | ECEF={origin_pt.to_cartesian_ecef()}")
    print(f"Antipode SOLAR-02  TEL-002: {antipode_pt} | ECEF={antipode_pt.to_cartesian_ecef()}")
    print("SIMULATED loopback tunnel; external_actions_enabled=false\n")
    await asyncio.gather(origin.run(args.cycles), antipode.run(args.cycles))
    print(f"\nFrames received: ZENITH-01={origin.frames_received} SOLAR-02={antipode.frames_received}")
    print(f"Mirrored peer seq: ZENITH-01={origin.last_peer_seq} SOLAR-02={antipode.last_peer_seq}")


def main():
    ap = argparse.ArgumentParser(description="Antipodal tunnel daemon (simulated, loopback only)")
    ap.add_argument("--lat", type=float, default=29.7604, help="origin latitude (default Houston example)")
    ap.add_argument("--lon", type=float, default=-95.3698, help="origin longitude")
    ap.add_argument("--alt", type=float, default=15.0, help="altitude metres")
    ap.add_argument("--cycles", type=int, default=3)
    ap.add_argument("--origin-port", type=int, default=9101)
    ap.add_argument("--antipode-port", type=int, default=9102)
    asyncio.run(main_async(ap.parse_args()))


if __name__ == "__main__":
    main()
