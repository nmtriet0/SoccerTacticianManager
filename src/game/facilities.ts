import { calculateMarketValue, calculateWeeklyWage, positionToGroup } from './data';
import {
  Club,
  ClubFacilities,
  DivisionLevel,
  FacilityId,
  Player,
  PlayerAttributes,
  SpecificPosition,
} from './types';

export const MAX_FACILITY_LEVEL = 20;
export const MAX_SQUAD_SIZE = 28;
export const YOUTH_INTAKE_COOLDOWN = 4; // rounds
export const SCOUT_DISCOVERY_COOLDOWN = 4; // rounds

export interface FacilityDefinition {
  id: FacilityId;
  name: string;
  shortName: string;
  category: 'Tài chính' | 'Chuyên môn' | 'Tuyển mộ & Quản trị';
  description: string;
  levelTitles: string[]; // 20 level titles (index 0..19)
  upgradeCosts: number[]; // 19 upgrade costs: lvl 1->2 .. 19->20 (€M)
  getEffectSummary: (level: number) => string;
  getMetrics: (level: number) => { label: string; value: string }[];
}

export const FACILITY_ORDER: FacilityId[] = [
  'stadium',
  'youth_academy',
  'medical_center',
  'training_ground',
  'scouting_network',
  'commercial_hub',
  'negotiation_office',
];

function buildTierTitles(tiers: [string, string, string, string, string]): string[] {
  const numerals = ['I', 'II', 'III', 'IV'];
  const out: string[] = [];
  for (const tier of tiers) {
    for (const num of numerals) {
      out.push(`${tier} ${num}`);
    }
  }
  return out;
}

function buildUpgradeCosts(baseCost: number, growthFactor: number): number[] {
  const costs: number[] = [];
  for (let lvl = 1; lvl < MAX_FACILITY_LEVEL; lvl++) {
    // Affordable for Div 3 at lvl 1..4 (€1.2M..€4M), scaling steadily up to €32M..€44M at lvl 19->20
    const raw = baseCost * Math.pow(lvl, 1.38) * growthFactor;
    costs.push(Math.max(0.8, Math.round(raw * 10) / 10));
  }
  return costs;
}

// 20-level progressive arrays (index 0 = Level 1, index 19 = Level 20)
export const STADIUM_CAPACITIES: number[] = Array.from(
  { length: MAX_FACILITY_LEVEL },
  (_, i) => 4000 + i * 4000 // 4,000 -> 80,000
);
export const STADIUM_GATE_REVENUE: number[] = Array.from(
  { length: MAX_FACILITY_LEVEL },
  (_, i) => Math.round((0.3 + i * 0.3) * 10) / 10 // €0.3M -> €6.0M per home match
);
export const STADIUM_HOME_ADVANTAGE: number[] = Array.from(
  { length: MAX_FACILITY_LEVEL },
  (_, i) => Math.round((0.8 + i * 0.3) * 10) / 10 // +0.8 -> +6.5
);

export const COMMERCIAL_ROUND_INCOME: number[] = Array.from(
  { length: MAX_FACILITY_LEVEL },
  (_, i) => Math.round((0.2 + i * 0.2) * 10) / 10 // €0.2M -> €4.0M per round
);
export const MEDICAL_RECOVERY_PLAYED: number[] = Array.from(
  { length: MAX_FACILITY_LEVEL },
  (_, i) => Math.round(12 + (i * 23) / (MAX_FACILITY_LEVEL - 1)) // +12% -> +35%
);
export const MEDICAL_RECOVERY_RESTED: number[] = Array.from(
  { length: MAX_FACILITY_LEVEL },
  (_, i) => Math.round(18 + (i * 27) / (MAX_FACILITY_LEVEL - 1)) // +18% -> +45%
);
export const MEDICAL_DRAIN_MULTIPLIER: number[] = Array.from(
  { length: MAX_FACILITY_LEVEL },
  (_, i) => Math.round((1.0 - (i * 0.28) / (MAX_FACILITY_LEVEL - 1)) * 100) / 100 // 1.00 -> 0.72
);

