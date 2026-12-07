import React, { useEffect, useState } from 'react';
import { CLUB_TEMPLATES } from '../game/data';
import { GameSaveState, SpecificPosition } from '../game/types';
import { ClubCrest } from './ClubCrest';

interface TitleScreenProps {
  existingSave: GameSaveState | null;
  onStartNewCareer: (clubId: string, userPlayerName?: string, userPlayerPosition?: SpecificPosition) => void;
  onContinueCareer: () => void;
}

const FEATURED_CLUBS = CLUB_TEMPLATES.filter((c) => c.division === 3 && c.featuredPlayable);

const USER_POSITION_OPTIONS: { value: SpecificPosition; label: string }[] = [
  { value: 'ST', label: 'ST · Tiền đạo' },
  { value: 'LW', label: 'LW · Cánh trái' },
  { value: 'RW', label: 'RW · Cánh phải' },
  { value: 'AM', label: 'AM · Hộ công' },
  { value: 'CM', label: 'CM · Tiền vệ trung tâm' },
  { value: 'DM', label: 'DM · Tiền vệ trụ' },
  { value: 'CB', label: 'CB · Trung vệ' },
  { value: 'LB', label: 'LB · Hậu vệ trái' },
  { value: 'RB', label: 'RB · Hậu vệ phải' },
  { value: 'GK', label: 'GK · Thủ môn' },
];

