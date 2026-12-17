'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

/**
 * Node-Daemon @ Address Scheme + Loop-Automated File Data Tree
 * (AIRLINK v2.8).
 *
 * Active address form:  <node>@<daemon>   e.g. hw-phone@solar-02
 * Also accepted:        tele://<daemon>/<node>
 * Resolution is internal routing only (loopback/simulated);
 * external_actions_enabled=false. No carrier/DNS/mail delivery.
 */
const DAEMONS = Object.freeze({
  'zenith-01': Object.freeze({ daemon_id: 'ZENITH-01', tele_number: 'TEL-001', port: 3101 }),
  'solar-02': Object.freeze({ daemon_id: 'SOLAR-02', tele_number: 'TEL-002', port: 3102 }),
  'luna-03': Object.freeze({ daemon_id: 'LUNA-03', tele_number: 'TEL-003', port: null }),
  'eclipse-04': Object.freeze({ daemon_id: 'ECLIPSE-04', tele_number: 'TEL-004', port: null }),
});

const NODES = Object.freeze({
  'human-self-4179': Object.freeze({ node_id: 'HUMAN-SELF-4179', kind: 'human', daemon: 'zenith-01' }),
  'hw-ring-4179': Object.freeze({ node_id: 'HW-RING-4179', kind: 'hardware', daemon: 'zenith-01' }),
  'wetware-stream': Object.freeze({ node_id: 'WETWARE-STREAM', kind: 'wetware', daemon: 'zenith-01' }),
  'hw-watch-air4': Object.freeze({ node_id: 'HW-WATCH-AIR4', kind: 'hardware', daemon: 'solar-02' }),
  'hw-phone': Object.freeze({ node_id: 'HW-PHONE', kind: 'hardware', daemon: 'solar-02' }),
});

const ADDRESS_RE = /^([a-z0-9][a-z0-9-]{1,47})@([a-z0-9][a-z0-9-]{1,47})$/;
const TELE_RE = /^tele:\/\/([a-z0-9][a-z0-9-]{1,47})\/([a-z0-9][a-z0-9-]{1,47})$/;

function parseAddress(input) {
  if (typeof input !== 'string') return null;
  const value = input.trim().toLowerCase();
  const at = value.match(ADDRESS_RE);
  if (at) return { node: at[1], daemon: at[2], form: 'node@daemon' };
  const tele = value.match(TELE_RE);
  if (tele) return { node: tele[2], daemon: tele[1], form: 'tele://daemon/node' };
  return null;
}

function resolveAddress(input) {
  const parsed = parseAddress(input);
  if (!parsed) {
    return { ok: false, error: 'invalid_address', expected: '<node>@<daemon> or tele://<daemon>/<node>' };
  }
  const node = NODES[parsed.node];
  const daemon = DAEMONS[parsed.daemon];
  if (!node) return { ok: false, error: 'unknown_node', node: parsed.node };
  if (!daemon) return { ok: false, error: 'unknown_daemon', daemon: parsed.daemon };
  if (node.daemon !== parsed.daemon) {
    return {
      ok: false, error: 'node_daemon_mismatch',
      node: node.node_id, addressed_daemon: daemon.daemon_id,
      home_daemon: DAEMONS[node.daemon].daemon_id,
      canonical_address: `${parsed.node}@${node.daemon}`,
    };
  }
  return {
    ok: true,
    address: `${parsed.node}@${parsed.daemon}`,
    tele_url: `tele://${parsed.daemon}/${parsed.node}`,
    node_id: node.node_id,
    kind: node.kind,
    daemon_id: daemon.daemon_id,
    tele_number: daemon.tele_number,
    process_port: daemon.port,
    route: daemon.port ? `loopback:${daemon.port}` : 'logical_pole_simulated',
    state: 'SIMULATED',
    external_actions_enabled: false,
  };
}

function addressRegistry() {
  return {
    module: 'Node-Daemon @ Address Scheme',
    scheme: '<node>@<daemon>',
    alternate: 'tele://<daemon>/<node>',
    addresses: Object.entries(NODES).map(([slug, n]) => ({
      address: `${slug}@${n.daemon}`,
      tele_url: `tele://${n.daemon}/${slug}`,
      node_id: n.node_id,
      kind: n.kind,
      daemon_id: DAEMONS[n.daemon].daemon_id,
      tele_number: DAEMONS[n.daemon].tele_number,
      active: true,
    })),
    endpoints: {
      registry: 'GET /api/address-scheme',
      resolve: 'POST /api/address-scheme/resolve {address}',
      file_tree: 'GET /api/file-tree',
    },
    external_actions_enabled: false,
  };
}

/**
 * Loop-automated file data tree: deterministic recursive walk of
 * the project tree (skipping node_modules/data/.git), each file
 * with size + SHA-256, rolled up per directory, plus a root hash.
 * Read-only; regenerated on each request (the loop).
 */
const SKIP_DIRS = new Set(['node_modules', 'data', '.git', '__pycache__']);

function fileDataTree(rootDir) {
  let fileCount = 0;
  let totalBytes = 0;
  function walk(dir, rel) {
    const entries = fs.readdirSync(dir, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name));
    const children = [];
    const hash = crypto.createHash('sha256');
    for (const entry of entries) {
      if (entry.isDirectory() && SKIP_DIRS.has(entry.name)) continue;
      const childRel = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        const sub = walk(path.join(dir, entry.name), childRel);
        children.push(sub);
        hash.update(`dir:${childRel}:${sub.sha256}\n`);
      } else if (entry.isFile()) {
        const bytes = fs.readFileSync(path.join(dir, entry.name));
        const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
        fileCount += 1;
        totalBytes += bytes.length;
        children.push({ name: entry.name, path: childRel, type: 'file', bytes: bytes.length, sha256 });
        hash.update(`file:${childRel}:${sha256}\n`);
      }
    }
    return {
      name: rel ? path.basename(rel) : path.basename(rootDir),
      path: rel || '.',
      type: 'directory',
      sha256: hash.digest('hex'),
      children,
    };
  }
  const tree = walk(rootDir, '');
  return {
    module: 'Loop-Automated File Data Tree',
    generated_utc: new Date().toISOString(),
    loop: 'regenerated_on_request',
    file_count: fileCount,
    total_bytes: totalBytes,
    root_sha256: tree.sha256,
    tree,
    external_actions_enabled: false,
  };
}

module.exports = { DAEMONS, NODES, parseAddress, resolveAddress, addressRegistry, fileDataTree };
