// popup.js — V2 with tone, length, custom instructions

// ─── CONFIG ───────────────────────────────────────────────
const BACKEND_URL =
  "https://easyreach-backend-757875681783.us-central1.run.app"; // Replace with your actual backend URL
const EXTENSION_SECRET =
  "6e8313796a2b54871726687a511d0f5c82daaceed5ca8e52ecc521295047eb43"; // Replace with your actual secret

async function apiFetch(path, body) {
  const res = await fetch(BACKEND_URL + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Extension-Token": EXTENSION_SECRET,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error("Request failed: " + res.status);
  return res.json();
}
// ──────────────────────────────────────────────────────────

// Screen elements
const screenSetup = document.getElementById("screen-setup");
const screenMain = document.getElementById("screen-main");
const screenInstructions = document.getElementById("screen-instructions");
const screenResult = document.getElementById("screen-result");
const modalSettings = document.getElementById("modal-settings");

// Setup screen
const uploadArea = document.getElementById("upload-area");
const cvUploadInput = document.getElementById("cv-upload");
const uploadStatus = document.getElementById("upload-status");
const initialTone = document.getElementById("initial-tone");
const initialLength = document.getElementById("initial-length");
const btnSaveCv = document.getElementById("btn-save-cv");

// Main screen
const cvBadge = document.getElementById("cv-badge");
const btnSettings = document.getElementById("btn-settings");
const optionCards = document.querySelectorAll(".option-card");
const generatingState = document.getElementById("generating-state");

// Instructions screen
const btnBackFromInstructions = document.getElementById(
  "btn-back-from-instructions",
);
const selectedTypeLabel = document.getElementById("selected-type-label");
const comboLabel = document.getElementById("combo-label");
const customInstructions = document.getElementById("custom-instructions");
const btnGenerate = document.getElementById("btn-generate");
const generatingState2 = document.getElementById("generating-state-2");

// Result screen
const btnBack = document.getElementById("btn-back");
const emailExtras = document.getElementById("email-extras");
const emailsFoundGroup = document.getElementById("emails-found-group");
const emailsFound = document.getElementById("emails-found");
const resultSubject = document.getElementById("result-subject");
const resultMessage = document.getElementById("result-message");
const messageLabel = document.getElementById("message-label");
const btnCopyMessage = document.getElementById("btn-copy-message");
const btnRegenerate = document.getElementById("btn-regenerate");
const copyToast = document.getElementById("copy-toast");

// Settings modal
const btnCloseSettings = document.getElementById("btn-close-settings");
const cvFilename = document.getElementById("cv-filename");
const btnChangeCvSettings = document.getElementById("btn-change-cv-settings");
const cvUploadSettings = document.getElementById("cv-upload-settings");
const settingsTone = document.getElementById("settings-tone");
const settingsLength = document.getElementById("settings-length");
const savedInstructionsList = document.getElementById(
  "saved-instructions-list",
);
const btnSaveSettings = document.getElementById("btn-save-settings");

// State
let currentFile = null;
let currentType = null;
let lastScrapedData = null;

// ─── INIT ─────────────────────────────────────────────────
async function init() {
  const data = await chrome.storage.local.get([
    "cvProfile",
    "preferences",
    "savedInstructions",
  ]);

  if (data.cvProfile && data.preferences) {
    showScreen(screenMain);
    cvBadge.textContent = `✅ CV loaded · ${data.cvProfile.filename || "Your CV"}`;
  } else {
    showScreen(screenSetup);
  }
}

function showScreen(screen) {
  [screenSetup, screenMain, screenInstructions, screenResult].forEach((s) =>
    s.classList.add("hidden"),
  );
  screen.classList.remove("hidden");
}

// ─── SETUP SCREEN ─────────────────────────────────────────

uploadArea.addEventListener("click", () => cvUploadInput.click());

uploadArea.addEventListener("dragover", (e) => {
  e.preventDefault();
  uploadArea.classList.add("dragover");
});
uploadArea.addEventListener("dragleave", () =>
  uploadArea.classList.remove("dragover"),
);
uploadArea.addEventListener("drop", (e) => {
  e.preventDefault();
  uploadArea.classList.remove("dragover");
  const file = e.dataTransfer.files[0];
  if (file) handleFileSelect(file);
});

cvUploadInput.addEventListener("change", () => {
  if (cvUploadInput.files[0]) handleFileSelect(cvUploadInput.files[0]);
});

function handleFileSelect(file) {
  const validTypes = ["application/pdf", "text/plain"];
  if (!validTypes.includes(file.type)) {
    showStatus("Only PDF or TXT files are supported.", "error");
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    showStatus("File too large. Max size is 5MB.", "error");
    return;
  }
  currentFile = file;
  showStatus(`✅ "${file.name}" selected. Click Save to continue.`, "success");
  btnSaveCv.disabled = false;
}

btnSaveCv.addEventListener("click", async () => {
  if (!currentFile) return;

  showStatus("Reading your CV...", "loading");
  btnSaveCv.disabled = true;

  try {
    const text = await extractTextFromFile(currentFile);
    showStatus("Analysing your CV with AI...", "loading");

    const { profile } = await apiFetch("/parse-cv", { cvText: text });
    profile.filename = currentFile.name; // store filename for display

    const preferences = {
      tone: initialTone.value,
      length: initialLength.value,
    };

    await chrome.storage.local.set({
      cvProfile: profile,
      preferences: preferences,
      savedInstructions: {},
    });

    showStatus("Setup complete!", "success");
    setTimeout(() => {
      cvBadge.textContent = `✅ CV loaded · ${profile.filename || "Your CV"}`;
      showScreen(screenMain);
    }, 800);
  } catch (err) {
    console.error(err);
    showStatus("Something went wrong. Please try again.", "error");
    btnSaveCv.disabled = false;
  }
});

function showStatus(msg, type) {
  uploadStatus.textContent = msg;
  uploadStatus.className = `status ${type}`;
  uploadStatus.classList.remove("hidden");
}

// ─── MAIN SCREEN ─────────────────────────────────────────

btnSettings.addEventListener("click", async () => {
  const data = await chrome.storage.local.get([
    "cvProfile",
    "preferences",
    "savedInstructions",
  ]);

  cvFilename.textContent = data.cvProfile?.name || "Unknown";
  settingsTone.value = data.preferences?.tone || "professional";
  settingsLength.value = data.preferences?.length || "medium";

  renderSavedInstructions(data.savedInstructions || {});

  modalSettings.classList.remove("hidden");
});

optionCards.forEach((card) => {
  card.addEventListener("click", async () => {
    currentType = card.dataset.type;

    const data = await chrome.storage.local.get([
      "preferences",
      "savedInstructions",
    ]);
    const prefs = data.preferences || {
      tone: "professional",
      length: "medium",
    };
    const comboKey = `${prefs.tone}-${prefs.length}-${currentType}`;

    selectedTypeLabel.textContent =
      currentType.charAt(0).toUpperCase() + currentType.slice(1);
    comboLabel.textContent = `${capitalize(prefs.tone)} + ${capitalize(prefs.length)} + ${capitalize(currentType)}`;

    const instructions = data.savedInstructions || {};
    if (instructions.global) {
      customInstructions.value = instructions.global;
      document.querySelector('input[value="global"]').checked = true;
    } else if (instructions[comboKey]) {
      customInstructions.value = instructions[comboKey];
      document.querySelector('input[value="combo"]').checked = true;
    } else {
      customInstructions.value = "";
      document.querySelector('input[value="none"]').checked = true;
    }

    showScreen(screenInstructions);
  });
});

function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

// ─── INSTRUCTIONS SCREEN ─────────────────────────────────

btnBackFromInstructions.addEventListener("click", () => {
  showScreen(screenMain);
});

btnGenerate.addEventListener("click", async () => {
  btnGenerate.style.display = "none";
  generatingState2.classList.remove("hidden");

  try {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });

    const [{ result: scrapedData }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        const emailRegex = /[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/g;
        const bodyText = document.body.innerText.slice(0, 3000);
        const rawEmails = bodyText.match(emailRegex) || [];
        const mailtoEmails = Array.from(
          document.querySelectorAll('a[href^="mailto:"]'),
        ).map((a) => a.href.replace("mailto:", "").split("?")[0]);
        const emails = [...new Set([...rawEmails, ...mailtoEmails])].filter(
          (e) =>
            !e.toLowerCase().includes("noreply") && !e.includes("example.com"),
        );
        return {
          pageTitle: document.title,
          pageUrl: location.href,
          bodyText,
          emails,
        };
      },
    });

    lastScrapedData = scrapedData;

    const data = await chrome.storage.local.get([
      "cvProfile",
      "preferences",
      "savedInstructions",
    ]);
    const prefs = data.preferences;
    const instructions = customInstructions.value.trim();
    const rememberOption = document.querySelector(
      'input[name="remember"]:checked',
    ).value;

    if (rememberOption !== "none" && instructions) {
      const instructionsObj = data.savedInstructions || {};
      if (rememberOption === "global") {
        instructionsObj.global = instructions;
      } else {
        const comboKey = `${prefs.tone}-${prefs.length}-${currentType}`;
        instructionsObj[comboKey] = instructions;
      }
      await chrome.storage.local.set({ savedInstructions: instructionsObj });
    }

    let finalInstructions = "";
    const savedInst = data.savedInstructions || {};
    if (savedInst.global) finalInstructions += savedInst.global + "\n";
    const comboKey = `${prefs.tone}-${prefs.length}-${currentType}`;
    if (savedInst[comboKey]) finalInstructions += savedInst[comboKey];

    const result = await apiFetch("/generate", {
      type: currentType,
      tone: prefs.tone,
      length: prefs.length,
      customInstructions: finalInstructions.trim(),
      pageData: scrapedData,
      cvProfile: data.cvProfile,
    });

    showResult(result, scrapedData.emails);
  } catch (err) {
    console.error(err);
    alert("Something went wrong while generating. Please try again.");
  } finally {
    btnGenerate.style.display = "block";
    generatingState2.classList.add("hidden");
  }
});

