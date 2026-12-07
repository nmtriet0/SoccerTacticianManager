import React from 'react';
import { ArrowRight, Calendar, Shield, TrendingUp, Users, Wallet } from 'lucide-react';
import { DIVISION_LABELS, FORMATIONS, isPlayerInjured, MENTALITY_LABELS } from '../game/data';
import { computeStandings } from '../game/matchEngine';
import { evaluateTactics } from '../game/tactics';
import { getSquadWeeklyWageBill } from '../game/transfers';
import { ActiveTab, Club, Fixture, GameSaveState, Player } from '../game/types';
import { ClubCrest } from './ClubCrest';

interface DashboardViewProps {
  save: GameSaveState;
  userClub: Club;
  userSquad: Player[];
  nextFixture: Fixture | null;
  onNavigate: (tab: ActiveTab) => void;
  onStartMatch: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  save,
  userClub,
  userSquad,
  nextFixture,
  onNavigate,
  onStartMatch,
}) => {
  const userDivClubs = save.clubs.filter((c) => c.division === userClub.division);
  const userDivFixtures = save.fixtures.filter((f) => f.division === userClub.division);
  const standings = computeStandings(userDivClubs, userDivFixtures);
  const myRankIdx = standings.findIndex((r) => r.clubId === userClub.id);
  const myStanding = standings[myRankIdx];
  const divLabel = DIVISION_LABELS[userClub.division];
  const myEval = evaluateTactics(userSquad, userClub.tactics);
  const weeklyWage = getSquadWeeklyWageBill(userSquad);
  const pendingOffers = save.incomingOffers.filter((o) => o.status === 'pending');

  const opponentClub = nextFixture
    ? save.clubs.find(
        (c) => c.id === (nextFixture.homeClubId === userClub.id ? nextFixture.awayClubId : nextFixture.homeClubId)
      )
    : null;

  const oppSquad = opponentClub ? save.players.filter((p) => p.clubId === opponentClub.id) : [];
  const oppEval = opponentClub ? evaluateTactics(oppSquad, opponentClub.tactics) : null;
  const oppKeyPlayer = [...oppSquad].sort((a, b) => b.ovr - a.ovr)[0];

  const tiredStarters = userClub.tactics.lineup
    .map((id) => userSquad.find((p) => p.id === id))
    .filter((p): p is Player => Boolean(p && !isPlayerInjured(p) && p.stamina < 72));

  const injuredPlayers = userSquad
    .filter((p) => isPlayerInjured(p))
    .sort((a, b) => (b.injuryRounds ?? 0) - (a.injuryRounds ?? 0));

  const topScorers = [...userSquad]
    .sort((a, b) => b.stats.goals - a.stats.goals || b.ovr - a.ovr)
    .slice(0, 4);

  const isHomeNext = nextFixture ? nextFixture.homeClubId === userClub.id : true;
  const seasonComplete = save.currentRound > 18;

  return (
    <div className="space-y-6">
      {/* KPI Strip — 4 flat tabular metrics */}
      <section aria-label="Chỉ số câu lạc bộ" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#121A23] border border-[#223040] rounded-lg p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Vị trí · {divLabel.shortName}</span>
            <TrendingUp className="w-4 h-4 text-emerald-400" aria-hidden="true" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-display font-bold font-mono-num text-white">
              #{myRankIdx + 1}
            </span>
            <span className="text-xs text-slate-400">
              <span className="font-mono-num">{myStanding?.points ?? 0}</span> điểm · HS{' '}
              <span className="font-mono-num">
                {(myStanding?.goalDifference ?? 0) >= 0
                  ? `+${myStanding?.goalDifference ?? 0}`
                  : myStanding?.goalDifference}
              </span>
            </span>
          </div>
          <div className="mt-1.5 text-xs text-slate-400 truncate">
            Mục tiêu: {userClub.boardExpectation}
          </div>
        </div>

        <div className="bg-[#121A23] border border-[#223040] rounded-lg p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Ngân sách chuyển nhượng</span>
            <Wallet className="w-4 h-4 text-amber-400" aria-hidden="true" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-display font-bold font-mono-num text-emerald-400">
              €{userClub.budget.toFixed(1)}M
            </span>
          </div>
          <div className="mt-1.5 text-xs text-slate-400">
            Quỹ lương: <span className="font-mono-num text-slate-200">€{weeklyWage}k</span> / tuần
          </div>
        </div>

        <div className="bg-[#121A23] border border-[#223040] rounded-lg p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Sức mạnh chiến thuật</span>
            <Shield className="w-4 h-4 text-sky-400" aria-hidden="true" />
          </div>
          <div className="mt-2 flex items-baseline gap-3 font-mono-num">
            <span className="text-3xl font-display font-bold text-white">{myEval.overall}</span>
            <span className="text-xs text-slate-400">
              CÔNG {myEval.attack} · GIỮA {myEval.midfield} · THỦ {myEval.defense}
            </span>
          </div>
          <div className="mt-1.5 text-xs text-slate-400">
            {userClub.tactics.formation} · Ăn ý {myEval.cohesion}%
          </div>
        </div>

        <div className="bg-[#121A23] border border-[#223040] rounded-lg p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Niềm tin Ban Lãnh Đạo</span>
            <Users className="w-4 h-4 text-slate-400" aria-hidden="true" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-display font-bold font-mono-num text-white">
              {save.boardConfidence}%
            </span>
            <span className="text-xs text-slate-400">
              {save.boardConfidence >= 75 ? 'Ổn định' : save.boardConfidence >= 50 ? 'Cần cải thiện' : 'Báo động'}
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full transition-all ${
                save.boardConfidence >= 70
                  ? 'bg-emerald-500'
                  : save.boardConfidence >= 45
                  ? 'bg-amber-500'
                  : 'bg-rose-500'
              }`}
              style={{ width: `${save.boardConfidence}%` }}
            />
          </div>
        </div>
      </section>

      {/* Main 2-Column Command Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Dominant Focal Anchor: Next Match Preview */}
        <section className="lg:col-span-7 bg-[#121A23] border border-[#223040] rounded-lg p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-4 border-b border-[#1E2B3A]">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
                <Calendar className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                <span>
                  {seasonComplete
                    ? `Mùa giải ${save.seasonNumber} đã kết thúc`
                    : `Vòng ${save.currentRound} / 18 · ${isHomeNext ? 'Sân nhà' : 'Sân khách'}`}
                </span>
              </div>
              {nextFixture && opponentClub && (
                <span className="text-xs text-slate-400">
                  Sân {isHomeNext ? userClub.stadium : opponentClub.stadium}
                </span>
              )}
            </div>

            {nextFixture && opponentClub && oppEval ? (
              <div className="py-6 space-y-6">
                {/* Matchup Hero */}
                <div className="grid grid-cols-3 items-center gap-4 text-center">
                  <div className="flex flex-col items-center gap-2">
                    <ClubCrest club={isHomeNext ? userClub : opponentClub} size={58} />
                    <div className="font-semibold text-sm sm:text-base text-white leading-tight">
                      {isHomeNext ? userClub.name : opponentClub.name}
                    </div>
                    <div className="text-xs text-slate-400 font-mono-num">
                      {isHomeNext ? userClub.tactics.formation : opponentClub.tactics.formation} · OVR {isHomeNext ? myEval.overall : oppEval.overall}
                    </div>
                  </div>

                  <div className="flex flex-col items-center">
                    <span className="text-3xl font-display font-bold tracking-wider text-slate-500">
                      VS
                    </span>
                    <span className="mt-1 text-xs text-slate-400">
                      Vòng {nextFixture.round}
                    </span>
                  </div>

                  <div className="flex flex-col items-center gap-2">
                    <ClubCrest club={isHomeNext ? opponentClub : userClub} size={58} />
                    <div className="font-semibold text-sm sm:text-base text-white leading-tight">
                      {isHomeNext ? opponentClub.name : userClub.name}
                    </div>
                    <div className="text-xs text-slate-400 font-mono-num">
                      {isHomeNext ? opponentClub.tactics.formation : userClub.tactics.formation} · OVR {isHomeNext ? oppEval.overall : myEval.overall}
                    </div>
                  </div>
                </div>

                {/* Opponent Tactical Scouting Report */}
                <div className="pt-4 border-t border-[#1E2B3A] grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div>
                    <div className="text-slate-400">Sơ đồ & Lối chơi đối thủ</div>
                    <div className="mt-1 text-slate-100 font-medium">
                      {FORMATIONS[opponentClub.tactics.formation].name}
                    </div>
                    <div className="text-slate-400 mt-0.5">
                      {MENTALITY_LABELS[opponentClub.tactics.mentality].label}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Ngôi sao cần khóa chặt</div>
                    <div className="mt-1 text-slate-100 font-medium">
                      {oppKeyPlayer?.name ?? '—'}
                    </div>
                    <div className="text-slate-400 mt-0.5 font-mono-num">
                      {oppKeyPlayer ? `${oppKeyPlayer.position} · OVR ${oppKeyPlayer.ovr}` : ''}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Tương quan 3 tuyến</div>
                    <div className="mt-1 text-slate-200 font-mono-num space-y-0.5">
                      <div>CÔNG: {myEval.attack} vs {oppEval.attack}</div>
                      <div>GIỮA: {myEval.midfield} vs {oppEval.midfield}</div>
                      <div>THỦ: {myEval.defense} vs {oppEval.defense}</div>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-10 text-center space-y-2">
                <div className="text-xl font-display font-bold text-white">
                  Mùa giải {save.seasonNumber} đã hoàn tất
                </div>
                <p className="text-sm text-slate-400">
                  Kiểm tra bảng xếp hạng cuối mùa hoặc bắt đầu mùa giải mới.
                </p>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-[#1E2B3A] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('tactics')}
                className="px-3.5 py-2 rounded-lg bg-[#1A2533] hover:bg-[#233244] text-slate-200 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Điều chỉnh chiến thuật
              </button>
              <button
                type="button"
                onClick={() => onNavigate('transfers')}
                className="px-3.5 py-2 rounded-lg bg-[#1A2533] hover:bg-[#233244] text-slate-200 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Chuyển nhượng ({pendingOffers.length} đề nghị)
              </button>
              <button
                type="button"
                onClick={() => onNavigate('facilities')}
                className="px-3.5 py-2 rounded-lg bg-[#1A2533] hover:bg-[#233244] text-slate-200 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Nâng cấp CSHT
              </button>
            </div>

            {!seasonComplete && (
              <button
                type="button"
                onClick={onStartMatch}
                className="px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Đá Trận Tiếp Theo</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </section>

        {/* Right Column: Manager Briefings & Squad Readiness */}
        <section className="lg:col-span-5 bg-[#121A23] border border-[#223040] rounded-lg p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <h2 className="text-lg font-display font-bold tracking-wide text-white">
              Báo Cáo Trợ Lý Huấn Luyện
            </h2>

            <div className="space-y-3 text-sm">
              {pendingOffers.length > 0 && (
                <div className="pb-3 border-b border-[#1E2B3A] flex items-start justify-between gap-3">
                  <div>
                    <div className="font-medium text-amber-300">
                      Có {pendingOffers.length} đề nghị mua cầu thủ đang chờ duyệt
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Các CLB đối thủ đã gửi giá hỏi mua cầu thủ trong danh sách rao bán của bạn.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('transfers')}
                    className="text-xs font-medium text-emerald-400 hover:text-emerald-300 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Xem ngay
                  </button>
                </div>
              )}

              {injuredPlayers.length > 0 && (
                <div className="pb-3 border-b border-[#1E2B3A] flex items-start justify-between gap-3">
                  <div>
                    <div className="font-medium text-rose-400">
                      Bệnh xá: {injuredPlayers.length} cầu thủ đang chấn thương
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {injuredPlayers
                        .map(
                          (p) =>
                            `${p.name} (${p.injuryType ?? 'Chấn thương'}, nghỉ ${p.injuryRounds} vòng)`
                        )
                        .join('; ')}
                      . Cần cho nghỉ ngơi hoàn toàn để hồi phục.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('squad')}
                    className="text-xs font-medium text-rose-300 hover:text-rose-200 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Kiểm tra
                  </button>
                </div>
              )}

              {tiredStarters.length > 0 ? (
                <div className="pb-3 border-b border-[#1E2B3A]">
                  <div className="font-medium text-amber-300">
                    Cảnh báo thể lực &amp; nguy cơ chấn thương ({tiredStarters.length} cầu thủ &lt;72%)
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {tiredStarters.map((p) => `${p.name} (${Math.round(p.stamina)}%)`).join(', ')} — thể lực thấp làm tăng mạnh nguy cơ chấn thương, nên xoay tua nghỉ ngơi!
                  </p>
                </div>
              ) : (
                <div className="pb-3 border-b border-[#1E2B3A]">
                  <div className="font-medium text-emerald-400">
                    Thể lực đội hình chính sẵn sàng
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Toàn bộ 11 cầu thủ xuất phát đều đạt trạng thái thể lực tốt, nguy cơ chấn thương thấp.
                  </p>
                </div>
              )}

              {myEval.warnings.length > 0 && (
                <div className="pb-3 border-b border-[#1E2B3A]">
                  <div className="font-medium text-slate-200">Lưu ý chiến thuật</div>
                  <ul className="mt-1 space-y-1 text-xs text-slate-400">
                    {myEval.warnings.slice(0, 2).map((w, i) => (
                      <li key={i}>• {w}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          {/* Top Squad Performers */}
          <div className="pt-2">
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-xs font-semibold text-slate-400">Chân sút & Trụ cột đội nhà</h3>
              <button
                type="button"
                onClick={() => onNavigate('squad')}
                className="text-xs text-emerald-400 hover:text-emerald-300 cursor-pointer"
              >
                Xem cả đội ({userSquad.length})
              </button>
            </div>
            <div className="divide-y divide-[#1E2B3A] text-xs">
              {topScorers.map((p) => (
                <div key={p.id} className="py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-slate-100 font-medium">{p.name}</span>
                    <span className="text-slate-500 ml-2 font-mono-num">{p.position}</span>
                  </div>
                  <div className="flex items-center gap-3 font-mono-num text-slate-300 shrink-0">
                    <span>OVR {p.ovr}</span>
                    <span className="text-emerald-400">{p.stats.goals} bàn</span>
                    <span className="text-slate-400">{p.stats.assists} KT</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Mini Standings Top 5 Preview */}
      <section className="bg-[#121A23] border border-[#223040] rounded-lg p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-display font-bold tracking-wide text-white">
            Top 5 {divLabel.name}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('league')}
            className="text-xs text-emerald-400 hover:text-emerald-300 font-medium cursor-pointer"
          >
            Xem bảng xếp hạng đầy đủ
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-slate-400 border-b border-[#1E2B3A]">
              <tr>
                <th className="py-2 pr-2 font-medium w-10">#</th>
                <th className="py-2 px-2 font-medium">Câu lạc bộ</th>
                <th className="py-2 px-2 font-medium text-right">Trận</th>
                <th className="py-2 px-2 font-medium text-right">T</th>
                <th className="py-2 px-2 font-medium text-right">H</th>
                <th className="py-2 px-2 font-medium text-right">B</th>
                <th className="py-2 px-2 font-medium text-right">HS</th>
                <th className="py-2 pl-2 font-medium text-right">Điểm</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1A2532] font-mono-num">
              {standings.slice(0, 5).map((row, idx) => {
                const club = save.clubs.find((c) => c.id === row.clubId)!;
                const isMe = club.id === userClub.id;
                return (
                  <tr key={row.clubId} className={isMe ? 'bg-emerald-950/35' : ''}>
                    <td className="py-2.5 pr-2 text-slate-400">{idx + 1}</td>
                    <td className="py-2.5 px-2 font-sans">
                      <div className="flex items-center gap-2.5">
                        <ClubCrest club={club} size={22} />
                        <span className={isMe ? 'font-semibold text-emerald-300' : 'text-slate-200'}>
                          {club.name}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-right text-slate-300">{row.played}</td>
                    <td className="py-2.5 px-2 text-right text-slate-300">{row.won}</td>
                    <td className="py-2.5 px-2 text-right text-slate-300">{row.drawn}</td>
                    <td className="py-2.5 px-2 text-right text-slate-300">{row.lost}</td>
                    <td className="py-2.5 px-2 text-right text-slate-300">
                      {row.goalDifference > 0 ? `+${row.goalDifference}` : row.goalDifference}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-semibold text-white">{row.points}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
