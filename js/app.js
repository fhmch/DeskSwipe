/**
 * DeskSwipe v2.0 — Interactive PC & Desk Configurator Application
 */
(function (global) {
  "use strict";

  const STORAGE_HISTORY_KEY = "deskswipe_v2_history";
  const STORAGE_THEME_KEY = "deskswipe_v2_theme";

  let state = {
    presetId: "wqhd_best",
    includeDesk: false,
    pointRatePct: 6,
    build: {},
    hasUnsavedChanges: false,
    activeDrawerCat: null,
    onlyCompatibleInDrawer: true,
    wizardStep: 0,
    wizardAnswers: {}
  };

  function trackEvent(name, params) {
    if (typeof global.gtag === "function") {
      global.gtag("event", name, params || {});
    }
  }

  function formatYen(n) {
    return "¥" + Math.round(n || 0).toLocaleString("ja-JP");
  }

  function showToast(msg) {
    const el = document.getElementById("studio-toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove("show"), 2800);
  }

  /* =========================================================================
     THEME MANAGEMENT (Default: Matte Graphite Dark + 1-Click Light Toggle)
     ========================================================================= */
  function initTheme() {
    const saved = localStorage.getItem(STORAGE_THEME_KEY);
    if (saved === "light") {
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
    btn.textContent = isLight ? "🌙 ダーク表示" : "☀️ ライト表示";
  }

  /* =========================================================================
     UNSAVED STATE PROTECTION GUARD (Save / Discard / Cancel)
     ========================================================================= */
  function guardUnsavedChanges(actionDesc, onProceed) {
    if (!state.hasUnsavedChanges) {
      onProceed();
      return;
    }
    const ev = global.DeskSwipeEngine.evaluateBuild(state.build, state.includeDesk, state.pointRatePct);
    const p = ev.parts;
    const modal = document.getElementById("confirm-overwrite-modal");
    const body = document.getElementById("confirm-overwrite-body");
    if (!modal || !body) {
      onProceed();
      return;
    }

    body.innerHTML = `
      <p style="font-size:0.84rem;color:var(--text-secondary);line-height:1.65;">
        <strong>「${actionDesc}」</strong>を実行すると、現在のカスタマイズ・診断構成が上書きされます。<br>
        進む前に現在の構成を比較リストへ保存しますか？
      </p>
      <div class="confirm-summary-card">
        <div style="font-size:0.7rem;color:var(--text-muted);font-weight:800;margin-bottom:3px;">現在の構成（未保存）</div>
        <div style="font-weight:800;color:var(--text-primary);">${p.cpu.name} × ${p.gpu.name}</div>
        <div class="mono" style="font-size:0.82rem;color:var(--ok-text);font-weight:800;margin-top:4px;">合計目安: ${formatYen(ev.pricing.activeTotal)}</div>
      </div>
      <div class="confirm-actions">
        <button type="button" class="nav-btn" id="btn-guard-cancel">キャンセル</button>
        <button type="button" class="nav-btn" id="btn-guard-discard" style="color:var(--warn-text);border-color:rgba(245,158,11,0.4);">保存せず進む</button>
        <button type="button" class="nav-btn nav-btn-primary" id="btn-guard-save">📌 保存して進む</button>
      </div>
    `;

    modal.classList.add("open");

    body.querySelector("#btn-guard-cancel").addEventListener("click", () => {
      modal.classList.remove("open");
    });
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

  /* =========================================================================
     URL & PRESET INITIALIZATION
     ========================================================================= */
  function applyPreset(presetId, silent) {
    const data = global.DeskSwipeData;
    const mappedId = data.LEGACY_PRESET_MAP[presetId] || presetId;
    const preset = data.PRESETS.find((p) => p.id === mappedId) || data.PRESETS[0];
    state.presetId = preset.id;
    state.includeDesk = Boolean(preset.includeDesk);
    state.build = Object.assign({}, preset.parts);
    state.hasUnsavedChanges = false;
    renderAll();
    if (!silent) {
      trackEvent("preset_select", { preset_id: preset.id });
      showToast(`プリセット「${preset.label}」を読み込みました`);
    }
  }

  function hydrateFromUrl() {
    const data = global.DeskSwipeData;
    const params = new URLSearchParams(global.location.search);
    const presetParam = params.get("preset");
    const buildParam = params.get("b");
    const deskParam = params.get("desk");

    applyPreset(presetParam || "wqhd_best", true);

    if (buildParam) {
      const pairs = buildParam.split(",");
      for (const pair of pairs) {
        const [k, v] = pair.split(":");
        if (k && v && data.PARTS_DB[k] && data.PARTS_DB[k].some((x) => x.id === v)) {
          state.build[k] = v;
        }
      }
      state.presetId = "custom";
    }
    if (deskParam === "1") state.includeDesk = true;
    if (deskParam === "0") state.includeDesk = false;
    renderAll();
  }

  function buildShareUrl() {
    const partsStr = global.DeskSwipeData.CATEGORIES.map((c) => `${c.key}:${state.build[c.key]}`).join(",");
    const u = new URL(global.location.href.split("?")[0]);
    u.searchParams.set("b", partsStr);
    u.searchParams.set("desk", state.includeDesk ? "1" : "0");
    return u.toString();
  }

  /* =========================================================================
     RENDERING
     ========================================================================= */
  function renderPresetBar() {
    const container = document.getElementById("preset-bar");
    if (!container) return;
    const presets = global.DeskSwipeData.PRESETS;
    container.innerHTML = presets
      .map((p) => {
        const active = state.presetId === p.id ? "active" : "";
        return `
          <button type="button" class="preset-chip ${active}" data-preset="${p.id}">
            <span class="preset-chip-title">${p.label}</span>
            <span class="preset-chip-sub">${p.shortDesc}</span>
          </button>
        `;
      })
      .join("");
    container.querySelectorAll("[data-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const targetId = btn.dataset.preset;
        const targetPreset = presets.find((x) => x.id === targetId);
        guardUnsavedChanges(
          targetPreset ? `プリセット「${targetPreset.label}」へ切替` : "別プリセットへ切替",
          () => applyPreset(targetId)
        );
      });
    });
  }

  function renderBuildTable(evalResult) {
    const data = global.DeskSwipeData;
    const p = evalResult.parts;

    // Scene banner
    const sceneImg = document.getElementById("scene-hero-img");
    const sceneTitle = document.getElementById("scene-title");
    const sceneDesc = document.getElementById("scene-desc");
    const presetObj = data.PRESETS.find((x) => x.id === state.presetId);
    if (sceneImg && p.case) sceneImg.src = p.case.heroImg || "assets/setup_nordic_wood.jpg";
    if (sceneTitle) {
      sceneTitle.textContent = presetObj
        ? `${presetObj.label} — ${p.cpu.name.replace("AMD ", "").replace("Intel ", "")} × ${p.gpu.name.replace("GeForce ", "").replace("Radeon ", "")}`
        : `カスタム構成 — ${p.cpu.name.replace("AMD ", "").replace("Intel ", "")} × ${p.gpu.name.replace("GeForce ", "").replace("Radeon ", "")}`;
    }
    if (sceneDesc) {
      const vibeSummaries = {
        wood: "🌲 北欧ウォールナット統一：天然木フロントケース × 静音冷却 × 木目書斎テイスト",
        glass: "✨ ピラーレス曲面ガラス統一：パノラマ強化ガラス × 簡易水冷で魅せる内部構成",
        white: "🤍 クリーンホワイト統一：白ケース × 白銀マザー × 白簡易水冷 × 白デスク調和",
        stealth: "⬛ ステルスブラック統一：RGB発光ゼロ × 高エアフロー黒メッシュ × 静音空冷",
        compact: "📦 極小Mini-ITX統一：10.4L 天然木アルミケース × ITXマザー × 37mm極薄空冷"
      };
      const vibeHint = p.case && vibeSummaries[p.case.vibe] ? vibeSummaries[p.case.vibe] : "";
      sceneDesc.textContent = presetObj
        ? presetObj.tagline
        : `${vibeHint}（${p.motherboard.chipset} / ${p.psu.wattage}W 電源）`;
    }

    // Scope buttons
    document.querySelectorAll("[data-scope]").forEach((b) => {
      const wantDesk = b.dataset.scope === "all";
      b.classList.toggle("active", state.includeDesk === wantDesk);
    });

    // Determine which slots have error
    const errIds = new Set(evalResult.checks.filter((c) => c.status === "error").map((c) => c.id));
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
      const shops = data.getShopLinks(part);
      const isErr = Boolean(slotErrorMap[cat.key]);
      const isDeskMuted = cat.group === "desk" && !state.includeDesk;
      const rowHtml = `
        <div class="slot-row ${isErr ? "has-error" : ""} ${isDeskMuted ? "desk-muted" : ""}">
          <div class="slot-cat-col">
            <div class="slot-cat-label">${cat.label}</div>
            <div class="slot-cat-sub">${cat.sub}</div>
          </div>
          <img class="slot-thumb" src="${part.img}" alt="${part.name}" loading="lazy">
          <div>
            <div class="slot-part-top">
              <span class="slot-part-name">${part.name}</span>
              <span class="part-badge">${part.badge}</span>
            </div>
            <div class="slot-specs-line">
              ${(part.specs || []).map((s) => `<span class="spec-chip">${s}</span>`).join("")}
            </div>
          </div>
          <div class="slot-right-col">
            <div class="slot-price">${part.price === 0 ? "¥0" : formatYen(part.price)}</div>
            <div class="slot-actions">
              <button type="button" class="btn-swap" data-open-drawer="${cat.key}">変更</button>
              ${part.price > 0 ? `<a href="${shops.rakuten}" target="_blank" rel="noopener nofollow" class="btn-shop-mini btn-shop-rak">楽天 ↗</a>` : ""}
              ${part.price > 0 ? `<a href="${shops.yahoo}" target="_blank" rel="noopener nofollow" class="btn-shop-mini btn-shop-yah">Yahoo ↗</a>` : ""}
            </div>
          </div>
        </div>
      `;
      if (cat.group === "pc") pcRows.push(rowHtml);
      else deskRows.push(rowHtml);
    }

    const listEl = document.getElementById("build-slots-container");
    if (listEl) {
      const deskSectionHtml = state.includeDesk
        ? `
          <div class="group-divider">
            <span>🪑 デスク空間・周辺機器（3パーツ）— 見積もりに含む</span>
            <span class="mono">小計 ${formatYen(evalResult.pricing.deskTotal)}</span>
          </div>
          ${deskRows.join("")}
        `
        : `
          <div class="desk-expand-banner">
            <div>
              <div style="font-size:0.82rem;font-weight:800;color:var(--text-primary);">🪑 モニター・キーボード・昇降デスクもまとめて見積もりますか？</div>
              <div style="font-size:0.72rem;color:var(--text-secondary);">現在「PC本体のみ (7点)」を表示中。デスク周辺3点を追加すると参考 +${formatYen(evalResult.pricing.deskTotal)} です。</div>
            </div>
            <button type="button" class="desk-expand-btn" id="btn-inline-include-desk">＋ デスク環境込み (10点) に切り替える</button>
          </div>
        `;

      listEl.innerHTML = `
        <div class="group-divider">
          <span>🖥️ PC本体コア構成（7パーツ）</span>
          <span class="mono">小計 ${formatYen(evalResult.pricing.pcTotal)}</span>
        </div>
        ${pcRows.join("")}
        ${deskSectionHtml}
      `;
      listEl.querySelectorAll("[data-open-drawer]").forEach((btn) => {
        btn.addEventListener("click", () => openPartDrawer(btn.dataset.openDrawer));
      });
      listEl.querySelector("#btn-inline-include-desk")?.addEventListener("click", () => {
        state.includeDesk = true;
        renderAll();
        showToast("デスク空間・周辺機器（3点）を見積もりに追加しました");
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
      <svg viewBox="0 0 340 114" width="100%" height="102" role="img" aria-label="PCケース内部物理クリアランス図解">
        <!-- Case Chassis Frame -->
        <rect x="10" y="8" width="244" height="98" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.28" stroke-width="1.5" stroke-dasharray="4 3"/>
        <text x="18" y="21" font-size="8.5" fill="currentColor" opacity="0.6" font-family="JetBrains Mono, monospace">CASE: ${parts.case.name.split("（")[0]} (GPU MAX ${m.maxGpu}mm)</text>

        <!-- Motherboard Area -->
        <rect x="20" y="28" width="112" height="44" rx="4" fill="currentColor" fill-opacity="0.06" stroke="currentColor" stroke-opacity="0.2"/>
        <text x="27" y="40" font-size="8" fill="currentColor" opacity="0.7" font-family="JetBrains Mono, monospace">MB: ${parts.motherboard.formFactor} / ${parts.cpu.socket}</text>

        <!-- CPU Cooler Block (No overlap with MB label) -->
        <rect x="27" y="47" width="76" height="19" rx="3" fill="${coolerColor}" fill-opacity="0.24" stroke="${coolerColor}" stroke-width="1.4"/>
        <text x="33" y="60" font-size="8" fill="${coolerColor}" font-weight="700" font-family="JetBrains Mono, monospace">COOLER ${coolerText}</text>

        <!-- GPU Horizontal Bar -->
        ${m.gpuLen > 0 ? `
          <rect x="20" y="79" width="${gpuBarW}" height="18" rx="3" fill="${gpuColor}" fill-opacity="0.24" stroke="${gpuColor}" stroke-width="1.5"/>
          <text x="27" y="91" font-size="8.5" fill="${gpuColor}" font-weight="700" font-family="JetBrains Mono, monospace">GPU ${m.gpuLen}mm ${m.gpuMargin >= 0 ? "(+" + m.gpuMargin + "mm)" : "(OVER!)"}</text>
        ` : `
          <text x="27" y="91" font-size="8.5" fill="#9aa6b8" font-family="JetBrains Mono, monospace">内蔵GPU使用（スペース100%余裕）</text>
        `}

        <!-- Dimension Callout Right -->
        <line x1="262" y1="12" x2="262" y2="102" stroke="currentColor" stroke-opacity="0.28" stroke-width="1"/>
        <line x1="258" y1="12" x2="266" y2="12" stroke="currentColor" stroke-opacity="0.28" stroke-width="1"/>
        <line x1="258" y1="102" x2="266" y2="102" stroke="currentColor" stroke-opacity="0.28" stroke-width="1"/>
        <text x="270" y="54" font-size="8" fill="currentColor" opacity="0.55" font-family="JetBrains Mono, monospace">MAX COOLER</text>
        <text x="270" y="67" font-size="10" fill="currentColor" opacity="0.85" font-weight="700" font-family="JetBrains Mono, monospace">${parts.case.maxCoolerMm}mm</text>
      </svg>
    `;
  }

  function renderCockpit(evalResult) {
    const m = evalResult.metrics;
    const pr = evalResult.pricing;

    // Total & Effective Price
    document.getElementById("cockpit-total-val").textContent = formatYen(pr.activeTotal);
    document.getElementById("cockpit-price-sub").textContent = state.includeDesk
      ? `PC本体 ${formatYen(pr.pcTotal)} ＋ デスク環境 ${formatYen(pr.deskTotal)}`
      : `PC本体 7パーツ合計（デスク環境 +${formatYen(pr.deskTotal)} は別計算）`;
    document.getElementById("point-rate-display").textContent = `${pr.pointRatePct}% 還元想定`;
    document.getElementById("point-effective-val").textContent = `実質 ${formatYen(pr.effectivePrice)}`;
    document.getElementById("point-saved-text").textContent = `約 ${formatYen(pr.estimatedPoints)} 分のポイント還元目安（楽天SPU/PayPay）`;

    // Mobile sticky bar
    const mobPrice = document.getElementById("mobile-bar-price");
    const mobStatus = document.getElementById("mobile-bar-status");
    if (mobPrice) mobPrice.textContent = formatYen(pr.activeTotal);
    if (mobStatus) {
      mobStatus.textContent = evalResult.overallStatus === "error"
        ? `干渉エラー ${evalResult.errorCount}件`
        : (evalResult.overallStatus === "warn" ? `注意 ${evalResult.warnCount}件` : "互換性 ALL CLEAR");
      mobStatus.style.color = evalResult.overallStatus === "error" ? "var(--err-text)" : (evalResult.overallStatus === "warn" ? "var(--warn-text)" : "var(--ok-text)");
    }

    // Compatibility Status Pill
    const statusPill = document.getElementById("compat-status-pill");
    statusPill.className = `compat-status-pill ${evalResult.overallStatus}`;
    if (evalResult.overallStatus === "ok") {
      statusPill.innerHTML = `<span>✅ 互換性・物理寸法 ALL CLEAR</span><span class="mono">0 ERRORS</span>`;
    } else if (evalResult.overallStatus === "warn") {
      statusPill.innerHTML = `<span>⚠️ 動作可能（注意ポイント ${evalResult.warnCount}件）</span><span class="mono">${evalResult.warnCount} WARN</span>`;
    } else {
      statusPill.innerHTML = `<span>⛔ 物理干渉・規格エラー ${evalResult.errorCount}件</span><span class="mono">${evalResult.errorCount} ERR</span>`;
    }

    // SVG Clearance + Meters
    document.getElementById("clearance-svg-box").innerHTML = renderClearanceSvg(m, evalResult.parts);

    const psuTone = m.psuLoadPct > 85 ? "error" : (m.psuLoadPct > 70 ? "warn" : "ok");
    document.getElementById("meters-box").innerHTML = `
      <div class="meter-block">
        <div class="meter-head">
          <span class="meter-name">GPU全長 vs ケース上限</span>
          <span class="meter-val">${m.gpuLen > 0 ? `${m.gpuLen}mm / ${m.maxGpu}mm (${m.gpuMargin >= 0 ? "+" + m.gpuMargin + "mm" : m.gpuMargin + "mm"})` : "内蔵GPU (0mm)"}</span>
        </div>
        <div class="meter-track"><div class="meter-fill ${m.gpuStatus}" style="width:${m.gpuPct}%"></div></div>
      </div>
      <div class="meter-block">
        <div class="meter-head">
          <span class="meter-name">CPUクーラー vs ケース上限</span>
          <span class="meter-val">${m.coolerSummaryText}</span>
        </div>
        <div class="meter-track"><div class="meter-fill ${m.coolerStatus}" style="width:${m.coolerRatioPct}%"></div></div>
      </div>
      <div class="meter-block">
        <div class="meter-head">
          <span class="meter-name">推定ピーク電力 vs 電源容量</span>
          <span class="meter-val">${m.estimatedPeakW}W / ${m.psuWattage}W (推奨 ${m.recommendedPsuW}W+)</span>
        </div>
        <div class="meter-track"><div class="meter-fill ${psuTone}" style="width:${m.psuLoadPct}%"></div></div>
      </div>
    `;

    // Check Details (show errors & warnings first, then ok)
    const sortedChecks = [...evalResult.checks].sort((a, b) => {
      const rank = { error: 0, warn: 1, ok: 2 };
      return rank[a.status] - rank[b.status];
    });
    const checksEl = document.getElementById("compat-checks-list");
    checksEl.innerHTML = sortedChecks
      .map((c, idx) => {
        const icon = c.status === "error" ? "⛔" : (c.status === "warn" ? "⚠️" : "✓");
        return `
          <div class="check-item ${c.status}">
            <div class="check-item-head">${icon} ${c.label}</div>
            <div class="check-item-detail">${c.detail}</div>
            ${c.fixPatch ? `<button type="button" class="btn-autofix" data-fix-idx="${idx}">⚡ ${c.fixLabel}</button>` : ""}
          </div>
        `;
      })
      .join("");

    checksEl.querySelectorAll("[data-fix-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const c = sortedChecks[Number(btn.dataset.fixIdx)];
        if (c && c.fixPatch) {
          Object.assign(state.build, c.fixPatch);
          state.presetId = "custom";
          state.hasUnsavedChanges = true;
          renderAll();
          showToast(`自動修正しました: ${c.fixLabel}`);
        }
      });
    });

    // Performance Matrix
    document.getElementById("perf-fhd").textContent = m.fhdFps > 0 ? `${m.fhdFps} fps` : "事務向け";
    document.getElementById("perf-wqhd").textContent = m.wqhdFps > 0 ? `${m.wqhdFps} fps` : "—";
    document.getElementById("perf-4k").textContent = m.uhdFps > 0 ? `${m.uhdFps} fps` : "—";
    document.getElementById("perf-llm").textContent = `${m.llmTier}${m.vram > 0 ? ` (VRAM ${m.vram}GB)` : ""}`;
    const balEl = document.getElementById("perf-balance");
    balEl.textContent = m.balanceLabel;
    balEl.style.color = m.balanceTone === "warn" ? "var(--warn-text)" : "var(--ok-text)";
  }

  function renderAll() {
    const evalResult = global.DeskSwipeEngine.evaluateBuild(state.build, state.includeDesk, state.pointRatePct);
    renderPresetBar();
    renderBuildTable(evalResult);
    renderCockpit(evalResult);
    updateHistoryCount();
    if (state.activeDrawerCat) renderPartDrawerContent();
  }

  /* =========================================================================
     PART PICKER SLIDE-OVER DRAWER
     ========================================================================= */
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
    const catMeta = data.CATEGORIES.find((c) => c.key === catKey);
    const currentPart = data.getPart(catKey, state.build[catKey]);
    const candidates = data.PARTS_DB[catKey] || [];

    document.getElementById("drawer-title").textContent = `${catMeta.label} を選択（${candidates.length}候補）`;
    const chk = document.getElementById("drawer-compat-only");
    if (chk) chk.checked = state.onlyCompatibleInDrawer;

    const rows = candidates.map((cand) => {
      const check = global.DeskSwipeEngine.checkCandidateCompatibility(catKey, cand, state.build);
      return { cand, check };
    });

    const filtered = state.onlyCompatibleInDrawer
      ? rows.filter((r) => r.check.compatible || r.cand.id === currentPart.id)
      : rows;

    const listEl = document.getElementById("drawer-list");
    listEl.innerHTML = filtered
      .map(({ cand, check }) => {
        const isEquipped = cand.id === currentPart.id;
        const diff = cand.price - currentPart.price;
        const diffHtml = isEquipped
          ? `<span class="cand-diff" style="color:var(--accent-text)">現在装備中</span>`
          : (diff === 0
              ? `<span class="cand-diff">±¥0</span>`
              : `<span class="cand-diff ${diff > 0 ? "plus" : "minus"}">${diff > 0 ? "+" : "-"}${formatYen(Math.abs(diff))}</span>`);
        const shops = data.getShopLinks(cand);
        return `
          <div class="cand-card ${isEquipped ? "equipped" : ""} ${!check.compatible ? "incompatible" : ""}">
            <div class="cand-top">
              <div>
                <div class="slot-part-top">
                  <span class="cand-name">${cand.name}</span>
                  <span class="part-badge">${cand.badge}</span>
                </div>
                <div class="slot-specs-line">
                  ${(cand.specs || []).map((s) => `<span class="spec-chip">${s}</span>`).join("")}
                </div>
              </div>
              <div class="cand-price-col">
                <div class="cand-price">${formatYen(cand.price)}</div>
                ${diffHtml}
              </div>
            </div>
            <p class="cand-reason">${cand.reason}</p>
            ${!check.compatible ? `<div class="cand-incompat-alert">⛔ 非互換: ${check.issues.join(" / ")}</div>` : ""}
            <div class="cand-footer">
              <button type="button" class="btn-equip ${isEquipped ? "done" : ""}" data-select-part="${cand.id}" ${isEquipped ? "disabled" : ""}>
                ${isEquipped ? "✓ 装備中" : "このパーツに変更する"}
              </button>
              ${cand.price > 0 ? `
                <div class="slot-actions">
                  <a href="${shops.rakuten}" target="_blank" rel="noopener nofollow" class="btn-shop-mini btn-shop-rak">楽天 ↗</a>
                  <a href="${shops.yahoo}" target="_blank" rel="noopener nofollow" class="btn-shop-mini btn-shop-yah">Yahoo ↗</a>
                </div>
              ` : ""}
            </div>
          </div>
        `;
      })
      .join("");

    listEl.querySelectorAll("[data-select-part]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const partId = btn.dataset.selectPart;
        state.build[catKey] = partId;
        // Auto-sync motherboard socket when switching CPU if user wants smooth experience
        if (catKey === "cpu") {
          const newCpu = data.getPart("cpu", partId);
          const curMb = data.getPart("motherboard", state.build.motherboard);
          if (newCpu && curMb && newCpu.socket !== curMb.socket) {
            const matchMb = data.PARTS_DB.motherboard.find((m) => m.socket === newCpu.socket);
            if (matchMb) {
              state.build.motherboard = matchMb.id;
              showToast(`ソケット(${newCpu.socket})に合わせてマザーボードも自動調整しました`);
            }
          }
        }
        state.presetId = "custom";
        state.hasUnsavedChanges = true;
        trackEvent("part_swap", { category: catKey, part_id: partId });
        renderAll();
        closePartDrawer();
      });
    });
  }

  /* =========================================================================
     30-SECOND GUIDED WIZARD MODAL (Visual Studio Cards + Back Button)
     ========================================================================= */
  const WIZARD_STEPS = [
    {
      key: "goal",
      title: "STEP 1 / 3 — 主な用途を教えてください",
      desc: "一番重視する使い方に合わせて、CPU・GPU・メモリの最適配分を決定します。",
      options: [
        { val: "wqhd_game", img: "assets/usage_gaming.jpg", title: "🎮 高画質ゲーム（WQHD / 最新AAA）", desc: "コスパと画質を両立した2026年末の王道ゲーミング構成" },
        { val: "fps", img: "assets/game_competitive_fps.jpg", title: "⚡ 競技FPS・240Hz+ 勝ちたい", desc: "Ryzen 9800X3D＋有機EL＋ラピッドトリガーで遅延ゼロへ" },
        { val: "ai", img: "assets/usage_ai_deeplearning.jpg", title: "🤖 ローカルAI / LLM・開発", desc: "VRAM 16GB CUDA＋DDR5 64GBで生成AI・開発を快適に" },
        { val: "creator", img: "assets/usage_creator_3d.jpg", title: "🎬 4K動画編集・3D制作・配信", desc: "Core Ultra 20コア QSV＋大容量高速SSDの制作特化構成" },
        { val: "office", img: "assets/usage_office_study.jpg", title: "💻 事務・学習・ライトゲーム", desc: "静音・省電力でデスク環境まで含めてコスパ良く整える" }
      ]
    },
    {
      key: "budget",
      title: "STEP 2 / 3 — PC本体の予算目安は？",
      desc: "2026年末の日本実売相場に基づき、最も費用対効果の高いパーツを選定します。",
      options: [
        { val: "entry", title: "💰 18万〜25万円（コスパ重視）", desc: "RTX 5060 / 5060 Ti クラスで無理なく始める堅実構成" },
        { val: "mid", title: "⚖️ 28万〜36万円（一番人気・万能）", desc: "RX 9070 XT / RTX 5070 ＋ B850 ＋ ATX 3.1電源の鉄板帯" },
        { val: "high", title: "🚀 45万円〜（妥協ゼロ・ハイエンド）", desc: "RTX 5070 Ti / 5080 ＋ 9800X3D / 265K の長期主力機" }
      ]
    },
    {
      key: "vibe",
      title: "STEP 3 / 3 — 好みのデスク・PCの雰囲気は？",
      desc: "完成イメージ写真から直感で選べます。選択した雰囲気に合わせて、ケースだけでなくマザーボード・冷却方式・周辺機器まで写真の世界観へ完全連動させます。",
      options: [
        { val: "wood", img: "assets/setup_nordic_wood.jpg", title: "🌲 北欧ウォールナット・書斎風", desc: "Fractal Design North（天然木フロント）＋静音冷却＋木目デスクで落ち着いた書斎に" },
        { val: "glass", img: "assets/setup_glass_rgb.jpg", title: "✨ ピラーレス曲面ガラス（魅せるPC）", desc: "NZXT H6 / Lian Li O11＋液晶ヘッド簡易水冷で内部パーツを美しく展示" },
        { val: "white", img: "assets/setup_minimal_white.jpg", title: "🤍 クリーン・ミニマルホワイト", desc: "白ケース＋白銀マザー＋白簡易水冷＋白デスク＆薄型白キーボードで完全白統一" },
        { val: "stealth", img: "assets/setup_stealth_black.jpg", title: "⬛ 光らない実用マットブラック", desc: "RGB発光ゼロの黒メッシュケース＋大型静音空冷＋黒アームで実用とコスパを極める" },
        { val: "compact", img: "assets/setup_compact_terra.jpg", title: "📦 極小コンパクト（Mini-ITX）", desc: "Fractal Design Terra（10.4L）＋ITXマザー＋37mm極薄空冷でデスク上を広く使う" }
      ]
    }
  ];

  function openWizard() {
    guardUnsavedChanges("30秒おまかせ診断をはじめる", () => {
      state.wizardStep = 0;
      state.wizardAnswers = {};
      document.getElementById("wizard-modal").classList.add("open");
      renderWizardStep();
    });
  }

  function closeWizard() {
    document.getElementById("wizard-modal").classList.remove("open");
  }

  function renderWizardStep() {
    const step = WIZARD_STEPS[state.wizardStep];
    const body = document.getElementById("wizard-modal-body");
    body.innerHTML = `
      <div class="wiz-progress">
        ${WIZARD_STEPS.map((_, i) => `<div class="wiz-step-bar ${i <= state.wizardStep ? "active" : ""}"></div>`).join("")}
      </div>
      <h3 style="font-size:1.05rem;font-weight:900;margin-bottom:4px;">${step.title}</h3>
      <p style="font-size:0.78rem;color:var(--text-secondary);">${step.desc}</p>
      <div class="wiz-options-grid">
        ${step.options
          .map(
            (opt) => `
          <button type="button" class="wiz-opt-card" data-wiz-val="${opt.val}">
            ${opt.img ? `<div class="wiz-opt-media"><img src="${opt.img}" alt="${opt.title}" loading="lazy"></div>` : ""}
            <div class="wiz-opt-body">
              <div class="wiz-opt-title">${opt.title}</div>
              <div class="wiz-opt-desc">${opt.desc}</div>
            </div>
          </button>
        `
          )
          .join("")}
      </div>
      ${state.wizardStep > 0 ? `
        <div class="wiz-footer-bar">
          <button type="button" class="nav-btn" id="btn-wiz-back">← 前の質問に戻る</button>
          <span style="font-size:0.72rem;color:var(--text-muted);">Step ${state.wizardStep + 1} / ${WIZARD_STEPS.length}</span>
        </div>
      ` : ""}
    `;
    body.querySelectorAll("[data-wiz-val]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.wizardAnswers[step.key] = btn.dataset.wizVal;
        if (state.wizardStep < WIZARD_STEPS.length - 1) {
          state.wizardStep += 1;
          renderWizardStep();
        } else {
          finalizeWizard();
        }
      });
    });
    body.querySelector("#btn-wiz-back")?.addEventListener("click", () => {
      if (state.wizardStep > 0) {
        state.wizardStep -= 1;
        renderWizardStep();
      }
    });
  }

  function finalizeWizard() {
    const { goal, budget, vibe } = state.wizardAnswers;
    const next = {
      cpu: "r7_9700x",
      motherboard: "mb_b850_tomahawk",
      gpu: "rx9070xt",
      ram_ssd: "ram32_ssd2t",
      cooler: "cooler_ak400",
      psu: "psu_850_atx31",
      case: "case_north",
      monitor: "mon_wqhd_ips",
      keyboard: "kb_keychron",
      desk: "desk_flexispot_e7"
    };

    if (goal === "fps") {
      next.cpu = budget === "entry" ? "r5_9600x" : "r7_9800x3d";
      next.gpu = budget === "high" ? "rtx5070ti" : (budget === "entry" ? "rtx5060" : "rtx5070");
      next.monitor = budget === "entry" ? "mon_wqhd_ips" : "mon_lg_oled_280";
      next.keyboard = "kb_wooting";
      next.cooler = budget === "entry" ? "cooler_ak400" : "cooler_aio_360";
    } else if (goal === "ai") {
      next.cpu = budget === "high" ? "cu7_265k" : "r7_9700x";
      next.motherboard = budget === "high" ? "mb_b860_tomahawk" : "mb_b850_tomahawk";
      next.gpu = budget === "high" ? "rtx5080" : "rtx5060ti_16g";
      next.ram_ssd = "ram64_ssd2t";
      next.psu = budget === "high" ? "psu_1000_atx31" : "psu_750_atx31";
      next.monitor = "mon_34_curved";
      next.keyboard = "kb_hhkb";
    } else if (goal === "creator") {
      next.cpu = "cu7_265k";
      next.motherboard = budget === "high" ? "mb_z890_strix" : "mb_b860_tomahawk";
      next.gpu = budget === "high" ? "rtx5080" : (budget === "entry" ? "rtx5060ti_16g" : "rtx5070ti");
      next.ram_ssd = budget === "high" ? "ram64_gen5_2t" : "ram64_ssd2t";
      next.cooler = "cooler_aio_360";
      next.psu = budget === "high" ? "psu_1000_atx31" : "psu_850_atx31";
      next.monitor = budget === "entry" ? "mon_34_curved" : "mon_msi_4k_oled";
      next.keyboard = "kb_hhkb";
    } else if (goal === "office") {
      next.cpu = "r5_7600";
      next.motherboard = "mb_b650m_pro_rs";
      next.gpu = budget === "entry" ? "igpu_only" : "rtx5060";
      next.ram_ssd = "ram32_ssd1t";
      next.psu = budget === "entry" ? "psu_650_bronze" : "psu_750_atx31";
      next.monitor = "mon_24_office";
      next.keyboard = "kb_nuphy";
    } else {
      // wqhd_game
      next.cpu = budget === "high" ? "r7_9800x3d" : (budget === "entry" ? "r5_9600x" : "r7_9700x");
      next.gpu = budget === "high" ? "rtx5070ti" : (budget === "entry" ? "rtx5060ti_16g" : "rx9070xt");
      next.psu = budget === "entry" ? "psu_750_atx31" : "psu_850_atx31";
      next.monitor = budget === "high" ? "mon_lg_oled_280" : "mon_wqhd_ips";
    }

    // Apply vibe with full aesthetic + physical harmony (Case + Motherboard + Cooler + Desk/Keyboard)
    const isIntel = next.cpu === "cu7_265k" || next.cpu === "cu5_245k";

    if (vibe === "glass") {
      // ピラーレス曲面ガラス: 必ず簡易水冷で魅せる内部構成へ
      next.case = budget === "high" ? "case_o11_vision" : "case_h6_flow";
      next.cooler = budget === "entry" ? "cooler_aio_240" : "cooler_aio_360";
      if (goal !== "fps" && goal !== "office") next.monitor = budget === "high" ? "mon_msi_4k_oled" : "mon_34_curved";
      next.desk = budget === "high" ? "desk_full_pro" : "desk_flexispot_e7";
    } else if (vibe === "white") {
      // クリーンホワイト: 白ケース・白銀マザー・白簡易水冷・白薄型KB・白デスクまで完全白統一
      next.case = "case_h5_white";
      if (isIntel) {
        next.motherboard = "mb_b860_strix_white";
      } else {
        next.motherboard = budget === "entry" ? "mb_b650m_pro_rs" : "mb_b850_strix_white";
      }
      next.cooler = "cooler_aio_240_white";
      if (goal !== "fps") next.keyboard = "kb_nuphy";
      next.desk = budget === "entry" ? "desk_budget_stand" : "desk_white_pro";
    } else if (vibe === "stealth") {
      // 光らない実用マットブラック: 非発光メッシュケース・黒静音空冷・黒系マザー・黒アーム
      next.case = "case_4000d_black";
      next.motherboard = isIntel ? "mb_b860_tomahawk" : "mb_b850_tomahawk";
      next.cooler = (budget === "high" || isIntel || next.cpu === "r7_9800x3d") ? "cooler_nh_d15" : "cooler_ak400";
      if (goal !== "fps") next.keyboard = budget === "entry" ? "kb_keychron" : "kb_hhkb";
      next.desk = budget === "entry" ? "desk_ergotron_only" : "desk_flexispot_e7";
    } else if (vibe === "compact") {
      // 極小コンパクト Mini-ITX: Terra + ITXマザー + 37mm薄型空冷 + 全長322mm以下GPU
      next.case = "case_terra";
      next.cpu = "r7_9700x";
      next.motherboard = "mb_b650i_itx";
      next.cooler = "cooler_low_profile";
      if (next.gpu === "rtx5080" || next.gpu === "rtx5070ti") next.gpu = "rtx5070";
      if (goal !== "fps") next.keyboard = "kb_nuphy";
      next.desk = "desk_flexispot_e7";
    } else {
      // 北欧ウォールナット: Fractal North + 静音黒/木目調和 + FlexiSpot木目
      next.case = "case_north";
      if (next.cooler === "cooler_aio_240_white") next.cooler = "cooler_nh_d15";
      if (goal !== "fps") next.keyboard = budget === "high" ? "kb_hhkb" : "kb_keychron";
      next.desk = "desk_flexispot_e7";
    }

    // Keep user's current PC-only / Desk-included scope intact (per user preference)
    state.build = next;
    state.presetId = "custom";
    state.hasUnsavedChanges = true;
    closeWizard();
    renderAll();
    trackEvent("wizard_complete", state.wizardAnswers);
    showToast("選択した雰囲気に合わせてパーツ一式を統一セットしました！");
  }

  /* =========================================================================
     BULK SHOPPING CART MODAL
     ========================================================================= */
  function openCartModal() {
    const evalResult = global.DeskSwipeEngine.evaluateBuild(state.build, state.includeDesk, state.pointRatePct);
    const data = global.DeskSwipeData;
    const activeCats = data.CATEGORIES.filter((c) => c.group === "pc" || state.includeDesk);
    const body = document.getElementById("cart-modal-body");

    body.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;padding:12px 14px;border-radius:12px;background:var(--bg-surface-2);border:1px solid var(--border-subtle);margin-bottom:14px;">
        <div>
          <div style="font-size:0.72rem;color:var(--text-muted);font-weight:700;">選択中の構成 合計目安（${activeCats.length}パーツ）</div>
          <div class="mono" style="font-size:1.35rem;font-weight:900;">${formatYen(evalResult.pricing.activeTotal)} <span style="font-size:0.8rem;color:var(--ok-text);">（${evalResult.pricing.pointRatePct}%還元時 実質 ${formatYen(evalResult.pricing.effectivePrice)}）</span></div>
        </div>
        <div style="font-size:0.72rem;color:var(--text-secondary);">※各モールの最新実売価格・ポイント還元・在庫を直接確認できます</div>
      </div>
      <div style="display:flex;flex-direction:column;gap:8px;">
        ${activeCats
          .map((cat) => {
            const part = evalResult.parts[cat.key];
            if (!part || part.price === 0) return "";
            const shops = data.getShopLinks(part);
            return `
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;padding:10px 12px;border-radius:10px;border:1px solid var(--border-subtle);background:var(--bg-page);">
                <div>
                  <div style="font-size:0.68rem;color:var(--text-muted);font-weight:800;">${cat.label}</div>
                  <div style="font-size:0.84rem;font-weight:800;">${part.name}</div>
                  <div class="mono" style="font-size:0.74rem;color:var(--text-secondary);">参考相場 ${formatYen(part.price)}</div>
                </div>
                <div class="slot-actions">
                  <a href="${shops.rakuten}" target="_blank" rel="noopener nofollow" class="btn-shop-mini btn-shop-rak">楽天市場で探す ↗</a>
                  <a href="${shops.yahoo}" target="_blank" rel="noopener nofollow" class="btn-shop-mini btn-shop-yah">Yahoo!で探す ↗</a>
                  <a href="${shops.kakaku}" target="_blank" rel="noopener noreferrer" class="btn-shop-mini" style="border:1px solid var(--border-subtle);color:var(--text-secondary);">価格.com ↗</a>
                </div>
              </div>
            `;
          })
          .join("")}
      </div>
    `;
    document.getElementById("cart-modal").classList.add("open");
  }

  /* =========================================================================
     HISTORY & SIDE-BY-SIDE COMPARE
     ========================================================================= */
  function getHistory() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_HISTORY_KEY) || "[]");
    } catch (_) {
      return [];
    }
  }

  function updateHistoryCount() {
    const el = document.getElementById("history-count");
    if (el) el.textContent = String(getHistory().length);
  }

  function saveCurrentBuild() {
    const evalResult = global.DeskSwipeEngine.evaluateBuild(state.build, state.includeDesk, state.pointRatePct);
    const p = evalResult.parts;
    const list = getHistory();
    const entry = {
      id: Date.now(),
      date: new Date().toLocaleDateString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }),
      title: `${p.cpu.name.replace("AMD ", "").replace("Intel ", "")} × ${p.gpu.name.replace("GeForce ", "").replace("Radeon ", "")}`,
      total: evalResult.pricing.activeTotal,
      includeDesk: state.includeDesk,
      build: Object.assign({}, state.build)
    };
    list.unshift(entry);
    localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(list.slice(0, 4)));
    state.hasUnsavedChanges = false;
    updateHistoryCount();
    showToast("現在の構成を比較リストに保存しました（最大4案）");
  }

  function openCompareModal() {
    const list = getHistory();
    const data = global.DeskSwipeData;
    const body = document.getElementById("compare-modal-body");

    if (list.length === 0) {
      body.innerHTML = `<p style="text-align:center;padding:30px 10px;color:var(--text-secondary);">まだ保存された構成がありません。右側パネルの「構成を保存」から複数案（Intel案 vs AMD案など）を保存すると横並び比較できます。</p>`;
    } else {
      body.innerHTML = `
        <div class="compare-wrap">
          <table class="compare-table">
            <thead>
              <tr>
                <th>項目</th>
                ${list
                  .map(
                    (it) => `
                  <th>
                    <div style="color:var(--text-primary);font-weight:800;margin-bottom:3px;">${it.title}</div>
                    <div class="mono" style="color:var(--ok-text);font-size:0.88rem;margin-bottom:6px;">${formatYen(it.total)}</div>
                    <div style="display:flex;gap:6px;">
                      <button type="button" class="btn-swap" data-restore-id="${it.id}">復元</button>
                      <button type="button" class="btn-swap" data-del-id="${it.id}">削除</button>
                    </div>
                  </th>
                `
                  )
                  .join("")}
              </tr>
            </thead>
            <tbody>
              ${data.CATEGORIES.map(
                (cat) => `
                <tr>
                  <th>${cat.label}</th>
                  ${list
                    .map((it) => {
                      const pt = data.getPart(cat.key, it.build[cat.key]);
                      return `<td><div style="font-weight:700;">${pt.name}</div><div class="mono" style="color:var(--text-muted);font-size:0.7rem;">${formatYen(pt.price)}</div></td>`;
                    })
                    .join("")}
                </tr>
              `
              ).join("")}
            </tbody>
          </table>
        </div>
      `;
      body.querySelectorAll("[data-restore-id]").forEach((b) => {
        b.addEventListener("click", () => {
          const found = list.find((x) => String(x.id) === b.dataset.restoreId);
          if (found) {
            document.getElementById("compare-modal").classList.remove("open");
            guardUnsavedChanges(`保存構成「${found.title}」を復元`, () => {
              state.build = Object.assign({}, found.build);
              state.includeDesk = Boolean(found.includeDesk);
              state.presetId = "custom";
              state.hasUnsavedChanges = false;
              renderAll();
              showToast(`「${found.title}」を復元しました`);
            });
          }
        });
      });
      body.querySelectorAll("[data-del-id]").forEach((b) => {
        b.addEventListener("click", () => {
          const next = list.filter((x) => String(x.id) !== b.dataset.delId);
          localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(next));
          updateHistoryCount();
          openCompareModal();
        });
      });
    }
    document.getElementById("compare-modal").classList.add("open");
  }

  /* =========================================================================
     HIGH-RES SPEC CARD PNG EXPORT (For X / Discord Consultation)
     ========================================================================= */
  function exportSpecCardPng() {
    const evalResult = global.DeskSwipeEngine.evaluateBuild(state.build, state.includeDesk, state.pointRatePct);
    const data = global.DeskSwipeData;
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 675;
    const ctx = canvas.getContext("2d");

    // Background
    ctx.fillStyle = "#0b0e14";
    ctx.fillRect(0, 0, 1200, 675);
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, 1152, 627);

    // Header
    ctx.fillStyle = "#3b82f6";
    ctx.fillRect(48, 48, 8, 46);
    ctx.fillStyle = "#f3f6fa";
    ctx.font = "bold 30px sans-serif";
    ctx.fillText("DeskSwipe v2.0 — 自作PC 構成＆互換性スペックシート", 70, 80);
    ctx.fillStyle = "#9aa6b8";
    ctx.font = "16px monospace";
    ctx.fillText("https://fhmch.github.io/DeskSwipe/  |  2026年12月 相場目安", 70, 108);

    // Right Total Badge
    ctx.fillStyle = "#12161f";
    ctx.fillRect(830, 44, 322, 86);
    ctx.strokeStyle = "#3b82f6";
    ctx.strokeRect(830, 44, 322, 86);
    ctx.fillStyle = "#9aa6b8";
    ctx.font = "bold 14px sans-serif";
    ctx.fillText(state.includeDesk ? "参考総額（PC＋デスク環境）" : "参考総額（PC本体 7パーツ）", 850, 72);
    ctx.fillStyle = "#34d399";
    ctx.font = "bold 36px monospace";
    ctx.fillText(formatYen(evalResult.pricing.activeTotal), 850, 114);

    // Parts Table
    const activeCats = data.CATEGORIES.filter((c) => c.group === "pc" || state.includeDesk);
    let y = 160;
    activeCats.forEach((cat) => {
      const pt = evalResult.parts[cat.key];
      ctx.fillStyle = "#12161f";
      ctx.fillRect(48, y, 750, 42);
      ctx.fillStyle = "#93c5fd";
      ctx.font = "bold 14px sans-serif";
      ctx.fillText(cat.label, 62, y + 26);
      ctx.fillStyle = "#f3f6fa";
      ctx.font = "bold 16px sans-serif";
      const nm = pt.name.length > 34 ? pt.name.slice(0, 34) + "…" : pt.name;
      ctx.fillText(nm, 210, y + 26);
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "bold 15px monospace";
      ctx.textAlign = "right";
      ctx.fillText(formatYen(pt.price), 782, y + 26);
      ctx.textAlign = "left";
      y += 48;
    });

    // Engineering Summary Right Column
    ctx.fillStyle = "#12161f";
    ctx.fillRect(830, 160, 322, 468);
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.strokeRect(830, 160, 322, 468);

    const statusText = evalResult.overallStatus === "ok" ? "ALL CLEAR (互換性OK)" : (evalResult.overallStatus === "warn" ? `注意 ${evalResult.warnCount}件` : `干渉エラー ${evalResult.errorCount}件`);
    ctx.fillStyle = evalResult.overallStatus === "ok" ? "#34d399" : (evalResult.overallStatus === "warn" ? "#fbbf24" : "#f87171");
    ctx.font = "bold 20px sans-serif";
    ctx.fillText(statusText, 852, 200);

    const m = evalResult.metrics;
    const rows = [
      ["ソケット / 規格", `${evalResult.parts.cpu.socket} / ${evalResult.parts.motherboard.formFactor}`],
      ["GPU全長 / 上限", m.gpuLen > 0 ? `${m.gpuLen}mm / ${m.maxGpu}mm` : "内蔵GPU"],
      ["クーラー / 上限", m.coolerSummaryText],
      ["ピーク電力 / 電源", `${m.estimatedPeakW}W / ${m.psuWattage}W`],
      ["WQHD 推定FPS", m.wqhdFps > 0 ? `約 ${m.wqhdFps} fps` : "事務向け"],
      ["ローカルAI目安", m.llmTier],
      ["実質目安(還元込)", formatYen(evalResult.pricing.effectivePrice)]
    ];
    let ry = 248;
    rows.forEach(([k, v]) => {
      ctx.fillStyle = "#9aa6b8";
      ctx.font = "bold 13px sans-serif";
      ctx.fillText(k, 852, ry);
      ctx.fillStyle = "#f3f6fa";
      ctx.font = "bold 16px monospace";
      ctx.fillText(v, 852, ry + 22);
      ry += 54;
    });

    const link = document.createElement("a");
    link.download = `DeskSwipe_Build_${Date.now()}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
    trackEvent("card_export", { total: evalResult.pricing.activeTotal });
    showToast("高解像度スペックカード（PNG）を保存しました！");
  }

  /* =========================================================================
     LEGAL MODAL
     ========================================================================= */
  const LEGAL_CONTENT = {
    about: {
      title: "DeskSwipe について",
      html: `<p>DeskSwipe は、日本市場の最新PCパーツ相場・ミリ単位の物理クリアランス（GPU全長・CPUクーラー高・ケース規格）・ATX 3.1電源容量計算・デスク環境見積もりを一括検証できる無料のWebシミュレーターです。</p><p style="margin-top:10px;">すべての計算はブラウザ内でリアルタイム完結し、個人情報の収集や会員登録は一切不要です。</p>`
    },
    privacy: {
      title: "プライバシーポリシー",
      html: `<p>当サイトではサービス品質向上のため Google Analytics 4（GA4）による匿名アクセス解析を行っています。また、保存した構成履歴やテーマ設定はお使いのブラウザの localStorage にのみ保存され、外部サーバーへ送信されません。</p>`
    },
    disclaimer: {
      title: "免責事項・アフィリエイト表記",
      html: `<p>掲載しているパーツ価格・消費電力・フレームレート目安は2026年12月時点の市場相場および仕様値に基づく参考値です。実際の販売価格・在庫状況・詳細寸法（ラジエーター干渉やメモリヒートシンク厚等）は、必ずご購入前に各ショップおよびメーカー公式仕様表にてご確認ください。</p><p style="margin-top:10px;">当サイトは、もしもアフィリエイト（楽天市場・Yahoo!ショッピング）等のアフィリエイトプログラムに参加しており、適格販売により収入を得る場合があります。</p>`
    }
  };

  function openLegalModal(key) {
    const item = LEGAL_CONTENT[key];
    if (!item) return;
    document.getElementById("legal-modal-title").textContent = item.title;
    document.getElementById("legal-modal-body").innerHTML = item.html;
    document.getElementById("legal-modal").classList.add("open");
  }

  /* =========================================================================
     BIND EVENTS & BOOTSTRAP
     ========================================================================= */
  function bindEvents() {
    document.getElementById("btn-theme-toggle")?.addEventListener("click", toggleTheme);
    document.getElementById("btn-open-wizard")?.addEventListener("click", openWizard);
    document.getElementById("btn-open-wizard-hero")?.addEventListener("click", openWizard);
    document.getElementById("btn-open-compare")?.addEventListener("click", openCompareModal);
    document.getElementById("btn-open-cart")?.addEventListener("click", openCartModal);
    document.getElementById("mobile-bar-cart")?.addEventListener("click", openCartModal);
    document.getElementById("btn-save-build")?.addEventListener("click", saveCurrentBuild);
    document.getElementById("btn-export-png")?.addEventListener("click", exportSpecCardPng);

    document.getElementById("btn-copy-url")?.addEventListener("click", () => {
      const url = buildShareUrl();
      navigator.clipboard?.writeText(url).then(() => showToast("構成共有URLをコピーしました！"));
    });

    document.getElementById("btn-share-x")?.addEventListener("click", () => {
      const ev = global.DeskSwipeEngine.evaluateBuild(state.build, state.includeDesk, state.pointRatePct);
      const p = ev.parts;
      const text = `【自作PC構成シミュレーション】\nCPU: ${p.cpu.name}\nGPU: ${p.gpu.name}\nMB: ${p.motherboard.name}\n合計目安: ${formatYen(ev.pricing.activeTotal)}（互換性: ${ev.overallStatus === "ok" ? "ALL CLEAR" : "要確認"}）\n\nこの構成どうでしょう？👇`;
      const shareUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(buildShareUrl())}&hashtags=自作PC,DeskSwipe`;
      global.open(shareUrl, "_blank", "noopener");
    });

    document.querySelectorAll("[data-scope]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.includeDesk = btn.dataset.scope === "all";
        renderAll();
      });
    });

    document.getElementById("point-rate-slider")?.addEventListener("input", (e) => {
      state.pointRatePct = Number(e.target.value);
      renderAll();
    });

    document.getElementById("drawer-compat-only")?.addEventListener("change", (e) => {
      state.onlyCompatibleInDrawer = e.target.checked;
      renderPartDrawerContent();
    });

    document.getElementById("drawer-close-btn")?.addEventListener("click", closePartDrawer);
    document.getElementById("part-drawer-backdrop")?.addEventListener("click", (e) => {
      if (e.target.id === "part-drawer-backdrop") closePartDrawer();
    });

    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => {
        btn.closest(".modal-overlay")?.classList.remove("open");
      });
    });

    document.querySelectorAll(".modal-overlay").forEach((ov) => {
      ov.addEventListener("click", (e) => {
        if (e.target === ov) ov.classList.remove("open");
      });
    });

    document.querySelectorAll("[data-legal]").forEach((btn) => {
      btn.addEventListener("click", () => openLegalModal(btn.dataset.legal));
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    initTheme();
    bindEvents();
    hydrateFromUrl();
  });
})(window);
