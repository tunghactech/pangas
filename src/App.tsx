import React, { useState, useMemo } from "react";
import {
  Wrench,
  BookOpen,
  Sliders,
  CheckCircle2,
  AlertTriangle,
  Info,
  HelpCircle,
  RotateCcw,
  Gauge,
  Thermometer,
  ArrowRight,
  TrendingDown,
  TrendingUp,
  Flame,
  Wind,
  Layers,
  Sparkles,
  ChevronRight,
  ChevronDown
} from "lucide-react";
import {
  PAN_CASES,
  AC_NOMINAL_RANGES,
  THEORY_HANDBOOK,
  getDerivedValues,
  calculateT11,
  SensorValues,
  DerivedValues,
  PanCase
} from "./data/panData";

export default function App() {
  // 1. Tab Management
  const [activeTab, setActiveTab] = useState<"lab" | "library" | "handbook" | "diagnostic">("lab");

  // 2. State for sensor measurements in Lab
  const [sensors, setSensors] = useState<SensorValues>({
    T1: 28,
    T2: 21,
    T3: 6,
    T4: 12,
    T5: 50,
    T6: 45,
    T7: 44,
    T8: 43.5,
    T9: 33,
    T10: 40,
    LP: 130,
    HP: 420
  });

  // Selected preset state (optional reference tracker)
  const [selectedPresetId, setSelectedPresetId] = useState<string>("normal");

  // Track active interactive node in flowchart
  const [highlightFlowNode, setHighlightFlowNode] = useState<string | null>(null);

  // Selected sensor to focus on the diagram
  const [activeSensorField, setActiveSensorField] = useState<keyof SensorValues>("T1");

  // Expanded handbook section index
  const [expandedHandbookIndex, setExpandedHandbookIndex] = useState<number>(0);

  // 3. Computed derived values
  const derived = useMemo(() => getDerivedValues(sensors), [sensors]);

  // 3b. Diagnostic challenge state variables
  const [diagSensors, setDiagSensors] = useState<SensorValues>({
    T1: 28,
    T2: 21,
    T3: 6,
    T4: 12,
    T5: 50,
    T6: 45,
    T7: 44,
    T8: 43.5,
    T9: 33,
    T10: 40,
    LP: 130,
    HP: 420
  });
  const [diagTargetId, setDiagTargetId] = useState<string>("low_gas");
  const [showDiagReport, setShowDiagReport] = useState<boolean>(false);
  const [diagActiveSensorField, setDiagActiveSensorField] = useState<keyof SensorValues>("T1");

  // Computed derived values for diagnostic mode
  const diagDerived = useMemo(() => getDerivedValues(diagSensors), [diagSensors]);

  // 3c. Dynamic Diagnostic 5-Step Evaluation
  const diagnosticSteps = useMemo(() => {
    const steps: {
      id: number;
      name: string;
      desc: string;
      targetDesc: string;
      currentValue: string;
      status: "locked" | "failed" | "passed";
      errorMsg?: string;
    }[] = [];

    const { coolingDiff, superheat, subcooling, liquidDiff, condenserDiff, T11 } = diagDerived;
    const { LP, HP, T5 } = diagSensors;

    const addStep = (
      id: number,
      name: string,
      desc: string,
      targetDesc: string,
      currentValue: string,
      checkFn: () => { passed: boolean; errorMsg?: string }
    ) => {
      const prevStepPassed = steps.every(s => s.status === "passed");
      if (!prevStepPassed) {
        steps.push({
          id,
          name,
          desc,
          targetDesc,
          currentValue,
          status: "locked",
        });
        return;
      }

      const { passed, errorMsg } = checkFn();
      steps.push({
        id,
        name,
        desc,
        targetDesc,
        currentValue,
        status: passed ? "passed" : "failed",
        errorMsg,
      });
    };

    // Step 1: Cooling difference (T1 - T2)
    addStep(
      1,
      "Hiệu suất lạnh (T1 - T2)",
      "Chênh lệch nhiệt độ gió vào/ra dàn lạnh.",
      diagTargetId === "normal" ? "6 °C đến 8 °C" : "Kém lạnh (< 6 °C)",
      `${coolingDiff} °C`,
      () => {
        if (diagTargetId === "normal") {
          const ok = coolingDiff >= 6 && coolingDiff <= 8;
          return {
            passed: ok,
            errorMsg: ok ? undefined : `Yêu cầu T1 - T2 từ 6°C đến 8°C cho hệ thống bình thường. Hiện tại là ${coolingDiff}°C.`,
          };
        } else {
          const ok = coolingDiff < 6;
          return {
            passed: ok,
            errorMsg: ok ? undefined : `Yêu cầu hiệu suất lạnh kém (T1 - T2 < 6°C) để mô phỏng sự cố. Hiện tại là ${coolingDiff}°C.`,
          };
        }
      }
    );

    // Step 2: Low Pressure (LP)
    addStep(
      2,
      "Áp suất bay hơi LP",
      "Áp suất hút của môi chất lạnh ở nhánh thấp áp.",
      diagTargetId === "normal"
        ? "120 đến 140 psi"
        : ["compressor_weak", "non_condensable_gas", "overcharged_gas", "condenser_dirty"].includes(diagTargetId)
        ? "Tăng cao (> 140 psi)"
        : "Giảm sâu (< 120 psi)",
      `${LP} psi`,
      () => {
        if (diagTargetId === "normal") {
          const ok = LP >= 120 && LP <= 140;
          return {
            passed: ok,
            errorMsg: ok ? undefined : `Yêu cầu áp suất LP chuẩn từ 120 đến 140 psi. Hiện tại là ${LP} psi.`,
          };
        } else if (["compressor_weak", "non_condensable_gas", "overcharged_gas", "condenser_dirty"].includes(diagTargetId)) {
          const ok = LP > 140;
          return {
            passed: ok,
            errorMsg: ok ? undefined : `Áp suất hút LP phải tăng cao hơn 140 psi cho pan bệnh này. Hiện tại là ${LP} psi.`,
          };
        } else {
          const ok = LP < 120;
          return {
            passed: ok,
            errorMsg: ok ? undefined : `Áp suất hút LP phải giảm thấp hơn 120 psi cho pan bệnh này. Hiện tại là ${LP} psi.`,
          };
        }
      }
    );

    // Step 3: Superheat (SH)
    addStep(
      3,
      "Độ quá nhiệt SH (T4 - T3)",
      "Đảm bảo trạng thái hóa hơi và an toàn cho block máy nén.",
      diagTargetId === "normal"
        ? "5 °C đến 8 °C"
        : ["expansion_valve_too_small", "early_expansion", "low_gas"].includes(diagTargetId)
        ? "Tăng cao (> 8 °C)"
        : "Giảm thấp (< 5 °C)",
      `${superheat} °C`,
      () => {
        if (diagTargetId === "normal") {
          const ok = superheat >= 5 && superheat <= 8;
          return {
            passed: ok,
            errorMsg: ok ? undefined : `Độ quá nhiệt SH chuẩn phải từ 5°C đến 8°C. Hiện tại là ${superheat}°C.`,
          };
        } else if (["expansion_valve_too_small", "early_expansion", "low_gas"].includes(diagTargetId)) {
          const ok = superheat > 8;
          return {
            passed: ok,
            errorMsg: ok ? undefined : `Độ quá nhiệt SH phải tăng cao (> 8°C) do đói dịch dàn lạnh. Hiện tại là ${superheat}°C.`,
          };
        } else {
          const ok = superheat < 5;
          return {
            passed: ok,
            errorMsg: ok ? undefined : `Độ quá nhiệt SH phải giảm thấp (< 5°C) biểu thị nguy cơ ngập dịch. Hiện tại là ${superheat}°C.`,
          };
        }
      }
    );

    // Step 4: Subcooling (SC)
    addStep(
      4,
      "Độ quá lạnh SC (T5 - T6)",
      "Chất lượng dịch lỏng tích lũy tại dàn ngưng tụ.",
      diagTargetId === "normal" || ["expansion_valve_too_small", "early_expansion", "evaporator_dirty"].includes(diagTargetId)
        ? "Chuẩn (4 °C đến 7 °C)"
        : ["non_condensable_gas", "overcharged_gas"].includes(diagTargetId)
        ? "Tăng cao (> 7 °C)"
        : "Giảm thấp (< 4 °C)",
      `${subcooling} °C`,
      () => {
        if (diagTargetId === "normal" || ["expansion_valve_too_small", "early_expansion", "evaporator_dirty"].includes(diagTargetId)) {
          const ok = subcooling >= 4 && subcooling <= 7;
          return {
            passed: ok,
            errorMsg: ok ? undefined : `Độ quá lạnh SC phải nằm trong dải chuẩn từ 4°C đến 7°C. Hiện tại là ${subcooling}°C.`,
          };
        } else if (["non_condensable_gas", "overcharged_gas"].includes(diagTargetId)) {
          const ok = subcooling > 7;
          return {
            passed: ok,
            errorMsg: ok ? undefined : `Độ quá lạnh SC phải tăng cao (> 7°C) do dâng lỏng. Hiện tại là ${subcooling}°C.`,
          };
        } else {
          const ok = subcooling < 4;
          return {
            passed: ok,
            errorMsg: ok ? undefined : `Độ quá lạnh SC phải giảm thấp (< 4°C) do giải nhiệt kém hoặc thiếu gas. Hiện tại là ${subcooling}°C.`,
          };
        }
      }
    );

    // Step 5: Decision metric based on specific disease
    let step5Name = "Áp suất ngưng tụ HP";
    let step5Desc = "Đường cao áp / đầu đẩy block.";
    let step5Target = "Chuẩn (400 - 450 psi)";
    let step5Current = `${HP} psi`;
    let step5Check = () => {
      const ok = HP >= 400 && HP <= 450;
      return {
        passed: ok,
        errorMsg: ok ? undefined : `Áp suất HP phải nằm trong dải chuẩn 400 đến 450 psi. Hiện tại là ${HP} psi.`,
      };
    };

    if (diagTargetId === "expansion_valve_too_small") {
      step5Name = "Áp suất đẩy HP & Lưới lọc phin";
      step5Desc = "Phân biệt với tắc phin lọc sấy.";
      step5Target = "HP giảm (< 400 psi) & T7 - T8 ≤ 2 °C";
      step5Current = `HP: ${HP} psi, T7-T8: ${liquidDiff} °C`;
      step5Check = () => {
        const ok = HP < 400 && liquidDiff <= 2;
        return {
          passed: ok,
          errorMsg: ok ? undefined : `Yêu cầu HP < 400 psi và T7 - T8 <= 2°C (không tắc phin). Hiện tại HP là ${HP} psi, T7-T8 là ${liquidDiff}°C.`,
        };
      };
    } else if (diagTargetId === "early_expansion") {
      step5Name = "Thử nghiệm Tắc phin lọc (T7 - T8)";
      step5Desc = "Sự cố hỏng hóc hoặc nghẹt phin sấy đường ống lỏng.";
      step5Target = "T7 - T8 > 2 °C (Tiết lưu sớm)";
      step5Current = `${liquidDiff} °C`;
      step5Check = () => {
        const ok = liquidDiff > 2;
        return {
          passed: ok,
          errorMsg: ok ? undefined : `Yêu cầu chênh lệch T7 - T8 phải lớn hơn 2°C để chứng minh tắc phin lọc gây tiết lưu sớm! Hiện tại là ${liquidDiff}°C.`,
        };
      };
    } else if (diagTargetId === "low_gas") {
      step5Name = "Áp suất đẩy HP";
      step5Desc = "Kiểm tra áp suất đầu ngưng tụ.";
      step5Target = "HP giảm thấp (< 400 psi)";
      step5Current = `${HP} psi`;
      step5Check = () => {
        const ok = HP < 400;
        return {
          passed: ok,
          errorMsg: ok ? undefined : `Yêu cầu áp suất đẩy HP < 400 psi do chu trình bị đói gas. Hiện tại là ${HP} psi.`,
        };
      };
    } else if (diagTargetId === "evaporator_dirty") {
      step5Name = "Áp suất đẩy HP";
      step5Desc = "Năng suất nén giảm do nhiệt đầu vào thấp.";
      step5Target = "HP giảm nhẹ (< 400 psi)";
      step5Current = `${HP} psi`;
      step5Check = () => {
        const ok = HP < 400;
        return {
          passed: ok,
          errorMsg: ok ? undefined : `Yêu cầu áp suất HP < 400 psi cho dàn lạnh bẩn. Hiện tại là ${HP} psi.`,
        };
      };
    } else if (diagTargetId === "compressor_weak") {
      step5Name = "Áp suất đẩy HP";
      step5Desc = "Độ chênh áp cực kém đặc trưng của bơm hỏng.";
      step5Target = "HP giảm cực sâu (< 400 psi)";
      step5Current = `${HP} psi`;
      step5Check = () => {
        const ok = HP < 400;
        return {
          passed: ok,
          errorMsg: ok ? undefined : `Yêu cầu HP < 400 psi do block hỏng van đẩy nén rất yếu. Hiện tại là ${HP} psi.`,
        };
      };
    } else if (diagTargetId === "non_condensable_gas") {
      step5Name = "Đối sánh Thử nghiệm T11 so với T5";
      step5Desc = "Chỉ số quyết định chứng minh lẫn không khí.";
      step5Target = "T11 > T5 + 3 °C (Áp suất tăng ảo)";
      step5Current = `T11: ${T11} °C vs T5: ${T5} °C (Chênh: ${Math.round((T11 - T5) * 10) / 10} °C)`;
      step5Check = () => {
        const ok = T11 > T5 + 3;
        return {
          passed: ok,
          errorMsg: ok ? undefined : `Yêu cầu T11 > T5 + 3°C để xác định có bọt khí không ngưng. Hiện tại T11 là ${T11}°C, T5 là ${T5}°C.`,
        };
      };
    } else if (diagTargetId === "overcharged_gas") {
      step5Name = "Đối sánh Thử nghiệm T11 so với T5";
      step5Desc = "Phân biệt dâng lỏng thừa gas và lẫn khí bọt.";
      step5Target = "T11 ≈ T5 (Chênh lệch ≤ 3 °C)";
      step5Current = `T11: ${T11} °C vs T5: ${T5} °C (Chênh: ${Math.round(Math.abs(T11 - T5) * 10) / 10} °C)`;
      step5Check = () => {
        const ok = Math.abs(T11 - T5) <= 3;
        return {
          passed: ok,
          errorMsg: ok ? undefined : `Yêu cầu T11 ≈ T5 (chênh lệch tuyệt đối <= 3°C) chứng minh thừa gas thuần túy. Hiện tại T11 là ${T11}°C, T5 là ${T5}°C.`,
        };
      };
    } else if (diagTargetId === "condenser_dirty") {
      step5Name = "Chênh nhiệt độ gió dàn nóng (T10 - T9)";
      step5Desc = "Chứng minh quạt yếu hoặc dàn bám bẩn dầy không tản nhiệt được.";
      step5Target = "Chênh lệch gió yếu (T10 - T9 < 6 °C)";
      step5Current = `${condenserDiff} °C`;
      step5Check = () => {
        const ok = condenserDiff < 6;
        return {
          passed: ok,
          errorMsg: ok ? undefined : `Yêu cầu chênh lệch nhiệt độ gió dàn nóng T10 - T9 < 6°C do gió thổi ra không giải được nhiệt. Hiện tại là ${condenserDiff}°C.`,
        };
      };
    }

    addStep(5, step5Name, step5Desc, step5Target, step5Current, step5Check);

    return steps;
  }, [diagTargetId, diagSensors, diagDerived]);

  // Handle Loading Preset
  const handleLoadPreset = (preset: PanCase) => {
    setSensors({ ...preset.parameters });
    setSelectedPresetId(preset.id);
  };

  // Reset sensors to standard normal values
  const handleResetToNormal = () => {
    const normalCase = PAN_CASES.find(p => p.id === "normal")!;
    handleLoadPreset(normalCase);
  };

  // 4. Diagnostic matching algorithm
  // Calculates compatibility score for each case based on physical conditions
  const diagnosisDetails = useMemo(() => {
    const scoreList = PAN_CASES.map(p => {
      let score = 0;
      let totalChecks = 0;
      const details: { label: string; ok: boolean; desc: string }[] = [];

      const pDerived = getDerivedValues(p.parameters);

      // Rule 1: Cooling efficiency (T1 - T2)
      totalChecks++;
      const currentCoolingWeak = derived.coolingDiff < 6;
      const targetCoolingWeak = pDerived.coolingDiff < 6;
      const coolingOk = currentCoolingWeak === targetCoolingWeak;
      if (coolingOk) score++;
      details.push({
        label: "Hiệu suất gió lạnh (T1 - T2)",
        ok: coolingOk,
        desc: currentCoolingWeak 
          ? `Kém lạnh (${derived.coolingDiff}°C < 6°C)` 
          : `Bình thường (${derived.coolingDiff}°C)`
      });

      // Rule 2: Low Pressure (LP)
      totalChecks++;
      let currentLpStatus = "normal";
      if (sensors.LP < 120) currentLpStatus = "low";
      if (sensors.LP > 140) currentLpStatus = "high";

      let targetLpStatus = "normal";
      if (p.parameters.LP < 120) targetLpStatus = "low";
      if (p.parameters.LP > 140) targetLpStatus = "high";

      const lpOk = currentLpStatus === targetLpStatus;
      if (lpOk) score++;
      details.push({
        label: "Áp suất bay hơi LP",
        ok: lpOk,
        desc: currentLpStatus === "low" ? `Thấp (${sensors.LP} psi)` : currentLpStatus === "high" ? `Cao (${sensors.LP} psi)` : `Chuẩn (${sensors.LP} psi)`
      });

      // Rule 3: High Pressure (HP) if relevant or all the time
      totalChecks++;
      let currentHpStatus = "normal";
      if (sensors.HP < 400) currentHpStatus = "low";
      if (sensors.HP > 450) currentHpStatus = "high";

      let targetHpStatus = "normal";
      if (p.parameters.HP < 400) targetHpStatus = "low";
      if (p.parameters.HP > 450) targetHpStatus = "high";

      const hpOk = currentHpStatus === targetHpStatus;
      if (hpOk) score++;
      details.push({
        label: "Áp suất ngưng tụ HP",
        ok: hpOk,
        desc: currentHpStatus === "low" ? `Thấp (${sensors.HP} psi)` : currentHpStatus === "high" ? `Cao (${sensors.HP} psi)` : `Chuẩn (${sensors.HP} psi)`
      });

      // Rule 4: Superheat (T4 - T3)
      totalChecks++;
      let currentShStatus = "normal";
      if (derived.superheat > 8) currentShStatus = "high";
      if (derived.superheat < 5) currentShStatus = "low";

      let targetShStatus = "normal";
      if (pDerived.superheat > 8) targetShStatus = "high";
      if (pDerived.superheat < 5) targetShStatus = "low";

      const shOk = currentShStatus === targetShStatus;
      if (shOk) score++;
      details.push({
        label: "Độ quá nhiệt SH (T4 - T3)",
        ok: shOk,
        desc: currentShStatus === "high" ? `Cao (${derived.superheat}°C)` : currentShStatus === "low" ? `Thấp (${derived.superheat}°C)` : `Chuẩn (${derived.superheat}°C)`
      });

      // Rule 5: Subcooling (T5 - T6)
      totalChecks++;
      let currentScStatus = "normal";
      if (derived.subcooling > 7) currentScStatus = "high";
      if (derived.subcooling < 4) currentScStatus = "low";

      let targetScStatus = "normal";
      if (pDerived.subcooling > 7) targetScStatus = "high";
      if (pDerived.subcooling < 4) targetScStatus = "low";

      const scOk = currentScStatus === targetScStatus;
      if (scOk) score++;
      details.push({
        label: "Độ quá lạnh SC (T5 - T6)",
        ok: scOk,
        desc: currentScStatus === "high" ? `Cao (${derived.subcooling}°C)` : currentScStatus === "low" ? `Thấp (${derived.subcooling}°C)` : `Chuẩn (${derived.subcooling}°C)`
      });

      // Rule 6: Filter drier diff (T7 - T8) for early expansion
      if (p.id === "early_expansion" || derived.liquidDiff > 2) {
        totalChecks++;
        const currentEarlyExp = derived.liquidDiff > 2;
        const targetEarlyExp = pDerived.liquidDiff > 2;
        const earlyOk = currentEarlyExp === targetEarlyExp;
        if (earlyOk) score++;
        details.push({
          label: "Chênh nhiệt phin lọc (T7 - T8)",
          ok: earlyOk,
          desc: currentEarlyExp ? `Nghẽn (${derived.liquidDiff}°C)` : `Tốt (${derived.liquidDiff}°C)`
        });
      }

      // Rule 7: Non-condensable gas check (T11 vs T5)
      if (p.id === "non_condensable_gas" || p.id === "overcharged_gas" || sensors.HP > 450) {
        totalChecks++;
        const currentDiffT11_T5 = Math.abs(derived.T11 - sensors.T5);
        const currentAirLeak = (derived.T11 - sensors.T5) > 3; // T11 > T5 significantly
        
        const targetDiffT11_T5 = Math.abs(pDerived.T11 - p.parameters.T5);
        const targetAirLeak = (pDerived.T11 - p.parameters.T5) > 3;

        const airLeakOk = currentAirLeak === targetAirLeak;
        if (airLeakOk) score++;
        details.push({
          label: "Thử nghiệm T11 (từ HP) so với T5",
          ok: airLeakOk,
          desc: currentAirLeak ? `T11 > T5 (${derived.T11}°C > ${sensors.T5}°C)` : `T11 ≈ T5 (${derived.T11}°C ≈ ${sensors.T5}°C)`
        });
      }

      // Rule 8: Condenser fan flow (T10 - T9)
      if (p.id === "condenser_dirty" || derived.condenserDiff < 6) {
        totalChecks++;
        const currentCondenserBad = derived.condenserDiff < 6;
        const targetCondenserBad = pDerived.condenserDiff < 6;
        const condOk = currentCondenserBad === targetCondenserBad;
        if (condOk) score++;
        details.push({
          label: "Chênh nhiệt gió nóng (T10 - T9)",
          ok: condOk,
          desc: currentCondenserBad ? `Kém (${derived.condenserDiff}°C)` : `Đạt (${derived.condenserDiff}°C)`
        });
      }

      const matchPercent = Math.round((score / totalChecks) * 100);
      return {
        ...p,
        score,
        totalChecks,
        matchPercent,
        details
      };
    });

    // Sort by match percentage descending
    const sorted = [...scoreList].sort((a, b) => b.matchPercent - a.matchPercent);
    const primary = sorted[0];

    return {
      primary,
      allMatches: sorted
    };
  }, [sensors, derived]);

  const activeDiagnosis = diagnosisDetails.primary;

  // Determine active flow node in the troubleshooting decision tree based on current values
  const activeFlowchartTrace = useMemo(() => {
    const trace: string[] = ["start"];

    // Step 1: Check Cooling capacity T1 - T2
    if (derived.coolingDiff >= 6) {
      trace.push("cooling_ok");
      return trace; // Stays at Normal
    }
    trace.push("cooling_weak");

    // Step 2: Compare Low Pressure
    if (sensors.LP < 120) {
      trace.push("lp_low");
      // Step 3: Check Superheat
      if (derived.superheat > 8) {
        trace.push("sh_high");
        // Step 4: Check Subcooling
        if (derived.subcooling >= 4 && derived.subcooling <= 7) {
          trace.push("sc_normal");
          // Step 5: Check T7 - T8
          if (derived.liquidDiff > 2) {
            trace.push("early_exp_yes");
          } else {
            trace.push("expansion_small_yes");
          }
        } else if (derived.subcooling < 4) {
          trace.push("sc_low");
          trace.push("low_gas_yes");
        }
      } else if (derived.superheat < 5) {
        trace.push("sh_low");
        // Step 4b: Check airflow or bám bẩn
        if (derived.coolingDiff < 6) {
          trace.push("evap_dirty_yes");
        } else {
          trace.push("evap_airflow_low");
        }
      }
    } else if (sensors.LP > 140) {
      trace.push("lp_high");
      // Check High Pressure
      if (sensors.HP < 400) {
        trace.push("hp_low");
        trace.push("compressor_weak_yes");
      } else if (sensors.HP > 450) {
        trace.push("hp_high");
        // Check Subcooling
        if (derived.subcooling < 4) {
          trace.push("sc_low_hp");
          // Check condenser temp diff
          if (derived.condenserDiff < 6) {
            trace.push("condenser_dirty_yes");
          } else {
            trace.push("condenser_airflow_low");
          }
        } else if (derived.subcooling > 7) {
          trace.push("sc_high_hp");
          // Check T11 vs T5
          if (derived.T11 > sensors.T5 + 3) {
            trace.push("non_condensable_gas_yes");
          } else {
            trace.push("overcharged_gas_yes");
          }
        }
      }
    } else {
      trace.push("lp_normal_weak_cooling");
    }

    return trace;
  }, [sensors, derived]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-cyan-500 selection:text-slate-950">
      
      {/* 1. Header */}
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur-md sticky top-0 z-50 px-4 py-3.5">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-gradient-to-br from-cyan-500 to-blue-600 rounded-xl text-slate-950 shadow-lg shadow-cyan-500/10">
              <Wrench className="w-6 h-6 animate-pulse" id="header-logo-icon" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight bg-gradient-to-r from-white via-slate-200 to-cyan-400 bg-clip-text text-transparent">
                Hướng Dẫn Đo Kiểm & Chẩn Đoán Pan Bệnh Điều Hòa
              </h1>
              <p className="text-xs text-slate-400 font-medium">
                Môi trường thực hành ảo tối ưu hóa chẩn đoán cho Sinh viên Điện Lạnh
              </p>
            </div>
          </div>

          {/* Tab Selection */}
          <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800">
            <button
              id="tab-btn-lab"
              onClick={() => setActiveTab("lab")}
              className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-all duration-200 ${
                activeTab === "lab"
                  ? "bg-slate-800 text-cyan-400 shadow-sm"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Sliders className="w-4 h-4" />
              Phòng Thí Nghiệm Đo Kiểm
            </button>
            <button
              id="tab-btn-library"
              onClick={() => setActiveTab("library")}
              className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-all duration-200 ${
                activeTab === "library"
                  ? "bg-slate-800 text-cyan-400 shadow-sm"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Layers className="w-4 h-4" />
              Thư Viện 9 Pan Bệnh
            </button>
            <button
              id="tab-btn-handbook"
              onClick={() => setActiveTab("handbook")}
              className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-all duration-200 ${
                activeTab === "handbook"
                  ? "bg-slate-800 text-cyan-400 shadow-sm"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <BookOpen className="w-4 h-4" />
              Sổ Tay Lý Thuyết
            </button>
            <button
              id="tab-btn-diagnostic"
              onClick={() => setActiveTab("diagnostic")}
              className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-all duration-200 ${
                activeTab === "diagnostic"
                  ? "bg-slate-800 text-cyan-400 shadow-sm"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              Chẩn Đoán Thực Hành
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl mx-auto w-full p-4 lg:p-6">
        
        {/* ========================================================================================== */}
        {/* TAB 1: PHÒNG THÍ NGHIỆM ĐO KIỂM */}
        {/* ========================================================================================== */}
        {activeTab === "lab" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            
            {/* Left: Interactive Diagram & Presets Selector (7 columns) */}
            <div className="lg:col-span-7 flex flex-col gap-6">
              
              {/* Presets Quick Selector */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-cyan-400" />
                    <h3 className="text-sm font-bold text-slate-200">Chọn Pan bệnh mẫu để học đo kiểm</h3>
                  </div>
                  <button
                    id="btn-reset-normal"
                    onClick={handleResetToNormal}
                    className="flex items-center gap-1.5 px-2.5 py-1 text-xs bg-slate-800 hover:bg-slate-700 hover:text-white text-slate-300 rounded-lg transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Chuẩn
                  </button>
                </div>
                
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {PAN_CASES.map(p => (
                    <button
                      key={p.id}
                      id={`preset-btn-${p.id}`}
                      onClick={() => handleLoadPreset(p)}
                      className={`text-left px-3 py-2.5 rounded-xl border text-xs font-medium transition-all duration-200 flex flex-col justify-between h-16 ${
                        selectedPresetId === p.id
                          ? "bg-slate-800/80 border-cyan-500 shadow-md shadow-cyan-500/5 text-cyan-400"
                          : "bg-slate-950 hover:bg-slate-850 border-slate-800 hover:border-slate-700 text-slate-300"
                      }`}
                    >
                      <span className="truncate w-full font-bold">{p.shortName}</span>
                      <span className="text-[10px] text-slate-500 line-clamp-1">
                        {p.id === "normal" ? "Trạng thái đạt" : "Bệnh mô phỏng"}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Interactive SVG Diagram */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl relative overflow-hidden flex flex-col">
                <div className="flex items-center justify-between mb-4 border-b border-slate-850 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2">
                      <Thermometer className="w-4 h-4 text-cyan-400" />
                      Sơ Đồ Kỹ Thuật Chu Kỳ Lạnh & Vị Trí Cảm Biến
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Kích chọn trực tiếp nhãn cảm biến (T1 - T10, LP, HP) trên sơ đồ để đo và thay đổi chỉ số
                    </p>
                  </div>
                  <span className="px-2 py-1 bg-slate-950 text-[10px] font-bold tracking-wider text-slate-400 border border-slate-850 rounded uppercase">
                    R22 / R410A Cycle
                  </span>
                </div>

                {/* The SVG and overlayed badges */}
                <div className="relative aspect-[16/10] w-full bg-slate-950 border border-slate-850 rounded-xl overflow-hidden p-2 flex items-center justify-center">
                  
                  {/* Visual Background Grid */}
                  <div className="absolute inset-0 bg-[linear-gradient(to_right,#0f172a_1px,transparent_1px),linear-gradient(to_bottom,#0f172a_1px,transparent_1px)] bg-[size:24px_24px] opacity-20 pointer-events-none" />

                  {/* Flow cycle diagrams with SVGs */}
                  <svg viewBox="0 0 800 500" className="w-full h-full text-slate-700 opacity-90">
                    {/* Definitions for gradients and markers */}
                    <defs>
                      <marker id="arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                        <path d="M 0 0 L 10 5 L 0 10 z" fill="#475569" />
                      </marker>
                      <linearGradient id="gas-flow" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#ef4444" stopOpacity="0.4" />
                        <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.4" />
                      </linearGradient>
                    </defs>

                    {/* Indoor Unit Evaporator (Dàn lạnh) - Left/Top area */}
                    <rect x="50" y="80" width="180" height="150" rx="12" fill="#1e293b" stroke="#3b82f6" strokeWidth="2.5" className="fill-blue-950/20" />
                    <text x="140" y="110" textAnchor="middle" className="fill-slate-400 font-bold text-xs uppercase tracking-wider">DÀN BAY HƠI (LẠNH)</text>
                    
                    {/* Evaporator piping loops */}
                    <path d="M 60 130 Q 140 130 220 130 Q 220 150 220 150 Q 140 150 60 150 Q 60 170 60 170 Q 140 170 220 170" fill="none" stroke="#60a5fa" strokeWidth="4" strokeLinecap="round" />
                    {/* Indoor unit fan */}
                    <circle cx="140" cy="185" r="22" fill="#334155" stroke="#475569" strokeWidth="2" />
                    <path d="M 140 163 L 140 207 M 118 185 L 162 185 M 124 169 L 156 201" stroke="#60a5fa" strokeWidth="2" className="animate-spin" style={{ transformOrigin: '140px 185px', animationDuration: '6s' }} />
                    <text x="140" y="222" textAnchor="middle" className="fill-slate-400 text-[10px] font-semibold">Quạt Dàn Lạnh</text>

                    {/* Outdoor Unit Condenser (Dàn nóng) - Right/Bottom area */}
                    <rect x="520" y="240" width="220" height="210" rx="12" fill="#1e293b" stroke="#ef4444" strokeWidth="2.5" className="fill-red-950/10" />
                    <text x="630" y="270" textAnchor="middle" className="fill-slate-400 font-bold text-xs uppercase tracking-wider">DÀN NGƯNG TỤ (NÓNG)</text>
                    
                    {/* Condenser piping loops */}
                    <path d="M 540 310 Q 620 310 700 310 Q 700 335 700 335 Q 620 335 540 335 Q 540 360 540 360 Q 620 360 700 360" fill="none" stroke="#f87171" strokeWidth="4" strokeLinecap="round" />
                    {/* Outdoor unit fan */}
                    <circle cx="630" cy="385" r="25" fill="#334155" stroke="#475569" strokeWidth="2" />
                    <path d="M 630 360 L 630 410 M 605 385 L 655 385" stroke="#f87171" strokeWidth="2.5" className="animate-spin" style={{ transformOrigin: '630px 385px', animationDuration: '3.5s' }} />
                    <text x="630" y="425" textAnchor="middle" className="fill-slate-400 text-[10px] font-semibold">Quạt Dàn Nóng</text>

                    {/* Compressor (Máy nén) - Bottom Left */}
                    <rect x="290" y="320" width="140" height="130" rx="20" fill="#1e293b" stroke="#f59e0b" strokeWidth="2" />
                    <circle cx="360" cy="375" r="30" fill="#0f172a" stroke="#d97706" strokeWidth="2.5" />
                    <text x="360" y="380" textAnchor="middle" className="fill-amber-400 font-extrabold text-xs">MÁY NÉN</text>
                    <text x="360" y="435" textAnchor="middle" className="fill-slate-400 text-[10px] font-semibold">Compressor</text>

                    {/* Expansion Valve (Van tiết lưu) - Center Top */}
                    <polygon points="360,110 390,140 330,140" fill="#1e293b" stroke="#10b981" strokeWidth="2" />
                    <polygon points="360,170 390,140 330,140" fill="#1e293b" stroke="#10b981" strokeWidth="2" />
                    <text x="360" y="95" textAnchor="middle" className="fill-emerald-400 font-extrabold text-[11px] tracking-wider">VAN TIẾT LƯU</text>

                    {/* Filter Drier (Phin lọc sấy) - Top Right */}
                    <rect x="470" y="125" width="50" height="30" rx="15" fill="#1e293b" stroke="#22c55e" strokeWidth="2" />
                    <text x="495" y="144" textAnchor="middle" className="fill-slate-300 font-bold text-[9px]">PHIN LỌC</text>

                    {/* PIPING PATHS & FLOW DIRECTION ARROWS */}
                    {/* Low Pressure Suction line (Dàn lạnh ra -> Máy nén) */}
                    <path d="M 180 80 L 180 50 L 310 50 L 310 320" fill="none" stroke="#2563eb" strokeWidth="3" markerEnd="url(#arrow)" />
                    {/* High Pressure Discharge line (Máy nén ra -> Dàn nóng vào) */}
                    <path d="M 430 380 L 480 380 L 480 280 L 520 280" fill="none" stroke="#dc2626" strokeWidth="3" markerEnd="url(#arrow)" />
                    {/* Liquid Line after Condenser (Dàn nóng ra -> Phin lọc sấy) */}
                    <path d="M 520 400 L 495 400 L 495 155" fill="none" stroke="#dc2626" strokeWidth="3" />
                    {/* Liquid Line after Phin Lọc (Phin lọc -> Tiết lưu) */}
                    <path d="M 470 140 L 390 140" fill="none" stroke="#10b981" strokeWidth="3" markerEnd="url(#arrow)" />
                    {/* Evaporator feed pipe (Tiết lưu -> Dàn lạnh vào) */}
                    <path d="M 330 140 L 230 140" fill="none" stroke="#2563eb" strokeWidth="3" markerEnd="url(#arrow)" />

                    {/* Pressure gauges visual representation */}
                    <circle cx="270" cy="270" r="16" fill="#1e293b" stroke="#3b82f6" strokeWidth="2" />
                    <path d="M 270 270 L 262 262" stroke="#3b82f6" strokeWidth="2" />
                    <text x="270" y="300" textAnchor="middle" className="fill-blue-400 text-[10px] font-bold">Đồng hồ LP</text>

                    <circle cx="450" cy="230" r="16" fill="#1e293b" stroke="#ef4444" strokeWidth="2" />
                    <path d="M 450 230 L 458 220" stroke="#ef4444" strokeWidth="2" />
                    <text x="450" y="260" textAnchor="middle" className="fill-red-400 text-[10px] font-bold">Đồng hồ HP</text>
                  </svg>

                  {/* SENSOR TOUCH-POINTS (ABSOLUTE OVERLAYS) */}
                  
                  {/* T1 - Gió vào dàn lạnh (top of evaporator) */}
                  <div 
                    onClick={() => setActiveSensorField("T1")}
                    style={{ top: "14%", left: "18%" }}
                    className={`absolute cursor-pointer flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-bold transition-all ${
                      activeSensorField === "T1" 
                        ? "bg-blue-500 text-slate-950 border-white scale-110 shadow-lg shadow-blue-500/30 ring-2 ring-white/20" 
                        : "bg-slate-900/90 text-blue-400 border-blue-500/40 hover:bg-slate-800"
                    }`}
                  >
                    <Thermometer className="w-3.5 h-3.5" />
                    <span>T1: {sensors.T1}°C</span>
                  </div>

                  {/* T2 - Gió ra dàn lạnh (bottom of evaporator) */}
                  <div 
                    onClick={() => setActiveSensorField("T2")}
                    style={{ top: "42%", left: "18%" }}
                    className={`absolute cursor-pointer flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-bold transition-all ${
                      activeSensorField === "T2" 
                        ? "bg-blue-500 text-slate-950 border-white scale-110 shadow-lg shadow-blue-500/30 ring-2 ring-white/20" 
                        : "bg-slate-900/90 text-blue-300 border-blue-500/30 hover:bg-slate-800"
                    }`}
                  >
                    <Thermometer className="w-3.5 h-3.5" />
                    <span>T2: {sensors.T2}°C</span>
                  </div>

                  {/* T3 - Ống lỏng vào dàn lạnh (entering evaporator from expansion valve) */}
                  <div 
                    onClick={() => setActiveSensorField("T3")}
                    style={{ top: "24%", left: "33%" }}
                    className={`absolute cursor-pointer flex items-center gap-1.5 px-2 py-1 rounded-md border text-[11px] font-bold transition-all ${
                      activeSensorField === "T3" 
                        ? "bg-emerald-500 text-slate-950 border-white scale-110 shadow-lg shadow-emerald-500/30" 
                        : "bg-slate-900/90 text-emerald-400 border-emerald-500/30 hover:bg-slate-800"
                    }`}
                  >
                    <span>T3: {sensors.T3}°C</span>
                  </div>

                  {/* T4 - Ống hơi ra dàn lạnh (suction line leaving evaporator) */}
                  <div 
                    onClick={() => setActiveSensorField("T4")}
                    style={{ top: "6%", left: "28%" }}
                    className={`absolute cursor-pointer flex items-center gap-1.5 px-2 py-1 rounded-md border text-[11px] font-bold transition-all ${
                      activeSensorField === "T4" 
                        ? "bg-blue-500 text-slate-950 border-white scale-110 shadow-lg" 
                        : "bg-slate-900/90 text-blue-400 border-blue-500/30 hover:bg-slate-800"
                    }`}
                  >
                    <span>T4: {sensors.T4}°C</span>
                  </div>

                  {/* T5 - Ống lỏng trước phin lọc (exiting condenser) */}
                  <div 
                    onClick={() => setActiveSensorField("T5")}
                    style={{ top: "34%", left: "68%" }}
                    className={`absolute cursor-pointer flex items-center gap-1.5 px-2 py-1 rounded-md border text-[11px] font-bold transition-all ${
                      activeSensorField === "T5" 
                        ? "bg-red-500 text-white border-white scale-110 shadow-lg" 
                        : "bg-slate-900/90 text-red-400 border-red-500/30 hover:bg-slate-800"
                    }`}
                  >
                    <span>T5: {sensors.T5}°C</span>
                  </div>

                  {/* T6 - Ống sau dàn ngưng (entering expansion/phin lọc area) */}
                  <div 
                    onClick={() => setActiveSensorField("T6")}
                    style={{ top: "54%", left: "68%" }}
                    className={`absolute cursor-pointer flex items-center gap-1.5 px-2 py-1 rounded-md border text-[11px] font-bold transition-all ${
                      activeSensorField === "T6" 
                        ? "bg-orange-500 text-slate-950 border-white scale-110 shadow-lg" 
                        : "bg-slate-900/90 text-orange-400 border-orange-500/30 hover:bg-slate-800"
                    }`}
                  >
                    <span>T6: {sensors.T6}°C</span>
                  </div>

                  {/* T7 - Trước phin lọc */}
                  <div 
                    onClick={() => setActiveSensorField("T7")}
                    style={{ top: "21%", left: "61%" }}
                    className={`absolute cursor-pointer flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-bold transition-all ${
                      activeSensorField === "T7" 
                        ? "bg-emerald-500 text-slate-950 border-white scale-110" 
                        : "bg-slate-900/90 text-emerald-300 border-emerald-500/30 hover:bg-slate-800"
                    }`}
                  >
                    <span>T7: {sensors.T7}°C</span>
                  </div>

                  {/* T8 - Sau phin lọc */}
                  <div 
                    onClick={() => setActiveSensorField("T8")}
                    style={{ top: "21%", left: "48%" }}
                    className={`absolute cursor-pointer flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-bold transition-all ${
                      activeSensorField === "T8" 
                        ? "bg-emerald-500 text-slate-950 border-white scale-110" 
                        : "bg-slate-900/90 text-emerald-400 border-emerald-500/40 hover:bg-slate-800"
                    }`}
                  >
                    <span>T8: {sensors.T8}°C</span>
                  </div>

                  {/* T9 - Gió vào dàn nóng (condenser inlet air) */}
                  <div 
                    onClick={() => setActiveSensorField("T9")}
                    style={{ top: "68%", left: "80%" }}
                    className={`absolute cursor-pointer flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-bold transition-all ${
                      activeSensorField === "T9" 
                        ? "bg-red-500 text-white border-white scale-110" 
                        : "bg-slate-900/90 text-red-300 border-red-500/30 hover:bg-slate-800"
                    }`}
                  >
                    <span>T9: {sensors.T9}°C</span>
                  </div>

                  {/* T10 - Gió ra dàn nóng (condenser outlet air) */}
                  <div 
                    onClick={() => setActiveSensorField("T10")}
                    style={{ top: "82%", left: "80%" }}
                    className={`absolute cursor-pointer flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-bold transition-all ${
                      activeSensorField === "T10" 
                        ? "bg-orange-500 text-slate-950 border-white scale-110" 
                        : "bg-slate-900/90 text-orange-400 border-orange-500/30 hover:bg-slate-800"
                    }`}
                  >
                    <span>T10: {sensors.T10}°C</span>
                  </div>

                  {/* LP gauge value display */}
                  <div 
                    onClick={() => setActiveSensorField("LP")}
                    style={{ top: "54%", left: "32%" }}
                    className={`absolute cursor-pointer flex items-center gap-1.5 px-2 py-1 rounded-lg border text-xs font-bold transition-all ${
                      activeSensorField === "LP" 
                        ? "bg-cyan-500 text-slate-950 border-white scale-110 shadow-lg shadow-cyan-500/30" 
                        : "bg-slate-900/95 text-cyan-400 border-cyan-500/40 hover:bg-slate-800"
                    }`}
                  >
                    <Gauge className="w-3.5 h-3.5" />
                    <span>LP: {sensors.LP} psi</span>
                  </div>

                  {/* HP gauge value display */}
                  <div 
                    onClick={() => setActiveSensorField("HP")}
                    style={{ top: "45%", left: "48%" }}
                    className={`absolute cursor-pointer flex items-center gap-1.5 px-2 py-1 rounded-lg border text-xs font-bold transition-all ${
                      activeSensorField === "HP" 
                        ? "bg-rose-500 text-white border-white scale-110 shadow-lg shadow-rose-500/30" 
                        : "bg-slate-900/95 text-rose-400 border-rose-500/40 hover:bg-slate-800"
                    }`}
                  >
                    <Gauge className="w-3.5 h-3.5" />
                    <span>HP: {sensors.HP} psi</span>
                  </div>

                </div>

                {/* Info Tip */}
                <div className="mt-3 text-center bg-slate-950/60 p-2.5 rounded-lg border border-slate-850">
                  <span className="text-xs text-slate-400 flex items-center justify-center gap-1.5">
                    <Info className="w-4 h-4 text-cyan-400 shrink-0" />
                    Mẹo: Click vào bất kỳ cảm biến nào phía trên để chỉnh sửa thủ công giá trị nhiệt độ hoặc áp suất.
                  </span>
                </div>
              </div>

              {/* Dynamic Adjustable Slider for focused sensor */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3 pb-3 border-b border-slate-850">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 bg-slate-800 text-cyan-400 rounded-lg">
                      {activeSensorField === "HP" || activeSensorField === "LP" ? (
                        <Gauge className="w-5 h-5" />
                      ) : (
                        <Thermometer className="w-5 h-5" />
                      )}
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-slate-200">
                        Chỉnh số đo cảm biến đang kẹp: <span className="text-cyan-400">{activeSensorField}</span>
                      </h4>
                      <p className="text-[11px] text-slate-400">
                        {activeSensorField === "T1" && "Nhiệt độ gió hút đi vào dàn lạnh (Indoor Air Inlet)"}
                        {activeSensorField === "T2" && "Nhiệt độ gió mát thổi ra dàn lạnh (Indoor Air Outlet)"}
                        {activeSensorField === "T3" && "Nhiệt độ môi chất lạnh lỏng bắt đầu vào dàn lạnh (Evap Liquid Inlet)"}
                        {activeSensorField === "T4" && "Nhiệt độ hơi môi chất lạnh ra khỏi dàn lạnh (Evap Gas Outlet)"}
                        {activeSensorField === "T5" && "Nhiệt độ môi chất lỏng ngưng tụ ra dàn nóng (Condenser Liquid Outlet)"}
                        {activeSensorField === "T6" && "Nhiệt độ chất lạnh sau khi ngưng tụ, chuẩn bị vào tiết lưu (Liquid Line Outlet)"}
                        {activeSensorField === "T7" && "Nhiệt độ trước phin lọc sấy đường lỏng (Pre-Filter)"}
                        {activeSensorField === "T8" && "Nhiệt độ sau phin lọc sấy đường lỏng (Post-Filter)"}
                        {activeSensorField === "T9" && "Nhiệt độ gió trời đi vào dàn nóng (Outdoor Air Inlet)"}
                        {activeSensorField === "T10" && "Nhiệt độ gió nóng thổi ra khỏi dàn nóng (Outdoor Air Outlet)"}
                        {activeSensorField === "LP" && "Áp suất bay hơi / áp suất hút ở đầu thấp áp LP (Suction Pressure)"}
                        {activeSensorField === "HP" && "Áp suất ngưng tụ / áp suất đẩy ở đầu cao áp HP (Discharge Pressure)"}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-lg font-black font-mono text-cyan-400">
                      {sensors[activeSensorField]}
                      {activeSensorField === "LP" || activeSensorField === "HP" ? " psi" : " °C"}
                    </span>
                  </div>
                </div>

                {/* Slider Input with Min/Max range constraints */}
                <div className="space-y-4">
                  <div className="flex items-center gap-4">
                    <span className="text-xs text-slate-500 font-mono">
                      {activeSensorField === "LP" ? "40" : activeSensorField === "HP" ? "150" : "-10"}
                    </span>
                    <input
                      type="range"
                      id="sensor-slider"
                      min={activeSensorField === "LP" ? 40 : activeSensorField === "HP" ? 150 : -10}
                      max={activeSensorField === "LP" ? 250 : activeSensorField === "HP" ? 650 : 100}
                      step={activeSensorField === "LP" || activeSensorField === "HP" ? 5 : 0.5}
                      value={sensors[activeSensorField]}
                      onChange={(e) => {
                        setSensors({ ...sensors, [activeSensorField]: parseFloat(e.target.value) });
                        setSelectedPresetId("custom");
                      }}
                      className="flex-1 accent-cyan-400 h-1.5 bg-slate-950 rounded-lg cursor-pointer"
                    />
                    <span className="text-xs text-slate-500 font-mono">
                      {activeSensorField === "LP" ? "250" : activeSensorField === "HP" ? "650" : "100"}
                    </span>
                  </div>

                  {/* Manual Input field fallback */}
                  <div className="flex items-center justify-between bg-slate-950/40 p-2.5 rounded-lg border border-slate-850">
                    <span className="text-xs text-slate-400">Nhập số chính xác:</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        id="sensor-number-input"
                        step={0.1}
                        value={sensors[activeSensorField]}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value) || 0;
                          setSensors({ ...sensors, [activeSensorField]: val });
                          setSelectedPresetId("custom");
                        }}
                        className="w-20 bg-slate-950 border border-slate-800 hover:border-slate-700 text-center text-xs text-cyan-400 font-bold py-1.5 px-2 rounded-lg"
                      />
                      <span className="text-xs text-slate-500 font-bold uppercase">
                        {activeSensorField === "LP" || activeSensorField === "HP" ? "psi" : "°C"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Real-time Diagnostics Dashboard & Decision Tree Flow (5 columns) */}
            <div className="lg:col-span-5 flex flex-col gap-6">
              
              {/* Real-time Indicator Gauges Grid */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl">
                <h3 className="text-sm font-bold text-slate-200 mb-4 flex items-center gap-2">
                  <Gauge className="w-4 h-4 text-cyan-400" />
                  Các Chỉ Số Đặc Tính Tính Toán Được (Derived)
                </h3>

                <div className="space-y-3.5">
                  {/* T1 - T2: Cooling Cap */}
                  <div className="bg-slate-950 p-3 rounded-xl border border-slate-850 flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-slate-300">Công suất làm lạnh (T1 - T2)</span>
                        <span className="text-[10px] text-slate-500">(Chuẩn 6-8°C)</span>
                      </div>
                      <p className="text-[10px] text-slate-400 mt-0.5">Hiệu số chênh lệch nhiệt độ gió dàn lạnh</p>
                    </div>
                    <div className="text-right">
                      <span className={`text-sm font-black font-mono ${derived.coolingDiff < 6 ? "text-amber-500" : "text-emerald-400"}`}>
                        {derived.coolingDiff} °C
                      </span>
                      <div className={`text-[9px] font-bold mt-0.5 ${derived.coolingDiff < 6 ? "text-amber-500/80" : "text-emerald-400/80"}`}>
                        {derived.coolingDiff < 6 ? "Kém Lạnh (Yếu)" : "Đạt Tiêu Chuẩn"}
                      </div>
                    </div>
                  </div>

                  {/* T4 - T3: Superheat */}
                  <div className="bg-slate-950 p-3 rounded-xl border border-slate-850 flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-slate-300">Độ quá nhiệt SH (T4 - T3)</span>
                        <span className="text-[10px] text-slate-500">(Chuẩn 5-8°C)</span>
                      </div>
                      <p className="text-[10px] text-slate-400 mt-0.5">Tránh ngập dịch dâng lỏng máy nén</p>
                    </div>
                    <div className="text-right">
                      <span className={`text-sm font-black font-mono ${derived.superheat > 8 ? "text-red-400 animate-pulse" : derived.superheat < 5 ? "text-amber-500" : "text-emerald-400"}`}>
                        {derived.superheat} °C
                      </span>
                      <div className="text-[9px] font-bold mt-0.5">
                        {derived.superheat > 8 ? (
                          <span className="text-red-400">Cao (Thiếu ga/Nghẹt)</span>
                        ) : derived.superheat < 5 ? (
                          <span className="text-amber-500">Thấp (Ngập dịch/Bẩn)</span>
                        ) : (
                          <span className="text-emerald-400">Tối Ưu (An toàn)</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* T5 - T6: Subcooling */}
                  <div className="bg-slate-950 p-3 rounded-xl border border-slate-850 flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-slate-300">Độ quá lạnh SC (T5 - T6)</span>
                        <span className="text-[10px] text-slate-500">(Chuẩn 4-7°C)</span>
                      </div>
                      <p className="text-[10px] text-slate-400 mt-0.5">Đảm bảo 100% dịch lỏng vào tiết lưu</p>
                    </div>
                    <div className="text-right">
                      <span className={`text-sm font-black font-mono ${derived.subcooling < 4 ? "text-amber-500" : derived.subcooling > 7 ? "text-purple-400" : "text-emerald-400"}`}>
                        {derived.subcooling} °C
                      </span>
                      <div className="text-[9px] font-bold mt-0.5">
                        {derived.subcooling < 4 ? (
                          <span className="text-amber-500">Kém (Giải nhiệt bẩn/Hao ga)</span>
                        ) : derived.subcooling > 7 ? (
                          <span className="text-purple-400">Cao (Thừa ga/Có khí)</span>
                        ) : (
                          <span className="text-emerald-400">Đạt Tiêu Chuẩn</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* T7 - T8: Filter drier chênh lệch */}
                  <div className="bg-slate-950 p-3 rounded-xl border border-slate-850 flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-slate-300">Lệch nhiệt phin lọc (T7 - T8)</span>
                      <span className="text-[10px] text-slate-500 ml-1.5">(Chuẩn ≤ 2°C)</span>
                      <p className="text-[10px] text-slate-400 mt-0.5">Nhận biết sớm nghẹt tắc ẩm phin lọc</p>
                    </div>
                    <div className="text-right">
                      <span className={`text-sm font-black font-mono ${derived.liquidDiff > 2 ? "text-red-400 animate-pulse" : "text-emerald-400"}`}>
                        {derived.liquidDiff} °C
                      </span>
                      <div className={`text-[9px] font-bold mt-0.5 ${derived.liquidDiff > 2 ? "text-red-400" : "text-emerald-400/80"}`}>
                        {derived.liquidDiff > 2 ? "TIẾT LƯU SỚM (Tắc Phin)" : "Thông Suốt"}
                      </div>
                    </div>
                  </div>

                  {/* T11 vs T5: Non-condensable Air */}
                  <div className="bg-slate-950 p-3 rounded-xl border border-slate-850 flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-slate-300">Khí không ngưng (T11 so với T5)</span>
                      </div>
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        T11 bão hòa tra từ HP: <span className="text-slate-200 font-bold font-mono">{derived.T11}°C</span>
                      </p>
                    </div>
                    <div className="text-right">
                      <span className={`text-sm font-black font-mono ${(derived.T11 - sensors.T5) > 3 ? "text-red-400 animate-pulse" : "text-emerald-400"}`}>
                        {((derived.T11 - sensors.T5) > 3) ? "Lệch Lớn" : "Khớp Sát"}
                      </span>
                      <div className="text-[9px] font-bold mt-0.5">
                        {((derived.T11 - sensors.T5) > 3) ? (
                          <span className="text-red-400">Có khí không ngưng (Air)</span>
                        ) : (
                          <span className="text-emerald-400">Chuẩn ({Math.round(derived.T11 - sensors.T5)}°C)</span>
                        )}
                      </div>
                    </div>
                  </div>

                </div>
              </div>

              {/* Live Diagnosis result */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl bg-gradient-to-b from-slate-900 to-slate-950">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2">
                    <CheckCircle2 className="w-4.5 h-4.5 text-cyan-400" />
                    Báo Cáo Chẩn Đoán Tự Động
                  </h3>
                  <div className="px-2.5 py-0.5 bg-cyan-950 border border-cyan-800 rounded-full text-[10px] text-cyan-400 font-bold uppercase tracking-wider">
                    Độ Tin Cậy: {activeDiagnosis.matchPercent}%
                  </div>
                </div>

                {/* Main diagnosis card */}
                <div className="bg-slate-950 rounded-2xl p-4 border border-slate-850 relative overflow-hidden">
                  {/* Neon top highlight strip */}
                  <div className={`absolute top-0 left-0 right-0 h-1 ${
                    activeDiagnosis.id === "normal" ? "bg-emerald-500" : "bg-amber-500 animate-pulse"
                  }`} />

                  <div className="flex items-start gap-3 mt-1">
                    <div className={`p-2 rounded-xl mt-0.5 ${
                      activeDiagnosis.id === "normal" 
                        ? "bg-emerald-950 text-emerald-400 border border-emerald-800" 
                        : "bg-amber-950 text-amber-400 border border-amber-800"
                    }`}>
                      {activeDiagnosis.id === "normal" ? (
                        <CheckCircle2 className="w-6 h-6" />
                      ) : (
                        <AlertTriangle className="w-6 h-6" />
                      )}
                    </div>
                    <div className="flex-1">
                      <h4 className="text-base font-extrabold text-white tracking-tight">
                        {activeDiagnosis.name}
                      </h4>
                      <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                        {activeDiagnosis.description}
                      </p>
                    </div>
                  </div>

                  {/* Match diagnostics parameter checklist */}
                  <div className="mt-4 pt-3 border-t border-slate-900 space-y-2">
                    <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Các chỉ số đo kiểm thực tế:</span>
                    <div className="grid grid-cols-2 gap-2 mt-1.5">
                      {activeDiagnosis.details.map((d, index) => (
                        <div key={index} className="flex items-center gap-2 p-1.5 rounded bg-slate-900/40 text-[11px]">
                          <span className={`w-1.5 h-1.5 rounded-full ${d.ok ? "bg-emerald-400" : "bg-slate-700"}`} />
                          <span className="text-slate-400 truncate flex-1">{d.label}:</span>
                          <span className={`font-mono font-bold shrink-0 ${d.ok ? "text-slate-200" : "text-slate-500 line-through"}`}>
                            {d.desc}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Show Symptoms or Solutions directly */}
                  {activeDiagnosis.solutions.length > 0 && (
                    <div className="mt-4 bg-slate-900/60 p-3 rounded-xl border border-slate-850/60">
                      <span className="text-[10px] font-bold text-cyan-400 uppercase tracking-widest block mb-1">
                        Hướng dẫn xử lý chuẩn kỹ thuật:
                      </span>
                      <ul className="text-[11px] text-slate-300 space-y-1 list-disc pl-4 leading-normal">
                        {activeDiagnosis.solutions.map((sol, index) => (
                          <li key={index}>{sol}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Show Troubleshooting Optimization Tips */}
                <div className="mt-4 p-3 bg-cyan-950/20 border border-cyan-800/40 rounded-xl">
                  <div className="flex gap-2">
                    <Info className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="text-xs font-bold text-cyan-300 block">Mẹo đo nhanh nhất (Troubleshooting Tip):</span>
                      <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                        Hãy bắt đầu bằng việc kẹp đầu dò chênh lệch nhiệt độ dàn lạnh <span className="text-slate-300 font-bold">T1 - T2</span>. 
                        Nếu hiệu số đạt 6 - 8°C, hệ thống hoạt động tốt. 
                        Nếu nhỏ hơn 6°C, tiến hành kẹp đồng hồ đo <span className="text-slate-300 font-bold">LP áp suất hút</span> để định hướng nhanh nhất lỗi thuộc nhánh áp suất thấp hay áp suất cao!
                      </p>
                    </div>
                  </div>
                </div>
              </div>

            </div>

          </div>
        )}

        {/* ========================================================================================== */}
        {/* TAB 1 SIDE VIEW: VISUAL DECISION TREE (Lưu Đồ Chẩn Đoán Đo Kiểm) */}
        {/* Rendered below the lab in the same screen to provide complete diagnostic optimization path */}
        {/* ========================================================================================== */}
        {activeTab === "lab" && (
          <div className="mt-8 bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-850 pb-4 mb-5">
              <div>
                <h3 className="text-base font-bold text-slate-200 flex items-center gap-2">
                  <Layers className="w-5 h-5 text-cyan-400" />
                  Bản Đồ Lưu Đồ Thông Minh - Tối Ưu Hóa Quy Trình Đo Chẩn Đoán Nhanh
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Lưu đồ tự động dịch chuyển và sáng các nút phù hợp dựa trên thông số sinh viên nhập vào hoặc từ lỗi mẫu để thấy rõ logic loại trừ
                </p>
              </div>
              <span className="px-3 py-1 bg-cyan-950 text-cyan-400 border border-cyan-800 rounded-full text-xs font-bold">
                Trace Mode: Active
              </span>
            </div>

            {/* Interactive decision tree flow visually formatted */}
            <div className="overflow-x-auto pb-4">
              <div className="min-w-[900px] space-y-6 text-slate-200">
                
                {/* Level 1: Start & T1-T2 */}
                <div className="grid grid-cols-12 gap-2 items-center">
                  <div className="col-span-3">
                    <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800 text-center text-xs text-slate-400">
                      Bắt đầu đo kiểm AC
                    </div>
                  </div>
                  <div className="col-span-1 flex justify-center">
                    <ArrowRight className="w-4 h-4 text-slate-600" />
                  </div>
                  <div className="col-span-4">
                    <div className={`p-3 rounded-xl border text-center transition-all ${
                      activeFlowchartTrace.includes("start") 
                        ? "bg-cyan-950/60 border-cyan-500 text-cyan-300 ring-2 ring-cyan-500/20 shadow-md" 
                        : "bg-slate-950 border-slate-850 text-slate-500"
                    }`}>
                      <span className="block font-bold text-xs">Bước 1: Kẹp T1 & T2</span>
                      <span className="block text-[10px] text-slate-400 mt-1">Độ chênh nhiệt gió dàn lạnh (T1 - T2) ≥ 6°C?</span>
                    </div>
                  </div>
                  <div className="col-span-1 flex justify-center">
                    <ArrowRight className="w-4 h-4 text-slate-600" />
                  </div>
                  <div className="col-span-3">
                    <div className={`p-2.5 rounded-xl border text-center text-xs transition-all ${
                      activeFlowchartTrace.includes("cooling_ok") 
                        ? "bg-emerald-950/50 border-emerald-500 text-emerald-400 font-bold" 
                        : "bg-slate-950 border-slate-850 text-slate-600"
                    }`}>
                      Đúng → Hoạt động bình thường
                    </div>
                  </div>
                </div>

                {/* Level 2: LP Pressure Branching */}
                <div className="grid grid-cols-12 gap-2 items-center">
                  <div className="col-span-3 text-right pr-6">
                    <span className="text-[10px] text-slate-500 font-bold uppercase">Nhánh chẩn đoán nếu kém lạnh:</span>
                  </div>
                  <div className="col-span-1 flex justify-center">
                    <div className="h-10 border-l border-slate-800" />
                  </div>
                  <div className="col-span-4">
                    <div className={`p-3 rounded-xl border text-center transition-all ${
                      activeFlowchartTrace.includes("cooling_weak") 
                        ? "bg-amber-950/40 border-amber-500 text-amber-300 shadow-md" 
                        : "bg-slate-950 border-slate-850 text-slate-500"
                    }`}>
                      <span className="block font-bold text-xs">Bước 2: Đo Áp Suất LP</span>
                      <span className="block text-[10px] mt-0.5 text-slate-400">Trạng thái áp suất hút thế nào?</span>
                    </div>
                  </div>
                  <div className="col-span-4 flex gap-2">
                    {/* Low Branch indicator */}
                    <div className={`flex-1 p-2 rounded-lg border text-center text-[10px] font-bold ${
                      activeFlowchartTrace.includes("lp_low") 
                        ? "bg-blue-950/60 border-blue-500 text-blue-400" 
                        : "bg-slate-950 border-slate-850 text-slate-600"
                    }`}>
                      Thấp (&lt; 120 psi)
                    </div>
                    {/* High Branch indicator */}
                    <div className={`flex-1 p-2 rounded-lg border text-center text-[10px] font-bold ${
                      activeFlowchartTrace.includes("lp_high") 
                        ? "bg-rose-950/60 border-rose-500 text-rose-400" 
                        : "bg-slate-950 border-slate-850 text-slate-600"
                    }`}>
                      Cao (&gt; 140 psi)
                    </div>
                  </div>
                </div>

                {/* Level 3: Dual pathways logic */}
                <div className="grid grid-cols-12 gap-4">
                  
                  {/* LEFT COLUMN: LOW PRESSURE PATHWAYS (6 cols) */}
                  <div className="col-span-6 bg-slate-950/60 p-4 rounded-xl border border-slate-850 space-y-4">
                    <div className="flex items-center gap-2 mb-2 border-b border-slate-900 pb-2">
                      <span className="w-2 h-2 rounded-full bg-blue-500" />
                      <span className="text-xs font-bold text-slate-300">Nhánh Áp Suất Hút Thấp (&lt; 120 psi)</span>
                    </div>

                    {/* Check Superheat */}
                    <div className={`p-2.5 rounded-lg border text-xs ${
                      activeFlowchartTrace.includes("lp_low") ? "border-slate-800" : "border-transparent opacity-40"
                    }`}>
                      <span className="block font-semibold text-slate-300">Đo Độ quá nhiệt (T4 - T3)</span>
                      
                      <div className="grid grid-cols-2 gap-2 mt-2">
                        {/* Superheat High */}
                        <div className={`p-2 rounded border text-center text-[10px] ${
                          activeFlowchartTrace.includes("sh_high") 
                            ? "bg-blue-950 border-blue-500 text-blue-400 font-bold" 
                            : "bg-slate-900 border-slate-850 text-slate-500"
                        }`}>
                          Quá Nhiệt Cao (&gt; 8°C)
                          <div className="text-[8px] text-slate-400 mt-1">Đói dịch dàn bay hơi</div>
                        </div>

                        {/* Superheat Low */}
                        <div className={`p-2 rounded border text-center text-[10px] ${
                          activeFlowchartTrace.includes("sh_low") 
                            ? "bg-blue-950 border-blue-500 text-blue-400 font-bold" 
                            : "bg-slate-900 border-slate-850 text-slate-500"
                        }`}>
                          Quá Nhiệt Thấp (&lt; 5°C)
                          <div className="text-[8px] text-slate-400 mt-1">Ngập dịch / Hóa hơi kém</div>
                        </div>
                      </div>
                    </div>

                    {/* Outputs for SH High / Low */}
                    <div className="grid grid-cols-2 gap-2">
                      {/* Subcooling check under SH High */}
                      <div className={`p-2 rounded-lg border text-[10px] space-y-1.5 ${
                        activeFlowchartTrace.includes("sh_high") ? "border-slate-800 bg-slate-900/40" : "border-transparent opacity-40"
                      }`}>
                        <span className="font-semibold block text-slate-400 text-center">Đo Quá Lạnh SC (T5-T6)</span>
                        <div className={`p-1 rounded text-center text-[9px] ${
                          activeFlowchartTrace.includes("sc_normal") ? "bg-cyan-950 text-cyan-400 font-bold" : "text-slate-500"
                        }`}>
                          SC Bình Thường (4-7)
                          <div className="text-[8px] text-slate-400">Đo lệch phin lọc T7-T8:</div>
                          <div className="font-bold text-[9px] mt-0.5">
                            {derived.liquidDiff > 2 ? "• T7-T8 > 2: TIẾT LƯU SỚM" : "• T7-T8 <= 2: TIẾT LƯU HẸP"}
                          </div>
                        </div>
                        <div className={`p-1 rounded text-center text-[9px] ${
                          activeFlowchartTrace.includes("sc_low") ? "bg-cyan-950 text-cyan-400 font-bold" : "text-slate-500"
                        }`}>
                          SC Thấp (&lt; 4) → <span className="underline">THIẾU GAS</span>
                        </div>
                      </div>

                      {/* Under SH Low */}
                      <div className={`p-2 rounded-lg border text-[10px] space-y-1.5 ${
                        activeFlowchartTrace.includes("sh_low") ? "border-slate-800 bg-slate-900/40" : "border-transparent opacity-40"
                      }`}>
                        <span className="font-semibold block text-slate-400 text-center">Đo chênh lệch khí lạnh</span>
                        <div className={`p-1.5 rounded text-center text-[9px] ${
                          activeFlowchartTrace.includes("evap_dirty_yes") ? "bg-amber-950 text-amber-400 font-bold" : "text-slate-500"
                        }`}>
                          T1-T2 &lt; 6°C:
                          <div className="font-bold text-[8px] text-slate-300 mt-0.5 uppercase">DÀN LẠNH BÁM BẨN</div>
                        </div>
                        <div className={`p-1.5 rounded text-center text-[9px] ${
                          activeFlowchartTrace.includes("evap_airflow_low") ? "bg-amber-950 text-amber-400 font-bold" : "text-slate-500"
                        }`}>
                          T1-T2 = 6-10°C (Gió yếu):
                          <div className="font-bold text-[8px] text-slate-300 mt-0.5 uppercase">QUẠT LẠNH YẾU / HỎNG</div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* RIGHT COLUMN: HIGH PRESSURE PATHWAYS (6 cols) */}
                  <div className="col-span-6 bg-slate-950/60 p-4 rounded-xl border border-slate-850 space-y-4">
                    <div className="flex items-center gap-2 mb-2 border-b border-slate-900 pb-2">
                      <span className="w-2 h-2 rounded-full bg-rose-500" />
                      <span className="text-xs font-bold text-slate-300">Nhánh Áp Suất Hút Cao (&gt; 140 psi)</span>
                    </div>

                    {/* HP Pressure Check */}
                    <div className={`p-2.5 rounded-lg border text-xs ${
                      activeFlowchartTrace.includes("lp_high") ? "border-slate-800" : "border-transparent opacity-40"
                    }`}>
                      <span className="block font-semibold text-slate-300">Đo Áp Suất Cao Áp HP</span>
                      
                      <div className="grid grid-cols-2 gap-2 mt-2">
                        {/* HP Low */}
                        <div className={`p-2 rounded border text-center text-[10px] ${
                          activeFlowchartTrace.includes("hp_low") 
                            ? "bg-rose-950 border-rose-500 text-rose-400 font-bold animate-pulse" 
                            : "bg-slate-900 border-slate-850 text-slate-500"
                        }`}>
                          HP Thấp (&lt; 400 psi)
                          <div className="text-[8px] text-red-300 mt-1 uppercase font-bold">MÁY NÉN YẾU (BƠM HỎNG)</div>
                        </div>

                        {/* HP High */}
                        <div className={`p-2 rounded border text-center text-[10px] ${
                          activeFlowchartTrace.includes("hp_high") 
                            ? "bg-rose-950 border-rose-500 text-rose-400 font-bold" 
                            : "bg-slate-900 border-slate-850 text-slate-500"
                        }`}>
                          HP Cao (&gt; 450 psi)
                          <div className="text-[8px] text-slate-400 mt-1">Đầu đẩy quá nóng</div>
                        </div>
                      </div>
                    </div>

                    {/* Outputs for HP High */}
                    <div className={`p-2.5 rounded-lg border text-[10px] space-y-2 ${
                      activeFlowchartTrace.includes("hp_high") ? "border-slate-800 bg-slate-900/40" : "border-transparent opacity-40"
                    }`}>
                      <span className="font-semibold block text-slate-400 text-center">Đo Độ Quá Lạnh SC (T5-T6)</span>
                      
                      <div className="grid grid-cols-2 gap-2">
                        {/* SC low under HP high */}
                        <div className={`p-1.5 rounded text-center text-[9px] ${
                          activeFlowchartTrace.includes("sc_low_hp") ? "bg-amber-950 text-amber-400 font-bold" : "text-slate-500"
                        }`}>
                          SC Thấp (&lt; 4):
                          <div className="text-[8px] text-slate-400 mt-1">Lệch nhiệt dàn nóng T10-T9:</div>
                          <div className="font-bold text-[8px] mt-0.5">
                            {derived.condenserDiff < 6 ? "• DÀN NÓNG BẨN" : "• QUẠT NÓNG YẾU"}
                          </div>
                        </div>

                        {/* SC high under HP high */}
                        <div className={`p-1.5 rounded text-center text-[9px] ${
                          activeFlowchartTrace.includes("sc_high_hp") ? "bg-amber-950 text-amber-400 font-bold" : "text-slate-500"
                        }`}>
                          SC Cao (&gt; 7):
                          <div className="text-[8px] text-slate-400 mt-1">Thử nghiệm khí ngưng T11 vs T5:</div>
                          <div className="font-bold text-[8px] mt-0.5 uppercase">
                            {derived.T11 > sensors.T5 + 3 ? "• CÓ KHÍ KHÔNG NGƯNG" : "• THỪA GAS NẠP"}
                          </div>
                        </div>
                      </div>
                    </div>

                  </div>

                </div>

              </div>
            </div>

            <div className="bg-slate-950 p-3 rounded-xl border border-slate-850 mt-3 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-cyan-500 shrink-0" />
              <p className="text-[11px] text-slate-400">
                <span className="text-slate-200 font-bold">Giải thích:</span> Bản đồ trên hiển thị chính xác thuật toán loại trừ được nén gọn nhất. Bằng cách kẹp lần lượt cảm biến và loại trừ dần các nhánh lỗi, sinh viên có thể đưa ra kết luận chuẩn xác chỉ trong vòng **3 đến 4 bước đo**.
              </p>
            </div>
          </div>
        )}

        {/* ========================================================================================== */}
        {/* TAB 2: THƯ VIỆN CÁC PAN BỆNH */}
        {/* ========================================================================================== */}
        {activeTab === "library" && (
          <div className="space-y-6">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl">
              <h2 className="text-lg font-bold text-slate-100 flex items-center gap-2 mb-1">
                <Layers className="text-cyan-400 w-5 h-5" />
                Thư Viện Chuẩn 9 Pan Bệnh Hệ Thống Điều Hòa
              </h2>
              <p className="text-xs text-slate-400">
                Xem chi tiết nguyên lý, biểu hiện lâm sàng, bảng thông số lý tưởng và nạp trực tiếp vào phòng thí nghiệm ảo để đo đạc thực tế.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {PAN_CASES.map(p => {
                const isNormal = p.id === "normal";
                return (
                  <div 
                    key={p.id} 
                    id={`pan-library-card-${p.id}`}
                    className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-md flex flex-col justify-between hover:border-slate-700 transition-all duration-300 group hover:translate-y-[-2px]"
                  >
                    <div>
                      {/* Header row */}
                      <div className="flex items-center justify-between mb-3">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                          isNormal 
                            ? "bg-emerald-950 text-emerald-400 border border-emerald-900" 
                            : "bg-amber-950 text-amber-400 border border-amber-900"
                        }`}>
                          {isNormal ? "Chuẩn hoạt động" : "Pan sự cố"}
                        </span>
                        <span className="text-[11px] text-slate-500 font-mono font-bold">
                          Code: {p.id.substring(0, 6).toUpperCase()}
                        </span>
                      </div>

                      {/* Name */}
                      <h3 className="text-base font-extrabold text-white group-hover:text-cyan-400 transition-colors">
                        {p.name}
                      </h3>

                      {/* Description */}
                      <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                        {p.description}
                      </p>

                      {/* Expected parameters badges */}
                      <div className="mt-4 bg-slate-950 p-2.5 rounded-xl border border-slate-850 text-[10px] space-y-1">
                        <span className="text-[9px] text-slate-500 font-bold uppercase tracking-wider block mb-1">Dải thông số đặc trưng:</span>
                        <div className="grid grid-cols-2 gap-1 text-slate-300">
                          <div>Hiệu suất lạnh: <span className="font-bold text-slate-200 font-mono">{p.expectedRanges.coolingDiff}</span></div>
                          <div>Áp suất LP: <span className="font-bold text-slate-200 font-mono">{p.expectedRanges.lowPressure}</span></div>
                          <div>Độ quá nhiệt: <span className="font-bold text-slate-200 font-mono">{p.expectedRanges.superheat}</span></div>
                          <div>Độ quá lạnh: <span className="font-bold text-slate-200 font-mono">{p.expectedRanges.subcooling}</span></div>
                        </div>
                      </div>

                      {/* Symptoms */}
                      <div className="mt-4">
                        <span className="text-xs font-bold text-slate-300 block mb-1">Hiện tượng thực tế:</span>
                        <ul className="text-[11px] text-slate-400 space-y-1 pl-4 list-disc">
                          {p.symptoms.slice(0, 3).map((sym, i) => (
                            <li key={i}>{sym}</li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    {/* Footer Actions */}
                    <div className="mt-6 pt-4 border-t border-slate-850/60 flex items-center justify-between">
                      <span className="text-slate-500 text-[10px]">
                        {p.causes.length} nguyên nhân điển hình
                      </span>
                      <button
                        id={`load-preset-library-btn-${p.id}`}
                        onClick={() => {
                          handleLoadPreset(p);
                          setActiveTab("lab");
                        }}
                        className="flex items-center gap-1 px-3 py-1.5 bg-slate-800 hover:bg-cyan-500 hover:text-slate-950 text-cyan-400 font-semibold text-xs rounded-lg transition-all duration-200"
                      >
                        Đo & Chẩn Đoán Thử
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ========================================================================================== */}
        {/* TAB 3: SỔ TAY LÝ THUYẾT */}
        {/* ========================================================================================== */}
        {activeTab === "handbook" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            
            {/* Left selector menu (4 cols) */}
            <div className="lg:col-span-4 flex flex-col gap-3">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl">
                <h3 className="text-sm font-bold text-slate-200 mb-1 flex items-center gap-1.5">
                  <BookOpen className="w-4.5 h-4.5 text-cyan-400" />
                  Sổ Tay Đo Kiểm Lý Thuyết
                </h3>
                <p className="text-xs text-slate-400">
                  Chọn chủ đề nghiên cứu sâu về các thông số kỹ thuật, công thức tính và quy trình chẩn đoán nhanh.
                </p>
              </div>

              <div className="space-y-2">
                {THEORY_HANDBOOK.map((item, index) => (
                  <button
                    key={index}
                    id={`handbook-menu-item-${index}`}
                    onClick={() => setExpandedHandbookIndex(index)}
                    className={`w-full text-left p-3 rounded-xl border transition-all flex items-center justify-between ${
                      expandedHandbookIndex === index
                        ? "bg-slate-800 border-cyan-500 text-cyan-400 shadow-md"
                        : "bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-850"
                    }`}
                  >
                    <div>
                      <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500 block">
                        Chuyên mục: {item.category}
                      </span>
                      <span className="text-xs font-bold block mt-0.5 text-slate-200 group-hover:text-white">
                        {item.title.substring(3)}
                      </span>
                    </div>
                    <ChevronRight className="w-4 h-4 shrink-0" />
                  </button>
                ))}
              </div>

              {/* Formula Quick reference card */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl text-xs space-y-3">
                <span className="font-bold text-slate-200 block border-b border-slate-800 pb-2">
                  Bảng tra nhanh công thức (R22/R410A)
                </span>
                <div className="space-y-2 font-mono text-slate-300">
                  <div className="flex justify-between">
                    <span>Chênh nhiệt dàn lạnh:</span>
                    <span className="text-cyan-400 font-bold">T1 - T2</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Độ quá nhiệt (SH):</span>
                    <span className="text-cyan-400 font-bold">T4 - T3</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Độ quá lạnh (SC):</span>
                    <span className="text-cyan-400 font-bold">T5 - T6</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Nghẽn phin lọc sấy:</span>
                    <span className="text-cyan-400 font-bold">T7 - T8 &gt; 2°C</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Chênh nhiệt gió nóng:</span>
                    <span className="text-cyan-400 font-bold">T10 - T9</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right content view (8 cols) */}
            <div className="lg:col-span-8 bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4 min-h-[450px]">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <span className="px-3 py-1 bg-cyan-950/80 border border-cyan-800/60 rounded-full text-xs font-bold text-cyan-400">
                  Phân tích kỹ thuật chi tiết
                </span>
                <span className="text-xs text-slate-500">
                  Trang {expandedHandbookIndex + 1} / {THEORY_HANDBOOK.length}
                </span>
              </div>

              <h2 className="text-xl font-extrabold text-white leading-tight">
                {THEORY_HANDBOOK[expandedHandbookIndex].title}
              </h2>

              <div className="text-sm text-slate-300 whitespace-pre-line leading-relaxed bg-slate-950 p-5 rounded-xl border border-slate-850 font-sans">
                {THEORY_HANDBOOK[expandedHandbookIndex].content}
              </div>

              <div className="p-4 bg-slate-950/40 border border-slate-850 rounded-xl space-y-2 text-xs">
                <span className="font-bold text-slate-300 block flex items-center gap-1.5 text-cyan-400">
                  <Info className="w-4 h-4" />
                  Lời khuyên sư phạm cho sinh viên đo kiểm:
                </span>
                <p className="text-slate-400 leading-normal">
                  Khi gặp bất kỳ Pan lỗi nào trong quá trình thực hành đo đạc ở xưởng, sinh viên hãy ghi chép lại đầy đủ 10 thông số nhiệt độ và 2 thông số áp suất. 
                  Hãy tra cứu dải chuẩn trong sổ tay này và sử dụng lưu đồ quyết định để chẩn đoán nguyên nhân thay vì đoán mò dựa trên kinh nghiệm cảm tính. 
                  Sự am hiểu sâu về **Độ quá nhiệt (Superheat)** và **Độ quá lạnh (Subcooling)** sẽ phân biệt bạn với một thợ thông thường.
                </p>
              </div>
            </div>

          </div>
        )}

        {/* ========================================================================================== */}
        {/* TAB 4: CHẨN ĐOÁN THỰC HÀNH (STUDENT DIAGNOSTIC MODE) */}
        {/* ========================================================================================== */}
        {activeTab === "diagnostic" && (
          <div className="space-y-6 animate-fade-in">
            
            {/* Top Info Banner */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl relative overflow-hidden">
              <div className="absolute right-0 top-0 w-64 h-64 bg-cyan-500/5 rounded-full blur-3xl pointer-events-none" />
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="p-3 bg-cyan-500/10 text-cyan-400 rounded-xl shrink-0 border border-cyan-500/20">
                    <CheckCircle2 className="w-6 h-6 animate-pulse" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-white flex items-center gap-2">
                      Hệ thống Đánh giá Thực hành & Chẩn đoán Tự động (OSCE Mode)
                    </h2>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                      Sinh viên hãy chọn một Pan bệnh mục tiêu cần thực hành bên dưới. Sau đó, tự tay điều chỉnh 12 chỉ số cảm biến để tái lập lại đúng bệnh lý đó. 
                      Hệ thống sẽ <span className="text-amber-400 font-bold">giám sát trực tiếp 5 bước kiểm tra tuần tự</span> và báo lỗi ngay lập tức nếu sinh viên chỉnh thông số lệch dải chuẩn!
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 bg-slate-950 px-4 py-2 rounded-xl border border-slate-850 shrink-0">
                  <div className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                  <span className="text-[11px] font-mono font-bold text-slate-400">
                    Sinh viên: <span className="text-cyan-400">tunghactech@gmail.com</span>
                  </span>
                </div>
              </div>
            </div>

            {/* Main Interactive Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              
              {/* Left Column: Case Selector & Sensor Adjusters (7 columns) */}
              <div className="lg:col-span-7 flex flex-col gap-6">
                
                {/* 1. Disease Target Selection */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl">
                  <div className="flex items-center justify-between mb-4 border-b border-slate-850 pb-3">
                    <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2">
                      <Sparkles className="w-4.5 h-4.5 text-cyan-400" />
                      Bước A: Chọn Pan bệnh thực hành mục tiêu
                    </h3>
                    <span className="text-[10px] bg-cyan-950 text-cyan-400 border border-cyan-800/50 px-2 py-0.5 rounded font-bold uppercase">
                      Target Goal
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {PAN_CASES.map((p) => (
                      <button
                        key={p.id}
                        id={`diag-preset-btn-${p.id}`}
                        onClick={() => {
                          setDiagTargetId(p.id);
                          setShowDiagReport(false);
                        }}
                        className={`text-left px-3.5 py-3 rounded-xl border text-xs font-semibold transition-all duration-200 flex flex-col justify-between h-20 relative group overflow-hidden ${
                          diagTargetId === p.id
                            ? "bg-gradient-to-br from-slate-900 to-slate-800 border-cyan-500 shadow-md shadow-cyan-500/5 text-cyan-400"
                            : "bg-slate-950 hover:bg-slate-850 border-slate-850 hover:border-slate-800 text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        <div className="flex justify-between items-start w-full">
                          <span className={`text-[9px] uppercase font-bold tracking-wider ${diagTargetId === p.id ? "text-cyan-400" : "text-slate-500"}`}>
                            {p.id === "normal" ? "Standard" : "Fault Challenge"}
                          </span>
                          {diagTargetId === p.id && <div className="w-1.5 h-1.5 rounded-full bg-cyan-400" />}
                        </div>
                        <span className="font-bold line-clamp-2 mt-1.5 text-slate-200 group-hover:text-white group-data-[active=true]:text-cyan-400">
                          {p.shortName}
                        </span>
                      </button>
                    ))}
                  </div>

                  {/* Selected Goal Description */}
                  <div className="mt-4 bg-slate-950 border border-slate-850 p-3.5 rounded-xl">
                    <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block">Yêu cầu mô phỏng của Pan đã chọn:</span>
                    <h4 className="text-sm font-bold text-slate-200 mt-1">
                      {PAN_CASES.find(p => p.id === diagTargetId)?.name}
                    </h4>
                    <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                      {PAN_CASES.find(p => p.id === diagTargetId)?.description}
                    </p>
                    <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] bg-slate-900/50 p-2.5 rounded-lg border border-slate-850/60 font-mono text-slate-300">
                      <div>Chênh nhiệt lạnh: <span className="text-cyan-400 font-bold">{PAN_CASES.find(p => p.id === diagTargetId)?.expectedRanges.coolingDiff}</span></div>
                      <div>Áp suất thấp LP: <span className="text-cyan-400 font-bold">{PAN_CASES.find(p => p.id === diagTargetId)?.expectedRanges.lowPressure}</span></div>
                      <div>Độ quá nhiệt SH: <span className="text-cyan-400 font-bold">{PAN_CASES.find(p => p.id === diagTargetId)?.expectedRanges.superheat}</span></div>
                      <div>Độ quá lạnh SC: <span className="text-cyan-400 font-bold">{PAN_CASES.find(p => p.id === diagTargetId)?.expectedRanges.subcooling}</span></div>
                    </div>
                  </div>
                </div>

                {/* 2. Sensor Value Controllers */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-850 pb-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2">
                        <Sliders className="w-4.5 h-4.5 text-cyan-400" />
                        Bước B: Hiệu chỉnh cảm biến đo kiểm
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Kéo thanh gạt hoặc nhập số để chỉnh 12 trị số kẹp cảm biến đo đạc
                      </p>
                    </div>
                    
                    {/* Quick Helper Actions */}
                    <div className="flex gap-2">
                      <button
                        onClick={() => {
                          const normal = PAN_CASES.find(c => c.id === "normal")!.parameters;
                          setDiagSensors({ ...normal });
                          setShowDiagReport(false);
                        }}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-950 hover:bg-slate-800 text-slate-300 rounded-lg text-xs font-semibold border border-slate-850 transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reset Normal
                      </button>
                      <button
                        onClick={() => {
                          setDiagSensors({ ...sensors });
                          setShowDiagReport(false);
                        }}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-cyan-950/80 hover:bg-cyan-900 border border-cyan-800 text-cyan-400 rounded-lg text-xs font-semibold transition-colors"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                        Nhập từ Lab
                      </button>
                    </div>
                  </div>

                  {/* Sensor Controllers list grouped */}
                  <div className="space-y-4">
                    
                    {/* Indoor Group */}
                    <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-850/60 space-y-3">
                      <span className="text-[10px] font-bold text-cyan-500 uppercase tracking-wider block">
                        Nhóm I: Dàn lạnh cục trong nhà (Indoor Unit)
                      </span>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-3.5">
                        {/* T1 */}
                        <div className="space-y-1.5">
                          <div className="flex justify-between text-xs">
                            <span 
                              onClick={() => setDiagActiveSensorField("T1")}
                              className={`font-semibold cursor-pointer flex items-center gap-1 hover:text-cyan-400 ${diagActiveSensorField === "T1" ? "text-cyan-400" : "text-slate-300"}`}
                            >
                              T1: Gió vào dàn lạnh (°C)
                            </span>
                            <span className="font-bold font-mono text-cyan-400">{diagSensors.T1} °C</span>
                          </div>
                          <input
                            type="range"
                            min={10}
                            max={45}
                            step={0.5}
                            value={diagSensors.T1}
                            onChange={(e) => {
                              setDiagSensors({ ...diagSensors, T1: parseFloat(e.target.value) });
                              setShowDiagReport(false);
                            }}
                            className="w-full accent-cyan-400 h-1 bg-slate-900 rounded"
                          />
                        </div>

                        {/* T2 */}
                        <div className="space-y-1.5">
                          <div className="flex justify-between text-xs">
                            <span 
                              onClick={() => setDiagActiveSensorField("T2")}
                              className={`font-semibold cursor-pointer flex items-center gap-1 hover:text-cyan-400 ${diagActiveSensorField === "T2" ? "text-cyan-400" : "text-slate-300"}`}
                            >
                              T2: Gió ra dàn lạnh (°C)
                            </span>
                            <span className="font-bold font-mono text-cyan-400">{diagSensors.T2} °C</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={35}
                            step={0.5}
                            value={diagSensors.T2}
                            onChange={(e) => {
                              setDiagSensors({ ...diagSensors, T2: parseFloat(e.target.value) });
                              setShowDiagReport(false);
                            }}
                            className="w-full accent-cyan-400 h-1 bg-slate-900 rounded"
                          />
                        </div>

                        {/* T3 */}
                        <div className="space-y-1.5">
                          <div className="flex justify-between text-xs">
                            <span 
                              onClick={() => setDiagActiveSensorField("T3")}
                              className={`font-semibold cursor-pointer flex items-center gap-1 hover:text-cyan-400 ${diagActiveSensorField === "T3" ? "text-cyan-400" : "text-slate-300"}`}
                            >
                              T3: Lỏng vào dàn lạnh (°C)
                            </span>
                            <span className="font-bold font-mono text-cyan-400">{diagSensors.T3} °C</span>
                          </div>
                          <input
                            type="range"
                            min={-10}
                            max={25}
                            step={0.5}
                            value={diagSensors.T3}
                            onChange={(e) => {
                              setDiagSensors({ ...diagSensors, T3: parseFloat(e.target.value) });
                              setShowDiagReport(false);
                            }}
                            className="w-full accent-cyan-400 h-1 bg-slate-900 rounded"
                          />
                        </div>

                        {/* T4 */}
                        <div className="space-y-1.5">
                          <div className="flex justify-between text-xs">
                            <span 
                              onClick={() => setDiagActiveSensorField("T4")}
                              className={`font-semibold cursor-pointer flex items-center gap-1 hover:text-cyan-400 ${diagActiveSensorField === "T4" ? "text-cyan-400" : "text-slate-300"}`}
                            >
                              T4: Hơi ra dàn lạnh (°C)
                            </span>
                            <span className="font-bold font-mono text-cyan-400">{diagSensors.T4} °C</span>
                          </div>
                          <input
                            type="range"
                            min={-5}
                            max={30}
                            step={0.5}
                            value={diagSensors.T4}
                            onChange={(e) => {
                              setDiagSensors({ ...diagSensors, T4: parseFloat(e.target.value) });
                              setShowDiagReport(false);
                            }}
                            className="w-full accent-cyan-400 h-1 bg-slate-900 rounded"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Outdoor Group */}
                    <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-850/60 space-y-3">
                      <span className="text-[10px] font-bold text-red-400 uppercase tracking-wider block">
                        Nhóm II: Dàn nóng cục ngoài trời (Outdoor Unit)
                      </span>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-3.5">
                        {/* T5 */}
                        <div className="space-y-1.5">
                          <div className="flex justify-between text-xs">
                            <span 
                              onClick={() => setDiagActiveSensorField("T5")}
                              className={`font-semibold cursor-pointer flex items-center gap-1 hover:text-cyan-400 ${diagActiveSensorField === "T5" ? "text-cyan-400" : "text-slate-300"}`}
                            >
                              T5: Lỏng ra dàn nóng (°C)
                            </span>
                            <span className="font-bold font-mono text-cyan-400">{diagSensors.T5} °C</span>
                          </div>
                          <input
                            type="range"
                            min={20}
                            max={90}
                            step={0.5}
                            value={diagSensors.T5}
                            onChange={(e) => {
                              setDiagSensors({ ...diagSensors, T5: parseFloat(e.target.value) });
                              setShowDiagReport(false);
                            }}
                            className="w-full accent-cyan-400 h-1 bg-slate-900 rounded"
                          />
                        </div>

                        {/* T6 */}
                        <div className="space-y-1.5">
                          <div className="flex justify-between text-xs">
                            <span 
                              onClick={() => setDiagActiveSensorField("T6")}
                              className={`font-semibold cursor-pointer flex items-center gap-1 hover:text-cyan-400 ${diagActiveSensorField === "T6" ? "text-cyan-400" : "text-slate-300"}`}
                            >
                              T6: Trước tiết lưu lỏng (°C)
                            </span>
                            <span className="font-bold font-mono text-cyan-400">{diagSensors.T6} °C</span>
                          </div>
                          <input
                            type="range"
                            min={20}
                            max={80}
                            step={0.5}
                            value={diagSensors.T6}
                            onChange={(e) => {
                              setDiagSensors({ ...diagSensors, T6: parseFloat(e.target.value) });
                              setShowDiagReport(false);
                            }}
                            className="w-full accent-cyan-400 h-1 bg-slate-900 rounded"
                          />
                        </div>

                        {/* T7 */}
                        <div className="space-y-1.5">
                          <div className="flex justify-between text-xs">
                            <span 
                              onClick={() => setDiagActiveSensorField("T7")}
                              className={`font-semibold cursor-pointer flex items-center gap-1 hover:text-cyan-400 ${diagActiveSensorField === "T7" ? "text-cyan-400" : "text-slate-300"}`}
                            >
                              T7: Trước phin sấy lọc (°C)
                            </span>
                            <span className="font-bold font-mono text-cyan-400">{diagSensors.T7} °C</span>
                          </div>
                          <input
                            type="range"
                            min={20}
                            max={80}
                            step={0.5}
                            value={diagSensors.T7}
                            onChange={(e) => {
                              setDiagSensors({ ...diagSensors, T7: parseFloat(e.target.value) });
                              setShowDiagReport(false);
                            }}
                            className="w-full accent-cyan-400 h-1 bg-slate-900 rounded"
                          />
                        </div>

                        {/* T8 */}
                        <div className="space-y-1.5">
                          <div className="flex justify-between text-xs">
                            <span 
                              onClick={() => setDiagActiveSensorField("T8")}
                              className={`font-semibold cursor-pointer flex items-center gap-1 hover:text-cyan-400 ${diagActiveSensorField === "T8" ? "text-cyan-400" : "text-slate-300"}`}
                            >
                              T8: Sau phin sấy lọc (°C)
                            </span>
                            <span className="font-bold font-mono text-cyan-400">{diagSensors.T8} °C</span>
                          </div>
                          <input
                            type="range"
                            min={15}
                            max={80}
                            step={0.5}
                            value={diagSensors.T8}
                            onChange={(e) => {
                              setDiagSensors({ ...diagSensors, T8: parseFloat(e.target.value) });
                              setShowDiagReport(false);
                            }}
                            className="w-full accent-cyan-400 h-1 bg-slate-900 rounded"
                          />
                        </div>

                        {/* T9 */}
                        <div className="space-y-1.5">
                          <div className="flex justify-between text-xs">
                            <span 
                              onClick={() => setDiagActiveSensorField("T9")}
                              className={`font-semibold cursor-pointer flex items-center gap-1 hover:text-cyan-400 ${diagActiveSensorField === "T9" ? "text-cyan-400" : "text-slate-300"}`}
                            >
                              T9: Gió trời vào dàn nóng (°C)
                            </span>
                            <span className="font-bold font-mono text-cyan-400">{diagSensors.T9} °C</span>
                          </div>
                          <input
                            type="range"
                            min={15}
                            max={45}
                            step={0.5}
                            value={diagSensors.T9}
                            onChange={(e) => {
                              setDiagSensors({ ...diagSensors, T9: parseFloat(e.target.value) });
                              setShowDiagReport(false);
                            }}
                            className="w-full accent-cyan-400 h-1 bg-slate-900 rounded"
                          />
                        </div>

                        {/* T10 */}
                        <div className="space-y-1.5">
                          <div className="flex justify-between text-xs">
                            <span 
                              onClick={() => setDiagActiveSensorField("T10")}
                              className={`font-semibold cursor-pointer flex items-center gap-1 hover:text-cyan-400 ${diagActiveSensorField === "T10" ? "text-cyan-400" : "text-slate-300"}`}
                            >
                              T10: Gió nóng thổi ra (°C)
                            </span>
                            <span className="font-bold font-mono text-cyan-400">{diagSensors.T10} °C</span>
                          </div>
                          <input
                            type="range"
                            min={20}
                            max={65}
                            step={0.5}
                            value={diagSensors.T10}
                            onChange={(e) => {
                              setDiagSensors({ ...diagSensors, T10: parseFloat(e.target.value) });
                              setShowDiagReport(false);
                            }}
                            className="w-full accent-cyan-400 h-1 bg-slate-900 rounded"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Gauges Group */}
                    <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-850/60 space-y-3">
                      <span className="text-[10px] font-bold text-amber-500 uppercase tracking-wider block">
                        Nhóm III: Áp suất đo bằng đồng hồ chu trình (Gauges)
                      </span>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-3.5">
                        {/* LP */}
                        <div className="space-y-1.5">
                          <div className="flex justify-between text-xs">
                            <span 
                              onClick={() => setDiagActiveSensorField("LP")}
                              className={`font-semibold cursor-pointer flex items-center gap-1 hover:text-cyan-400 ${diagActiveSensorField === "LP" ? "text-cyan-400" : "text-slate-300"}`}
                            >
                              LP: Đồng hồ thấp áp (psi)
                            </span>
                            <span className="font-bold font-mono text-cyan-400">{diagSensors.LP} psi</span>
                          </div>
                          <input
                            type="range"
                            min={40}
                            max={250}
                            step={1}
                            value={diagSensors.LP}
                            onChange={(e) => {
                              setDiagSensors({ ...diagSensors, LP: parseInt(e.target.value) });
                              setShowDiagReport(false);
                            }}
                            className="w-full accent-cyan-400 h-1 bg-slate-900 rounded"
                          />
                        </div>

                        {/* HP */}
                        <div className="space-y-1.5">
                          <div className="flex justify-between text-xs">
                            <span 
                              onClick={() => setDiagActiveSensorField("HP")}
                              className={`font-semibold cursor-pointer flex items-center gap-1 hover:text-cyan-400 ${diagActiveSensorField === "HP" ? "text-cyan-400" : "text-slate-300"}`}
                            >
                              HP: Đồng hồ cao áp (psi)
                            </span>
                            <span className="font-bold font-mono text-cyan-400">{diagSensors.HP} psi</span>
                          </div>
                          <input
                            type="range"
                            min={150}
                            max={650}
                            step={5}
                            value={diagSensors.HP}
                            onChange={(e) => {
                              setDiagSensors({ ...diagSensors, HP: parseInt(e.target.value) });
                              setShowDiagReport(false);
                            }}
                            className="w-full accent-cyan-400 h-1 bg-slate-900 rounded"
                          />
                        </div>
                      </div>
                    </div>

                  </div>

                  {/* Focused sensor description */}
                  <div className="bg-slate-950 p-3 rounded-xl border border-slate-850 text-xs">
                    <span className="font-bold text-slate-300 block mb-1">
                      Chi tiết cảm biến đang kẹp: <span className="text-cyan-400 font-mono font-bold">{diagActiveSensorField}</span>
                    </span>
                    <p className="text-slate-400 leading-relaxed text-[11px]">
                      {diagActiveSensorField === "T1" && "Nhiệt độ gió hút đi vào dàn lạnh. Sử dụng để đo hiệu suất lạnh (T1 - T2)."}
                      {diagActiveSensorField === "T2" && "Nhiệt độ gió thổi ra sau lá tản nhiệt dàn lạnh. T2 giảm tốt chứng minh máy tản nhiệt gió mát cao."}
                      {diagActiveSensorField === "T3" && "Nhiệt độ ống lỏng bắt đầu đi vào bầu phân phối dàn lạnh. Dùng làm mốc tính độ quá nhiệt Superheat."}
                      {diagActiveSensorField === "T4" && "Nhiệt độ bầu góp hơi bão hòa ống đồng ra khỏi cục trong nhà. Dùng để kẹp đo độ quá nhiệt SH."}
                      {diagActiveSensorField === "T5" && "Nhiệt độ môi chất lỏng sau khi qua cụm giải nhiệt dàn nóng. Dùng làm mốc tính độ quá lạnh Subcooling."}
                      {diagActiveSensorField === "T6" && "Nhiệt độ ống lỏng hồi trước khi đi qua van tiết lưu. Chênh lệch T5-T6 là giá trị quá lạnh thực tế."}
                      {diagActiveSensorField === "T7" && "Nhiệt độ ống đồng tại đầu vào của phin lọc sấy khử ẩm cặn. Dùng để đối sánh với nhiệt độ sau phin T8."}
                      {diagActiveSensorField === "T8" && "Nhiệt độ đầu ra sau phin lọc sấy. Nếu T7-T8 > 2°C chứng tỏ phin lọc bị nghẹt bẩn gây tiết lưu sớm."}
                      {diagActiveSensorField === "T9" && "Nhiệt độ gió trời đi vào tản nhiệt của giàn tản nhiệt cục nóng."}
                      {diagActiveSensorField === "T10" && "Nhiệt độ gió nóng luân chuyển thổi ra của quạt tản nhiệt dàn nóng."}
                      {diagActiveSensorField === "LP" && "Áp suất đo được tại cổng dịch vụ hút của block máy nén (nhánh thấp áp chu kỳ lạnh)."}
                      {diagActiveSensorField === "HP" && "Áp suất đầu đẩy nén của block đo tại cụm lỏng áp lực cao (nhánh ngưng tụ)."}
                    </p>
                  </div>
                </div>

              </div>

              {/* Right Column: Step-by-step diagnostic monitoring (5 columns) */}
              <div className="lg:col-span-5 flex flex-col gap-6">
                
                {/* Steps Monitoring Card */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl">
                  <div className="border-b border-slate-850 pb-3 mb-4">
                    <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2">
                      <Layers className="w-4.5 h-4.5 text-cyan-400" />
                      Bước C: Quy trình Giám sát 5 Bước Tuần tự
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Phải vượt qua theo thứ tự từ Bước 1 đến Bước 5 để kích hoạt quyền chẩn đoán
                    </p>
                  </div>

                  <div className="space-y-4">
                    {diagnosticSteps.map((step, idx) => {
                      const isPassed = step.status === "passed";
                      const isFailed = step.status === "failed";
                      const isLocked = step.status === "locked";

                      return (
                        <div 
                          key={step.id}
                          className={`p-3.5 rounded-xl border transition-all ${
                            isPassed 
                              ? "bg-emerald-950/20 border-emerald-500/30 text-slate-100" 
                              : isFailed 
                              ? "bg-red-950/25 border-red-500/40 text-slate-100 ring-1 ring-red-500/10" 
                              : "bg-slate-950/45 border-slate-900 text-slate-500 opacity-60"
                          }`}
                        >
                          {/* Header of the step */}
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded font-mono ${
                                isPassed 
                                  ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/20" 
                                  : isFailed 
                                  ? "bg-red-500/15 text-red-400 border border-red-500/20" 
                                  : "bg-slate-900 text-slate-500 border border-slate-850"
                              }`}>
                                BƯỚC {step.id}
                              </span>
                              <span className={`text-xs font-bold ${isLocked ? "text-slate-500" : "text-slate-200"}`}>
                                {step.name}
                              </span>
                            </div>

                            {/* Badge state */}
                            <div>
                              {isPassed && (
                                <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-400">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                                  ĐẠT
                                </span>
                              )}
                              {isFailed && (
                                <span className="flex items-center gap-1 text-[10px] font-bold text-red-400 animate-pulse">
                                  <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
                                  LỆCH CHUẨN
                                </span>
                              )}
                              {isLocked && (
                                <span className="text-[10px] font-bold text-slate-600 flex items-center gap-1">
                                  🔒 KHÓA
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Step Content */}
                          {!isLocked && (
                            <div className="mt-2.5 space-y-1 text-xs">
                              <div className="text-slate-400 leading-relaxed text-[11px]">
                                {step.desc}
                              </div>
                              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-850 mt-2 font-medium">
                                <div className="text-slate-400 text-[11px]">
                                  Mục tiêu pan lỗi: <span className="text-slate-200 font-bold block mt-0.5 font-mono">{step.targetDesc}</span>
                                </div>
                                <div className="text-slate-400 text-[11px]">
                                  Số đo hiện tại: <span className={`font-black block mt-0.5 font-mono text-sm ${isPassed ? "text-emerald-400" : "text-red-400"}`}>{step.currentValue}</span>
                                </div>
                              </div>

                              {/* Error Reporting Block (Báo lỗi ngay) */}
                              {isFailed && step.errorMsg && (
                                <div className="mt-3 p-2.5 bg-red-950/40 border border-red-500/20 text-[11px] text-red-400 rounded-lg flex items-start gap-1.5 leading-normal animate-shake">
                                  <AlertTriangle className="w-4 h-4 shrink-0 text-red-400 mt-0.5" />
                                  <div>
                                    <span className="font-extrabold uppercase">Lỗi đo kiểm:</span> {step.errorMsg}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}

                          {isLocked && (
                            <div className="mt-1 text-[11px] text-slate-600 italic">
                              Đang khóa. Hãy hoàn thành Bước {step.id - 1} để giải trình thông số này.
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Submit Diagnose Button */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl flex flex-col gap-3">
                  {diagnosticSteps.every(s => s.status === "passed") ? (
                    <div className="space-y-3">
                      <div className="p-3 bg-emerald-950/20 border border-emerald-500/30 text-emerald-400 text-xs rounded-xl flex items-start gap-2">
                        <CheckCircle2 className="w-5 h-5 shrink-0" />
                        <div>
                          <span className="font-bold">Đủ điều kiện chẩn đoán!</span> Sinh viên đã tái lập 12 dải thông số cảm biến đo lường cực kỳ chính xác cho lỗi <span className="font-extrabold text-white">"{PAN_CASES.find(p => p.id === diagTargetId)?.shortName}"</span>.
                        </div>
                      </div>
                      
                      <button
                        onClick={() => {
                          setShowDiagReport(true);
                        }}
                        className="w-full py-4 px-6 bg-gradient-to-r from-cyan-500 via-teal-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-black tracking-wider text-sm rounded-xl transition-all duration-300 shadow-lg shadow-cyan-500/25 uppercase flex items-center justify-center gap-2 animate-bounce-subtle"
                      >
                        <Wrench className="w-5 h-5" />
                        Bắt Đầu Chẩn Đoán & Ra Bệnh
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="p-3 bg-slate-950 border border-slate-850 text-slate-400 text-xs rounded-xl flex items-start gap-2">
                        <Info className="w-5 h-5 shrink-0 text-amber-500" />
                        <div>
                          <span className="font-bold text-slate-300">Chưa đủ điều kiện:</span> Hãy chỉnh các dải cảm biến theo đúng hướng dẫn kỹ thuật của Pan bệnh ở cột Quy trình Giám sát để mở khóa nút chẩn đoán.
                        </div>
                      </div>
                      
                      <button
                        disabled
                        className="w-full py-4 px-6 bg-slate-800 text-slate-500 font-extrabold text-sm rounded-xl cursor-not-allowed border border-slate-850 uppercase text-center"
                      >
                        Đang Chờ Sửa Lỗi Cảm Biến...
                      </button>
                    </div>
                  )}
                </div>

              </div>

            </div>

            {/* Official Diagnostic Certification Report Overlay */}
            {showDiagReport && (
              <div className="bg-gradient-to-b from-slate-900 to-slate-950 border-2 border-amber-500/40 rounded-3xl p-6 md:p-8 shadow-2xl relative overflow-hidden animate-scale-in">
                
                {/* Decorative border elements for educational report look */}
                <div className="absolute top-0 left-0 w-8 h-8 border-t-4 border-l-4 border-amber-500 rounded-tl-xl" />
                <div className="absolute top-0 right-0 w-8 h-8 border-t-4 border-r-4 border-amber-500 rounded-tr-xl" />
                <div className="absolute bottom-0 left-0 w-8 h-8 border-b-4 border-l-4 border-amber-500 rounded-bl-xl" />
                <div className="absolute bottom-0 right-0 w-8 h-8 border-b-4 border-r-4 border-amber-500 rounded-br-xl" />
                
                {/* Background badge watermark */}
                <div className="absolute right-6 top-6 opacity-5 select-none pointer-events-none">
                  <Wrench className="w-64 h-64 text-amber-500" />
                </div>

                <div className="max-w-3xl mx-auto space-y-6 text-center">
                  
                  {/* Title Header */}
                  <div className="space-y-2">
                    <span className="px-3.5 py-1.5 bg-amber-500/10 border border-amber-500/30 text-amber-400 rounded-full text-xs font-black uppercase tracking-widest inline-block">
                      Technical Practice Certificate
                    </span>
                    <h2 className="text-2xl md:text-3xl font-extrabold text-white tracking-tight">
                      BÁO CÁO THỰC HÀNH CHẨN ĐOÁN PAN BỆNH THÀNH CÔNG
                    </h2>
                    <p className="text-xs text-slate-400">
                      Đại Học Thực Hành Điện Lạnh Ảo - Hệ Thống Giám Sát Tự Động OSCE
                    </p>
                  </div>

                  <hr className="border-slate-800" />

                  {/* Student Metadata Table */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-left text-xs bg-slate-950 p-4 rounded-2xl border border-slate-850">
                    <div>
                      <span className="text-slate-500 block font-bold">EMAIL SINH VIÊN:</span>
                      <span className="text-cyan-400 font-extrabold font-mono text-sm block mt-0.5">tunghactech@gmail.com</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block font-bold">KẾT QUẢ ĐÁNH GIÁ:</span>
                      <span className="text-emerald-400 font-extrabold text-sm block mt-0.5 flex items-center gap-1">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        ĐẠT YÊU CẦU (PASSED)
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block font-bold">THỜI GIAN THỰC HIỆN:</span>
                      <span className="text-slate-300 font-semibold block mt-0.5 font-mono">
                        {new Date().toLocaleString("vi-VN")}
                      </span>
                    </div>
                  </div>

                  {/* Verified values box */}
                  <div className="text-left bg-slate-900/40 p-5 rounded-2xl border border-slate-800 space-y-3">
                    <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
                      <Sliders className="w-4 h-4 text-cyan-400" />
                      Thông số kỹ thuật đã tái hiện chuẩn xác:
                    </h4>
                    
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 font-mono text-xs">
                      <div className="bg-slate-950 p-2 rounded-lg text-center border border-slate-850">
                        <span className="text-slate-500 text-[10px] block">T1</span>
                        <span className="text-slate-200 font-bold text-sm">{diagSensors.T1}°C</span>
                      </div>
                      <div className="bg-slate-950 p-2 rounded-lg text-center border border-slate-850">
                        <span className="text-slate-500 text-[10px] block">T2</span>
                        <span className="text-slate-200 font-bold text-sm">{diagSensors.T2}°C</span>
                      </div>
                      <div className="bg-slate-950 p-2 rounded-lg text-center border border-slate-850">
                        <span className="text-slate-500 text-[10px] block">T3</span>
                        <span className="text-slate-200 font-bold text-sm">{diagSensors.T3}°C</span>
                      </div>
                      <div className="bg-slate-950 p-2 rounded-lg text-center border border-slate-850">
                        <span className="text-slate-500 text-[10px] block">T4</span>
                        <span className="text-slate-200 font-bold text-sm">{diagSensors.T4}°C</span>
                      </div>
                      <div className="bg-slate-950 p-2 rounded-lg text-center border border-slate-850">
                        <span className="text-slate-500 text-[10px] block">LP</span>
                        <span className="text-cyan-400 font-bold text-sm">{diagSensors.LP} psi</span>
                      </div>
                      <div className="bg-slate-950 p-2 rounded-lg text-center border border-slate-850">
                        <span className="text-slate-500 text-[10px] block">HP</span>
                        <span className="text-red-400 font-bold text-sm">{diagSensors.HP} psi</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-800 text-[11px] font-mono text-slate-300">
                      <div>Chênh nhiệt dàn lạnh: <span className="text-cyan-400 font-bold">{diagDerived.coolingDiff} °C</span></div>
                      <div>Độ quá nhiệt (SH): <span className="text-cyan-400 font-bold">{diagDerived.superheat} °C</span></div>
                      <div>Độ quá lạnh (SC): <span className="text-cyan-400 font-bold">{diagDerived.subcooling} °C</span></div>
                      <div>Chênh nhiệt phin lọc: <span className="text-cyan-400 font-bold">{diagDerived.liquidDiff} °C</span></div>
                    </div>
                  </div>

                  {/* Diagnostic details */}
                  <div className="text-left bg-slate-950 p-5 rounded-2xl border border-slate-850 space-y-4">
                    <div>
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-500 block">KẾT LUẬN LÂM SÀNG PAN BỆNH:</span>
                      <h3 className="text-lg font-black text-white mt-1">
                        {PAN_CASES.find(p => p.id === diagTargetId)?.name}
                      </h3>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      {/* Causes */}
                      <div className="bg-slate-900/30 p-3 rounded-xl border border-slate-850">
                        <span className="font-bold text-slate-200 block mb-1.5 flex items-center gap-1.5 text-red-400">
                          <AlertTriangle className="w-4 h-4" />
                          Nguyên nhân vật lý điển hình:
                        </span>
                        <ul className="list-disc pl-4 space-y-1 text-slate-400">
                          {PAN_CASES.find(p => p.id === diagTargetId)?.causes.map((c, i) => (
                            <li key={i}>{c}</li>
                          ))}
                        </ul>
                      </div>

                      {/* Solutions */}
                      <div className="bg-slate-900/30 p-3 rounded-xl border border-slate-850">
                        <span className="font-bold text-slate-200 block mb-1.5 flex items-center gap-1.5 text-emerald-400">
                          <CheckCircle2 className="w-4 h-4" />
                          Biện pháp sửa chữa xử lý:
                        </span>
                        <ul className="list-disc pl-4 space-y-1 text-slate-400">
                          {PAN_CASES.find(p => p.id === diagTargetId)?.solutions.map((s, i) => (
                            <li key={i}>{s}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>

                  {/* Action buttons */}
                  <div className="flex flex-col sm:flex-row justify-center gap-3 pt-3">
                    <button
                      onClick={() => {
                        setShowDiagReport(false);
                      }}
                      className="px-6 py-3 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl font-bold text-xs border border-slate-700 transition-all uppercase"
                    >
                      Đóng báo cáo
                    </button>
                    <button
                      onClick={() => {
                        const randomCases = PAN_CASES.filter(p => p.id !== diagTargetId);
                        const randomCase = randomCases[Math.floor(Math.random() * randomCases.length)];
                        setDiagTargetId(randomCase.id);
                        setDiagSensors({
                          T1: 28,
                          T2: 21,
                          T3: 6,
                          T4: 12,
                          T5: 50,
                          T6: 45,
                          T7: 44,
                          T8: 43.5,
                          T9: 33,
                          T10: 40,
                          LP: 130,
                          HP: 420
                        });
                        setShowDiagReport(false);
                      }}
                      className="px-6 py-3 bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-xl font-black text-xs transition-all uppercase flex items-center justify-center gap-1.5"
                    >
                      Thử thách Pan bệnh khác
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>

                </div>
              </div>
            )}

          </div>
        )}

      </main>

      {/* Footer */}
      <footer className="mt-auto border-t border-slate-900 bg-slate-950 py-5 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p>
            © 2026 Ứng dụng Hướng Dẫn Đo Kiểm Chẩn Đoán Pan Điều Hòa. Thiết kế dành cho Giáo Dục Nghề Nghiệp & Đào Tạo Kỹ Thuật Điện Lạnh.
          </p>
          <div className="flex gap-4">
            <span className="hover:text-slate-400 transition-colors cursor-help flex items-center gap-1">
              <HelpCircle className="w-3.5 h-3.5" />
              Sổ tay tra cứu R22/R410A
            </span>
          </div>
        </div>
      </footer>

    </div>
  );
}
