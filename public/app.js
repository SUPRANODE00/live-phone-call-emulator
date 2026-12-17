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
