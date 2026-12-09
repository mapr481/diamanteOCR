(function () {
  if (window.__diamanteOcrInstalled) return;
  window.__diamanteOcrInstalled = true;

  function setNativeInputValue(el, value) {
    const proto =
      el.tagName === "SELECT"
        ? HTMLSelectElement.prototype
        : el.tagName === "TEXTAREA"
          ? HTMLTextAreaElement.prototype
          : HTMLInputElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(proto, "value");
    if (descriptor && descriptor.set) {
      descriptor.set.call(el, value);
    } else {
      el.value = value;
    }
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.dispatchEvent(new Event("blur", { bubbles: true }));
  }

  function setCheckboxState(el, checked) {
    if (el.checked !== checked) {
      el.checked = checked;
      el.dispatchEvent(new Event("change", { bubbles: true }));
      el.dispatchEvent(new Event("click", { bubbles: true }));
    }
  }

  function normalizeText(value) {
    return String(value || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function tokenizeAttribute(value) {
    return String(value || "")
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .split(/[^a-z0-9]+/)
      .filter(Boolean);
  }

  function parseKeywords(rawKeywords) {
    return String(rawKeywords || "")
      .split(",")
      .map((k) => normalizeText(k).replace(/[^a-z0-9]/g, ""))
      .filter(Boolean);
  }

  function fieldMatchesKeywords(el, rawKeywords) {
    const keywords = parseKeywords(rawKeywords);
    const dataStat = el.getAttribute("data-stat");
    if (dataStat) {
      const cleanStat = normalizeText(dataStat).replace(/[^a-z0-9]/g, "");
      return keywords.includes(cleanStat);
    }
    const attrs = [
      el.getAttribute("name"),
      el.getAttribute("id"),
      el.getAttribute("placeholder"),
      el.getAttribute("aria-label")
    ].filter(Boolean);

    for (const attr of attrs) {
      const tokens = tokenizeAttribute(attr);
      if (keywords.some((kw) => tokens.includes(kw))) return true;
    }
    return false;
  }

  function cleanPlayerName(raw) {
    return normalizeText(raw)
      .replace(/^\d+\s*[-–:]\s*/, "")
      .replace(/\([^)]*\)/g, " ")
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function scorePlayerMatch(pageName, ocrName) {
    const a = cleanPlayerName(pageName);
    const b = cleanPlayerName(ocrName);
    if (!a || !b) return 0;
    if (a === b) return 100;

    const tokensA = a.split(" ").filter(Boolean);
    const tokensB = b.split(" ").filter(Boolean);
    if (!tokensA.length || !tokensB.length) return 0;

    const lastA = tokensA[tokensA.length - 1];
    const lastB = tokensB[tokensB.length - 1];
    if (lastA === lastB && lastA.length >= 2) {
      if (tokensA[0][0] === tokensB[0][0]) return 90;
      return 75;
    }

    if ((tokensA.includes(lastB) && lastB.length >= 3) || (tokensB.includes(lastA) && lastA.length >= 3)) {
      return 70;
    }

    const sharedLong = tokensA.filter((t) => t.length >= 4 && tokensB.includes(t));
    return sharedLong.length > 0 ? 60 : 0;
  }

  function findBestMatch(pagePlayerName, list) {
    let best = null;
    let bestScore = 0;
    for (const item of list) {
      const s = scorePlayerMatch(pagePlayerName, item.name);
      if (s > bestScore) {
        bestScore = s;
        best = item;
      }
    }
    return bestScore >= 60 ? best : null;
  }

  const PITCHING_HEADER_ALIASES = [
    ["ip", ["ip", "inn"]],
    ["vbc", ["vbc", "bf", "ab"]],
    ["h", ["hp", "h"]],
    ["doubles", ["h2", "2b"]],
    ["triples", ["h3", "3b"]],
    ["hr", ["hr"]],
    ["r", ["cp", "r"]],
    ["er", ["cl", "er"]],
    ["so", ["k", "so"]],
    ["bb", ["bb"]],
    ["sh", ["sh"]],
    ["sf", ["sf"]],
    ["gp", ["gp", "hbp"]],
    ["ts", ["ts"]],
    ["tb", ["tb"]],
    ["wp", ["wp"]],
    ["bk", ["bk"]],
    ["il", ["il", "ibb"]],
    ["ji", ["ji", "gs"]],
    ["jr", ["jr"]],
    ["jc", ["jc", "cg"]],
    ["b", ["b", "sho"]],
    ["g", ["g", "w"]],
    ["p", ["p", "l"]],
    ["s", ["s", "sv"]]
  ];

  function getRowCellsByGridX(row) {
    const map = new Map();
    let gridX = 0;
    for (const cell of Array.from(row.children)) {
      const span = Math.max(1, Number(cell.colSpan || 1));
      map.set(gridX, cell);
      gridX += span;
    }
    return map;
  }

  function buildZoneHeaderMaps(row, battingPairs) {
    const empty = { battingCols: new Map(), pitchingCols: new Map(), pitcherNameGridX: null };
    const table = row.closest("table");
    if (!table) return empty;

    const allRows = Array.from(table.querySelectorAll("tr"));
    const rowIdx = allRows.indexOf(row);
    if (rowIdx <= 0) return empty;

    const bannerZones = new Map();
    for (let i = rowIdx - 1; i >= 0; i--) {
      const candidate = allRows[i];
      if (candidate.querySelector("input, select")) continue;
      const text = normalizeText(candidate.textContent || "");
      if (text.includes("ofensiva") && (text.includes("defensiva") || text.includes("picheo"))) {
        let x = 0;
        for (const cell of Array.from(candidate.children)) {
          const span = Math.max(1, Number(cell.colSpan || 1));
          const cellLabel = normalizeText(cell.textContent || "");
          let z = null;
          if (cellLabel.includes("ofensiva")) z = "ofensiva";
          else if (cellLabel.includes("defensiva")) z = "defensiva";
          else if (cellLabel.includes("picheo") || cellLabel.includes("pitcheo")) z = "picheo";
          if (z) {
            for (let offset = 0; offset < span; offset++) bannerZones.set(x + offset, z);
          }
          x += span;
        }
        break;
      }
    }

    for (let i = rowIdx - 1; i >= 0; i--) {
      const candidateRow = allRows[i];
      if (candidateRow.querySelector("input, select")) continue;
      const cells = Array.from(candidateRow.children);

      let fallbackZone = "ofensiva";
      const tempBat = new Map();
      const tempPitch = new Map();
      let tempPitcherNameGridX = null;

      let gridX = 0;
      for (const cell of cells) {
        const span = Math.max(1, Number(cell.colSpan || 1));
        const label = normalizeText(cell.textContent || "").replace(/[^a-z0-9]/g, "");

        if (label === "jugadores" || label === "vb") {
          fallbackZone = "ofensiva";
        } else if (label === "jugador" || label === "po" || label === "pdf") {
          fallbackZone = "defensiva";
        } else if (label === "pelotero") {
          fallbackZone = "picheo";
          tempPitcherNameGridX = gridX;
        } else if (label === "ip" || label === "vbc") {
          fallbackZone = "picheo";
        }

        const activeZone = bannerZones.get(gridX) || fallbackZone;

        if (label && activeZone !== "defensiva") {
          if (activeZone === "ofensiva") {
            for (const [statKey, rawKeywords] of battingPairs) {
              if (parseKeywords(rawKeywords).includes(label)) {
                tempBat.set(gridX, statKey);
                break;
              }
            }
          } else if (activeZone === "picheo") {
            if (label === "pelotero") {
              tempPitcherNameGridX = gridX;
            } else {
              for (const [pitchKey, aliases] of PITCHING_HEADER_ALIASES) {
                if (aliases.includes(label)) {
                  tempPitch.set(gridX, pitchKey);
                  break;
                }
              }
            }
          }
        }

        gridX += span;
      }

      if (tempBat.size >= 3 || tempPitch.size >= 3) {
        return {
          battingCols: tempBat,
          pitchingCols: tempPitch,
          pitcherNameGridX: tempPitcherNameGridX
        };
      }
    }
    return empty;
  }

  function extractPlayerNameFromRow(row, mapping) {
    const controls = Array.from(row.querySelectorAll("input, select, textarea"));
    const nameInput = controls.find(
      (el) =>
        el.tagName === "INPUT" &&
        el.type !== "checkbox" &&
        el.type !== "radio" &&
        el.type !== "number" &&
        fieldMatchesKeywords(el, mapping.nameKeywords)
    );
    if (nameInput) {
      return { name: String(nameInput.value || "").trim(), nameElement: nameInput };
    }

    const selects = controls.filter((el) => el.tagName === "SELECT");
    const explicitSelect = selects.find((sel) => fieldMatchesKeywords(sel, mapping.nameKeywords));
    const playerSelect =
      explicitSelect ||
      selects.find((sel) => {
        const text = (sel.selectedOptions && sel.selectedOptions[0] && sel.selectedOptions[0].text) || "";
        return text.includes("-") || text.trim().split(/\s+/).length >= 2;
      });

    if (playerSelect) {
      const text = (playerSelect.selectedOptions && playerSelect.selectedOptions[0] && playerSelect.selectedOptions[0].text) || "";
      return { name: text.trim(), nameElement: playerSelect };
    }

    const cells = Array.from(row.children);
    for (const cell of cells) {
      if (cell.querySelector("input, select")) continue;
      const text = normalizeText(cell.textContent || "");
      if (text.length >= 4 && !/^\d+$/.test(text)) {
        return { name: text, nameElement: null };
      }
    }

    return { name: "", nameElement: null };
  }

  function extractNameFromCell(cell) {
    const input = cell.querySelector("input");
    if (input && input.value) return String(input.value).trim();
    const select = cell.querySelector("select");
    if (select) return String((select.selectedOptions && select.selectedOptions[0] && select.selectedOptions[0].text) || "").trim();
    return String(cell.textContent || "").replace(/\s+/g, " ").trim();
  }

  function getPitchingFieldValue(pitcher, key) {
    const dec = String(pitcher.decision || "").trim().toUpperCase();
    if (key === "g") return dec === "W" || dec === "G";
    if (key === "p") return dec === "L" || dec === "P";
    if (key === "s") return dec === "S" || dec === "SV";
    if (key === "ji" || key === "jr" || key === "jc" || key === "b") return Boolean(pitcher[key]);
    if (key === "ip") return String(pitcher.ip ?? "");
    return String(pitcher[key] ?? 0);
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type !== "FILL_BASEBALL_STATS") return;
    const data = message.payload;
    const mapping = message.mapping;

    let gameFieldsFilled = 0;
    let fieldsFilled = 0;
    let playersMatched = 0;
    let pitchersMatched = 0;

    const fillGameField = (selector, val) => {
      if (!selector) return;
      const target = document.querySelector(selector);
      if (target && ("value" in target)) {
        setNativeInputValue(target, String(val ?? ""));
        gameFieldsFilled += 1;
      }
    };

    fillGameField(mapping.awayTeamSelector, data.game.awayTeam);
    fillGameField(mapping.homeTeamSelector, data.game.homeTeam);
    fillGameField(mapping.awayRunsSelector, data.game.awayRuns);
    fillGameField(mapping.homeRunsSelector, data.game.homeRuns);

    const battingPairs = [
      ["ab", mapping.abKeywords],
      ["r", mapping.rKeywords],
      ["h", mapping.hKeywords],
      ["bb", mapping.bbKeywords],
      ["sh", mapping.shKeywords],
      ["sf", mapping.sfKeywords],
      ["gp", mapping.gpKeywords],
      ["ic", mapping.icKeywords],
      ["doubles", mapping.doublesKeywords],
      ["triples", mapping.triplesKeywords],
      ["hr", mapping.hrKeywords],
      ["rbi", mapping.rbiKeywords],
      ["sb", mapping.sbKeywords],
      ["or", mapping.orKeywords],
      ["so", mapping.soKeywords],
      ["dp", mapping.dpKeywords],
      ["ee", mapping.eeKeywords]
    ];

    const rows = Array.from(document.querySelectorAll(mapping.rowSelector));
    rows.forEach((row) => {
      const { name: existingName, nameElement } = extractPlayerNameFromRow(row, mapping);
      if (!existingName) return;

      const zoneMaps = buildZoneHeaderMaps(row, battingPairs);
      const cellsByGridX = row.tagName === "TR" ? getRowCellsByGridX(row) : new Map();

      const matchedBatter = findBestMatch(existingName, data.batting || []);
      if (matchedBatter && zoneMaps.battingCols.size >= 3 && row.tagName === "TR") {
        let batFilled = 0;
        zoneMaps.battingCols.forEach((statKey, gridX) => {
          const cell = cellsByGridX.get(gridX);
          if (!cell) return;
          const input = cell.querySelector("input");
          if (!input || input === nameElement || input.readOnly || input.disabled) return;
          if (input.type === "checkbox" || input.type === "radio") return;
          setNativeInputValue(input, String(matchedBatter[statKey] ?? 0));
          fieldsFilled += 1;
          batFilled += 1;
        });
        if (batFilled > 0) playersMatched += 1;
      }

      if ((data.pitching || []).length > 0 && zoneMaps.pitchingCols.size >= 3 && row.tagName === "TR") {
        let pitcherName = existingName;
        if (zoneMaps.pitcherNameGridX !== null) {
          const peloteroCell = cellsByGridX.get(zoneMaps.pitcherNameGridX);
          if (peloteroCell) {
            const txt = extractNameFromCell(peloteroCell);
            if (txt) pitcherName = txt;
          }
        }
        const matchedPitcher = findBestMatch(pitcherName, data.pitching || []);
        if (matchedPitcher) {
          let pitchFilled = 0;
          zoneMaps.pitchingCols.forEach((pitchKey, gridX) => {
            const cell = cellsByGridX.get(gridX);
            if (!cell) return;
            const input = cell.querySelector("input");
            if (!input || input === nameElement || input.readOnly || input.disabled) return;
            const val = getPitchingFieldValue(matchedPitcher, pitchKey);
            if (input.type === "checkbox") {
              setCheckboxState(input, Boolean(val));
              fieldsFilled += 1;
              pitchFilled += 1;
            } else if (input.type !== "radio") {
              setNativeInputValue(input, String(val));
              fieldsFilled += 1;
              pitchFilled += 1;
            }
          });
          if (pitchFilled > 0) pitchersMatched += 1;
        }
      }
    });

    sendResponse({ playersMatched, pitchersMatched, fieldsFilled, gameFieldsFilled });
    return true;
  });
})();
