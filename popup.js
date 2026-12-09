const DEFAULT_MAPPING = {
  "rowSelector": "[data-player-row], tr[data-player], .player-row, .jugador-fila, table tr",
  "nameKeywords": "name,nombre,jugador,jugadores,pelotero,player",
  "posKeywords": "pos,pj,posicion,position",
  "abKeywords": "vb,ab,turnos,atbats",
  "rKeywords": "ca,r,c,carreras,runs",
  "hKeywords": "hc,h,hits,imparables",
  "bbKeywords": "bb,boletos,walks",
  "shKeywords": "sh,sac,toque",
  "sfKeywords": "sf,flysac",
  "gpKeywords": "gp,hbp,golpeado",
  "icKeywords": "ic",
  "doublesKeywords": "h2,2b,dobles,doubles",
  "triplesKeywords": "h3,3b,triples",
  "hrKeywords": "hr,jr,homerun,cuadrangulares",
  "rbiKeywords": "ci,rbi,impulsadas",
  "sbKeywords": "br,sb,robadas",
  "orKeywords": "or,cs,outrobando",
  "soKeywords": "k,so,p,ponches,strikeouts",
  "dpKeywords": "dp,gidp,dobleplay",
  "eeKeywords": "ee,roe",
  "avgKeywords": "ave,avg,promedio",
  "awayTeamSelector": "[data-game=\"awayTeam\"], [name*=\"visitante\" i], [name*=\"awayTeam\" i]",
  "homeTeamSelector": "[data-game=\"homeTeam\"], [name*=\"local\" i], [name*=\"homeTeam\" i]",
  "awayRunsSelector": "[data-game=\"awayRuns\"], [name*=\"carrerasVisitante\" i], [name*=\"awayRuns\" i]",
  "homeRunsSelector": "[data-game=\"homeRuns\"], [name*=\"carrerasLocal\" i], [name*=\"homeRuns\" i]"
};

const tabScanBtn = document.getElementById("tabScanBtn");
const tabConfigBtn = document.getElementById("tabConfigBtn");
const panelScan = document.getElementById("panelScan");
const panelConfig = document.getElementById("panelConfig");

const fileInput = document.getElementById("fileInput");
const fileLabel = document.getElementById("fileLabel");
const fileListEl = document.getElementById("fileList");
const clearFilesBtn = document.getElementById("clearFilesBtn");
const extractBtn = document.getElementById("extractBtn");
const statusBox = document.getElementById("statusBox");
const resultSection = document.getElementById("resultSection");
const scoreSummary = document.getElementById("scoreSummary");
const auditBanner = document.getElementById("auditBanner");
const playersTbody = document.getElementById("playersTbody");
const pitchSummary = document.getElementById("pitchSummary");
const fillPageBtn = document.getElementById("fillPageBtn");
const copyJsonBtn = document.getElementById("copyJsonBtn");

const providerSelect = document.getElementById("providerSelect");
const geminiConfigGroup = document.getElementById("geminiConfigGroup");
const mistralConfigGroup = document.getElementById("mistralConfigGroup");
const apiKeyInput = document.getElementById("apiKeyInput");
const modelSelect = document.getElementById("modelSelect");
const mistralKeyInput = document.getElementById("mistralKeyInput");
const mistralModelSelect = document.getElementById("mistralModelSelect");
const saveConfigBtn = document.getElementById("saveConfigBtn");
const configSavedMsg = document.getElementById("configSavedMsg");

let queuedFiles = [];
let extractedData = null;

function updateProviderVisibility() {
  const provider = providerSelect.value === "mistral" ? "mistral" : "gemini";
  geminiConfigGroup.classList.toggle("hidden", provider !== "gemini");
  mistralConfigGroup.classList.toggle("hidden", provider !== "mistral");
}

providerSelect.addEventListener("change", updateProviderVisibility);