function showResult(result, emails) {
  if (currentType === "email") {
    emailExtras.classList.remove("hidden");
    resultSubject.textContent = result.subject || "";
    messageLabel.textContent = "Email Body";

    if (emails && emails.length > 0) {
      emailsFoundGroup.classList.remove("hidden");
      emailsFound.innerHTML = emails
        .map(
          (e) =>
            `<span class="email-tag" title="Click to copy" data-email="${e}">${e}</span>`,
        )
        .join("");
      emailsFound.querySelectorAll(".email-tag").forEach((tag) => {
        tag.addEventListener("click", () => copyToClipboard(tag.dataset.email));
      });
    } else {
      emailsFoundGroup.classList.add("hidden");
    }
  } else {
    emailExtras.classList.add("hidden");
    messageLabel.textContent =
      currentType === "linkedin" ? "LinkedIn DM" : "Follow-up Message";
  }

  resultMessage.value = result.message || "";
  showScreen(screenResult);
}

// ─── RESULT SCREEN ────────────────────────────────────────

btnBack.addEventListener("click", () => {
  showScreen(screenMain);
});

btnCopyMessage.addEventListener("click", () => {
  copyToClipboard(resultMessage.value);
});

document.querySelector(".btn-copy-small")?.addEventListener("click", () => {
  copyToClipboard(resultSubject.textContent);
});