export const TitleScreen: React.FC<TitleScreenProps> = ({
  existingSave,
  onStartNewCareer,
  onContinueCareer,
}) => {
  const [selectedClubId, setSelectedClubId] = useState<string>(FEATURED_CLUBS[0].id);
  const [userPlayerName, setUserPlayerName] = useState<string>('');
  const [userPlayerPos, setUserPlayerPos] = useState<SpecificPosition>('ST');
  const [imgFailed, setImgFailed] = useState(false);

  const selectedClub =
    FEATURED_CLUBS.find((c) => c.id === selectedClubId) ?? FEATURED_CLUBS[0];

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'SELECT') return;
        e.preventDefault();
        onStartNewCareer(selectedClubId, userPlayerName, userPlayerPos);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [selectedClubId, userPlayerName, userPlayerPos, onStartNewCareer]);

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#080D12] text-[#E6EDF3] flex flex-col justify-between">
      {/* Full-bleed illustrated key-art stadium backdrop */}
      {!imgFailed ? (
        <img
          src="/src/assets/images/title_stadium_bg_1795964411317.jpg"
          alt="Sân vận động bóng đá dưới ánh đèn pha về đêm từ góc nhìn khu kỹ thuật huấn luyện viên"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="absolute inset-0 h-full w-full object-cover object-center opacity-75"
        />
      ) : (
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 72% 45%, #165232 0%, #0D231A 45%, #080D12 100%)',
          }}
        />
      )}

      {/* Measured contrast scrim concentrating calm negative space on the left */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(95deg, rgba(8,13,18,0.96) 0%, rgba(8,13,18,0.88) 46%, rgba(8,13,18,0.42) 78%, rgba(8,13,18,0.68) 100%)',
        }}
      />

      {/* Main Content anchored in left-half negative space */}
      <main className="relative z-10 flex-1 flex items-center px-6 py-8 md:px-14 lg:px-20 max-w-7xl w-full">
        <div className="w-full max-w-xl space-y-6">
          {/* Bespoke Inline SVG Title Lockup */}
          <div className="space-y-3">
            <svg
              viewBox="0 0 460 92"
              className="w-full max-w-[440px] h-auto"
              role="img"
              aria-label="Chỉ Huy Sân Cỏ"
            >
              {/* Tactile pitch emblem */}
              <g transform="translate(2, 10)">
                <rect
                  x="0"
                  y="0"
                  width="54"
                  height="70"
                  rx="4"
                  fill="#0F3D26"
                  stroke="#10B981"
                  strokeWidth="2"
                />
                <line x1="0" y1="35" x2="54" y2="35" stroke="#E6EDF3" strokeOpacity="0.6" strokeWidth="1.5" />
                <circle cx="27" cy="35" r="9" stroke="#E6EDF3" strokeOpacity="0.6" strokeWidth="1.5" fill="none" />
                <rect x="13" y="0" width="28" height="12" stroke="#E6EDF3" strokeOpacity="0.6" strokeWidth="1.5" fill="none" />
                <rect x="13" y="58" width="28" height="12" stroke="#E6EDF3" strokeOpacity="0.6" strokeWidth="1.5" fill="none" />
                <circle cx="27" cy="21" r="3.5" fill="#FBBF24" />
                <path d="M16 49 L27 28 L38 49" stroke="#10B981" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </g>
              <text
                x="72"
                y="49"
                fill="#F8FAFC"
                fontSize="44"
                fontWeight="800"
                fontFamily="Barlow Condensed, sans-serif"
                letterSpacing="1.5"
              >
                CHỈ HUY SÂN CỎ
              </text>
              <text
                x="74"
                y="74"
                fill="#94A3B8"
                fontSize="14"
                fontWeight="600"
                fontFamily="Plus Jakarta Sans, sans-serif"
                letterSpacing="2.2"
              >
                QUẢN LÝ CHIẾN THUẬT & CHUYỂN NHƯỢNG
              </text>
            </svg>
          </div>

          {/* Club Picker */}
          <div className="space-y-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-300 tracking-wide">
                Chọn CLB Giải Hạng 3 khởi đầu
              </h2>
              <span className="text-xs text-emerald-400/90">
                Hạng 3 → Hạng 2 → Hạng 1 · 30 CLB
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5" role="radiogroup" aria-label="Chọn câu lạc bộ">
              {FEATURED_CLUBS.map((club) => {
                const active = club.id === selectedClubId;
                return (
                  <button
                    key={club.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setSelectedClubId(club.id)}
                    className={`text-left p-3 rounded-lg border transition-all duration-150 flex items-center gap-3 cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-400 ${
                      active
                        ? 'bg-[#13222E] border-emerald-500 shadow-[0_0_0_1px_rgba(16,185,129,0.35)]'
                        : 'bg-[#0F1720]/85 border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <ClubCrest club={club} size={40} />
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-sm text-slate-100 truncate">
                        {club.name}
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5 flex items-center gap-1.5 font-mono-num">
                        <span>OVR {club.avgOvr}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-emerald-400">€{club.budget}M</span>
                        <span aria-hidden="true">·</span>
                        <span>{club.formation}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 truncate mt-0.5">
                        Mục tiêu: {club.boardExpectation}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* User Avatar Player ("Tôi") Setup */}
          <div className="bg-[#0F1720]/90 border border-slate-800 rounded-lg p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <label htmlFor="user-player-name-input" className="text-xs font-semibold text-slate-200">
                Cầu thủ &ldquo;Tôi&rdquo; trong đội hình
              </label>
              <span className="text-[11px] font-mono-num text-amber-300">
                OVR 70 → 110 · Tuổi 23 ∞ · Miễn lương · Phát triển chậm
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                id="user-player-name-input"
                type="text"
                maxLength={32}
                value={userPlayerName}
                onChange={(e) => setUserPlayerName(e.target.value)}
                placeholder="Nhập tên của bạn (mặc định: Tôi)"
                className="sm:col-span-7 bg-[#080D12] border border-slate-700 focus:border-emerald-500 rounded-md px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none"
              />
              <select
                aria-label="Chọn vị trí cầu thủ của bạn"
                value={userPlayerPos}
                onChange={(e) => setUserPlayerPos(e.target.value as SpecificPosition)}
                className="sm:col-span-5 bg-[#080D12] border border-slate-700 focus:border-emerald-500 rounded-md px-2.5 py-2 text-xs text-slate-200 outline-none cursor-pointer"
              >
                {USER_POSITION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              data-start="true"
              onClick={() => onStartNewCareer(selectedClub.id, userPlayerName, userPlayerPos)}
              className="px-6 py-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400"
            >
              Bắt Đầu Sự Nghiệp · {selectedClub.shortName}
            </button>

            {existingSave && (
              <button
                type="button"
                onClick={onContinueCareer}
                className="px-5 py-3 rounded-lg bg-[#16202B] hover:bg-[#1E2C3B] border border-slate-700 text-slate-100 font-medium text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-400"
              >
                Tiếp Tục (Mùa {existingSave.seasonNumber} · Vòng {Math.min(18, existingSave.currentRound)})
              </button>
            )}
          </div>
        </div>
      </main>

      {/* Clean single-line control hint in bottom safe margin */}
      <footer className="relative z-10 px-6 md:px-14 lg:px-20 py-4 text-xs text-slate-400 flex items-center justify-between">
        <span>Enter / Space để bắt đầu · Lưu tự động trên trình duyệt</span>
        <span className="hidden sm:inline text-slate-500">Hệ Thống 3 Hạng Đấu · Hạng 3 → Hạng 1</span>
      </footer>
    </div>
  );
};
