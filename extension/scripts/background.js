// background.js — service worker
// Handles any background tasks (currently minimal for V1)

chrome.runtime.onInstalled.addListener(() => {
  console.log("EasyReach installed.");
});