export const TRAINING_GROWTH_INTERVAL: number[] = Array.from(
  { length: MAX_FACILITY_LEVEL },
  (_, i) => {
    const lvl = i + 1;
    if (lvl <= 3) return 18;
    if (lvl <= 7) return 15;
    if (lvl <= 11) return 12;
    if (lvl <= 15) return 10;
    if (lvl <= 18) return 9;
    return 7;
  }
);
export const TRAINING_MAX_GROWTH_AGE: number[] = Array.from(
  { length: MAX_FACILITY_LEVEL },
  (_, i) => Math.min(27, 21 + Math.floor(i / 3.1)) // 21 -> 27
);
export const TRAINING_COHESION_BONUS: number[] = Array.from(
  { length: MAX_FACILITY_LEVEL },
  (_, i) => Math.round((i * 12) / (MAX_FACILITY_LEVEL - 1)) // +0% -> +12%
);

export const NEGOTIATION_FEE_DISCOUNT: number[] = Array.from(
  { length: MAX_FACILITY_LEVEL },
  (_, i) => Math.round(((i * 0.24) / (MAX_FACILITY_LEVEL - 1)) * 1000) / 1000 // 0% -> 24%
);
export const NEGOTIATION_WAGE_DISCOUNT: number[] = Array.from(
  { length: MAX_FACILITY_LEVEL },
  (_, i) => Math.round(((i * 0.20) / (MAX_FACILITY_LEVEL - 1)) * 1000) / 1000 // 0% -> 20%
);
export const NEGOTIATION_EXTRA_ROUNDS: number[] = Array.from(
  { length: MAX_FACILITY_LEVEL },
  (_, i) => Math.floor((i + 1) / 5) // 0 (1-4), 1 (5-9), 2 (10-14), 3 (15-19), 4 (20)
);

function clampLevel(lvl: number | undefined): number {
  if (!lvl || Number.isNaN(lvl)) return 1;
  return Math.max(1, Math.min(MAX_FACILITY_LEVEL, Math.round(lvl)));
}

function getYouthRangeForLevel(level: number): { minOvr: number; maxOvr: number } {
  const l = clampLevel(level);
  const minOvr = Math.min(76, 55 + l); // Lvl 1: 56, Lvl 10: 65, Lvl 20: 75
  const maxOvr = Math.min(82, minOvr + 4);
  return { minOvr, maxOvr };
}

function getScoutRangeForLevel(level: number): { minOvr: number; maxOvr: number } {
  const l = clampLevel(level);
  const minOvr = Math.min(82, 59 + Math.round(l * 1.15)); // Lvl 1: 60, Lvl 10: 71, Lvl 20: 82
  const maxOvr = Math.min(86, minOvr + 4);
  return { minOvr, maxOvr };
}

