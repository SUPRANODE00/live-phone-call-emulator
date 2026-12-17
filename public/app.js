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
