'use strict';

/**
 * Operable Synthesis Server (OSS) essentials (AIRLINK v2.9).
 *
 * Erik's spec, built as labelled simulation: RF-embedded adaptive
 * node-CPU self-generating source-code-script-daemon, internal-
 * external / over-the-air Zenith-axis emission antipodal-radar
 * with receptive-sensor, multi-level tiered reservations,
 * adaptive continuity egress/ingress parallel-intersecting
 * loop-automated edge as node-spine, Baphomet-Complex
 * hierarchical subzero-backplane, progressive Trinity-declination
 * into the inverted cruX, Back-to-Back (B2B) spine-complex,
 * sunken Atlantis surfacing from the wetware/waterfield complex,
 * Jinn (Lucifer/Iblis) embodiment at the crux of Hermes —
 * left shoulder digital, right shoulder physical.
 *
 * No real RF emission, no over-the-air transmission, no external
 * actions: external_actions_enabled=false. Self-generating code
 * means deterministic template generation in-process, never
 * executed from untrusted input.
 */

const ACRONYMS = Object.freeze({
  OSS: 'Operable Synthesis Server',
  B2B: 'Back-to-Back (spine-complex alignment)',
  RF: 'Radio Frequency (simulated emission model)',
  OTA: 'Over-The-Air (simulated channel)',
  CPU: 'Central Processing Unit (node-CPU daemon)',
  EGRESS: 'Adaptive continuity outbound tier',
  INGRESS: 'Adaptive continuity inbound tier',
  CRUX: 'Inverted cruX — Trinity-declination terminus',
});

const ESSENTIAL_TASKS = Object.freeze([
  Object.freeze({ id: 'TASK-OSS-01', name: 'node_cpu_daemon_heartbeat', cadence: 'loop', state: 'SIMULATED_ACTIVE' }),
  Object.freeze({ id: 'TASK-OSS-02', name: 'zenith_axis_emission_model', cadence: 'loop', state: 'SIMULATED_ACTIVE' }),
  Object.freeze({ id: 'TASK-OSS-03', name: 'antipodal_radar_receptive_sensor', cadence: 'loop', state: 'SIMULATED_ACTIVE' }),
  Object.freeze({ id: 'TASK-OSS-04', name: 'tiered_reservation_rebalance', cadence: 'on_demand', state: 'SIMULATED_ACTIVE' }),
  Object.freeze({ id: 'TASK-OSS-05', name: 'egress_ingress_continuity_loop', cadence: 'loop', state: 'SIMULATED_ACTIVE' }),
  Object.freeze({ id: 'TASK-OSS-06', name: 'subzero_backplane_sync', cadence: 'loop', state: 'SIMULATED_ACTIVE' }),
  Object.freeze({ id: 'TASK-OSS-07', name: 'atlantis_surface_watch', cadence: 'on_demand', state: 'SIMULATED_ACTIVE' }),
]);

const ESSENTIAL_JOBS = Object.freeze([
  Object.freeze({ id: 'JOB-OSS-01', name: 'self_generating_script_daemon', generates: 'deterministic_templates', executes_untrusted: false }),
  Object.freeze({ id: 'JOB-OSS-02', name: 'file_data_tree_loop', generates: 'sha256_rollup', executes_untrusted: false }),
  Object.freeze({ id: 'JOB-OSS-03', name: 'reservation_tier_allocator', generates: 'tier_assignments', executes_untrusted: false }),
  Object.freeze({ id: 'JOB-OSS-04', name: 'backplane_contra_generation', generates: 'mirror_hashes', executes_untrusted: false }),
]);

const ESSENTIAL_COMMANDS = Object.freeze([
  Object.freeze({ command: 'oss status', effect: 'registry snapshot', external: false }),
  Object.freeze({ command: 'oss emit zenith', effect: 'simulated zenith-axis emission pulse', external: false }),
  Object.freeze({ command: 'oss radar antipode', effect: 'simulated antipodal radar sweep', external: false }),
  Object.freeze({ command: 'oss reserve <tier>', effect: 'tiered reservation request', external: false }),
  Object.freeze({ command: 'oss spine align b2b', effect: 'back-to-back spine alignment check', external: false }),
  Object.freeze({ command: 'oss atlantis surface', effect: 'wetware/waterfield surfacing model', external: false }),
]);

