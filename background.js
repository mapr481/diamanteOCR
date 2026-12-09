const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    game: {
      type: "OBJECT",
      properties: {
        awayTeam: { type: "STRING" },
        homeTeam: { type: "STRING" },
        awayRuns: { type: "INTEGER" },
        homeRuns: { type: "INTEGER" }
      },
      required: ["awayTeam", "homeTeam", "awayRuns", "homeRuns"]
    },
    tableLayoutCheck: {
      type: "OBJECT",
      properties: {
        battingHeadersLeftToRight: { type: "STRING" },
        expectedBatterCount: { type: "INTEGER" },
        allBatterNamesOrdered: {
          type: "ARRAY",
          items: { type: "STRING" }
        },
        battingTotalsRowSummary: { type: "STRING" },
        pitchingHeadersLeftToRight: { type: "STRING" },
        expectedPitcherCount: { type: "INTEGER" },
        allPitcherNamesOrdered: {
          type: "ARRAY",
          items: { type: "STRING" }
        },
        pitchingTotalsRowSummary: { type: "STRING" },
        crossCheckNotes: { type: "STRING" }
      },
      required: [
        "battingHeadersLeftToRight",
        "expectedBatterCount",
        "allBatterNamesOrdered",
        "battingTotalsRowSummary",
        "pitchingHeadersLeftToRight",
        "expectedPitcherCount",
        "allPitcherNamesOrdered",
        "pitchingTotalsRowSummary",
        "crossCheckNotes"
      ]
    },
    batting: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          order: { type: "INTEGER" },
          team: { type: "STRING" },
          name: { type: "STRING" },
          ab: { type: "INTEGER" },
          r: { type: "INTEGER" },
          h: { type: "INTEGER" },
          bb: { type: "INTEGER" },
          sh: { type: "INTEGER" },
          sf: { type: "INTEGER" },
          gp: { type: "INTEGER" },
          ic: { type: "INTEGER" },
          doubles: { type: "INTEGER" },
          triples: { type: "INTEGER" },
          hr: { type: "INTEGER" },
          rbi: { type: "INTEGER" },
          sb: { type: "INTEGER" },
          or: { type: "INTEGER" },
          so: { type: "INTEGER" },
          dp: { type: "INTEGER" },
          ee: { type: "INTEGER" },
          avg: { type: "STRING" }
        },
        required: ["team", "name", "ab", "r", "h", "bb", "sh", "sf", "gp", "ic", "doubles", "triples", "hr", "rbi", "sb", "or", "so", "dp", "ee", "avg"]
      }
    },
    pitching: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          team: { type: "STRING" },
          name: { type: "STRING" },
          decision: { type: "STRING" },
          ip: { type: "STRING" },
          vbc: { type: "INTEGER" },
          h: { type: "INTEGER" },
          doubles: { type: "INTEGER" },
          triples: { type: "INTEGER" },
          hr: { type: "INTEGER" },
          r: { type: "INTEGER" },
          er: { type: "INTEGER" },
          so: { type: "INTEGER" },
          bb: { type: "INTEGER" },
          sh: { type: "INTEGER" },
          sf: { type: "INTEGER" },
          gp: { type: "INTEGER" },
          ts: { type: "INTEGER" },
          tb: { type: "INTEGER" },
          wp: { type: "INTEGER" },
          bk: { type: "INTEGER" },
          il: { type: "INTEGER" },
          era: { type: "STRING" },
          ji: { type: "BOOLEAN" },
          jr: { type: "BOOLEAN" },
          jc: { type: "BOOLEAN" },
          b: { type: "BOOLEAN" }
        },
        required: ["team", "name", "decision", "ip", "vbc", "h", "doubles", "triples", "hr", "r", "er", "so", "bb", "sh", "sf", "gp", "ts", "tb", "wp", "bk", "il", "era", "ji", "jr", "jc", "b"]
      }
    }
  },
  required: ["game", "tableLayoutCheck", "batting", "pitching"]
};

