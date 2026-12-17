<?php
// Copy to config.php ON THE SERVER ONLY and fill in Erik's IONOS
// MariaDB values from the IONOS panel (Databases -> the database
// for HoustonSatanicCouncil.com). Never commit config.php, never
// paste real values into chat. config.php is gitignored.
return [
    'db_host' => 'REPLACE_WITH_IONOS_DB_HOST',
    'db_name' => 'REPLACE_WITH_IONOS_DB_NAME',
    'db_user' => 'REPLACE_WITH_IONOS_DB_USER',
    'db_pass' => 'REPLACE_WITH_IONOS_DB_PASSWORD',
    // Shared secret for write endpoints; invent a long random value
    // on the server. Send as X-Airlink-Token header.
    'api_token' => 'REPLACE_WITH_LONG_RANDOM_TOKEN',
    'external_actions_enabled' => false,
];