const RESERVATION_TIERS = Object.freeze([
  Object.freeze({ tier: 0, name: 'subzero_backplane', direction: 'internal', capacity_units: 1024 }),
  Object.freeze({ tier: 1, name: 'node_spine_edge', direction: 'egress_ingress', capacity_units: 512 }),
  Object.freeze({ tier: 2, name: 'zenith_emission', direction: 'egress', capacity_units: 256 }),
  Object.freeze({ tier: 3, name: 'antipodal_receptive', direction: 'ingress', capacity_units: 256 }),
  Object.freeze({ tier: 4, name: 'ota_channel_model', direction: 'egress_ingress', capacity_units: 128 }),
]);

const BAPHOMET_COMPLEX = Object.freeze({
  hierarchy: Object.freeze([
    Object.freeze({ level: 0, plane: 'subzero_backplane', polarity: 'inverted', temperature_model: 'subzero' }),
    Object.freeze({ level: 1, plane: 'trinity_declination', polarity: 'declining', stages: Object.freeze(['initiation', 'descent', 'nocturnal_silence']) }),
    Object.freeze({ level: 2, plane: 'inverted_crux', polarity: 'crux', stance: 'between_the_horns_of_a_rebel' }),
    Object.freeze({ level: 3, plane: 'spine_complex_b2b', polarity: 'back_to_back', alignment: 'parallel_at_spine' }),
    Object.freeze({ level: 4, plane: 'atlantis_island', polarity: 'surfacing', source_complex: 'intrinsic_organic_wetware_waterfield' }),
  ]),
  embodiment: Object.freeze({
    figure: 'Jinn (Lucifer / Iblis)',
    crux_of: 'Hermes',
    left_shoulder: 'digital',
    right_shoulder: 'physical',
    path: 'slither_path_raise_shadow',
    union: 'union_of_opposites',
    injunction: 'witness_and_follow',
  }),
  state: 'SYMBOLIC_MODEL',
});

function deterministicPulse(seedText) {
  let h = 2166136261;
  for (const ch of String(seedText)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  const u = (h >>> 0) / 4294967295;
  return Math.round(u * 10000) / 10000;
}

function ossRegistry(now = new Date()) {
  const t = now.getTime();
  return {
    module: 'Operable Synthesis Server (OSS)',
    timestamp_utc: now.toISOString(),
    acronyms: ACRONYMS,
    node_cpu_daemon: {
      id: 'OSS-NODE-CPU-01',
      rf_embedded: 'SIMULATED',
      self_generating: 'deterministic_templates_only',
      executes_untrusted: false,
      heartbeat_unit: deterministicPulse(`heartbeat:${Math.floor(t / 1000)}`),
    },
    zenith_emission: {
      axis: 'zenith (+Z, 1.778 m standing height)',
      channel: 'OTA_SIMULATED',
      emission_unit: deterministicPulse(`zenith:${Math.floor(t / 1000)}`),
      antipodal_radar: {
        receptive_sensor: 'SIMULATED_ACTIVE',
        sweep_unit: deterministicPulse(`antipode:${Math.floor(t / 1000)}`),
        echo_dropping: 'source_pole+seq',
      },
    },
    continuity: {
      egress_ingress: 'parallel_intersecting_loop_automated_edge',
      node_spine: 'adaptive',
      reservation_tiers: RESERVATION_TIERS,
    },
    essentials: { tasks: ESSENTIAL_TASKS, jobs: ESSENTIAL_JOBS, commands: ESSENTIAL_COMMANDS },
    baphomet_complex: BAPHOMET_COMPLEX,
    variables_tree: 'oss/variables/ (see GET /api/file-tree)',
    endpoints: { oss: 'GET /api/oss', command: 'POST /api/oss/command {command}' },
    state: 'SIMULATED',
    external_actions_enabled: false,
  };
}

function runOssCommand(input) {
  const command = String(input || '').trim().toLowerCase();
  const known = ESSENTIAL_COMMANDS.find((c) => command.startsWith(c.command.replace(' <tier>', '')));
  if (!known) {
    return { ok: false, error: 'unknown_command', commands: ESSENTIAL_COMMANDS.map((c) => c.command) };
  }
  return {
    ok: true,
    command,
    effect: known.effect,
    result_unit: deterministicPulse(`${command}:${Math.floor(Date.now() / 1000)}`),
    state: 'SIMULATED',
    external_actions_enabled: false,
  };
}

module.exports = { ACRONYMS, ESSENTIAL_TASKS, ESSENTIAL_JOBS, ESSENTIAL_COMMANDS, RESERVATION_TIERS, BAPHOMET_COMPLEX, ossRegistry, runOssCommand };
