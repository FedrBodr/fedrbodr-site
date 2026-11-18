<?php
// iPhone smoke test of the Ontico maps: a tiny API for two people (the owner and the tester).
// Sign-in is a personal link ?k=<token>; data/users.json keeps only sha256 of the tokens and is
// uploaded by hand (never in git). Posts, statuses and uploads live in data/, closed by data/.htaccess.
// Plain PHP 7.x, no extensions beyond the default ones.

header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');

$DATA = __DIR__ . '/data';
$UPL = $DATA . '/uploads';
$COOKIE = 'ot_k';
$EXT = ['jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp',
  'gif' => 'image/gif', 'heic' => 'image/heic', 'mp4' => 'video/mp4', 'mov' => 'video/quicktime',
  'webm' => 'video/webm', 'm4v' => 'video/mp4'];
$CASES = ['tl', 'hl', 'race'];
$BROWSERS = ['safari', 'telegram'];
$STATUSES = ['ok', 'bad', 'none'];

function out($code, $data) {
  http_response_code($code);
  header('Content-Type: application/json; charset=utf-8');
  echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
  exit;
}

function read_json($path, $default) {
  $s = @file_get_contents($path);
  if ($s === false) return $default;
  $j = json_decode($s, true);
  return is_array($j) ? $j : $default;
}

// Read-modify-write under one lock file, so two people posting at once lose nothing.
function update_json($path, $default, $fn) {
  global $DATA;
  $lock = fopen($DATA . '/.lock', 'c');
  flock($lock, LOCK_EX);
  $cur = read_json($path, $default);
  $res = $fn($cur);
  $tmp = $path . '.tmp';
  file_put_contents($tmp, json_encode($res[0], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT));
  rename($tmp, $path);
  flock($lock, LOCK_UN);
  fclose($lock);
  return $res[1];
}

function users() {
  global $DATA;
  $u = read_json($DATA . '/users.json', ['users' => []]);
  return isset($u['users']) ? $u['users'] : [];
}

function find_user($token) {
  if (!is_string($token) || strlen($token) < 16) return null;
  $h = hash('sha256', $token);
  foreach (users() as $u) if (isset($u['token_sha256']) && hash_equals($u['token_sha256'], $h)) return $u;
  return null;
}

function set_cookie($val, $ttl) {
  global $COOKIE;
  $params = '; Path=/ontico/test/; Secure; HttpOnly; SameSite=Lax';
  header('Set-Cookie: ' . $COOKIE . '=' . rawurlencode($val) . '; Max-Age=' . $ttl . $params, false);
}

function ini_bytes($v) {
  $v = trim((string)$v);
  if ($v === '') return 0;
  $n = (float)$v;
  $u = strtolower(substr($v, -1));
  if ($u === 'g') $n *= 1073741824; elseif ($u === 'm') $n *= 1048576; elseif ($u === 'k') $n *= 1024;
  return (int)$n;
}

function public_user($u) {
  return ['id' => $u['id'], 'name' => $u['name'], 'role' => isset($u['role']) ? $u['role'] : 'tester'];
}

if (!is_dir($DATA)) out(500, ['error' => 'no data dir']);
if (!is_dir($UPL)) @mkdir($UPL, 0755, true);

$a = isset($_GET['a']) ? $_GET['a'] : '';
$method = $_SERVER['REQUEST_METHOD'];

if ($a === 'login' && $method === 'POST') {
  $in = json_decode(file_get_contents('php://input'), true);
  $k = isset($in['k']) ? $in['k'] : '';
  $u = find_user($k);
  if (!$u) out(403, ['error' => 'bad link']);
  set_cookie($k, 60 * 60 * 24 * 120);
  out(200, ['me' => public_user($u)]);
}

if ($a === 'logout' && $method === 'POST') {
  set_cookie('', 0);
  out(200, ['ok' => true]);
}

$me = find_user(isset($_COOKIE[$COOKIE]) ? $_COOKIE[$COOKIE] : '');
if (!$me) out(401, ['error' => 'sign in']);

