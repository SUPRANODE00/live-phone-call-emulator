# Connectivity — AIRLINK v2.7

Erik directed integration to empower connectivity across the
repository ecosystem, switching "false" to "true". This registry
does that **where it is true**, and holds false where flipping
would be a false claim or remove a protection Erik authored
(consent gates, privacy, simulated labelling,
`external_actions_enabled=false`).

Live registry: `GET /api/connectivity` (12 true / 10 held with
reasons at v2.8; IONOS deployed live 2026-12-17 at
https://airlink.houstonsataniccouncil.com/api/?route=health).

## IONOS database connection (website/presence only)

IONOS states the database is reachable **only via the
website/presence** — no direct external connection (no local
ODBC/MySQL client from outside). That is why the schema import
route is phpMyAdmin or the webspace itself, and why the PHP API
under `ionos/public_html/airlink/` is the integration point.

Connection code runs on the webspace with values from the
server-only `config.php` (never committed). MySQLi form, as
IONOS presents it, with placeholders:

```php
<?php
  $host_name = '<db host from IONOS panel>';
  $database  = '<database name>';
  $user_name = '<database user>';
  $password  = '<Enter your password here.>';

  $link = new mysqli($host_name, $user_name, $password, $database);
  if ($link->connect_error) {
    die('<p>Failed to connect to MySQL: ' . $link->connect_error . '</p>');
  }
  echo '<p>Connection to MySQL server successfully established.</p>';
?>
```

The shipped API uses the PDO equivalent with prepared statements
(`ionos/public_html/airlink/api/index.php`). Real host/user/db
values live only in Erik's private deploy helper and server
config — not in this public repository.

## Repository ecosystem review (2026-12-17)

Connectivity across Erik's SUPRANODE00 ecosystem, from verified
state: live-phone-call-emulator (pinned main, Pages, Release,
Discussions — all true); DS Daemon Radar and transcript toolkit
Pages live; Contra Spiral Union, DICOM academy, AXIS-10/11,
Ophidian, signal-server-engine, Module 4, BLE Corona, Statement
Dialects live; D3M13N-CAPSULECRAFT and houston-3d-maps Pages
pending Erik's Settings flip (false until then, honestly);
HoustonSatanicCouncil.com homepage live, AXIS-09/AIRLINK IONOS
endpoints pending deploy. Blanket false→true across repositories
was **not** applied: those flags encode consent, privacy, and
simulated-vs-live honesty in Erik's own designs.

Legacy note: the old MySQL extension (`mysql_connect`) works only
up to PHP 5.6 and was removed in PHP 7.0 — MySQLi or PDO is
required. This project uses PDO; do not use `mysql_*` functions.

PDO form (the shipped API's method), same placeholder:

```php
<?php
  $host_name = '<db host from IONOS panel>';
  $database  = '<database name>';
  $user_name = '<database user>';
  $password  = '<Enter your password here.>';
  $dbh = null;
  try {
    $dbh = new PDO("mysql:host=$host_name; dbname=$database;", $user_name, $password);
  } catch (PDOException $e) {
    echo "Error!:" . $e->getMessage() . "<br/>";
    die();
  }
?>
```