export const FACILITIES_CONFIG: Record<FacilityId, FacilityDefinition> = {
  stadium: {
    id: 'stadium',
    name: 'Sân Vận Động (SVĐ)',
    shortName: 'SVĐ',
    category: 'Tài chính',
    description:
      'Mở rộng khán đài và cơ sở đón khán giả giúp tăng mạnh doanh thu bán vé sân nhà và tạo áp lực cổ vũ trong mỗi trận đấu.',
    levelTitles: buildTierTitles([
      'Sân địa phương',
      'Khán đài khu vực',
      'Đấu trường quốc gia',
      'Chảo lửa châu lục',
      'Siêu SVĐ huyền thoại',
    ]),
    upgradeCosts: buildUpgradeCosts(1.6, 0.45),
    getEffectSummary: (level) => {
      const i = clampLevel(level) - 1;
      return `Sức chứa ${STADIUM_CAPACITIES[i].toLocaleString('vi-VN')} chỗ · Thu vé €${STADIUM_GATE_REVENUE[i].toFixed(1)}M/trận sân nhà · Lợi thế sân nhà +${STADIUM_HOME_ADVANTAGE[i].toFixed(1)}`;
    },
    getMetrics: (level) => {
      const i = clampLevel(level) - 1;
      return [
        { label: 'Sức chứa', value: `${STADIUM_CAPACITIES[i].toLocaleString('vi-VN')} chỗ` },
        { label: 'Vé sân nhà', value: `€${STADIUM_GATE_REVENUE[i].toFixed(1)}M / trận` },
        { label: 'Lợi thế sân nhà', value: `+${STADIUM_HOME_ADVANTAGE[i].toFixed(1)} điểm` },
      ];
    },
  },
  youth_academy: {
    id: 'youth_academy',
    name: 'Lò Đào Tạo Trẻ',
    shortName: 'Lò Trẻ',
    category: 'Chuyên môn',
    description:
      'Tuyển chọn và đào tạo cầu thủ U18–U19 bản địa chất lượng cao để đôn thẳng lên đội một hoàn toàn miễn phí.',
    levelTitles: buildTierTitles([
      'Lớp năng khiếu cơ bản',
      'Học viện bóng đá tỉnh',
      'Trung tâm đào tạo quốc gia',
      'Học viện tinh hoa châu lục',
      'Lò đào tạo siêu sao thế giới',
    ]),
    upgradeCosts: buildUpgradeCosts(1.4, 0.42),
    getEffectSummary: (level) => {
      const { minOvr, maxOvr } = getYouthRangeForLevel(level);
      return `Cầu thủ U18–U19 đôn lên đạt OVR ${minOvr}–${maxOvr} · Chu kỳ mỗi ${YOUTH_INTAKE_COOLDOWN} vòng`;
    },
    getMetrics: (level) => {
      const { minOvr, maxOvr } = getYouthRangeForLevel(level);
      return [
        { label: 'OVR tốt nghiệp', value: `${minOvr}–${maxOvr}` },
        { label: 'Độ tuổi đầu ra', value: '18–19 tuổi' },
        { label: 'Chu kỳ đôn quân', value: `Mỗi ${YOUTH_INTAKE_COOLDOWN} vòng` },
      ];
    },
  },
  medical_center: {
    id: 'medical_center',
    name: 'Trung Tâm Y Tế',
    shortName: 'Y Tế',
    category: 'Chuyên môn',
    description:
      'Nâng cấp vật lý trị liệu, phục hồi cơ bắp và khoa học thể thao giúp cầu thủ hồi thể lực nhanh và bền bỉ hơn khi thi đấu.',
    levelTitles: buildTierTitles([
      'Phòng y tế cơ bản',
      'Trạm hồi phục thể thao',
      'Trung tâm y học hiện đại',
      'Viện phục hồi chuyên sâu',
      'Phòng lab y sinh đỉnh cao',
    ]),
    upgradeCosts: buildUpgradeCosts(1.2, 0.4),
    getEffectSummary: (level) => {
      const i = clampLevel(level) - 1;
      const drainSave = Math.round((1 - MEDICAL_DRAIN_MULTIPLIER[i]) * 100);
      return `Hồi +${MEDICAL_RECOVERY_PLAYED[i]}% thể lực sau trận · Giảm ${drainSave}% hao mòn thể lực trên sân`;
    },
    getMetrics: (level) => {
      const i = clampLevel(level) - 1;
      const drainSave = Math.round((1 - MEDICAL_DRAIN_MULTIPLIER[i]) * 100);
      return [
        { label: 'Hồi lực (đá chính)', value: `+${MEDICAL_RECOVERY_PLAYED[i]}% / vòng` },
        { label: 'Hồi lực (dự bị)', value: `+${MEDICAL_RECOVERY_RESTED[i]}% / vòng` },
        { label: 'Giảm hao thể lực', value: `-${drainSave}%` },
      ];
    },
  },
  training_ground: {
    id: 'training_ground',
    name: 'Sân Tập',
    shortName: 'Sân Tập',
    category: 'Chuyên môn',
    description:
      'Cơ sở tập luyện chiến thuật, phòng gym và phân tích video giúp cầu thủ trẻ tiến bộ nhanh và toàn đội gắn kết hơn.',
    levelTitles: buildTierTitles([
      'Sân tập cỏ tự nhiên',
      'Khu phức hợp sân tập',
      'Trung tâm huấn luyện quốc gia',
      'Tổ hợp hiệu suất châu lục',
      'Đại bản doanh công nghệ đỉnh cao',
    ]),
    upgradeCosts: buildUpgradeCosts(1.4, 0.42),
    getEffectSummary: (level) => {
      const i = clampLevel(level) - 1;
      return `Tăng chỉ số cầu thủ trẻ mỗi ${TRAINING_GROWTH_INTERVAL[i]} vòng · Cộng +${TRAINING_COHESION_BONUS[i]}% độ ăn ý chiến thuật`;
    },
    getMetrics: (level) => {
      const i = clampLevel(level) - 1;
      return [
        { label: 'Tốc độ phát triển', value: `Mỗi ${TRAINING_GROWTH_INTERVAL[i]} vòng` },
        { label: 'Độ tuổi hưởng lợi', value: `≤ ${TRAINING_MAX_GROWTH_AGE[i]} tuổi` },
        { label: 'Gắn kết chiến thuật', value: `+${TRAINING_COHESION_BONUS[i]}%` },
      ];
    },
  },
  scouting_network: {
    id: 'scouting_network',
    name: 'Trung Tâm Tuyển Trạch',
    shortName: 'Tuyển Trạch',
    category: 'Tuyển mộ & Quản trị',
    description:
      'Mở rộng mạng lưới tuyển trạch viên săn tìm ngọc thô trên toàn cầu và tiết lộ mức giá sàn chính xác của đối thủ.',
    levelTitles: buildTierTitles([
      'Tuyển trạch địa phương',
      'Mạng lưới nội địa',
      'Tuyển trạch Đông Nam Á',
      'Mạng lưới liên lục địa',
      'Trung tâm dữ liệu toàn cầu',
    ]),
    upgradeCosts: buildUpgradeCosts(1.2, 0.4),
    getEffectSummary: (level) => {
      const l = clampLevel(level);
      const { minOvr, maxOvr } = getScoutRangeForLevel(l);
      const insight = l >= 3 ? 'Tiết lộ giá sàn CLB bán' : 'Mở khóa giá sàn từ Cấp 3';
      return `${insight} · Săn tìm ngọc thô OVR ${minOvr}–${maxOvr}`;
    },
    getMetrics: (level) => {
      const l = clampLevel(level);
      const { minOvr, maxOvr } = getScoutRangeForLevel(l);
      return [
        { label: 'Phân tích giá sàn', value: l >= 3 ? 'Đã mở khóa' : 'Mở từ Cấp 3' },
        { label: 'Ngọc thô phát hiện', value: `OVR ${minOvr}–${maxOvr}` },
        { label: 'Chu kỳ báo cáo', value: `Mỗi ${SCOUT_DISCOVERY_COOLDOWN} vòng` },
      ];
    },
  },
  commercial_hub: {
    id: 'commercial_hub',
    name: 'Khu Thương Mại & Tài Trợ',
    shortName: 'Thương Mại',
    category: 'Tài chính',
    description:
      'Cửa hàng áo đấu, khu giải trí người hâm mộ và hợp đồng tài trợ giúp tạo dòng tiền ổn định sau mỗi vòng đấu.',
    levelTitles: buildTierTitles([
      'Quầy lưu niệm sân bóng',
      'Đối tác thương hiệu địa phương',
      'Tài trợ thương hiệu quốc gia',
      'Tập đoàn tài trợ châu lục',
      'Đế chế thương mại toàn cầu',
    ]),
    upgradeCosts: buildUpgradeCosts(1.5, 0.44),
    getEffectSummary: (level) => {
      const l = clampLevel(level);
      const i = l - 1;
      const seasonBonus = Math.round(l * 1.5 * 10) / 10;
      return `Thu tài trợ cố định +€${COMMERCIAL_ROUND_INCOME[i].toFixed(1)}M mỗi vòng · Thưởng đầu mùa +€${seasonBonus.toFixed(1)}M`;
    },
    getMetrics: (level) => {
      const l = clampLevel(level);
      const i = l - 1;
      const seasonBonus = Math.round(l * 1.5 * 10) / 10;
      return [
        { label: 'Tài trợ mỗi vòng', value: `+€${COMMERCIAL_ROUND_INCOME[i].toFixed(1)}M` },
        { label: 'Thưởng đầu mùa', value: `+€${seasonBonus.toFixed(1)}M` },
        { label: 'Uy tín thương hiệu', value: `+${i} uy tín` },
      ];
    },
  },
  negotiation_office: {
    id: 'negotiation_office',
    name: 'Văn Phòng Đàm Phán / BLĐ',
    shortName: 'Đàm Phán',
    category: 'Tuyển mộ & Quản trị',
    description:
      'Đội ngũ giám đốc thể thao và pháp lý chuyên nghiệp giúp ép giá mua cầu thủ, giảm quỹ lương và ổn định niềm tin BLĐ.',
    levelTitles: buildTierTitles([
      'Phòng hành chính nhỏ',
      'Ban điều hành chuyên trách',
      'Giám đốc thể thao quốc gia',
      'Hội đồng chiến lược tinh nhuệ',
      'Bộ sậu đàm phán huyền thoại',
    ]),
    upgradeCosts: buildUpgradeCosts(1.3, 0.41),
    getEffectSummary: (level) => {
      const i = clampLevel(level) - 1;
      return `Giảm ${Math.round(NEGOTIATION_FEE_DISCOUNT[i] * 100)}% giá hỏi mua · Giảm ${Math.round(NEGOTIATION_WAGE_DISCOUNT[i] * 100)}% lương đòi hỏi · +${NEGOTIATION_EXTRA_ROUNDS[i]} lượt đàm phán`;
    },
    getMetrics: (level) => {
      const i = clampLevel(level) - 1;
      return [
        { label: 'Ép giá chuyển nhượng', value: `-${Math.round(NEGOTIATION_FEE_DISCOUNT[i] * 100)}%` },
        { label: 'Giảm yêu cầu lương', value: `-${Math.round(NEGOTIATION_WAGE_DISCOUNT[i] * 100)}%` },
        { label: 'Thêm lượt đàm phán', value: `+${NEGOTIATION_EXTRA_ROUNDS[i]} lượt` },
      ];
    },
  },
};