function normTokenExt(val) {
  return String(val || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function normTextExt(val) {
  return String(val || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function parseIntCellExt(raw) {
  const cleaned = String(raw || "").trim().replace(/[^\d-]/g, "");
  if (!cleaned || cleaned === "-") return 0;
  const n = Number.parseInt(cleaned, 10);
  return Number.isFinite(n) ? n : 0;
}

function cleanCellExt(raw) {
  return String(raw || "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\*\*/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function extractHtmlTablesExt(text) {
  if (!/<table[\s>]/i.test(text)) return text;
  return text.replace(/<table[\s\S]*?<\/table>/gi, (tblHtml) => {
    const trs = tblHtml.match(/<tr[\s\S]*?<\/tr>/gi) || [];
    const lines = [];
    trs.forEach((tr, idx) => {
      const cells = tr.match(/<(td|th)[^>]*>[\s\S]*?<\/\1>/gi) || [];
      if (!cells.length) return;
      const vals = cells.map((c) => cleanCellExt(c).replace(/\|/g, "/"));
      lines.push("| " + vals.join(" | ") + " |");
      if (idx === 0) lines.push("| " + vals.map(() => "---").join(" | ") + " |");
    });
    return lines.length ? "\n" + lines.join("\n") + "\n" : "";
  });
}

function parseMarkdownTablesExt(markdownInput) {
  const normalized = extractHtmlTablesExt(markdownInput);
  const lines = normalized.split(/\r?\n/);
  const tables = [];
  let recentHeading = "";
  let i = 0;

  const splitRow = (line) =>
    line
      .trim()
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split("|")
      .map((c) => cleanCellExt(c));

  const isSep = (line) => {
    const t = line.trim();
    if (!t.includes("-")) return false;
    return t.replace(/[\s|:-]/g, "").length === 0;
  };

  while (i < lines.length) {
    const line = lines[i].trim();
    if (line.startsWith("#") || (/^[A-Za-z0-9ÁÉÍÓÚÑáéíóúñ\s.:/-]{3,80}$/.test(line) && !line.includes("|"))) {
      const cleanH = line.replace(/^#+\s*/, "").trim();
      if (cleanH.length >= 2) recentHeading = cleanH;
    }
    if (line.includes("|")) {
      const block = [];
      while (i < lines.length && lines[i].trim().includes("|")) {
        block.push(lines[i].trim());
        i++;
      }
      const rows = block.filter((l) => !isSep(l)).map(splitRow).filter((r) => r.some(Boolean));
      if (rows.length >= 2) {
        tables.push({ headingContext: recentHeading, headers: rows[0], rows: rows.slice(1) });
      }
      continue;
    }
    i++;
  }
  return tables;
}

const EXT_BATTING_MAP = {
  no: "order", num: "order", orden: "order", ord: "order",
  jugador: "name", jugadores: "name", nombre: "name", pelotero: "name", player: "name", bateador: "name",
  pos: "position", pj: "position", posicion: "position",
  vb: "ab", ab: "ab", turnos: "ab",
  ca: "r", r: "r", c: "r", carreras: "r",
  hc: "h", h: "h", hits: "h",
  bb: "bb", boletos: "bb",
  sh: "sh", sac: "sh", sf: "sf",
  gp: "gp", hbp: "gp", db: "gp", gol: "gp", bgp: "gp", golpeado: "gp",
  ic: "ic", h2: "doubles", "2b": "doubles", dobles: "doubles",
  h3: "triples", "3b": "triples", triples: "triples",
  hr: "hr", ci: "rbi", rbi: "rbi", imp: "rbi",
  br: "sb", sb: "sb", or: "or", cs: "or",
  k: "so", so: "so", ponches: "so",
  dp: "dp", gidp: "dp", ee: "ee", roe: "ee",
  ave: "avg", avg: "avg", prom: "avg"
};

const EXT_PITCHING_MAP = {
  pelotero: "name", lanzador: "name", pitcher: "name", jugador: "name", nombre: "name",
  dec: "decision", decision: "decision",
  w: "g", g: "g", l: "p", p: "p", s: "s", sv: "s",
  ip: "ip", inn: "ip", ilanz: "ip",
  vbc: "vbc", bf: "vbc",
  hp: "h", h: "h", h2: "doubles", "2b": "doubles", h3: "triples", "3b": "triples", hr: "hr",
  cp: "r", r: "r", c: "r", cl: "er", er: "er",
  k: "so", so: "so", bb: "bb", sh: "sh", sf: "sf", gp: "gp", hbp: "gp", db: "gp",
  ts: "ts", tb: "tb", wp: "wp", bk: "bk", il: "il", ibb: "il",
  efec: "era", era: "era", ji: "ji", gs: "ji", jr: "jr", jc: "jc", cg: "jc", b: "b", sho: "b"
};

function parseMarkdownScoresheetExt(markdownText) {
  const tables = parseMarkdownTablesExt(markdownText);
  const game = { awayTeam: "", homeTeam: "", awayRuns: 0, homeRuns: 0 };
  const batting = [];
  const pitching = [];
  let batTableIdx = 0;
  let pitchTableIdx = 0;

  const isSkipRow = (name) => {
    const n = normTextExt(name);
    return !n || /^(total|totales|totals|subtotal|sub total|equipo|jugador|jugadores|pelotero|lanzador|\d+)$/.test(n);
  };

  const inferTeam = (heading, idx) => {
    const cleaned = String(heading || "")
      .replace(/^#+\s*/i, "")
      .replace(/^\d+\s*/, "")
      .replace(/^(ofensiva|bateo|batting|picheo|pitcheo|pitching|box\s*score)\s*[:-]?\s*/i, "")
      .trim();
    if (cleaned.length >= 2 && !/^(tabla|table|page|pagina|documento)\s*\d*/i.test(cleaned)) {
      return cleaned;
    }
    return idx % 2 === 0 ? "Visitante" : "Local";
  };

  for (const tbl of tables) {
    const tokens = tbl.headers.map(normTokenExt).filter(Boolean);
    const set = new Set(tokens);
    const hasPitchOnly = set.has("ip") || set.has("vbc") || set.has("efec") || set.has("era") || set.has("ilanz");
    const hasPitch = hasPitchOnly || set.has("cl") || set.has("cp") || set.has("hp");
    const hasBat = set.has("vb") || set.has("ab") || set.has("ca") || set.has("hc") || set.has("ci") || set.has("rbi");
    const isLinescore = (set.has("1") && set.has("2") && set.has("3")) || (set.has("c") && set.has("h") && set.has("e"));

    if (isLinescore && !hasBat && !hasPitch) {
      const che = tbl.headers.map(normTokenExt);
      const rIdx = che.findIndex((h) => h === "c" || h === "r" || h === "carreras");
      const teamRows = tbl.rows.filter((r) => r[0] && !/^(equipo|team|innings|entrada)/i.test(normTextExt(r[0])));
      if (teamRows.length >= 2) {
        if (!game.awayTeam) game.awayTeam = teamRows[0][0];
        if (!game.homeTeam) game.homeTeam = teamRows[1][0];
        if (rIdx >= 0) {
          game.awayRuns = parseIntCellExt(teamRows[0][rIdx]);
          game.homeRuns = parseIntCellExt(teamRows[1][rIdx]);
        }
      }
      continue;
    }

    if (hasBat && !hasPitchOnly && (!hasPitch || set.has("vb") || set.has("ci"))) {
      const teamName = inferTeam(tbl.headingContext, batTableIdx);
      if (batTableIdx === 0 && !game.awayTeam && teamName !== "Visitante") game.awayTeam = teamName;
      if (batTableIdx === 1 && !game.homeTeam && teamName !== "Local") game.homeTeam = teamName;

      const colMap = new Map();
      let nameCol = -1;
      tbl.headers.forEach((h, idx) => {
        const mapped = EXT_BATTING_MAP[normTokenExt(h)];
        if (mapped) {
          colMap.set(idx, mapped);
          if (mapped === "name" && nameCol === -1) nameCol = idx;
        }
      });
      if (nameCol === -1) nameCol = tbl.headers.length > 1 && /^\d*$/.test(tbl.rows[0]?.[0] || "") ? 1 : 0;

      let ord = 1;
      for (const row of tbl.rows) {
        const rawName = (row[nameCol] || "").replace(/^\d+\s*[-.)]\s*/, "").trim();
        if (isSkipRow(rawName)) continue;
        const stat = {
          order: ord++,
          team: teamName,
          name: rawName,
          ab: 0, r: 0, h: 0, bb: 0, sh: 0, sf: 0, gp: 0, ic: 0,
          doubles: 0, triples: 0, hr: 0, rbi: 0, sb: 0, or: 0, so: 0, dp: 0, ee: 0, avg: ".000"
        };
        colMap.forEach((field, cIdx) => {
          if (cIdx === nameCol || cIdx >= row.length) return;
          const val = row[cIdx] || "";
          if (field === "order") {
            const pOrd = parseIntCellExt(val);
            if (pOrd > 0) stat.order = pOrd;
          } else if (field === "avg") {
            stat.avg = val || ".000";
          } else if (field !== "name" && field !== "position") {
            stat[field] = parseIntCellExt(val);
          }
        });
        batting.push(stat);
      }
      batTableIdx++;
      continue;
    }

    if (hasPitch) {
      const teamName = inferTeam(tbl.headingContext, pitchTableIdx);
      const colMap = new Map();
      let nameCol = -1;
      tbl.headers.forEach((h, idx) => {
        const mapped = EXT_PITCHING_MAP[normTokenExt(h)];
        if (mapped) {
          colMap.set(idx, mapped);
          if (mapped === "name" && nameCol === -1) nameCol = idx;
        }
      });
      if (nameCol === -1) nameCol = 0;

      for (const row of tbl.rows) {
        const rawName = (row[nameCol] || "").replace(/^\d+\s*[-.)]\s*/, "").trim();
        if (isSkipRow(rawName)) continue;
        const stat = {
          team: teamName,
          name: rawName,
          decision: "", ip: "0.0", vbc: 0, h: 0, doubles: 0, triples: 0, hr: 0,
          r: 0, er: 0, so: 0, bb: 0, sh: 0, sf: 0, gp: 0, ts: 0, tb: 0,
          wp: 0, bk: 0, il: 0, era: "0.00", ji: false, jr: false, jc: false, b: false
        };
        colMap.forEach((field, cIdx) => {
          if (cIdx === nameCol || cIdx >= row.length) return;
          const val = (row[cIdx] || "").trim();
          const low = normTextExt(val);
          if (field === "ip") stat.ip = val || "0.0";
          else if (field === "era") stat.era = val || "0.00";
          else if (field === "decision") stat.decision = val.toUpperCase();
          else if (field === "g") { if (["1", "x", "si", "w", "g"].includes(low)) stat.decision = "W"; }
          else if (field === "p") { if (["1", "x", "si", "l", "p"].includes(low)) stat.decision = "L"; }
          else if (field === "s") { if (["1", "x", "si", "s", "sv"].includes(low)) stat.decision = "S"; }
          else if (["ji", "jr", "jc", "b"].includes(field)) stat[field] = ["1", "x", "si", "true", "✓"].includes(low);
          else if (field !== "name") stat[field] = parseIntCellExt(val);
        });
        pitching.push(stat);
      }
      pitchTableIdx++;
    }
  }

  if (!game.awayTeam) game.awayTeam = "Visitante";
  if (!game.homeTeam) game.homeTeam = "Local";
  if (game.awayRuns === 0 && game.homeRuns === 0 && batting.length > 0) {
    game.awayRuns = batting.filter((b) => normTextExt(b.team) === normTextExt(game.awayTeam)).reduce((s, b) => s + b.r, 0);
    game.homeRuns = batting.filter((b) => normTextExt(b.team) === normTextExt(game.homeTeam)).reduce((s, b) => s + b.r, 0);
  }
  return { game, batting, pitching };
}

function formatMistralPagesMarkdownExt(pages, fileName) {
  const parts = ["## Documento: " + fileName];
  (pages || []).forEach((page) => {
    let md = String(page?.markdown || "");
    if (Array.isArray(page?.tables) && page.tables.length > 0) {
      page.tables.forEach((tbl) => {
        if (tbl?.id && tbl?.content) {
          const escapedId = String(tbl.id).replace(/[.*+?^$(){}|[\]\\]/g, "\\$&");
          const linkPattern = new RegExp("\\[[^\\]]*" + escapedId + "[^\\]]*\\]\\(" + escapedId + "\\)", "g");
          if (linkPattern.test(md)) {
            md = md.replace(linkPattern, "\n" + tbl.content + "\n");
          } else if (!md.includes(tbl.content)) {
            md += "\n\n" + tbl.content;
          }
        }
      });
    }
    if (md.trim()) {
      parts.push(md.trim());
    }
  });
  return parts.join("\n\n");
}

async function runMistralOcrExt(files, mistralApiKey, requestedModel) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const allowedModels = ["mistral-ocr-latest", "mistral-ocr-2512", "mistral-ocr-2505"];
  const cleanModel = allowedModels.includes(requestedModel) ? requestedModel : "mistral-ocr-latest";
  const modelChain = [cleanModel].concat(allowedModels.filter((m) => m !== cleanModel));
  let finalModel = cleanModel;

  const docMarkdowns = await Promise.all(
    files.map(async (f, idx) => {
      const cleanBase64 = String(f.base64 || "").includes(",")
        ? String(f.base64).split(",")[1]
        : String(f.base64 || "");
      const isPdf = f.mimeType === "application/pdf";
      const normalizedMime = f.mimeType === "image/jpg" ? "image/jpeg" : f.mimeType || "image/jpeg";
      const dataUrl = "data:" + normalizedMime + ";base64," + cleanBase64;
      const documentPayload = isPdf
        ? { type: "document_url", document_url: dataUrl }
        : { type: "image_url", image_url: dataUrl };

      let lastErr = "Error desconocido en Mistral OCR.";
      for (let i = 0; i < modelChain.length; i++) {
        const targetModel = modelChain[i];
        if (i > 0) {
          await chrome.storage.local.set({
            ocrStatus: "processing",
            ocrMessage:
              "Hoja " + (idx + 1) + "/" + files.length + ": reintentando Mistral con " + targetModel + "..."
          });
          await sleep(900);
        }

        const res = await fetch("https://api.mistral.ai/v1/ocr", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + mistralApiKey
          },
          body: JSON.stringify({
            model: targetModel,
            document: documentPayload,
            table_format: "markdown",
            include_image_base64: false
          })
        });

        const json = await res.json().catch(() => ({}));
        if (res.ok && Array.isArray(json.pages)) {
          finalModel = targetModel;
          return formatMistralPagesMarkdownExt(json.pages, f.name);
        }

        lastErr =
          json?.error?.message ||
          json?.message ||
          (typeof json?.detail === "string" ? json.detail : "") ||
          "Error Mistral OCR HTTP " + res.status;

        if (res.status === 401 || res.status === 403) {
          throw new Error("API Key de Mistral inválida o sin permisos.");
        }

        const canRetry =
          res.status === 404 ||
          res.status === 422 ||
          res.status === 429 ||
          res.status === 502 ||
          res.status === 503;

        if (!canRetry || i === modelChain.length - 1) {
          if (res.status === 429) {
            throw new Error("Límite de solicitudes alcanzado en Mistral OCR (429). Espera unos segundos y reintenta.");
          }
          if (res.status === 502 || res.status === 503) {
            throw new Error("Alta demanda temporal en Mistral OCR (503). Intenta de nuevo en unos segundos.");
          }
          throw new Error(lastErr);
        }
      }
      throw new Error(lastErr);
    })
  );

  return {
    markdown: docMarkdowns.join("\n\n---\n\n"),
    usedModel: finalModel
  };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "START_OCR") return;
  runBackgroundOcr(message.files || []);
  sendResponse({ started: true });
  return false;
});

