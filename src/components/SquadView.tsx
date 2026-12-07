import React, { useMemo, useState } from 'react';
import { Pencil, X } from 'lucide-react';
import {
  getPlayerAgePhase,
  getPlayerInjuryRiskLabel,
  getUserPlayerOvrCap,
  isPlayerInjured,
  PlayerAgePhase,
  USER_PLAYER_MAX_OVR,
} from '../game/data';
import { canReleasePlayer } from '../game/transfers';
import { Club, Player, PositionGroup, SpecificPosition } from '../game/types';

interface SquadViewProps {
  club: Club;
  squad: Player[];
  onToggleTransferListed: (playerId: string) => void;
  onReleasePlayer: (playerId: string) => string;
  onSaveUserPlayer: (name: string, position?: SpecificPosition) => string;
  onGoToTactics: () => void;
}

const AGE_PHASE_META: Record<PlayerAgePhase, { label: string; colorClass: string }> = {
  developing: { label: 'Đang phát triển', colorClass: 'text-emerald-400' },
  peak: { label: 'Đỉnh cao', colorClass: 'text-sky-400' },
  declining: { label: 'Suy giảm', colorClass: 'text-rose-400' },
};

const QUICK_POSITIONS: SpecificPosition[] = ['ST', 'LW', 'RW', 'AM', 'CM', 'DM', 'CB', 'LB', 'RB', 'GK'];

