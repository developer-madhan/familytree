<?php
declare(strict_types=1);

const SESSION_SECONDS = 90 * 86400;
const CODE_SECONDS = 600;
const MAX_BODY = 8 * 1024 * 1024;
const MAX_RECORD = 200 * 1024;
const TYPES = ['person', 'marriage', 'event', 'photo', 'friend'];
const ROLES = ['editor', 'viewer'];

ini_set('display_errors', '0');
set_exception_handler(static function (Throwable $e): void {
    error_log('[familytree] ' . $e->getMessage() . ' at ' . basename($e->getFile()) . ':' . $e->getLine());
    fail('Something went wrong on the server. Try again in a minute.', 500);
});

function respond(array $data, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    exit;
}

function fail(string $message, int $status = 400, string $code = 'error'): never
{
    respond(['error' => $message, 'code' => $code], $status);
}

function storage_dir(): string
{
    return getenv('FT_STORAGE') ?: __DIR__ . '/../storage';
}

function config(string $key): string
{
    static $c = null;
    if ($c === null) {
        $file = getenv('FT_CONFIG') ?: __DIR__ . '/../config/config.php';
        if (!is_file($file)) {
            fail('The site is not set up yet: config/config.php is missing.', 500);
        }
        $c = require $file;
    }
    return (string) ($c[$key] ?? '');
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo === null) {
        $dsn = config('dsn') ?: 'mysql:host=' . config('db_host') . ';dbname=' . config('db_name') . ';charset=utf8mb4';
        $pdo = new PDO($dsn, config('db_user'), config('db_pass'), [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
        if (str_starts_with($dsn, 'mysql')) {
            $pdo->exec("SET SESSION sql_mode = 'STRICT_ALL_TABLES,NO_ENGINE_SUBSTITUTION'");
        }
    }
    return $pdo;
}

function q(string $sql, array $args = []): PDOStatement
{
    $s = db()->prepare($sql);
    $s->execute($args);
    return $s;
}

/** Runs $fn in a transaction; fail() inside it also rolls back, because the script ends. */
function transaction(callable $fn): mixed
{
    db()->beginTransaction();
    try {
        $r = $fn();
        db()->commit();
        return $r;
    } catch (Throwable $e) {
        db()->rollBack();
        throw $e;
    }
}

function body(): array
{
    static $b = null;
    if ($b === null) {
        if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > MAX_BODY) {
            fail('That is too much to save at once.', 413);
        }
        $b = json_decode((string) file_get_contents('php://input', false, null, 0, MAX_BODY + 1), true);
        if (!is_array($b)) {
            fail('The request could not be read.');
        }
    }
    return $b;
}

function text(string $key, int $max): string
{
    $v = body()[$key] ?? '';
    $v = is_string($v) ? trim($v) : '';
    if (mb_strlen($v) > $max) {
        fail('That text is too long.');
    }
    return $v;
}

function email_from_body(): string
{
    $e = strtolower(text('email', 190));
    if (!filter_var($e, FILTER_VALIDATE_EMAIL)) {
        fail('Enter a full email address, such as name@gmail.com.');
    }
    return $e;
}

/** Counts this request and stops it when there were too many in the period. */
function limit(string $what, int $max, int $seconds): void
{
    $k = hash('sha256', $what);
    $now = time();
    q('DELETE FROM hits WHERE at < ?', [$now - 86400]);
    if ((int) q('SELECT COUNT(*) FROM hits WHERE k = ? AND at > ?', [$k, $now - $seconds])->fetchColumn() >= $max) {
        fail('Too many tries. Wait a while and try again.', 429);
    }
    q('INSERT INTO hits (k, at) VALUES (?, ?)', [$k, $now]);
}

function send_mail(string $to, string $subject, string $text): void
{
    if (config('mail_mode') !== 'mail') {
        file_put_contents(storage_dir() . '/mail.log', date('c') . "\nTo: $to\nSubject: $subject\n\n$text\n----\n", FILE_APPEND | LOCK_EX);
        return;
    }
    $from = config('mail_from');
    if (config('smtp_host') !== '') {
        smtp_mail($from, $to, $subject, $text);
        return;
    }
    $ok = mail($to, mb_encode_mimeheader($subject, 'UTF-8'), $text, [
        'From' => "Family Tree <$from>",
        'MIME-Version' => '1.0',
        'Content-Type' => 'text/plain; charset=UTF-8',
        'Content-Transfer-Encoding' => '8bit',
    ], "-f$from");
    if (!$ok) {
        error_log("[familytree] mail() refused a message");
        fail('The email could not be sent. Try again in a few minutes.', 502);
    }
}