export function createDefaultFacilitiesForPrestige(
  prestige: number,
  division?: DivisionLevel
): ClubFacilities {
  const inferredDiv: DivisionLevel =
    division ?? (prestige >= 74 ? 1 : prestige >= 58 ? 2 : 3);

  if (inferredDiv === 1) {
    const base = prestige >= 82 ? 8 : prestige >= 78 ? 7 : 6;
    return {
      stadium: base + 1,
      youth_academy: base,
      medical_center: base,
      training_ground: base + 1,
      scouting_network: base,
      commercial_hub: base + 1,
      negotiation_office: base,
    };
  }
  if (inferredDiv === 2) {
    const base = prestige >= 65 ? 4 : 3;
    return {
      stadium: base + 1,
      youth_academy: base,
      medical_center: base,
      training_ground: base,
      scouting_network: base,
      commercial_hub: base,
      negotiation_office: base,
    };
  }
  // Division 3 starting clubs begin humble (Level 1..2) with plenty of room to climb to Level 20!
  const topD3 = prestige >= 51;
  return {
    stadium: topD3 ? 2 : 1,
    youth_academy: 1,
    medical_center: 1,
    training_ground: topD3 ? 2 : 1,
    scouting_network: 1,
    commercial_hub: 1,
    negotiation_office: 1,
  };
}