function switchTab(tab) {
  const isScan = tab === "scan";
  panelScan.classList.toggle("hidden", !isScan);
  panelConfig.classList.toggle("hidden", isScan);
  tabScanBtn.classList.toggle("active", isScan);
  tabConfigBtn.classList.toggle("active", !isScan);
}

tabScanBtn.addEventListener("click", () => switchTab("scan"));
tabConfigBtn.addEventListener("click", () => switchTab("config"));

function showStatus(el, msg, type) {
  el.textContent = msg;
  el.className = "status " + (type || "");
  el.classList.remove("hidden");
}

function syncFromStorage() {
  chrome.storage.local.get(
    [
      "ocrProvider",
      "geminiApiKey",
      "geminiModel",
      "mistralApiKey",
      "mistralModel",
      "lastExtracted",
      "ocrStatus",
      "ocrMessage"
    ],
    (res) => {
      const normalizedProvider = res.ocrProvider === "mistral" ? "mistral" : "gemini";
      providerSelect.value = normalizedProvider;
      if (res.ocrProvider && res.ocrProvider !== normalizedProvider) {
        chrome.storage.local.set({ ocrProvider: normalizedProvider });
      }
      updateProviderVisibility();
      if (res.geminiApiKey && !apiKeyInput.value) apiKeyInput.value = res.geminiApiKey;
      if (res.mistralApiKey && !mistralKeyInput.value) mistralKeyInput.value = res.mistralApiKey;
      if (res.mistralModel) {
        const validMistral = ["mistral-ocr-latest", "mistral-ocr-2512", "mistral-ocr-2505"];
        mistralModelSelect.value = validMistral.includes(res.mistralModel)
          ? res.mistralModel
          : "mistral-ocr-latest";
      }
      if (res.geminiModel) {
        let normalizedModel = res.geminiModel;
        if (normalizedModel === "gemini-2.5-flash") normalizedModel = "gemini-3.8-flash";
        if (normalizedModel === "gemini-2.5-flash-lite") normalizedModel = "gemini-3.1-flash-lite";
        if (normalizedModel === "gemini-2.5-pro") normalizedModel = "gemini-3.1-pro-preview";
        modelSelect.value = normalizedModel;
        if (normalizedModel !== res.geminiModel) {
          chrome.storage.local.set({ geminiModel: normalizedModel });
        }
      }
      if (res.lastExtracted) {
        extractedData = res.lastExtracted;
        renderResults(extractedData);
      }
      if (res.ocrStatus === "processing") {
        showStatus(statusBox, res.ocrMessage || "Procesando en segundo plano...", "");
      } else if (res.ocrStatus === "done" && res.ocrMessage) {
        showStatus(statusBox, res.ocrMessage, "success");
        chrome.action.setBadgeText({ text: "" });
      } else if (res.ocrStatus === "error" && res.ocrMessage) {
        showStatus(statusBox, res.ocrMessage, "error");
        chrome.action.setBadgeText({ text: "" });
      }
    }
  );
}

syncFromStorage();

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes.lastExtracted?.newValue) {
    extractedData = changes.lastExtracted.newValue;
    renderResults(extractedData);
  }
  if (changes.ocrStatus || changes.ocrMessage) {
    syncFromStorage();
  }
});

saveConfigBtn.addEventListener("click", () => {
  const provider = providerSelect.value === "mistral" ? "mistral" : "gemini";
  const geminiKey = apiKeyInput.value.trim();
  const model = modelSelect.value;
  const mistralKey = mistralKeyInput.value.trim();
  const mistralModel = mistralModelSelect.value || "mistral-ocr-latest";

  if (provider === "gemini" && !geminiKey) {
    showStatus(configSavedMsg, "Ingresa tu API Key de Google AI Studio.", "error");
    return;
  }
  if (provider === "mistral" && !mistralKey) {
    showStatus(configSavedMsg, "Ingresa tu API Key de Mistral AI.", "error");
    return;
  }

  chrome.storage.local.set(
    {
      ocrProvider: provider,
      geminiApiKey: geminiKey,
      geminiModel: model,
      mistralApiKey: mistralKey,
      mistralModel: mistralModel
    },
    () => {
      showStatus(
        configSavedMsg,
        "Configuración guardada localmente en Chrome (Motor activo: " +
          (provider === "mistral" ? "Mistral " + mistralModel : "Gemini") +
          ").",
        "success"
      );
    }
  );
});

