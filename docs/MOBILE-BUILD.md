# Android and iOS build package

This package adds Capacitor 8 Android and iOS projects around the existing Xfree Studio web app. The native projects package the same Vite web interface in a WebView; they are buildable mobile shells, not separate native Compose or SwiftUI applications.

## Build the web assets

Install Node.js 22 or newer, then from `frontend/`:

```bash
npm ci
cp .env.firebase.example .env.local
# Fill .env.local with the Firebase web app config and public App Check site key.
npm run mobile:sync
```

`mobile:sync` builds the web app and copies the result into both native projects. Without Firebase configuration, the shell opens the local workspace but Firebase AI, Auth, and Firestore features are not configured.

## Android APK

Install Android Studio, an Android SDK platform/build-tools package, and a JDK supported by the installed Android Gradle Plugin. From `frontend/`:

```bash
npm run mobile:sync
cd android
./gradlew assembleDebug
```

The debug APK is written under `frontend/android/app/build/outputs/apk/debug/`. For a device install, enable USB debugging and use `adb install app/build/outputs/apk/debug/app-debug.apk`. Create a signed release build from Android Studio only after setting a production application ID, signing credentials, and Firebase configuration.

## iOS app

Install full Xcode (not only Command Line Tools) and CocoaPods if required by the chosen Capacitor plugins. From `frontend/`:

```bash
npm run mobile:sync
npm run mobile:ios
```

In Xcode, select `frontend/ios/App/App.xcodeproj`, choose a team and bundle identifier, select a simulator or connected device, then build. An App Store archive requires Apple signing and provisioning set up by the developer.

## Firebase AI and privacy limits

The Web AI implementation uses the Firebase JavaScript SDK and Chrome's web on-device model API. A Capacitor WebView is not proof of the supported Chrome Web hybrid path, and this package does not add the Firebase native Android or iOS hybrid SDKs. Native Gemini Nano (Android) and Apple Foundation Models (iOS), native App Check attestation, and native Firebase app registrations are not implemented or verified here. Do not claim native on-device or hybrid inference from these wrappers.

The current production App Check setup is for the hosted web origin. Cloud AI calls from the bundled Capacitor origin may fail App Check until the native Firebase AI Logic and platform-specific App Check integrations are implemented and registered. Do not disable enforcement or add an unverified origin as a workaround.

For an actual native hybrid client, add isolated native implementations following the official Firebase guides: [Android hybrid](https://firebase.google.com/docs/ai-logic/hybrid/android/get-started) and [iOS hybrid](https://firebase.google.com/docs/ai-logic/hybrid/ios/get-started). Those SDK paths are experimental and require supported physical devices to verify the local model and SDK-reported source.

## Current package status

- Web source commit used: `99e44d2af35903a357630a5ac025f9366d460c31`.
- Web production build and Capacitor asset sync: completed.
- Android/iOS project generation: completed.
- Android APK: not built; this environment does not have Android Studio/Gradle or an Android SDK platform/build-tools installation.
- iOS app: not built; this environment has Xcode Command Line Tools only, not the full Xcode app or its signing configuration.
- Firebase config and signing credentials: intentionally not included in this archive.
