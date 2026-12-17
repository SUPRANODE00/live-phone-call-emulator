<?php
declare(strict_types=1);
/**
 * AIRLINK IONOS API (v2.6) — MariaDB-backed mirror of the Node
 * relay's endpoint map, hardware spectrum, communications, and
 * ledger. SIMULATED; external_actions_enabled=false. Raw
 * identifier values are never accepted or stored: identifier
 * classes + hashed identity only.
 *
 * Routes (query ?route=...):
 *   GET  health
 *   GET  endpoint-map
 *   GET  hardware-spectrum
 *   POST communicate   {node, payload}   (X-Airlink-Token required)
 *   GET  ledger
 */
header('Content-Type: application/json; charset=utf-8');

function respond(int $status, array $body): void {
    http_response_code($status);
    echo json_encode($body, JSON_UNESCAPED_SLASHES);
    exit;
}

$configPath = dirname(__DIR__) . '/config.php';
if (!is_file($configPath)) {
    respond(503, ['error' => 'not_configured',
        'note' => 'Copy config.example.php to config.php on the server and fill in IONOS MariaDB values.']);
}
$config = require $configPath;

try {
    $pdo = new PDO(
        'mysql:host=' . $config['db_host'] . ';dbname=' . $config['db_name'] . ';charset=utf8mb4',
        $config['db_user'],
        $config['db_pass'],
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
         PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]
    );
} catch (PDOException $e) {
    respond(503, ['error' => 'database_unavailable']);
}

$route = $_GET['route'] ?? 'health';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($route === 'health') {
    respond(200, ['status' => 'ok', 'module' => 'AIRLINK IONOS API',
        'state' => 'SIMULATED', 'external_actions_enabled' => false,
        'timestamp_utc' => gmdate('c')]);
}

if ($route === 'endpoint-map' && $method === 'GET') {
    $nodes = $pdo->query(
        'SELECT n.node_id, n.kind, n.label, n.tele_number, d.daemon_id
         FROM airlink_nodes n JOIN airlink_daemons d USING (tele_number)
         ORDER BY n.kind, n.node_id')->fetchAll();
    foreach ($nodes as &$node) {
        $stmt = $pdo->prepare(
            'SELECT identifier_class, hashed_identity, mac_last_pair, env_var
             FROM airlink_identifiers WHERE node_id = ?');
        $stmt->execute([$node['node_id']]);
        $node['identifiers'] = $stmt->fetchAll();
        $stmt = $pdo->prepare(
            'SELECT endpoint FROM airlink_endpoints WHERE node_id = ?');
        $stmt->execute([$node['node_id']]);
        $node['endpoints'] = array_column($stmt->fetchAll(), 'endpoint');
    }
    respond(200, ['module' => 'Endpoint-Identifier Map',
        'spectrum' => ['human', 'hardware', 'wetware'],
        'state' => 'MAPPED_HASHED_IDENTITY',
        'external_actions_enabled' => false,
        'timestamp_utc' => gmdate('c'), 'nodes' => $nodes]);
}

if ($route === 'hardware-spectrum' && $method === 'GET') {
    $figures = $pdo->query(
        "SELECT node_id, label, tele_number FROM airlink_nodes
         WHERE kind = 'hardware' ORDER BY node_id")->fetchAll();
    respond(200, ['module' => 'Hardware Spectrum',
        'state' => 'HARDWARE_FIGURES_HASHED_IDENTITY',
        'external_actions_enabled' => false,
        'conversion_chain' => ['analog', 'micro', 'digital', 'protocol', 'daemon'],
        'figures' => $figures]);
}

if ($route === 'communicate' && $method === 'POST') {
    $token = $_SERVER['HTTP_X_AIRLINK_TOKEN'] ?? '';
    if (!hash_equals((string) $config['api_token'], $token)) {
        respond(401, ['error' => 'invalid_token']);
    }
    $input = json_decode(file_get_contents('php://input') ?: '{}', true) ?: [];
    foreach (['imei', 'eid', 'phone_number', 'mac', 'mac_address', 'serial'] as $forbidden) {
        if (array_key_exists($forbidden, $input)) {
            respond(400, ['error' => 'identifier_rejected', 'field' => $forbidden]);
        }
    }
    $stmt = $pdo->prepare(
        'SELECT node_id, kind, tele_number FROM airlink_nodes WHERE node_id = ?');
    $stmt->execute([$input['node'] ?? '']);
    $node = $stmt->fetch();
    if (!$node) {
        respond(400, ['error' => 'unknown_node']);
    }
    $sessionId = 'COM-' . strtoupper(bin2hex(random_bytes(4)));
    $payload = substr((string) ($input['payload'] ?? 'synthetic-signal-pulse'), 0, 500);
    $ack = 'queued_at_hosting_bridge';
    $pdo->prepare(
        'INSERT INTO airlink_communications
         (session_id, from_node, tele_number, payload, ack_status)
         VALUES (?, ?, ?, ?, ?)')
        ->execute([$sessionId, $node['node_id'], $node['tele_number'], $payload, $ack]);
    $pdo->prepare(
        'INSERT INTO airlink_ledger (event_id, kind, from_ref, to_ref, detail_json)
         VALUES (?, ?, ?, ?, ?)')
        ->execute([sprintf('%04x%04x-%04x-%04x-%04x-%04x%04x%04x',
            mt_rand(0, 0xffff), mt_rand(0, 0xffff), mt_rand(0, 0xffff),
            mt_rand(0, 0x0fff) | 0x4000, mt_rand(0, 0x3fff) | 0x8000,
            mt_rand(0, 0xffff), mt_rand(0, 0xffff), mt_rand(0, 0xffff)),
            'node_daemon_communication', $node['node_id'],
            $node['tele_number'], json_encode(['session_id' => $sessionId])]);
    respond(202, ['session_id' => $sessionId, 'from_node' => $node['node_id'],
        'kind' => $node['kind'], 'tele_number' => $node['tele_number'],
        'acknowledgment' => ['status' => $ack],
        'state' => 'SIMULATED', 'external_actions_enabled' => false,
        'timestamp_utc' => gmdate('c')]);
}

if ($route === 'ledger' && $method === 'GET') {
    $events = $pdo->query(
        'SELECT event_id, kind, from_ref, to_ref, state, created_at
         FROM airlink_ledger ORDER BY created_at DESC LIMIT 100')->fetchAll();
    respond(200, ['events' => $events, 'external_actions_enabled' => false]);
}

respond(404, ['error' => 'unknown_route', 'route' => $route]);