async function rotateImageBase64Ext(originalDataUrl, mimeType, rotationDeg) {
  const normDeg = ((rotationDeg % 360) + 360) % 360;
  if (normDeg === 0) {
    return originalDataUrl.includes(",") ? originalDataUrl.split(",")[1] : originalDataUrl;
  }
  return await new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      const swap = normDeg === 90 || normDeg === 270;
      const canvas = document.createElement("canvas");
      canvas.width = swap ? h : w;
      canvas.height = swap ? w : h;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Canvas unavailable"));
        return;
      }
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((normDeg * Math.PI) / 180);
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
      const outMime = mimeType === "image/png" ? "image/png" : "image/jpeg";
      const outUrl =
        outMime === "image/png"
          ? canvas.toDataURL("image/png")
          : canvas.toDataURL("image/jpeg", 0.92);
      resolve(outUrl.includes(",") ? outUrl.split(",")[1] : outUrl);
    };
    img.onerror = () => reject(new Error("No se pudo rotar la imagen."));
    img.src = originalDataUrl;
  });
}

function renderFileList() {
  fileListEl.innerHTML = "";
  if (queuedFiles.length === 0) {
    fileListEl.classList.add("hidden");
    clearFilesBtn.classList.add("hidden");
    fileLabel.textContent = "Subir PDF o imágenes (Local y Visitante)";
    extractBtn.disabled = true;
    return;
  }
  fileListEl.classList.remove("hidden");
  clearFilesBtn.classList.remove("hidden");
  fileLabel.textContent = queuedFiles.length + " archivo(s) listos (clic para agregar más)";
  extractBtn.disabled = false;

  queuedFiles.forEach((f, idx) => {
    const li = document.createElement("li");
    const nameSpan = document.createElement("span");
    nameSpan.className = "file-name";
    nameSpan.textContent = f.name + (f.rotation ? " (" + f.rotation + "°)" : "");
    li.appendChild(nameSpan);

    if (String(f.mimeType || "").startsWith("image/")) {
      const rotBtn = document.createElement("button");
      rotBtn.type = "button";
      rotBtn.className = "btn-rotate";
      rotBtn.textContent = "Girar +90°";
      rotBtn.addEventListener("click", async () => {
        const nextDeg = ((f.rotation || 0) + 90) % 360;
        const rotatedBase64 = await rotateImageBase64Ext(f.originalDataUrl, f.mimeType, nextDeg);
        queuedFiles[idx] = {
          ...f,
          rotation: nextDeg,
          base64: rotatedBase64
        };
        renderFileList();
      });
      li.appendChild(rotBtn);
    }

    fileListEl.appendChild(li);
  });
}

clearFilesBtn.addEventListener("click", () => {
  queuedFiles = [];
  fileInput.value = "";
  renderFileList();
});

fileInput.addEventListener("change", async () => {
  const files = Array.from(fileInput.files || []);
  if (files.length === 0) return;

  for (const file of files) {
    const dataUrl = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.readAsDataURL(file);
    });
    const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
    queuedFiles.push({
      name: file.name,
      mimeType: file.type || (file.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "image/jpeg"),
      originalDataUrl: dataUrl,
      rotation: 0,
      base64,
    });
  }
  fileInput.value = "";
  renderFileList();
});

