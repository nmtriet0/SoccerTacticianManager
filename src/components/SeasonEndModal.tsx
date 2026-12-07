import React from 'react';
import { Trophy } from 'lucide-react';
import { DIVISION_LABELS } from '../game/data';
import { computeStandings } from '../game/matchEngine';
import { Club, DivisionLevel, GameSaveState } from '../game/types';
import { ClubCrest } from './ClubCrest';

interface SeasonEndModalProps {
  save: GameSaveState;
  userClub: Club;
  onStartNextSeason: () => void;
  onReturnToTitle: () => void;
}

export const SeasonEndModal: React.FC<SeasonEndModalProps> = ({
  save,
  userClub,
  onStartNextSeason,
  onReturnToTitle,
}) => {
  const divClubs = save.clubs.filter((c) => c.division === userClub.division);
  const divFixtures = save.fixtures.filter((f) => f.division === userClub.division);
  const standings = computeStandings(divClubs, divFixtures);
  const champion = divClubs.find((c) => c.id === standings[0]?.clubId) ?? userClub;
  const userRank = standings.findIndex((r) => r.clubId === userClub.id) + 1;
  const userRow = standings[userRank - 1];
  const achievedGoal = userRank <= userClub.targetRank;

  const promoted = userClub.division > 1 && userRank <= 2;
  const relegated = userClub.division < 3 && userRank >= 9;
  const nextDiv: DivisionLevel = promoted
    ? ((userClub.division - 1) as DivisionLevel)
    : relegated
    ? ((userClub.division + 1) as DivisionLevel)
    : userClub.division;
  const nextDivBonus = DIVISION_LABELS[nextDiv].seasonBonus;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="season-end-title"
    >
      <div className="bg-[#121A23] border border-[#2A3C50] rounded-xl max-w-md w-full p-6 space-y-5 text-center shadow-2xl">
        <div className="flex flex-col items-center gap-2">
          <div className="w-12 h-12 rounded-full bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-400">
            <Trophy className="w-6 h-6" />
          </div>
          <div className="text-xs font-semibold text-emerald-400">
            {DIVISION_LABELS[userClub.division].name}
          </div>
          <h2 id="season-end-title" className="text-3xl font-display font-bold text-white">
            KẾT THÚC MÙA GIẢI {save.seasonNumber}
          </h2>
          {promoted && (
            <div className="px-3 py-1.5 rounded-md bg-emerald-500/20 border border-emerald-500/40 text-xs font-semibold text-emerald-300">
              CHÚC MỪNG THĂNG HẠNG LÊN {DIVISION_LABELS[nextDiv].name.toUpperCase()}!
            </div>
          )}
          {relegated && (
            <div className="px-3 py-1.5 rounded-md bg-rose-500/20 border border-rose-500/40 text-xs font-semibold text-rose-300">
              Đội bóng phải xuống thi đấu tại {DIVISION_LABELS[nextDiv].name} mùa tới.
            </div>
          )}
          <p className="text-xs text-slate-400">
            {promoted
              ? 'Thành tích xuất sắc giúp đội bóng tiến thêm một bước trên hành trình chinh phục đỉnh cao!'
              : achievedGoal
              ? 'Ban Lãnh Đạo rất hài lòng khi bạn hoàn thành xuất sắc mục tiêu mùa giải!'
              : 'Mùa giải đầy thử thách — hãy tăng cường lực lượng và chiến thuật cho mùa tới.'}
          </p>
        </div>

        <div className="p-4 rounded-lg bg-[#0D141C] border border-[#1E2B3A] flex items-center justify-center gap-3">
          <ClubCrest club={champion} size={40} />
          <div className="text-left">
            <div className="text-[11px] text-amber-400 font-semibold">
              Nhà Vô Địch {DIVISION_LABELS[userClub.division].shortName} · Mùa {save.seasonNumber}
            </div>
            <div className="text-base font-bold text-white">{champion.name}</div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 font-mono-num">
          <div className="p-3 rounded-lg bg-[#0D141C] border border-[#1E2B3A]">
            <div className="text-[11px] text-slate-400 font-sans">Thứ hạng</div>
            <div className="text-2xl font-bold text-white mt-0.5">#{userRank}</div>
          </div>
          <div className="p-3 rounded-lg bg-[#0D141C] border border-[#1E2B3A]">
            <div className="text-[11px] text-slate-400 font-sans">Điểm số</div>
            <div className="text-2xl font-bold text-emerald-400 mt-0.5">{userRow?.points ?? 0}</div>
          </div>
          <div className="p-3 rounded-lg bg-[#0D141C] border border-[#1E2B3A]">
            <div className="text-[11px] text-slate-400 font-sans">Thắng-Hòa-Bại</div>
            <div className="text-base font-bold text-white mt-1.5">
              {userRow?.won ?? 0}-{userRow?.drawn ?? 0}-{userRow?.lost ?? 0}
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-2">
          <button
            type="button"
            data-start="true"
            onClick={onStartNextSeason}
            className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold cursor-pointer"
          >
            Bắt Đầu Mùa {save.seasonNumber + 1} (+€{nextDivBonus.toFixed(1)}M)
          </button>
          <button
            type="button"
            onClick={onReturnToTitle}
            className="w-full sm:w-auto px-4 py-2.5 rounded-lg bg-[#1A2533] hover:bg-[#243447] text-slate-300 text-xs font-medium cursor-pointer whitespace-nowrap"
          >
            Về Màn Hình Chính
          </button>
        </div>
      </div>
    </div>
  );
};