export const SquadView: React.FC<SquadViewProps> = ({
  club,
  squad,
  onToggleTransferListed,
  onReleasePlayer,
  onSaveUserPlayer,
  onGoToTactics,
}) => {
  const [groupFilter, setGroupFilter] = useState<PositionGroup | 'ALL'>('ALL');
  const [confirmReleaseId, setConfirmReleaseId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [editingAvatarName, setEditingAvatarName] = useState<boolean>(false);
  const [avatarNameDraft, setAvatarNameDraft] = useState<string>('');
  const [newAvatarPos, setNewAvatarPos] = useState<SpecificPosition>('ST');
  const starterSet = useMemo(() => new Set(club.tactics.lineup), [club.tactics.lineup]);

  const userAvatar = useMemo(() => squad.find((p) => p.isUserPlayer) ?? null, [squad]);
  const userOvrCap = getUserPlayerOvrCap();
  const injuredCount = useMemo(() => squad.filter((p) => isPlayerInjured(p)).length, [squad]);

  const filtered = useMemo(() => {
    const order: Record<PositionGroup, number> = { GK: 0, DEF: 1, MID: 2, FWD: 3 };
    return squad
      .filter((p) => groupFilter === 'ALL' || p.positionGroup === groupFilter)
      .sort(
        (a, b) =>
          (b.isUserPlayer ? 1 : 0) - (a.isUserPlayer ? 1 : 0) ||
          order[a.positionGroup] - order[b.positionGroup] ||
          b.ovr - a.ovr
      );
  }, [squad, groupFilter]);

  const handleConfirmRelease = (playerId: string) => {
    const msg = onReleasePlayer(playerId);
    setStatusNotice(msg);
    setConfirmReleaseId(null);
  };

  const handleCommitAvatarRename = () => {
    const msg = onSaveUserPlayer(avatarNameDraft);
    setStatusNotice(msg);
    setEditingAvatarName(false);
  };

  const handleCreateAvatarInExistingSave = () => {
    const msg = onSaveUserPlayer(avatarNameDraft, newAvatarPos);
    setStatusNotice(msg);
    setAvatarNameDraft('');
  };

  return (
    <div className="bg-[#121A23] border border-[#223040] rounded-lg p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-display font-bold text-white">
            Danh Sách Cầu Thủ · {club.name} ({squad.length})
          </h2>
          <p className="text-xs text-slate-400">
            Hợp đồng vô thời hạn (ở lại đến khi bán hoặc thanh lý). Càng ít thể lực càng dễ gặp chấn thương — hãy xoay tua đội hình hợp lý.
            {injuredCount > 0 && (
              <span className="ml-2 text-rose-400 font-medium">
                Đang có {injuredCount} cầu thủ chấn thương cần nghỉ ngơi.
              </span>
            )}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 p-0.5 bg-[#0B1117] border border-[#1E2B3A] rounded-md">
            {(['ALL', 'GK', 'DEF', 'MID', 'FWD'] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGroupFilter(g)}
                className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                  groupFilter === g
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {g === 'ALL' ? 'Tất cả' : g}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onGoToTactics}
            className="px-3.5 py-1.5 rounded-md bg-[#1A2533] hover:bg-[#243447] text-xs font-medium text-white cursor-pointer whitespace-nowrap"
          >
            Sắp xếp sa bàn
          </button>
        </div>
      </div>

      {/* Legacy save helper: allow adding "Tôi" directly if continuing an older save */}
      {!userAvatar && (
        <div className="bg-[#0B1117] border border-amber-500/35 rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs">
            <div className="font-semibold text-amber-300">Thêm cầu thủ &ldquo;Tôi&rdquo; vào đội hình</div>
            <div className="text-slate-400 mt-0.5">
              Khởi đầu OVR 70, tuổi mãi mãi 23, miễn lương, phát triển rất chậm với giới hạn OVR{' '}
              <span className="font-mono-num text-white">{USER_PLAYER_MAX_OVR}</span>.
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              maxLength={32}
              value={avatarNameDraft}
              onChange={(e) => setAvatarNameDraft(e.target.value)}
              placeholder="Nhập tên của bạn"
              aria-label="Nhập tên cầu thủ Tôi"
              className="bg-[#121A23] border border-[#263649] rounded-md px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 outline-none focus:border-emerald-500"
            />
            <select
              value={newAvatarPos}
              onChange={(e) => setNewAvatarPos(e.target.value as SpecificPosition)}
              aria-label="Chọn vị trí cầu thủ Tôi"
              className="bg-[#121A23] border border-[#263649] rounded-md px-2 py-1.5 text-xs text-slate-200 cursor-pointer"
            >
              {QUICK_POSITIONS.map((pos) => (
                <option key={pos} value={pos}>
                  {pos}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleCreateAvatarInExistingSave}
              className="px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
            >
              Thêm cầu thủ
            </button>
          </div>
        </div>
      )}

      {statusNotice && (
        <div
          role="status"
          className="bg-emerald-950/45 border border-emerald-500/40 rounded-lg px-4 py-2.5 flex items-center justify-between text-xs text-emerald-200"
        >
          <span>{statusNotice}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            aria-label="Đóng thông báo"
            className="text-emerald-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="text-slate-400 border-b border-[#1E2B3A]">
            <tr>
              <th className="py-2 pr-2 font-medium">Cầu thủ</th>
              <th className="py-2 px-2 font-medium">VT</th>
              <th className="py-2 px-2 font-medium text-right">Tuổi</th>
              <th className="py-2 px-2 font-medium text-right">OVR</th>
              <th className="py-2 px-2 font-medium text-right">Tốc</th>
              <th className="py-2 px-2 font-medium text-right">Sút</th>
              <th className="py-2 px-2 font-medium text-right">Chuyền</th>
              <th className="py-2 px-2 font-medium text-right">Thủ</th>
              <th className="py-2 px-2 font-medium text-right">Thể lực</th>
              <th className="py-2 px-2 font-medium text-right">Bàn / KT</th>
              <th className="py-2 px-2 font-medium text-right" title="Mức lương tuần do cầu thủ tự quyết định dựa trên phong độ và đẳng cấp">
                Lương (tự ấn định)
              </th>
              <th className="py-2 pl-2 font-medium text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1A2532] font-mono-num">
            {filtered.map((p) => {
              const isStarter = starterSet.has(p.id);
              const phase = getPlayerAgePhase(p);
              const phaseMeta = AGE_PHASE_META[phase];
              const ovrDelta = p.ovrChange ?? 0;
              const releaseCheck = canReleasePlayer(squad, p.id);
              const isConfirming = confirmReleaseId === p.id;
              const isUserAvatar = Boolean(p.isUserPlayer);
              const injured = isPlayerInjured(p);
              const riskMeta = getPlayerInjuryRiskLabel(p.stamina);

              return (
                <tr
                  key={p.id}
                  className={
                    injured
                      ? 'bg-rose-950/25 hover:bg-rose-950/35'
                      : isUserAvatar
                      ? 'bg-amber-500/8 hover:bg-amber-500/12'
                      : 'hover:bg-[#16212D]'
                  }
                >
                  <td className="py-2.5 pr-2 font-sans">
                    <div className="font-medium text-slate-100 flex items-center gap-2 flex-wrap">
                      <span>{p.name}</span>
                      {isUserAvatar && (
                        <span className="text-[10px] font-bold tracking-wide text-amber-300 uppercase">
                          Tôi
                        </span>
                      )}
                      {injured && (
                        <span className="text-[10px] font-bold text-rose-400">
                          Chấn thương · {p.injuryRounds} vòng
                        </span>
                      )}
                      {isStarter && !injured && (
                        <span className="text-[10px] font-semibold text-emerald-400">
                          Đá chính
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {injured ? (
                        <span className="text-rose-300/90">
                          {p.injuryType ?? 'Chấn thương cơ'} · Cần nghỉ ngơi thêm {p.injuryRounds} vòng đấu
                        </span>
                      ) : isUserAvatar ? (
                        <>
                          Tuổi 23 vĩnh viễn · Miễn lương · Giới hạn OVR{' '}
                          <span className="font-mono-num text-amber-300">{userOvrCap}</span>
                          {p.ovr < userOvrCap ? (
                            <span className="text-slate-400">
                              {' '}· Tăng trưởng chậm (<span className="font-mono-num">{Math.floor(p.userGrowthProgress ?? 0)}%</span>)
                            </span>
                          ) : (
                            <span className="text-emerald-400"> · Đạt giới hạn tối đa</span>
                          )}
                        </>
                      ) : (
                        <>
                          {p.nationality} · HĐ vô thời hạn ·{' '}
                          <span className={phaseMeta.colorClass}>{phaseMeta.label}</span>
                        </>
                      )}
                    </div>
                  </td>
                  <td className="py-2.5 px-2 font-semibold text-slate-200">{p.position}</td>
                  <td className="py-2.5 px-2 text-right text-slate-300">
                    {isUserAvatar ? (
                      <span className="text-amber-300" title="Tuổi mãi mãi là 23">
                        {p.age} ∞
                      </span>
                    ) : (
                      p.age
                    )}
                  </td>
                  <td className="py-2.5 px-2 text-right whitespace-nowrap">
                    <span className="font-bold text-white">{p.ovr}</span>
                    {isUserAvatar && (
                      <span className="ml-1 text-[10px] text-slate-400">/{userOvrCap}</span>
                    )}
                    {ovrDelta !== 0 && (
                      <span
                        className={`ml-1 text-[10px] font-semibold ${
                          ovrDelta > 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                        title="Biến động chỉ số theo thời gian"
                      >
                        {ovrDelta > 0 ? `+${ovrDelta}▲` : `${ovrDelta}▼`}
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-2 text-right text-slate-300">{p.attributes.pace}</td>
                  <td className="py-2.5 px-2 text-right text-slate-300">{p.attributes.shooting}</td>
                  <td className="py-2.5 px-2 text-right text-slate-300">{p.attributes.passing}</td>
                  <td className="py-2.5 px-2 text-right text-slate-300">{p.attributes.defending}</td>
                  <td className="py-2.5 px-2 text-right whitespace-nowrap">
                    <span
                      title={`Nguy cơ chấn thương: ${riskMeta.label}`}
                      className={
                        p.stamina >= 75
                          ? 'text-emerald-400'
                          : p.stamina >= 55
                          ? 'text-amber-300'
                          : 'text-rose-400 font-semibold'
                      }
                    >
                      {Math.round(p.stamina)}%
                    </span>
                    {!injured && (riskMeta.tier === 'high' || riskMeta.tier === 'critical') && (
                      <div className="text-[10px] font-sans text-rose-400">
                        CT {riskMeta.label.toLowerCase()}
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 px-2 text-right text-slate-200">
                    {p.stats.goals} / {p.stats.assists}
                  </td>
                  <td className="py-2.5 px-2 text-right text-slate-300">
                    {isUserAvatar ? (
                      <span className="font-sans font-medium text-emerald-400" title="Cầu thủ Tôi không hưởng lương">
                        Miễn phí
                      </span>
                    ) : (
                      `€${p.wage}k`
                    )}
                  </td>
                  <td className="py-2.5 pl-2 text-right font-sans whitespace-nowrap">
                    {isUserAvatar ? (
                      editingAvatarName ? (
                        <div className="inline-flex items-center gap-1.5">
                          <input
                            type="text"
                            maxLength={32}
                            value={avatarNameDraft}
                            onChange={(e) => setAvatarNameDraft(e.target.value)}
                            aria-label="Đổi tên cầu thủ Tôi"
                            className="w-32 bg-[#0B1117] border border-emerald-500/60 rounded px-2 py-1 text-[11px] text-white outline-none"
                          />
                          <button
                            type="button"
                            onClick={handleCommitAvatarRename}
                            className="px-2 py-1 rounded text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                          >
                            Lưu
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingAvatarName(false)}
                            className="px-2 py-1 rounded text-[11px] bg-[#1A2533] text-slate-300 hover:text-white cursor-pointer"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setAvatarNameDraft(p.name);
                            setEditingAvatarName(true);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium bg-[#1A2533] hover:bg-[#243447] text-amber-300 cursor-pointer transition-colors"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Đổi tên</span>
                        </button>
                      )
                    ) : isConfirming ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleConfirmRelease(p.id)}
                          aria-label={`Xác nhận thanh lý ${p.name}`}
                          className="px-2 py-1 rounded text-[11px] font-semibold bg-rose-600 hover:bg-rose-500 text-white cursor-pointer transition-colors"
                        >
                          Xác nhận
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmReleaseId(null)}
                          className="px-2 py-1 rounded text-[11px] font-medium bg-[#1A2533] text-slate-300 hover:text-white cursor-pointer transition-colors"
                        >
                          Hủy
                        </button>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onToggleTransferListed(p.id)}
                          className={`px-2 py-1 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                            p.transferListed
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                              : 'bg-[#1A2533] text-slate-400 hover:text-white'
                          }`}
                        >
                          {p.transferListed ? 'Đang rao' : 'Rao bán'}
                        </button>
                        <button
                          type="button"
                          disabled={!releaseCheck.allowed}
                          title={releaseCheck.allowed ? 'Thanh lý hợp đồng vô thời hạn' : releaseCheck.reason}
                          onClick={() => setConfirmReleaseId(p.id)}
                          aria-label={`Thanh lý ${p.name}`}
                          className="px-2 py-1 rounded text-[11px] font-medium bg-rose-950/60 text-rose-300 border border-rose-500/30 hover:bg-rose-600 hover:text-white disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
                        >
                          Thanh lý
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
