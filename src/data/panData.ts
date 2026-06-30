export interface SensorValues {
  T1: number; // Nhiệt độ gió vào dàn lạnh (°C)
  T2: number; // Nhiệt độ gió ra dàn lạnh (°C)
  T3: number; // Nhiệt độ ống lỏng vào dàn lạnh (°C)
  T4: number; // Nhiệt độ ống hơi ra dàn lạnh (°C)
  T5: number; // Nhiệt độ ống lỏng ra dàn ngưng (°C)
  T6: number; // Nhiệt độ ống lỏng sau dàn ngưng (°C) - hoặc đầu vào van tiết lưu
  T7: number; // Nhiệt độ trước phin lọc/đường lỏng (°C)
  T8: number; // Nhiệt độ sau phin lọc/đường lỏng (°C)
  T9: number; // Nhiệt độ gió vào dàn nóng (°C)
  T10: number; // Nhiệt độ gió ra dàn nóng (°C)
  LP: number; // Áp suất bay hơi (psi) - Low Pressure
  HP: number; // Áp suất ngưng tụ (psi) - High Pressure
}

export interface DerivedValues {
  coolingDiff: number; // T1 - T2
  superheat: number;   // T4 - T3
  subcooling: number;  // T5 - T6
  liquidDiff: number;  // T7 - T8
  condenserDiff: number; // T10 - T9
  T11: number; // Nhiệt độ bão hòa ngưng tụ suy ra từ HP
}

export interface PanCase {
  id: string;
  name: string;
  shortName: string;
  description: string;
  symptoms: string[];
  causes: string[];
  solutions: string[];
  parameters: SensorValues;
  expectedRanges: {
    coolingDiff: string;
    lowPressure: string;
    highPressure: string;
    superheat: string;
    subcooling: string;
    liquidLineDiff?: string;
    condenserDiff?: string;
    t11_t5?: string;
  };
}

// 1. Công thức ước lượng T11 từ HP (R22/R410A)
// Đối với R22, áp suất ngưng tụ HP (psi) tương ứng với nhiệt độ bão hòa T11 (°C)
// Ví dụ: HP = 400 psi -> T11 khoảng 67°C. HP = 450 psi -> T11 khoảng 73°C.
// Ta dùng công thức xấp xỉ: T11 = (HP - 400) * 0.12 + 67
export function calculateT11(HP: number): number {
  if (HP <= 0) return 0;
  // Xấp xỉ thực tế cho môi chất lạnh áp suất cao (ví dụ R410A thông dụng hiện nay)
  // 400 psi tương ứng ~67-68°C. 450 psi ~73-74°C.
  const temp = (HP - 400) * 0.12 + 67;
  return Math.round(temp * 10) / 10;
}

export function getDerivedValues(sensors: SensorValues): DerivedValues {
  const T11 = calculateT11(sensors.HP);
  return {
    coolingDiff: Math.round((sensors.T1 - sensors.T2) * 10) / 10,
    superheat: Math.round((sensors.T4 - sensors.T3) * 10) / 10,
    subcooling: Math.round((sensors.T5 - sensors.T6) * 10) / 10,
    liquidDiff: Math.round((sensors.T7 - sensors.T8) * 10) / 10,
    condenserDiff: Math.round((sensors.T10 - sensors.T9) * 10) / 10,
    T11,
  };
}

export const AC_NOMINAL_RANGES = {
  coolingDiff: { min: 6, max: 8, unit: "°C", name: "Độ chênh nhiệt độ gió dàn lạnh (T1 - T2)" },
  lowPressure: { min: 120, max: 140, unit: "psi", name: "Áp suất bay hơi LP (PBP)" },
  highPressure: { min: 400, max: 450, unit: "psi", name: "Áp suất ngưng tụ HP (PHP)" },
  superheat: { min: 5, max: 8, unit: "°C", name: "Độ quá nhiệt (T4 - T3)" },
  subcooling: { min: 4, max: 7, unit: "°C", name: "Độ quá lạnh (T5 - T6)" },
  liquidDiff: { max: 2, unit: "°C", name: "Độ chênh nhiệt trên đường lạnh (T7 - T8)" },
  condenserDiff: { min: 6, max: 8, unit: "°C", name: "Độ chênh nhiệt độ gió dàn nóng (T10 - T9)" },
};