extractBtn.addEventListener("click", async () => {
  if (queuedFiles.length === 0) return;
  const cfg = await chrome.storage.local.get([
    "ocrProvider",
    "geminiApiKey",
    "mistralApiKey"
  ]);
  const provider = cfg.ocrProvider === "mistral" ? "mistral" : "gemini";
  const missingGemini = provider === "gemini" && !cfg.geminiApiKey;
  const missingMistral = provider === "mistral" && !cfg.mistralApiKey;

  if (missingGemini || missingMistral) {
    showStatus(
      statusBox,
      "Configura primero las credenciales del motor seleccionado en la pestaña API Key.",
      "error"
    );
    switchTab("config");
    return;
  }
  chrome.runtime.sendMessage({ type: "START_OCR", files: queuedFiles });
  showStatus(
    statusBox,
    "OCR iniciado en segundo plano. Ya puedes ir eligiendo tus jugadores en la página web.",
    ""
  );
});

function normalizeTeamName(str) {
  return String(str || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9s]/g, " ")
    .replace(/s+/g, " ")
    .trim();
}

function sameTeam(a, b) {
  const na = normalizeTeamName(a);
  const nb = normalizeTeamName(b);
  if (!na || !nb) return false;
  return na === nb || (na.length >= 3 && nb.includes(na)) || (nb.length >= 3 && na.includes(nb));
}

function sumKey(rows, key) {
  return rows.reduce((acc, r) => acc + Number(r[key] || 0), 0);
}

function buildCrossAuditWarnings(data) {
  const warnings = [];
  const awayName = data.game?.awayTeam || "Visitante";
  const homeName = data.game?.homeTeam || "Local";
  const awayRuns = Number(data.game?.awayRuns ?? 0);
  const homeRuns = Number(data.game?.homeRuns ?? 0);
  const batting = data.batting || [];
  const pitching = data.pitching || [];

  const awayBat = batting.filter((p) => sameTeam(p.team, awayName));
  const homeBat = batting.filter((p) => sameTeam(p.team, homeName));
  const awayPitch = pitching.filter((p) => sameTeam(p.team, awayName));
  const homePitch = pitching.filter((p) => sameTeam(p.team, homeName));

  const useTeamSplit =
    awayBat.length + homeBat.length === batting.length &&
    awayPitch.length + homePitch.length === pitching.length &&
    (awayBat.length > 0 || homeBat.length > 0 || awayPitch.length > 0 || homePitch.length > 0);

  const pairs = useTeamSplit
    ? [
        { label: "Ofensiva " + awayName + " vs Pitcheo " + homeName, bat: awayBat, pitch: homePitch, runs: awayRuns },
        { label: "Ofensiva " + homeName + " vs Pitcheo " + awayName, bat: homeBat, pitch: awayPitch, runs: homeRuns }
      ]
    : [{ label: "Ofensiva vs Pitcheo y Marcador", bat: batting, pitch: pitching, runs: awayRuns + homeRuns }];

  const metrics = [
    ["r", "Carreras (CA/CP)"],
    ["h", "Hits (HC/HP)"],
    ["doubles", "Dobles (H2)"],
    ["triples", "Triples (H3)"],
    ["hr", "Jonrones (HR)"],
    ["bb", "Boletos (BB)"],
    ["gp", "Golpeados (GP)"],
    ["so", "Ponches (K)"],
    ["sh", "SH"],
    ["sf", "SF"]
  ];

  pairs.forEach((pair) => {
    if (pair.bat.length === 0 && pair.pitch.length === 0) return;
    if (pair.bat.length > 0) {
      const batCA = sumKey(pair.bat, "r");
      if (batCA !== pair.runs) {
        warnings.push(pair.label + ": Suma CA (" + batCA + ") vs Marcador (" + pair.runs + ").");
      }
    }
    if (pair.bat.length > 0 && pair.pitch.length > 0) {
      metrics.forEach(([key, label]) => {
        const bVal = sumKey(pair.bat, key);
        const pVal = sumKey(pair.pitch, key);
        if (bVal !== pVal) {
          warnings.push(pair.label + " — " + label + ": Ofensiva (" + bVal + ") vs Pitcheo (" + pVal + ").");
        }
      });
    }
  });

  batting.forEach((b) => {
    const xbh = Number(b.doubles || 0) + Number(b.triples || 0) + Number(b.hr || 0);
    if (xbh > Number(b.h || 0)) {
      warnings.push("Bateador " + b.name + ": H2+H3+HR (" + xbh + ") supera HC (" + Number(b.h || 0) + ").");
    }
  });

  return warnings;
}

