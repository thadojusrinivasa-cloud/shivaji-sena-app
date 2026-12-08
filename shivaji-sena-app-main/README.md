# Shivaji Sena App

## Build Android APK with GitHub Actions

1. Push this project to the `main` branch of GitHub.
2. Open **Actions** and select **Build Android APK**.
3. Wait for the workflow to finish successfully.
4. Download the `Shivaji-Sena-App-APK` artifact and install `app-debug.apk` on Android.

## Contacts fix

The app now imports `Contacts` from `@capacitor/contacts`, bundles that module into the WebView assets, and uses the Capacitor Contacts `find()` API (`displayName` and `phoneNumbers`). Android requests Contacts access when the plugin method runs. If access was previously denied, open Android Settings > Apps > Shivaji Sena App > Permissions > Contacts and allow it.

## Security

Do not commit `auth_info/`, WhatsApp session files, QR codes, credentials, or `node_modules/` to GitHub. If WhatsApp session files were already pushed to a public or shared repository, log out the linked device and rotate the session by linking again.