export function ensureClubFacilities(club: Club): ClubFacilities {
  const defaults = createDefaultFacilitiesForPrestige(club.prestige, club.division);
  if (!club.facilities) return defaults;
  return {
    stadium: clampLevel(club.facilities.stadium ?? defaults.stadium),
    youth_academy: clampLevel(club.facilities.youth_academy ?? defaults.youth_academy),
    medical_center: clampLevel(club.facilities.medical_center ?? defaults.medical_center),
    training_ground: clampLevel(club.facilities.training_ground ?? defaults.training_ground),
    scouting_network: clampLevel(club.facilities.scouting_network ?? defaults.scouting_network),
    commercial_hub: clampLevel(club.facilities.commercial_hub ?? defaults.commercial_hub),
    negotiation_office: clampLevel(club.facilities.negotiation_office ?? defaults.negotiation_office),
  };
}

export function getFacilityUpgradeCost(facilityId: FacilityId, currentLevel: number): number | null {
  const lvl = clampLevel(currentLevel);
  if (lvl >= MAX_FACILITY_LEVEL) return null;
  return FACILITIES_CONFIG[facilityId].upgradeCosts[lvl - 1];
}

export function canUpgradeFacility(
  club: Club,
  facilityId: FacilityId
): { allowed: boolean; cost: number | null; reason?: string } {
  const facilities = ensureClubFacilities(club);
  const currentLevel = facilities[facilityId];
  const cost = getFacilityUpgradeCost(facilityId, currentLevel);
  if (cost === null) {
    return { allowed: false, cost: null, reason: `Đã đạt cấp độ tối đa (Cấp ${MAX_FACILITY_LEVEL}).` };
  }
  if (club.budget < cost) {
    return {
      allowed: false,
      cost,
      reason: `Cần €${cost.toFixed(1)}M nhưng ngân sách hiện tại chỉ có €${club.budget.toFixed(1)}M.`,
    };
  }
  return { allowed: true, cost };
}

