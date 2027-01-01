# Remember

Notes for whoever works on this project next, a person or Claude. Last updated 26 December 2026. How to run and upload the app is in `README.md`.

## What it is

- Family Tree: Angular 21 app (PWA), PHP API, MySQL. It replaces the single-page `index.html` in the folder above.
- People log in with their email address and a 6-digit code. There are no passwords.
- Live address: https://familytree.madhankumarj.com

## This PC

- `start-local.bat` runs the ready-built app from `familytree-upload.zip`. It needs MySQL started in XAMPP, not npm.
- npm install does not work here: registry.npmjs.org is blocked. Changing the Angular code needs a PC or network where it is allowed.
- `start-local.bat` deletes and remakes `local-site` each time. Never edit files there.

| Port | Used by |
| --- | --- |
| 8095 | This app, from `start-local.bat` |
| 8081 | API only, from `npm run api` |
| 4300 | `npm start` |
| 4200 | Another project (avr-live-2026). Leave it alone. |
| 3306 | MySQL |

## Take care

- `config/config.php`, `storage/`, `local-site/` and `familytree-upload.zip` are not in Git. Keep your own copy of the first two.
- Never put passwords, login codes or `app_key` in this file. It goes to GitHub.
- The local database is `familytree`. No real email is sent from the PC; codes go to `storage/mail.log`.
- After changing the code, build again and remake `familytree-upload.zip`, or `start-local.bat` still runs the old app.

## The look

- Since 1 January 2027 the tree looks like a printed family tree: serif title, oval photos, name plates, thin rounded lines, pale house and oak behind it.
- The drawings in `src/art` are our own, made by `tools/make-art.py`. The title font is Libre Caslon Text (free licence, file beside it).
- The card size is in two places that must match: `core/tree-layout.ts` and `.person` in `styles.css`.

## Still open

- The local database has an empty family called "test", owned by `test-setup@example.com`. It is left from testing.
- Not tested yet: installing the app and using it offline.
