# RSS Karyakartha Manager

Android APK project. Features include native phone contacts import, local contact directory, search, bulk selection, CSV/VCF import and export, serial-number VCF, district and app-local group assignment, duplicate-number detection, and WhatsApp sharing through Android share sheet.

## Build
GitHub Actions runs on push to `main` or manually using `workflow_dispatch`. Download the `RSS-Karyakartha-Manager-APK` artifact.

## Important limits
- App groups and districts are local categories inside this app, not WhatsApp groups.
- Android does not permit an ordinary third-party app to silently create WhatsApp groups or extract WhatsApp group member lists. Use WhatsApp itself for group creation and membership.
- WhatsApp sharing opens Android's share sheet; user chooses WhatsApp and confirms.
- Contacts and categories are stored locally on the phone. Export CSV/VCF backups regularly.
- No WhatsApp session credentials are included. Never commit `auth_info`, QR tokens, or WhatsApp session files.
