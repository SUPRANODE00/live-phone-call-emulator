'use strict';
/* Browser client. Localhost -> real WebSocket relay (server.js).
   GitHub Pages / static -> SIMULATED in-browser bridge between tabs
   (BroadcastChannel); nothing leaves the browser. */
const DAEMONS = [
  { daemon_id: 'ZENITH-01', identity: 'Origin Daemon', tele_number: 'TEL-001', tele_url: 'tele://zenith-01', local_endpoint: '127.0.0.1:3101', virtual_os: 'ZENITH CORE', role: 'Transmitter', circuit: 'CIRCUIT A' },
  { daemon_id: 'SOLAR-02', identity: 'Receiver Daemon', tele_number: 'TEL-002', tele_url: 'tele://solar-02', local_endpoint: '127.0.0.1:3102', virtual_os: 'SOLAR KERNEL', role: 'Receiver', circuit: 'CIRCUIT B' },
];
const resolve = (a) => {
  const w = String(a || '').trim().toLowerCase();
  return DAEMONS.find((d) => [d.tele_number, d.tele_url, d.daemon_id].some((v) => v.toLowerCase() === w)) || null;
};
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nowUtc = () => new Date().toISOString();
const sessionId = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()));
let identity = resolve(sessionStorage.getItem('tele-identity')) || DAEMONS[0];
let ws = null;
let bc = null;
const pendingAcks = new Map();

function log(kind, text) {
  const li = document.createElement('li');
  li.innerHTML = `<code>${esc(nowUtc())}</code> <strong>${esc(kind)}</strong> ${esc(text)}`;
  $('#ledger').prepend(li);
}
function setStatus(text, ok) {
  const el = $('#status');
  el.textContent = text;
  el.classList.toggle('ok', !!ok);
}
function renderCards() {
  $('#daemons').innerHTML = DAEMONS.map((d) => `
    <article class="card ${d.tele_number === identity.tele_number ? 'active' : ''}">
      <p class="kicker">${esc(d.identity)} · ${esc(d.role)}</p>
      <h2>${esc(d.daemon_id)}</h2>
      <p class="tele">${esc(d.tele_number)}</p>
      <dl>
        <dt>Tele-URL</dt><dd><code>${esc(d.tele_url)}</code></dd>
        <dt>Local endpoint</dt><dd><code>${esc(d.local_endpoint)}</code> <span class="muted">(logical, reserved)</span></dd>
        <dt>Virtual OS</dt><dd>${esc(d.virtual_os)}</dd>
        <dt>Circuit</dt><dd>${esc(d.circuit)} · TX / RX</dd>
        <dt>This tab</dt><dd>${d.tele_number === identity.tele_number ? 'registered here' : 'open another tab for this daemon'}</dd>
      </dl>
    </article>`).join('');
  document.querySelectorAll('[data-identity]').forEach((b) =>
    b.setAttribute('aria-pressed', String(b.dataset.identity === identity.tele_number)));
  const peer = DAEMONS.find((d) => d.tele_number !== identity.tele_number);
  if (!$('#dial').dataset.touched) $('#dial').value = peer.tele_number;
}

function handlePulse(p) {
  log('pulse received', `${p.from} (${p.from_daemon || ''}) → ${p.to} (${p.to_daemon || ''}) · ${p.payload} · event ${p.event_id}${p.was_queued ? ' · was queued' : ''}`);
}
function handleAck(a) {
  pendingAcks.delete(a.event_id);
  log('ack', `${a.from || identity.tele_number} → ${a.to || '?'} · ${a.status} · event ${a.event_id} · ${a.timestamp_utc || nowUtc()}`);
}

function connectWebSocket() {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  ws = new WebSocket(`${proto}//${location.host}`);
  $('#mode').textContent = 'WebSocket relay (local server)';
  ws.onopen = () => { setStatus('connected', true); ws.send(JSON.stringify({ type: 'register', address: identity.tele_number })); };
  ws.onclose = () => { setStatus('disconnected — retrying in 2s', false); setTimeout(connectWebSocket, 2000); };
  ws.onmessage = (ev) => {
    let m; try { m = JSON.parse(ev.data); } catch { return; }
    if (m.type === 'welcome') log('welcome', `session ${m.session_id} · SIMULATED`);
    else if (m.type === 'registered') log('registered', `${m.daemon_id} ${m.tele_number} ${m.tele_url}`);
    else if (m.type === 'pulse') handlePulse(m);
    else if (m.type === 'ack') handleAck(m);
    else if (m.type === 'error') log('error', m.error);
  };
}

