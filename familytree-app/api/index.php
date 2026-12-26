<?php
// The whole API: api/index.php?r=<name>
declare(strict_types=1);
require __DIR__ . '/lib.php';

$route = is_string($_GET['r'] ?? null) ? $_GET['r'] : '';
$get = [
    'health' => static function (): never {
        q('SELECT 1 FROM families LIMIT 1');
        respond(['ok' => true]);
    },

    'me' => static function (): never {
        $email = current_email();
        $families = q('SELECT f.id, f.name, m.role FROM members m JOIN families f ON f.id = m.family_id WHERE m.email = ? ORDER BY f.created_at', [$email])->fetchAll();
        respond(['email' => $email, 'families' => $families]);
    },

    'family' => static function (): never {
        $m = membership((string) ($_GET['id'] ?? ''), current_email());
        if (isset($_GET['since']) && (int) $_GET['since'] === $m['rev']) {
            respond(['family' => $m, 'same' => true]);
        }
        $rows = q('SELECT id, type, rev, data FROM records WHERE family_id = ?', [$m['id']])->fetchAll();
        respond(['family' => $m, 'records' => array_map(static fn (array $r): array => [
            'id' => $r['id'], 'type' => $r['type'], 'rev' => (int) $r['rev'], 'data' => json_decode($r['data'], true),
        ], $rows)]);
    },

    'members' => static function (): never {
        $m = membership((string) ($_GET['family'] ?? ''), current_email());
        $rows = q('SELECT m.email, m.role, CASE WHEN u.email IS NULL THEN 0 ELSE 1 END AS joined FROM members m LEFT JOIN users u ON u.email = m.email WHERE m.family_id = ? ORDER BY m.role DESC, m.email', [$m['id']])->fetchAll();
        respond(['members' => array_map(static fn (array $r): array => ['joined' => (bool) $r['joined']] + $r, $rows)]);
    },

    'photo' => static function (): never {
        $m = membership((string) ($_GET['family'] ?? ''), current_email());
        $file = photo_path($m['id'], (string) ($_GET['id'] ?? ''));
        if (!is_file($file)) {
            fail('Photo not found.', 404);
        }
        header('Content-Type: image/jpeg');
        header('Content-Length: ' . filesize($file));
        header('Cache-Control: private, no-cache');
        header('X-Content-Type-Options: nosniff');
        readfile($file);
        exit;
    },
];

