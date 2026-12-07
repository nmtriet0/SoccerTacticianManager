import React, { useMemo, useState } from 'react';
import { Bookmark, Check, Search, X } from 'lucide-react';
import { DIVISION_LABELS, getPlayerAgePhase, PlayerAgePhase } from '../game/data';
import {
  canSellPlayer,
  createTransferNegotiation,
  evaluateClubFeeOffer,
  evaluateContractTerms,
  getSquadWeeklyWageBill,
} from '../game/transfers';
import {
  Club,
  DivisionLevel,
  GameSaveState,
  IncomingTransferOffer,
  Player,
  PositionGroup,
  SquadRolePromise,
  TransferNegotiation,
} from '../game/types';
import { ClubCrest } from './ClubCrest';

const AGE_PHASE_META: Record<PlayerAgePhase, { label: string; colorClass: string }> = {
  developing: { label: 'Đang phát triển', colorClass: 'text-emerald-400' },
  peak: { label: 'Đỉnh cao', colorClass: 'text-sky-400' },
  declining: { label: 'Suy giảm', colorClass: 'text-rose-400' },
};

interface TransferViewProps {
  save: GameSaveState;
  userClub: Club;
  userSquad: Player[];
  onCompleteBuy: (
    playerId: string,
    fee: number,
    wage: number,
    signingBonus: number
  ) => void;
  onAcceptIncomingOffer: (offerId: string) => void;
  onRejectIncomingOffer: (offerId: string) => void;
  onToggleShortlist: (playerId: string) => void;
  onToggleTransferListed: (playerId: string) => void;
  onOfferPlayerToClubs: (playerId: string) => string;
}

type MarketSubTab = 'market' | 'sell_offers' | 'shortlist' | 'history';