function connectSimulatedBridge() {
  $('#mode').textContent = 'SIMULATED in-browser bridge (static hosting — no server)';
  setStatus('simulated bridge ready', true);
  if ('BroadcastChannel' in window) {
    bc = new BroadcastChannel('live-phone-call-emulator');
    bc.onmessage = (ev) => {
      const m = ev.data || {};
      if (m.session_id === sessionId) return;
      if (m.type === 'pulse' && m.to === identity.tele_number) {
        handlePulse(m);
        bc.postMessage({ type: 'ack', event_id: m.event_id, status: 'delivered', from: m.from, to: m.to, timestamp_utc: nowUtc(), session_id: sessionId });
      } else if (m.type === 'ack' && pendingAcks.has(m.event_id)) {
        handleAck(m);
      }
    };
  }
  log('registered', `${identity.daemon_id} ${identity.tele_number} ${identity.tele_url} · SIMULATED`);
}

function sendPulse() {
  const dest = resolve($('#dial').value);
  if (!dest) { log('error', `unknown Tele-Address: ${$('#dial').value}`); return; }
  const pulse = {
    type: 'pulse',
    event_id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    from: identity.tele_number, from_daemon: identity.daemon_id,
    to: dest.tele_number, to_daemon: dest.daemon_id, to_tele_url: dest.tele_url,
    payload: $('#payload').value.slice(0, 500) || 'synthetic-signal-pulse',
    timestamp_utc: nowUtc(), state: 'SIMULATED', session_id: sessionId,
  };
  log('pulse sent', `${pulse.from} → ${pulse.to} (${dest.tele_url}) · ${pulse.payload} · event ${pulse.event_id}`);
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: 'pulse', to: dest.tele_number, payload: pulse.payload, event_id: pulse.event_id }));
  } else if (bc) {
    pendingAcks.set(pulse.event_id, true);
    bc.postMessage(pulse);
    setTimeout(() => {
      if (pendingAcks.delete(pulse.event_id)) {
        log('ack', `${pulse.from} → ${pulse.to} · queued_destination_offline (no ${dest.daemon_id} tab answered; SIMULATED) · event ${pulse.event_id}`);
      }
    }, 900);
  }
}

document.querySelectorAll('[data-identity]').forEach((b) => b.addEventListener('click', () => {
  identity = resolve(b.dataset.identity);
  sessionStorage.setItem('tele-identity', identity.tele_number);
  renderCards();
  if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'register', address: identity.tele_number }));
  else log('registered', `${identity.daemon_id} ${identity.tele_number} ${identity.tele_url} · SIMULATED`);
}));
$('#dial').addEventListener('input', (e) => { e.target.dataset.touched = '1'; });
$('#send').addEventListener('click', sendPulse);
$('#reverse').addEventListener('click', () => {
  const peer = DAEMONS.find((d) => d.tele_number !== identity.tele_number);
  document.querySelector(`[data-identity="${peer.tele_number}"]`).click();
});
renderCards();
if (['localhost', '127.0.0.1'].includes(location.hostname)) connectWebSocket();
else connectSimulatedBridge();

/* AIRLINK v1.2 Android-Antenna (SIMULATED). Mirrors lib/antenna.js;
   on localhost the values come from GET /api/antenna instead. */
