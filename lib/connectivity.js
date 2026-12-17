'use strict';

/**
 * Connectivity Registry (AIRLINK v2.7).
 *
 * Erik directed: integrate to empower connectivity, switch
 * "false" to "true". Done where it is TRUE, held where flipping
 * would be a false claim or remove a protection Erik authored:
 *
 * TRUE (real, verified): GitHub repo + Pages live, pinned,
 * Release v2.2.0, Discussions, local relay/daemons, dashboard,
 * endpoint-map communication, IONOS scheme packaged.
 * FALSE (held, with reason): external_actions_enabled (Erik's
 * standing design), rf_transmission / physical_antenna_access /
 * emf / real_energy_harvesting (simulated, no hardware path),
 * identifiers_collected (privacy), data_collection_enabled
 * (consent default), consent_authorized / origin_created
 * (DENY_BY_DEFAULT gate), IONOS deployed (pending Erik's deploy;
 * database reachable via website/presence only, no external
 * direct connection per IONOS).
 */
const CONNECTIVITY = Object.freeze([
  Object.freeze({ link: 'github_repository', enabled: true, state: 'live_public' }),
  Object.freeze({ link: 'github_pages', enabled: true, state: 'live_verified_200' }),
  Object.freeze({ link: 'github_pinned_main', enabled: true, state: 'pinned_first' }),
  Object.freeze({ link: 'github_release', enabled: true, state: 'v2.2.0_latest' }),
  Object.freeze({ link: 'github_discussions', enabled: true, state: 'announcement_posted' }),
  Object.freeze({ link: 'local_relay_bridge', enabled: true, state: 'loopback_3000' }),
  Object.freeze({ link: 'daemon_processes', enabled: true, state: 'loopback_3101_3102' }),
  Object.freeze({ link: 'node_daemon_communication', enabled: true, state: 'delivered_verified' }),
  Object.freeze({ link: 'dashboard_panels', enabled: true, state: 'live' }),
  Object.freeze({ link: 'architecture_3d_map', enabled: true, state: 'live' }),
  Object.freeze({ link: 'ionos_scheme_packaged', enabled: true, state: 'sql_php_runbook_ready' }),
  Object.freeze({ link: 'ionos_deployed', enabled: false, state: 'pending_erik_deploy', reason: 'database reachable via website/presence only; deploy helper run by Erik' }),
  Object.freeze({ link: 'android_companion_apk', enabled: false, state: 'pending_device_build', reason: 'no Android SDK in workspace; Erik builds in Android Studio' }),
  Object.freeze({ link: 'physical_ble', enabled: false, state: 'pending_device_test', reason: 'opt-in permission + START on device' }),
  Object.freeze({ link: 'external_actions_enabled', enabled: false, state: 'held_by_design', reason: "Erik's standing boundary; explicit approval per action" }),
  Object.freeze({ link: 'rf_transmission', enabled: false, state: 'simulated_only', reason: 'no RF hardware path; authorized hardware + compliant power required' }),
  Object.freeze({ link: 'physical_antenna_access', enabled: false, state: 'simulated_only', reason: 'permitted APIs report metadata only' }),
  Object.freeze({ link: 'emf_generated_or_measured', enabled: false, state: 'symbolic_model', reason: 'no EMF generation/measurement' }),
  Object.freeze({ link: 'real_energy_harvesting', enabled: false, state: 'symbolic_model', reason: 'simulated retention/amplification units' }),
  Object.freeze({ link: 'identifiers_collected', enabled: false, state: 'privacy_held', reason: 'raw identifiers never collected/stored/published' }),
  Object.freeze({ link: 'data_collection_enabled', enabled: false, state: 'consent_default_off', reason: 'compartments collect only with explicit consent' }),
  Object.freeze({ link: 'origin_created', enabled: false, state: 'deny_by_default', reason: 'intersection origin requires consent-authorized compartment' }),
]);

function connectivity() {
  return {
    module: 'Connectivity Registry',
    timestamp_utc: new Date().toISOString(),
    summary: {
      true: CONNECTIVITY.filter((c) => c.enabled).length,
      false_held: CONNECTIVITY.filter((c) => !c.enabled).length,
    },
    links: CONNECTIVITY,
    endpoints: { connectivity: 'GET /api/connectivity' },
  };
}

module.exports = { CONNECTIVITY, connectivity };
