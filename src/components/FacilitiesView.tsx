import React, { useState } from 'react';
import {
  ArrowUpRight,
  Briefcase,
  Building2,
  CheckCircle2,
  Compass,
  Dumbbell,
  GraduationCap,
  HeartPulse,
  Landmark,
  Sparkles,
  Store,
  UserPlus,
  X,
} from 'lucide-react';
import {
  canUpgradeFacility,
  ensureClubFacilities,
  FACILITIES_CONFIG,
  FACILITY_ORDER,
  getAverageFacilityRating,
  getClubCommercialEffects,
  getClubStadiumEffects,
  MAX_FACILITY_LEVEL,
  MAX_SQUAD_SIZE,
  SCOUT_DISCOVERY_COOLDOWN,
  YOUTH_INTAKE_COOLDOWN,
} from '../game/facilities';
import { Club, FacilityId, GameSaveState, Player } from '../game/types';

interface FacilitiesViewProps {
  save: GameSaveState;
  userClub: Club;
  userSquad: Player[];
  onUpgradeFacility: (facilityId: FacilityId) => string;
  onPromoteYouthGraduate: () => string;
  onRunScoutDiscovery: () => string;
  onNavigateToTransfers: () => void;
  onNavigateToSquad: () => void;
}

const FACILITY_ICONS: Record<FacilityId, React.ReactNode> = {
  stadium: <Landmark className="w-4 h-4 text-emerald-400" />,
  youth_academy: <GraduationCap className="w-4 h-4 text-sky-400" />,
  medical_center: <HeartPulse className="w-4 h-4 text-rose-400" />,
  training_ground: <Dumbbell className="w-4 h-4 text-amber-400" />,
  scouting_network: <Compass className="w-4 h-4 text-indigo-400" />,
  commercial_hub: <Store className="w-4 h-4 text-emerald-300" />,
  negotiation_office: <Briefcase className="w-4 h-4 text-amber-300" />,
};

