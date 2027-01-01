# Family Tree

Angular 21 app, PHP 8.1+ API, MySQL. Relatives log in with their email address and share one family tree. It installs on phones and computers (PWA).

## Run it on your PC

1. Start **MySQL** in XAMPP.
2. Double-click `start-local.bat`. It runs the ready-built app from `familytree-upload.zip`, so npm is not needed.
3. Open http://localhost:8095 and enter your email.
4. No real email is sent from the PC. The code appears in the window called **Family Tree login codes** (also in `storage\mail.log`).

## Change the code

1. `npm install` (needs access to registry.npmjs.org).
2. Run `npm run api` in one window and `npm start` in another, then open http://localhost:4300.
3. `npm run build` puts a new site in `dist\upload`. Zip the contents of that folder as `familytree-upload.zip`.

## Put it on familytree.madhankumarj.com

1. **Build.** In this folder run `npm run build`. Everything to upload is in `dist\upload`. A ready copy is `familytree-upload.zip`.
2. **Database.** cPanel → MySQL Databases: create a database and a user, and add the user to the database with ALL PRIVILEGES. In phpMyAdmin open the database → Import → `db\schema.sql`.
3. **Email.** cPanel → Email Accounts: create an address such as `no-reply@madhankumarj.com`. In cPanel → Email Deliverability the domain should show **Valid**, or codes may go to spam.
4. **Upload.** Upload `familytree-upload.zip` to the site's folder in File Manager and extract it. It replaces the old `index.html` and `.htaccess`. If the old `.htaccess` has lines that cPanel added for the PHP version, keep them. Delete the zip from the server.
5. **Settings.** In `config`, copy `config.example.php` to `config.php` and fill in:

   | Setting | Value |
   | --- | --- |
   | `db_host` | `localhost` |
   | `db_name`, `db_user`, `db_pass` | from step 2 |
   | `app_key` | a long random text of your own |
   | `mail_mode` | `mail` |
   | `mail_from` | the address from step 3 |
   | `smtp_host`, `smtp_port` | the Outgoing Server and port in cPanel → Email Accounts → Connect Devices, usually port 465 |
   | `smtp_user`, `smtp_pass` | the same address and its password |
   | `site_url` | `https://familytree.madhankumarj.com` |

6. **Check.**

   | Address | Correct result |
   | --- | --- |
   | `/api/index.php?r=health` | `{"ok":true}` |
   | `/config/config.php` | 403 Forbidden |
   | `/storage/mail.log` | 403 Forbidden |

   If `/config/config.php` or `/storage/` is not forbidden, stop and fix that first.
7. Log in with your email. Then open **Family** to invite relatives and to install the app.

**Updates:** build again and upload everything in `dist\upload` except `config` and `storage`. Never delete those two on the server.

**Backups:** export the database in phpMyAdmin and download `storage/photos`.

## How it works

- **Login:** a 6-digit code by email, valid 10 minutes, 5 tries, 5 codes an hour for each email. A login lasts 90 days. There are no passwords.
- **Access:** the owner invites by email as *can edit* or *can view*. Only members can read a family or its photos.
- **Saving:** every person, marriage, event and photo is one row in `records`. If two people change the same one at the same time, the second is asked to do it again, so nothing is overwritten silently.
- **Offline:** the last seen family can be read without internet. Changes need internet. Logging out removes the copy from the device.
- **Old page:** a `family-data.json` backup from the single-page version loads under **Family → Load backup**, into an empty family.

| Folder | What is in it |
| --- | --- |
| `src/app/core` | Relationships, tree layout, dates, saving |
| `src/app/pages`, `src/app/shared` | Screens |
| `api` | PHP server |
| `db` | Tables and installer |

Tests: `npm test`, and `npm run test:api` (makes and removes its own `familytree_test` database).