/** Sends through a mail server with a login. Port 465 is encrypted from the start, any other port switches with STARTTLS. */
function smtp_mail(string $from, string $to, string $subject, string $text): void
{
    $stop = static function (string $message, string $detail): never {
        error_log('[familytree] smtp: ' . trim($detail));
        fail($message, 502, 'mail');
    };
    $host = config('smtp_host');
    $port = (int) (config('smtp_port') ?: 465);
    $tls = stream_context_create(['ssl' => ['peer_name' => $host, 'verify_peer' => true, 'verify_peer_name' => true]]);
    $s = @stream_socket_client(($port === 465 ? 'ssl' : 'tcp') . "://$host:$port", $no, $why, 15, STREAM_CLIENT_CONNECT, $tls);
    if (!$s) {
        $stop('The mail server could not be reached. Check smtp_host and smtp_port in config.php.', "connect $no $why " . (error_get_last()['message'] ?? ''));
    }
    stream_set_timeout($s, 15);
    /** Sends a line and returns the answer. Stops when the answer does not start with the number expected. */
    $say = static function (?string $line, string $want, string $message) use ($s, $stop): string {
        if ($line !== null) {
            fwrite($s, $line . "\r\n");
        }
        $answer = '';
        do {
            $part = fgets($s, 2048);
            $answer .= $part;
        } while ($part !== false && ($part[3] ?? '') === '-');
        if (!str_starts_with((string) $part, $want)) {
            $stop($message, $answer === '' ? 'no answer' : $answer);
        }
        return $answer;
    };
    $odd = 'The mail server gave an unexpected answer. Try again in a few minutes.';
    $me = 'EHLO ' . (parse_url(config('site_url'), PHP_URL_HOST) ?: 'localhost');
    $say(null, '220', $odd);
    $say($me, '250', $odd);
    if ($port !== 465) {
        $say('STARTTLS', '220', 'The mail server does not offer a secure connection on this port. Use port 465 in config.php.');
        if (!@stream_socket_enable_crypto($s, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) {
            $stop('The secure connection to the mail server failed. Check smtp_host in config.php.', error_get_last()['message'] ?? 'starttls');
        }
        $say($me, '250', $odd);
    }
    $refused = 'The mail server refused the login. Check smtp_user and smtp_pass in config.php.';
    $say('AUTH LOGIN', '334', $refused);
    $say(base64_encode(config('smtp_user')), '334', $refused);
    $say(base64_encode(config('smtp_pass')), '235', $refused);
    $say("MAIL FROM:<$from>", '250', 'The mail server refused the sender address. Check mail_from in config.php.');
    $say("RCPT TO:<$to>", '25', 'The mail server does not accept this email address.');
    $say('DATA', '354', $odd);
    $say(implode("\r\n", [
        'Date: ' . date('r'),
        "From: Family Tree <$from>",
        "To: <$to>",
        'Subject: ' . mb_encode_mimeheader($subject, 'UTF-8'),
        'Message-ID: <' . bin2hex(random_bytes(16)) . strrchr($from, '@') . '>',
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: base64',
        '',
        rtrim(chunk_split(base64_encode($text))),
        '.',
    ]), '250', 'The mail server did not accept the message. Try again in a few minutes.');
    fwrite($s, "QUIT\r\n");
    fclose($s);
}

function cookie_name(): string
{
    return is_https() ? '__Host-ft' : 'ft';
}

function is_https(): bool
{
    return ($_SERVER['HTTPS'] ?? '') !== '' && $_SERVER['HTTPS'] !== 'off';
}

function set_session_cookie(string $value, int $expires): void
{
    setcookie(cookie_name(), $value, ['expires' => $expires, 'path' => '/', 'secure' => is_https(), 'httponly' => true, 'samesite' => 'Lax']);
}

function session_hash(): string
{
    return hash('sha256', (string) ($_COOKIE[cookie_name()] ?? ''));
}

function current_email(): string
{
    $e = q('SELECT email FROM sessions WHERE token_hash = ? AND expires_at > ?', [session_hash(), time()])->fetchColumn();
    if ($e === false) {
        fail('Please log in.', 401, 'login');
    }
    return $e;
}

/** The person's place in a family, or a stop when they may not do this. */
function membership(string $family, string $email, string $need = 'viewer'): array
{
    $m = q('SELECT f.id, f.name, f.rev, m.role, m.me_person AS me FROM members m JOIN families f ON f.id = m.family_id WHERE m.family_id = ? AND m.email = ?', [$family, $email])->fetch();
    if (!$m) {
        fail('You do not have access to this family.', 403, 'no-access');
    }
    $rank = ['viewer' => 0, 'editor' => 1, 'owner' => 2];
    if ($rank[$m['role']] < $rank[$need]) {
        fail($need === 'owner' ? 'Only the owner of this family can do that.' : 'You can view this family but not change it. Ask the owner to let you edit.', 403, 'role');
    }
    $m['rev'] = (int) $m['rev'];
    return $m;
}

function valid_id(mixed $v): bool
{
    return is_string($v) && preg_match('/^[A-Za-z0-9_-]{1,40}$/D', $v) === 1;
}

function photo_path(string $family, string $id): string
{
    if (!preg_match('/^[a-f0-9]{32}$/D', $family) || !valid_id($id)) {
        fail('Photo not found.', 404);
    }
    return storage_dir() . "/photos/$family/$id.jpg";
}
