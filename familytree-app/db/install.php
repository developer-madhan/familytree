<?php
// Creates the database and tables on this computer: php db/install.php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
$file = __DIR__ . '/../config/config.php';
if (!is_file($file)) {
    $text = file_get_contents(__DIR__ . '/../config/config.example.php');
    file_put_contents($file, str_replace('CHANGE-ME', bin2hex(random_bytes(32)), $text));
    echo "Made config/config.php with XAMPP's usual settings.\n";
}
$c = require $file;
try {
    $pdo = new PDO("mysql:host={$c['db_host']};charset=utf8mb4", $c['db_user'], $c['db_pass'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    $name = str_replace('`', '', $c['db_name']);
    $pdo->exec("CREATE DATABASE IF NOT EXISTS `$name` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
    $pdo->exec("USE `$name`");
    $sql = preg_replace('/^--.*$/m', '', file_get_contents(__DIR__ . '/schema.sql'));
    foreach (array_filter(array_map('trim', explode(';', $sql))) as $q) {
        $pdo->exec($q);
    }
    echo "Database $name is ready.\n";
} catch (PDOException $e) {
    fwrite(STDERR, "Could not set up the database: {$e->getMessage()}\nIs MySQL started in XAMPP? Check config/config.php.\n");
    exit(1);
}
