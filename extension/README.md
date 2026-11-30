# Xfree Studio Companion (Manifest V3)

Load this folder as an unpacked extension at `chrome://extensions` with Developer mode enabled. Click the toolbar action to open the side panel. Prompt drafts are stored with `chrome.storage.local`. Continue copies the draft to the clipboard on an explicit click and opens the web app; paste the prompt there. It does not place user text into a URL.

The companion deliberately does not call Firebase AI Logic or Firestore. The primary app enforces App Check with reCAPTCHA Enterprise on its web origin. Do not disable enforcement or embed a debug token to make an extension-origin request work. Continue in the web app for authenticated sync and cloud inference. Local extension drafts are not encrypted and are available to the current Chrome profile.
