-- AIRLINK IONOS / MariaDB schema (v2.6)
-- Import in phpMyAdmin into Erik's IONOS database (select the
-- database first, then Import -> this file). Idempotent: safe to
-- re-run. Raw identifier values (phone, IMEI, EID, serial, IP,
-- MAC) are NEVER stored here: identifier classes + SHA-256 hashes
-- only. external_actions_enabled=false throughout.

SET NAMES utf8mb4;
SET time_zone = '+00:00';

CREATE TABLE IF NOT EXISTS airlink_daemons (
  tele_number   VARCHAR(16)  NOT NULL PRIMARY KEY,
  daemon_id     VARCHAR(32)  NOT NULL,
  pole_axis     VARCHAR(8)   NOT NULL,
  bearing_deg   INT          NOT NULL,
  polarity      VARCHAR(8)   NOT NULL,
  discovery_id  VARCHAR(16)  NULL,
  process_port  INT          NULL,
  state         VARCHAR(32)  NOT NULL DEFAULT 'SIMULATED',
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS airlink_nodes (
  node_id       VARCHAR(48)  NOT NULL PRIMARY KEY,
  kind          VARCHAR(16)  NOT NULL, -- human | hardware | wetware
  label         VARCHAR(128) NOT NULL,
  tele_number   VARCHAR(16)  NOT NULL,
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_nodes_daemon FOREIGN KEY (tele_number)
    REFERENCES airlink_daemons (tele_number)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS airlink_identifiers (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  node_id         VARCHAR(48)  NOT NULL,
  identifier_class VARCHAR(48) NOT NULL, -- bluetooth_mac, imei, eid, ...
  hashed_identity VARCHAR(80)  NULL,     -- ID-XXXXXXXX, never raw value
  mac_last_pair   VARCHAR(2)   NULL,
  env_var         VARCHAR(64)  NULL,
  created_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_node_class (node_id, identifier_class),
  CONSTRAINT fk_identifiers_node FOREIGN KEY (node_id)
    REFERENCES airlink_nodes (node_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS airlink_endpoints (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  node_id     VARCHAR(48)  NOT NULL,
  endpoint    VARCHAR(191) NOT NULL,
  created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_node_endpoint (node_id, endpoint),
  CONSTRAINT fk_endpoints_node FOREIGN KEY (node_id)
    REFERENCES airlink_nodes (node_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS airlink_communications (
  session_id    VARCHAR(32)  NOT NULL PRIMARY KEY,
  from_node     VARCHAR(48)  NOT NULL,
  tele_number   VARCHAR(16)  NOT NULL,
  payload       VARCHAR(500) NOT NULL,
  ack_status    VARCHAR(64)  NOT NULL,
  state         VARCHAR(32)  NOT NULL DEFAULT 'SIMULATED',
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_comms_node FOREIGN KEY (from_node)
    REFERENCES airlink_nodes (node_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS airlink_observations (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  discovery_id    VARCHAR(16)  NOT NULL,
  daemon_id       VARCHAR(32)  NOT NULL,
  rssi_dbm        INT          NULL,
  estimated_distance_ft DECIMAL(8,1) NULL,
  source          VARCHAR(32)  NOT NULL DEFAULT 'simulated',
  created_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_obs_discovery (discovery_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS airlink_compartments (
  compartment_id VARCHAR(32)  NOT NULL PRIMARY KEY,
  name           VARCHAR(80)  NOT NULL,
  purpose        VARCHAR(240) NOT NULL,
  consent_authorized TINYINT(1) NOT NULL DEFAULT 0,
  data_collection_enabled TINYINT(1) NOT NULL DEFAULT 0,
  status         VARCHAR(16)  NOT NULL DEFAULT 'active',
  chain_hash_sha256 CHAR(64)  NULL,
  created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  revoked_at     TIMESTAMP    NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS airlink_ledger (
  event_id    CHAR(36)     NOT NULL PRIMARY KEY,
  kind        VARCHAR(64)  NOT NULL,
  from_ref    VARCHAR(64)  NULL,
  to_ref      VARCHAR(64)  NULL,
  detail_json JSON         NULL,
  state       VARCHAR(32)  NOT NULL DEFAULT 'SIMULATED',
  created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_ledger_kind (kind, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Seed: daemons (four poles)
INSERT INTO airlink_daemons
  (tele_number, daemon_id, pole_axis, bearing_deg, polarity, discovery_id, process_port)
VALUES
  ('TEL-001','ZENITH-01','X',0,'+','AIRLINK-A',3101),
  ('TEL-002','SOLAR-02','X',180,'-','AIRLINK-B',3102),
  ('TEL-003','LUNA-03','Y',90,'+','AIRLINK-C',NULL),
  ('TEL-004','ECLIPSE-04','Y',270,'-','AIRLINK-D',NULL)
ON DUPLICATE KEY UPDATE daemon_id = VALUES(daemon_id);

-- Seed: human / hardware / wetware nodes
INSERT INTO airlink_nodes (node_id, kind, label, tele_number) VALUES
  ('HUMAN-SELF-4179','human','Erik Ivan Rivera / SELF-4179','TEL-001'),
  ('HW-RING-4179','hardware','R01L 4179 ring','TEL-001'),
  ('HW-WATCH-AIR4','hardware','iTOUCH Air 4 watch','TEL-002'),
  ('HW-PHONE','hardware','Android phone (T-Mobile 5G)','TEL-002'),
  ('WETWARE-STREAM','wetware','Physiological telemetry stream','TEL-001')
ON DUPLICATE KEY UPDATE label = VALUES(label);

-- Seed: identifier classes (hashed identity only, no raw values)
INSERT INTO airlink_identifiers (node_id, identifier_class, mac_last_pair, env_var) VALUES
  ('HUMAN-SELF-4179','wetware_telemetry',NULL,NULL),
  ('HW-RING-4179','bluetooth_mac','79','AIRLINK_HW_RING_MAC'),
  ('HW-WATCH-AIR4','bluetooth_mac','3D','AIRLINK_HW_WATCH_MAC'),
  ('HW-PHONE','bluetooth_mac',NULL,'AIRLINK_HW_PHONE_BT_MAC'),
  ('HW-PHONE','wifi_mac',NULL,'AIRLINK_HW_PHONE_WIFI_MAC'),
  ('HW-PHONE','imei',NULL,'AIRLINK_HW_PHONE_IMEI'),
  ('HW-PHONE','eid',NULL,'AIRLINK_HW_PHONE_EID'),
  ('HW-PHONE','serial_number',NULL,'AIRLINK_HW_PHONE_SERIAL'),
  ('HW-PHONE','phone_number',NULL,'AIRLINK_HW_PHONE_NUMBER'),
  ('HW-PHONE','ip_address',NULL,NULL),
  ('WETWARE-STREAM','heart_rate_bpm',NULL,NULL),
  ('WETWARE-STREAM','rmssd_ms',NULL,NULL),
  ('WETWARE-STREAM','stress_proxy',NULL,NULL)
ON DUPLICATE KEY UPDATE env_var = VALUES(env_var);

-- Seed: endpoints per node
INSERT INTO airlink_endpoints (node_id, endpoint) VALUES
  ('HUMAN-SELF-4179','/tele/TEL-001'),
  ('HUMAN-SELF-4179','GET /api/endpoint-map'),
  ('HW-RING-4179','GET /api/discovery/AIRLINK-A'),
  ('HW-WATCH-AIR4','GET /api/discovery/AIRLINK-B'),
  ('HW-PHONE','POST /api/device-telemetry'),
  ('HW-PHONE','POST /api/discovery/receiver/observations'),
  ('HW-PHONE','POST /api/endpoint-map/communicate'),
  ('WETWARE-STREAM','GET /api/energy')
ON DUPLICATE KEY UPDATE endpoint = VALUES(endpoint);