btnRegenerate.addEventListener("click", async () => {
  if (!lastScrapedData || !currentType) return;

  resultMessage.value = "Regenerating...";
  btnRegenerate.disabled = true;

  try {
    const data = await chrome.storage.local.get([
      "cvProfile",
      "preferences",
      "savedInstructions",
    ]);
    const prefs = data.preferences;

    let finalInstructions = "";
    const savedInst = data.savedInstructions || {};
    if (savedInst.global) finalInstructions += savedInst.global + "\n";
    const comboKey = `${prefs.tone}-${prefs.length}-${currentType}`;
    if (savedInst[comboKey]) finalInstructions += savedInst[comboKey];

    const result = await apiFetch("/generate", {
      type: currentType,
      tone: prefs.tone,
      length: prefs.length,
      customInstructions: finalInstructions.trim(),
      pageData: lastScrapedData,
      cvProfile: data.cvProfile,
    });

    resultMessage.value = result.message || "";
    if (currentType === "email")
      resultSubject.textContent = result.subject || "";
  } catch (err) {
    resultMessage.value = "Something went wrong. Please try again.";
  } finally {
    btnRegenerate.disabled = false;
  }
});

function copyToClipboard(text) {
  navigator.clipboard.writeText(text).then(() => {
    copyToast.classList.remove("hidden");
    setTimeout(() => copyToast.classList.add("hidden"), 2000);
  });
}