export function upgradeClubFacility(club: Club, facilityId: FacilityId): {
  updatedClub: Club;
  upgraded: boolean;
  newLevel: number;
  cost: number;
} {
  const check = canUpgradeFacility(club, facilityId);
  const facilities = ensureClubFacilities(club);
  if (!check.allowed || check.cost === null) {
    return {
      updatedClub: { ...club, facilities },
      upgraded: false,
      newLevel: facilities[facilityId],
      cost: 0,
    };
  }

  const newLevel = facilities[facilityId] + 1;
  const prestigeBoost =
    facilityId === 'stadium' || facilityId === 'commercial_hub' ? 1 : newLevel % 2 === 0 ? 1 : 0;

  const updatedClub: Club = {
    ...club,
    budget: Math.max(0, Math.round((club.budget - check.cost) * 10) / 10),
    prestige: Math.min(99, club.prestige + prestigeBoost),
    facilities: {
      ...facilities,
      [facilityId]: newLevel,
    },
  };

  return {
    updatedClub,
    upgraded: true,
    newLevel,
    cost: check.cost,
  };
}

export function getAverageFacilityRating(club: Club): number {
  const f = ensureClubFacilities(club);
  const sum = FACILITY_ORDER.reduce((acc, id) => acc + f[id], 0);
  return Math.round((sum / FACILITY_ORDER.length) * 10) / 10;
}

export function getClubStadiumEffects(club?: Club) {
  const lvl = club ? ensureClubFacilities(club).stadium : 1;
  const idx = lvl - 1;
  return {
    level: lvl,
    capacity: STADIUM_CAPACITIES[idx],
    gateRevenue: STADIUM_GATE_REVENUE[idx],
    homeAdvantage: STADIUM_HOME_ADVANTAGE[idx],
  };
}

export function getClubMedicalEffects(club?: Club) {
  const lvl = club ? ensureClubFacilities(club).medical_center : 1;
  const idx = lvl - 1;
  return {
    level: lvl,
    recoveryPlayed: MEDICAL_RECOVERY_PLAYED[idx],
    recoveryRested: MEDICAL_RECOVERY_RESTED[idx],
    staminaDrainMultiplier: MEDICAL_DRAIN_MULTIPLIER[idx],
  };
}

export function getClubTrainingEffects(club?: Club) {
  const lvl = club ? ensureClubFacilities(club).training_ground : 1;
  const idx = lvl - 1;
  return {
    level: lvl,
    growthIntervalRounds: TRAINING_GROWTH_INTERVAL[idx],
    maxGrowthAge: TRAINING_MAX_GROWTH_AGE[idx],
    cohesionBonus: TRAINING_COHESION_BONUS[idx],
  };
}

export function getClubCommercialEffects(club?: Club) {
  const lvl = club ? ensureClubFacilities(club).commercial_hub : 1;
  const idx = lvl - 1;
  return {
    level: lvl,
    roundIncome: COMMERCIAL_ROUND_INCOME[idx],
    seasonStartBonus: Math.round(lvl * 1.5 * 10) / 10,
  };
}

export function getClubNegotiationEffects(club?: Club) {
  const lvl = club ? ensureClubFacilities(club).negotiation_office : 1;
  const idx = lvl - 1;
  return {
    level: lvl,
    feeDiscount: NEGOTIATION_FEE_DISCOUNT[idx],
    wageDiscount: NEGOTIATION_WAGE_DISCOUNT[idx],
    extraRounds: NEGOTIATION_EXTRA_ROUNDS[idx],
    boardLossShield: lvl >= 15 ? 3 : lvl >= 9 ? 2 : lvl >= 4 ? 1 : 0,
  };
}

export function getClubScoutingEffects(club?: Club) {
  const lvl = club ? ensureClubFacilities(club).scouting_network : 1;
  const { minOvr, maxOvr } = getScoutRangeForLevel(lvl);
  return {
    level: lvl,
    revealsMinFee: lvl >= 3,
    revealsExactWage: lvl >= 6,
    minGemOvr: minOvr,
    maxGemOvr: maxOvr,
  };
}