async function runBackgroundOcr(files) {
  const {
    ocrProvider,
    geminiApiKey,
    geminiModel,
    mistralApiKey,
    mistralModel
  } = await chrome.storage.local.get([
    "ocrProvider",
    "geminiApiKey",
    "geminiModel",
    "mistralApiKey",
    "mistralModel"
  ]);

  const activeProvider = ocrProvider === "mistral" ? "mistral" : "gemini";
  if (ocrProvider && ocrProvider !== activeProvider) {
    await chrome.storage.local.set({ ocrProvider: activeProvider });
  }

  if (activeProvider === "gemini" && !geminiApiKey) {
    await chrome.storage.local.set({
      ocrStatus: "error",
      ocrMessage: "Configura primero tu API Key de Gemini en la pestaña API Key."
    });
    return;
  }
  if (activeProvider === "mistral" && !mistralApiKey) {
    await chrome.storage.local.set({
      ocrStatus: "error",
      ocrMessage: "Configura primero tu API Key de Mistral OCR en la pestaña API Key."
    });
    return;
  }

  const migrateModel = (m) => {
    if (!m || m === "gemini-2.5-flash") return "gemini-3.8-flash";
    if (m === "gemini-2.5-flash-lite") return "gemini-3.1-flash-lite";
    if (m === "gemini-2.5-pro") return "gemini-3.1-pro-preview";
    return m;
  };
  const primaryModel = migrateModel(geminiModel);
  if (geminiModel && primaryModel !== geminiModel) {
    await chrome.storage.local.set({ geminiModel: primaryModel });
  }

  const allowedMistralModels = ["mistral-ocr-latest", "mistral-ocr-2512", "mistral-ocr-2505"];
  const activeMistralModel = allowedMistralModels.includes(mistralModel)
    ? mistralModel
    : "mistral-ocr-latest";

  const providerDisplay = activeProvider === "mistral" ? "Mistral (" + activeMistralModel + ")" : primaryModel;
  await chrome.storage.local.set({
    ocrStatus: "processing",
    ocrMessage: "Procesando " + files.length + " archivo(s) con " + providerDisplay + " en segundo plano..."
  });
  chrome.action.setBadgeText({ text: "..." });
  chrome.action.setBadgeBackgroundColor({ color: "#0f172a" });

  try {
    const baseGenerationConfig = {
      responseMimeType: "application/json",
      responseSchema: RESPONSE_SCHEMA
    };

    const SYSTEM_TEXT =
      "Eres un extractor OCR de altísima precisión para planillas oficiales de béisbol y sóftbol. " +
      "1) COMPLETITUD TOTAL (PROHIBIDO OMITIR JUGADORES): Recorre TODAS las filas de bateo y pitcheo desde la línea 1 hasta la última fila antes de TOTALES (incluyendo titulares, suplentes, bateadores emergentes, corredores emergentes, jugadores tras líneas divisorias y jugadores con 0 VB o todo en 0). Si el PDF tiene varias páginas, léelas todas. Primero lista en tableLayoutCheck todos los nombres visibles en allBatterNamesOrdered y allPitcherNamesOrdered junto con expectedBatterCount y expectedPitcherCount, y genera un objeto por CADA uno. " +
      "2) ALINEACIÓN VERTICAL ESTRICTA: Sigue las líneas verticales de cada casilla. Vacío/punto/'-' vale 0; NUNCA desplaces números a la izquierda. Si un jugador tiene VB=2, CA=1, HC vacío, BB vacío y 1 en GP/HBP/DB, debe quedar ab=2, r=1, h=0, bb=0, gp=1. " +
      "3) EQUIVALENCIAS: Golpeado (gp) puede aparecer como GP, G, HBP, HP, DB o GOL; NUNCA lo confundas con BB ni HC. Si hay casillas por inning, verifica cada jugada contra los totales de la fila. " +
      "4) VERIFICACIÓN CRUZADA: Comprueba que sum(CA)===marcador===sum(CP rival), HC=HP, H2=H2, H3=H3, HR=HR, BB=BB, GP=GP, K=K y que coincida con la fila TOTALES. Omite defensiva.";

    const makeBody = (part, promptText, thinkingConfigObj) => ({
      systemInstruction: { parts: [{ text: SYSTEM_TEXT }] },
      contents: [{ parts: [part, { text: promptText }] }],
      generationConfig: thinkingConfigObj
        ? { ...baseGenerationConfig, thinkingConfig: thinkingConfigObj }
        : baseGenerationConfig
    });

    const getThinkingConfigForModel = (targetModel) => {
      if (targetModel === "gemini-3.1-pro-preview") {
        return { thinkingLevel: "MEDIUM" };
      }
      if (targetModel === "gemini-3.8-flash" || targetModel === "gemini-4-hydrogen") {
        return { thinkingLevel: "LOW" };
      }
      return null;
    };

    const callModel = async (targetModel, part, promptText) => {
      const endpoint =
        "https://generativelanguage.googleapis.com/v1beta/models/" +
        encodeURIComponent(targetModel) +
        ":generateContent?key=" +
        encodeURIComponent(geminiApiKey);
      const thinkingCfg = getThinkingConfigForModel(targetModel);
      let res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(makeBody(part, promptText, thinkingCfg))
      });
      let json = await res.json().catch(() => ({}));
      if (!res.ok && res.status === 400 && thinkingCfg) {
        res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(makeBody(part, promptText, null))
        });
        json = await res.json().catch(() => ({}));
      }
      return { ok: res.ok, status: res.status, json };
    };

    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const retryPlan =
      primaryModel === "gemini-3.1-flash-lite"
        ? [
            { model: "gemini-3.1-flash-lite", delayMs: 0 },
            { model: "gemini-3.8-flash", delayMs: 1500 },
            { model: "gemini-3.1-flash-lite", delayMs: 3200 }
          ]
        : primaryModel === "gemini-3.1-pro-preview"
          ? [
              { model: "gemini-3.1-pro-preview", delayMs: 0 },
              { model: "gemini-3.8-flash", delayMs: 1200 },
              { model: "gemini-3.1-flash-lite", delayMs: 2500 },
              { model: "gemini-4-hydrogen", delayMs: 4000 }
            ]
          : [
              { model: primaryModel, delayMs: 0 },
              { model: "gemini-3.1-flash-lite", delayMs: 1500 },
              { model: "gemini-4-hydrogen", delayMs: 2800 },
              { model: "gemini-3.1-flash-lite", delayMs: 4200 }
            ];

    let usedModel = primaryModel;

    const runWithRetry = async (part, promptText, sheetIdx) => {
      let result = null;
      for (let i = 0; i < retryPlan.length; i++) {
        const step = retryPlan[i];
        if (step.delayMs > 0) {
          await chrome.storage.local.set({
            ocrStatus: "processing",
            ocrMessage:
              "Hoja " + (sheetIdx + 1) + "/" + files.length + ": cambiando/reintentando con " + step.model + "..."
          });
          await sleep(step.delayMs);
        }
        usedModel = step.model;
        result = await callModel(step.model, part, promptText);
        if (result.ok) {
          const txt = result.json?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
          return JSON.parse(txt);
        }
        const errText = String(result.json?.error?.message || "").toLowerCase();
        const isTransientOrDeprecated =
          result.status === 429 ||
          result.status === 503 ||
          result.status === 404 ||
          errText.includes("no longer available") ||
          errText.includes("not found") ||
          errText.includes("high demand") ||
          errText.includes("overloaded") ||
          errText.includes("unavailable") ||
          errText.includes("quota") ||
          errText.includes("resource_exhausted");
        if (!isTransientOrDeprecated) break;
      }
      if (result?.status === 503) {
        throw new Error(
          "Alta demanda temporal en Gemini (503) tras varios reintentos automáticos. Intenta nuevamente en unos segundos."
        );
      }
      throw new Error(result?.json?.error?.message || "Error HTTP " + (result?.status || 500));
    };

    const normName = (s) =>
      String(s || "")
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim();

    if (activeProvider === "mistral") {
      const mistralRes = await runMistralOcrExt(files, mistralApiKey, activeMistralModel);
      let data = null;

      if (geminiApiKey) {
        try {
          const textEndpoint =
            "https://generativelanguage.googleapis.com/v1beta/models/" +
            encodeURIComponent("gemini-3.8-flash") +
            ":generateContent?key=" +
            encodeURIComponent(geminiApiKey);
          const textRes = await fetch(textEndpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: SYSTEM_TEXT }] },
              contents: [
                {
                  parts: [
                    {
                      text:
                        "Convierte estas tablas exactas extraídas por Mistral OCR (" +
                        mistralRes.usedModel +
                        ") al JSON de béisbol sin omitir jugadores ni mover columnas vacías (=0):\n\n" +
                        mistralRes.markdown
                    }
                  ]
                }
              ],
              generationConfig: { ...baseGenerationConfig, thinkingConfig: { thinkingLevel: "LOW" } }
            })
          });
          if (textRes.ok) {
            const textJson = await textRes.json();
            const parsed = JSON.parse(textJson?.candidates?.[0]?.content?.parts?.[0]?.text || "{}");
            if ((parsed?.batting?.length || 0) > 0 || (parsed?.pitching?.length || 0) > 0) {
              data = parsed;
            }
          }
        } catch (_e) {
          // Fall back to deterministic parser
        }
      }

      if (!data) {
        data = parseMarkdownScoresheetExt(mistralRes.markdown);
      }

      await chrome.storage.local.set({
        ocrStatus: "done",
        ocrMessage:
          "Listo (Mistral " +
          mistralRes.usedModel +
          "): " +
          (data.batting?.length || 0) +
          " bateadores y " +
          (data.pitching?.length || 0) +
          " lanzadores detectados.",
        lastExtracted: data
      });
      chrome.action.setBadgeText({ text: "OK" });
      chrome.action.setBadgeBackgroundColor({ color: "#15803d" });
      return;
    }

    await chrome.storage.local.set({
      ocrStatus: "processing",
      ocrMessage:
        "Analizando " + files.length + " archivo(s) con " + primaryModel + " en segundo plano..."
    });

    const perSheet = await Promise.all(
      files.map(async (f, fIdx) => {
        const part = { inline_data: { mime_type: f.mimeType, data: f.base64 } };
        const p1 =
          "Analiza esta planilla o PDF (" + f.name + "). Primero lista en tableLayoutCheck TODOS los nombres visibles (allBatterNamesOrdered, allPitcherNamesOrdered), conteos exactos y fila TOTALES. Luego extrae ABSOLUTAMENTE TODOS los bateadores (titulares, suplentes, emergentes y con 0 VB) y lanzadores sin omitir ninguno.";
        let sheet = await runWithRetry(part, p1, fIdx);

        const listedBat = Array.isArray(sheet?.tableLayoutCheck?.allBatterNamesOrdered)
          ? sheet.tableLayoutCheck.allBatterNamesOrdered.filter(Boolean)
          : [];
        const expBat = Math.max(Number(sheet?.tableLayoutCheck?.expectedBatterCount || 0), listedBat.length);
        const expPitch = Math.max(
          Number(sheet?.tableLayoutCheck?.expectedPitcherCount || 0),
          Array.isArray(sheet?.tableLayoutCheck?.allPitcherNamesOrdered)
            ? sheet.tableLayoutCheck.allPitcherNamesOrdered.length
            : 0
        );
        const gotBatSet = new Set((sheet?.batting || []).map((b) => normName(b.name)));
        const missingBat = listedBat.filter((n) => !gotBatSet.has(normName(n)));

        if (
          (expBat > 0 && (sheet?.batting?.length || 0) < expBat) ||
          (expPitch > 0 && (sheet?.pitching?.length || 0) < expPitch) ||
          missingBat.length > 0
        ) {
          const p2 =
            "AUDITORÍA DE COMPLETITUD (PASO 2): Faltaron jugadores respecto al inventario (" +
            (sheet?.batting?.length || 0) +
            "/" +
            expBat +
            " bateadores). Faltantes: " +
            (missingBat.join(", ") || "revisa filas finales/emergentes") +
            ". Devuelve el JSON completo con TODOS los jugadores y columnas alineadas.";
          try {
            const repaired = await runWithRetry(part, p2, fIdx);
            if ((repaired?.batting?.length || 0) >= (sheet?.batting?.length || 0)) {
              sheet = repaired;
            }
          } catch (_e) {
            // keep pass 1
          }
        }

        return sheet;
      })
    );

    const mergedGame = { awayTeam: "", homeTeam: "", awayRuns: 0, homeRuns: 0 };
    const batMap = new Map();
    const pitchMap = new Map();

    perSheet.forEach((s) => {
      const g = s?.game || {};
      if (!mergedGame.awayTeam && g.awayTeam) mergedGame.awayTeam = g.awayTeam;
      if (!mergedGame.homeTeam && g.homeTeam) mergedGame.homeTeam = g.homeTeam;
      if (Number(g.awayRuns || 0) > mergedGame.awayRuns) mergedGame.awayRuns = Number(g.awayRuns);
      if (Number(g.homeRuns || 0) > mergedGame.homeRuns) mergedGame.homeRuns = Number(g.homeRuns);

      (s?.batting || []).forEach((b) => {
        const k = normName(b.team) + "::" + normName(b.name);
        if (!normName(b.name)) return;
        const prev = batMap.get(k);
        if (!prev || Number(b.ab || 0) + Number(b.bb || 0) + Number(b.gp || 0) > Number(prev.ab || 0) + Number(prev.bb || 0) + Number(prev.gp || 0)) {
          batMap.set(k, b);
        }
      });

      (s?.pitching || []).forEach((p) => {
        const k = normName(p.team) + "::" + normName(p.name);
        if (!normName(p.name)) return;
        const prev = pitchMap.get(k);
        if (!prev || Number(p.vbc || 0) + Number(p.so || 0) > Number(prev.vbc || 0) + Number(prev.so || 0)) {
          pitchMap.set(k, p);
        }
      });
    });

    const data = {
      game: mergedGame,
      batting: Array.from(batMap.values()),
      pitching: Array.from(pitchMap.values())
    };
    const fallbackNote = usedModel !== primaryModel ? " (respaldo automático: " + usedModel + ")" : "";
    await chrome.storage.local.set({
      ocrStatus: "done",
      ocrMessage:
        "Listo" +
        fallbackNote +
        ": " +
        (data.batting?.length || 0) +
        " bateadores y " +
        (data.pitching?.length || 0) +
        " lanzadores detectados.",
      lastExtracted: data
    });
    chrome.action.setBadgeText({ text: "OK" });
    chrome.action.setBadgeBackgroundColor({ color: "#15803d" });
  } catch (err) {
    await chrome.storage.local.set({
      ocrStatus: "error",
      ocrMessage: "Error OCR: " + err.message
    });
    chrome.action.setBadgeText({ text: "ERR" });
    chrome.action.setBadgeBackgroundColor({ color: "#dc2626" });
  }
}
