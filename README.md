# Athlune Apex — Android

Athlune is the new name for FormFit. It is an offline-first fitness companion with workout, nutrition, progress, coaching, Adventure, Health Connect, and 171 interactive 3D exercise guides. The Athlune V2.9.1 edition carries the existing Apex interface and local profile data.

**Unlock your potential.** Train / Fuel / Evolve.

[Brand assets and guidelines](ATHLUNE_BRAND_GUIDELINES.md) · [Rebranding report](REBRANDING_REPORT.md) · [Development](DEVELOPMENT.md)

## Run locally

Use Node 26.14.0 or a compatible Node 26 LTS patch. Open this repository in your editor, then run:

```sh
npm ci
npm test
npm run dev
```

Open the existing development client on Android and connect it to Metro. `npm run dev:android` also opens an installed client on the active emulator. `npm start` starts Expo for supported workflows in Expo Go. Health Connect and native integration checks require the matching development client.

## Android releases

The rebrand keeps the existing Expo project, slug, package identifiers, channels, and fingerprint policy. The same signing key is required for an in-place upgrade. Build a matching replacement APK when you are ready to install the Athlune launcher name, icon, splash, and notification icon.

The production and preview profiles share the `production` channel. Staging uses `staging`. The checked-in configuration contains the existing EAS project ID. The update URL is unset in this checkout, and the release check requires a correctly linked configuration before delivery.

```sh
npm run doctor
npm run media:validate:3d
npm run release:check
```

The release gate also tracks the existing technique-review acceptance for the 3D library. [Coverage](EXERCISE_MEDIA_COVERAGE.md) · [Verification and release procedures](DEVELOPMENT.md)