function renderResults(data) {
  if (!data || !data.game) return;
  resultSection.classList.remove("hidden");
  const awayRuns = Number(data.game.awayRuns ?? 0);
  const homeRuns = Number(data.game.homeRuns ?? 0);
  scoreSummary.textContent =
    (data.game.awayTeam || "Visitante") +
    " " +
    awayRuns +
    " — " +
    (data.game.homeTeam || "Local") +
    " " +
    homeRuns;

  const batting = data.batting || [];
  const warnings = buildCrossAuditWarnings(data);
  if (auditBanner) {
    auditBanner.classList.remove("hidden", "ok", "warn");
    auditBanner.innerHTML = "";
    if (warnings.length === 0) {
      auditBanner.classList.add("ok");
      auditBanner.textContent =
        "Auditoría Cruzada OK: Ofensiva, Pitcheo y Marcador coinciden en CA/CP, HC/HP, H2, H3, HR, BB, GP y K.";
    } else {
      auditBanner.classList.add("warn");
      const title = document.createElement("div");
      title.style.fontWeight = "700";
      title.style.marginBottom = "4px";
      title.textContent = "Advertencias de Auditoría (" + warnings.length + "):";
      auditBanner.appendChild(title);
      warnings.forEach((w) => {
        const line = document.createElement("div");
        line.textContent = "• " + w;
        auditBanner.appendChild(line);
      });
    }
  }

  playersTbody.textContent = "";
  batting.forEach((p) => {
    const tr = document.createElement("tr");
    const values = [
      String(p.name || ""),
      String(Number(p.ab ?? 0)),
      String(Number(p.r ?? 0)),
      String(Number(p.h ?? 0)),
      String(Number(p.bb ?? 0)),
      String(Number(p.gp ?? 0)),
      String(Number(p.doubles ?? 0)),
      String(Number(p.rbi ?? 0)),
      String(Number(p.so ?? 0))
    ];
    values.forEach((val) => {
      const td = document.createElement("td");
      td.textContent = val;
      tr.appendChild(td);
    });
    playersTbody.appendChild(tr);
  });

  const pitchList = data.pitching || [];
  pitchSummary.textContent =
    "Lanzadores listos para Picheo: " +
    pitchList.length +
    (pitchList.length > 0 ? " (" + pitchList.map((p) => p.name).join(", ") + ")" : "");
}

fillPageBtn.addEventListener("click", async () => {
  if (!extractedData) return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) {
    showStatus(statusBox, "No se encontró una pestaña activa.", "error");
    return;
  }

  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["content.js"]
    });
    const response = await chrome.tabs.sendMessage(tab.id, {
      type: "FILL_BASEBALL_STATS",
      payload: extractedData,
      mapping: DEFAULT_MAPPING
    });
    showStatus(
      statusBox,
      "Ofensiva: " +
        (response?.playersMatched || 0) +
        " jugadores · Picheo: " +
        (response?.pitchersMatched || 0) +
        " lanzadores · " +
        (response?.fieldsFilled || 0) +
        " casillas rellenadas.",
      "success"
    );
  } catch (err) {
    showStatus(statusBox, "No se pudo rellenar esta pestaña: " + err.message, "error");
  }
});

copyJsonBtn.addEventListener("click", async () => {
  if (!extractedData) return;
  await navigator.clipboard.writeText(JSON.stringify(extractedData, null, 2));
  showStatus(statusBox, "JSON copiado al portapapeles.", "success");
});