const RADIO_FAMILIES = ['LTE', '5G NR', 'Wi-Fi 2.4 GHz', 'Wi-Fi 5 GHz', 'Wi-Fi 6 GHz', 'Bluetooth', 'GNSS'];
function syntheticAntenna(daemon, nowMs) {
  const isA = daemon.tele_number === 'TEL-001';
  const phase = isA ? 0 : 2.1;
  const t = nowMs / 1000;
  const wave = Math.sin(t / 17 + phase) * 0.6 + Math.sin(t / 5.3 + phase * 2) * 0.4;
  const r1 = (v) => Math.round(v * 10) / 10;
  const rssi = r1(-70 + wave * 14);
  const snr = r1(Math.min(25, Math.max(0, 12 + wave * 9)));
  return {
    antenna_id: isA ? 'ANTENNA-A' : 'ANTENNA-B',
    daemon_id: daemon.daemon_id, tele_number: daemon.tele_number,
    selected_chain: wave >= -0.25 ? 'MAIN' : 'DIVERSITY',
    metrics: {
      rssi_dbm: rssi, rsrp_dbm: r1(-95 + wave * 13), snr_db: snr,
      link_quality_percent: Math.round(Math.min(100, Math.max(0, ((rssi + 90) / 40) * 70 + (snr / 25) * 30))),
    },
    orientation: {
      azimuth_deg: Math.round(((t / 9 + phase * 40) % 360 + 360) % 360),
      tilt_deg: r1(Math.sin(t / 11 + phase) * 35),
    },
    radio_families: RADIO_FAMILIES,
  };
}
function renderAntennas(antennas, source) {
  $('#antennas').innerHTML = antennas.map((a) => `
    <article class="card">
      <p class="kicker">${esc(a.antenna_id)} · ${esc(a.daemon_id)} · ${esc(a.tele_number)}</p>
      <p class="tele">${esc(a.metrics.link_quality_percent)}% <span class="muted">link quality</span></p>
      <dl>
        <dt>Chain</dt><dd>${esc(a.selected_chain)} <span class="muted">(MAIN / DIVERSITY)</span></dd>
        <dt>RSSI</dt><dd>${esc(a.metrics.rssi_dbm)} dBm <span class="muted">synthetic</span></dd>
        <dt>RSRP</dt><dd>${esc(a.metrics.rsrp_dbm)} dBm <span class="muted">synthetic</span></dd>
        <dt>SNR</dt><dd>${esc(a.metrics.snr_db)} dB <span class="muted">synthetic</span></dd>
        <dt>Orientation</dt><dd>azimuth ${esc(a.orientation.azimuth_deg)}° · tilt ${esc(a.orientation.tilt_deg)}° <span class="muted">simulated</span></dd>
        <dt>Radio families</dt><dd>${esc((a.radio_families || RADIO_FAMILIES).join(' · '))}</dd>
      </dl>
    </article>`).join('');
  $('#antenna-source').textContent = source;
}
async function refreshAntennas() {
  if (['localhost', '127.0.0.1'].includes(location.hostname)) {
    try {
      const r = await fetch('/api/antenna');
      if (r.ok) { const d = await r.json(); renderAntennas(d.antennas, `live from GET /api/antenna · ${d.timestamp_utc} · SIMULATED`); return; }
    } catch { /* fall through to in-browser simulation */ }
  }
  renderAntennas(DAEMONS.map((d) => syntheticAntenna(d, Date.now())), `in-browser SIMULATED telemetry · ${nowUtc()}`);
}
$('#scan').addEventListener('click', async () => {
  if (['localhost', '127.0.0.1'].includes(location.hostname)) {
    try {
      const r = await fetch(`/api/antenna/${identity.tele_number}/scan`);
      if (r.ok) {
        const s = await r.json();
        log('virtual scan', `${s.antenna_id} ${s.tele_number} · ${s.results.map((x) => `${x.family} ${x.synthetic_rssi_dbm} dBm`).join(' · ')} · SIMULATED`);
        return;
      }
    } catch { /* fall through */ }
  }
  const a = syntheticAntenna(identity, Date.now());
  log('virtual scan', `${a.antenna_id} ${a.tele_number} · ${RADIO_FAMILIES.map((f, i) => `${f} ${Math.round((a.metrics.rssi_dbm - i * 3) * 10) / 10} dBm`).join(' · ')} · SIMULATED`);
});
refreshAntennas();
setInterval(refreshAntennas, 2000);

/* Antipodal tunnel panel (SIMULATED). Origin = supplied Houston example. */
const ANTIPODAL_ORIGIN = { latitude: 29.7604, longitude: -95.3698, altitude_m: 15 };
function antipodeOf(p) {
  let lon = p.longitude > 0 ? p.longitude - 180 : p.longitude + 180;
  if (lon === -180 && p.longitude === 0) lon = 180;
  const r6 = (v) => Math.round(v * 1e6) / 1e6;
  return { latitude: r6(-p.latitude), longitude: r6(lon), altitude_m: p.altitude_m };
}
function ecefOf(p) {
  const r = 6371000 + p.altitude_m;
  const lat = p.latitude * Math.PI / 180, lon = p.longitude * Math.PI / 180;
  const r2 = (v) => Math.round(v * 100) / 100;
  return { x: r2(r * Math.cos(lat) * Math.cos(lon)), y: r2(r * Math.cos(lat) * Math.sin(lon)), z: r2(r * Math.sin(lat)) };
}
let tunnelSeq = 0;
function renderAntipodal(pair, source) {
  const card = (n) => `
    <article class="card">
      <p class="kicker">${esc(n.pole)} · ${esc(n.daemon_id)} · ${esc(n.tele_number)}</p>
      <p class="tele">${esc(n.point.latitude)}°, ${esc(n.point.longitude)}°</p>
      <dl>
        <dt>Altitude</dt><dd>${esc(n.point.altitude_m)} m</dd>
        <dt>ECEF</dt><dd>(${esc(n.ecef.x)}, ${esc(n.ecef.y)}, ${esc(n.ecef.z)}) m</dd>
        <dt>Listener</dt><dd><code>${esc(n.listen)}</code> <span class="muted">loopback model</span></dd>
      </dl>
    </article>`;
  $('#antipodal').innerHTML = card(pair.origin) + card(pair.antipode);
  $('#antipodal-source').textContent = source;
}
async function refreshAntipodal() {
  if (['localhost', '127.0.0.1'].includes(location.hostname)) {
    try {
      const r = await fetch('/api/antipodal');
      if (r.ok) { renderAntipodal(await r.json(), 'live from GET /api/antipodal · SIMULATED'); return; }
    } catch { /* fall through */ }
  }
  const anti = antipodeOf(ANTIPODAL_ORIGIN);
  renderAntipodal({
    origin: { daemon_id: 'ZENITH-01', tele_number: 'TEL-001', pole: 'ORIGIN', point: ANTIPODAL_ORIGIN, ecef: ecefOf(ANTIPODAL_ORIGIN), listen: '127.0.0.1:9101' },
    antipode: { daemon_id: 'SOLAR-02', tele_number: 'TEL-002', pole: 'ANTIPODE', point: anti, ecef: ecefOf(anti), listen: '127.0.0.1:9102' },
  }, 'in-browser SIMULATED model · ECEF(antipode) = −ECEF(origin)');
}
$('#heartbeat').addEventListener('click', () => {
  tunnelSeq += 1;
  const fromOrigin = identity.tele_number === 'TEL-001';
  log('tunnel heartbeat', `${fromOrigin ? 'ZENITH-01 ORIGIN' : 'SOLAR-02 ANTIPODE'} → ${fromOrigin ? 'SOLAR-02 ANTIPODE' : 'ZENITH-01 ORIGIN'} · seq=${tunnelSeq} · source_pole=${fromOrigin ? 'ORIGIN' : 'ANTIPODE'} · mirrored passively, no echo · SIMULATED`);
});
refreshAntipodal();

