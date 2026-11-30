# Contributing to Xfree Studio

Thanks for helping improve Xfree Studio. Please open an issue before larger changes so the approach can be discussed. Never include real user prompts, credentials, App Check tokens, or other secrets in issues, commits, screenshots, or logs.

## Development setup

The web app lives in `frontend/` and uses Node.js 22 or later.

```bash
git clone https://github.com/CodesbyFebin/Xfree-Studio.git
cd Xfree-Studio/frontend
npm ci
npm run dev
```

Firebase configuration is optional for the static workspace. AI features need a Firebase web app and App Check configuration; see [Firebase setup](docs/FIREBASE-SETUP.md) from the repository root.

## Before opening a pull request

Run the checks relevant to your change from `frontend/`:

```bash
npm run lint
npm test
npm run build
```

Firestore rules tests use the Firebase Emulator and may require Java. Do not commit `.env.local`, service-account credentials, debug tokens, build output, or generated secrets.

## Pull requests

Create a focused branch, describe the user-visible change and its privacy impact, and include manual reproduction steps for UI changes. Use the repository pull request template. CI runs the frontend checks and the Rust workspace checks when applicable.
