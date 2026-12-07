import React, { useState } from 'react';
import { ArrowLeftRight, Sparkles, Wand2 } from 'lucide-react';
import {
  DUTY_LABELS,
  FORMATIONS,
  isPlayerInjured,
  MENTALITY_LABELS,
  PLAYER_ROLES,
  TACTICAL_PRESETS,
} from '../game/data';
import {
  autoPickLineup,
  evaluateTactics,
  getEffectivePlayerOvr,
  getFitLabel,
  getPositionalFit,
  getRolesForSlot,
  switchFormation,
} from '../game/tactics';
import {
  FormationId,
  Player,
  PlayerDuty,
  PlayerRoleId,
  TeamTactics,
} from '../game/types';

interface TacticsViewProps {
  squad: Player[];
  tactics: TeamTactics;
  clubColor: string;
  onUpdateTactics: (next: TeamTactics) => void;
}

const FORMATION_LIST: FormationId[] = [
  '4-3-3',
  '4-2-3-1',
  '4-4-2',
  '3-5-2',
  '3-4-3',
  '5-3-2',
  '4-1-4-1',
  '4-2-2-2',
];

export const TacticsView: React.FC<TacticsViewProps> = ({
  squad,
  tactics,
  clubColor,
  onUpdateTactics,
}) => {
  const [selectedSlotIdx, setSelectedSlotIdx] = useState<number>(9);
  const [swapSource, setSwapSource] = useState<{ type: 'starter'; slotIdx: number } | { type: 'bench'; playerId: string } | null>(null);
  const [instructionTab, setInstructionTab] = useState<'possession' | 'out_possession' | 'transition' | 'player_role'>('possession');

  const formationDef = FORMATIONS[tactics.formation];
  const playerMap = new Map(squad.map((p) => [p.id, p]));
  const evaluation = evaluateTactics(squad, tactics);

  const starterIds = new Set(tactics.lineup);
  const injuredStarters = tactics.lineup
    .map((id) => playerMap.get(id))
    .filter((p): p is Player => Boolean(p && isPlayerInjured(p)));
  const benchPlayers = squad
    .filter((p) => !starterIds.has(p.id))
    .sort((a, b) => (isPlayerInjured(a) ? 1 : 0) - (isPlayerInjured(b) ? 1 : 0) || b.ovr - a.ovr);

  const selectedSlot = formationDef.slots[selectedSlotIdx] ?? formationDef.slots[0];
  const selectedPlayer = playerMap.get(tactics.lineup[selectedSlot.index]);
  const selectedInstr = tactics.slotInstructions[selectedSlot.index] ?? {
    role: selectedSlot.defaultRole,
    duty: selectedSlot.defaultDuty,
  };

  const handleFormationChange = (fId: FormationId) => {
    const next = switchFormation(tactics, fId, squad);
    onUpdateTactics(next);
    setSwapSource(null);
  };

  const handleApplyPreset = (presetId: string) => {
    const preset = TACTICAL_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const base =
      preset.formation !== tactics.formation
        ? switchFormation(tactics, preset.formation, squad)
        : tactics;
    onUpdateTactics({
      ...base,
      ...preset.settings,
    });
  };

  const handleAutoPick = () => {
    const { lineup, bench } = autoPickLineup(squad, tactics.formation);
    onUpdateTactics({ ...tactics, lineup, bench });
    setSwapSource(null);
  };

  const handleSlotClick = (slotIdx: number) => {
    if (!swapSource) {
      setSelectedSlotIdx(slotIdx);
      setInstructionTab('player_role');
      return;
    }

    const nextLineup = [...tactics.lineup];
    const nextBench = [...tactics.bench];

    if (swapSource.type === 'starter') {
      if (swapSource.slotIdx === slotIdx) {
        setSwapSource(null);
        return;
      }
      const temp = nextLineup[swapSource.slotIdx];
      nextLineup[swapSource.slotIdx] = nextLineup[slotIdx];
      nextLineup[slotIdx] = temp;
    } else {
      // Bench player into starter slot
      const replacedStarterId = nextLineup[slotIdx];
      nextLineup[slotIdx] = swapSource.playerId;
      const bIdx = nextBench.indexOf(swapSource.playerId);
      if (bIdx >= 0) {
        nextBench[bIdx] = replacedStarterId;
      } else {
        nextBench.push(replacedStarterId);
      }
    }

    onUpdateTactics({
      ...tactics,
      lineup: nextLineup,
      bench: nextBench.slice(0, 7),
    });
    setSelectedSlotIdx(slotIdx);
    setSwapSource(null);
  };

  const handleBenchSwapClick = (benchPlayerId: string) => {
    if (!swapSource) {
      setSwapSource({ type: 'bench', playerId: benchPlayerId });
      return;
    }
    if (swapSource.type === 'bench' && swapSource.playerId === benchPlayerId) {
      setSwapSource(null);
      return;
    }
    if (swapSource.type === 'starter') {
      const nextLineup = [...tactics.lineup];
      const nextBench = [...tactics.bench];
      const replacedStarterId = nextLineup[swapSource.slotIdx];
      nextLineup[swapSource.slotIdx] = benchPlayerId;
      const bIdx = nextBench.indexOf(benchPlayerId);
      if (bIdx >= 0) nextBench[bIdx] = replacedStarterId;
      else nextBench.push(replacedStarterId);
      onUpdateTactics({ ...tactics, lineup: nextLineup, bench: nextBench.slice(0, 7) });
      setSwapSource(null);
    } else {
      setSwapSource({ type: 'bench', playerId: benchPlayerId });
    }
  };

  const updateSlotRole = (role: PlayerRoleId, duty: PlayerDuty) => {
    onUpdateTactics({
      ...tactics,
      slotInstructions: {
        ...tactics.slotInstructions,
        [selectedSlot.index]: { role, duty },
      },
    });
  };

  const defensiveLineY =
    tactics.defensiveLine === 'high' ? 62 : tactics.defensiveLine === 'deep' ? 81 : 72;

  return (
    <div className="space-y-5">
      {/* Top Toolbar: Presets & Formation Selector */}
      <div className="bg-[#121A23] border border-[#223040] rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="formation-select" className="text-xs font-medium text-slate-400">
            Sơ đồ chiến thuật
          </label>
          <select
            id="formation-select"
            value={tactics.formation}
            onChange={(e) => handleFormationChange(e.target.value as FormationId)}
            className="bg-[#0B1117] border border-[#2B3D52] rounded-md px-3 py-1.5 text-sm font-semibold text-white focus:outline-none focus:border-emerald-500 cursor-pointer"
          >
            {FORMATION_LIST.map((f) => (
              <option key={f} value={f}>
                {FORMATIONS[f].name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleAutoPick}
            className="px-3 py-1.5 rounded-md bg-[#1A2533] hover:bg-[#243447] text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Wand2 className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
            <span>Tự chọn đội hình tối ưu</span>
          </button>
        </div>

        {/* 1-Click Tactical Presets */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-slate-400 mr-1 hidden sm:inline">Triết lý nhanh:</span>
          {TACTICAL_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleApplyPreset(preset.id)}
              className="px-2.5 py-1.5 rounded-md bg-[#0E151E] hover:bg-[#1B2836] border border-[#253547] text-xs text-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title={preset.summary}
            >
              {preset.name}
            </button>
          ))}
        </div>
      </div>

      {/* Main 12-Col Layout: Pitch (7 cols) + Detailed Tactical Controls (5 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Interactive 2D Tactical Pitch + Bench */}
        <div className="xl:col-span-7 space-y-4">
          <div className="bg-[#121A23] border border-[#223040] rounded-lg p-4">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-base font-display font-bold tracking-wide text-white">
                  Sa Bàn Đội Hình ({tactics.formation})
                </h2>
                <p className="text-xs text-slate-400">
                  {swapSource
                    ? 'Chọn vị trí đích trên sân hoặc ghế dự bị để hoán đổi cầu thủ.'
                    : 'Nhấp cầu thủ trên sân để chỉnh vai trò chi tiết, hoặc bấm Đổi người để xoay tua.'}
                </p>
              </div>
              {swapSource ? (
                <button
                  type="button"
                  onClick={() => setSwapSource(null)}
                  className="px-3 py-1.5 rounded-md bg-amber-500/20 border border-amber-500/50 text-amber-300 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
                >
                  Hủy hoán đổi
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setSwapSource({ type: 'starter', slotIdx: selectedSlot.index })}
                  className="px-3 py-1.5 rounded-md bg-[#1A2533] hover:bg-[#243447] text-slate-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  <span>Hoán đổi vị trí đang chọn</span>
                </button>
              )}
            </div>

            {injuredStarters.length > 0 && (
              <div className="mb-3 px-3 py-2 rounded-md bg-rose-950/50 border border-rose-500/45 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-rose-200">
                  Có <span className="font-semibold text-white">{injuredStarters.length}</span> cầu thủ chấn thương trong đội hình xuất phát ({injuredStarters.map((p) => p.name).join(', ')}).
                </span>
                <button
                  type="button"
                  onClick={handleAutoPick}
                  className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer"
                >
                  Thay tự động
                </button>
              </div>
            )}

            {/* 2D Interactive Pitch Surface */}
            <div
              className="relative w-full aspect-[4/3] sm:aspect-[16/11] rounded-lg overflow-hidden border border-[#234832] select-none"
              style={{
                background:
                  'repeating-linear-gradient(180deg, #134E2E 0%, #134E2E 10%, #165935 10%, #165935 20%)',
              }}
              data-testid="tactics-pitch"
            >
              {/* Pitch markings + Dynamic Tactical Overlay SVG */}
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                {/* Pitch lines */}
                <rect x="3" y="3" width="94" height="94" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="0.45" />
                <line x1="3" y1="50" x2="97" y2="50" stroke="rgba(255,255,255,0.28)" strokeWidth="0.45" />
                <circle cx="50" cy="50" r="10" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="0.45" />
                <rect x="24" y="3" width="52" height="16" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="0.45" />
                <rect x="36" y="3" width="28" height="6" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="0.45" />
                <rect x="24" y="81" width="52" height="16" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="0.45" />
                <rect x="36" y="91" width="28" height="6" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="0.45" />

                {/* Focus Play Zone Highlight */}
                {tactics.focusPlay === 'middle' && (
                  <rect x="34" y="8" width="32" height="80" fill="rgba(16,185,129,0.12)" />
                )}
                {tactics.focusPlay === 'left' && (
                  <rect x="4" y="8" width="26" height="80" fill="rgba(16,185,129,0.12)" />
                )}
                {tactics.focusPlay === 'right' && (
                  <rect x="70" y="8" width="26" height="80" fill="rgba(16,185,129,0.12)" />
                )}
                {tactics.focusPlay === 'both_flanks' && (
                  <>
                    <rect x="4" y="8" width="22" height="80" fill="rgba(16,185,129,0.11)" />
                    <rect x="74" y="8" width="22" height="80" fill="rgba(16,185,129,0.11)" />
                  </>
                )}

                {/* Dynamic Defensive Line indicator */}
                <line
                  x1="5"
                  y1={defensiveLineY}
                  x2="95"
                  y2={defensiveLineY}
                  stroke="#FBBF24"
                  strokeOpacity="0.45"
                  strokeWidth="0.55"
                  strokeDasharray="2 1.5"
                />

                {/* Duty Arrows per player */}
                {formationDef.slots.map((slot) => {
                  const instr = tactics.slotInstructions[slot.index] ?? {
                    role: slot.defaultRole,
                    duty: slot.defaultDuty,
                  };
                  if (slot.index === 0 || instr.duty === 'support') return null;
                  const dy = instr.duty === 'attack' ? -8 : 7;
                  return (
                    <line
                      key={`arrow-${slot.index}`}
                      x1={slot.x}
                      y1={slot.y}
                      x2={slot.x}
                      y2={Math.max(7, Math.min(93, slot.y + dy))}
                      stroke={instr.duty === 'attack' ? '#34D399' : '#F59E0B'}
                      strokeOpacity="0.65"
                      strokeWidth="0.7"
                      strokeLinecap="round"
                    />
                  );
                })}
              </svg>

              {/* Interactive Player Nodes */}
              {formationDef.slots.map((slot) => {
                const playerId = tactics.lineup[slot.index];
                const player = playerMap.get(playerId);
                if (!player) return null;

                const instr = tactics.slotInstructions[slot.index] ?? {
                  role: slot.defaultRole,
                  duty: slot.defaultDuty,
                };
                const fit = getPositionalFit(player, slot.position);
                const effOvr = getEffectivePlayerOvr(player, slot.position, instr.role, instr.duty);
                const isSelected = selectedSlot.index === slot.index;
                const isSwapTarget =
                  swapSource?.type === 'starter' && swapSource.slotIdx === slot.index;

                // Width visual spread adjustment
                const widthScale =
                  tactics.width === 'wide' ? 1.07 : tactics.width === 'narrow' ? 0.88 : 1.0;
                const displayX = Math.max(9, Math.min(91, 50 + (slot.x - 50) * widthScale));
                const lineOffset =
                  slot.positionGroup === 'DEF'
                    ? tactics.defensiveLine === 'high'
                      ? -6
                      : tactics.defensiveLine === 'deep'
                      ? 4
                      : 0
                    : 0;
                const displayY = Math.max(9, Math.min(91, slot.y + lineOffset));

                const shortName = player.name.split(' ').slice(-2).join(' ');
                const injured = isPlayerInjured(player);

                return (
                  <button
                    key={slot.index}
                    type="button"
                    onClick={() => handleSlotClick(slot.index)}
                    aria-label={`${slot.label} ${player.name}, chỉ số ${effOvr}${injured ? ', đang chấn thương' : ''}`}
                    style={{
                      left: `${displayX}%`,
                      top: `${displayY}%`,
                    }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center group cursor-pointer focus-visible:outline-2 focus-visible:outline-white transition-transform duration-150 ${
                      isSelected ? 'z-20 scale-105' : 'z-10 hover:scale-105'
                    }`}
                  >
                    <div
                      className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex flex-col items-center justify-center font-mono-num border-2 shadow-md transition-colors ${
                        injured
                          ? 'ring-2 ring-rose-500 border-rose-300 opacity-85'
                          : isSwapTarget
                          ? 'ring-2 ring-amber-400 border-amber-300'
                          : isSelected
                          ? 'ring-2 ring-white border-white'
                          : fit < 0.78
                          ? 'border-rose-400'
                          : 'border-white/75'
                      }`}
                      style={{ backgroundColor: slot.index === 0 ? '#1E293B' : clubColor }}
                    >
                      <span className="text-[11px] font-bold leading-none text-white drop-shadow">
                        {injured ? 'CT' : effOvr}
                      </span>
                      <span className="text-[9px] font-semibold leading-none text-white/90 mt-0.5">
                        {slot.label}
                      </span>
                    </div>

                    {/* Nameplate */}
                    <div className="mt-1 px-1.5 py-0.5 rounded bg-[#080E14]/90 text-[10px] sm:text-[11px] font-medium text-slate-100 whitespace-nowrap max-w-[100px] truncate border border-white/10">
                      {shortName}
                    </div>
                    {/* Compact stamina bar */}
                    <div className="mt-0.5 w-10 h-1 rounded-full bg-black/70 overflow-hidden">
                      <div
                        className={`h-full ${
                          player.stamina >= 75
                            ? 'bg-emerald-400'
                            : player.stamina >= 55
                            ? 'bg-amber-400'
                            : 'bg-rose-500'
                        }`}
                        style={{ width: `${player.stamina}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Tactical Evaluation Summary Strip */}
            <div className="mt-4 pt-3 border-t border-[#1E2B3A] grid grid-cols-3 sm:grid-cols-6 gap-2 text-center font-mono-num">
              <div>
                <div className="text-[11px] text-slate-400 font-sans">Tấn công</div>
                <div className="text-lg font-bold text-white">{evaluation.attack}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400 font-sans">Trung tuyến</div>
                <div className="text-lg font-bold text-white">{evaluation.midfield}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400 font-sans">Phòng ngự</div>
                <div className="text-lg font-bold text-white">{evaluation.defense}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400 font-sans">Pressing</div>
                <div className="text-lg font-bold text-emerald-400">{evaluation.pressingScore}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400 font-sans">Ăn ý</div>
                <div className="text-lg font-bold text-sky-400">{evaluation.cohesion}%</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400 font-sans">Hao thể lực</div>
                <div
                  className={`text-lg font-bold ${
                    evaluation.staminaDrain >= 26
                      ? 'text-amber-400'
                      : 'text-slate-200'
                  }`}
                >
                  -{evaluation.staminaDrain}%
                </div>
              </div>
            </div>
          </div>

          {/* Bench & Reserves for easy swapping */}
          <div className="bg-[#121A23] border border-[#223040] rounded-lg p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-white">
                Ghế dự bị & Đội hình xoay tua ({benchPlayers.length})
              </h3>
              <span className="text-xs text-slate-400">
                Chọn cầu thủ dự bị rồi bấm vào vị trí trên sân để thay vào đá chính
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {benchPlayers.map((p) => {
                const injured = isPlayerInjured(p);
                const isSelectedBench =
                  !injured && swapSource?.type === 'bench' && swapSource.playerId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={injured}
                    title={
                      injured
                        ? `Đang chấn thương (${p.injuryType ?? 'Chấn thương'}) — cần nghỉ ${p.injuryRounds} vòng`
                        : 'Chọn để thay vào đội hình chính'
                    }
                    onClick={() => handleBenchSwapClick(p.id)}
                    className={`flex items-center justify-between px-3 py-2 rounded-md border text-left transition-colors ${
                      injured
                        ? 'bg-rose-950/25 border-rose-500/35 text-slate-400 opacity-75 cursor-not-allowed'
                        : isSelectedBench
                        ? 'bg-emerald-950/50 border-emerald-500 text-white cursor-pointer'
                        : 'bg-[#0D141C] border-[#1E2B3A] hover:border-slate-600 text-slate-200 cursor-pointer'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate flex items-center gap-1.5">
                        <span>{p.name}</span>
                        {injured && (
                          <span className="text-[10px] font-bold text-rose-400">
                            CT · {p.injuryRounds}V
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono-num">
                        {injured ? (
                          <span className="font-sans text-rose-300/90">
                            {p.injuryType ?? 'Chấn thương'} · Nghỉ ngơi
                          </span>
                        ) : (
                          <>
                            {p.position} · Thể lực {Math.round(p.stamina)}%
                          </>
                        )}
                      </div>
                    </div>
                    <div
                      className={`font-mono-num text-sm font-bold pl-2 shrink-0 ${
                        injured ? 'text-rose-400' : 'text-emerald-400'
                      }`}
                    >
                      {p.ovr}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: 3-Phase Detailed Tactical Instructions + Per-Player Role Editor */}
        <div className="xl:col-span-5 space-y-4">
          {/* Mentality Selector */}
          <div className="bg-[#121A23] border border-[#223040] rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Tâm thế thi đấu (Mentality)</h3>
              <span className="text-xs font-medium text-emerald-400">
                {MENTALITY_LABELS[tactics.mentality].label}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1 p-1 bg-[#0B1117] rounded-lg border border-[#1E2B3A]">
              {(
                [
                  ['very_defensive', 'Tử thủ'],
                  ['counter', 'Phản công'],
                  ['balanced', 'Cân bằng'],
                  ['control', 'Kiểm soát'],
                  ['all_out_attack', 'Tổng lực'],
                ] as const
              ).map(([val, shortLabel]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => onUpdateTactics({ ...tactics, mentality: val })}
                  className={`py-2 px-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap truncate ${
                    tactics.mentality === val
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {shortLabel}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-400">{MENTALITY_LABELS[tactics.mentality].desc}</p>
          </div>

          {/* Tabbed Tactical Instructions */}
          <div className="bg-[#121A23] border border-[#223040] rounded-lg p-4 space-y-4">
            <div
              className="grid grid-cols-4 gap-1 p-1 bg-[#0B1117] rounded-lg border border-[#1E2B3A]"
              role="tablist"
              aria-label="Phân khu chỉ đạo chiến thuật"
            >
              {(
                [
                  ['possession', 'Có bóng'],
                  ['out_possession', 'Mất bóng'],
                  ['transition', 'Chuyển đổi'],
                  ['player_role', 'Vai trò'],
                ] as const
              ).map(([tabKey, label]) => (
                <button
                  key={tabKey}
                  type="button"
                  role="tab"
                  aria-selected={instructionTab === tabKey}
                  onClick={() => setInstructionTab(tabKey)}
                  className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    instructionTab === tabKey
                      ? 'bg-[#1D2B3B] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {instructionTab === 'possession' && (
              <div className="space-y-4">
                <TacticSegment
                  label="Cự ly chuyền bóng"
                  value={tactics.passing}
                  options={[
                    { value: 'short', label: 'Chuyền ngắn' },
                    { value: 'mixed', label: 'Hỗn hợp' },
                    { value: 'direct', label: 'Chuyền dài' },
                  ]}
                  onChange={(v) => onUpdateTactics({ ...tactics, passing: v })}
                />
                <TacticSegment
                  label="Nhịp độ lên bóng (Tempo)"
                  value={tactics.tempo}
                  options={[
                    { value: 'slow', label: 'Chậm chắc' },
                    { value: 'normal', label: 'Tiêu chuẩn' },
                    { value: 'high', label: 'Tốc độ cao' },
                  ]}
                  onChange={(v) => onUpdateTactics({ ...tactics, tempo: v })}
                />
                <TacticSegment
                  label="Độ rộng đội hình"
                  value={tactics.width}
                  options={[
                    { value: 'narrow', label: 'Bó hẹp' },
                    { value: 'balanced', label: 'Cân bằng' },
                    { value: 'wide', label: 'Mở biên' },
                  ]}
                  onChange={(v) => onUpdateTactics({ ...tactics, width: v })}
                />
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-slate-300">Hướng tập trung tấn công</div>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-1 bg-[#0B1117] p-1 rounded-lg border border-[#1E2B3A]">
                    {(
                      [
                        ['mixed', 'Linh hoạt'],
                        ['middle', 'Trung lộ'],
                        ['both_flanks', '2 cánh'],
                        ['left', 'Cánh trái'],
                        ['right', 'Cánh phải'],
                      ] as const
                    ).map(([val, lbl]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => onUpdateTactics({ ...tactics, focusPlay: val })}
                        className={`py-1.5 px-1.5 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          tactics.focusPlay === val
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {instructionTab === 'out_possession' && (
              <div className="space-y-4">
                <TacticSegment
                  label="Chiều cao hàng phòng ngự"
                  value={tactics.defensiveLine}
                  options={[
                    { value: 'deep', label: 'Phòng ngự thấp' },
                    { value: 'standard', label: 'Trung bình' },
                    { value: 'high', label: 'Dâng cao bẫy VV' },
                  ]}
                  onChange={(v) => onUpdateTactics({ ...tactics, defensiveLine: v })}
                />
                <TacticSegment
                  label="Cường độ Pressing"
                  value={tactics.pressing}
                  options={[
                    { value: 'low', label: 'Thấp (giữ khối)' },
                    { value: 'medium', label: 'Vừa phải' },
                    { value: 'gegenpress', label: 'Gegenpressing' },
                  ]}
                  onChange={(v) => onUpdateTactics({ ...tactics, pressing: v })}
                />
                <TacticSegment
                  label="Phương thức kèm người"
                  value={tactics.marking}
                  options={[
                    { value: 'zonal', label: 'Kèm khu vực' },
                    { value: 'tight', label: 'Áp sát 1 kèm 1' },
                  ]}
                  onChange={(v) => onUpdateTactics({ ...tactics, marking: v })}
                />
                <TacticSegment
                  label="Mức độ tắc bóng"
                  value={tactics.tackling}
                  options={[
                    { value: 'cautious', label: 'Thận trọng' },
                    { value: 'normal', label: 'Tiêu chuẩn' },
                    { value: 'aggressive', label: 'Quyết liệt' },
                  ]}
                  onChange={(v) => onUpdateTactics({ ...tactics, tackling: v })}
                />
              </div>
            )}

            {instructionTab === 'transition' && (
              <div className="space-y-4">
                <TacticSegment
                  label="Khi vừa đoạt được bóng"
                  value={tactics.transitionAttack}
                  options={[
                    { value: 'counter_fast', label: 'Phản công chớp nhoáng' },
                    { value: 'hold_shape', label: 'Giữ cự ly tổ chức' },
                  ]}
                  onChange={(v) => onUpdateTactics({ ...tactics, transitionAttack: v })}
                />
                <TacticSegment
                  label="Khi vừa mất bóng"
                  value={tactics.transitionDefense}
                  options={[
                    { value: 'counter_press', label: 'Vây ráp đoạt lại ngay' },
                    { value: 'regroup', label: 'Lùi đội hình lập khối' },
                  ]}
                  onChange={(v) => onUpdateTactics({ ...tactics, transitionDefense: v })}
                />
              </div>
            )}

            {instructionTab === 'player_role' && selectedPlayer && (
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-[#1E2B3A]">
                  <div>
                    <div className="text-sm font-semibold text-white">
                      {selectedPlayer.name}
                    </div>
                    <div className="text-xs text-slate-400 font-mono-num">
                      Vị trí sa bàn: {selectedSlot.label} · Sở trường: {selectedPlayer.position} ·{' '}
                      <span
                        className={
                          getFitLabel(getPositionalFit(selectedPlayer, selectedSlot.position)).tier === 'natural'
                            ? 'text-emerald-400'
                            : getFitLabel(getPositionalFit(selectedPlayer, selectedSlot.position)).tier === 'good'
                            ? 'text-amber-300'
                            : 'text-rose-400'
                        }
                      >
                        {getFitLabel(getPositionalFit(selectedPlayer, selectedSlot.position)).label}
                      </span>
                    </div>
                  </div>
                  <div className="text-right font-mono-num">
                    <div className="text-xl font-bold text-emerald-400">
                      {getEffectivePlayerOvr(
                        selectedPlayer,
                        selectedSlot.position,
                        selectedInstr.role,
                        selectedInstr.duty
                      )}
                    </div>
                    <div className="text-[10px] text-slate-400">HIỆU SUẤT</div>
                  </div>
                </div>

                {/* Role list for this slot */}
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-slate-300">Vai trò cá nhân (Player Role)</div>
                  <div className="space-y-1.5">
                    {getRolesForSlot(selectedSlot.position).map((rId) => {
                      const roleDef = PLAYER_ROLES[rId];
                      const active = selectedInstr.role === rId;
                      return (
                        <button
                          key={rId}
                          type="button"
                          onClick={() => updateSlotRole(rId, selectedInstr.duty)}
                          className={`w-full text-left p-2.5 rounded-md border transition-colors cursor-pointer ${
                            active
                              ? 'bg-emerald-950/45 border-emerald-500 text-white'
                              : 'bg-[#0D141C] border-[#1E2B3A] hover:border-slate-600 text-slate-300'
                          }`}
                        >
                          <div className="text-xs font-semibold">{roleDef.name}</div>
                          <div className="text-[11px] text-slate-400 mt-0.5">{roleDef.description}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Duty selector */}
                <TacticSegment
                  label="Nhiệm vụ (Duty)"
                  value={selectedInstr.duty}
                  options={(['defend', 'support', 'attack'] as PlayerDuty[]).map((d) => ({
                    value: d,
                    label: DUTY_LABELS[d],
                  }))}
                  onChange={(d) => updateSlotRole(selectedInstr.role, d)}
                />

                {/* Key Attributes of selected player */}
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#1E2B3A] font-mono-num text-xs">
                  <div className="flex justify-between px-2 py-1 bg-[#0B1117] rounded">
                    <span className="text-slate-400 font-sans">Tốc độ</span>
                    <span className="text-white font-semibold">{selectedPlayer.attributes.pace}</span>
                  </div>
                  <div className="flex justify-between px-2 py-1 bg-[#0B1117] rounded">
                    <span className="text-slate-400 font-sans">Sút</span>
                    <span className="text-white font-semibold">{selectedPlayer.attributes.shooting}</span>
                  </div>
                  <div className="flex justify-between px-2 py-1 bg-[#0B1117] rounded">
                    <span className="text-slate-400 font-sans">Chuyền</span>
                    <span className="text-white font-semibold">{selectedPlayer.attributes.passing}</span>
                  </div>
                  <div className="flex justify-between px-2 py-1 bg-[#0B1117] rounded">
                    <span className="text-slate-400 font-sans">Rê bóng</span>
                    <span className="text-white font-semibold">{selectedPlayer.attributes.dribbling}</span>
                  </div>
                  <div className="flex justify-between px-2 py-1 bg-[#0B1117] rounded">
                    <span className="text-slate-400 font-sans">Phòng ngự</span>
                    <span className="text-white font-semibold">{selectedPlayer.attributes.defending}</span>
                  </div>
                  <div className="flex justify-between px-2 py-1 bg-[#0B1117] rounded">
                    <span className="text-slate-400 font-sans">Thể lực</span>
                    <span className="text-white font-semibold">{selectedPlayer.attributes.physical}</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Live Tactical Insights */}
          <div className="bg-[#121A23] border border-[#223040] rounded-lg p-4 space-y-2.5 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-white">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              <span>Phân tích hệ thống chiến thuật</span>
            </div>
            <div className="space-y-1 text-emerald-300/90">
              {evaluation.strengths.map((s, idx) => (
                <div key={`str-${idx}`}>+ {s}</div>
              ))}
            </div>
            {evaluation.warnings.length > 0 && (
              <div className="space-y-1 text-amber-300/90 pt-1 border-t border-[#1E2B3A]">
                {evaluation.warnings.map((w, idx) => (
                  <div key={`warn-${idx}`}>! {w}</div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

interface TacticSegmentProps<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}

function TacticSegment<T extends string>({
  label,
  value,
  options,
  onChange,
}: TacticSegmentProps<T>) {
  return (
    <div className="space-y-1.5">
      <div className="text-xs font-medium text-slate-300">{label}</div>
      <div
        className="grid gap-1 p-1 bg-[#0B1117] rounded-lg border border-[#1E2B3A]"
        style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
      >
        {options.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`py-1.5 px-2 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap truncate ${
              value === opt.value
                ? 'bg-emerald-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}
