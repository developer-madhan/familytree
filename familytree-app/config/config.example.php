<?php
// Copy to config.php and fill in. Never share config.php or put it in Git.
return [
    'db_host' => '127.0.0.1',
    'db_name' => 'familytree',
    'db_user' => 'root',
    'db_pass' => '',

    // A long random text. Changing it cancels login codes that are waiting.
    'app_key' => 'CHANGE-ME',

    // 'mail' sends real email. 'log' writes it to storage/mail.log, for testing on your own PC.
    'mail_mode' => 'log',
    'mail_from' => 'no-reply@example.com',

    // The mail server to send through, with the email account's own login. Leave smtp_host empty to use the hosting's mail().
    'smtp_host' => 'mail.madhankumarj.com',
    'smtp_port' => 465,
    'smtp_user' => 'no-reply@madhankumarj.com',
    'smtp_pass' => 'EMAIL-PASSWORD-HERE',

    // Address of the site, used in invitation emails.
    'site_url' => 'http://localhost:8095',
];