export const PAN_CASES: PanCase[] = [
  {
    id: "normal",
    name: "Hệ thống hoạt động bình thường",
    shortName: "Bình thường",
    description: "Hệ thống vận hành ổn định, hiệu suất lạnh đạt tối ưu. Các chỉ số áp suất và nhiệt độ đều nằm trong dải thiết kế tiêu chuẩn.",
    symptoms: [
      "Phòng đạt nhiệt độ cài đặt nhanh chóng",
      "Tiếng máy chạy êm, đều đặn",
      "Dàn lạnh thổi ra luồng gió mát lạnh sâu",
      "Dàn nóng thổi ra luồng gió nóng ấm rõ rệt"
    ],
    causes: ["Hệ thống được bảo dưỡng định kỳ và nạp ga đúng tiêu chuẩn."],
    solutions: ["Duy trì chế độ bảo dưỡng định kỳ 3-6 tháng/lần."],
    parameters: {
      T1: 28,
      T2: 21,    // T1 - T2 = 7°C (Bình thường 6-8)
      T3: 6,
      T4: 12,    // T4 - T3 = 6°C (Bình thường 5-8)
      T5: 50,
      T6: 45,    // T5 - T6 = 5°C (Bình thường 4-7)
      T7: 44,
      T8: 43.5,  // T7 - T8 = 0.5°C (Bình thường <= 2)
      T9: 33,
      T10: 40,   // T10 - T9 = 7°C (Bình thường 6-8)
      LP: 130,   // LP = 130 psi (Bình thường 120-140)
      HP: 420,   // HP = 420 psi (Bình thường 400-450) -> T11 khoảng 69.4°C (Xấp xỉ T5)
    },
    expectedRanges: {
      coolingDiff: "6 - 8 °C",
      lowPressure: "120 - 140 psi",
      highPressure: "400 - 450 psi",
      superheat: "5 - 8 °C",
      subcooling: "4 - 7 °C",
      liquidLineDiff: "≤ 2 °C",
      condenserDiff: "6 - 8 °C"
    }
  },
  {
    id: "expansion_valve_too_small",
    name: "Pan van tiết lưu quá bé",
    shortName: "Van tiết lưu hẹp",
    description: "Lưu lượng chất lạnh qua van tiết lưu bị hạn chế quá mức làm giảm lượng dịch lỏng cấp cho dàn bay hơi, dẫn đến hiệu suất làm lạnh kém và áp suất hút giảm sâu.",
    symptoms: [
      "Công suất lạnh giảm yếu rõ rệt (Kém lạnh)",
      "Độ chênh nhiệt gió dàn lạnh nhỏ (T1 - T2 < 6°C)",
      "Độ quá nhiệt dàn bay hơi rất cao do thiếu môi chất lạnh hóa hơi",
      "Áp suất bay hơi (LP) giảm sâu dưới 120 psi",
      "Đóng tuyết/sương ngay sau vị trí van tiết lưu đến đầu vào dàn lạnh"
    ],
    causes: [
      "Van tiết lưu bị kẹt cơ học một phần (kẹt đóng)",
      "Lựa chọn cỡ tiết lưu hoặc kim phun quá nhỏ so với công suất máy nén",
      "Van tiết lưu điện tử (EEV) bị lỗi điều khiển bước"
    ],
    solutions: [
      "Kiểm tra và vệ sinh lưới lọc đầu vào van tiết lưu",
      "Điều chỉnh vít tăng giảm độ quá nhiệt của van tiết lưu cơ (nếu có)",
      "Thay thế van tiết lưu đúng chủng loại và công suất thiết kế",
      "Kiểm tra cuộn coi phát xung điều khiển van tiết lưu điện tử"
    ],
    parameters: {
      T1: 28,
      T2: 23.5,  // T1 - T2 = 4.5°C (< 6: Kém lạnh)
      T3: 3,
      T4: 13,    // T4 - T3 = 10°C (> 8: Quá nhiệt cao)
      T5: 48,
      T6: 43,    // T5 - T6 = 5°C (BT: 4-7)
      T7: 42.5,
      T8: 42,    // T7 - T8 = 0.5°C (<= 2: Không tiết lưu sớm)
      T9: 33,
      T10: 38,   // T10 - T9 = 5°C
      LP: 90,    // LP < 120 psi (Áp suất bay hơi yếu)
      HP: 380,   // HP hơi thấp do lưu lượng tuần hoàn nhỏ
    },
    expectedRanges: {
      coolingDiff: "< 6 °C",
      lowPressure: "< 120 psi",
      highPressure: "< 400 psi (thường giảm nhẹ)",
      superheat: "> 8 °C",
      subcooling: "4 - 7 °C (Bình thường)",
      liquidLineDiff: "≤ 2 °C"
    }
  },
  {
    id: "early_expansion",
    name: "Pan tiết lưu sớm (Tắc nghẽn phin lọc)",
    shortName: "Tiết lưu sớm",
    description: "Sự cố xảy ra khi chất lạnh lỏng bị bóp nghẹt và bay hơi một phần ngay trên đường ống lỏng trước khi tới van tiết lưu, thường gặp nhất do nghẹt phin lọc sấy hạt hút ẩm hoặc móp méo ống dẫn.",
    symptoms: [
      "Công suất làm lạnh kém (T1 - T2 < 6°C)",
      "Nhiệt độ đo trước và sau phin lọc lệch nhau lớn (T7 - T8 > 2°C)",
      "Sờ phin lọc thấy mát lạnh hoặc thấy đọng sương/tuyết ngay tại phin lọc",
      "Áp suất hút (LP) giảm thấp giống như hẹp tiết lưu"
    ],
    causes: [
      "Phin lọc sấy bị tắc bẩn hoàn toàn hoặc một phần do cặn dầu, mạt kim loại",
      "Đường ống lỏng bị gập, móp, thắt nút cổ chai",
      "Hạt hút ẩm trong phin lọc bị vỡ, làm tắc nghẽn đường xả phin"
    ],
    solutions: [
      "Thay mới phin lọc sấy chất lạnh",
      "Cắt bỏ phần ống lỏng bị móp méo và hàn lại ống mới",
      "Hút chân không thật kỹ hệ thống trước khi nạp lại chất lạnh mới"
    ],
    parameters: {
      T1: 28,
      T2: 24,    // T1 - T2 = 4°C (< 6)
      T3: 2,
      T4: 12,    // T4 - T3 = 10°C (> 8: Quá nhiệt cao)
      T5: 46,
      T6: 41,    // T5 - T6 = 5°C
      T7: 41,
      T8: 36,    // T7 - T8 = 5°C (> 2: Tiết lưu sớm rõ rệt tại phin lọc!)
      T9: 33,
      T10: 37,
      LP: 85,    // LP < 120 psi
      HP: 360,
    },
    expectedRanges: {
      coolingDiff: "< 6 °C",
      lowPressure: "< 120 psi",
      highPressure: "< 400 psi",
      superheat: "> 8 °C",
      subcooling: "4 - 7 °C",
      liquidLineDiff: "> 2 °C (Chỉ số quyết định)"
    }
  },
  {
    id: "low_gas",
    name: "Pan thiếu gas (Rò rỉ môi chất lạnh)",
    shortName: "Thiếu gas",
    description: "Lượng chất lạnh trong hệ thống bị hao hụt dẫn đến cả áp suất cao áp lẫn thấp áp đều giảm. Dàn lạnh không đủ dịch để hóa hơi, độ quá nhiệt tăng cao trong khi độ quá lạnh giảm sâu.",
    symptoms: [
      "Hiệu quả làm lạnh kém (T1 - T2 < 6°C)",
      "Độ quá nhiệt cao (T4 - T3 > 8°C) do dịch lỏng bay hơi hết từ đầu dàn lạnh",
      "Độ quá lạnh thấp (T5 - T6 < 4°C) do không tích tụ đủ dịch lỏng tại dàn ngưng",
      "Áp suất bay hơi (LP) thấp dưới 120 psi, áp suất ngưng tụ (HP) cũng thấp dưới 400 psi",
      "Bám tuyết ở đầu ống nhỏ (ống lỏng) đi ra từ dàn nóng"
    ],
    causes: [
      "Hệ thống bị rò rỉ môi chất tại các đầu giắc co nối, mối hàn",
      "Thời gian sử dụng lâu ngày không được nạp bổ sung ga"
    ],
    solutions: [
      "Sử dụng bọt xà phòng hoặc máy dò ga chuyên dụng để tìm vị trí rò rỉ",
      "Xử lý triệt để điểm rò rỉ (hàn lại mối nối, siết lại giắc co)",
      "Hút chân không sâu toàn bộ hệ thống",
      "Nạp lại định lượng chất lạnh theo đúng thông số ghi trên nhãn máy"
    ],
    parameters: {
      T1: 28,
      T2: 24.5,  // T1 - T2 = 3.5°C (< 6)
      T3: 4,
      T4: 15,    // T4 - T3 = 11°C (> 8: Quá nhiệt rất cao)
      T5: 42,
      T6: 40,    // T5 - T6 = 2°C (< 4: Quá lạnh rất kém)
      T7: 39.5,
      T8: 39,    // T7 - T8 = 0.5°C
      T9: 33,
      T10: 36,
      LP: 80,    // LP < 120 psi
      HP: 310,   // HP giảm mạnh (< 400 psi)
    },
    expectedRanges: {
      coolingDiff: "< 6 °C",
      lowPressure: "< 120 psi",
      highPressure: "< 400 psi",
      superheat: "> 8 °C",
      subcooling: "< 4 °C (Chỉ số quyết định để phân biệt với hẹp tiết lưu)"
    }
  },
  {
    id: "evaporator_dirty",
    name: "Pan dàn bay hơi quá bé (Dàn lạnh bẩn / Quạt yếu)",
    shortName: "Dàn lạnh bẩn",
    description: "Sự trao đổi nhiệt tại dàn lạnh bị cản trở do bụi bẩn bám dầy hoặc quạt dàn lạnh chạy yếu. Môi chất lạnh không hấp thụ được nhiệt để hóa hơi hoàn toàn, độ quá nhiệt giảm cực thấp.",
    symptoms: [
      "Hiệu suất lạnh giảm, luồng gió thổi ra rất yếu hoặc có mùi hôi mốc",
      "Độ quá nhiệt cực thấp (T4 - T3 < 5°C) dẫn đến nguy cơ ngập dịch máy nén",
      "Áp suất hút (LP) giảm sâu do nhiệt độ dàn lạnh xuống quá thấp",
      "Sự chênh lệch nhiệt độ gió dàn lạnh (T1 - T2) có thể nhỏ hơn 6°C (nếu dàn bám bẩn dầy) hoặc nằm trong khoảng 6-10°C nhưng lưu lượng gió cực yếu (thiếu lưu lượng khí)"
    ],
    causes: [
      "Lưới lọc bụi dàn lạnh lâu ngày không vệ sinh bám dầy bụi bẩn",
      "Cánh quạt lồng sóc bám đầy bụi hoặc mô tơ quạt bị hỏng tụ, chạy lờ đờ",
      "Dàn lạnh bị bám màng sinh học bẩn phủ kín các cánh nhôm tản nhiệt"
    ],
    solutions: [
      "Vệ sinh tháo rửa lưới lọc bụi dàn lạnh",
      "Dùng vòi phun áp lực xịt rửa sạch sẽ các kẽ lá nhôm tản nhiệt dàn lạnh và cánh quạt lồng sóc",
      "Kiểm tra tụ khởi động của quạt dàn lạnh, thay thế nếu bị suy hao dung lượng"
    ],
    parameters: {
      T1: 28,
      T2: 23,    // T1 - T2 = 5°C (< 6: Kém lạnh)
      T3: 1,
      T4: 4,     // T4 - T3 = 3°C (< 5: Độ quá nhiệt cực thấp!)
      T5: 46,
      T6: 41,    // T5 - T6 = 5°C
      T7: 40.5,
      T8: 40,
      T9: 33,
      T10: 37,
      LP: 95,    // LP < 120 psi do trao đổi nhiệt kém làm gas lạnh không hóa hơi được
      HP: 370,
    },
    expectedRanges: {
      coolingDiff: "< 6 °C (nếu bám bẩn dầy) hoặc 6-10 °C nhưng quạt yếu",
      lowPressure: "< 120 psi",
      highPressure: "< 400 psi",
      superheat: "< 5 °C (Chỉ số quyết định)",
      subcooling: "4 - 7 °C"
    }
  },
  {
    id: "compressor_weak",
    name: "Pan máy nén quá bé (Bơm máy nén yếu / Luồn hơi)",
    shortName: "Máy nén yếu",
    description: "Hiệu suất nén của block máy nén bị suy giảm nghiêm trọng (thường gọi là luồn hơi, hỏng lá van nén). Máy nén không thể tạo ra độ chênh áp cao giữa đường hút và đường đẩy.",
    symptoms: [
      "Máy hầu như không lạnh dù block vẫn chạy bình thường (T1 - T2 < 6°C)",
      "Đường hút có áp suất rất cao (LP > 140 psi) do không hút được tốt",
      "Đường đẩy có áp suất rất thấp (HP < 400 psi) do không nén đẩy được tốt",
      "Dòng điện làm việc của máy nén giảm thấp hơn nhiều so với dòng định mức"
    ],
    causes: [
      "Lá van đẩy hoặc lá van hút của xi lanh máy nén bị hở, cong vênh, sứt mẻ",
      "Xéc măng bị mòn dơ, xước lòng xi lanh làm tổn hao áp suất nén",
      "Cuộn dây động cơ máy nén bị om nóng, giảm lực từ"
    ],
    solutions: [
      "Kiểm tra áp suất tĩnh và áp suất động của block",
      "Thay thế block máy nén mới đúng công suất nếu kiểm tra thấy hiệu suất bơm yếu (luồn hơi)",
      "Kiểm tra dầu bôi trơn máy nén xem có bị cháy đen hay lẫn mạt sắt không"
    ],
    parameters: {
      T1: 28,
      T2: 26,    // T1 - T2 = 2°C (Hầu như không làm lạnh)
      T3: 18,
      T4: 21,    // T4 - T3 = 3°C
      T5: 41,
      T6: 38,    // T5 - T6 = 3°C
      T7: 37.5,
      T8: 37,
      T9: 33,
      T10: 35,
      LP: 155,   // LP > 140 psi (Áp suất hút cực cao)
      HP: 310,   // HP < 400 psi (Áp suất nén cực thấp)
    },
    expectedRanges: {
      coolingDiff: "< 6 °C (Rất nhỏ)",
      lowPressure: "> 140 psi (Tăng bất thường)",
      highPressure: "< 400 psi (Giảm bất thường)",
      superheat: "< 5 °C",
      subcooling: "< 4 °C"
    }
  },
  {
    id: "non_condensable_gas",
    name: "Pan có khí không ngưng tụ (Lẫn không khí / ẩm)",
    shortName: "Lẫn khí không ngưng",
    description: "Hệ thống lạnh bị lẫn không khí hoặc các chất khí không hóa lỏng được ở điều kiện làm việc của dàn ngưng tụ. Khí không ngưng chiếm không gian trao đổi nhiệt ở dàn nóng làm áp suất đẩy tăng vọt.",
    symptoms: [
      "Khả năng làm lạnh kém đi kèm tiếng ồn lạ tại máy nén",
      "Cả hai áp suất thấp áp (LP > 140 psi) và cao áp (HP > 450 psi) đều tăng rất cao",
      "Nhiệt độ bão hòa ngưng tụ suy ra từ cao áp (T11) lớn hơn nhiều so với nhiệt độ thực tế đo tại ống ra dàn ngưng T5 (T11 > T5)",
      "Độ quá lạnh tăng cao do áp suất đẩy bị đẩy lên ảo bởi áp suất riêng phần của không khí"
    ],
    causes: [
      "Hút chân không không kỹ hoặc bỏ qua bước hút chân không khi lắp đặt, sửa chữa",
      "Rò rỉ ở đường ống phía thấp áp (dưới áp suất khí quyển) hút không khí vào trong",
      "Nạp môi chất lạnh bị lẫn tạp chất khí từ bình chứa kém chất lượng"
    ],
    solutions: [
      "Thu hồi toàn bộ chất lạnh trong hệ thống",
      "Thay phin lọc sấy mới để hấp thụ triệt để lượng ẩm ẩm phát sinh",
      "Tiến hành hút chân không sâu bằng bơm hút chuyên dụng đạt độ chân không dưới 500 microns",
      "Nạp chất lạnh mới tinh khiết theo đúng khối lượng định mức"
    ],
    parameters: {
      T1: 28,
      T2: 23.5,  // T1 - T2 = 4.5°C (< 6)
      T3: 8,
      T4: 15,    // T4 - T3 = 7°C
      T5: 52,    // T5 thực tế là 52°C
      T6: 42,    // T5 - T6 = 10°C (> 7: Độ quá lạnh tăng cao)
      T7: 41.5,
      T8: 41,
      T9: 33,
      T10: 42,
      LP: 150,   // LP > 140 psi
      HP: 480,   // HP > 450 psi -> Suy ra T11 xấp xỉ 76.6°C. T11 (76.6) > T5 (52) rõ rệt!
    },
    expectedRanges: {
      coolingDiff: "< 6 °C",
      lowPressure: "> 140 psi",
      highPressure: "> 450 psi (Cực kỳ cao)",
      superheat: "5 - 8 °C (Bình thường)",
      subcooling: "> 7 °C",
      t11_t5: "T11 > T5 rõ rệt (Chỉ số quyết định để phân biệt với thừa gas)"
    }
  },
  {
    id: "overcharged_gas",
    name: "Pan thừa gas (Nạp quá định lượng)",
    shortName: "Thừa gas",
    description: "Lượng chất lạnh nạp vào hệ thống vượt quá định lượng cho phép. Gas lạnh lỏng dâng đầy lên chiếm không gian trao đổi nhiệt của dàn nóng, làm tăng áp suất ngưng tụ và áp suất bay hơi.",
    symptoms: [
      "Công suất lạnh giảm (T1 - T2 < 6°C) do nhiệt độ bay hơi tăng cao lên",
      "Áp suất hút LP (> 140 psi) và áp suất đẩy HP (> 450 psi) đều tăng cao",
      "Nhiệt độ bão hòa ngưng tụ suy từ HP xấp xỉ bằng nhiệt độ lỏng dàn ngưng T5 (T11 ≈ T5)",
      "Dòng điện làm việc của block tăng rất cao vượt dòng định mức, block chạy rất nóng và dễ bị ngắt quá tải rơle nhiệt"
    ],
    causes: [
      "Thợ kỹ thuật nạp ga tự do bằng cách nhìn đồng hồ áp suất mà không cân trọng lượng",
      "Nạp ga trong điều kiện thời tiết mát trời dẫn đến thừa ga khi trời nóng"
    ],
    solutions: [
      "Xả bớt chất lạnh từ từ ra ngoài đường dịch (hoặc thu hồi lại) cho đến khi áp suất hút, áp suất đẩy và dòng điện máy nén trở lại dải tiêu chuẩn",
      "Tốt nhất là xả hết, hút chân không và dùng cân định lượng nạp lại chuẩn xác theo đúng nhãn mác kỹ thuật"
    ],
    parameters: {
      T1: 28,
      T2: 23,    // T1 - T2 = 5°C (< 6)
      T3: 11,
      T4: 18,    // T4 - T3 = 7°C
      T5: 75,    // T5 tăng cao đạt 75°C do quá nóng và dâng lỏng ngưng tụ
      T6: 64,    // T5 - T6 = 11°C (> 7: Độ quá lạnh lớn)
      T7: 63,
      T8: 62.5,
      T9: 33,
      T10: 44,
      LP: 150,   // LP > 140 psi
      HP: 470,   // HP > 450 psi -> T11 suy ra khoảng 75.4°C. T11 (75.4) ≈ T5 (75) rất sát nhau!
    },
    expectedRanges: {
      coolingDiff: "< 6 °C",
      lowPressure: "> 140 psi",
      highPressure: "> 450 psi",
      superheat: "5 - 8 °C",
      subcooling: "> 7 °C",
      t11_t5: "T11 ≈ T5 (Chỉ số quyết định để phân biệt với lẫn khí không ngưng)"
    }
  },
  {
    id: "condenser_dirty",
    name: "Pan dàn ngưng tụ quá bé (Dàn nóng bẩn / Quạt nóng yếu)",
    shortName: "Dàn nóng bẩn",
    description: "Dàn ngưng tụ không giải được nhiệt tốt ra môi trường bên ngoài do lá tản nhiệt bị bám đầy bụi đất, dầu mỡ hoặc quạt dàn nóng quay chậm. Nhiệt độ và áp suất ngưng tụ tăng rất cao.",
    symptoms: [
      "Máy kém lạnh hoặc ban đầu lạnh sau đó block tự ngắt do quá nhiệt",
      "Áp suất cao áp HP tăng vọt (> 450 psi), áp suất thấp áp LP cũng tăng (> 140 psi) do lượng nhiệt lưu lại chất lạnh lớn",
      "Nhiệt độ gió ra dàn nóng (T10) và gió vào dàn nóng (T9) chênh lệch nhỏ (T10 - T9 < 6°C do không thổi được nhiệt ra ngoài) hoặc lưu lượng gió yếu",
      "Độ quá lạnh thực tế (T5 - T6) rất nhỏ (< 4°C) vì chất lạnh không thể ngưng tụ nguội bớt"
    ],
    causes: [
      "Dàn nóng đặt ngoài trời lâu ngày không vệ sinh bám đầy cát bụi, mạng nhện, lá cây",
      "Quạt dàn nóng bị hỏng tụ khởi động quay lờ đờ, bị ngược chiều hoặc cánh quạt bị gãy hỏng"
    ],
    solutions: [
      "Sử dụng bơm tăng áp xịt rửa mạnh mẽ cánh tản nhiệt dàn nóng từ trong ra ngoài (tránh làm móp méo lá nhôm)",
      "Kiểm tra mô tơ quạt cục nóng, thay thế tụ quạt nóng hoặc cánh quạt nếu bị hỏng",
      "Bố trí vị trí đặt cục nóng thông thoáng, tránh phả trực tiếp vào tường đối diện quá gần"
    ],
    parameters: {
      T1: 28,
      T2: 23.5,  // T1 - T2 = 4.5°C (< 6)
      T3: 12,
      T4: 19,    // T4 - T3 = 7°C
      T5: 68,
      T6: 66,    // T5 - T6 = 2°C (< 4: Độ quá lạnh cực kém do không tản được nhiệt!)
      T7: 65,
      T8: 64.5,
      T9: 33,
      T10: 38,   // T10 - T9 = 5°C (< 6: Dàn nóng bẩn giải nhiệt kém)
      LP: 145,   // LP > 140 psi
      HP: 460,   // HP > 450 psi
    },
    expectedRanges: {
      coolingDiff: "< 6 °C",
      lowPressure: "> 140 psi",
      highPressure: "> 450 psi",
      superheat: "5 - 8 °C",
      subcooling: "< 4 °C (Chỉ số quyết định)",
      condenserDiff: "< 6 °C"
    }
  }
];

