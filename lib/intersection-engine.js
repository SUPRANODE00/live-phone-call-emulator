'use strict';

/**
 * Intersection Intelligence Engine (AIRLINK v1.8; pasted as "v1.7").
 *
 * ORIGIN-INTERSECTION-01 as a permission-controlled logical
 * compartment registry:
 *  - Compartments are created only with explicit consent, each with a
 *    purpose and data schema, independently revocable, data
 *    collection disabled by default.
 *  - Translator adapters: JSON, XML, CSV, plain-text, application
 *    events — with working JSON/CSV/text conversions and profile-only
 *    XML/event adapters. Ten language-routing profiles.
 *  - Crypto-lingual provenance envelopes: SHA-256 content hash chain
 *    for tamper-evident provenance. Signing and encryption are
 *    explicitly UNCONFIGURED — no fabricated security guarantees.
 * external_actions_enabled=false.
 */
const crypto = require('node:crypto');

const ADAPTERS = Object.freeze([
  Object.freeze({ id: 'json', format: 'JSON', status: 'operational' }),
  Object.freeze({ id: 'xml', format: 'XML', status: 'profile_only' }),
  Object.freeze({ id: 'csv', format: 'CSV', status: 'operational' }),
  Object.freeze({ id: 'plain-text', format: 'Plain text', status: 'operational' }),
  Object.freeze({ id: 'app-event', format: 'Application event', status: 'profile_only' }),
]);

const LANGUAGES = Object.freeze([
  'en', 'es', 'fr', 'de', 'pt', 'it', 'nl', 'ja', 'ko', 'zh',
].map((code) => Object.freeze({ code, routing: 'profile_defined', translation_engine: 'UNCONFIGURED' })));

function translate(adapterId, input) {
  if (adapterId === 'json') return { adapter: 'json', output: JSON.stringify(input) };
  if (adapterId === 'plain-text') {
    const text = typeof input === 'string' ? input : JSON.stringify(input);
    return { adapter: 'plain-text', output: text };
  }
  if (adapterId === 'csv') {
    const rows = Array.isArray(input) ? input : [input];
    const keys = [...new Set(rows.flatMap((r) => Object.keys(r || {})))];
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    return { adapter: 'csv', output: [keys.join(','), ...rows.map((r) => keys.map((k) => esc(r[k])).join(','))].join('\n') };
  }
  const adapter = ADAPTERS.find((a) => a.id === adapterId);
  if (!adapter) throw new Error(`unknown adapter: ${adapterId}`);
  return { adapter: adapterId, status: 'profile_only', output: null, note: 'Adapter profile defined; conversion not operational.' };
}

function provenanceEnvelope(payload, previousHash = null) {
  const canonical = JSON.stringify(payload);
  const contentHash = crypto.createHash('sha256').update(canonical).digest('hex');
  const chainHash = crypto.createHash('sha256')
    .update(`${previousHash || 'GENESIS'}:${contentHash}`).digest('hex');
  return {
    envelope_version: 1,
    content_hash_sha256: contentHash,
    previous_hash: previousHash,
    chain_hash_sha256: chainHash,
    signing: 'UNCONFIGURED',
    encryption: 'UNCONFIGURED',
    note: 'Hash-chain provenance only; no signature or encryption guarantee.',
    timestamp_utc: new Date().toISOString(),
  };
}

function createIntersectionEngine() {
  const compartments = new Map();
  let lastChainHash = null;

  function createCompartment({ name, purpose, data_schema, consent } = {}) {
    if (consent !== true) {
      const err = new Error('consent_required: compartments require explicit consent authorization');
      err.code = 'consent_required';
      throw err;
    }
    if (!name || !purpose) throw new Error('name and purpose are required');
    const id = `CMP-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const compartment = {
      id,
      name: String(name).slice(0, 80),
      purpose: String(purpose).slice(0, 240),
      data_schema: data_schema && typeof data_schema === 'object' ? data_schema : {},
      consent_authorized: true,
      data_collection_enabled: false,
      status: 'active',
      created_at_utc: new Date().toISOString(),
      revoked_at_utc: null,
    };
    compartment.provenance = provenanceEnvelope(
      { id, name: compartment.name, purpose: compartment.purpose }, lastChainHash);
    lastChainHash = compartment.provenance.chain_hash_sha256;
    compartments.set(id, compartment);
    return compartment;
  }

  function revokeCompartment(id) {
    const compartment = compartments.get(id);
    if (!compartment) return null;
    compartment.status = 'revoked';
    compartment.data_collection_enabled = false;
    compartment.revoked_at_utc = new Date().toISOString();
    return compartment;
  }

  function snapshot() {
    return {
      engine: 'Intersection Intelligence Engine',
      origin_id: 'ORIGIN-INTERSECTION-01',
      state: 'SIMULATED_LOGICAL_COMPARTMENTS',
      external_actions_enabled: false,
      timestamp_utc: new Date().toISOString(),
      injunction_gate: 'DENY_BY_DEFAULT_CONSENT_REQUIRED',
      compartments: [...compartments.values()],
      translators: { adapters: ADAPTERS, languages: LANGUAGES, omni_lingual: 'integration_points_defined_engine_unconfigured' },
      crypto_lingual: {
        provenance: 'sha256_hash_chain',
        signing: 'UNCONFIGURED',
        encryption: 'UNCONFIGURED',
        note: 'No fabricated encryption or security guarantees.',
      },
      endpoints: {
        engine: 'GET /api/intersection-engine',
        create: 'POST /api/intersection-engine/compartments {name,purpose,data_schema,consent:true}',
        revoke: 'DELETE /api/intersection-engine/compartments/:id',
        translate: 'POST /api/intersection-engine/translate {adapter,input}',
      },
    };
  }

  return { createCompartment, revokeCompartment, snapshot, translate, compartments };
}

module.exports = { ADAPTERS, LANGUAGES, translate, provenanceEnvelope, createIntersectionEngine };