/* Independent daemon process status (localhost only; static page = offline). */
async function refreshDaemonProcesses() {
  const targets = [
    { daemon_id: 'ZENITH-01', tele_number: 'TEL-001', virtual_os: 'ZENITH CORE', url: 'http://127.0.0.1:3101/health' },
    { daemon_id: 'SOLAR-02', tele_number: 'TEL-002', virtual_os: 'SOLAR KERNEL', url: 'http://127.0.0.1:3102/health' },
  ];
  const cards = [];
  for (const t of targets) {
    let body = `<dt>Process</dt><dd>offline / not reachable from this page</dd><dt>Start</dt><dd><code>npm run start:all</code></dd>`;
    if (['localhost', '127.0.0.1'].includes(location.hostname)) {
      try {
        const r = await fetch(t.url);
        if (r.ok) {
          const d = await r.json();
          body = `<dt>Process</dt><dd>running · pid ${esc(d.pid)} · up ${esc(d.uptime_seconds)}s</dd>
            <dt>Bridge</dt><dd>${esc(d.bridge.state)} · ${esc(d.bridge.url)}</dd>
            <dt>Queue / ledger</dt><dd>${esc(d.queue_depth)} queued · ${esc(d.ledger_events)} events</dd>`;
        }
      } catch { /* offline card stands */ }
    }
    cards.push(`<article class="card"><p class="kicker">${esc(t.virtual_os)}</p><h2>${esc(t.daemon_id)}</h2><p class="tele">${esc(t.tele_number)}</p><dl>${body}</dl></article>`);
  }
  $('#daemon-processes').innerHTML = cards.join('');
}
refreshDaemonProcesses();
setInterval(refreshDaemonProcesses, 5000);

/* Baphomet Radius + device telemetry panels. */
function syntheticBaphomet(daemon, nowMs) {
  const a = syntheticAntenna(daemon, nowMs);
  const isZ = daemon.tele_number === 'TEL-001';
  const radiusFt = isZ ? 417.9 : 360;
  const elevationFt = isZ ? 144 : 120;
  const input = Math.min(100, Math.max(0, (a.metrics.rsrp_dbm + 120) * 1.6 + a.metrics.snr_db * 1.2));
  const retained = input * 0.82;
  const factor = 1 + (a.metrics.link_quality_percent / 100) * 1.5;
  return {
    hovercraft_id: isZ ? 'HOVERCRAFT-ZENITH' : 'HOVERCRAFT-SOLAR',
    daemon_id: daemon.daemon_id, tele_number: daemon.tele_number,
    elevation_ft: elevationFt, radius_ft: radiusFt,
    circumference_ft: Math.round(2 * Math.PI * radiusFt * 100) / 100,
    sweep_deg: Math.round(((nowMs / 1000) * 12 + (isZ ? 0 : 180)) % 360),
    retained: Math.round(retained * 100) / 100,
    factor: Math.round(factor * 100) / 100,
    amplified: Math.round(retained * factor * 100) / 100,
  };
}
function renderBaphomet(items, source) {
  $('#baphomet').innerHTML = items.map((b) => `
    <article class="card">
      <p class="kicker">BAPHOMET-RADIUS · ${esc(b.hovercraft_id)}</p>
      <h2>${esc(b.daemon_id)} · ${esc(b.tele_number)}</h2>
      <dl>
        <dt>Energy retained</dt><dd>${esc(b.retained)} units <span class="muted">synthetic</span></dd>
        <dt>Amplification</dt><dd>×${esc(b.factor)} → ${esc(b.amplified)} units <span class="muted">symbolic</span></dd>
        <dt>Hovercraft elevation</dt><dd>${esc(b.elevation_ft)} ft on zenith axis</dd>
        <dt>Shield radius</dt><dd>${esc(b.radius_ft)} ft · circumference ${esc(b.circumference_ft)} ft</dd>
        <dt>Radius sweep</dt><dd>${esc(b.sweep_deg)}° · geofence = shield radius, ceiling ${esc(b.elevation_ft)} ft</dd>
      </dl>
    </article>`).join('') + `<p class="hint">${esc(source)}</p>`;
}
async function refreshBaphomet() {
  if (['localhost', '127.0.0.1'].includes(location.hostname)) {
    try {
      const r = await fetch('/api/baphomet-radius');
      if (r.ok) {
        const d = await r.json();
        renderBaphomet(d.daemons.map((x) => ({
          hovercraft_id: x.hovercraft.hovercraft_id, daemon_id: x.daemon_id, tele_number: x.tele_number,
          elevation_ft: x.hovercraft.elevation_ft, radius_ft: x.hovercraft.shield.radius_ft,
          circumference_ft: x.hovercraft.shield.circumference_ft, sweep_deg: x.hovercraft.shield.sweep_angle_deg,
          retained: x.energy.retained_units, factor: x.energy.amplification_factor, amplified: x.energy.amplified_units,
        })), 'live from GET /api/baphomet-radius · SIMULATED');
        const t = await (await fetch('/api/device-telemetry')).json();
        if (t.snapshot) {
          const s = t.snapshot;
          $('#device-telemetry').innerHTML = `<p><strong>${esc(t.status)}</strong> · ${esc(s.network_type)} · cellular ${esc(s.cellular_dbm ?? '—')} dBm (level ${esc(s.cellular_level ?? '—')}) · Wi-Fi ${s.wifi_connected ? `connected, RSSI ${esc(s.wifi_rssi_dbm ?? '—')} dBm, ${esc(s.wifi_link_speed_mbps ?? '—')} Mbps` : 'not connected'} · Android API ${esc(s.android_api_level ?? '—')} · received ${esc(s.received_at_utc)}</p>`;
        }
        return;
      }
    } catch { /* fall through */ }
  }
  renderBaphomet(DAEMONS.map((d) => syntheticBaphomet(d, Date.now())), 'in-browser SIMULATED model');
}
refreshBaphomet();
setInterval(refreshBaphomet, 2000);