// ─── SETTINGS MODAL ───────────────────────────────────────

btnCloseSettings.addEventListener("click", () => {
  modalSettings.classList.add("hidden");
});

btnChangeCvSettings.addEventListener("click", () => {
  cvUploadSettings.click();
});

cvUploadSettings.addEventListener("change", async () => {
  const file = cvUploadSettings.files[0];
  if (!file) return;

  try {
    const text = await extractTextFromFile(file);
    const { profile } = await apiFetch("/parse-cv", { cvText: text });
    profile.filename = file.name;

    await chrome.storage.local.set({ cvProfile: profile });

    cvFilename.textContent = file.name;
    cvBadge.textContent = `✅ CV loaded · ${file.name}`;
    alert("CV updated successfully!");
  } catch (err) {
    alert("Failed to update CV. Please try again.");
  }
});

btnSaveSettings.addEventListener("click", async () => {
  const preferences = {
    tone: settingsTone.value,
    length: settingsLength.value,
  };

  await chrome.storage.local.set({ preferences });

  alert("Settings saved!");
  modalSettings.classList.add("hidden");
});

function renderSavedInstructions(instructions) {
  savedInstructionsList.innerHTML = "";

  const keys = Object.keys(instructions);
  if (keys.length === 0) {
    savedInstructionsList.innerHTML =
      '<div class="empty-state">No saved instructions yet</div>';
    return;
  }

  keys.forEach((key) => {
    const item = document.createElement("div");
    item.className = "instruction-item";

    const label =
      key === "global" ? "For all messages" : `For ${key.replace(/-/g, " + ")}`;

    item.innerHTML = `
      <div class="instruction-item-header">
        <div class="instruction-item-label">${label}</div>
        <div class="instruction-item-actions">
          <button class="edit-instruction" data-key="${key}">Edit</button>
          <button class="remove-instruction danger" data-key="${key}">Remove</button>
        </div>
      </div>
      <div class="instruction-item-text">${instructions[key]}</div>
    `;

    savedInstructionsList.appendChild(item);
  });

  document.querySelectorAll(".edit-instruction").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const key = btn.dataset.key;
      const newValue = prompt("Edit instruction:", instructions[key]);
      if (newValue !== null) {
        const data = await chrome.storage.local.get("savedInstructions");
        const updated = data.savedInstructions || {};
        updated[key] = newValue;
        await chrome.storage.local.set({ savedInstructions: updated });
        renderSavedInstructions(updated);
      }
    });
  });

  document.querySelectorAll(".remove-instruction").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const key = btn.dataset.key;
      if (confirm("Remove this saved instruction?")) {
        const data = await chrome.storage.local.get("savedInstructions");
        const updated = data.savedInstructions || {};
        delete updated[key];
        await chrome.storage.local.set({ savedInstructions: updated });
        renderSavedInstructions(updated);
      }
    });
  });
}

// ─── UTILS ────────────────────────────────────────────────

function extractTextFromFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    if (file.type === "text/plain") {
      reader.onload = (e) => resolve(e.target.result);
      reader.onerror = reject;
      reader.readAsText(file);
    } else if (file.type === "application/pdf") {
      reader.onload = (e) => {
        const base64 = e.target.result.split(",")[1];
        resolve(`__PDF_BASE64__${base64}`);
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    }
  });
}

// ─── START ────────────────────────────────────────────────
init();