// Writes need a same-origin JSON or multipart request from the page itself.
if ($method === 'POST') {
  $origin = isset($_SERVER['HTTP_ORIGIN']) ? $_SERVER['HTTP_ORIGIN'] : '';
  if ($origin !== '' && $origin !== 'https://fedrbodr.com') out(403, ['error' => 'origin']);
}

if ($a === 'state' && $method === 'GET') {
  $st = read_json($DATA . '/status.json', []);
  $posts = read_json($DATA . '/posts.json', []);
  $pub = [];
  foreach (users() as $u) $pub[] = public_user($u);
  $max = min(ini_bytes(ini_get('upload_max_filesize')), ini_bytes(ini_get('post_max_size')));
  out(200, [
    'me' => public_user($me),
    'users' => $pub,
    'status' => isset($st['status']) ? $st['status'] : new stdClass(),
    'device' => isset($st['device']) ? $st['device'] : new stdClass(),
    'seen' => isset($st['seen'][$me['id']]) ? $st['seen'][$me['id']] : 0,
    'posts' => $posts,
    'maxUpload' => $max,
  ]);
}

if ($a === 'seen' && $method === 'POST') {
  $t = time();
  update_json($DATA . '/status.json', [], function ($st) use ($me, $t) { $st['seen'][$me['id']] = $t; return [$st, null]; });
  out(200, ['ok' => true]);
}

if ($a === 'status' && $method === 'POST') {
  $in = json_decode(file_get_contents('php://input'), true);
  $case = isset($in['case']) ? $in['case'] : '';
  $br = isset($in['browser']) ? $in['browser'] : '';
  $s = isset($in['status']) ? $in['status'] : '';
  if (!in_array($case, $CASES, true) || !in_array($br, $BROWSERS, true) || !in_array($s, $STATUSES, true)) out(400, ['error' => 'bad status']);
  $rec = ['status' => $s, 'by' => $me['id'], 't' => time()];
  update_json($DATA . '/status.json', [], function ($st) use ($case, $br, $rec) { $st['status'][$case . ':' . $br] = $rec; return [$st, null]; });
  out(200, $rec);
}

if ($a === 'device' && $method === 'POST') {
  $in = json_decode(file_get_contents('php://input'), true);
  $d = [
    'model' => mb_substr(trim(isset($in['model']) ? (string)$in['model'] : ''), 0, 80),
    'ios' => mb_substr(trim(isset($in['ios']) ? (string)$in['ios'] : ''), 0, 40),
    'ua' => mb_substr(isset($_SERVER['HTTP_USER_AGENT']) ? $_SERVER['HTTP_USER_AGENT'] : '', 0, 300),
    'by' => $me['id'], 't' => time(),
  ];
  update_json($DATA . '/status.json', [], function ($st) use ($d) { $st['device'] = $d; return [$st, null]; });
  out(200, $d);
}