/* Discovery + orthogonal panels (profile/model data; BLE is opt-in on Android). */
const DISCOVERY_PROFILES = [
  { discovery_id: 'AIRLINK-A', daemon_id: 'ZENITH-01', tele_number: 'TEL-001', hovercraft_id: 'HOVERCRAFT-A', radius_ft: 250, elevation_ft: 30 },
  { discovery_id: 'AIRLINK-B', daemon_id: 'SOLAR-02', tele_number: 'TEL-002', hovercraft_id: 'HOVERCRAFT-B', radius_ft: 225, elevation_ft: 25 },
  { discovery_id: 'AIRLINK-C', daemon_id: 'LUNA-03', tele_number: 'TEL-003', hovercraft_id: 'HOVERCRAFT-C', radius_ft: 250, elevation_ft: 30 },
  { discovery_id: 'AIRLINK-D', daemon_id: 'ECLIPSE-04', tele_number: 'TEL-004', hovercraft_id: 'HOVERCRAFT-D', radius_ft: 225, elevation_ft: 25 },
];
const POLES = [
  { daemon_id: 'ZENITH-01', tele_number: 'TEL-001', axis: 'X', bearing_deg: 0, polarity: '+' },
  { daemon_id: 'SOLAR-02', tele_number: 'TEL-002', axis: 'X', bearing_deg: 180, polarity: '−' },
  { daemon_id: 'LUNA-03', tele_number: 'TEL-003', axis: 'Y', bearing_deg: 90, polarity: '+' },
  { daemon_id: 'ECLIPSE-04', tele_number: 'TEL-004', axis: 'Y', bearing_deg: 270, polarity: '−' },
];
function renderDiscoveryOrthogonal(discovery, poles, intersectionText) {
  $('#discovery').innerHTML = discovery.map((d) => `
    <article class="card"><p class="kicker">${esc(d.discovery_id)} · Bluetooth LE</p>
    <h2>${esc(d.daemon_id)} · ${esc(d.tele_number)}</h2>
    <dl><dt>Hovercraft</dt><dd>${esc(d.hovercraft_id)}</dd>
    <dt>Radius profile</dt><dd>${esc(d.radius_ft)} ft</dd>
    <dt>Elevation profile</dt><dd>${esc(d.elevation_ft)} ft</dd>
    ${d.payload_hex ? `<dt>Payload</dt><dd><code>${esc(d.payload_hex)}</code></dd>` : ''}</dl></article>`).join('');
  $('#orthogonal').innerHTML = poles.map((p) => `
    <article class="card"><p class="kicker">Axis ${esc(p.axis)} · ${esc(p.bearing_deg)}° · polarity ${esc(p.polarity)}</p>
    <h2>${esc(p.daemon_id)} · ${esc(p.tele_number)}</h2>
    ${p.battery ? `<dl><dt>Voltage / current</dt><dd>${esc(p.battery.voltage_v)} V · ${esc(p.battery.current_ma)} mA <span class="muted">model</span></dd>
    <dt>State of charge</dt><dd>${esc(p.battery.state_of_charge_percent)}% · ${esc(p.battery.stored_energy_wh)} Wh</dd>
    <dt>Link quality</dt><dd>${esc(p.antenna.link_quality_percent)}% · RSSI ${esc(p.antenna.rssi_dbm)} dBm</dd></dl>` : ''}</article>`).join('');
  $('#intersection').textContent = intersectionText;
}
async function refreshDiscoveryOrthogonal() {
  if (['localhost', '127.0.0.1'].includes(location.hostname)) {
    try {
      const d = await (await fetch('/api/discovery')).json();
      const o = await (await fetch('/api/orthogonal-origin')).json();
      renderDiscoveryOrthogonal(d.profiles, o.poles,
        `${o.intersection.origin_id}: gate ${o.intersection.injunction.gate}, consent authorized: ${o.intersection.injunction.consent_authorized}, origin created: ${o.intersection.injunction.origin_created} · ${o.intersection.encapsulation_layers.length} encapsulation layers defined.`);
      return;
    } catch { /* fall through */ }
  }
  renderDiscoveryOrthogonal(DISCOVERY_PROFILES, POLES,
    'ORIGIN-INTERSECTION-01: gate DENY_BY_DEFAULT, consent not authorized, origin not created · 8 encapsulation layers defined.');
}
refreshDiscoveryOrthogonal();
setInterval(refreshDiscoveryOrthogonal, 5000);

