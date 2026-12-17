import asyncio
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "python"))
from antipodal_tunnel_daemon import AntipodalDaemon, SphericalPoint, TunnelFrame


class TestAntipodal(unittest.TestCase):
    def test_houston_antipode_and_ecef_inversion(self):
        origin = SphericalPoint(29.7604, -95.3698, 15.0)
        anti = origin.antipode()
        self.assertEqual((anti.latitude, anti.longitude), (-29.7604, 84.6302))
        o, a = origin.to_cartesian_ecef(), anti.to_cartesian_ecef()
        for x, y in zip(o, a):
            self.assertAlmostEqual(x + y, 0.0, places=1)

    def test_coordinate_validation_and_boundary(self):
        with self.assertRaises(ValueError):
            SphericalPoint(91, 0)
        self.assertEqual(SphericalPoint(0, 0).antipode().longitude, 180.0)
        self.assertEqual(SphericalPoint(10, 170).antipode().longitude, -10.0)

    def test_simulated_mode_refuses_non_loopback(self):
        with self.assertRaises(ValueError):
            AntipodalDaemon("X", "ORIGIN", SphericalPoint(0, 0),
                            listen_host="0.0.0.0", simulated_mode=True)

    def test_loop_prevention_and_passive_mirror(self):
        d = AntipodalDaemon("ZENITH-01", "ORIGIN", SphericalPoint(29.7604, -95.3698))
        frame = TunnelFrame("SOLAR-02", "ZENITH-01", "ANTIPODE", 1, 0.0,
                            "HEARTBEAT", {}, {"ok": True})
        d._process_frame(frame)
        d._process_frame(frame)  # stale seq dropped
        echo = TunnelFrame("ZENITH-01", "SOLAR-02", "ORIGIN", 2, 0.0,
                           "HEARTBEAT", {}, {})
        d._process_frame(echo)   # own-pole echo dropped
        self.assertEqual(d.frames_received, 1)
        self.assertEqual(d.state["mirrored_peer_state"]["peer_seq"], 1)

    def test_full_duplex_loopback_tunnel(self):
        async def run():
            origin = AntipodalDaemon("ZENITH-01", "ORIGIN",
                                     SphericalPoint(29.7604, -95.3698, 15.0),
                                     listen_port=19101, peer_port=19102)
            anti = AntipodalDaemon("SOLAR-02", "ANTIPODE",
                                   SphericalPoint(-29.7604, 84.6302, 15.0),
                                   listen_port=19102, peer_port=19101)
            await asyncio.gather(origin.run(cycles=2), anti.run(cycles=2))
            return origin, anti
        origin, anti = asyncio.run(run())
        self.assertEqual(origin.frames_received, 4)  # 2 cycles x mirror+heartbeat
        self.assertEqual(anti.frames_received, 4)


if __name__ == "__main__":
    unittest.main()
