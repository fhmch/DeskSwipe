/**
 * DeskSwipe v2.0 — リアルタイム工学互換性＆性能シミュレーションエンジン
 * - ソケット一致（AM5 / LGA1851）
 * - マザーボード規格 vs PCケース対応（ATX / mATX / ITX）
 * - ミリ単位の物理クリアランス（GPU全長mm vs ケース上限mm、CPUクーラー高mm/ラジエーター vs ケース上限mm）
 * - 推定ピーク消費電力(W) vs 電源容量(W) ＋ ATX 3.1 / 12V-2x6 規格検証
 * - FHD / WQHD / 4K 推定FPS ＆ ローカルLLM(VRAM) ＆ ボトルネック判定
 */
(function (global) {
  "use strict";

  function resolveBuildParts(buildIds) {
    const data = global.DeskSwipeData;
    const resolved = {};
    for (const cat of data.CATEGORIES) {
      resolved[cat.key] = data.getPart(cat.key, buildIds[cat.key]);
    }
    return resolved;
  }

  function evaluateBuild(buildIds, includeDesk, pointRatePct) {
    const data = global.DeskSwipeData;
    const p = resolveBuildParts(buildIds);
    const checks = [];

    // 1. CPU Socket vs Motherboard Socket
    if (p.cpu.socket !== p.motherboard.socket) {
      const compatibleMb = data.PARTS_DB.motherboard.find(
        (m) => m.socket === p.cpu.socket && p.case.supportedMb.includes(m.formFactor)
      ) || data.PARTS_DB.motherboard.find((m) => m.socket === p.cpu.socket);
      checks.push({
        id: "socket",
        status: "error",
        label: "CPUソケット不一致",
        detail: `${p.cpu.name}（${p.cpu.socket}）は ${p.motherboard.name}（${p.motherboard.socket}）に装着できません。`,
        fixLabel: compatibleMb ? `${compatibleMb.chipset}対応マザーに自動修正` : null,
        fixPatch: compatibleMb ? { motherboard: compatibleMb.id } : null
      });
    } else {
      checks.push({
        id: "socket",
        status: "ok",
        label: `ソケット適合（${p.cpu.socket} / DDR5）`,
        detail: `${p.cpu.brand} ${p.cpu.socket} と ${p.motherboard.chipset} マザーボードは完全互換です。`
      });
    }

    // 2. Motherboard FormFactor vs Case Support
    if (!p.case.supportedMb.includes(p.motherboard.formFactor)) {
      const compatibleMb = data.PARTS_DB.motherboard.find(
        (m) => m.socket === p.cpu.socket && p.case.supportedMb.includes(m.formFactor)
      );
      const compatibleCase = data.PARTS_DB.case.find((c) => c.supportedMb.includes(p.motherboard.formFactor));
      checks.push({
        id: "formfactor",
        status: "error",
        label: "ケース規格にマザーボードが非対応",
        detail: `${p.motherboard.formFactor}規格のマザーボードは ${p.case.name}（対応: ${p.case.supportedMb.join("/")}）に入りません。`,
        fixLabel: compatibleMb ? `${compatibleMb.formFactor}マザーに自動修正` : (compatibleCase ? `${compatibleCase.name.split("（")[0]}へ変更` : null),
        fixPatch: compatibleMb ? { motherboard: compatibleMb.id } : (compatibleCase ? { case: compatibleCase.id } : null)
      });
    } else {
      checks.push({
        id: "formfactor",
        status: "ok",
        label: `ケース規格適合（${p.motherboard.formFactor}）`,
        detail: `${p.case.name.split("（")[0]} は ${p.motherboard.formFactor} 規格に対応しています。`
      });
    }

    // 3. GPU Physical Clearance (mm)
    const gpuLen = p.gpu.lengthMm || 0;
    const maxGpu = p.case.maxGpuMm;
    const gpuMargin = maxGpu - gpuLen;
    const gpuPct = maxGpu > 0 ? Math.min(100, Math.round((gpuLen / maxGpu) * 100)) : 0;

    if (gpuLen > 0) {
      if (gpuMargin < 0) {
        const biggerCase = data.PARTS_DB.case.find(
          (c) => c.maxGpuMm >= gpuLen + 15 && c.supportedMb.includes(p.motherboard.formFactor)
        );
        checks.push({
          id: "gpu_clearance",
          status: "error",
          label: `GPU物理干渉（${Math.abs(gpuMargin)}mm 超過）`,
          detail: `GPU全長 ${gpuLen}mm がケース上限 ${maxGpu}mm を超えており、物理的に装着不可です。`,
          fixLabel: biggerCase ? `余裕あるケース（${biggerCase.name.split("（")[0]}）へ変更` : null,
          fixPatch: biggerCase ? { case: biggerCase.id } : null
        });
      } else if (gpuMargin < 18) {
        checks.push({
          id: "gpu_clearance",
          status: "warn",
          label: `GPUクリアランス僅少（余裕 +${gpuMargin}mm）`,
          detail: `全長 ${gpuLen}mm / ケース上限 ${maxGpu}mm。物理的には収まりますが、フロントファンとの干渉確認を推奨。`
        });
      } else {
        checks.push({
          id: "gpu_clearance",
          status: "ok",
          label: `GPUクリアランス安全（余裕 +${gpuMargin}mm）`,
          detail: `GPU全長 ${gpuLen}mm に対しケース上限 ${maxGpu}mm。十分な配線・エアフロー空間を確保。`
        });
      }
    }

    // 4. CPU Cooler Height / Radiator Clearance (mm)
    let coolerStatus = "ok";
    let coolerRatioPct = 0;
    let coolerSummaryText = "";

    if (p.cooler.type === "aio") {
      coolerRatioPct = p.case.maxRadiatorMm > 0 ? Math.min(100, Math.round((p.cooler.radiatorMm / p.case.maxRadiatorMm) * 100)) : 100;
      coolerSummaryText = `${p.cooler.radiatorMm}mm 水冷 / 上限 ${p.case.maxRadiatorMm}mm`;
      if (p.case.maxRadiatorMm < p.cooler.radiatorMm) {
        coolerStatus = "error";
        const safeCooler = data.PARTS_DB.cooler.find((c) => c.type === "air" && c.heightMm <= p.case.maxCoolerMm);
        checks.push({
          id: "cooler_clearance",
          status: "error",
          label: "水冷ラジエーター非対応ケース",
          detail: `${p.cooler.radiatorMm}mm 簡易水冷は ${p.case.name.split("（")[0]}（水冷上限: ${p.case.maxRadiatorMm}mm）に搭載できません。`,
          fixLabel: safeCooler ? `${safeCooler.name.split("（")[0]}に自動修正` : null,
          fixPatch: safeCooler ? { cooler: safeCooler.id } : null
        });
      } else {
        checks.push({
          id: "cooler_clearance",
          status: "ok",
          label: `水冷ラジエーター適合（${p.cooler.radiatorMm}mm）`,
          detail: `ケースの最大対応ラジエーター ${p.case.maxRadiatorMm}mm に問題なく搭載可能です。`
        });
      }
    } else {
      const coolerMargin = p.case.maxCoolerMm - p.cooler.heightMm;
      coolerRatioPct = Math.min(100, Math.round((p.cooler.heightMm / p.case.maxCoolerMm) * 100));
      coolerSummaryText = `全高 ${p.cooler.heightMm}mm / 上限 ${p.case.maxCoolerMm}mm`;
      if (coolerMargin < 0) {
        coolerStatus = "error";
        const safeCooler = data.PARTS_DB.cooler.find((c) => c.type === "air" && c.heightMm <= p.case.maxCoolerMm);
        checks.push({
          id: "cooler_clearance",
          status: "error",
          label: `CPUクーラー干渉（${Math.abs(coolerMargin)}mm 超過）`,
          detail: `クーラー全高 ${p.cooler.heightMm}mm がケース上限 ${p.case.maxCoolerMm}mm を超え、サイドパネルが閉まりません。`,
          fixLabel: safeCooler ? `適合クーラー（${safeCooler.name.split("（")[0]}）に自動修正` : null,
          fixPatch: safeCooler ? { cooler: safeCooler.id } : null
        });
      } else if (coolerMargin < 5) {
        coolerStatus = "warn";
        checks.push({
          id: "cooler_clearance",
          status: "warn",
          label: `クーラー全高ギリギリ（余裕 +${coolerMargin}mm）`,
          detail: `全高 ${p.cooler.heightMm}mm / ケース上限 ${p.case.maxCoolerMm}mm。メモリヒートシンクとの干渉に注意。`
        });
      } else {
        checks.push({
          id: "cooler_clearance",
          status: "ok",
          label: `CPUクーラー寸法安全（余裕 +${coolerMargin}mm）`,
          detail: `全高 ${p.cooler.heightMm}mm に対しケース上限 ${p.case.maxCoolerMm}mm。問題なく収まります。`
        });
      }
    }

    // 4b. CPU Thermal Headroom vs Cooler Capacity
    if (p.cpu.peakW > p.cooler.maxTdp) {
      checks.push({
        id: "thermal",
        status: "warn",
        label: "CPU発熱に対しクーラー冷却力が不足気味",
        detail: `${p.cpu.name}（最大約${p.cpu.peakW}W）に対して ${p.cooler.name.split("（")[0]}（目安${p.cooler.maxTdp}W）は高負荷時に温度が上がりやすいです。`
      });
    }

    // 5. Power Estimation & ATX 3.1 / 12V-2x6 Validation
    const baseSystemW = 85; // Motherboard + DDR5 + NVMe + Fans
    const estimatedPeakW = Math.round(p.cpu.peakW + (p.gpu.tdp || 0) + baseSystemW);
    const recommendedPsuW = Math.ceil((estimatedPeakW * 1.45) / 50) * 50;
    const psuLoadPct = Math.min(100, Math.round((estimatedPeakW / p.psu.wattage) * 100));

    if (p.psu.wattage < estimatedPeakW + 100) {
      const nextPsu = data.PARTS_DB.psu.find((u) => u.wattage >= recommendedPsuW && u.atx31) || data.PARTS_DB.psu[2];
      checks.push({
        id: "psu_wattage",
        status: "error",
        label: `電源容量不足（推奨 ${recommendedPsuW}W 以上）`,
        detail: `推定ピーク消費電力 ${estimatedPeakW}W に対し、選択中の電源 ${p.psu.wattage}W では保護回路による強制シャットダウンの危険があります。`,
        fixLabel: `${nextPsu.wattage}W ATX 3.1 電源へ自動修正`,
        fixPatch: { psu: nextPsu.id }
      });
    } else if (p.gpu.needs12v2x6 && !p.psu.atx31) {
      const nextPsu = data.PARTS_DB.psu.find((u) => u.wattage >= Math.max(750, recommendedPsuW) && u.atx31) || data.PARTS_DB.psu[0];
      checks.push({
        id: "psu_atx31",
        status: "warn",
        label: "ATX 3.1（12V-2x6）対応電源を推奨",
        detail: `${p.gpu.name} は専用12V-2x6給電と瞬間スパイク耐性に優れる ATX 3.1 電源の使用を強く推奨します。`,
        fixLabel: `${nextPsu.wattage}W ATX 3.1 電源へ変更`,
        fixPatch: { psu: nextPsu.id }
      });
    } else if (p.psu.wattage < recommendedPsuW) {
      checks.push({
        id: "psu_wattage",
        status: "warn",
        label: `電源の静音マージン少なめ（負荷率 ${psuLoadPct}%）`,
        detail: `動作は可能ですが、推定消費電力 ${estimatedPeakW}W に対し推奨は ${recommendedPsuW}W 以上（負荷率50〜65%が最高効率）です。`
      });
    } else {
      checks.push({
        id: "psu_wattage",
        status: "ok",
        label: `電源容量・規格 最適（負荷率 ${psuLoadPct}%）`,
        detail: `推定ピーク ${estimatedPeakW}W に対し ${p.psu.wattage}W${p.psu.atx31 ? "（ATX 3.1対応）" : ""} で十分な安全・静音マージンを確保。`
      });
    }

    // 6. Performance Estimation & Bottleneck Check
    const cpuScale = 0.72 + (p.cpu.gamingScore / 100) * 0.28;
    const fhdFps = p.gpu.fhdFps > 0 ? Math.round(p.gpu.fhdFps * cpuScale) : 0;
    const wqhdFps = p.gpu.wqhdFps > 0 ? Math.round(p.gpu.wqhdFps * (0.85 + (p.cpu.gamingScore / 100) * 0.15)) : 0;
    const uhdFps = p.gpu.uhdFps > 0 ? Math.round(p.gpu.uhdFps * (0.93 + (p.cpu.gamingScore / 100) * 0.07)) : 0;

    let balanceLabel = "理想的なバランス";
    let balanceTone = "ok";
    if (p.gpu.id === "igpu_only") {
      balanceLabel = "事務・開発・省電力バランス";
    } else if (p.gpu.price >= 240000 && p.cpu.gamingScore < 84) {
      balanceLabel = "CPU側ボトルネック傾向（上位CPU推奨）";
      balanceTone = "warn";
    } else if (p.cpu.id === "r7_9800x3d" && p.gpu.price <= 80000) {
      balanceLabel = "GPU控えめ（FPS軽量タイトル特化）";
      balanceTone = "warn";
    }

    // 7. Pricing & Point-Back Simulation
    let pcTotal = 0;
    let deskTotal = 0;
    for (const cat of data.CATEGORIES) {
      const part = p[cat.key];
      if (!part) continue;
      if (cat.group === "pc") pcTotal += part.price;
      else deskTotal += part.price;
    }
    const activeTotal = includeDesk ? (pcTotal + deskTotal) : pcTotal;
    const rate = Math.max(0, Math.min(20, Number(pointRatePct) || 0));
    const estimatedPoints = Math.round(activeTotal * (rate / 100));
    const effectivePrice = activeTotal - estimatedPoints;

    // Overall Status
    const errorCount = checks.filter((c) => c.status === "error").length;
    const warnCount = checks.filter((c) => c.status === "warn").length;
    const overallStatus = errorCount > 0 ? "error" : (warnCount > 0 ? "warn" : "ok");

    return {
      parts: p,
      checks,
      overallStatus,
      errorCount,
      warnCount,
      metrics: {
        gpuLen,
        maxGpu,
        gpuMargin,
        gpuPct,
        gpuStatus: gpuLen === 0 ? "ok" : (gpuMargin < 0 ? "error" : (gpuMargin < 18 ? "warn" : "ok")),
        coolerStatus,
        coolerRatioPct,
        coolerSummaryText,
        estimatedPeakW,
        recommendedPsuW,
        psuWattage: p.psu.wattage,
        psuLoadPct,
        fhdFps,
        wqhdFps,
        uhdFps,
        llmTier: p.gpu.llmTier,
        vram: p.gpu.vram,
        balanceLabel,
        balanceTone
      },
      pricing: {
        pcTotal,
        deskTotal,
        activeTotal,
        pointRatePct: rate,
        estimatedPoints,
        effectivePrice
      }
    };
  }

  /**
   * 選択ドロワー用：候補パーツが「現在の構成」と互換性があるか事前チェック
   */
  function checkCandidateCompatibility(catKey, candidate, buildIds) {
    const p = resolveBuildParts(buildIds);
    const issues = [];

    if (catKey === "cpu" && p.motherboard && candidate.socket !== p.motherboard.socket) {
      issues.push(`ソケット不一致（現在のマザー: ${p.motherboard.socket}）`);
    }
    if (catKey === "motherboard") {
      if (p.cpu && candidate.socket !== p.cpu.socket) {
        issues.push(`CPUソケット不一致（現在のCPU: ${p.cpu.socket}）`);
      }
      if (p.case && !p.case.supportedMb.includes(candidate.formFactor)) {
        issues.push(`ケース非対応（${p.case.name.split("（")[0]}は ${p.case.supportedMb.join("/")} のみ）`);
      }
    }
    if (catKey === "gpu" && p.case && candidate.lengthMm > p.case.maxGpuMm) {
      issues.push(`ケース干渉（全長${candidate.lengthMm}mm > 上限${p.case.maxGpuMm}mm）`);
    }
    if (catKey === "cooler" && p.case) {
      if (candidate.type === "aio" && candidate.radiatorMm > p.case.maxRadiatorMm) {
        issues.push(`水冷非対応（ケース上限 ${p.case.maxRadiatorMm}mm）`);
      }
      if (candidate.type === "air" && candidate.heightMm > p.case.maxCoolerMm) {
        issues.push(`高さ干渉（${candidate.heightMm}mm > ケース上限${p.case.maxCoolerMm}mm）`);
      }
    }
    if (catKey === "case") {
      if (p.motherboard && !candidate.supportedMb.includes(p.motherboard.formFactor)) {
        issues.push(`現在のマザー規格(${p.motherboard.formFactor})非対応`);
      }
      if (p.gpu && p.gpu.lengthMm > candidate.maxGpuMm) {
        issues.push(`現在のGPU(${p.gpu.lengthMm}mm)が収まらない`);
      }
      if (p.cooler && p.cooler.type === "air" && p.cooler.heightMm > candidate.maxCoolerMm) {
        issues.push(`現在のクーラー(${p.cooler.heightMm}mm)が収まらない`);
      }
      if (p.cooler && p.cooler.type === "aio" && p.cooler.radiatorMm > candidate.maxRadiatorMm) {
        issues.push(`現在の水冷(${p.cooler.radiatorMm}mm)非対応`);
      }
    }
    if (catKey === "psu" && p.cpu && p.gpu) {
      const est = p.cpu.peakW + (p.gpu.tdp || 0) + 85;
      if (candidate.wattage < est + 100) {
        issues.push(`容量不足（現在構成ピーク約${est}W）`);
      }
    }

    return {
      compatible: issues.length === 0,
      issues
    };
  }

  global.DeskSwipeEngine = {
    resolveBuildParts,
    evaluateBuild,
    checkCandidateCompatibility
  };
})(window);