/* Intersection Intelligence Engine dashboard controls. */
const localCompartments = [];
function renderCompartments(list, adaptersText) {
  $('#compartments').innerHTML = list.length ? list.map((c) => `
    <article class="card"><p class="kicker">${esc(c.id)} · ${esc(c.status)}</p>
    <h2>${esc(c.name)}</h2>
    <dl><dt>Purpose</dt><dd>${esc(c.purpose)}</dd>
    <dt>Data collection</dt><dd>${c.data_collection_enabled ? 'enabled' : 'disabled (default)'}</dd>
    <dt>Provenance</dt><dd><code>${esc((c.provenance?.chain_hash_sha256 || '').slice(0, 16))}…</code> signing/encryption UNCONFIGURED</dd></dl>
    ${c.status === 'active' ? `<button data-revoke="${esc(c.id)}">Revoke</button>` : ''}
    </article>`).join('') : '<p class="hint">No compartments yet.</p>';
  if (adaptersText) $('#adapters').textContent = adaptersText;
  document.querySelectorAll('[data-revoke]').forEach((b) => b.addEventListener('click', async () => {
    if (['localhost', '127.0.0.1'].includes(location.hostname)) {
      await fetch(`/api/intersection-engine/compartments/${b.dataset.revoke}`, { method: 'DELETE' });
    } else {
      const c = localCompartments.find((x) => x.id === b.dataset.revoke);
      if (c) c.status = 'revoked';
    }
    refreshIntersection();
  }));
}
async function refreshIntersection() {
  if (['localhost', '127.0.0.1'].includes(location.hostname)) {
    try {
      const d = await (await fetch('/api/intersection-engine')).json();
      renderCompartments(d.compartments,
        `Adapters: ${d.translators.adapters.map((a) => `${a.format} (${a.status})`).join(' · ')} · Languages: ${d.translators.languages.map((l) => l.code).join(', ')}`);
      return;
    } catch { /* fall through */ }
  }
  renderCompartments(localCompartments,
    'Adapters: JSON (operational) · XML (profile_only) · CSV (operational) · Plain text (operational) · Application event (profile_only) · Languages: en, es, fr, de, pt, it, nl, ja, ko, zh · static-page local model');
}
$('#cmp-create').addEventListener('click', async () => {
  const payload = {
    name: $('#cmp-name').value.trim(),
    purpose: $('#cmp-purpose').value.trim(),
    data_schema: {},
    consent: $('#cmp-consent').checked,
  };
  if (!payload.consent) { $('#cmp-status').textContent = 'Consent required — compartment not created.'; return; }
  if (!payload.name || !payload.purpose) { $('#cmp-status').textContent = 'Name and purpose are required.'; return; }
  if (['localhost', '127.0.0.1'].includes(location.hostname)) {
    const r = await fetch('/api/intersection-engine/compartments', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
    const d = await r.json();
    $('#cmp-status').textContent = r.ok ? `Created ${d.id} (data collection disabled).` : `Rejected: ${d.detail || d.error}`;
  } else {
    const c = { id: `CMP-LOCAL-${localCompartments.length + 1}`, ...payload, status: 'active', data_collection_enabled: false, provenance: { chain_hash_sha256: 'static-page-model' } };
    localCompartments.push(c);
    $('#cmp-status').textContent = `Created ${c.id} locally on this static page (run the relay for the real registry).`;
  }
  refreshIntersection();
});
refreshIntersection();

/* Adaptive multimodal pipeline panel. */
const MODALITIES = [
  ['websocket-bridge', 'operational_local'], ['ble-discovery', 'opt_in_android_only'],
  ['subwoofer-acoustic', 'simulated_model'], ['sonar', 'simulated_model'],
  ['o-ran', 'UNAVAILABLE'], ['infrared', 'simulated_model'], ['analog-micro-digital', 'simulated_model'],
];
async function refreshModalities() {
  let items = MODALITIES.map(([id, status]) => ({ id, name: id, status }));
  if (['localhost', '127.0.0.1'].includes(location.hostname)) {
    try { items = (await (await fetch('/api/multimodal')).json()).modalities; } catch { /* local list stands */ }
  }
  $('#modalities').innerHTML = items.map((m) => `
    <article class="card"><p class="kicker">${esc(m.kind || 'modality')}</p>
    <h2>${esc(m.name)}</h2><dl><dt>Status</dt><dd>${esc(m.status)}</dd>
    ${m.simulated_range_ft ? `<dt>Simulated range</dt><dd>${esc(m.simulated_range_ft)} ft</dd>` : ''}
    ${m.note ? `<dt>Note</dt><dd>${esc(m.note)}</dd>` : ''}</dl></article>`).join('');
}
$('#tx-send').addEventListener('click', async () => {
  const payload = { from: $('#tx-from').value, to: $('#tx-to').value, modality: $('#tx-modality').value || undefined, payload: 'synthetic-signal-pulse' };
  if (['localhost', '127.0.0.1'].includes(location.hostname)) {
    const r = await fetch('/api/multimodal/transmit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const d = await r.json();
    $('#tx-status').textContent = r.ok
      ? `${d.session_id}: ${d.from} → ${d.to} via ${d.broker_route.selected || 'no route'} · ack ${d.acknowledgment.status} · 8 increments · resume token issued`
      : `Rejected: ${d.detail || d.error}`;
    log('multimodal transmit', $('#tx-status').textContent);
  } else {
    $('#tx-status').textContent = `Static-page model: broker would route ${payload.from} → ${payload.to} via ${payload.modality || 'websocket-bridge'} (simulated, 8 increments, ack + provenance + resume). Run locally for the real pipeline API.`;
    log('multimodal transmit', $('#tx-status').textContent);
  }
});
refreshModalities();

/* Spatial Discovery Receiver panel. */
const RECEIVER_PROFILES = [
  ['AIRLINK-A', 'ZENITH-01', 'HOVERCRAFT-A', 250, 30], ['AIRLINK-B', 'SOLAR-02', 'HOVERCRAFT-B', 225, 25],
  ['AIRLINK-C', 'LUNA-03', 'HOVERCRAFT-C', 250, 30], ['AIRLINK-D', 'ECLIPSE-04', 'HOVERCRAFT-D', 225, 25],
];
function renderReceiver(beacons) {
  $('#receiver').innerHTML = beacons.map((b) => `
    <article class="card"><p class="kicker">${esc(b.discovery_id)} · ${esc(b.tele_number || '')}</p>
    <h2>${esc(b.daemon_id)}</h2>
    <dl><dt>Hovercraft</dt><dd>${esc(b.hovercraft_id)}</dd>
    <dt>Advertised radius / elevation</dt><dd>${esc(b.advertised_radius_ft)} ft / ${esc(b.advertised_elevation_ft)} ft</dd>
    <dt>Observed</dt><dd>${b.observed ? `${esc(b.observation.state)} · RSSI ${esc(b.observation.rssi_dbm)} dBm · est. ${esc(b.observation.estimated_distance_ft)} ft · within radius: ${b.observation.within_advertised_radius}` : 'not yet'}</dd></dl></article>`).join('');
}
async function refreshReceiver() {
  if (['localhost', '127.0.0.1'].includes(location.hostname)) {
    try { renderReceiver((await (await fetch('/api/discovery/receiver')).json()).beacons); return; } catch { /* fall through */ }
  }
  renderReceiver(RECEIVER_PROFILES.map(([id, daemon, hov, r, e], i) => ({
    discovery_id: id, daemon_id: daemon, tele_number: `TEL-00${i + 1}`, hovercraft_id: hov,
    advertised_radius_ft: r, advertised_elevation_ft: e, observed: false, observation: null,
  })));
}
$('#scan-sim').addEventListener('click', async () => {
  if (['localhost', '127.0.0.1'].includes(location.hostname)) {
    await fetch('/api/discovery/receiver/simulated-scan', { method: 'POST' });
    refreshReceiver();
    log('discovery receiver', 'simulated scan complete (SIMULATED)');
  } else {
    renderReceiver(RECEIVER_PROFILES.map(([id, daemon, hov, r, e], i) => {
      const rssi = -58 - i * 7;
      const dist = Math.round(Math.pow(10, (-59 - rssi) / 20) * 3.28084 * 10) / 10;
      return {
        discovery_id: id, daemon_id: daemon, tele_number: `TEL-00${i + 1}`, hovercraft_id: hov,
        advertised_radius_ft: r, advertised_elevation_ft: e, observed: true,
        observation: { state: 'SIMULATED', rssi_dbm: rssi, estimated_distance_ft: dist, within_advertised_radius: dist <= r },
      };
    }));
    log('discovery receiver', 'static-page simulated scan (SIMULATED)');
  }
});
refreshReceiver();

/* Hardware spectrum panel (hashed identity only). */
async function refreshHardware() {
  let figures = [
    { figure: 'RING-4179', device_name: 'R01L 4179', role: 'SELF-4179 ring, zenith pole figure', pole: 'ZENITH-01', tele_number: 'TEL-001', mac_last_pair: '79', locally_recognized: false },
    { figure: 'WATCH-AIR4', device_name: 'iTOUCH Air 4', role: 'watch, solar pole figure', pole: 'SOLAR-02', tele_number: 'TEL-002', mac_last_pair: '3D', locally_recognized: false },
  ];
  if (['localhost', '127.0.0.1'].includes(location.hostname)) {
    try { figures = (await (await fetch('/api/hardware-spectrum')).json()).figures; } catch { /* local list stands */ }
  }
  $('#hardware').innerHTML = figures.map((f) => `
    <article class="card"><p class="kicker">${esc(f.figure)} · ${esc(f.tele_number)}</p>
    <h2>${esc(f.device_name)}</h2>
    <dl><dt>Role</dt><dd>${esc(f.role)}</dd>
    <dt>Pole</dt><dd>${esc(f.pole)}</dd>
    <dt>Bluetooth address</dt><dd>hashed identity · ends :${esc(f.mac_last_pair)} · raw address never published</dd>
    <dt>Local recognition</dt><dd>${f.locally_recognized ? 'recognized via environment' : 'set env var locally to enable'}</dd>
    <dt>Conversion</dt><dd>analog → micro → digital → protocol → daemon</dd></dl></article>`).join('');
}
refreshHardware();

/* Endpoint-identifier map panel (classes + hashed identity only). */
async function refreshEndpointMap() {
  let nodes = [
    { node: 'HUMAN-SELF-4179', kind: 'human', label: 'Erik Ivan Rivera / SELF-4179', daemon: 'ZENITH-01', tele_number: 'TEL-001', endpoints: ['/tele/TEL-001'], identifiers: [{ class: 'wetware_telemetry' }] },
    { node: 'HW-PHONE', kind: 'hardware', label: 'Android phone (T-Mobile 5G)', daemon: 'SOLAR-02', tele_number: 'TEL-002', endpoints: ['POST /api/device-telemetry'], identifiers: [{ class: 'imei' }, { class: 'eid' }, { class: 'phone_number' }, { class: 'bluetooth_mac' }, { class: 'wifi_mac' }] },
    { node: 'WETWARE-STREAM', kind: 'wetware', label: 'Physiological telemetry stream', daemon: 'ZENITH-01', tele_number: 'TEL-001', endpoints: ['GET /api/energy'], identifiers: [{ class: 'heart_rate_bpm' }, { class: 'rmssd_ms' }] },
  ];
  if (['localhost', '127.0.0.1'].includes(location.hostname)) {
    try { nodes = (await (await fetch('/api/endpoint-map')).json()).nodes; } catch { /* local list stands */ }
  }
  $('#endpoint-map').innerHTML = nodes.map((n) => `
    <article class="card"><p class="kicker">${esc(n.kind)} · ${esc(n.daemon)} · ${esc(n.tele_number)}</p>
    <h2>${esc(n.label)}</h2>
    <dl><dt>Node</dt><dd>${esc(n.node)}</dd>
    <dt>Endpoints</dt><dd>${n.endpoints.map(esc).join('<br>')}</dd>
    <dt>Identifier classes</dt><dd>${n.identifiers.map((i) => esc(i.class) + (i.locally_recognized ? ' (recognized locally)' : '')).join(', ')}</dd></dl>
    <button data-communicate="${esc(n.node)}">Communicate with ${esc(n.daemon)}</button></article>`).join('')
    + '<p class="hint" id="communicate-status"></p>';
  document.querySelectorAll('[data-communicate]').forEach((b) => b.addEventListener('click', async () => {
    const node = b.dataset.communicate;
    if (['localhost', '127.0.0.1'].includes(location.hostname)) {
      const r = await fetch('/api/endpoint-map/communicate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ node, payload: 'synthetic-signal-pulse' }) });
      const d = await r.json();
      $('#communicate-status').textContent = r.ok
        ? `${d.session_id}: ${d.from_node} (${d.kind}) → ${d.to_daemon}/${d.tele_number} · ack ${d.acknowledgment.status}`
        : `Rejected: ${d.detail || d.error}`;
      log('node communication', $('#communicate-status').textContent);
    } else {
      $('#communicate-status').textContent = `Static-page model: ${node} pulse routed to its daemon through analog → micro → digital → protocol → daemon (SIMULATED). Run locally for live daemon-process delivery.`;
      log('node communication', $('#communicate-status').textContent);
    }
  }));
}
refreshEndpointMap();
