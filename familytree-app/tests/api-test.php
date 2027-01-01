<?php
// php tests/api-test.php   Uses its own temporary database (familytree_test) and its own web server.
// FT_TEST_DSN=sqlite:/tmp/x.db runs the same checks without MySQL.
declare(strict_types=1);
$root = dirname(__DIR__);
$tmp = sys_get_temp_dir() . '/ft-test-' . getmypid();
mkdir($tmp);
$c = is_file("$root/config/config.php") ? require "$root/config/config.php" : ['db_host' => '127.0.0.1', 'db_user' => 'root', 'db_pass' => ''];
$c['db_user'] = getenv('FT_TEST_USER') ?: $c['db_user'];
$sqlite = getenv('FT_TEST_DSN') ?: '';
$sql = preg_replace('/^--.*$/m', '', file_get_contents("$root/db/schema.sql"));
if ($sqlite) {
    $sql = preg_replace(['/SET NAMES.*?;/', '/ENGINE=.*?;/', '/,\s*KEY [^\n]*\)(?=,?\n)/', '/CHARACTER SET ascii COLLATE ascii_bin/'], ['', ';', '', ''], $sql);
    $pdo = new PDO($sqlite);
} else {
    $pdo = new PDO("mysql:host={$c['db_host']};charset=utf8mb4", $c['db_user'], $c['db_pass']);
    $pdo->exec('DROP DATABASE IF EXISTS familytree_test');
    $pdo->exec('CREATE DATABASE familytree_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
    $pdo->exec('USE familytree_test');
}
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
foreach (array_filter(array_map('trim', explode(';', $sql))) as $s) {
    $pdo->exec($s);
}
$conf = ['dsn' => $sqlite, 'db_name' => 'familytree_test', 'app_key' => 'test', 'mail_mode' => 'log', 'mail_from' => 'a@b.c', 'site_url' => 'http://x'] + $c;
file_put_contents("$tmp/config.php", '<?php return ' . var_export($conf, true) . ';');
$port = 18000 + getmypid() % 2000;
$srv = proc_open([PHP_BINARY, '-S', "127.0.0.1:$port", '-t', $root], [1 => ['file', "$tmp/out", 'w'], 2 => ['file', "$tmp/err", 'w']], $pipes, $root, ['FT_CONFIG' => "$tmp/config.php", 'FT_STORAGE' => $tmp] + getenv());
for ($i = 0; $i < 50 && !@fsockopen('127.0.0.1', $port); $i++) {
    usleep(100000);
}
$fails = 0;
$n = 0;
function check(string $what, bool $ok, mixed $got = null): void
{
    global $fails, $n;
    $n++;
    if (!$ok) {
        $fails++;
        echo "FAIL $what " . json_encode($got) . "\n";
    }
}
$jars = [];
function call(string $who, string $method, string $r, ?array $body = null, bool $header = true): array
{
    global $port, $jars;
    $h = "Content-Type: application/json\r\n" . ($header ? "X-Family-Tree: 1\r\n" : '') . (isset($jars[$who]) ? "Cookie: ft={$jars[$who]}\r\n" : '');
    $t = file_get_contents("http://127.0.0.1:$port/api/index.php?r=$r", false, stream_context_create(['http' => ['method' => $method, 'header' => $h, 'content' => $body === null ? '' : json_encode($body), 'ignore_errors' => true]]));
    foreach ($http_response_header as $line) {
        if (preg_match('/^Set-Cookie: ft=([^;]*)/i', $line, $m)) {
            $jars[$who] = $m[1];
        }
    }
    return [(int) explode(' ', $http_response_header[0])[1], json_decode($t, true), $t];
}
function code_for(string $email): string
{
    global $tmp;
    preg_match_all('/To: ' . preg_quote(strtolower($email), '/') . '\nSubject: (\d{6})/', file_get_contents("$tmp/mail.log"), $m);
    return end($m[1]);
}
function login(string $who, string $email): array
{
    call($who, 'POST', 'code', ['email' => $email]);
    return call($who, 'POST', 'login', ['email' => $email, 'code' => code_for($email)]);
}

check('health', call('x', 'GET', 'health')[0] === 200, call('x', 'GET', 'health'));
check('no login', call('x', 'GET', 'me')[0] === 401);
check('bad email', call('x', 'POST', 'code', ['email' => "a@b.c\nBcc: x@y.z"])[0] === 400);
check('header needed', call('x', 'POST', 'code', ['email' => 'a@b.com'], false)[0] === 403);
check('owner login', login('o', 'Owner@Example.com')[0] === 200);
check('email is lower case', call('o', 'GET', 'me')[1]['email'] === 'owner@example.com');
check('code used once', call('x', 'POST', 'login', ['email' => 'owner@example.com', 'code' => code_for('owner@example.com')])[0] === 400);

call('g', 'POST', 'code', ['email' => 'guess@example.com']);
$good = code_for('guess@example.com');
$bad = $good === '000000' ? '111111' : '000000';
for ($i = 0; $i < 5; $i++) {
    check('wrong code', call('g', 'POST', 'login', ['email' => 'guess@example.com', 'code' => $bad])[0] === 400);
}
check('locked after 5', call('g', 'POST', 'login', ['email' => 'guess@example.com', 'code' => $good])[1]['code'] === 'expired');
for ($i = 0; $i < 4; $i++) {
    call('g', 'POST', 'code', ['email' => 'guess@example.com']);
}
check('mail limit', call('g', 'POST', 'code', ['email' => 'guess@example.com'])[0] === 429);

$f = call('o', 'POST', 'family.create', ['name' => 'எங்கள் குடும்பம்'])[1]['id'];
$save = static fn (string $who, array $ch): array => call($who, 'POST', 'save', ['family' => $f, 'changes' => $ch]);
$p = static fn (string $id, int $base, ?array $d): array => ['id' => $id, 'type' => 'person', 'base' => $base, 'data' => $d];
$r = $save('o', [$p('p1', 0, ['name' => 'அப்பா 👨']), $p('p2', 0, ['name' => 'B'])]);
check('save', $r[0] === 200 && $r[1]['rev'] === 1, $r);
$g = call('o', 'GET', "family&id=$f");
check('tamil kept', $g[1]['records'][0]['data']['name'] === 'அப்பா 👨' && $g[1]['family']['name'] === 'எங்கள் குடும்பம்', $g);
check('same', (call('o', 'GET', "family&id=$f&since=1")[1]['same'] ?? false) === true);
$r = $save('o', [$p('p1', 1, ['name' => 'new']), $p('p2', 0, ['name' => 'stale'])]);
check('conflict', $r[0] === 409, $r);
$g = call('o', 'GET', "family&id=$f")[1];
check('conflict changes nothing', $g['family']['rev'] === 1 && $g['records'][0]['data']['name'] === 'அப்பா 👨', $g);
check('delete', $save('o', [$p('p2', 1, null)])[0] === 200 && count(call('o', 'GET', "family&id=$f")[1]['records']) === 1);
check('undo delete', $save('o', [$p('p2', 0, ['name' => 'B'])])[0] === 200);
check('friend', $save('o', [['id' => 'fr1', 'type' => 'friend', 'base' => 0, 'data' => ['name' => 'C']]])[0] === 200 && $save('o', [['id' => 'fr1', 'type' => 'friend', 'base' => call('o', 'GET', "family&id=$f")[1]['family']['rev'], 'data' => null]])[0] === 200);
check('bad id', $save('o', [$p('../x', 0, ['a' => 1])])[0] === 400);
check('too large', $save('o', [$p('big', 0, ['a' => str_repeat('x', 210000)])])[0] === 400);

login('s', 'stranger@example.com');
check('stranger blocked', call('s', 'GET', "family&id=$f")[0] === 403 && $save('s', [$p('z', 0, ['a' => 1])])[0] === 403 && call('s', 'GET', "members&family=$f")[0] === 403);
check('invite', call('o', 'POST', 'member.add', ['family' => $f, 'email' => 'v@example.com', 'role' => 'viewer'])[0] === 200);
check('no owner role', call('o', 'POST', 'member.add', ['family' => $f, 'email' => 'w@example.com', 'role' => 'owner'])[0] === 400);
login('v', 'v@example.com');
check('viewer sees', count(call('v', 'GET', 'me')[1]['families']) === 1 && call('v', 'GET', "family&id=$f")[0] === 200);
check('viewer cannot save', $save('v', [$p('z', 0, ['a' => 1])])[0] === 403);
check('viewer cannot invite', call('v', 'POST', 'member.add', ['family' => $f, 'email' => 'q@example.com', 'role' => 'editor'])[0] === 403);
check('own me', call('v', 'POST', 'me.set', ['family' => $f, 'person' => 'p2'])[0] === 200 && call('v', 'GET', "family&id=$f")[1]['family']['me'] === 'p2' && call('o', 'GET', "family&id=$f")[1]['family']['me'] === '');
call('o', 'POST', 'member.role', ['family' => $f, 'email' => 'v@example.com', 'role' => 'editor']);
check('now editor', $save('v', [$p('z', 0, ['a' => 1])])[0] === 200);
call('v', 'POST', 'member.remove', ['family' => $f, 'email' => 'owner@example.com']);
call('o', 'POST', 'member.remove', ['family' => $f, 'email' => 'owner@example.com']);
$members = call('o', 'GET', "members&family=$f")[1]['members'];
check('owner stays', count($members) === 2, $members);

$jpg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';
check('photo', call('v', 'POST', 'photo.upload', ['family' => $f, 'id' => 'f1', 'image' => $jpg])[0] === 200);
check('photo is a picture', call('v', 'POST', 'photo.upload', ['family' => $f, 'id' => 'f2', 'image' => 'data:image/jpeg;base64,' . base64_encode('<?php echo 1;')])[0] === 400);
check('photo path', call('v', 'POST', 'photo.upload', ['family' => $f, 'id' => '../../x', 'image' => $jpg])[0] === 404);
check('photo read', str_starts_with(call('o', 'GET', "photo&family=$f&id=f1")[2], "\xFF\xD8") && call('s', 'GET', "photo&family=$f&id=f1")[0] === 403 && call('x', 'GET', "photo&family=$f&id=f1")[0] === 401);

call('o', 'POST', 'member.remove', ['family' => $f, 'email' => 'v@example.com']);
check('removed at once', call('v', 'GET', "family&id=$f")[0] === 403);
$old = $jars['o'];
call('o', 'POST', 'logout');
$jars['o'] = $old;
check('logout ends session', call('o', 'GET', 'me')[0] === 401);

proc_terminate($srv);
if (!$sqlite) {
    $pdo->exec('DROP DATABASE familytree_test');
}
if ($fails) {
    echo file_get_contents("$tmp/err");
}
foreach (array_merge(glob("$tmp/photos/*/*") ?: [], glob("$tmp/photos/*") ?: [], ["$tmp/photos"], glob("$tmp/*") ?: []) as $x) {
    is_dir($x) ? @rmdir($x) : @unlink($x);
}
@rmdir($tmp);
echo ($n - $fails) . " of $n checks passed\n";
exit($fails ? 1 : 0);
