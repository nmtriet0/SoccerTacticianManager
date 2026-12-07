import React, { useMemo, useState } from 'react';
import { DIVISION_LABELS } from '../game/data';
import { computeStandings } from '../game/matchEngine';
import { DivisionLevel, GameSaveState } from '../game/types';
import { ClubCrest } from './ClubCrest';

interface LeagueViewProps {
  save: GameSaveState;
}

export const LeagueView: React.FC<LeagueViewProps> = ({ save }) => {
  const userClub = save.clubs.find((c) => c.id === save.userClubId) ?? save.clubs[0];
  const [selectedDivision, setSelectedDivision] = useState<DivisionLevel>(userClub?.division ?? 3);
  const [selectedRound, setSelectedRound] = useState<number>(Math.min(18, save.currentRound));

  const divClubs = useMemo(
    () => save.clubs.filter((c) => c.division === selectedDivision),
    [save.clubs, selectedDivision]
  );
  const divClubIds = useMemo(() => new Set(divClubs.map((c) => c.id)), [divClubs]);
  const divFixtures = useMemo(
    () => save.fixtures.filter((f) => f.division === selectedDivision),
    [save.fixtures, selectedDivision]
  );

  const standings = useMemo(
    () => computeStandings(divClubs, divFixtures),
    [divClubs, divFixtures]
  );
  const clubsMap = useMemo(() => new Map(save.clubs.map((c) => [c.id, c])), [save.clubs]);

  const topScorers = useMemo(
    () =>
      save.players
        .filter((p) => divClubIds.has(p.clubId))
        .sort((a, b) => b.stats.goals - a.stats.goals || b.stats.assists - a.stats.assists || b.ovr - a.ovr)
        .slice(0, 8),
    [save.players, divClubIds]
  );

  const roundFixtures = useMemo(
    () => divFixtures.filter((f) => f.round === selectedRound),
    [divFixtures, selectedRound]
  );

  const divMeta = DIVISION_LABELS[selectedDivision];
  const divisionRuleText =
    selectedDivision === 1
      ? 'Top 1 Vô địch · Hạng 9–10 Xuống Hạng 2'
      : selectedDivision === 2
      ? 'Top 2 Thăng Hạng 1 · Hạng 9–10 Xuống Hạng 3'
      : 'Top 2 Thăng Hạng 2';

  return (
    <div className="space-y-6">
      {/* Full Standings Table */}
      <section className="bg-[#121A23] border border-[#223040] rounded-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-xl font-display font-bold text-white">
              Bảng Xếp Hạng · {divMeta.name} · Mùa {save.seasonNumber}
            </h2>
            <p className="text-xs text-slate-400">
              Vòng {Math.min(18, save.currentRound)} / 18 · {divisionRuleText}
            </p>
          </div>

          <div
            className="flex items-center gap-1 p-0.5 bg-[#0B1117] border border-[#1E2B3A] rounded-md"
            role="tablist"
            aria-label="Chọn hạng đấu"
          >
            {([3, 2, 1] as DivisionLevel[]).map((div) => {
              const active = selectedDivision === div;
              const isUserDiv = userClub?.division === div;
              return (
                <button
                  key={div}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedDivision(div)}
                  className={`px-3 py-1.5 rounded text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {DIVISION_LABELS[div].shortName}
                  {isUserDiv ? ' ★' : ''}
                </button>
              );
            })}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-slate-400 border-b border-[#1E2B3A]">
              <tr>
                <th className="py-2 pr-2 font-medium w-10">#</th>
                <th className="py-2 px-2 font-medium">Câu lạc bộ</th>
                <th className="py-2 px-2 font-medium text-right">Trận</th>
                <th className="py-2 px-2 font-medium text-right">Thắng</th>
                <th className="py-2 px-2 font-medium text-right">Hòa</th>
                <th className="py-2 px-2 font-medium text-right">Bại</th>
                <th className="py-2 px-2 font-medium text-right">BT</th>
                <th className="py-2 px-2 font-medium text-right">BB</th>
                <th className="py-2 px-2 font-medium text-right">HS</th>
                <th className="py-2 px-2 font-medium text-right">Điểm</th>
                <th className="py-2 pl-3 font-medium text-right">Phong độ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1A2532] font-mono-num">
              {standings.map((row, idx) => {
                const club = clubsMap.get(row.clubId)!;
                const isUser = club.id === save.userClubId;
                const isPromo = selectedDivision > 1 && idx < 2;
                const isReleg = selectedDivision < 3 && idx >= 8;
                const isChamp = selectedDivision === 1 && idx === 0;
                return (
                  <tr
                    key={row.clubId}
                    className={isUser ? 'bg-emerald-950/35' : 'hover:bg-[#16212D]'}
                  >
                    <td className="py-2.5 pr-2 font-semibold">
                      <span
                        className={
                          isChamp
                            ? 'text-amber-400'
                            : isPromo || (selectedDivision === 1 && idx < 4)
                            ? 'text-emerald-400'
                            : isReleg
                            ? 'text-rose-400'
                            : 'text-slate-400'
                        }
                      >
                        {idx + 1}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 font-sans">
                      <div className="flex items-center gap-2.5">
                        <ClubCrest club={club} size={24} />
                        <span className={isUser ? 'font-semibold text-emerald-300' : 'text-slate-200'}>
                          {club.name}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-right text-slate-300">{row.played}</td>
                    <td className="py-2.5 px-2 text-right text-slate-300">{row.won}</td>
                    <td className="py-2.5 px-2 text-right text-slate-300">{row.drawn}</td>
                    <td className="py-2.5 px-2 text-right text-slate-300">{row.lost}</td>
                    <td className="py-2.5 px-2 text-right text-slate-300">{row.goalsFor}</td>
                    <td className="py-2.5 px-2 text-right text-slate-300">{row.goalsAgainst}</td>
                    <td className="py-2.5 px-2 text-right text-slate-300">
                      {row.goalDifference > 0 ? `+${row.goalDifference}` : row.goalDifference}
                    </td>
                    <td className="py-2.5 px-2 text-right font-bold text-white">{row.points}</td>
                    <td className="py-2.5 pl-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        {row.form.length === 0 ? (
                          <span className="text-slate-500">—</span>
                        ) : (
                          row.form.map((f, i) => (
                            <span
                              key={i}
                              className={`text-[11px] font-bold ${
                                f === 'W'
                                  ? 'text-emerald-400'
                                  : f === 'D'
                                  ? 'text-amber-300'
                                  : 'text-rose-400'
                              }`}
                            >
                              {f === 'W' ? 'T' : f === 'D' ? 'H' : 'B'}
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Bottom 2-Col: Fixtures by Round + Top Scorers */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-[#121A23] border border-[#223040] rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-base font-display font-bold text-white">
              Lịch Thi Đấu & Kết Quả · {divMeta.shortName}
            </h3>
            <div className="flex items-center gap-2">
              <label htmlFor="round-picker" className="text-xs text-slate-400">
                Chọn vòng
              </label>
              <select
                id="round-picker"
                value={selectedRound}
                onChange={(e) => setSelectedRound(parseInt(e.target.value, 10))}
                className="bg-[#0B1117] border border-[#263649] rounded-md px-2.5 py-1 text-xs text-white cursor-pointer"
              >
                {Array.from({ length: 18 }, (_, i) => i + 1).map((r) => (
                  <option key={r} value={r}>
                    Vòng {r} {r === save.currentRound ? '(Hiện tại)' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="divide-y divide-[#1A2532]">
            {roundFixtures.map((f) => {
              const home = clubsMap.get(f.homeClubId)!;
              const away = clubsMap.get(f.awayClubId)!;
              const involvesUser =
                f.homeClubId === save.userClubId || f.awayClubId === save.userClubId;
              return (
                <div
                  key={f.id}
                  className={`py-3 px-2 grid grid-cols-11 items-center text-xs ${
                    involvesUser ? 'bg-emerald-950/30 rounded' : ''
                  }`}
                >
                  <div className="col-span-4 flex items-center justify-end gap-2 text-right">
                    <span className={f.homeClubId === save.userClubId ? 'font-semibold text-emerald-300' : 'text-slate-200'}>
                      {home.name}
                    </span>
                    <ClubCrest club={home} size={22} />
                  </div>
                  <div className="col-span-3 text-center font-mono-num font-bold text-sm text-white">
                    {f.played ? `${f.homeGoals} - ${f.awayGoals}` : 'vs'}
                  </div>
                  <div className="col-span-4 flex items-center gap-2">
                    <ClubCrest club={away} size={22} />
                    <span className={f.awayClubId === save.userClubId ? 'font-semibold text-emerald-300' : 'text-slate-200'}>
                      {away.name}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-5 bg-[#121A23] border border-[#223040] rounded-lg p-5 space-y-3">
          <h3 className="text-base font-display font-bold text-white">
            Vua Phá Lưới · {divMeta.shortName}
          </h3>
          <div className="divide-y divide-[#1A2532] text-xs">
            {topScorers.map((p, idx) => {
              const club = clubsMap.get(p.clubId);
              return (
                <div key={p.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono-num text-slate-500 w-4">{idx + 1}</span>
                    <div className="min-w-0">
                      <div className="font-medium text-slate-100 truncate">{p.name}</div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {club?.name ?? '—'} · {p.position}
                      </div>
                    </div>
                  </div>
                  <div className="font-mono-num text-right shrink-0">
                    <span className="text-sm font-bold text-emerald-400">{p.stats.goals}</span>
                    <span className="text-slate-400 ml-1">bàn</span>
                    <span className="text-slate-500 ml-2">{p.stats.assists} KT</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