export const FacilitiesView: React.FC<FacilitiesViewProps> = ({
  save,
  userClub,
  userSquad,
  onUpgradeFacility,
  onPromoteYouthGraduate,
  onRunScoutDiscovery,
  onNavigateToTransfers,
  onNavigateToSquad,
}) => {
  const [selectedId, setSelectedId] = useState<FacilityId>('stadium');
  const [notice, setNotice] = useState<string | null>(null);

  const facilities = ensureClubFacilities(userClub);
  const avgRating = getAverageFacilityRating(userClub);
  const totalLevels = FACILITY_ORDER.reduce((sum, id) => sum + facilities[id], 0);
  const stadiumFx = getClubStadiumEffects(userClub);
  const commercialFx = getClubCommercialEffects(userClub);

  const roundsSinceYouth =
    save.lastYouthIntakeRound !== undefined
      ? save.currentRound - save.lastYouthIntakeRound
      : YOUTH_INTAKE_COOLDOWN;
  const youthReady = roundsSinceYouth >= YOUTH_INTAKE_COOLDOWN && userSquad.length < MAX_SQUAD_SIZE;
  const youthCooldownLeft = Math.max(0, YOUTH_INTAKE_COOLDOWN - roundsSinceYouth);

  const roundsSinceScout =
    save.lastScoutDiscoveryRound !== undefined
      ? save.currentRound - save.lastScoutDiscoveryRound
      : SCOUT_DISCOVERY_COOLDOWN;
  const scoutReady = roundsSinceScout >= SCOUT_DISCOVERY_COOLDOWN;
  const scoutCooldownLeft = Math.max(0, SCOUT_DISCOVERY_COOLDOWN - roundsSinceScout);

  const selectedDef = FACILITIES_CONFIG[selectedId];
  const selectedLevel = facilities[selectedId];
  const selectedUpgrade = canUpgradeFacility(userClub, selectedId);
  const currentMetrics = selectedDef.getMetrics(selectedLevel);
  const nextMetrics =
    selectedLevel < MAX_FACILITY_LEVEL ? selectedDef.getMetrics(selectedLevel + 1) : null;

  const handleUpgrade = (id: FacilityId) => {
    const msg = onUpgradeFacility(id);
    setNotice(msg);
  };

  const handleYouthPromote = () => {
    const msg = onPromoteYouthGraduate();
    setNotice(msg);
  };

  const handleScoutDiscover = () => {
    const msg = onRunScoutDiscovery();
    setNotice(msg);
  };

  return (
    <div className="space-y-5">
      {/* Top 4-KPI Infrastructure Summary Strip */}
      <section aria-label="Tổng quan cơ sở hạ tầng" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#121A23] border border-[#223040] rounded-lg p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Chất lượng hạ tầng</span>
            <Building2 className="w-4 h-4 text-emerald-400" aria-hidden="true" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-display font-bold font-mono-num text-white">
              {avgRating.toFixed(1)}
            </span>
            <span className="text-xs text-slate-400 font-mono-num">/ {MAX_FACILITY_LEVEL}.0</span>
          </div>
          <div className="mt-1.5 text-xs text-slate-400">
            Tổng cấp độ:{' '}
            <span className="font-mono-num text-slate-200">
              {totalLevels}/{FACILITY_ORDER.length * MAX_FACILITY_LEVEL}
            </span>
          </div>
        </div>

        <div className="bg-[#121A23] border border-[#223040] rounded-lg p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Ngân sách đầu tư</span>
            <Store className="w-4 h-4 text-amber-400" aria-hidden="true" />
          </div>
          <div className="mt-2">
            <span
              data-testid="facilities-budget"
              className="text-3xl font-display font-bold font-mono-num text-emerald-400"
            >
              €{userClub.budget.toFixed(1)}M
            </span>
          </div>
          <div className="mt-1.5 text-xs text-slate-400">
            Uy tín CLB: <span className="font-mono-num text-slate-200">{userClub.prestige}/99</span>
          </div>
        </div>

        <div className="bg-[#121A23] border border-[#223040] rounded-lg p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Doanh thu hạ tầng</span>
            <Landmark className="w-4 h-4 text-sky-400" aria-hidden="true" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-display font-bold font-mono-num text-white">
              €{(stadiumFx.gateRevenue + commercialFx.roundIncome).toFixed(1)}M
            </span>
            <span className="text-xs text-slate-400">/ trận sân nhà</span>
          </div>
          <div className="mt-1.5 text-xs text-slate-400">
            Vé <span className="font-mono-num text-slate-200">€{stadiumFx.gateRevenue.toFixed(1)}M</span> · Tài trợ{' '}
            <span className="font-mono-num text-slate-200">€{commercialFx.roundIncome.toFixed(1)}M</span>/vòng
          </div>
        </div>

        <div className="bg-[#121A23] border border-[#223040] rounded-lg p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Lò trẻ & Tuyển trạch</span>
            <Sparkles className="w-4 h-4 text-indigo-400" aria-hidden="true" />
          </div>
          <div className="mt-2 space-y-1 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Đôn U19:</span>
              <span className={youthReady ? 'text-emerald-400 font-semibold' : 'text-slate-400'}>
                {userSquad.length >= MAX_SQUAD_SIZE
                  ? 'Đội hình đầy'
                  : youthReady
                  ? 'Sẵn sàng'
                  : `Chờ ${youthCooldownLeft} vòng`}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Săn ngọc thô:</span>
              <span className={scoutReady ? 'text-sky-400 font-semibold' : 'text-slate-400'}>
                {scoutReady ? 'Sẵn sàng' : `Chờ ${scoutCooldownLeft} vòng`}
              </span>
            </div>
          </div>
        </div>
      </section>

      {notice && (
        <div
          role="status"
          data-testid="facilities-notice"
          className="bg-emerald-950/45 border border-emerald-500/40 rounded-lg px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-emerald-100"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Đóng thông báo"
            className="text-emerald-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main 12-Col Master-Detail Infrastructure Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left 7 Cols: All 7 Club Facilities */}
        <section className="xl:col-span-7 bg-[#121A23] border border-[#223040] rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-[#1E2B3A] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">
              Hệ Thống Cơ Sở Hạ Tầng Câu Lạc Bộ (7 Hạng Mục)
            </h2>
            <span className="text-xs text-slate-400">Chọn hạng mục để xem chi tiết</span>
          </div>

          <div className="divide-y divide-[#1A2532]">
            {FACILITY_ORDER.map((id) => {
              const def = FACILITIES_CONFIG[id];
              const level = facilities[id];
              const check = canUpgradeFacility(userClub, id);
              const isSelected = selectedId === id;

              return (
                <div
                  key={id}
                  data-testid={`facility-row-${id}`}
                  onClick={() => setSelectedId(id)}
                  className={`px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors cursor-pointer ${
                    isSelected ? 'bg-emerald-950/30 border-l-2 border-l-emerald-400' : 'hover:bg-[#16202C]'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="shrink-0">{FACILITY_ICONS[id]}</span>
                      <span className="font-semibold text-sm text-white">{def.name}</span>
                      <span className="text-xs text-slate-400">· {def.levelTitles[level - 1]}</span>
                    </div>

                    {/* Crisp 20-level progress bar */}
                    <div className="flex items-center gap-2.5">
                      <div
                        className="w-36 h-2 bg-[#1F2D3D] rounded-sm overflow-hidden"
                        role="progressbar"
                        aria-valuenow={level}
                        aria-valuemin={1}
                        aria-valuemax={MAX_FACILITY_LEVEL}
                        aria-label={`Cấp ${level} trên ${MAX_FACILITY_LEVEL}`}
                      >
                        <div
                          className="h-full bg-emerald-500 transition-all duration-200"
                          style={{ width: `${(level / MAX_FACILITY_LEVEL) * 100}%` }}
                        />
                      </div>
                      <span
                        data-testid={`facility-level-${id}`}
                        className="text-xs font-mono-num font-semibold text-emerald-400"
                      >
                        Cấp {level}/{MAX_FACILITY_LEVEL}
                      </span>
                    </div>

                    <p className="text-xs text-slate-400 leading-relaxed">
                      {def.getEffectSummary(level)}
                    </p>
                  </div>

                  <div className="shrink-0 flex sm:flex-col items-center sm:items-end gap-2">
                    {check.cost !== null ? (
                      <button
                        type="button"
                        data-testid={`upgrade-btn-${id}`}
                        disabled={!check.allowed}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedId(id);
                          handleUpgrade(id);
                        }}
                        className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-[#1B2634] disabled:text-slate-500 disabled:cursor-not-allowed text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <ArrowUpRight className="w-3.5 h-3.5" />
                        <span>Nâng cấp</span>
                        <span className="font-mono-num">€{check.cost.toFixed(1)}M</span>
                      </button>
                    ) : (
                      <span className="text-xs font-semibold text-amber-400">Đạt tối đa</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right 5 Cols: Selected Facility Upgrade Breakdown + Special Facility Operations */}
        <div className="xl:col-span-5 space-y-4">
          {/* Selected Facility Inspector */}
          <section className="bg-[#121A23] border border-[#223040] rounded-lg p-5 space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#1E2B3A]">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  {FACILITY_ICONS[selectedId]}
                  <h3 className="text-base font-display font-bold tracking-wide text-white">
                    {selectedDef.name}
                  </h3>
                </div>
                <div className="text-xs text-slate-400">
                  {selectedDef.category} · {selectedDef.levelTitles[selectedLevel - 1]}
                </div>
              </div>
              <div className="text-right font-mono-num shrink-0">
                <div className="text-xl font-bold text-emerald-400">
                  Cấp {selectedLevel}/{MAX_FACILITY_LEVEL}
                </div>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">{selectedDef.description}</p>

            {/* Current vs Next Level Comparison Table */}
            <div className="border-t border-[#1E2B3A] pt-3">
              <div className="grid grid-cols-3 text-[11px] font-medium text-slate-400 pb-2 border-b border-[#1A2532]">
                <span>Hiệu ứng</span>
                <span className="text-right">Hiện tại (Cấp {selectedLevel})</span>
                <span className="text-right text-emerald-400">
                  {nextMetrics ? `Tiếp theo (Cấp ${selectedLevel + 1})` : 'Tối đa'}
                </span>
              </div>
              <div className="divide-y divide-[#1A2532] text-xs">
                {currentMetrics.map((m, idx) => (
                  <div key={m.label} className="py-2.5 grid grid-cols-3 items-center gap-2">
                    <span className="text-slate-400">{m.label}</span>
                    <span className="text-right font-mono-num text-slate-200">{m.value}</span>
                    <span className="text-right font-mono-num font-semibold text-emerald-300">
                      {nextMetrics ? nextMetrics[idx].value : '—'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Upgrade Action */}
            <div className="pt-2 border-t border-[#1E2B3A] space-y-2.5">
              {selectedUpgrade.cost !== null ? (
                <>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Chi phí nâng cấp lên Cấp {selectedLevel + 1}:</span>
                    <span className="font-mono-num font-bold text-amber-400">
                      €{selectedUpgrade.cost.toFixed(1)}M
                    </span>
                  </div>
                  {!selectedUpgrade.allowed && selectedUpgrade.reason && (
                    <p className="text-xs text-rose-400">{selectedUpgrade.reason}</p>
                  )}
                  <button
                    type="button"
                    disabled={!selectedUpgrade.allowed}
                    onClick={() => handleUpgrade(selectedId)}
                    className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-[#1B2634] disabled:text-slate-500 disabled:cursor-not-allowed text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <ArrowUpRight className="w-4 h-4" />
                    <span>
                      Nâng Cấp {selectedDef.shortName} lên Cấp {selectedLevel + 1} (€
                      {selectedUpgrade.cost.toFixed(1)}M)
                    </span>
                  </button>
                </>
              ) : (
                <div className="py-2 text-center text-xs font-semibold text-amber-400">
                  Hạng mục này đã đạt đẳng cấp tối đa (Cấp {MAX_FACILITY_LEVEL}/{MAX_FACILITY_LEVEL}).
                </div>
              )}
            </div>
          </section>

          {/* Direct Facility Operations: Youth Intake & Scouting Discovery */}
          <section className="bg-[#121A23] border border-[#223040] rounded-lg p-5 space-y-4">
            <h3 className="text-sm font-semibold text-white">Vận Hành Học Viện & Tuyển Trạch</h3>

            {/* Youth Academy Action */}
            <div className="pb-4 border-b border-[#1E2B3A] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-200 flex items-center gap-1.5">
                  <GraduationCap className="w-4 h-4 text-sky-400" />
                  Đôn Tài Năng Trẻ U19 (Lò Trẻ Cấp {facilities.youth_academy})
                </span>
                <span className="font-mono-num text-slate-400">
                  Quân số {userSquad.length}/{MAX_SQUAD_SIZE}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Ký hợp đồng miễn phí với một cầu thủ U18–U19 triển vọng do học viện tự đào tạo.
              </p>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  data-testid="promote-youth-btn"
                  disabled={!youthReady}
                  onClick={handleYouthPromote}
                  className="flex-1 py-2 px-3 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:bg-[#1B2634] disabled:text-slate-500 disabled:cursor-not-allowed text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>
                    {userSquad.length >= MAX_SQUAD_SIZE
                      ? 'Đội hình đã đầy (28)'
                      : youthReady
                      ? 'Đôn Tài Năng Trẻ Lên Đội 1'
                      : `Khóa tiếp theo sau ${youthCooldownLeft} vòng`}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onNavigateToSquad}
                  className="py-2 px-3 rounded-lg bg-[#1A2533] hover:bg-[#233244] text-slate-200 text-xs font-medium cursor-pointer whitespace-nowrap"
                >
                  Xem đội hình
                </button>
              </div>
            </div>

            {/* Scouting Network Action */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-200 flex items-center gap-1.5">
                  <Compass className="w-4 h-4 text-indigo-400" />
                  Săn Tìm Ngọc Thô Quốc Tế (Tuyển Trạch Cấp {facilities.scouting_network})
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Cử tuyển trạch viên phát hiện 1 ngọc thô trẻ chất lượng cao đang được rao bán tại CLB đối thủ và đưa vào danh sách theo dõi.
              </p>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  data-testid="scout-discovery-btn"
                  disabled={!scoutReady}
                  onClick={handleScoutDiscover}
                  className="flex-1 py-2 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:bg-[#1B2634] disabled:text-slate-500 disabled:cursor-not-allowed text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    {scoutReady
                      ? 'Phát Hiện Ngọc Thô Mới'
                      : `Báo cáo tiếp theo sau ${scoutCooldownLeft} vòng`}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onNavigateToTransfers}
                  className="py-2 px-3 rounded-lg bg-[#1A2533] hover:bg-[#233244] text-slate-200 text-xs font-medium cursor-pointer whitespace-nowrap"
                >
                  Chuyển nhượng
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
