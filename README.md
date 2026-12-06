# Heritage PCA

The weekly Family Worship Guide of Heritage Presbyterian Church, as an app families install on their phones.

## How it works

- `weeks.json` holds every guide, newest first. The app opens on the first one.
- Adding a new week to the top of `weeks.json` publishes it through GitHub Pages and sends families a notification (`.github/workflows/notify.yml`).
- `config.json` holds the OneSignal App ID and the site address.
- The app works offline after the first visit (`sw.js`). Notifications run through OneSignal (`push/onesignal/`).

## Adding a week

Copy the first entry in `weeks.json`, paste it above itself, and change every field. The `id` is `w` plus the date as `YYYYMMDD`.

## One-time settings

- GitHub: Settings > Pages > Deploy from branch `main`, folder `/ (root)`.
- GitHub: Settings > Secrets and variables > Actions > New repository secret `ONESIGNAL_REST_API_KEY`.
- OneSignal: Web app, Custom Code setup, site URL set to the GitHub Pages address.

## Updating the app code

When `app.js` changes, raise the number in `app.js?v=` in `index.html` so phones load the new code right away.
