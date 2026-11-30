const KEY = 'xfreeStudioDraft';
const APP_URL = 'https://xfree-studio.web.app/studio/';
const draft = document.querySelector('#draft');
const status = document.querySelector('#status');

chrome.storage.local.get([KEY], result => { draft.value = result[KEY] || ''; });
document.querySelector('#save').addEventListener('click', () => {
  chrome.storage.local.set({ [KEY]: draft.value.trim() }, () => {
    status.textContent = chrome.runtime.lastError ? 'Could not save this draft.' : 'Saved in this browser profile.';
  });
});
document.querySelector('#open').addEventListener('click', () => {
  chrome.storage.local.set({ [KEY]: draft.value.trim() }, () => {
    navigator.clipboard.writeText(draft.value.trim()).then(() => {
      status.textContent = 'Draft copied. Paste it into Xfree Studio; it was not added to the URL.';
      chrome.tabs.create({ url: APP_URL });
    }).catch(() => {
      status.textContent = 'Could not copy the draft. It remains saved here; open the app and copy it manually.';
      chrome.tabs.create({ url: APP_URL });
    });
  });
});