export const TransferView: React.FC<TransferViewProps> = ({
  save,
  userClub,
  userSquad,
  onCompleteBuy,
  onAcceptIncomingOffer,
  onRejectIncomingOffer,
  onToggleShortlist,
  onToggleTransferListed,
  onOfferPlayerToClubs,
}) => {
  const [subTab, setSubTab] = useState<MarketSubTab>('market');
  const [search, setSearch] = useState('');
  const [posFilter, setPosFilter] = useState<PositionGroup | 'ALL'>('ALL');
  const [divFilter, setDivFilter] = useState<DivisionLevel | 'ALL'>('ALL');
  const [ageFilter, setAgeFilter] = useState<'ALL' | 'U22' | 'PRIME' | 'VET'>('ALL');
  const [onlyAffordable, setOnlyAffordable] = useState(false);
  const [sortBy, setSortBy] = useState<'ovr' | 'value_asc' | 'value_desc' | 'age'>('ovr');
  const [inspectedPlayerId, setInspectedPlayerId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Active negotiation modal state
  const [negotiation, setNegotiation] = useState<TransferNegotiation | null>(null);
  const [feeInput, setFeeInput] = useState<number>(0);
  const [sellOnInput, setSellOnInput] = useState<number>(0);
  const [roleInput, setRoleInput] = useState<SquadRolePromise>('starter');
  const [bonusInput, setBonusInput] = useState<number>(0.5);

  const clubsMap = useMemo(() => new Map(save.clubs.map((c) => [c.id, c])), [save.clubs]);
  const shortlistSet = useMemo(() => new Set(save.shortlistIds), [save.shortlistIds]);
  const pendingOffers = save.incomingOffers.filter((o) => o.status === 'pending');

  const marketPlayers = useMemo(() => {
    return save.players
      .filter((p) => p.clubId !== userClub.id)
      .filter((p) => {
        if (subTab === 'shortlist' && !shortlistSet.has(p.id)) return false;
        if (posFilter !== 'ALL' && p.positionGroup !== posFilter) return false;
        if (divFilter !== 'ALL') {
          const pClub = clubsMap.get(p.clubId);
          if (!pClub || pClub.division !== divFilter) return false;
        }
        if (ageFilter === 'U22' && p.age > 22) return false;
        if (ageFilter === 'PRIME' && (p.age < 23 || p.age > 28)) return false;
        if (ageFilter === 'VET' && p.age < 29) return false;
        if (onlyAffordable && p.marketValue > userClub.budget) return false;
        if (search.trim()) {
          const q = search.trim().toLowerCase();
          const clubName = clubsMap.get(p.clubId)?.name.toLowerCase() ?? '';
          if (
            !p.name.toLowerCase().includes(q) &&
            !p.position.toLowerCase().includes(q) &&
            !p.nationality.toLowerCase().includes(q) &&
            !clubName.includes(q)
          ) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'ovr') return b.ovr - a.ovr || a.age - b.age;
        if (sortBy === 'value_asc') return a.marketValue - b.marketValue;
        if (sortBy === 'value_desc') return b.marketValue - a.marketValue;
        return a.age - b.age;
      });
  }, [
    save.players,
    userClub.id,
    userClub.budget,
    subTab,
    shortlistSet,
    posFilter,
    divFilter,
    ageFilter,
    onlyAffordable,
    search,
    sortBy,
    clubsMap,
  ]);

  const inspectedPlayer =
    (inspectedPlayerId && save.players.find((p) => p.id === inspectedPlayerId)) ||
    marketPlayers[0] ||
    null;

  const negPlayer = negotiation
    ? save.players.find((p) => p.id === negotiation.playerId) ?? null
    : null;
  const negSellingClub =
    negotiation?.sellingClubId ? clubsMap.get(negotiation.sellingClubId) ?? null : null;

  const openNegotiation = (player: Player) => {
    const sellingClub = clubsMap.get(player.clubId);
    if (!sellingClub) return;
    const neg = createTransferNegotiation(player, sellingClub, userClub);
    setNegotiation(neg);
    setFeeInput(neg.askingPrice);
    setSellOnInput(0);
    setRoleInput(player.ovr >= 80 ? 'key' : 'starter');
    setBonusInput(Math.min(2, Math.round(player.marketValue * 0.05 * 10) / 10));
  };

  const handleSubmitFeeOffer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!negotiation) return;
    const next = evaluateClubFeeOffer(negotiation, feeInput, sellOnInput, userClub.budget);
    setNegotiation(next);
    if (next.stage === 'club_fee') {
      setFeeInput(next.askingPrice);
    }
  };

  const handleSubmitContract = (e: React.FormEvent) => {
    e.preventDefault();
    if (!negotiation || !negPlayer) return;
    const next = evaluateContractTerms(
      negotiation,
      negPlayer,
      roleInput,
      bonusInput,
      userClub
    );
    setNegotiation(next);
    if (next.stage === 'completed') {
      onCompleteBuy(negPlayer.id, next.agreedFee, negotiation.expectedWage, bonusInput);
      setStatusNotice(
        `Đã ký hợp đồng vô thời hạn với ${negPlayer.name} (Phí €${next.agreedFee.toFixed(1)}M · Lương tự ấn định €${negotiation.expectedWage}k/tuần).`
      );
    }
  };

  const handleOfferSale = (playerId: string) => {
    const msg = onOfferPlayerToClubs(playerId);
    setStatusNotice(msg);
  };

  const weeklyWageBill = getSquadWeeklyWageBill(userSquad);

  return (
    <div className="space-y-5">
      {/* Transfer Header Bar */}
      <div className="bg-[#121A23] border border-[#223040] rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
        <div
          className="flex flex-wrap items-center gap-1 p-1 bg-[#0B1117] rounded-lg border border-[#1E2B3A]"
          role="tablist"
          aria-label="Phân mục chuyển nhượng"
        >
          {(
            [
              ['market', 'Thị trường cầu thủ'],
              ['sell_offers', `Bán & Đề nghị đến (${pendingOffers.length})`],
              ['shortlist', `Theo dõi (${save.shortlistIds.length})`],
              ['history', `Lịch sử (${save.transferHistory.length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={subTab === key}
              onClick={() => setSubTab(key)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                subTab === key
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-5 text-xs font-mono-num">
          <div>
            <span className="text-slate-400 font-sans mr-1.5">Ngân sách:</span>
            <span className="text-base font-bold text-emerald-400">
              €{userClub.budget.toFixed(1)}M
            </span>
          </div>
          <div>
            <span className="text-slate-400 font-sans mr-1.5">Quỹ lương:</span>
            <span className="text-slate-200 font-semibold">€{weeklyWageBill}k/tuần</span>
          </div>
          <div>
            <span className="text-slate-400 font-sans mr-1.5">Quân số:</span>
            <span className="text-slate-200 font-semibold">{userSquad.length}</span>
          </div>
        </div>
      </div>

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

      {/* MARKET & SHORTLIST TABS */}
      {(subTab === 'market' || subTab === 'shortlist') && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left 8 Cols: Filter + Player Table */}
          <div className="xl:col-span-8 bg-[#121A23] border border-[#223040] rounded-lg p-4 space-y-4">
            {/* Search & Filter Toolbar */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[140px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm tên, CLB, quốc tịch..."
                  aria-label="Tìm kiếm cầu thủ"
                  className="w-full pl-8 pr-2.5 py-1.5 bg-[#0B1117] border border-[#263649] rounded-md text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                />
              </div>

              {/* Position Filter */}
              <div className="flex items-center gap-0.5 p-0.5 bg-[#0B1117] border border-[#1E2B3A] rounded-md shrink-0">
                {(['ALL', 'GK', 'DEF', 'MID', 'FWD'] as const).map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    onClick={() => setPosFilter(pos)}
                    className={`px-2 py-1 rounded text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                      posFilter === pos
                        ? 'bg-[#1F2E40] text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {pos === 'ALL' ? 'Tất cả' : pos}
                  </button>
                ))}
              </div>

              <select
                value={divFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setDivFilter(val === 'ALL' ? 'ALL' : (parseInt(val, 10) as DivisionLevel));
                }}
                aria-label="Lọc theo hạng đấu"
                className="bg-[#0B1117] border border-[#263649] rounded-md px-2 py-1.5 text-xs text-slate-200 cursor-pointer shrink-0"
              >
                <option value="ALL">Mọi hạng</option>
                <option value="3">Hạng 3</option>
                <option value="2">Hạng 2</option>
                <option value="1">Hạng 1</option>
              </select>

              <select
                value={ageFilter}
                onChange={(e) => setAgeFilter(e.target.value as typeof ageFilter)}
                aria-label="Lọc theo độ tuổi"
                className="bg-[#0B1117] border border-[#263649] rounded-md px-2 py-1.5 text-xs text-slate-200 cursor-pointer shrink-0"
              >
                <option value="ALL">Mọi tuổi</option>
                <option value="U22">Trẻ (≤22)</option>
                <option value="PRIME">Đỉnh cao (23–28)</option>
                <option value="VET">Kinh nghiệm (≥29)</option>
              </select>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                aria-label="Sắp xếp cầu thủ"
                className="bg-[#0B1117] border border-[#263649] rounded-md px-2 py-1.5 text-xs text-slate-200 cursor-pointer shrink-0"
              >
                <option value="ovr">OVR cao nhất</option>
                <option value="value_asc">Giá rẻ nhất</option>
                <option value="value_desc">Giá cao nhất</option>
                <option value="age">Trẻ nhất</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyAffordable}
                  onChange={(e) => setOnlyAffordable(e.target.checked)}
                  className="accent-emerald-500 rounded"
                />
                <span>Trong tầm ngân sách (≤ €{userClub.budget.toFixed(1)}M)</span>
              </label>
              <span className="text-slate-500 ml-auto">
                <span className="font-mono-num text-slate-300">{marketPlayers.length}</span> cầu thủ phù hợp
              </span>
            </div>

            {/* Market Table */}
            {marketPlayers.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-400">
                {subTab === 'shortlist'
                  ? 'Danh sách theo dõi đang trống. Nhấn biểu tượng lưu ở Thị trường cầu thủ để theo dõi mục tiêu.'
                  : 'Không tìm thấy cầu thủ nào khớp bộ lọc hiện tại.'}
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-slate-400 border-b border-[#1E2B3A] sticky top-0 bg-[#121A23] z-10">
                    <tr>
                      <th className="py-2 pr-2 font-medium">Cầu thủ</th>
                      <th className="py-2 px-2 font-medium">VT</th>
                      <th className="py-2 px-2 font-medium text-right">Tuổi</th>
                      <th className="py-2 px-2 font-medium text-right">OVR</th>
                      <th className="py-2 px-2 font-medium text-right">Định giá</th>
                      <th className="py-2 pl-2 font-medium text-right">Hành động</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1A2532]">
                    {marketPlayers.slice(0, 60).map((p) => {
                      const club = clubsMap.get(p.clubId);
                      const isSelected = inspectedPlayer?.id === p.id;
                      const isShortlisted = shortlistSet.has(p.id);
                      const ovrDelta = p.ovrChange ?? 0;
                      return (
                        <tr
                          key={p.id}
                          onClick={() => setInspectedPlayerId(p.id)}
                          className={`transition-colors cursor-pointer ${
                            isSelected ? 'bg-[#1A2837]' : 'hover:bg-[#16212D]'
                          }`}
                        >
                          <td className="py-2.5 pr-2">
                            <div className="font-medium text-slate-100">{p.name}</div>
                            <div className="text-[11px] text-slate-400">
                              {club ? `${club.name} (${DIVISION_LABELS[club.division].shortName})` : 'CLB giải đấu'} · {p.nationality}
                            </div>
                          </td>
                          <td className="py-2.5 px-2 font-mono-num text-slate-300 font-semibold">
                            {p.position}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono-num text-slate-300">
                            {p.age}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono-num font-bold text-white whitespace-nowrap">
                            {p.ovr}
                            {ovrDelta !== 0 && (
                              <span
                                className={`ml-1 text-[10px] font-semibold ${
                                  ovrDelta > 0 ? 'text-emerald-400' : 'text-rose-400'
                                }`}
                              >
                                {ovrDelta > 0 ? `+${ovrDelta}▲` : `${ovrDelta}▼`}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono-num text-slate-200">
                            €{p.marketValue.toFixed(1)}M
                          </td>
                          <td
                            className="py-2.5 pl-2 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onToggleShortlist(p.id)}
                                aria-label={`${isShortlisted ? 'Bỏ theo dõi' : 'Theo dõi'} ${p.name}`}
                                className={`p-1.5 rounded border transition-colors cursor-pointer ${
                                  isShortlisted
                                    ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                                    : 'border-[#263649] text-slate-400 hover:text-white'
                                }`}
                              >
                                <Bookmark className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openNegotiation(p)}
                                aria-label={`Đàm phán mua ${p.name}`}
                                className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                              >
                                Đàm phán
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Right 4 Cols: Scout Report Inspector */}
          <div className="xl:col-span-4 bg-[#121A23] border border-[#223040] rounded-lg p-5 space-y-5">
            {inspectedPlayer ? (
              <>
                <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#1E2B3A]">
                  <div>
                    <div className="text-xs text-slate-400">
                      {clubsMap.get(inspectedPlayer.clubId)?.name ?? 'CLB giải đấu'} · {inspectedPlayer.nationality}
                    </div>
                    <h3 className="text-2xl font-display font-bold text-white mt-0.5">
                      {inspectedPlayer.name}
                    </h3>
                    <div className="text-xs text-slate-400 mt-1">
                      <span className="font-mono-num">
                        {inspectedPlayer.position} · {inspectedPlayer.age} tuổi
                      </span>{' '}
                      · Chân thuận: {inspectedPlayer.preferredFoot} ·{' '}
                      <span className={AGE_PHASE_META[getPlayerAgePhase(inspectedPlayer)].colorClass}>
                        {AGE_PHASE_META[getPlayerAgePhase(inspectedPlayer)].label}
                      </span>
                    </div>
                  </div>
                  <div className="text-right font-mono-num">
                    <div className="text-3xl font-display font-bold text-white leading-none">
                      {inspectedPlayer.ovr}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      OVR
                      {(inspectedPlayer.ovrChange ?? 0) !== 0 && (
                        <span
                          className={`ml-1 font-semibold ${
                            (inspectedPlayer.ovrChange ?? 0) > 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {(inspectedPlayer.ovrChange ?? 0) > 0
                            ? `+${inspectedPlayer.ovrChange}▲`
                            : `${inspectedPlayer.ovrChange}▼`}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* 6 Core Attributes with Progress Bars */}
                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-slate-300">Hồ sơ chuyên môn</div>
                  {(
                    [
                      ['Tốc độ', inspectedPlayer.attributes.pace],
                      ['Dứt điểm', inspectedPlayer.attributes.shooting],
                      ['Chuyền bóng', inspectedPlayer.attributes.passing],
                      ['Rê bóng', inspectedPlayer.attributes.dribbling],
                      ['Phòng ngự', inspectedPlayer.attributes.defending],
                      ['Thể lực', inspectedPlayer.attributes.physical],
                    ] as const
                  ).map(([label, val]) => (
                    <div key={label} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-400">{label}</span>
                        <span className="font-mono-num font-semibold text-white">{val}</span>
                      </div>
                      <div className="h-1.5 bg-[#0B1117] rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            val >= 82
                              ? 'bg-emerald-500'
                              : val >= 70
                              ? 'bg-sky-500'
                              : 'bg-slate-500'
                          }`}
                          style={{ width: `${val}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Contract & Valuation */}
                <div className="pt-3 border-t border-[#1E2B3A] grid grid-cols-2 gap-3 text-xs font-mono-num">
                  <div>
                    <div className="text-slate-400 font-sans">Giá trị thị trường</div>
                    <div className="text-base font-bold text-white mt-0.5">
                      €{inspectedPlayer.marketValue.toFixed(1)}M
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400 font-sans">Lương tự ấn định</div>
                    <div className="text-base font-bold text-white mt-0.5">
                      €{inspectedPlayer.wage}k / tuần
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400 font-sans">Vị trí phụ</div>
                    <div className="text-slate-200 mt-0.5">
                      {inspectedPlayer.secondaryPositions.length > 0
                        ? inspectedPlayer.secondaryPositions.join(', ')
                        : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400 font-sans">Hợp đồng</div>
                    <div className="text-emerald-300 font-sans font-medium mt-0.5">
                      Vô thời hạn
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => openNegotiation(inspectedPlayer)}
                  className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  Mở Bàn Đàm Phán Chuyển Nhượng
                </button>
              </>
            ) : (
              <div className="py-10 text-center text-xs text-slate-400">
                Chọn một cầu thủ trong danh sách để xem báo cáo tuyển trạch chi tiết.
              </div>
            )}
          </div>
        </div>
      )}

      {/* SELL & INCOMING OFFERS TAB */}
      {subTab === 'sell_offers' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Incoming Bids from AI Clubs */}
          <div className="lg:col-span-5 bg-[#121A23] border border-[#223040] rounded-lg p-5 space-y-4">
            <h3 className="text-base font-display font-bold text-white">
              Đề Nghị Mua Từ CLB Khác ({pendingOffers.length})
            </h3>
            {pendingOffers.length === 0 ? (
              <p className="text-xs text-slate-400 py-6">
                Chưa có đề nghị mua nào. Hãy chọn cầu thủ bên phải và nhấn “Chào bán ngay” để thu hút lời đề nghị từ các CLB khác.
              </p>
            ) : (
              <div className="space-y-3">
                {pendingOffers.map((offer: IncomingTransferOffer) => {
                  const player = userSquad.find((p) => p.id === offer.playerId);
                  const buyer = clubsMap.get(offer.buyingClubId);
                  if (!player || !buyer) return null;
                  const sellCheck = canSellPlayer(userSquad, player.id);

                  return (
                    <div
                      key={offer.id}
                      className="p-3.5 rounded-lg bg-[#0D141C] border border-[#223244] space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ClubCrest club={buyer} size={30} />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-white truncate">
                              {buyer.name} hỏi mua
                            </div>
                            <div className="text-xs text-slate-400 truncate">
                              {player.name} ({player.position} · OVR {player.ovr})
                            </div>
                          </div>
                        </div>
                        <div className="text-right font-mono-num shrink-0">
                          <div className="text-base font-bold text-emerald-400">
                            €{offer.offerAmount.toFixed(1)}M
                          </div>
                          <div className="text-[10px] text-slate-400">
                            Định giá €{player.marketValue.toFixed(1)}M
                          </div>
                        </div>
                      </div>

                      {!sellCheck.allowed && (
                        <div className="text-[11px] text-amber-300">{sellCheck.reason}</div>
                      )}

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={!sellCheck.allowed}
                          onClick={() => {
                            onAcceptIncomingOffer(offer.id);
                            setStatusNotice(
                              `Đã bán ${player.name} cho ${buyer.name} với giá €${offer.offerAmount.toFixed(1)}M.`
                            );
                          }}
                          className="flex-1 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer"
                        >
                          Chấp nhận bán
                        </button>
                        <button
                          type="button"
                          onClick={() => onRejectIncomingOffer(offer.id)}
                          className="flex-1 py-1.5 rounded bg-[#1B2635] hover:bg-[#253447] text-slate-300 text-xs font-medium cursor-pointer"
                        >
                          Từ chối
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* User Squad Sell Manager */}
          <div className="lg:col-span-7 bg-[#121A23] border border-[#223040] rounded-lg p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-display font-bold text-white">
                Quản Lý Rao Bán Cầu Thủ Đội Nhà
              </h3>
              <span className="text-xs text-slate-400">Tối thiểu giữ lại 14 cầu thủ</span>
            </div>

            <div className="overflow-x-auto max-h-[500px] overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-slate-400 border-b border-[#1E2B3A] sticky top-0 bg-[#121A23]">
                  <tr>
                    <th className="py-2 pr-2 font-medium">Cầu thủ</th>
                    <th className="py-2 px-2 font-medium">VT</th>
                    <th className="py-2 px-2 font-medium text-right">OVR</th>
                    <th className="py-2 px-2 font-medium text-right">Giá trị</th>
                    <th className="py-2 px-2 font-medium text-right">Trạng thái</th>
                    <th className="py-2 pl-2 font-medium text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1A2532]">
                  {[...userSquad]
                    .sort((a, b) => b.ovr - a.ovr)
                    .map((p) => (
                      <tr key={p.id}>
                        <td className="py-2.5 pr-2 font-medium text-slate-100">
                          {p.name}
                          <span className="text-slate-500 ml-1.5 font-mono-num">({p.age})</span>
                        </td>
                        <td className="py-2.5 px-2 font-mono-num text-slate-300">{p.position}</td>
                        <td className="py-2.5 px-2 text-right font-mono-num font-bold text-white">
                          {p.ovr}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono-num text-slate-200">
                          €{p.marketValue.toFixed(1)}M
                        </td>
                        <td className="py-2.5 px-2 text-right">
                          <span
                            className={
                              p.transferListed ? 'text-amber-300 font-medium' : 'text-slate-500'
                            }
                          >
                            {p.transferListed ? 'Đang rao bán' : 'Giữ lại'}
                          </span>
                        </td>
                        <td className="py-2.5 pl-2 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onToggleTransferListed(p.id)}
                              className="px-2 py-1 rounded bg-[#1A2533] hover:bg-[#243447] text-slate-200 text-[11px] cursor-pointer whitespace-nowrap"
                            >
                              {p.transferListed ? 'Gỡ rao bán' : 'Rao bán'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOfferSale(p.id)}
                              className="px-2 py-1 rounded bg-amber-600/80 hover:bg-amber-500 text-white text-[11px] font-medium cursor-pointer whitespace-nowrap"
                            >
                              Chào bán ngay
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* HISTORY TAB */}
      {subTab === 'history' && (
        <div className="bg-[#121A23] border border-[#223040] rounded-lg p-5">
          <h3 className="text-base font-display font-bold text-white mb-4">
            Sổ Cái Giao Dịch Chuyển Nhượng Mùa {save.seasonNumber}
          </h3>
          {save.transferHistory.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">
              Chưa có thương vụ mua bán nào được hoàn tất trong mùa giải này.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-slate-400 border-b border-[#1E2B3A]">
                  <tr>
                    <th className="py-2 pr-2 font-medium">Vòng</th>
                    <th className="py-2 px-2 font-medium">Loại</th>
                    <th className="py-2 px-2 font-medium">Cầu thủ</th>
                    <th className="py-2 px-2 font-medium">Từ CLB</th>
                    <th className="py-2 px-2 font-medium">Đến CLB</th>
                    <th className="py-2 pl-2 font-medium text-right">Mức phí</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1A2532] font-mono-num">
                  {save.transferHistory.map((rec) => (
                    <tr key={rec.id}>
                      <td className="py-2.5 pr-2 text-slate-400">V{rec.round}</td>
                      <td className="py-2.5 px-2 font-sans">
                        <span
                          className={
                            rec.type === 'buy'
                              ? 'text-emerald-400 font-semibold'
                              : rec.type === 'release'
                              ? 'text-rose-400 font-semibold'
                              : 'text-amber-300 font-semibold'
                          }
                        >
                          {rec.type === 'buy' ? 'Mua vào' : rec.type === 'release' ? 'Thanh lý' : 'Bán ra'}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 font-sans font-medium text-white">
                        {rec.playerName} <span className="text-slate-500">({rec.position})</span>
                      </td>
                      <td className="py-2.5 px-2 font-sans text-slate-300">{rec.fromClubName}</td>
                      <td className="py-2.5 px-2 font-sans text-slate-300">{rec.toClubName}</td>
                      <td className="py-2.5 pl-2 text-right font-semibold text-white">
                        {rec.type === 'release' ? '—' : `€${rec.fee.toFixed(1)}M`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* MULTI-STAGE TRANSFER NEGOTIATION MODAL */}
      {negotiation && negPlayer && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="negotiation-title"
        >
          <div className="bg-[#121A23] border border-[#2B3D52] rounded-xl max-w-lg w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#1E2B3A]">
              <div>
                <div className="text-xs text-emerald-400 font-medium">
                  {negotiation.stage === 'club_fee'
                    ? 'Bước 1 / 2 · Đàm phán phí chuyển nhượng'
                    : negotiation.stage === 'player_contract'
                    ? 'Bước 2 / 2 · Đàm phán hợp đồng cá nhân'
                    : negotiation.stage === 'completed'
                    ? 'Thương vụ hoàn tất'
                    : 'Đàm phán đổ vỡ'}
                </div>
                <h3 id="negotiation-title" className="text-2xl font-display font-bold text-white mt-0.5">
                  {negPlayer.name} ({negPlayer.position} · OVR {negPlayer.ovr})
                </h3>
                <div className="text-xs text-slate-400 mt-0.5 font-mono-num">
                  CLB hiện tại: {negSellingClub?.name ?? 'CLB giải đấu'} · Ngân sách còn: €{userClub.budget.toFixed(1)}M
                </div>
              </div>
              <button
                type="button"
                onClick={() => setNegotiation(null)}
                aria-label="Đóng hộp thoại đàm phán"
                className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-[#1D2A38] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Stage 1: Club Fee Negotiation */}
            {negotiation.stage === 'club_fee' && (
              <form onSubmit={handleSubmitFeeOffer} className="space-y-4">
                <div className="p-3.5 rounded-lg bg-[#0D141C] border border-[#1F2E40] text-xs text-slate-200 leading-relaxed">
                  {negotiation.clubFeedback}
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="fee-offer-input" className="block text-xs text-slate-300">
                      Phí đề nghị (€ Triệu)
                    </label>
                    <input
                      id="fee-offer-input"
                      type="number"
                      step="0.1"
                      min="0.1"
                      max={Math.max(1, userClub.budget)}
                      value={feeInput}
                      onChange={(e) => setFeeInput(parseFloat(e.target.value) || 0)}
                      className="w-full px-3 py-2 rounded-md bg-[#0B1117] border border-[#2B3D52] text-sm font-mono-num font-semibold text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="sellon-input" className="block text-xs text-slate-300">
                      Điều khoản bán lại (%)
                    </label>
                    <input
                      id="sellon-input"
                      type="number"
                      step="1"
                      min="0"
                      max="25"
                      value={sellOnInput}
                      onChange={(e) => setSellOnInput(parseInt(e.target.value, 10) || 0)}
                      className="w-full px-3 py-2 rounded-md bg-[#0B1117] border border-[#2B3D52] text-sm font-mono-num font-semibold text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-400 font-mono-num">
                  <span>Yêu cầu hiện tại: €{negotiation.askingPrice.toFixed(1)}M</span>
                  <span>Lượt còn lại: {negotiation.roundsRemaining} / 3</span>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setNegotiation(null)}
                    className="px-4 py-2 rounded-lg bg-[#1A2533] hover:bg-[#243447] text-xs font-medium text-slate-300 cursor-pointer"
                  >
                    Rút lui
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
                  >
                    Gửi Đề Nghị Phí
                  </button>
                </div>
              </form>
            )}

            {/* Stage 2: Player Personal Contract Terms */}
            {negotiation.stage === 'player_contract' && (
              <form onSubmit={handleSubmitContract} className="space-y-4">
                <div className="p-3.5 rounded-lg bg-[#0D141C] border border-[#1F2E40] text-xs text-slate-200 leading-relaxed space-y-1">
                  <div className="text-emerald-400 font-medium">{negotiation.clubFeedback}</div>
                  <div>{negotiation.playerFeedback}</div>
                </div>

                {/* Fixed terms decided by player & indefinite contract */}
                <div className="grid grid-cols-2 gap-3 p-3.5 rounded-lg bg-[#0B1117] border border-[#1E2B3A]">
                  <div>
                    <div className="text-[11px] text-slate-400">Lương do cầu thủ ấn định</div>
                    <div className="text-base font-mono-num font-bold text-amber-300 mt-0.5">
                      €{negotiation.expectedWage}k / tuần
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Cầu thủ tự quyết định mức lương
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Thời hạn hợp đồng</div>
                    <div className="text-base font-semibold text-emerald-400 mt-0.5">
                      Vô thời hạn
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Ở lại đến khi bán hoặc thanh lý
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="bonus-offer-input" className="block text-xs text-slate-300">
                      Phí lót tay (€ Triệu)
                    </label>
                    <input
                      id="bonus-offer-input"
                      type="number"
                      step="0.1"
                      min="0"
                      max="15"
                      value={bonusInput}
                      onChange={(e) => setBonusInput(parseFloat(e.target.value) || 0)}
                      className="w-full px-3 py-2 rounded-md bg-[#0B1117] border border-[#2B3D52] text-sm font-mono-num font-semibold text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="role-promise-select" className="block text-xs text-slate-300">
                      Cam kết vai trò
                    </label>
                    <select
                      id="role-promise-select"
                      value={roleInput}
                      onChange={(e) => setRoleInput(e.target.value as SquadRolePromise)}
                      className="w-full px-3 py-2 rounded-md bg-[#0B1117] border border-[#2B3D52] text-xs font-medium text-white cursor-pointer"
                    >
                      <option value="key">Trụ cột không thể thay thế</option>
                      <option value="starter">Đá chính thường xuyên</option>
                      <option value="rotation">Xoay tua đội hình</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-400 font-mono-num">
                  <span>
                    Tổng chi trả ngay: €{(negotiation.agreedFee + bonusInput).toFixed(1)}M
                  </span>
                  <span>Lương ấn định: €{negotiation.expectedWage}k/tuần</span>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setNegotiation(null)}
                    className="px-4 py-2 rounded-lg bg-[#1A2533] hover:bg-[#243447] text-xs font-medium text-slate-300 cursor-pointer"
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
                  >
                    Ký Hợp Đồng Vô Thời Hạn
                  </button>
                </div>
              </form>
            )}

            {/* Stage 3: Completed or Failed */}
            {(negotiation.stage === 'completed' || negotiation.stage === 'failed') && (
              <div className="space-y-4">
                <div
                  className={`p-4 rounded-lg border text-sm leading-relaxed ${
                    negotiation.stage === 'completed'
                      ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-200'
                      : 'bg-rose-950/40 border-rose-500/50 text-rose-200'
                  }`}
                >
                  {negotiation.stage === 'completed' ? (
                    <div className="flex items-start gap-2.5">
                      <Check className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                      <span>{negotiation.playerFeedback}</span>
                    </div>
                  ) : (
                    <span>
                      {negotiation.clubFeedback.includes('chấm dứt')
                        ? negotiation.clubFeedback
                        : negotiation.playerFeedback}
                    </span>
                  )}
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setNegotiation(null)}
                    className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
                  >
                    Đóng
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