export interface TheorySection {
  title: string;
  category: string;
  content: string;
}

export const THEORY_HANDBOOK: TheorySection[] = [
  {
    category: "Cơ bản",
    title: "1. Công suất lạnh & Chênh lệch nhiệt độ dàn lạnh (T1 - T2)",
    content: "Hiệu số chênh lệch giữa nhiệt độ gió vào dàn lạnh (T1) và nhiệt độ gió ra dàn lạnh (T2) là chỉ số phản ánh trực tiếp khả năng hấp thụ nhiệt của chất lạnh tại dàn lạnh.\n\n- **Dải tiêu chuẩn:** Chênh lệch nhiệt độ nằm trong khoảng **6 - 8 °C** là hệ thống đạt hiệu suất trao đổi tốt.\n- **Khi hiệu số < 6 °C:** Máy hoạt động kém lạnh (hiệu suất giảm). Có thể do lưu lượng tuần hoàn của chất lạnh giảm (thiếu ga, hẹp tiết lưu), máy nén yếu bơm, hoặc chất lạnh không hóa hơi tốt do dàn lạnh bám dầy bụi bẩn.\n- **Lưu ý thực tế:** Trong các buổi đo kiểm, sinh viên cần áp sát đầu dò nhiệt độ của đồng hồ đo vào chính xác vị trí cửa hút gió (T1) và miệng thổi gió lạnh ra (T2) để kết quả chính xác nhất."
  },
  {
    category: "Cao cấp",
    title: "2. Độ quá nhiệt - Superheat (T4 - T3)",
    content: "Độ quá nhiệt là hiệu số giữa nhiệt độ ống hơi ra khỏi dàn lạnh (T4) và nhiệt độ ống lỏng đi vào dàn lạnh (T3). Chỉ số này thể hiện mức độ bay hơi hoàn toàn của chất lạnh lỏng bên trong dàn lạnh.\n\n- **Dải tiêu chuẩn:** Giá trị tối ưu từ **5 - 8 °C**.\n- **Ý nghĩa kỹ thuật:** Đảm bảo 100% chất lạnh đã biến đổi hoàn toàn thành hơi siêu nhiệt trước khi đi về máy nén, ngăn ngừa triệt để hiện tượng ngập dịch lỏng (lỏng lọt về máy nén gây phá hủy tay quay, lá van xupap).\n- **Khi độ quá nhiệt > 8 °C (Quá nhiệt cao):** Tức là hơi ra dàn lạnh rất nóng. Nguyên nhân là dàn bay hơi bị đói dịch lỏng (thiếu ga hoặc van tiết lưu mở quá nhỏ).\n- **Khi độ quá nhiệt < 5 °C (Quá nhiệt thấp):** Dịch lỏng không bay hơi hết, đi sát về máy nén. Nguyên nhân là dàn bay hơi bám bụi bẩn không nhận được nhiệt tản từ không khí hoặc quạt dàn lạnh hỏng."
  },
  {
    category: "Cao cấp",
    title: "3. Độ quá lạnh - Subcooling (T5 - T6)",
    content: "Độ quá lạnh là hiệu số giữa nhiệt độ chất lạnh lỏng ngưng tụ ở dàn nóng (T5) và nhiệt độ chất lạnh lỏng tại đầu ra dàn ngưng tụ trước khi đi vào van tiết lưu (T6).\n\n- **Dải tiêu chuẩn:** Giá trị từ **4 - 7 °C**.\n- **Ý nghĩa kỹ thuật:** Đảm bảo chất lạnh lỏng ngưng tụ hoàn toàn thành 100% pha lỏng trước khi vào tiết lưu. Nếu xuất hiện bọt khí (pha hơi lẫn lộn) trong ống lỏng, năng suất của van tiết lưu sẽ bị tụt giảm nghiêm trọng.\n- **Khi độ quá lạnh < 4 °C (Quá lạnh kém):** Nhiệt độ lỏng ngưng tụ không nguội bớt được. Gặp khi dàn nóng bẩn không tản nhiệt được, quạt dàn nóng yếu hoặc hệ thống đang bị thiếu ga lạnh.\n- **Khi độ quá lạnh > 7 °C (Quá lạnh cao):** Chất lạnh lỏng đọng dâng cao trong dàn ngưng và nguội đi rất nhiều. Gặp khi hệ thống bị nạp thừa ga hoặc lẫn không khí bóp nghẹt diện tích ngưng tụ."
  },
  {
    category: "Mẹo Đo Kiểm",
    title: "4. Độ chênh nhiệt đường lạnh trước sau phin lọc (T7 - T8)",
    content: "Đầu dò T7 và T8 được kẹp cố định ở hai đầu của phin lọc sấy chất lỏng đặt trên đường ống đi từ cục nóng tới cục lạnh.\n\n- **Dải tiêu chuẩn:** Hệ thống bình thường thì **T7 - T8 ≤ 2 °C** (gần như không chênh lệch nhiệt độ).\n- **Cơ chế sự cố (Tiết lưu sớm):** Phin lọc sấy có tác dụng giữ lại hơi ẩm và bụi cặn. Khi phin bị tắc nghẽn một phần, nó vô tình tạo ra một điểm bóp nghẹt dòng chảy (giống như một van tiết lưu nhỏ thứ cấp). Ga lạnh áp suất cao bị bóp nghẹt qua điểm tắc sẽ bay hơi sớm ngay tại ống lỏng làm nhiệt độ tụt sâu giật cục.\n- **Chẩn đoán nhanh:** Nếu đo thấy **T7 - T8 > 2 °C** (T8 giảm sâu so với T7, phin lọc mát lạnh hoặc bám tuyết trắng), chắc chắn phin lọc đã bị tắc nghẽn gây hiện tượng tiết lưu sớm. Phải thay phin lọc ngay lập tức."
  },
  {
    category: "Mẹo Đo Kiểm",
    title: "5. Nhiệt độ bão hòa ngưng tụ T11 và Thử nghiệm Khí không ngưng",
    content: "Khí không ngưng tụ (chủ yếu là không khí lẫn nitơ, hơi ẩm) bị lọt vào hệ thống do quy trình hút chân không không đạt chuẩn.\n\n- **Cách xác định:** Dựa vào áp suất ngưng tụ HP thực tế đo tại đầu đẩy máy nén, ta đối chiếu tra bảng nhiệt độ bão hòa tương ứng để tìm nhiệt độ bão hòa ngưng tụ lý thuyết, ký hiệu là **T11**.\n- **Thử nghiệm đối sánh:** So sánh **T11** với nhiệt độ thực tế đo ở ống ra dàn ngưng tụ **T5**:\n  - Nếu **T11 > T5 rõ rệt:** Chắc chắn trong hệ thống có lẫn khí không ngưng (vì áp suất đẩy bị tăng ảo bởi áp suất riêng phần của không khí).\n  - Nếu **T11 ≈ T5:** Áp suất và nhiệt độ tỷ lệ thuận đồng hành, hệ thống chỉ bị thừa ga (quá định lượng nạp) chứ không bị lẫn không khí."
  }
];