// Deterministic helpers for generating Youth Academy Graduates & Scouted Gems
function seededUnit(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const YOUTH_SURNAMES = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Huỳnh', 'Vũ', 'Đặng', 'Bùi', 'Đỗ', 'Phan'];
const YOUTH_GIVEN = [
  'Gia Hưng', 'Bảo Long', 'Nhật Minh', 'Đức Huy', 'Khánh Duy', 'Quốc Anh',
  'Thiên Phú', 'Hải Đăng', 'Minh Trí', 'Tuấn Kiệt', 'Anh Khoa', 'Hoàng Phúc',
  'Chí Dũng', 'Xuân Bách', 'Văn Đạt', 'Trung Hiếu', 'Ngọc Sơn', 'Quang Minh',
];
const SCOUT_GEMS: { name: string; nat: string }[] = [
  { name: 'Mateus Cunha Jr', nat: 'Brazil' },
  { name: 'Haruto Sato', nat: 'Nhật Bản' },
  { name: 'Ji-Hoon Kang', nat: 'Hàn Quốc' },
  { name: 'Nicolás Vega', nat: 'Argentina' },
  { name: 'Enzo Chevalier', nat: 'Pháp' },
  { name: 'Luka Horvat', nat: 'Croatia' },
  { name: 'Diogo Almeida', nat: 'Bồ Đào Nha' },
  { name: 'Tarek Ziani', nat: 'Maroc' },
  { name: 'Sami Lindholm', nat: 'Thụy Điển' },
  { name: 'Kofi Boateng', nat: 'Ghana' },
  { name: 'Alessandro Gallo', nat: 'Ý' },
  { name: 'Mikel Etxebarria', nat: 'Tây Ban Nha' },
];

const OUTFIELD_POSITIONS: SpecificPosition[] = [
  'CB', 'LB', 'RB', 'DM', 'CM', 'AM', 'LW', 'RW', 'ST', 'GK',
];

function secondaryFor(pos: SpecificPosition): SpecificPosition[] {
  const map: Record<SpecificPosition, SpecificPosition[]> = {
    GK: [],
    CB: ['DM'],
    LB: ['LM', 'CB'],
    RB: ['RM', 'CB'],
    DM: ['CM', 'CB'],
    CM: ['DM', 'AM'],
    AM: ['CM', 'LW', 'RW'],
    LM: ['LW', 'LB'],
    RM: ['RW', 'RB'],
    LW: ['LM', 'ST'],
    RW: ['RM', 'ST'],
    ST: ['LW', 'RW'],
  };
  return map[pos];
}

function buildGeneratedAttributes(pos: SpecificPosition, ovr: number, rng: () => number): PlayerAttributes {
  const c = (v: number) => Math.max(28, Math.min(96, Math.round(v)));
  const j = () => (rng() - 0.5) * 8;
  if (pos === 'GK') {
    return {
      pace: c(ovr - 20 + j()),
      shooting: c(ovr - 32 + j()),
      passing: c(ovr - 6 + j()),
      dribbling: c(ovr - 22 + j()),
      defending: c(ovr + 6 + rng() * 3),
      physical: c(ovr + 2 + j()),
    };
  }
  if (pos === 'CB' || pos === 'LB' || pos === 'RB') {
    return {
      pace: c(ovr + (pos === 'CB' ? -3 : 5) + j()),
      shooting: c(ovr - 16 + j()),
      passing: c(ovr - 1 + j()),
      dribbling: c(ovr - 4 + j()),
      defending: c(ovr + 5 + rng() * 3),
      physical: c(ovr + 3 + j()),
    };
  }
  if (pos === 'ST' || pos === 'LW' || pos === 'RW') {
    return {
      pace: c(ovr + 5 + rng() * 3),
      shooting: c(ovr + 5 + rng() * 3),
      passing: c(ovr - 2 + j()),
      dribbling: c(ovr + 4 + j()),
      defending: c(ovr - 24 + j()),
      physical: c(ovr - 1 + j()),
    };
  }
  return {
    pace: c(ovr + 1 + j()),
    shooting: c(ovr - 2 + j()),
    passing: c(ovr + 5 + rng() * 3),
    dribbling: c(ovr + 3 + j()),
    defending: c(ovr + (pos === 'DM' ? 4 : -3) + j()),
    physical: c(ovr + 1 + j()),
  };
}

export function generateYouthAcademyGraduate(
  club: Club,
  existingNames: Set<string>,
  seed: number
): Player {
  const rng = seededUnit(seed);
  const lvl = ensureClubFacilities(club).youth_academy;
  const pos = OUTFIELD_POSITIONS[Math.floor(rng() * OUTFIELD_POSITIONS.length)];
  const age = rng() < 0.65 ? 18 : 19;
  const { minOvr, maxOvr } = getYouthRangeForLevel(lvl);
  const ovr = Math.min(maxOvr, minOvr + Math.floor(rng() * 5));

  let name = 'Nguyễn Gia Hưng';
  for (let attempt = 0; attempt < 40; attempt++) {
    const candidate = `${YOUTH_SURNAMES[Math.floor(rng() * YOUTH_SURNAMES.length)]} ${YOUTH_GIVEN[Math.floor(rng() * YOUTH_GIVEN.length)]}`;
    if (!existingNames.has(candidate)) {
      name = candidate;
      break;
    }
  }

  return {
    id: `youth_${club.id}_${seed}`,
    name,
    nationality: 'Việt Nam',
    age,
    position: pos,
    positionGroup: positionToGroup(pos),
    secondaryPositions: secondaryFor(pos),
    ovr,
    attributes: buildGeneratedAttributes(pos, ovr, rng),
    marketValue: calculateMarketValue(ovr, age),
    wage: Math.max(5, Math.round(calculateWeeklyWage(ovr, age) * 0.75)),
    stamina: 96,
    morale: 90,
    preferredFoot: pos === 'LB' || pos === 'LW' ? 'Trái' : 'Phải',
    clubId: club.id,
    transferListed: false,
    ovrChange: 0,
    stats: {
      appearances: 0,
      goals: 0,
      assists: 0,
      yellowCards: 0,
      redCards: 0,
      ratingSum: 0,
    },
  };
}

export function generateScoutedGemPlayer(
  club: Club,
  rivalClubs: Club[],
  existingNames: Set<string>,
  seed: number
): Player {
  const rng = seededUnit(seed);
  const lvl = ensureClubFacilities(club).scouting_network;
  const pos = OUTFIELD_POSITIONS[Math.floor(rng() * (OUTFIELD_POSITIONS.length - 1))];
  const age = 19 + Math.floor(rng() * 4); // 19..22
  const { minOvr, maxOvr } = getScoutRangeForLevel(lvl);
  const ovr = Math.min(maxOvr, minOvr + Math.floor(rng() * 5));

  let chosen = SCOUT_GEMS[Math.abs(seed) % SCOUT_GEMS.length];
  for (let i = 0; i < SCOUT_GEMS.length; i++) {
    const c = SCOUT_GEMS[(Math.abs(seed) + i) % SCOUT_GEMS.length];
    if (!existingNames.has(c.name)) {
      chosen = c;
      break;
    }
  }
  const finalName = existingNames.has(chosen.name) ? `${chosen.name} II` : chosen.name;
  const hostClub =
    rivalClubs.length > 0
      ? rivalClubs[Math.abs(seed) % rivalClubs.length]
      : club;

  return {
    id: `scout_${seed}`,
    name: finalName,
    nationality: chosen.nat,
    age,
    position: pos,
    positionGroup: positionToGroup(pos),
    secondaryPositions: secondaryFor(pos),
    ovr,
    attributes: buildGeneratedAttributes(pos, ovr, rng),
    marketValue: calculateMarketValue(ovr, age),
    wage: calculateWeeklyWage(ovr, age),
    stamina: 97,
    morale: 85,
    preferredFoot: pos === 'LB' || pos === 'LW' ? 'Trái' : 'Phải',
    clubId: hostClub.id, // Belongs to a rival club, listed for transfer (no free agents)
    transferListed: true,
    ovrChange: 0,
    stats: {
      appearances: 0,
      goals: 0,
      assists: 0,
      yellowCards: 0,
      redCards: 0,
      ratingSum: 0,
    },
  };
}