$post = [
    'code' => static function (): never {
        $email = email_from_body();
        limit('code-ip ' . ($_SERVER['REMOTE_ADDR'] ?? ''), 20, 3600);
        limit("code $email", 5, 3600);
        $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        q('DELETE FROM login_codes WHERE email = ? OR expires_at < ?', [$email, time()]);
        q('INSERT INTO login_codes (email, code_hash, expires_at, tries) VALUES (?, ?, ?, 0)', [$email, hash_hmac('sha256', "$email $code", config('app_key')), time() + CODE_SECONDS]);
        send_mail($email, "$code is your Family Tree code", "Your login code is $code\n\nIt works for 10 minutes. If you did not ask for it, ignore this email. Do not share the code with anyone.");
        respond(['ok' => true]);
    },

    'login' => static function (): never {
        $email = email_from_body();
        $code = preg_replace('/\D/', '', text('code', 20));
        limit('login-ip ' . ($_SERVER['REMOTE_ADDR'] ?? ''), 60, 3600);
        // Count the try first, so parallel guesses cannot get past the limit of 5.
        $counted = q('UPDATE login_codes SET tries = tries + 1 WHERE email = ? AND tries < 5 AND expires_at > ?', [$email, time()])->rowCount();
        $hash = q('SELECT code_hash FROM login_codes WHERE email = ?', [$email])->fetchColumn();
        if (!$counted || !$hash) {
            fail('This code has expired. Ask for a new one.', 400, 'expired');
        }
        if (!hash_equals($hash, hash_hmac('sha256', "$email $code", config('app_key')))) {
            fail('That code is not right. Check the newest email from us.');
        }
        if (q('DELETE FROM login_codes WHERE email = ? AND code_hash = ?', [$email, $hash])->rowCount() !== 1) {
            fail('This code has expired. Ask for a new one.', 400, 'expired');
        }
        $now = time();
        if (q('SELECT 1 FROM users WHERE email = ?', [$email])->fetchColumn()) {
            q('UPDATE users SET last_login = ? WHERE email = ?', [$now, $email]);
        } else {
            q('INSERT INTO users (email, created_at, last_login) VALUES (?, ?, ?)', [$email, $now, $now]);
        }
        q('DELETE FROM sessions WHERE expires_at < ?', [$now]);
        $token = bin2hex(random_bytes(32));
        q('INSERT INTO sessions (token_hash, email, expires_at) VALUES (?, ?, ?)', [hash('sha256', $token), $email, $now + SESSION_SECONDS]);
        set_session_cookie($token, $now + SESSION_SECONDS);
        respond(['ok' => true]);
    },

    'logout' => static function (): never {
        q('DELETE FROM sessions WHERE token_hash = ?', [session_hash()]);
        set_session_cookie('', 1);
        respond(['ok' => true]);
    },

    'family.create' => static function (): never {
        $email = current_email();
        $name = text('name', 120);
        if ($name === '') {
            fail('Enter a name for the family.');
        }
        limit("create $email", 10, 86400);
        $id = bin2hex(random_bytes(16));
        transaction(static function () use ($id, $name, $email): void {
            q('INSERT INTO families (id, name, rev, created_at) VALUES (?, ?, 0, ?)', [$id, $name, time()]);
            q("INSERT INTO members (family_id, email, role) VALUES (?, ?, 'owner')", [$id, $email]);
        });
        respond(['id' => $id]);
    },

    'save' => static function (): never {
        $email = current_email();
        $m = membership(text('family', 32), $email, 'editor');
        $changes = body()['changes'] ?? null;
        if (!is_array($changes) || !$changes || count($changes) > 300) {
            fail('The changes could not be read.');
        }
        $rev = transaction(static function () use ($m, $email, $changes): int {
            // Updating the family row first makes two people's saves wait for each other.
            q('UPDATE families SET rev = rev + 1 WHERE id = ?', [$m['id']]);
            $rev = (int) q('SELECT rev FROM families WHERE id = ?', [$m['id']])->fetchColumn();
            foreach ($changes as $c) {
                if (!is_array($c) || !valid_id($c['id'] ?? null) || !in_array($c['type'] ?? null, TYPES, true)) {
                    fail('The changes could not be read.');
                }
                $old = q('SELECT rev, type FROM records WHERE family_id = ? AND id = ?', [$m['id'], $c['id']])->fetch();
                if ((int) ($old['rev'] ?? 0) !== (int) ($c['base'] ?? 0) || ($old && $old['type'] !== $c['type'])) {
                    fail('Someone else changed this at the same time. The newest version is shown now; please make your change again.', 409, 'conflict');
                }
                $data = $c['data'] ?? null;
                if ($data === null) {
                    q('DELETE FROM records WHERE family_id = ? AND id = ?', [$m['id'], $c['id']]);
                    continue;
                }
                $json = is_array($data) ? json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR) : '';
                if ($json === '' || strlen($json) > MAX_RECORD) {
                    fail('One of the entries is too large to save.');
                }
                if ($old) {
                    q('UPDATE records SET rev = ?, data = ?, updated_by = ?, updated_at = ? WHERE family_id = ? AND id = ?', [$rev, $json, $email, time(), $m['id'], $c['id']]);
                } else {
                    q('INSERT INTO records (family_id, id, type, rev, data, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)', [$m['id'], $c['id'], $c['type'], $rev, $json, $email, time()]);
                }
            }
            return $rev;
        });
        respond(['rev' => $rev]);
    },

    'me.set' => static function (): never {
        $email = current_email();
        $m = membership(text('family', 32), $email);
        $person = text('person', 40);
        if ($person !== '' && !valid_id($person)) {
            fail('That person could not be found.');
        }
        q('UPDATE members SET me_person = ? WHERE family_id = ? AND email = ?', [$person, $m['id'], $email]);
        respond(['ok' => true]);
    },

    'member.add' => static function (): never {
        $by = current_email();
        $m = membership(text('family', 32), $by, 'owner');
        $email = email_from_body();
        $role = text('role', 10);
        if (!in_array($role, ROLES, true)) {
            fail('Choose whether they can edit or only view.');
        }
        if (q('SELECT 1 FROM members WHERE family_id = ? AND email = ?', [$m['id'], $email])->fetchColumn()) {
            fail('This person already has access.');
        }
        limit("invite $by", 40, 86400);
        q('INSERT INTO members (family_id, email, role) VALUES (?, ?, ?)', [$m['id'], $email, $role]);
        $name = preg_replace('/\s+/', ' ', $m['name']);
        send_mail($email, 'You are invited to a family tree', "$by added you to the family tree \"$name\".\n\nOpen " . config('site_url') . " and log in with this email address ($email). You will get a code by email; there is no password.");
        respond(['ok' => true]);
    },

    'member.role' => static function (): never {
        $m = membership(text('family', 32), current_email(), 'owner');
        $role = text('role', 10);
        if (!in_array($role, ROLES, true)) {
            fail('Choose whether they can edit or only view.');
        }
        q("UPDATE members SET role = ? WHERE family_id = ? AND email = ? AND role <> 'owner'", [$role, $m['id'], email_from_body()]);
        respond(['ok' => true]);
    },

    'member.remove' => static function (): never {
        $me = current_email();
        $email = email_from_body();
        // Anyone may leave; only the owner may remove others. The owner always stays.
        $m = membership(text('family', 32), $me, $email === $me ? 'viewer' : 'owner');
        q("DELETE FROM members WHERE family_id = ? AND email = ? AND role <> 'owner'", [$m['id'], $email]);
        respond(['ok' => true]);
    },

    'photo.upload' => static function (): never {
        $email = current_email();
        $m = membership(text('family', 32), $email, 'editor');
        limit("photo $email", 500, 86400);
        $file = photo_path($m['id'], text('id', 40));
        $image = body()['image'] ?? '';
        $prefix = 'data:image/jpeg;base64,';
        $bytes = is_string($image) && str_starts_with($image, $prefix) ? base64_decode(substr($image, strlen($prefix)), true) : false;
        $info = $bytes ? @getimagesizefromstring($bytes) : false;
        if (!$info || $info[2] !== IMAGETYPE_JPEG || strlen($bytes) > 3 * 1024 * 1024) {
            fail('That photo could not be saved.');
        }
        $dir = dirname($file);
        if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) {
            throw new RuntimeException('storage/photos is not writable');
        }
        if (is_file($file)) {
            fail('That photo is already saved.', 409);
        }
        // Deleted photos stay a day so that Undo works, then their files go.
        $keep = array_flip(q("SELECT id FROM records WHERE family_id = ? AND type = 'photo'", [$m['id']])->fetchAll(PDO::FETCH_COLUMN));
        foreach (glob("$dir/*.jpg") ?: [] as $f) {
            if (!isset($keep[basename($f, '.jpg')]) && filemtime($f) < time() - 86400) {
                unlink($f);
            }
        }
        if (file_put_contents($file, $bytes, LOCK_EX) !== strlen($bytes)) {
            throw new RuntimeException('photo could not be written');
        }
        respond(['ok' => true]);
    },
];

if ($_SERVER['REQUEST_METHOD'] === 'GET' && isset($get[$route])) {
    $get[$route]();
}
if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($post[$route])) {
    // Other websites cannot send this header, so they cannot act as a logged-in person.
    if (($_SERVER['HTTP_X_FAMILY_TREE'] ?? '') !== '1') {
        fail('The request was refused.', 403);
    }
    $post[$route]();
}
fail('Not found.', 404);