if ($a === 'post' && $method === 'POST') {
  $thread = isset($_POST['thread']) ? $_POST['thread'] : '';
  if ($thread !== 'general' && !in_array($thread, $CASES, true)) out(400, ['error' => 'bad thread']);
  $text = trim(isset($_POST['text']) ? (string)$_POST['text'] : '');
  $text = mb_substr($text, 0, 5000);
  $reply = isset($_POST['reply']) ? preg_replace('/[^a-z0-9]/', '', (string)$_POST['reply']) : '';
  $files = [];
  if (isset($_FILES['files']) && is_array($_FILES['files']['name'])) {
    $n = count($_FILES['files']['name']);
    if ($n > 6) out(400, ['error' => 'max 6 files']);
    for ($i = 0; $i < $n; $i++) {
      $err = $_FILES['files']['error'][$i];
      if ($err === UPLOAD_ERR_NO_FILE) continue;
      if ($err === UPLOAD_ERR_INI_SIZE || $err === UPLOAD_ERR_FORM_SIZE) out(413, ['error' => 'file too big']);
      if ($err !== UPLOAD_ERR_OK) out(400, ['error' => 'upload failed ' . $err]);
      $orig = (string)$_FILES['files']['name'][$i];
      $ext = strtolower(pathinfo($orig, PATHINFO_EXTENSION));
      if (!isset($EXT[$ext])) out(415, ['error' => 'only photos and videos']);
      $id = bin2hex(random_bytes(10));
      if (!move_uploaded_file($_FILES['files']['tmp_name'][$i], $UPL . '/' . $id . '-' . $ext . '.bin')) out(500, ['error' => 'store failed']);
      $files[] = ['f' => $id . '.' . $ext, 'name' => mb_substr($orig, 0, 120), 'type' => $EXT[$ext], 'size' => (int)$_FILES['files']['size'][$i]];
    }
  } elseif (empty($_POST) && isset($_SERVER['CONTENT_LENGTH']) && (int)$_SERVER['CONTENT_LENGTH'] > 0) {
    out(413, ['error' => 'file too big']); // post_max_size overflow empties $_POST and $_FILES
  }
  if ($text === '' && !$files) out(400, ['error' => 'empty']);
  $p = ['id' => bin2hex(random_bytes(6)), 'thread' => $thread, 'author' => $me['id'], 'text' => $text,
    'files' => $files, 't' => time()];
  if ($reply !== '') $p['reply'] = $reply;
  update_json($DATA . '/posts.json', [], function ($posts) use ($p) { $posts[] = $p; return [$posts, null]; });
  out(200, $p);
}

if ($a === 'delete' && $method === 'POST') {
  $in = json_decode(file_get_contents('php://input'), true);
  $id = isset($in['id']) ? (string)$in['id'] : '';
  $ok = update_json($DATA . '/posts.json', [], function ($posts) use ($id, $me) {
    $keep = []; $found = false;
    foreach ($posts as $p) {
      if ($p['id'] === $id && ($p['author'] === $me['id'])) { $found = true; continue; }
      $keep[] = $p;
    }
    return [$keep, $found];
  });
  if (!$ok) out(404, ['error' => 'not found']);
  out(200, ['ok' => true]);
}

// Uploads sit on disk as <id>-<ext>.bin: nginx serves .jpg/.mp4 itself, past data/.htaccess.
// Uploaded files go out only to signed-in people; Range is needed for iOS Safari to play video.
if ($a === 'file' && $method === 'GET') {
  $f = isset($_GET['f']) ? (string)$_GET['f'] : '';
  if (!preg_match('/^[a-f0-9]{20}\.([a-z0-9]{2,5})$/', $f, $m) || !isset($EXT[$m[1]])) out(404, ['error' => 'no file']);
  $path = $UPL . '/' . substr($f, 0, 20) . '-' . $m[1] . '.bin';
  if (!is_file($path)) out(404, ['error' => 'no file']);
  $size = filesize($path);
  $start = 0; $end = $size - 1;
  header('Content-Type: ' . $EXT[$m[1]]);
  header('Accept-Ranges: bytes');
  header('Cache-Control: private, max-age=86400');
  if (isset($_SERVER['HTTP_RANGE']) && preg_match('/bytes=(\d*)-(\d*)/', $_SERVER['HTTP_RANGE'], $r)) {
    if ($r[1] === '' && $r[2] !== '') { $start = max(0, $size - (int)$r[2]); }
    else { $start = (int)$r[1]; if ($r[2] !== '') $end = min((int)$r[2], $size - 1); }
    if ($start > $end || $start >= $size) { header('Content-Range: bytes */' . $size); http_response_code(416); exit; }
    http_response_code(206);
    header('Content-Range: bytes ' . $start . '-' . $end . '/' . $size);
  }
  header('Content-Length: ' . ($end - $start + 1));
  $fh = fopen($path, 'rb');
  fseek($fh, $start);
  $left = $end - $start + 1;
  while ($left > 0 && !feof($fh)) { $chunk = fread($fh, min(65536, $left)); echo $chunk; $left -= strlen($chunk); flush(); }
  fclose($fh);
  exit;
}

out(404, ['error' => 'unknown action']);
