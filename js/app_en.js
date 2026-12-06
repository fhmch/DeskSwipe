/**
 * DeskSwipe v2.0 (English / Global Edition)
 * Shares parts_db.js & compat_engine.js with JP Edition.
 * Preserves Global Multi-Channel Monetization:
 *  - Auto JA-locale rescue banner + Moshimo Rakuten (5840290) / Yahoo (5840291) auto-injection
 *  - Global retail links: eBay Deals (EPN-ready), Official Brand Stores (FlexiSpot/Ergotron/Keychron/NuPhy/Wooting), Newegg, B&H, Amazon US
 */
(function (global) {
  "use strict";

  const STORAGE_HISTORY_KEY = "deskswipe_v2_history_en";
  const STORAGE_THEME_KEY = "deskswipe_v2_theme";
  const JPY_TO_USD = 152;

  const GLOBAL_MONETIZATION_CONFIG = {
    ebayCampId: "", // Optional eBay Partner Network campaign ID
    moshimoRakutenId: "5840290",
    moshimoYahooId: "5840291"
  };

  const IS_JA_BROWSER = (navigator.language || "").toLowerCase().startsWith("ja");

  const EN_CATEGORIES = {
    cpu: { label: "CPU", sub: "Processor" },
    motherboard: { label: "Motherboard", sub: "Socket & Chipset" },
    gpu: { label: "Graphics Card", sub: "Gaming & AI VRAM" },
    ram_ssd: { label: "RAM & SSD", sub: "DDR5 / NVMe" },
    cooler: { label: "CPU Cooler", sub: "Air / AIO Liquid" },
    psu: { label: "Power Supply", sub: "ATX 3.1 / Wattage" },
    case: { label: "PC Case", sub: "Airflow & Clearance" },
    monitor: { label: "Monitor", sub: "OLED / 1440p / 4K" },
    keyboard: { label: "Keyboard", sub: "Switches & Layout" },
    desk: { label: "Standing Desk & Arm", sub: "Ergonomics & Space" }
  };

  const EN_PRESETS = {
    wqhd_best: { label: "🏆 Best Value 1440p", shortDesc: "RX 9070 XT 16GB × Ryzen 7 9700X", tagline: "Late-2026 sweet spot: 16GB VRAM 1440p performance with whisper-quiet efficiency." },
    fps_280hz: { label: "⚡ 280Hz Esports FPS", shortDesc: "Ryzen 7 9800X3D × RTX 5070", tagline: "Zero-blur 4th-gen OLED 280Hz + 9800X3D + magnetic rapid-trigger keyboard." },
    local_ai: { label: "🤖 Local AI / LLM 16GB", shortDesc: "RTX 5060 Ti 16GB × 64GB DDR5", tagline: "16GB CUDA VRAM + 64GB system RAM tuned for local LLMs, diffusion & dev work." },
    creator_4k: { label: "🎬 4K Creator Flagship", shortDesc: "Core Ultra 7 265K × RTX 5070 Ti", tagline: "20-core QSV video acceleration + GDDR7 16GB + 64GB DDR5 for 4K editing & gaming." },
    white_minimal: { label: "🤍 Clean White Build", shortDesc: "White Case × White AIO", tagline: "Coordinated white chassis, silver-white board, white AIO cooler & clean white desk." },
    stealth_black: { label: "⬛ Stealth No-RGB Black", shortDesc: "4000D Airflow × Twin-Tower Air", tagline: "Zero RGB glare. High-airflow matte black mesh & silent air cooling for pure focus." },
    compact_itx: { label: "📦 Compact Mini-ITX", shortDesc: "Fractal Terra × 10.4L SFF", tagline: "Precision millimeter-verified 10.4L walnut & aluminum desktop powerhouse." }
  };

  const EN_VIBE_SUMMARIES = {
    wood: "🌲 Nordic Walnut Aesthetic: Natural wood-slat case × quiet cooling × warm desk tone",
    glass: "✨ Panoramic Glass Aesthetic: Pillarless tempered glass × AIO liquid showcase",
    white: "🤍 Clean White Aesthetic: White chassis × silver-white board × white AIO × white desk",
    stealth: "⬛ Stealth Black Aesthetic: Zero RGB × high-airflow matte mesh × blackout air cooling",
    compact: "📦 Compact Mini-ITX Aesthetic: 10.4L walnut-aluminum SFF × ITX board × 37mm low-profile"
  };

  let state = {
    presetId: "wqhd_best",
    includeDesk: false,
    discountPct: 5,
    build: {},
    hasUnsavedChanges: false,
    activeDrawerCat: null,
    onlyCompatibleInDrawer: true,
    wizardStep: 0,
    wizardAnswers: {}
  };

  function toUsd(jpy) {
    if (!jpy) return 0;
    return Math.round((jpy / JPY_TO_USD) / 5) * 5;
  }

  function formatUsd(usd) {
    return "$" + Math.round(usd || 0).toLocaleString("en-US");
  }

  function cleanNameEn(part) {
    if (!part) return "";
    if (part.id === "igpu_only") return "Integrated CPU Graphics (No Dedicated GPU)";
    if (part.id === "ram32_ssd1t") return "DDR5-6000 32GB (2×16GB) + 1TB Gen4 NVMe SSD";
    if (part.id === "ram32_ssd2t") return "DDR5-6000 32GB (2×16GB) + 2TB Gen4 NVMe SSD";
    if (part.id === "ram64_ssd2t") return "DDR5-6000 64GB (2×32GB) + 2TB Gen4 NVMe SSD";
    if (part.id === "ram64_gen5_2t") return "DDR5-6000 64GB + 2TB PCIe 5.0 NVMe SSD";
    if (part.id === "psu_850_atx31") return "850W 80+ Gold Modular PSU (ATX 3.1 / 12V-2x6)";
    if (part.id === "psu_750_atx31") return "750W 80+ Gold Modular PSU (ATX 3.1 / 12V-2x6)";
    if (part.id === "psu_1000_atx31") return "1000W 80+ Gold Modular PSU (ATX 3.1 / 12V-2x6)";
    if (part.id === "psu_650_bronze") return "650W 80+ Bronze PSU (ATX 2.x)";
    if (part.id === "mon_wqhd_ips") return "27\" 1440p 180Hz Fast IPS Gaming Monitor";
    if (part.id === "mon_lg_oled_280") return "LG UltraGear 27GX700A-B (26.5\" 1440p 280Hz Gen-4 OLED)";
    if (part.id === "mon_msi_4k_oled") return "MSI MAG 321UP QD-OLED (31.5\" 4K 240Hz QD-OLED)";
    if (part.id === "mon_34_curved") return "34\" UWQHD (3440×1440) Curved Ultrawide 144Hz Monitor";
    if (part.id === "mon_24_office") return "24\" 1080p 100Hz IPS Eye-Care Monitor (USB-C)";
    if (part.id === "desk_flexispot_e7") return "FlexiSpot E7 Dual-Motor Standing Desk (55\"×28\")";
    if (part.id === "desk_ergotron_only") return "Ergotron LX Desk Mount Monitor Arm";
    if (part.id === "desk_full_pro") return "FlexiSpot E7 Pro + Ergotron LX Pro Bundle";
    if (part.id === "desk_white_pro") return "White Standing Desk 55\" + White Ergotron LX Arm Set";
    if (part.id === "desk_budget_stand") return "Compact Electric Standing Desk (48\"×24\" White)";
    return part.name.replace(/（.*?）/g, "").trim();
  }

  function getGlobalLinks(part) {
    const q = encodeURIComponent(cleanNameEn(part) || "PC Parts");
    const lower = (part && part.name ? part.name : "").toLowerCase();
    const ebayBase = `https://www.ebay.com/sch/i.html?_nkw=${q}`;
    const ebayUrl = GLOBAL_MONETIZATION_CONFIG.ebayCampId
      ? `${ebayBase}&mkcid=1&mkrid=711-53200-19255-0&campid=${GLOBAL_MONETIZATION_CONFIG.ebayCampId}`
      : ebayBase;

    let officialUrl = `https://www.newegg.com/p/pl?d=${q}`;
    let officialLabel = "Newegg ↗";
    if (lower.includes("flexispot")) {
      officialUrl = "https://www.flexispot.com";
      officialLabel = "FlexiSpot Official ↗";
    } else if (lower.includes("ergotron") || lower.includes("エルゴトロン")) {
      officialUrl = "https://www.ergotron.com";
      officialLabel = "Ergotron Official ↗";
    } else if (lower.includes("keychron")) {
      officialUrl = "https://www.keychron.com";
      officialLabel = "Keychron Official ↗";
    } else if (lower.includes("nuphy")) {
      officialUrl = "https://nuphy.com";
      officialLabel = "NuPhy Official ↗";
    } else if (lower.includes("wooting")) {
      officialUrl = "https://wooting.io";
      officialLabel = "Wooting Official ↗";
    }

    const jpQuery = encodeURIComponent((part && part.query) || cleanNameEn(part));
    const rakutenUrl = `https://af.moshimo.com/af/c/click?a_id=${GLOBAL_MONETIZATION_CONFIG.moshimoRakutenId}&p_id=54&pc_id=54&pl_id=621&url=${encodeURIComponent("https://search.rakuten.co.jp/search/mall/" + jpQuery + "/")}`;
    const yahooUrl = `https://af.moshimo.com/af/c/click?a_id=${GLOBAL_MONETIZATION_CONFIG.moshimoYahooId}&p_id=1225&pc_id=1925&pl_id=18502&url=${encodeURIComponent("https://shopping.yahoo.co.jp/search?p=" + jpQuery)}`;

    return {
      ebay: ebayUrl,
      official: officialUrl,
      officialLabel,
      bh: `https://www.bhphotovideo.com/c/search?Ntt=${q}`,
      amazon: `https://www.amazon.com/s?k=${q}`,
      rakuten: rakutenUrl,
      yahoo: yahooUrl
    };
  }

  function imgPath(p) {
    return p && !p.startsWith("http") && !p.startsWith("../") ? "../" + p : p;
  }

  function showToast(msg) {
    const el = document.getElementById("studio-toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove("show"), 2800);
  }

  function initTheme() {
    if (localStorage.getItem(STORAGE_THEME_KEY) === "light") {
      document.documentElement.setAttribute("data-theme", "light");
    }
    updateThemeBtn();
  }

  function toggleTheme() {
    const isLight = document.documentElement.getAttribute("data-theme") === "light";
    if (isLight) {
      document.documentElement.removeAttribute("data-theme");
      localStorage.setItem(STORAGE_THEME_KEY, "dark");
    } else {
      document.documentElement.setAttribute("data-theme", "light");
      localStorage.setItem(STORAGE_THEME_KEY, "light");
    }
    updateThemeBtn();
  }

  function updateThemeBtn() {
    const btn = document.getElementById("btn-theme-toggle");
    if (!btn) return;
    const isLight = document.documentElement.getAttribute("data-theme") === "light";
    btn.textContent = isLight ? "🌙 Dark Mode" : "☀️ Light Mode";
  }

  function guardUnsavedChanges(actionDesc, onProceed) {
    if (!state.hasUnsavedChanges) {
      onProceed();
      return;
    }
    const ev = global.DeskSwipeEngine.evaluateBuild(state.build, state.includeDesk, state.discountPct);
    const modal = document.getElementById("confirm-overwrite-modal");
    const body = document.getElementById("confirm-overwrite-body");
    if (!modal || !body) {
      onProceed();
      return;
    }
    body.innerHTML = `
      <p style="font-size:0.84rem;color:var(--text-secondary);line-height:1.65;">
        Starting <strong>"${actionDesc}"</strong> will replace your current customized build.<br>
        Would you like to save this build to your comparison list first?
      </p>
      <div class="confirm-summary-card">
        <div style="font-size:0.7rem;color:var(--text-muted);font-weight:800;margin-bottom:3px;">CURRENT UNSAVED BUILD</div>
        <div style="font-weight:800;color:var(--text-primary);">${cleanNameEn(ev.parts.cpu)} × ${cleanNameEn(ev.parts.gpu)}</div>
        <div class="mono" style="font-size:0.82rem;color:var(--ok-text);font-weight:800;margin-top:4px;">Est. Total: ${formatUsd(toUsd(ev.pricing.activeTotal))}</div>
      </div>
      <div class="confirm-actions">
        <button type="button" class="nav-btn" id="btn-guard-cancel">Cancel</button>
        <button type="button" class="nav-btn" id="btn-guard-discard" style="color:var(--warn-text);border-color:rgba(245,158,11,0.4);">Discard & Continue</button>
        <button type="button" class="nav-btn nav-btn-primary" id="btn-guard-save">📌 Save & Continue</button>
      </div>
    `;
    modal.classList.add("open");
    body.querySelector("#btn-guard-cancel").addEventListener("click", () => modal.classList.remove("open"));
    body.querySelector("#btn-guard-discard").addEventListener("click", () => {
      modal.classList.remove("open");
      state.hasUnsavedChanges = false;
      onProceed();
    });
    body.querySelector("#btn-guard-save").addEventListener("click", () => {
      saveCurrentBuild();
      modal.classList.remove("open");
      onProceed();
    });
  }

  function applyPreset(presetId, silent) {
    const data = global.DeskSwipeData;
    const mapped = data.LEGACY_PRESET_MAP[presetId] || presetId;
    const preset = data.PRESETS.find((p) => p.id === mapped) || data.PRESETS[0];
    state.presetId = preset.id;
    state.includeDesk = Boolean(preset.includeDesk);
    state.build = Object.assign({}, preset.parts);
    state.hasUnsavedChanges = false;
    renderAll();
    if (!silent) {
      const meta = EN_PRESETS[preset.id] || { label: preset.label };
      showToast(`Loaded preset: ${meta.label}`);
    }
  }

  function hydrateFromUrl() {
    const data = global.DeskSwipeData;
    const params = new URLSearchParams(global.location.search);
    applyPreset(params.get("preset") || "wqhd_best", true);
    const buildParam = params.get("b");
    if (buildParam) {
      for (const pair of buildParam.split(",")) {
        const [k, v] = pair.split(":");
        if (k && v && data.PARTS_DB[k] && data.PARTS_DB[k].some((x) => x.id === v)) {
          state.build[k] = v;
        }
      }
      state.presetId = "custom";
    }
    if (params.get("desk") === "1") state.includeDesk = true;
    if (params.get("desk") === "0") state.includeDesk = false;
    renderAll();
  }

  function buildShareUrl() {
    const partsStr = global.DeskSwipeData.CATEGORIES.map((c) => `${c.key}:${state.build[c.key]}`).join(",");
    const u = new URL(global.location.href.split("?")[0]);
    u.searchParams.set("b", partsStr);
    u.searchParams.set("desk", state.includeDesk ? "1" : "0");
    return u.toString();
  }

  function translateCheck(c, parts) {
    if (c.id === "socket") {
      return c.status === "error"
        ? { label: "CPU / Motherboard Socket Mismatch", detail: `${cleanNameEn(parts.cpu)} (${parts.cpu.socket}) does not fit ${cleanNameEn(parts.motherboard)} (${parts.motherboard.socket}).`, fixLabel: "Auto-Fix Motherboard" }
        : { label: `Socket Verified (${parts.cpu.socket} / DDR5)`, detail: `${parts.cpu.brand} ${parts.cpu.socket} and ${parts.motherboard.chipset} chipset are 100% compatible.` };
    }
    if (c.id === "formfactor") {
      return c.status === "error"
        ? { label: "Motherboard Size Exceeds Case", detail: `${parts.motherboard.formFactor} board does not fit ${cleanNameEn(parts.case)} (Supports: ${parts.case.supportedMb.join("/")}).`, fixLabel: "Auto-Fix Form Factor" }
        : { label: `Case Form Factor Fit (${parts.motherboard.formFactor})`, detail: `${cleanNameEn(parts.case)} supports ${parts.motherboard.formFactor} motherboards.` };
    }
    if (c.id === "gpu_clearance") {
      const m = parts.case.maxGpuMm - parts.gpu.lengthMm;
      if (c.status === "error") return { label: `GPU Physical Interference (${Math.abs(m)}mm over)`, detail: `GPU length ${parts.gpu.lengthMm}mm exceeds chassis limit ${parts.case.maxGpuMm}mm.`, fixLabel: "Auto-Fix Bigger Case" };
      if (c.status === "warn") return { label: `Tight GPU Clearance (+${m}mm margin)`, detail: `${parts.gpu.lengthMm}mm GPU vs ${parts.case.maxGpuMm}mm max. Verify front fan spacing.` };
      return { label: `GPU Clearance Safe (+${m}mm margin)`, detail: `${parts.gpu.lengthMm}mm GPU fits comfortably inside ${parts.case.maxGpuMm}mm chassis limit.` };
    }
    if (c.id === "cooler_clearance") {
      if (c.status === "error") return { label: "CPU Cooler Physical Conflict", detail: "Selected cooler exceeds case height or radiator limit.", fixLabel: "Auto-Fix Compatible Cooler" };
      if (c.status === "warn") return { label: `Tight Cooler Clearance (+${parts.case.maxCoolerMm - parts.cooler.heightMm}mm)`, detail: `${parts.cooler.heightMm}mm height vs ${parts.case.maxCoolerMm}mm case limit.` };
      return { label: "CPU Cooler Clearance Safe", detail: "Fits inside the selected chassis with proper thermal clearance." };
    }
    if (c.id === "psu_wattage" || c.id === "psu_atx31") {
      if (c.status === "error") return { label: "Insufficient PSU Wattage", detail: `Selected ${parts.psu.wattage}W PSU is below safe peak load margin.`, fixLabel: "Upgrade to ATX 3.1 PSU" };
      if (c.status === "warn") return { label: "ATX 3.1 / Headroom Advisory", detail: "ATX 3.1 (12V-2x6) PSU with 1.45x peak headroom is recommended for modern GPUs.", fixLabel: c.fixPatch ? "Switch to ATX 3.1 PSU" : null };
      return { label: `PSU Wattage & ATX 3.1 Optimal (${parts.psu.wattage}W)`, detail: "Plenty of transient spike headroom and quiet fan curve." };
    }
    return { label: "Thermal Capacity Advisory", detail: "High-TDP CPU paired with compact cooler; monitor load temperatures." };
  }

  function renderPresetBar() {
    const container = document.getElementById("preset-bar");
    if (!container) return;
    container.innerHTML = global.DeskSwipeData.PRESETS.map((p) => {
      const m = EN_PRESETS[p.id] || { label: p.label, shortDesc: p.shortDesc };
      return `
        <button type="button" class="preset-chip ${state.presetId === p.id ? "active" : ""}" data-preset="${p.id}">
          <span class="preset-chip-title">${m.label}</span>
          <span class="preset-chip-sub">${m.shortDesc}</span>
        </button>
      `;
    }).join("");
    container.querySelectorAll("[data-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.preset;
        const m = EN_PRESETS[id] || { label: id };
        guardUnsavedChanges(`Switch to ${m.label}`, () => applyPreset(id));
      });
    });
  }

  function renderBuildTable(ev) {
    const data = global.DeskSwipeData;
    const p = ev.parts;
    const sceneImg = document.getElementById("scene-hero-img");
    const sceneTitle = document.getElementById("scene-title");
    const sceneDesc = document.getElementById("scene-desc");
    if (sceneImg && p.case) sceneImg.src = imgPath(p.case.heroImg || "assets/setup_nordic_wood.jpg");
    const presetMeta = EN_PRESETS[state.presetId];
    if (sceneTitle) {
      sceneTitle.textContent = presetMeta
        ? `${presetMeta.label} — ${cleanNameEn(p.cpu).replace("AMD ", "").replace("Intel ", "")} × ${cleanNameEn(p.gpu).replace("GeForce ", "").replace("Radeon ", "")}`
        : `Custom Build — ${cleanNameEn(p.cpu).replace("AMD ", "").replace("Intel ", "")} × ${cleanNameEn(p.gpu).replace("GeForce ", "").replace("Radeon ", "")}`;
    }
    if (sceneDesc) {
      sceneDesc.textContent = presetMeta
        ? presetMeta.tagline
        : `${EN_VIBE_SUMMARIES[p.case.vibe] || ""} (${p.motherboard.chipset} / ${p.psu.wattage}W PSU)`;
    }

    document.querySelectorAll("[data-scope]").forEach((b) => {
      b.classList.toggle("active", state.includeDesk === (b.dataset.scope === "all"));
    });

    const errIds = new Set(ev.checks.filter((c) => c.status === "error").map((c) => c.id));
    const slotErrorMap = {
      cpu: errIds.has("socket"),
      motherboard: errIds.has("socket") || errIds.has("formfactor"),
      gpu: errIds.has("gpu_clearance"),
      cooler: errIds.has("cooler_clearance"),
      psu: errIds.has("psu_wattage"),
      case: errIds.has("formfactor") || errIds.has("gpu_clearance") || errIds.has("cooler_clearance")
    };

    const pcRows = [];
    const deskRows = [];
    for (const cat of data.CATEGORIES) {
      const part = p[cat.key];
      const enCat = EN_CATEGORIES[cat.key];
      const links = getGlobalLinks(part);
      const usd = toUsd(part.price);
      const jaBtns = IS_JA_BROWSER && part.price > 0
        ? `<a href="${links.rakuten}" target="_blank" rel="noopener nofollow" class="btn-shop-mini btn-shop-rak">🇯🇵 楽天 ↗</a><a href="${links.yahoo}" target="_blank" rel="noopener nofollow" class="btn-shop-mini btn-shop-yah">🇯🇵 Yahoo ↗</a>`
        : "";
      const rowHtml = `
        <div class="slot-row ${slotErrorMap[cat.key] ? "has-error" : ""}">
          <div class="slot-cat-col">
            <div class="slot-cat-label">${enCat.label}</div>
            <div class="slot-cat-sub">${enCat.sub}</div>
          </div>
          <img class="slot-thumb" src="${imgPath(part.img)}" alt="${cleanNameEn(part)}" loading="lazy">
          <div>
            <div class="slot-part-top">
              <span class="slot-part-name">${cleanNameEn(part)}</span>
            </div>
            <div class="slot-specs-line">
              ${part.socket ? `<span class="spec-chip">${part.socket}</span>` : ""}
              ${part.formFactor ? `<span class="spec-chip">${part.formFactor}</span>` : ""}
              ${part.vram ? `<span class="spec-chip">${part.vram}GB VRAM</span>` : ""}
              ${part.lengthMm ? `<span class="spec-chip">${part.lengthMm}mm</span>` : ""}
              ${part.wattage ? `<span class="spec-chip">${part.wattage}W${part.atx31 ? " ATX 3.1" : ""}</span>` : ""}
              ${part.maxGpuMm ? `<span class="spec-chip">Max GPU ${part.maxGpuMm}mm</span>` : ""}
              ${part.heightMm && part.type === "air" ? `<span class="spec-chip">H: ${part.heightMm}mm</span>` : ""}
              ${part.radiatorMm ? `<span class="spec-chip">${part.radiatorMm}mm AIO</span>` : ""}
            </div>
          </div>
          <div class="slot-right-col">
            <div class="slot-price">${usd === 0 ? "$0" : formatUsd(usd)}</div>
            <div class="slot-actions">
              <button type="button" class="btn-swap" data-open-drawer="${cat.key}">Swap</button>
              ${jaBtns}
              ${part.price > 0 ? `<a href="${links.ebay}" target="_blank" rel="noopener noreferrer" class="btn-shop-mini btn-shop-yah">eBay ↗</a>` : ""}
              ${part.price > 0 ? `<a href="${links.official}" target="_blank" rel="noopener noreferrer" class="btn-shop-mini btn-shop-rak">${links.officialLabel}</a>` : ""}
            </div>
          </div>
        </div>
      `;
      if (cat.group === "pc") pcRows.push(rowHtml);
      else deskRows.push(rowHtml);
    }

    const pcUsd = toUsd(ev.pricing.pcTotal);
    const deskUsd = toUsd(ev.pricing.deskTotal);
    const listEl = document.getElementById("build-slots-container");
    if (listEl) {
      const deskHtml = state.includeDesk
        ? `<div class="group-divider"><span>🪑 Desk & Peripherals (3 items) — Included</span><span class="mono">Subtotal ${formatUsd(deskUsd)}</span></div>${deskRows.join("")}`
        : `<div class="desk-expand-banner">
             <div>
               <div style="font-size:0.82rem;font-weight:800;color:var(--text-primary);">🪑 Include Monitor, Keyboard & Standing Desk?</div>
               <div style="font-size:0.72rem;color:var(--text-secondary);">Currently showing PC Core Only (7 parts). Adding desk gear is est. +${formatUsd(deskUsd)}.</div>
             </div>
             <button type="button" class="desk-expand-btn" id="btn-inline-include-desk">＋ Switch to Full Desk (10 items)</button>
           </div>`;
      listEl.innerHTML = `
        <div class="group-divider"><span>🖥️ Core PC Components (7 parts)</span><span class="mono">Subtotal ${formatUsd(pcUsd)}</span></div>
        ${pcRows.join("")}
        ${deskHtml}
      `;
      listEl.querySelectorAll("[data-open-drawer]").forEach((b) => b.addEventListener("click", () => openPartDrawer(b.dataset.openDrawer)));
      listEl.querySelector("#btn-inline-include-desk")?.addEventListener("click", () => {
        state.includeDesk = true;
        renderAll();
      });
    }
  }

  function renderClearanceSvg(m, parts) {
    const gpuColor = m.gpuStatus === "error" ? "#ef4444" : (m.gpuStatus === "warn" ? "#f59e0b" : "#10b981");
    const coolerColor = m.coolerStatus === "error" ? "#ef4444" : (m.coolerStatus === "warn" ? "#f59e0b" : "#3b82f6");
    const maxW = 224;
    const gpuBarW = m.gpuLen > 0 ? Math.min(maxW, Math.max(24, Math.round((m.gpuLen / m.maxGpu) * maxW))) : 0;
    const coolerText = parts.cooler.type === "aio" ? `${parts.cooler.radiatorMm}mm AIO` : `H ${parts.cooler.heightMm}mm`;

    return `
      <svg viewBox="0 0 340 114" width="100%" height="102" role="img" aria-label="Chassis Physical Clearance Blueprint">
        <rect x="10" y="8" width="244" height="98" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.28" stroke-width="1.5" stroke-dasharray="4 3"/>
        <text x="18" y="21" font-size="8.5" fill="currentColor" opacity="0.6" font-family="JetBrains Mono, monospace">CASE: ${cleanNameEn(parts.case).slice(0, 22)} (MAX ${m.maxGpu}mm)</text>
        <rect x="20" y="28" width="112" height="44" rx="4" fill="currentColor" fill-opacity="0.06" stroke="currentColor" stroke-opacity="0.2"/>
        <text x="27" y="40" font-size="8" fill="currentColor" opacity="0.7" font-family="JetBrains Mono, monospace">MB: ${parts.motherboard.formFactor} / ${parts.cpu.socket}</text>
        <rect x="27" y="47" width="84" height="19" rx="3" fill="${coolerColor}" fill-opacity="0.24" stroke="${coolerColor}" stroke-width="1.4"/>
        <text x="33" y="60" font-size="8" fill="${coolerColor}" font-weight="700" font-family="JetBrains Mono, monospace">COOLER ${coolerText}</text>
        ${m.gpuLen > 0
          ? `<rect x="20" y="79" width="${gpuBarW}" height="18" rx="3" fill="${gpuColor}" fill-opacity="0.24" stroke="${gpuColor}" stroke-width="1.5"/>
             <text x="27" y="91" font-size="8.5" fill="${gpuColor}" font-weight="700" font-family="JetBrains Mono, monospace">GPU ${m.gpuLen}mm ${m.gpuMargin >= 0 ? "(+" + m.gpuMargin + "mm)" : "(OVER!)"}</text>`
          : `<text x="27" y="91" font-size="8.5" fill="#9aa6b8" font-family="JetBrains Mono, monospace">Integrated GPU (Full Clearance)</text>`}
        <line x1="262" y1="12" x2="262" y2="102" stroke="currentColor" stroke-opacity="0.28" stroke-width="1"/>
        <text x="270" y="54" font-size="8" fill="currentColor" opacity="0.55" font-family="JetBrains Mono, monospace">MAX COOLER</text>
        <text x="270" y="67" font-size="10" fill="currentColor" opacity="0.85" font-weight="700" font-family="JetBrains Mono, monospace">${parts.case.maxCoolerMm}mm</text>
      </svg>
    `;
  }

  function renderCockpit(ev) {
    const m = ev.metrics;
    const totalUsd = toUsd(ev.pricing.activeTotal);
    const pcUsd = toUsd(ev.pricing.pcTotal);
    const deskUsd = toUsd(ev.pricing.deskTotal);
    const savedUsd = Math.round(totalUsd * (state.discountPct / 100));

    document.getElementById("cockpit-total-val").textContent = formatUsd(totalUsd);
    document.getElementById("cockpit-price-sub").textContent = state.includeDesk
      ? `PC Core ${formatUsd(pcUsd)} + Desk Gear ${formatUsd(deskUsd)}`
      : `PC Core 7 Parts (Desk Gear +${formatUsd(deskUsd)} excluded)`;
    document.getElementById("point-rate-display").textContent = `${state.discountPct}% Deal / Cashback Est.`;
    document.getElementById("point-effective-val").textContent = `Net ${formatUsd(totalUsd - savedUsd)}`;
    document.getElementById("point-saved-text").textContent = `Est. ${formatUsd(savedUsd)} saved via bundle deals / cashback`;

    const mobPrice = document.getElementById("mobile-bar-price");
    const mobStatus = document.getElementById("mobile-bar-status");
    if (mobPrice) mobPrice.textContent = formatUsd(totalUsd);
    if (mobStatus) mobStatus.textContent = ev.overallStatus === "error" ? `${ev.errorCount} Conflict(s)` : (ev.overallStatus === "warn" ? `${ev.warnCount} Advisory` : "Compatibility ALL CLEAR");

    const pill = document.getElementById("compat-status-pill");
    pill.className = `compat-status-pill ${ev.overallStatus}`;
    pill.innerHTML = ev.overallStatus === "ok"
      ? `<span>✅ Compatibility & Clearance ALL CLEAR</span><span class="mono">0 ERRORS</span>`
      : (ev.overallStatus === "warn"
          ? `<span>⚠️ Compatible (${ev.warnCount} Advisory)</span><span class="mono">${ev.warnCount} WARN</span>`
          : `<span>⛔ Physical / Socket Conflict (${ev.errorCount})</span><span class="mono">${ev.errorCount} ERR</span>`);

    document.getElementById("clearance-svg-box").innerHTML = renderClearanceSvg(m, ev.parts);
    const psuTone = m.psuLoadPct > 85 ? "error" : (m.psuLoadPct > 70 ? "warn" : "ok");
    document.getElementById("meters-box").innerHTML = `
      <div class="meter-block">
        <div class="meter-head"><span class="meter-name">GPU Length vs Case Max</span><span class="meter-val">${m.gpuLen > 0 ? `${m.gpuLen}mm / ${m.maxGpu}mm` : "iGPU (0mm)"}</span></div>
        <div class="meter-track"><div class="meter-fill ${m.gpuStatus}" style="width:${m.gpuPct}%"></div></div>
      </div>
      <div class="meter-block">
        <div class="meter-head"><span class="meter-name">Peak Load vs PSU Wattage</span><span class="meter-val">${m.estimatedPeakW}W / ${m.psuWattage}W (Rec. ${m.recommendedPsuW}W+)</span></div>
        <div class="meter-track"><div class="meter-fill ${psuTone}" style="width:${m.psuLoadPct}%"></div></div>
      </div>
    `;

    const sorted = [...ev.checks].sort((a, b) => ({ error: 0, warn: 1, ok: 2 }[a.status] - { error: 0, warn: 1, ok: 2 }[b.status]));
    const listEl = document.getElementById("compat-checks-list");
    listEl.innerHTML = sorted.map((c, idx) => {
      const tr = translateCheck(c, ev.parts);
      const icon = c.status === "error" ? "⛔" : (c.status === "warn" ? "⚠️" : "✓");
      return `
        <div class="check-item ${c.status}">
          <div class="check-item-head">${icon} ${tr.label}</div>
          <div class="check-item-detail">${tr.detail}</div>
          ${c.fixPatch && tr.fixLabel ? `<button type="button" class="btn-autofix" data-fix-idx="${idx}">⚡ ${tr.fixLabel}</button>` : ""}
        </div>
      `;
    }).join("");
    listEl.querySelectorAll("[data-fix-idx]").forEach((b) => {
      b.addEventListener("click", () => {
        const c = sorted[Number(b.dataset.fixIdx)];
        if (c && c.fixPatch) {
          Object.assign(state.build, c.fixPatch);
          state.presetId = "custom";
          state.hasUnsavedChanges = true;
          renderAll();
          showToast("Auto-fixed compatibility issue!");
        }
      });
    });

    document.getElementById("perf-fhd").textContent = m.fhdFps > 0 ? `${m.fhdFps} fps` : "Office";
    document.getElementById("perf-wqhd").textContent = m.wqhdFps > 0 ? `${m.wqhdFps} fps` : "—";
    document.getElementById("perf-4k").textContent = m.uhdFps > 0 ? `${m.uhdFps} fps` : "—";
    document.getElementById("perf-llm").textContent = m.vram >= 16 ? `14B–24B Q4 (${m.vram}GB VRAM)` : (m.vram >= 12 ? `8B–14B Q4 (${m.vram}GB)` : (m.vram >= 8 ? "8B Q4 (8GB)" : "CPU Only"));
    document.getElementById("perf-balance").textContent = m.balanceTone === "warn" ? "Check CPU/GPU Balance" : "Well Balanced";
  }

  function renderAll() {
    const ev = global.DeskSwipeEngine.evaluateBuild(state.build, state.includeDesk, state.discountPct);
    renderPresetBar();
    renderBuildTable(ev);
    renderCockpit(ev);
    updateHistoryCount();
    if (state.activeDrawerCat) renderPartDrawerContent();
  }

  function openPartDrawer(catKey) {
    state.activeDrawerCat = catKey;
    document.getElementById("part-drawer-backdrop").classList.add("open");
    renderPartDrawerContent();
  }

  function closePartDrawer() {
    state.activeDrawerCat = null;
    document.getElementById("part-drawer-backdrop").classList.remove("open");
  }

  function renderPartDrawerContent() {
    const catKey = state.activeDrawerCat;
    if (!catKey) return;
    const data = global.DeskSwipeData;
    const cur = data.getPart(catKey, state.build[catKey]);
    const cands = data.PARTS_DB[catKey] || [];
    document.getElementById("drawer-title").textContent = `Select ${EN_CATEGORIES[catKey].label} (${cands.length})`;
    const rows = cands.map((cand) => ({ cand, check: global.DeskSwipeEngine.checkCandidateCompatibility(catKey, cand, state.build) }));
    const filtered = state.onlyCompatibleInDrawer ? rows.filter((r) => r.check.compatible || r.cand.id === cur.id) : rows;
    const listEl = document.getElementById("drawer-list");
    listEl.innerHTML = filtered.map(({ cand, check }) => {
      const isEq = cand.id === cur.id;
      const diff = toUsd(cand.price) - toUsd(cur.price);
      const links = getGlobalLinks(cand);
      return `
        <div class="cand-card ${isEq ? "equipped" : ""} ${!check.compatible ? "incompatible" : ""}">
          <div class="cand-top">
            <div class="cand-name">${cleanNameEn(cand)}</div>
            <div class="cand-price-col">
              <div class="cand-price">${formatUsd(toUsd(cand.price))}</div>
              <div class="cand-diff ${diff > 0 ? "plus" : (diff < 0 ? "minus" : "")}">${isEq ? "Equipped" : (diff === 0 ? "±$0" : (diff > 0 ? "+" : "-") + formatUsd(Math.abs(diff)))}</div>
            </div>
          </div>
          ${!check.compatible ? `<div class="cand-incompat-alert">⛔ Incompatible with current build</div>` : ""}
          <div class="cand-footer" style="margin-top:8px;">
            <button type="button" class="btn-equip ${isEq ? "done" : ""}" data-select-part="${cand.id}" ${isEq ? "disabled" : ""}>${isEq ? "✓ Equipped" : "Equip Part"}</button>
            ${cand.price > 0 ? `<div class="slot-actions"><a href="${links.ebay}" target="_blank" rel="noopener noreferrer" class="btn-shop-mini btn-shop-yah">eBay ↗</a><a href="${links.official}" target="_blank" rel="noopener noreferrer" class="btn-shop-mini btn-shop-rak">${links.officialLabel}</a></div>` : ""}
          </div>
        </div>
      `;
    }).join("");
    listEl.querySelectorAll("[data-select-part]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.build[catKey] = btn.dataset.selectPart;
        if (catKey === "cpu") {
          const newCpu = data.getPart("cpu", btn.dataset.selectPart);
          const curMb = data.getPart("motherboard", state.build.motherboard);
          if (newCpu && curMb && newCpu.socket !== curMb.socket) {
            const matchMb = data.PARTS_DB.motherboard.find((m) => m.socket === newCpu.socket);
            if (matchMb) state.build.motherboard = matchMb.id;
          }
        }
        state.presetId = "custom";
        state.hasUnsavedChanges = true;
        renderAll();
        closePartDrawer();
      });
    });
  }

  const WIZARD_STEPS_EN = [
    {
      key: "goal",
      title: "STEP 1 / 3 — What is your primary workload?",
      desc: "Optimizes CPU, GPU VRAM, and memory allocation for your exact use case.",
      options: [
        { val: "wqhd_game", img: "../assets/usage_gaming.jpg", title: "🎮 1440p AAA Gaming", desc: "Best-value late-2026 1440p high-refresh performance" },
        { val: "fps", img: "../assets/game_competitive_fps.jpg", title: "⚡ Competitive 240Hz+ FPS", desc: "9800X3D + OLED 280Hz + rapid-trigger keyboard" },
        { val: "ai", img: "../assets/usage_ai_deeplearning.jpg", title: "🤖 Local AI / LLMs & Dev", desc: "16GB CUDA VRAM + 64GB DDR5 for local models" },
        { val: "creator", img: "../assets/usage_creator_3d.jpg", title: "🎬 4K Video Editing & 3D", desc: "20-core Intel QSV + fast NVMe scratch storage" },
        { val: "office", img: "../assets/usage_office_study.jpg", title: "💻 Productivity & Study", desc: "Silent, low-power daily workstation" }
      ]
    },
    {
      key: "budget",
      title: "STEP 2 / 3 — Target PC Budget?",
      desc: "Calibrated for late-2026 retail pricing.",
      options: [
        { val: "entry", title: "💰 $1,200 – $1,650 (Value)", desc: "RTX 5060 / 5060 Ti balanced entry build" },
        { val: "mid", title: "⚖️ $1,850 – $2,400 (Sweet Spot)", desc: "RX 9070 XT / RTX 5070 + B850 + ATX 3.1 PSU" },
        { val: "high", title: "🚀 $3,000+ (Flagship)", desc: "RTX 5070 Ti / 5080 + 9800X3D / 265K powerhouse" }
      ]
    },
    {
      key: "vibe",
      title: "STEP 3 / 3 — Choose your Desk & PC Aesthetic",
      desc: "Automatically coordinates chassis, motherboard, cooling style, and matching desk gear.",
      options: [
        { val: "wood", img: "../assets/setup_nordic_wood.jpg", title: "🌲 Nordic Walnut Study", desc: "Fractal North wood-slat chassis + quiet cooling" },
        { val: "glass", img: "../assets/setup_glass_rgb.jpg", title: "✨ Panoramic Glass Showcase", desc: "Pillarless tempered glass + LCD AIO liquid cooler" },
        { val: "white", img: "../assets/setup_minimal_white.jpg", title: "🤍 Clean Minimal White", desc: "White chassis + silver-white board + white AIO" },
        { val: "stealth", img: "../assets/setup_stealth_black.jpg", title: "⬛ Stealth No-RGB Matte Black", desc: "Zero-RGB airflow mesh + blackout twin-tower air" },
        { val: "compact", img: "../assets/setup_compact_terra.jpg", title: "📦 Compact Mini-ITX (10.4L)", desc: "Fractal Terra SFF + ITX board + 37mm low-profile" }
      ]
    }
  ];

  function openWizard() {
    guardUnsavedChanges("30-Second Guided Builder", () => {
      state.wizardStep = 0;
      state.wizardAnswers = {};
      document.getElementById("wizard-modal").classList.add("open");
      renderWizardStep();
    });
  }

  function renderWizardStep() {
    const step = WIZARD_STEPS_EN[state.wizardStep];
    const body = document.getElementById("wizard-modal-body");
    body.innerHTML = `
      <div class="wiz-progress">${WIZARD_STEPS_EN.map((_, i) => `<div class="wiz-step-bar ${i <= state.wizardStep ? "active" : ""}"></div>`).join("")}</div>
      <h3 style="font-size:1.05rem;font-weight:900;margin-bottom:4px;">${step.title}</h3>
      <p style="font-size:0.78rem;color:var(--text-secondary);">${step.desc}</p>
      <div class="wiz-options-grid">
        ${step.options.map((o) => `
          <button type="button" class="wiz-opt-card" data-wiz-val="${o.val}">
            ${o.img ? `<div class="wiz-opt-media"><img src="${o.img}" alt="${o.title}" loading="lazy"></div>` : ""}
            <div class="wiz-opt-body">
              <div class="wiz-opt-title">${o.title}</div>
              <div class="wiz-opt-desc">${o.desc}</div>
            </div>
          </button>
        `).join("")}
      </div>
      ${state.wizardStep > 0 ? `<div class="wiz-footer-bar"><button type="button" class="nav-btn" id="btn-wiz-back">← Back</button><span style="font-size:0.72rem;color:var(--text-muted);">Step ${state.wizardStep + 1} / 3</span></div>` : ""}
    `;
    body.querySelectorAll("[data-wiz-val]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.wizardAnswers[step.key] = btn.dataset.wizVal;
        if (state.wizardStep < WIZARD_STEPS_EN.length - 1) {
          state.wizardStep += 1;
          renderWizardStep();
        } else {
          finalizeWizard();
        }
      });
    });
    body.querySelector("#btn-wiz-back")?.addEventListener("click", () => {
      state.wizardStep -= 1;
      renderWizardStep();
    });
  }

  function finalizeWizard() {
    const { goal, budget, vibe } = state.wizardAnswers;
    const next = { cpu: "r7_9700x", motherboard: "mb_b850_tomahawk", gpu: "rx9070xt", ram_ssd: "ram32_ssd2t", cooler: "cooler_ak400", psu: "psu_850_atx31", case: "case_north", monitor: "mon_wqhd_ips", keyboard: "kb_keychron", desk: "desk_flexispot_e7" };
    if (goal === "fps") { next.cpu = budget === "entry" ? "r5_9600x" : "r7_9800x3d"; next.gpu = budget === "high" ? "rtx5070ti" : (budget === "entry" ? "rtx5060" : "rtx5070"); next.monitor = budget === "entry" ? "mon_wqhd_ips" : "mon_lg_oled_280"; next.keyboard = "kb_wooting"; next.cooler = budget === "entry" ? "cooler_ak400" : "cooler_aio_360"; }
    else if (goal === "ai") { next.cpu = budget === "high" ? "cu7_265k" : "r7_9700x"; next.motherboard = budget === "high" ? "mb_b860_tomahawk" : "mb_b850_tomahawk"; next.gpu = budget === "high" ? "rtx5080" : "rtx5060ti_16g"; next.ram_ssd = "ram64_ssd2t"; next.psu = budget === "high" ? "psu_1000_atx31" : "psu_750_atx31"; next.monitor = "mon_34_curved"; next.keyboard = "kb_hhkb"; }
    else if (goal === "creator") { next.cpu = "cu7_265k"; next.motherboard = budget === "high" ? "mb_z890_strix" : "mb_b860_tomahawk"; next.gpu = budget === "high" ? "rtx5080" : (budget === "entry" ? "rtx5060ti_16g" : "rtx5070ti"); next.ram_ssd = budget === "high" ? "ram64_gen5_2t" : "ram64_ssd2t"; next.cooler = "cooler_aio_360"; next.psu = budget === "high" ? "psu_1000_atx31" : "psu_850_atx31"; next.monitor = budget === "entry" ? "mon_34_curved" : "mon_msi_4k_oled"; next.keyboard = "kb_hhkb"; }
    else if (goal === "office") { next.cpu = "r5_7600"; next.motherboard = "mb_b650m_pro_rs"; next.gpu = budget === "entry" ? "igpu_only" : "rtx5060"; next.ram_ssd = "ram32_ssd1t"; next.psu = budget === "entry" ? "psu_650_bronze" : "psu_750_atx31"; next.monitor = "mon_24_office"; next.keyboard = "kb_nuphy"; }
    else { next.cpu = budget === "high" ? "r7_9800x3d" : (budget === "entry" ? "r5_9600x" : "r7_9700x"); next.gpu = budget === "high" ? "rtx5070ti" : (budget === "entry" ? "rtx5060ti_16g" : "rx9070xt"); next.psu = budget === "entry" ? "psu_750_atx31" : "psu_850_atx31"; }

    const isIntel = next.cpu === "cu7_265k" || next.cpu === "cu5_245k";
    if (vibe === "glass") { next.case = budget === "high" ? "case_o11_vision" : "case_h6_flow"; next.cooler = budget === "entry" ? "cooler_aio_240" : "cooler_aio_360"; }
    else if (vibe === "white") { next.case = "case_h5_white"; next.motherboard = isIntel ? "mb_b860_strix_white" : (budget === "entry" ? "mb_b650m_pro_rs" : "mb_b850_strix_white"); next.cooler = "cooler_aio_240_white"; if (goal !== "fps") next.keyboard = "kb_nuphy"; next.desk = budget === "entry" ? "desk_budget_stand" : "desk_white_pro"; }
    else if (vibe === "stealth") { next.case = "case_4000d_black"; next.motherboard = isIntel ? "mb_b860_tomahawk" : "mb_b850_tomahawk"; next.cooler = (budget === "high" || isIntel || next.cpu === "r7_9800x3d") ? "cooler_nh_d15" : "cooler_ak400"; if (goal !== "fps") next.keyboard = budget === "entry" ? "kb_keychron" : "kb_hhkb"; next.desk = budget === "entry" ? "desk_ergotron_only" : "desk_flexispot_e7"; }
    else if (vibe === "compact") { next.case = "case_terra"; next.cpu = "r7_9700x"; next.motherboard = "mb_b650i_itx"; next.cooler = "cooler_low_profile"; if (next.gpu === "rtx5080" || next.gpu === "rtx5070ti") next.gpu = "rtx5070"; if (goal !== "fps") next.keyboard = "kb_nuphy"; }
    else { next.case = "case_north"; if (goal !== "fps") next.keyboard = budget === "high" ? "kb_hhkb" : "kb_keychron"; }

    state.build = next;
    state.presetId = "custom";
    state.hasUnsavedChanges = true;
    document.getElementById("wizard-modal").classList.remove("open");
    renderAll();
    showToast("Coordinated build generated! Swap any component freely.");
  }

  function openCartModal() {
    const ev = global.DeskSwipeEngine.evaluateBuild(state.build, state.includeDesk, state.discountPct);
    const activeCats = global.DeskSwipeData.CATEGORIES.filter((c) => c.group === "pc" || state.includeDesk);
    const body = document.getElementById("cart-modal-body");
    body.innerHTML = `<div style="display:flex;flex-direction:column;gap:8px;">${activeCats.map((cat) => {
      const part = ev.parts[cat.key];
      if (!part || part.price === 0) return "";
      const links = getGlobalLinks(part);
      return `<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;padding:10px 12px;border-radius:10px;border:1px solid var(--border-subtle);background:var(--bg-page);">
        <div><div style="font-size:0.68rem;color:var(--text-muted);font-weight:800;">${EN_CATEGORIES[cat.key].label}</div><div style="font-size:0.84rem;font-weight:800;">${cleanNameEn(part)}</div><div class="mono" style="font-size:0.74rem;color:var(--text-secondary);">Est. ${formatUsd(toUsd(part.price))}</div></div>
        <div class="slot-actions">
          ${IS_JA_BROWSER ? `<a href="${links.rakuten}" target="_blank" rel="noopener nofollow" class="btn-shop-mini btn-shop-rak">🇯🇵 楽天 ↗</a><a href="${links.yahoo}" target="_blank" rel="noopener nofollow" class="btn-shop-mini btn-shop-yah">🇯🇵 Yahoo ↗</a>` : ""}
          <a href="${links.ebay}" target="_blank" rel="noopener noreferrer" class="btn-shop-mini btn-shop-yah">eBay Deals ↗</a>
          <a href="${links.official}" target="_blank" rel="noopener noreferrer" class="btn-shop-mini btn-shop-rak">${links.officialLabel}</a>
          <a href="${links.bh}" target="_blank" rel="noopener noreferrer" class="btn-shop-mini" style="border:1px solid var(--border-subtle);color:var(--text-secondary);">B&H ↗</a>
          <a href="${links.amazon}" target="_blank" rel="noopener noreferrer" class="btn-shop-mini" style="border:1px solid var(--border-subtle);color:var(--text-secondary);">Amazon US ↗</a>
        </div>
      </div>`;
    }).join("")}</div>`;
    document.getElementById("cart-modal").classList.add("open");
  }

  function getHistory() { try { return JSON.parse(localStorage.getItem(STORAGE_HISTORY_KEY) || "[]"); } catch (_) { return []; } }
  function updateHistoryCount() { const el = document.getElementById("history-count"); if (el) el.textContent = String(getHistory().length); }
  function saveCurrentBuild() {
    const ev = global.DeskSwipeEngine.evaluateBuild(state.build, state.includeDesk, state.discountPct);
    const list = getHistory();
    list.unshift({ id: Date.now(), title: `${cleanNameEn(ev.parts.cpu).replace("AMD ", "").replace("Intel ", "")} × ${cleanNameEn(ev.parts.gpu).replace("GeForce ", "").replace("Radeon ", "")}`, totalUsd: toUsd(ev.pricing.activeTotal), includeDesk: state.includeDesk, build: Object.assign({}, state.build) });
    localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(list.slice(0, 4)));
    state.hasUnsavedChanges = false;
    updateHistoryCount();
    showToast("Saved build to comparison list (max 4)");
  }

  function openCompareModal() {
    const list = getHistory();
    const data = global.DeskSwipeData;
    const body = document.getElementById("compare-modal-body");
    if (!list.length) {
      body.innerHTML = `<p style="text-align:center;padding:28px;color:var(--text-secondary);">No saved builds yet. Click "Save to Compare" to evaluate up to 4 builds side-by-side.</p>`;
    } else {
      body.innerHTML = `<div class="compare-wrap"><table class="compare-table"><thead><tr><th>Part</th>${list.map((it) => `<th><div style="font-weight:800;">${it.title}</div><div class="mono" style="color:var(--ok-text);margin:4px 0;">${formatUsd(it.totalUsd)}</div><button type="button" class="btn-swap" data-restore-id="${it.id}">Restore</button> <button type="button" class="btn-swap" data-del-id="${it.id}">Delete</button></th>`).join("")}</tr></thead><tbody>${data.CATEGORIES.map((c) => `<tr><th>${EN_CATEGORIES[c.key].label}</th>${list.map((it) => `<td>${cleanNameEn(data.getPart(c.key, it.build[c.key]))}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
      body.querySelectorAll("[data-restore-id]").forEach((b) => b.addEventListener("click", () => {
        const found = list.find((x) => String(x.id) === b.dataset.restoreId);
        if (found) {
          document.getElementById("compare-modal").classList.remove("open");
          guardUnsavedChanges(`Restore "${found.title}"`, () => { state.build = Object.assign({}, found.build); state.includeDesk = Boolean(found.includeDesk); state.presetId = "custom"; state.hasUnsavedChanges = false; renderAll(); showToast(`Restored ${found.title}`); });
        }
      }));
      body.querySelectorAll("[data-del-id]").forEach((b) => b.addEventListener("click", () => {
        localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(list.filter((x) => String(x.id) !== b.dataset.delId)));
        updateHistoryCount();
        openCompareModal();
      }));
    }
    document.getElementById("compare-modal").classList.add("open");
  }

  document.addEventListener("DOMContentLoaded", () => {
    initTheme();
    if (IS_JA_BROWSER) {
      const jb = document.getElementById("ja-locale-rescue-banner");
      const jl = document.getElementById("ja-locale-rescue-link");
      if (jb) jb.style.display = "block";
      if (jl && global.location.search) jl.href = "https://fhmch.github.io/DeskSwipe/" + global.location.search;
    }
    document.getElementById("btn-theme-toggle")?.addEventListener("click", toggleTheme);
    document.getElementById("btn-open-wizard")?.addEventListener("click", openWizard);
    document.getElementById("btn-open-wizard-hero")?.addEventListener("click", openWizard);
    document.getElementById("btn-open-compare")?.addEventListener("click", openCompareModal);
    document.getElementById("btn-open-cart")?.addEventListener("click", openCartModal);
    document.getElementById("mobile-bar-cart")?.addEventListener("click", openCartModal);
    document.getElementById("btn-save-build")?.addEventListener("click", saveCurrentBuild);
    document.getElementById("btn-copy-url")?.addEventListener("click", () => navigator.clipboard?.writeText(buildShareUrl()).then(() => showToast("Share URL copied!")));
    document.getElementById("btn-share-x")?.addEventListener("click", () => {
      const ev = global.DeskSwipeEngine.evaluateBuild(state.build, state.includeDesk, state.discountPct);
      const txt = `Custom PC Build Check:\nCPU: ${cleanNameEn(ev.parts.cpu)}\nGPU: ${cleanNameEn(ev.parts.gpu)}\nEst. Total: ${formatUsd(toUsd(ev.pricing.activeTotal))} (${ev.overallStatus === "ok" ? "ALL CLEAR" : "Review Needed"})\n`;
      global.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(txt)}&url=${encodeURIComponent(buildShareUrl())}&hashtags=PCBuild,DeskSwipe`, "_blank", "noopener");
    });
    document.querySelectorAll("[data-scope]").forEach((b) => b.addEventListener("click", () => { state.includeDesk = b.dataset.scope === "all"; renderAll(); }));
    document.getElementById("point-rate-slider")?.addEventListener("input", (e) => { state.discountPct = Number(e.target.value); renderAll(); });
    document.getElementById("drawer-compat-only")?.addEventListener("change", (e) => { state.onlyCompatibleInDrawer = e.target.checked; renderPartDrawerContent(); });
    document.getElementById("drawer-close-btn")?.addEventListener("click", closePartDrawer);
    document.getElementById("part-drawer-backdrop")?.addEventListener("click", (e) => { if (e.target.id === "part-drawer-backdrop") closePartDrawer(); });
    document.querySelectorAll("[data-close-modal]").forEach((b) => b.addEventListener("click", () => b.closest(".modal-overlay")?.classList.remove("open")));
    document.querySelectorAll(".modal-overlay").forEach((ov) => ov.addEventListener("click", (e) => { if (e.target === ov) ov.classList.remove("open"); }));
    hydrateFromUrl();
  });
})(window);
