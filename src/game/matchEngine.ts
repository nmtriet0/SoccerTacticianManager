import {
  calculateMinuteInjuryProbability,
  FORMATIONS,
  isPlayerInjured,
  rollInjuryDetails,
} from './data';
import {
  getClubMedicalEffects,
  getClubStadiumEffects,
  getClubTrainingEffects,
} from './facilities';
import { evaluateTactics } from './tactics';
import {
  Club,
  DivisionLevel,
  Fixture,
  LiveMatchPlayerState,
  LiveMatchState,
  MatchBeat,
  MatchEvent,
  MatchRestartState,
  MatchTurnKind,
  PitchCoord,
  Player,
  StandingRow,
  TeamTactics,
} from './types';

export function createMatchRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getShortPlayerName(fullName?: string): string {
  if (!fullName) return '';
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return parts[0] ?? '';
  if (parts.length >= 3) {
    const lastTwo = `${parts[parts.length - 2]} ${parts[parts.length - 1]}`;
    return lastTwo.length <= 12 ? lastTwo : parts[parts.length - 1];
  }
  return parts[parts.length - 1];
}

function pickFrom<T>(arr: readonly T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * Generates a balanced double round-robin league schedule using the circle method.
 * Groups clubs by division (1, 2, 3) so each 10-team division gets 18 rounds (90 fixtures).
 */
export function generateLeagueSchedule(clubs: Club[]): Fixture[] {
  const divisions: DivisionLevel[] = [1, 2, 3];
  const allFixtures: Fixture[] = [];
  let fixtureNum = 1;

  for (const division of divisions) {
    const divClubs = clubs.filter((c) => (c.division ?? 1) === division);
    const n = divClubs.length;
    if (n < 2) continue;

    const ids = divClubs.map((c) => c.id);
    const divFixtures: Fixture[] = [];
    const halfRounds = n - 1;
    const rotation = [...ids];

    for (let r = 0; r < halfRounds; r++) {
      const round = r + 1;
      for (let i = 0; i < n / 2; i++) {
        const a = rotation[i];
        const b = rotation[n - 1 - i];
        const swapHome = (r + i) % 2 === 1;
        divFixtures.push({
          id: `fix_${fixtureNum++}`,
          division,
          round,
          homeClubId: swapHome ? b : a,
          awayClubId: swapHome ? a : b,
          played: false,
          homeGoals: 0,
          awayGoals: 0,
          homeXg: 0,
          awayXg: 0,
          events: [],
        });
      }
      const last = rotation.pop()!;
      rotation.splice(1, 0, last);
    }

    const firstHalf = [...divFixtures];
    for (const f of firstHalf) {
      divFixtures.push({
        id: `fix_${fixtureNum++}`,
        division,
        round: f.round + halfRounds,
        homeClubId: f.awayClubId,
        awayClubId: f.homeClubId,
        played: false,
        homeGoals: 0,
        awayGoals: 0,
        homeXg: 0,
        awayXg: 0,
        events: [],
      });
    }

    allFixtures.push(...divFixtures);
  }

  return allFixtures;
}

export function computeStandings(clubs: Club[], fixtures: Fixture[]): StandingRow[] {
  const map = new Map<string, StandingRow>();
  for (const c of clubs) {
    map.set(c.id, {
      clubId: c.id,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDifference: 0,
      points: 0,
      form: [],
    });
  }

  const playedFixtures = fixtures
    .filter((f) => f.played)
    .sort((a, b) => a.round - b.round);

  for (const f of playedFixtures) {
    const home = map.get(f.homeClubId);
    const away = map.get(f.awayClubId);
    if (!home || !away) continue;

    home.played++;
    away.played++;
    home.goalsFor += f.homeGoals;
    home.goalsAgainst += f.awayGoals;
    away.goalsFor += f.awayGoals;
    away.goalsAgainst += f.homeGoals;

    if (f.homeGoals > f.awayGoals) {
      home.won++;
      home.points += 3;
      home.form.push('W');
      away.lost++;
      away.form.push('L');
    } else if (f.homeGoals < f.awayGoals) {
      away.won++;
      away.points += 3;
      away.form.push('W');
      home.lost++;
      home.form.push('L');
    } else {
      home.drawn++;
      away.drawn++;
      home.points += 1;
      away.points += 1;
      home.form.push('D');
      away.form.push('D');
    }
  }

  const rows = Array.from(map.values()).map((r) => ({
    ...r,
    goalDifference: r.goalsFor - r.goalsAgainst,
    form: r.form.slice(-5),
  }));

  const clubNameMap = new Map(clubs.map((c) => [c.id, c.name]));

  rows.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.goalDifference !== a.goalDifference) return b.goalDifference - a.goalDifference;
    if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
    return (clubNameMap.get(a.clubId) ?? '').localeCompare(clubNameMap.get(b.clubId) ?? '');
  });

  return rows;
}

function findKickoffSlot(
  tactics: TeamTactics,
  livePlayers: LiveMatchPlayerState[]
): number {
  const def = FORMATIONS[tactics.formation];
  const activeSet = new Set(
    livePlayers.filter((p) => !p.subbedOff && !p.redCard && !p.injured).map((p) => p.slotIndex)
  );
  // Prefer most advanced forward, else any active outfield player
  let bestSlot = 9;
  let bestDepth = -1;
  for (const slot of def.slots) {
    if (slot.index === 0 || !activeSet.has(slot.index)) continue;
    const depth = 100 - slot.y;
    if (depth > bestDepth) {
      bestDepth = depth;
      bestSlot = slot.index;
    }
  }
  return activeSet.has(bestSlot) ? bestSlot : Array.from(activeSet).find((s) => s > 0) ?? 0;
}

export function buildKickoffPositions(
  tactics: TeamTactics,
  isHome: boolean,
  isKickingTeam: boolean,
  kickoffSlot: number
): PitchCoord[] {
  const def = FORMATIONS[tactics.formation];
  return def.slots.map((slot) => {
    if (slot.index === 0) {
      return { x: isHome ? 5.5 : 94.5, y: 50 };
    }
    if (isKickingTeam && slot.index === kickoffSlot) {
      return { x: isHome ? 48.3 : 51.7, y: 49.4 };
    }
    // Compress team cleanly inside its own half for authentic center-circle kickoff
    const depth = 100 - slot.y; // ~18..86
    const ownHalfDepth = clamp(14 + (depth / 100) * 33, 14, 46.5);
    let x = isHome ? ownHalfDepth : 100 - ownHalfDepth;
    const rawY = isHome ? slot.x : 100 - slot.x;
    let y = clamp(50 + (rawY - 50) * 0.92, 12, 88);

    // Non-kicking team stays outside center circle
    const distCenter = Math.hypot(x - 50, y - 50);
    if (!isKickingTeam && distCenter < 12) {
      x = isHome ? Math.min(x, 38) : Math.max(x, 62);
    } else if (isKickingTeam && distCenter < 6) {
      x = isHome ? Math.min(x, 43) : Math.max(x, 57);
      y = y < 50 ? Math.min(y, 43) : Math.max(y, 57);
    }
    return { x: clamp(x, 6, 94), y: clamp(y, 8, 92) };
  });
}

export function buildGoalKickPositions(
  tactics: TeamTactics,
  isHome: boolean,
  isTakingGoalKick: boolean
): PitchCoord[] {
  const def = FORMATIONS[tactics.formation];
  return def.slots.map((slot) => {
    if (slot.index === 0) {
      return {
        x: isHome ? (isTakingGoalKick ? 7.5 : 5.5) : isTakingGoalKick ? 92.5 : 94.5,
        y: 50,
      };
    }
    const depth = 100 - slot.y;
    const rawY = isHome ? slot.x : 100 - slot.x;
    const y = clamp(50 + (rawY - 50) * 0.95, 11, 89);

    if (isTakingGoalKick) {
      // Defenders & midfielders spread out to receive goal kick
      const spreadDepth = clamp(18 + (depth / 100) * 44, 18, 62);
      const x = isHome ? spreadDepth : 100 - spreadDepth;
      return { x, y };
    } else {
      // Opponents hold outside the penalty box waiting for the kick
      const pressDepth = clamp(24 + (depth / 100) * 44, 24, 70);
      const x = isHome ? pressDepth : 100 - pressDepth;
      return { x, y };
    }
  });
}

export function createInitialLiveMatch(
  fixture: Fixture,
  homeClub: Club,
  awayClub: Club,
  allPlayers: Player[]
): LiveMatchState {
  const playerMap = new Map(allPlayers.map((p) => [p.id, p]));

  // Ensure no already-injured player starts a match if a healthy replacement exists
  const sanitizeStartingTactics = (tactics: TeamTactics, clubId: string): TeamTactics => {
    const lineup = [...tactics.lineup];
    const bench = [...tactics.bench];
    const usedIds = new Set([...lineup, ...bench]);
    const clubReserves = allPlayers.filter(
      (p) => p.clubId === clubId && !usedIds.has(p.id) && !isPlayerInjured(p)
    );
    const formationSlots = FORMATIONS[tactics.formation].slots;

    for (let i = 0; i < Math.min(11, lineup.length); i++) {
      const starter = playerMap.get(lineup[i]);
      if (!starter || !isPlayerInjured(starter)) continue;
      const slot = formationSlots[i];
      const healthyBench = bench
        .map((id) => playerMap.get(id))
        .filter((p): p is Player => Boolean(p && !isPlayerInjured(p)));
      const candidates = healthyBench.length > 0 ? healthyBench : clubReserves;
      if (candidates.length === 0) continue;

      candidates.sort((a, b) => {
        const posA = slot && a.positionGroup === slot.positionGroup ? 12 : 0;
        const posB = slot && b.positionGroup === slot.positionGroup ? 12 : 0;
        return b.ovr + posB - (a.ovr + posA);
      });
      const replacement = candidates[0];
      const bIdx = bench.indexOf(replacement.id);
      if (bIdx >= 0) {
        bench[bIdx] = lineup[i];
      } else {
        const rIdx = clubReserves.findIndex((p) => p.id === replacement.id);
        if (rIdx >= 0) clubReserves.splice(rIdx, 1);
      }
      lineup[i] = replacement.id;
    }

    return {
      ...tactics,
      lineup,
      bench,
      slotInstructions: { ...tactics.slotInstructions },
    };
  };

  const homeTactics = sanitizeStartingTactics(homeClub.tactics, homeClub.id);
  const awayTactics = sanitizeStartingTactics(awayClub.tactics, awayClub.id);

  const buildMatchPlayers = (tactics: TeamTactics): LiveMatchPlayerState[] =>
    tactics.lineup.slice(0, 11).map((pid, idx) => {
      const p = playerMap.get(pid);
      return {
        playerId: pid,
        slotIndex: idx,
        stamina: p ? p.stamina : 90,
        rating: 6.4,
        goals: 0,
        assists: 0,
        yellowCard: false,
        redCard: false,
        subbedOff: false,
      };
    });

  const homePlayers = buildMatchPlayers(homeTactics);
  const awayPlayers = buildMatchPlayers(awayTactics);
  const kickoffSlot = findKickoffSlot(homeTactics, homePlayers);
  const homePositions = buildKickoffPositions(homeTactics, true, true, kickoffSlot);
  const awayPositions = buildKickoffPositions(awayTactics, false, false, kickoffSlot);

  return {
    fixtureId: fixture.id,
    round: fixture.round,
    homeClubId: homeClub.id,
    awayClubId: awayClub.id,
    minute: 0,
    phase: 'pre_match',
    homeGoals: 0,
    awayGoals: 0,
    stats: {
      homePossession: 50,
      awayPossession: 50,
      homeShots: 0,
      awayShots: 0,
      homeShotsOnTarget: 0,
      awayShotsOnTarget: 0,
      homeXg: 0,
      awayXg: 0,
      homePasses: 0,
      awayPasses: 0,
      homePassAcc: 82,
      awayPassAcc: 82,
      homeTackles: 0,
      awayTackles: 0,
      homeCorners: 0,
      awayCorners: 0,
    },
    events: [
      {
        minute: 0,
        type: 'kickoff',
        clubId: homeClub.id,
        text: `Trận đấu giữa ${homeClub.name} và ${awayClub.name} tại sân ${homeClub.stadium} chuẩn bị khởi tranh.`,
      },
    ],
    ballX: 50,
    ballY: 50,
    possessionClubId: homeClub.id,
    ballCarrierSlot: kickoffSlot,
    restartState: 'kickoff',
    turnKind: 'kickoff',
    lastPasserPlayerId: undefined,
    prevHomePositions: homePositions.map((p) => ({ ...p })),
    prevAwayPositions: awayPositions.map((p) => ({ ...p })),
    homePositions,
    awayPositions,
    momentum: 0,
    currentBeats: [],
    homePlayers,
    awayPlayers,
    homeSubsUsed: 0,
    awaySubsUsed: 0,
    homeTactics,
    awayTactics,
    lastHighlightText: 'Hai đội đã hoàn tất khởi động. Nhấn Bắt đầu để giao bóng giữa sân.',
    goalFlashClubId: null,
  };
}

function applyAiClubManagement(
  state: LiveMatchState,
  clubId: string,
  clubsMap: Map<string, Club>,
  playerMap: Map<string, Player>,
  rng: () => number
): LiveMatchState {
  const isHome = clubId === state.homeClubId;
  const club = clubsMap.get(clubId);
  if (!club) return state;

  let next = state;
  const minute = next.minute;
  const ownGoals = isHome ? next.homeGoals : next.awayGoals;
  const oppGoals = isHome ? next.awayGoals : next.homeGoals;
  const goalDiff = ownGoals - oppGoals;
  const tactics = isHome ? next.homeTactics : next.awayTactics;
  const subsUsed = isHome ? next.homeSubsUsed : next.awaySubsUsed;
  const activePlayers = (isHome ? next.homePlayers : next.awayPlayers).filter(
    (p) => !p.subbedOff && !p.redCard && !p.injured
  );

  // 1. Smart AI Substitutions in the 2nd half (minutes 58..84)
  if (minute >= 58 && minute <= 84 && subsUsed < 5 && tactics.bench.length > 0) {
    const staminaThreshold = minute >= 72 ? 86 : 78;
    const tiredOutfield = activePlayers
      .filter((p) => p.slotIndex > 0 && p.stamina < staminaThreshold)
      .sort((a, b) => a.stamina - b.stamina);

    const shouldSub =
      tiredOutfield.length > 0 &&
      (minute === 61 || minute === 69 || minute === 77 || minute === 82 || (subsUsed === 0 && minute >= 65));

    if (shouldSub) {
      const outCandidate = tiredOutfield[0];
      const outPlayer = playerMap.get(outCandidate.playerId);
      const benchPlayers = tactics.bench
        .map((id) => playerMap.get(id))
        .filter((p): p is Player => p !== undefined && p.position !== 'GK' && !isPlayerInjured(p));

      if (outPlayer && benchPlayers.length > 0) {
        // Prefer same position group, or attacking player if trailing late
        benchPlayers.sort((a, b) => {
          const aMatch =
            goalDiff < 0 && minute >= 68
              ? a.positionGroup === 'FWD' || a.positionGroup === 'MID'
                ? 10
                : 0
              : a.positionGroup === outPlayer.positionGroup
              ? 12
              : 0;
          const bMatch =
            goalDiff < 0 && minute >= 68
              ? b.positionGroup === 'FWD' || b.positionGroup === 'MID'
                ? 10
                : 0
              : b.positionGroup === outPlayer.positionGroup
              ? 12
              : 0;
          return b.ovr + bMatch - (a.ovr + aMatch);
        });
        next = performLiveSubstitution(next, clubId, outCandidate.playerId, benchPlayers[0].id, playerMap);
      }
    }
  }

  // 2. Smart AI Late-Game Tactical Reaction
  const updatedTactics = isHome ? next.homeTactics : next.awayTactics;
  if (minute === 68 && goalDiff < 0 && updatedTactics.mentality !== 'all_out_attack') {
    const newTactics: TeamTactics = {
      ...updatedTactics,
      mentality: goalDiff <= -2 ? 'all_out_attack' : 'control',
      pressing: 'gegenpress',
      tempo: 'high',
    };
    const text = `HLV ${club.shortName} điều chỉnh chiến thuật: Đẩy cao đội hình và pressing tầm cao tìm bàn gỡ!`;
    next = {
      ...next,
      homeTactics: isHome ? newTactics : next.homeTactics,
      awayTactics: isHome ? next.awayTactics : newTactics,
      events: [...next.events, { minute, type: 'tactic', clubId, text }],
      lastHighlightText: `${minute}' — ${text}`,
    };
  } else if (minute === 79 && goalDiff === 1 && updatedTactics.mentality !== 'very_defensive' && updatedTactics.mentality !== 'counter') {
    const newTactics: TeamTactics = {
      ...updatedTactics,
      mentality: 'counter',
      defensiveLine: 'deep',
      transitionDefense: 'regroup',
    };
    const text = `HLV ${club.shortName} chủ động hạ thấp khối phòng ngự nhằm bảo toàn lợi thế mong manh.`;
    next = {
      ...next,
      homeTactics: isHome ? newTactics : next.homeTactics,
      awayTactics: isHome ? next.awayTactics : newTactics,
      events: [...next.events, { minute, type: 'tactic', clubId, text }],
      lastHighlightText: `${minute}' — ${text}`,
    };
  }

  return next;
}

function getActiveSlotMap(players: LiveMatchPlayerState[]): Map<number, LiveMatchPlayerState> {
  const map = new Map<number, LiveMatchPlayerState>();
  for (const p of players) {
    if (!p.subbedOff && !p.redCard && !p.injured) {
      map.set(p.slotIndex, p);
    }
  }
  return map;
}

function applyMatchInjury(
  state: LiveMatchState,
  clubId: string,
  injuredPlayerId: string,
  cause: 'fatigue' | 'foul',
  clubsMap: Map<string, Club>,
  playerMap: Map<string, Player>,
  rng: () => number
): LiveMatchState {
  const isHome = clubId === state.homeClubId;
  const club = clubsMap.get(clubId);
  const list = isHome ? state.homePlayers.map((p) => ({ ...p })) : state.awayPlayers.map((p) => ({ ...p }));
  const targetIdx = list.findIndex(
    (p) => p.playerId === injuredPlayerId && !p.subbedOff && !p.redCard && !p.injured
  );
  if (targetIdx === -1) return state;

  const targetLive = list[targetIdx];
  const basePlayer = playerMap.get(injuredPlayerId);
  const medLevel = club?.facilities?.medical_center ?? 1;
  const { injuryType, injuryRounds } = rollInjuryDetails(targetLive.stamina, rng, medLevel);

  list[targetIdx] = {
    ...targetLive,
    injured: true,
    injuryType,
    injuryRounds,
  };

  const staminaPct = Math.round(targetLive.stamina);
  const injuryText =
    cause === 'foul'
      ? `CHẤN THƯƠNG! ${basePlayer?.name ?? 'Cầu thủ'} dính ${injuryType} (nghỉ ${injuryRounds} vòng) sau pha va chạm khi thể lực còn ${staminaPct}%!`
      : `CHẤN THƯƠNG! ${basePlayer?.name ?? 'Cầu thủ'} dính ${injuryType} (nghỉ ${injuryRounds} vòng) do suy kiệt thể lực (${staminaPct}%)!`;

  const injuryEvent: MatchEvent = {
    minute: state.minute,
    type: 'injury',
    clubId,
    playerId: injuredPlayerId,
    text: injuryText,
  };

  let next: LiveMatchState = {
    ...state,
    homePlayers: isHome ? list : state.homePlayers,
    awayPlayers: isHome ? state.awayPlayers : list,
    events: [...state.events, injuryEvent],
    lastHighlightText: `${state.minute}' — ${injuryText}`,
  };

  // Attempt automatic forced substitution from healthy bench players so play continues smoothly
  const subsUsed = isHome ? next.homeSubsUsed : next.awaySubsUsed;
  const tactics = isHome ? next.homeTactics : next.awayTactics;
  if (subsUsed < 5 && tactics.bench.length > 0) {
    const healthyBench = tactics.bench
      .map((id) => playerMap.get(id))
      .filter((p): p is Player => Boolean(p && !isPlayerInjured(p)));
    if (healthyBench.length > 0) {
      healthyBench.sort((a, b) => {
        if (targetLive.slotIndex === 0) {
          const gkA = a.position === 'GK' ? 40 : 0;
          const gkB = b.position === 'GK' ? 40 : 0;
          return b.ovr + gkB - (a.ovr + gkA);
        }
        const noGkA = a.position === 'GK' ? -30 : 0;
        const noGkB = b.position === 'GK' ? -30 : 0;
        const grpA = basePlayer && a.positionGroup === basePlayer.positionGroup ? 12 : 0;
        const grpB = basePlayer && b.positionGroup === basePlayer.positionGroup ? 12 : 0;
        return b.ovr + grpB + noGkB - (a.ovr + grpA + noGkA);
      });
      next = performLiveSubstitution(
        next,
        clubId,
        injuredPlayerId,
        healthyBench[0].id,
        playerMap,
        'Thay người bất đắc dĩ do chấn thương'
      );
    }
  }

  return next;
}

function moveTowardShort(cur: PitchCoord, target: PitchCoord, maxStep: number): PitchCoord {
  const dx = target.x - cur.x;
  const dy = target.y - cur.y;
  const dist = Math.hypot(dx, dy);
  if (dist <= maxStep || dist < 0.001) {
    return { x: clamp(target.x, 4, 96), y: clamp(target.y, 7, 93) };
  }
  const ratio = maxStep / dist;
  return {
    x: clamp(cur.x + dx * ratio, 4, 96),
    y: clamp(cur.y + dy * ratio, 7, 93),
  };
}

function findNearestOpponentOutfield(
  from: PitchCoord,
  oppPositions: PitchCoord[],
  oppActiveMap: Map<number, LiveMatchPlayerState>
): { slot: number; dist: number; pos: PitchCoord } | null {
  let bestSlot = -1;
  let bestDist = Infinity;
  for (let i = 1; i < 11; i++) {
    if (!oppActiveMap.has(i)) continue;
    const p = oppPositions[i];
    const d = Math.hypot(p.x - from.x, p.y - from.y);
    if (d < bestDist) {
      bestDist = d;
      bestSlot = i;
    }
  }
  if (bestSlot === -1) return null;
  return { slot: bestSlot, dist: bestDist, pos: oppPositions[bestSlot] };
}

function computeShortTacticalTargets(
  tactics: TeamTactics,
  isHome: boolean,
  hasPossession: boolean,
  ballX: number,
  ballY: number
): PitchCoord[] {
  const def = FORMATIONS[tactics.formation];
  const lineShift =
    tactics.defensiveLine === 'high' ? 8 : tactics.defensiveLine === 'deep' ? -7 : 0;
  const mentalityShift =
    tactics.mentality === 'all_out_attack'
      ? 10
      : tactics.mentality === 'control'
      ? 5
      : tactics.mentality === 'very_defensive'
      ? -8
      : tactics.mentality === 'counter'
      ? -3
      : 0;
  const widthFactor = hasPossession
    ? tactics.width === 'wide'
      ? 1.14
      : tactics.width === 'narrow'
      ? 0.86
      : 1.0
    : 0.80;

  return def.slots.map((slot) => {
    if (slot.index === 0) {
      const threat = isHome ? clamp((50 - ballX) / 50, 0, 1) : clamp((ballX - 50) / 50, 0, 1);
      const gkX = isHome ? 4.5 + (1 - threat) * 3.5 : 95.5 - (1 - threat) * 3.5;
      const gkY = clamp(50 + (ballY - 50) * 0.22, 41, 59);
      return { x: gkX, y: gkY };
    }
    const slotInstr = tactics.slotInstructions[slot.index];
    const duty = slotInstr?.duty ?? slot.defaultDuty;
    const depth = 100 - slot.y;
    const dutyPush = hasPossession
      ? duty === 'attack'
        ? 8
        : duty === 'support'
        ? 3.5
        : -3
      : duty === 'defend'
      ? -6
      : duty === 'support'
      ? -2.5
      : 1.5;

    const baseDepth = clamp(depth + lineShift * 0.6 + mentalityShift * 0.55 + dutyPush, 13, 88);
    const anchorX = isHome ? baseDepth : 100 - baseDepth;
    const rawY = isHome ? slot.x : 100 - slot.x;
    const shapedY = 50 + (rawY - 50) * widthFactor;

    const xPull = hasPossession ? 0.34 : 0.42;
    const yPull = hasPossession ? 0.20 : 0.38;

    return {
      x: clamp(anchorX * (1 - xPull) + ballX * xPull, 6, 94),
      y: clamp(shapedY * (1 - yPull) + ballY * yPull, 8, 92),
    };
  });
}

export function simulateMinuteStep(
  state: LiveMatchState,
  clubsMap: Map<string, Club>,
  playerMap: Map<string, Player>,
  rng: () => number,
  userClubId?: string
): LiveMatchState {
  if (state.phase === 'fulltime') return state;

  const nextMinute = state.minute + 1;
  const homeClub = clubsMap.get(state.homeClubId)!;
  const awayClub = clubsMap.get(state.awayClubId)!;

  // Build effective squad snapshots with live stamina
  const buildLiveSquad = (clubId: string, states: LiveMatchPlayerState[]): Player[] => {
    const liveMap = new Map(states.map((s) => [s.playerId, s]));
    const list: Player[] = [];
    for (const p of playerMap.values()) {
      if (p.clubId !== clubId) continue;
      const live = liveMap.get(p.id);
      list.push(live ? { ...p, stamina: live.stamina } : p);
    }
    return list;
  };

  const homeEval = evaluateTactics(buildLiveSquad(homeClub.id, state.homePlayers), state.homeTactics);
  const awayEval = evaluateTactics(buildLiveSquad(awayClub.id, state.awayPlayers), state.awayTactics);

  const homeReds = state.homePlayers.filter((p) => p.redCard).length;
  const awayReds = state.awayPlayers.filter((p) => p.redCard).length;
  const homeAdv = getClubStadiumEffects(homeClub).homeAdvantage;
  const homeTrainBonus = getClubTrainingEffects(homeClub).cohesionBonus * 0.18;
  const awayTrainBonus = getClubTrainingEffects(awayClub).cohesionBonus * 0.18;

  const homeAtkEff = homeEval.attack + homeAdv * 0.7 + homeTrainBonus - homeReds * 6;
  const awayAtkEff = awayEval.attack + awayTrainBonus - awayReds * 6;
  const homeDefEff = homeEval.defense + homeAdv * 0.5 + homeTrainBonus - homeReds * 7;
  const awayDefEff = awayEval.defense + awayTrainBonus - awayReds * 7;

  // Clone mutable player state arrays & stats
  const updatedHomePlayers = state.homePlayers.map((p) => ({ ...p }));
  const updatedAwayPlayers = state.awayPlayers.map((p) => ({ ...p }));
  const homeActiveMap = getActiveSlotMap(updatedHomePlayers);
  const awayActiveMap = getActiveSlotMap(updatedAwayPlayers);

  // Stamina drain per minute (scaled by Medical Center & tactical tempo/pressing)
  const homeMedMult = getClubMedicalEffects(homeClub).staminaDrainMultiplier;
  const awayMedMult = getClubMedicalEffects(awayClub).staminaDrainMultiplier;
  const drainPerMinHome = (homeEval.staminaDrain / 90) * homeMedMult * (0.88 + rng() * 0.24);
  const drainPerMinAway = (awayEval.staminaDrain / 90) * awayMedMult * (0.88 + rng() * 0.24);

  for (const p of updatedHomePlayers) {
    if (!p.subbedOff && !p.redCard) {
      const baseP = playerMap.get(p.playerId);
      const physRes = baseP ? 1.16 - baseP.attributes.physical / 220 : 1;
      const roleFactor = p.slotIndex === 0 ? 0.25 : 1.0;
      p.stamina = Math.max(14, Math.round((p.stamina - drainPerMinHome * physRes * roleFactor) * 10) / 10);
    }
  }
  for (const p of updatedAwayPlayers) {
    if (!p.subbedOff && !p.redCard) {
      const baseP = playerMap.get(p.playerId);
      const physRes = baseP ? 1.16 - baseP.attributes.physical / 220 : 1;
      const roleFactor = p.slotIndex === 0 ? 0.25 : 1.0;
      p.stamina = Math.max(14, Math.round((p.stamina - drainPerMinAway * physRes * roleFactor) * 10) / 10);
    }
  }

  // Clone previous positions cleanly
  const prevHomePositions = state.homePositions.map((p) => ({ ...p }));
  const prevAwayPositions = state.awayPositions.map((p) => ({ ...p }));
  let nextHomePositions = prevHomePositions.map((p) => ({ ...p }));
  let nextAwayPositions = prevAwayPositions.map((p) => ({ ...p }));

  let homeGoals = state.homeGoals;
  let awayGoals = state.awayGoals;
  const stats = { ...state.stats };
  const events = [...state.events];
  const beats: MatchBeat[] = [];

  let possessionClubId = state.possessionClubId;
  let ballCarrierSlot = state.ballCarrierSlot;
  let restartState: MatchRestartState = state.restartState;
  let turnKind: MatchTurnKind = 'move';
  let lastPasserPlayerId = state.lastPasserPlayerId;
  let ballX = state.ballX;
  let ballY = state.ballY;
  let lastHighlightText = state.lastHighlightText;
  let goalFlashClubId: string | null = null;
  let nextMomentum = state.momentum * 0.92;
  let foulInjuryCandidate: { clubId: string; playerId: string } | null = null;

  const ensureActiveSlot = (clubId: string, preferred: number): number => {
    const activeMap = clubId === homeClub.id ? homeActiveMap : awayActiveMap;
    if (activeMap.has(preferred)) return preferred;
    for (let s = 1; s < 11; s++) {
      if (activeMap.has(s)) return s;
    }
    return 0;
  };
  ballCarrierSlot = ensureActiveSlot(possessionClubId, ballCarrierSlot);

  const getTeamMeta = (clubId: string) => {
    const isHome = clubId === homeClub.id;
    return {
      isHome,
      club: isHome ? homeClub : awayClub,
      oppClub: isHome ? awayClub : homeClub,
      tactics: isHome ? state.homeTactics : state.awayTactics,
      oppTactics: isHome ? state.awayTactics : state.homeTactics,
      activeMap: isHome ? homeActiveMap : awayActiveMap,
      oppActiveMap: isHome ? awayActiveMap : homeActiveMap,
      players: isHome ? updatedHomePlayers : updatedAwayPlayers,
      oppPlayers: isHome ? updatedAwayPlayers : updatedHomePlayers,
      dir: isHome ? 1 : -1,
    };
  };

  const getPlayerBySlot = (
    activeMap: Map<number, LiveMatchPlayerState>,
    slot: number
  ): Player | undefined => {
    const live = activeMap.get(slot);
    return live ? playerMap.get(live.playerId) : undefined;
  };

  // =========================================================================
  // CASE 1: PENDING CENTER KICKOFF (Start of half or right after a Goal!)
  // =========================================================================
  if (restartState === 'kickoff') {
    turnKind = 'kickoff';
    const meta = getTeamMeta(possessionClubId);
    const kickSlot = findKickoffSlot(meta.tactics, meta.players);
    ballCarrierSlot = kickSlot;

    const homeKickPos = buildKickoffPositions(state.homeTactics, true, meta.isHome, kickSlot);
    const awayKickPos = buildKickoffPositions(state.awayTactics, false, !meta.isHome, kickSlot);
    for (let i = 0; i < 11; i++) {
      prevHomePositions[i] = { ...homeKickPos[i] };
      prevAwayPositions[i] = { ...awayKickPos[i] };
    }
    nextHomePositions = homeKickPos.map((p) => ({ ...p }));
    nextAwayPositions = awayKickPos.map((p) => ({ ...p }));

    const ownPos = meta.isHome ? nextHomePositions : nextAwayPositions;
    let recvSlot = -1;
    let bestRecvDist = Infinity;
    for (let s = 1; s < 11; s++) {
      if (s === kickSlot || !meta.activeMap.has(s)) continue;
      const d = Math.hypot(ownPos[s].x - 50, ownPos[s].y - 50);
      if (d < bestRecvDist) {
        bestRecvDist = d;
        recvSlot = s;
      }
    }
    if (recvSlot === -1) recvSlot = kickSlot;

    const kicker = getPlayerBySlot(meta.activeMap, kickSlot);
    const receiver = getPlayerBySlot(meta.activeMap, recvSlot);
    const recvCoord = ownPos[recvSlot];

    beats.push({
      id: `m${nextMinute}_ko`,
      action: 'kickoff',
      turnKind: 'kickoff',
      clubId: possessionClubId,
      fromSlot: kickSlot,
      toSlot: recvSlot,
      fromX: 50,
      fromY: 50,
      toX: recvCoord.x,
      toY: recvCoord.y,
      carrierName: getShortPlayerName(kicker?.name),
      targetName: getShortPlayerName(receiver?.name),
      movingActor: 'none',
    });

    ballCarrierSlot = recvSlot;
    ballX = recvCoord.x;
    ballY = recvCoord.y;
    restartState = 'open_play';
    lastPasserPlayerId = kicker?.id;
    if (meta.isHome) stats.homePasses += 1;
    else stats.awayPasses += 1;
    lastHighlightText = `${nextMinute}' — Đá giữa sân: ${kicker?.name ?? meta.club.shortName} giao bóng cho ${receiver?.name ?? 'đồng đội'}.`;
  }
  // =========================================================================
  // CASE 2: PENDING GOAL KICK (Opponent missed shot -> GK kicks/passes out!)
  // =========================================================================
  else if (restartState === 'goalkick') {
    turnKind = 'goalkick';
    const meta = getTeamMeta(possessionClubId);
    ballCarrierSlot = 0;

    const homeGkPos = buildGoalKickPositions(state.homeTactics, true, meta.isHome);
    const awayGkPos = buildGoalKickPositions(state.awayTactics, false, !meta.isHome);
    for (let i = 0; i < 11; i++) {
      prevHomePositions[i] = { ...homeGkPos[i] };
      prevAwayPositions[i] = { ...awayGkPos[i] };
    }
    nextHomePositions = homeGkPos.map((p) => ({ ...p }));
    nextAwayPositions = awayGkPos.map((p) => ({ ...p }));

    const ownPos = meta.isHome ? nextHomePositions : nextAwayPositions;
    const oppPos = meta.isHome ? nextAwayPositions : nextHomePositions;
    const gkCoord = ownPos[0];
    const gkPlayer = getPlayerBySlot(meta.activeMap, 0);

    const preferLong = meta.tactics.passing === 'direct';
    const candidates: number[] = [];
    for (let s = 1; s < 11; s++) {
      if (!meta.activeMap.has(s)) continue;
      candidates.push(s);
    }
    candidates.sort((a, b) => {
      const distA = Math.abs(ownPos[a].x - gkCoord.x);
      const distB = Math.abs(ownPos[b].x - gkCoord.x);
      return preferLong ? distB - distA : distA - distB;
    });
    const pickPool = candidates.slice(0, Math.min(4, candidates.length));
    const targetSlot = pickPool.length > 0 ? pickFrom(pickPool, rng) : 1;
    const targetCoord = ownPos[targetSlot];
    const targetPlayer = getPlayerBySlot(meta.activeMap, targetSlot);

    const oppWinChance = preferLong ? 0.22 : 0.08;
    const nearestOpp = findNearestOpponentOutfield(targetCoord, oppPos, meta.oppActiveMap);
    const intercepted = Boolean(nearestOpp && rng() < oppWinChance);

    if (intercepted && nearestOpp) {
      const oppPlayer = getPlayerBySlot(meta.oppActiveMap, nearestOpp.slot);
      beats.push({
        id: `m${nextMinute}_gk`,
        action: 'goalkick',
        turnKind: 'goalkick',
        clubId: possessionClubId,
        fromSlot: 0,
        fromX: gkCoord.x,
        fromY: gkCoord.y,
        toX: nearestOpp.pos.x,
        toY: nearestOpp.pos.y,
        lofted: true,
        carrierName: getShortPlayerName(gkPlayer?.name),
        targetName: getShortPlayerName(oppPlayer?.name),
        interceptedByClubId: meta.oppClub.id,
        interceptedBySlot: nearestOpp.slot,
        movingActor: 'none',
      });
      possessionClubId = meta.oppClub.id;
      ballCarrierSlot = nearestOpp.slot;
      ballX = nearestOpp.pos.x;
      ballY = nearestOpp.pos.y;
      lastPasserPlayerId = undefined;
      lastHighlightText = `${nextMinute}' — Phát bóng lên: Thủ môn ${gkPlayer?.name ?? meta.club.shortName} phát bóng dài nhưng ${oppPlayer?.name ?? 'đối phương'} cắt được bóng!`;
    } else {
      beats.push({
        id: `m${nextMinute}_gk`,
        action: 'goalkick',
        turnKind: 'goalkick',
        clubId: possessionClubId,
        fromSlot: 0,
        toSlot: targetSlot,
        fromX: gkCoord.x,
        fromY: gkCoord.y,
        toX: targetCoord.x,
        toY: targetCoord.y,
        lofted: preferLong,
        carrierName: getShortPlayerName(gkPlayer?.name),
        targetName: getShortPlayerName(targetPlayer?.name),
        movingActor: 'none',
      });
      ballCarrierSlot = targetSlot;
      ballX = targetCoord.x;
      ballY = targetCoord.y;
      lastPasserPlayerId = gkPlayer?.id;
      if (meta.isHome) stats.homePasses += 1;
      else stats.awayPasses += 1;
      lastHighlightText = `${nextMinute}' — Phát bóng lên: Thủ môn ${gkPlayer?.name ?? meta.club.shortName} phát bóng tới chân ${targetPlayer?.name ?? 'đồng đội'}.`;
    }
    restartState = 'open_play';
  }
  // =========================================================================
  // CASE 3: OPEN PLAY — 1 OF 4 DISCRETE TURNS (Shot | Tackle | Pass | Move)
  // =========================================================================
  else {
    const meta = getTeamMeta(possessionClubId);
    const ownPrev = meta.isHome ? prevHomePositions : prevAwayPositions;
    const oppPrev = meta.isHome ? prevAwayPositions : prevHomePositions;
    const carrierPos = ownPrev[ballCarrierSlot];
    const carrierLive = meta.activeMap.get(ballCarrierSlot);
    const carrierPlayer = getPlayerBySlot(meta.activeMap, ballCarrierSlot);

    const goalX = meta.isHome ? 98 : 2;
    const distToGoal = Math.hypot(goalX - carrierPos.x, 50 - carrierPos.y);
    const nearestDef = findNearestOpponentOutfield(carrierPos, oppPrev, meta.oppActiveMap);

    // 1) Shot probability (strictly closer to opponent's goal, lower shot frequency)
    let pShot = 0;
    if (ballCarrierSlot > 0 && distToGoal <= 28) {
      const mentBonus =
        meta.tactics.mentality === 'all_out_attack'
          ? 0.07
          : meta.tactics.mentality === 'control'
          ? 0.04
          : meta.tactics.mentality === 'very_defensive'
          ? -0.04
          : 0;
      const shootAttrBonus = ((carrierPlayer?.attributes.shooting ?? 65) - 65) * 0.0035;
      if (distToGoal <= 16) pShot = clamp(0.42 + mentBonus + shootAttrBonus, 0.28, 0.56);
      else if (distToGoal <= 22) pShot = clamp(0.24 + mentBonus + shootAttrBonus, 0.14, 0.36);
      else pShot = clamp(0.11 + mentBonus * 0.5 + shootAttrBonus, 0.05, 0.18);
    }

    // 2) Tackle / Dispossess probability (when an opponent defender is nearby)
    let pTackle = 0;
    if (ballCarrierSlot > 0 && nearestDef && nearestDef.dist <= 20) {
      const pressBonus =
        meta.oppTactics.pressing === 'gegenpress'
          ? 0.06
          : meta.oppTactics.pressing === 'medium'
          ? 0.025
          : -0.025;
      const tackStyleBonus =
        meta.oppTactics.tackling === 'aggressive'
          ? 0.035
          : meta.oppTactics.tackling === 'cautious'
          ? -0.035
          : 0;
      const proxBonus = nearestDef.dist <= 9 ? 0.06 : nearestDef.dist <= 15 ? 0.025 : 0;
      pTackle = clamp(0.10 + pressBonus + tackStyleBonus + proxBonus, 0.06, 0.22);
    }

    // 3) Pass probability (moderately reduced so movement turns dominate)
    let pPass =
      ballCarrierSlot === 0
        ? 0.80
        : meta.tactics.passing === 'short'
        ? 0.25
        : meta.tactics.passing === 'direct'
        ? 0.22
        : 0.21;
    if (nearestDef && nearestDef.dist <= 8 && ballCarrierSlot > 0) {
      pPass += 0.03;
    }

    // Guarantee a strong share of short movement turns for outfield players
    const nonMoveSum = pShot + pTackle + pPass;
    const maxNonMove = ballCarrierSlot === 0 ? 0.86 : distToGoal <= 16 ? 0.68 : 0.48;
    if (nonMoveSum > maxNonMove) {
      const scale = maxNonMove / nonMoveSum;
      pShot *= scale;
      pTackle *= scale;
      pPass *= scale;
    }

    const roll = rng();

    // -----------------------------------------------------------------------
    // TURN A: SÚT BÓNG — ONLY defending GK moves out to save, all 21 others STAND STILL!
    // -----------------------------------------------------------------------
    if (roll < pShot) {
      turnKind = 'shot';
      const defGkLive = meta.oppActiveMap.get(0);
      const defGkPlayer = getPlayerBySlot(meta.oppActiveMap, 0);

      const atkEff = meta.isHome ? homeAtkEff : awayAtkEff;
      const defEff = meta.isHome ? awayDefEff : homeDefEff;
      const shooterSkill = carrierPlayer?.attributes.shooting ?? 66;
      const gkSkill = defGkPlayer?.attributes.defending ?? 66;

      // Higher finishing accuracy to compensate for closer-range, less-frequent shots
      const distFactor = clamp((28 - distToGoal) / 18, 0.24, 1.0);
      const anglePenalty = Math.abs(carrierPos.y - 50) > 22 ? 0.86 : 1.0;
      const skillEdge = (shooterSkill - gkSkill) * 0.0045 + (atkEff - defEff) * 0.005;
      const xg = clamp((0.22 + distFactor * 0.28 + skillEdge) * anglePenalty, 0.16, 0.62);
      const goalProb = clamp(xg * 1.24, 0.25, 0.64);
      const saveProb = clamp(0.22 + (gkSkill - shooterSkill) * 0.0035, 0.14, 0.30);

      if (meta.isHome) {
        stats.homeShots += 1;
        stats.homeXg = Math.round((stats.homeXg + xg) * 100) / 100;
      } else {
        stats.awayShots += 1;
        stats.awayXg = Math.round((stats.awayXg + xg) * 100) / 100;
      }

      // Defending GK steps out from goal line to narrow angle & block
      const gkStepOutX = meta.isHome ? 91.2 : 8.8;
      const shotRoll = rng();
      const targetCornerY = rng() < 0.5 ? 43 + rng() * 5 : 52 + rng() * 5;

      const updateDefGkPos = (x: number, y: number) => {
        const prevGk = meta.isHome ? prevAwayPositions[0] : prevHomePositions[0];
        let nextX = x;
        let nextY = y;
        if (Math.hypot(nextX - prevGk.x, nextY - prevGk.y) < 1.2) {
          nextX = meta.isHome
            ? prevGk.x > 92 ? 89.8 : 93.2
            : prevGk.x < 8 ? 10.2 : 6.8;
          nextY = clamp(prevGk.y + (prevGk.y >= 50 ? -2.4 : 2.4), 41, 59);
        }
        if (meta.isHome) {
          nextAwayPositions[0] = { x: nextX, y: nextY };
        } else {
          nextHomePositions[0] = { x: nextX, y: nextY };
        }
      };

      if (shotRoll < goalProb) {
        // GOAL! Next turn resets to CENTER KICKOFF (đá giữa sân)!
        const gkDiveY = clamp(50 + (targetCornerY - 50) * 0.55, 42, 58);
        updateDefGkPos(gkStepOutX, gkDiveY);

        if (meta.isHome) {
          homeGoals += 1;
          stats.homeShotsOnTarget += 1;
        } else {
          awayGoals += 1;
          stats.awayShotsOnTarget += 1;
        }
        if (carrierLive) {
          carrierLive.goals += 1;
          carrierLive.rating = Math.min(9.9, Math.round((carrierLive.rating + 0.9) * 10) / 10);
        }
        let assistPlayer: Player | undefined;
        if (lastPasserPlayerId && lastPasserPlayerId !== carrierPlayer?.id) {
          const assistLive = meta.players.find(
            (p) => p.playerId === lastPasserPlayerId && !p.subbedOff && !p.redCard
          );
          if (assistLive) {
            assistLive.assists += 1;
            assistLive.rating = Math.min(9.8, Math.round((assistLive.rating + 0.5) * 10) / 10);
            assistPlayer = playerMap.get(assistLive.playerId);
          }
        }
        if (defGkLive) {
          defGkLive.rating = Math.max(4.8, Math.round((defGkLive.rating - 0.3) * 10) / 10);
        }

        const goalXNet = meta.isHome ? 99 : 1;
        beats.push({
          id: `m${nextMinute}_goal`,
          action: 'goal',
          turnKind: 'shot',
          clubId: meta.club.id,
          fromSlot: ballCarrierSlot,
          fromX: carrierPos.x,
          fromY: carrierPos.y,
          toX: goalXNet,
          toY: targetCornerY,
          lofted: distToGoal > 18,
          carrierName: getShortPlayerName(carrierPlayer?.name),
          keeperDiveY: gkDiveY,
          movingActor: { clubId: meta.oppClub.id, slot: 0 },
        });

        const goalText = assistPlayer
          ? `VÀO!!! ${carrierPlayer?.name ?? 'Tiền đạo'} dứt điểm hạ gục thủ môn ${defGkPlayer?.name ?? 'đối phương'} (kiến tạo: ${assistPlayer.name})! Tỷ số ${homeGoals}-${awayGoals}.`
          : `VÀO!!! ${carrierPlayer?.name ?? 'Cầu thủ'} tung cú sút hiểm hóc ghi bàn cho ${meta.club.name}! Tỷ số ${homeGoals}-${awayGoals}.`;
        events.push({
          minute: nextMinute,
          type: 'goal',
          clubId: meta.club.id,
          playerId: carrierPlayer?.id,
          assistPlayerId: assistPlayer?.id,
          text: goalText,
        });

        goalFlashClubId = meta.club.id;
        nextMomentum = clamp(nextMomentum + (meta.isHome ? 28 : -28), -100, 100);

        // After goal -> conceded team kicks off from center circle!
        possessionClubId = meta.oppClub.id;
        ballCarrierSlot = findKickoffSlot(meta.oppTactics, meta.oppPlayers);
        restartState = 'kickoff';
        ballX = goalXNet;
        ballY = targetCornerY;
        lastPasserPlayerId = undefined;
        lastHighlightText = `${nextMinute}' — ${goalText} Chuẩn bị đá giữa sân.`;
      } else if (shotRoll < goalProb + saveProb) {
        // GK RUSHES OUT & SAVES! Ball locks onto GK!
        const saveY = clamp(targetCornerY, 42, 58);
        updateDefGkPos(gkStepOutX, saveY);

        if (meta.isHome) stats.homeShotsOnTarget += 1;
        else stats.awayShotsOnTarget += 1;

        if (defGkLive) {
          defGkLive.rating = Math.min(9.7, Math.round((defGkLive.rating + 0.35) * 10) / 10);
        }

        beats.push({
          id: `m${nextMinute}_save`,
          action: 'save',
          turnKind: 'shot',
          clubId: meta.club.id,
          fromSlot: ballCarrierSlot,
          fromX: carrierPos.x,
          fromY: carrierPos.y,
          toX: gkStepOutX,
          toY: saveY,
          lofted: distToGoal > 20,
          carrierName: getShortPlayerName(carrierPlayer?.name),
          targetName: getShortPlayerName(defGkPlayer?.name),
          keeperDiveY: saveY,
          interceptedByClubId: meta.oppClub.id,
          interceptedBySlot: 0,
          movingActor: { clubId: meta.oppClub.id, slot: 0 },
        });

        const saveText = `${carrierPlayer?.name ?? 'Cầu thủ'} dứt điểm căng nhưng thủ môn ${defGkPlayer?.name ?? 'đối phương'} lao ra cản phá ôm gọn bóng!`;
        events.push({
          minute: nextMinute,
          type: 'save',
          clubId: meta.oppClub.id,
          playerId: defGkPlayer?.id,
          text: saveText,
        });

        possessionClubId = meta.oppClub.id;
        ballCarrierSlot = 0;
        ballX = gkStepOutX;
        ballY = saveY;
        restartState = 'open_play';
        lastPasserPlayerId = undefined;
        nextMomentum = clamp(nextMomentum + (meta.isHome ? -8 : 8), -100, 100);
        lastHighlightText = `${nextMinute}' — ${saveText}`;
      } else {
        // SHOT MISSED -> Next turn opponent GK takes GOAL KICK (phát bóng lên)!
        const missTop = rng() < 0.5;
        const missY = missTop ? 33 + rng() * 5 : 62 + rng() * 5;
        const gkReachY = clamp(missTop ? 43 : 57, 42, 58);
        updateDefGkPos(gkStepOutX, gkReachY);

        const isWoodwork = rng() < 0.14;
        const missX = meta.isHome ? 99 : 1;

        beats.push({
          id: `m${nextMinute}_miss`,
          action: isWoodwork ? 'woodwork' : 'miss',
          turnKind: 'shot',
          clubId: meta.club.id,
          fromSlot: ballCarrierSlot,
          fromX: carrierPos.x,
          fromY: carrierPos.y,
          toX: missX,
          toY: missY,
          lofted: true,
          carrierName: getShortPlayerName(carrierPlayer?.name),
          keeperDiveY: gkReachY,
          movingActor: { clubId: meta.oppClub.id, slot: 0 },
        });

        const missText = isWoodwork
          ? `XÀ NGANG! Cú sút của ${carrierPlayer?.name ?? 'cầu thủ'} dội khung gỗ ra ngoài — ${meta.oppClub.name} phát bóng lên!`
          : `${carrierPlayer?.name ?? 'Cầu thủ'} sút trượt khung thành! ${meta.oppClub.name} được hưởng quả phát bóng lên.`;
        events.push({
          minute: nextMinute,
          type: isWoodwork ? 'woodwork' : 'miss',
          clubId: meta.club.id,
          playerId: carrierPlayer?.id,
          text: missText,
        });

        possessionClubId = meta.oppClub.id;
        ballCarrierSlot = 0;
        restartState = 'goalkick';
        ballX = missX;
        ballY = missY;
        lastPasserPlayerId = undefined;
        lastHighlightText = `${nextMinute}' — ${missText}`;
      }
    }
    // -----------------------------------------------------------------------
    // TURN B: CƯỚP BÓNG — ONLY the tackling player moves, all 21 others STAND STILL!
    // -----------------------------------------------------------------------
    else if (roll < pShot + pTackle && nearestDef) {
      turnKind = 'tackle';
      const tacklerSlot = nearestDef.slot;
      const tacklerLive = meta.oppActiveMap.get(tacklerSlot);
      const tacklerPlayer = getPlayerBySlot(meta.oppActiveMap, tacklerSlot);

      // Tackler moves directly to carrier; ALL 21 other players stay strictly frozen!
      let lungeX = clamp(carrierPos.x + meta.dir * 1.9, 5, 95);
      let lungeY = clamp(carrierPos.y + (nearestDef.pos.y >= carrierPos.y ? 1.6 : -1.6), 7, 93);
      if (Math.hypot(lungeX - nearestDef.pos.x, lungeY - nearestDef.pos.y) < 1.0) {
        lungeX = clamp(carrierPos.x - meta.dir * 1.6, 5, 95);
        lungeY = clamp(carrierPos.y + (nearestDef.pos.y >= carrierPos.y ? -2.2 : 2.2), 7, 93);
      }
      if (meta.isHome) {
        nextAwayPositions[tacklerSlot] = { x: lungeX, y: lungeY };
      } else {
        nextHomePositions[tacklerSlot] = { x: lungeX, y: lungeY };
      }

      const defSkill = tacklerPlayer?.attributes.defending ?? 65;
      const dribSkill = carrierPlayer?.attributes.dribbling ?? 65;
      const stealProb = clamp(0.56 + (defSkill - dribSkill) * 0.008, 0.38, 0.72);
      const foulCardProb = clamp(
        0.22 +
          (meta.oppTactics.tackling === 'aggressive' ? 0.08 : meta.oppTactics.tackling === 'cautious' ? -0.06 : 0),
        0.14,
        0.34
      );

      const tackleRoll = rng();

      if (tackleRoll < stealProb) {
        // CLEAN STEAL -> Ball locks onto tackler's feet!
        if (meta.isHome) stats.awayTackles += 1;
        else stats.homeTackles += 1;

        if (tacklerLive) {
          tacklerLive.rating = Math.min(9.5, Math.round((tacklerLive.rating + 0.25) * 10) / 10);
        }

        beats.push({
          id: `m${nextMinute}_tackle_win`,
          action: 'tackle',
          turnKind: 'tackle',
          clubId: meta.oppClub.id,
          fromSlot: tacklerSlot,
          fromX: carrierPos.x,
          fromY: carrierPos.y,
          toX: lungeX,
          toY: lungeY,
          carrierName: getShortPlayerName(tacklerPlayer?.name),
          targetName: getShortPlayerName(carrierPlayer?.name),
          defenderSlot: tacklerSlot,
          ballLockedToCarrier: true,
          movingActor: { clubId: meta.oppClub.id, slot: tacklerSlot },
        });

        possessionClubId = meta.oppClub.id;
        ballCarrierSlot = tacklerSlot;
        ballX = lungeX;
        ballY = lungeY;
        lastPasserPlayerId = undefined;
        nextMomentum = clamp(nextMomentum + (meta.isHome ? -10 : 10), -100, 100);
        lastHighlightText = `${nextMinute}' — Cướp bóng: ${tacklerPlayer?.name ?? 'Hậu vệ'} băng vào cướp gọn bóng trong chân ${carrierPlayer?.name ?? 'đối thủ'}!`;
      } else if (tackleRoll < stealProb + foulCardProb) {
        // FAILED TACKLE -> FOUL + YELLOW/RED CARD!
        let cardType: 'yellow' | 'red' = 'yellow';
        if (tacklerLive) {
          if (tacklerLive.yellowCard || rng() < 0.05) {
            tacklerLive.redCard = true;
            tacklerLive.rating = Math.max(3.8, Math.round((tacklerLive.rating - 1.1) * 10) / 10);
            cardType = 'red';
          } else {
            tacklerLive.yellowCard = true;
            tacklerLive.rating = Math.max(4.5, Math.round((tacklerLive.rating - 0.35) * 10) / 10);
            cardType = 'yellow';
          }
        }

        const cardText =
          cardType === 'red'
            ? `THẺ ĐỎ! ${tacklerPlayer?.name ?? 'Cầu thủ'} cướp bóng hỏng, phạm lỗi thô bạo với ${carrierPlayer?.name ?? 'đối phương'} và bị truất quyền thi đấu!`
            : `THẺ VÀNG! ${tacklerPlayer?.name ?? 'Cầu thủ'} lao vào cướp bóng hỏng, phạm lỗi với ${carrierPlayer?.name ?? 'đối phương'}.`;
        events.push({
          minute: nextMinute,
          type: cardType,
          clubId: meta.oppClub.id,
          playerId: tacklerPlayer?.id,
          text: cardText,
        });

        beats.push({
          id: `m${nextMinute}_tackle_card`,
          action: 'tackle',
          turnKind: 'tackle',
          clubId: meta.club.id,
          fromSlot: ballCarrierSlot,
          fromX: carrierPos.x,
          fromY: carrierPos.y,
          toX: carrierPos.x,
          toY: carrierPos.y,
          carrierName: getShortPlayerName(carrierPlayer?.name),
          targetName: getShortPlayerName(tacklerPlayer?.name),
          defenderSlot: tacklerSlot,
          cardShown: cardType,
          ballLockedToCarrier: true,
          movingActor: { clubId: meta.oppClub.id, slot: tacklerSlot },
        });

        ballX = carrierPos.x;
        ballY = carrierPos.y;
        lastHighlightText = `${nextMinute}' — ${cardText}`;

        // Hard foul can injure the ball carrier — much higher risk when carrier's stamina is low
        if (carrierLive && carrierPlayer && !carrierLive.injured) {
          const carrierMedMult = getClubMedicalEffects(meta.club).staminaDrainMultiplier;
          const foulInjProb = calculateMinuteInjuryProbability(carrierLive.stamina, {
            physical: carrierPlayer.attributes.physical,
            age: carrierPlayer.age,
            medicalMultiplier: carrierMedMult,
            isTackleFoul: true,
            isGoalkeeper: ballCarrierSlot === 0,
          });
          if (rng() < foulInjProb) {
            foulInjuryCandidate = { clubId: meta.club.id, playerId: carrierPlayer.id };
          }
        }
      } else {
        // FAILED TACKLE (NO FOUL): carrier shields & keeps ball!
        beats.push({
          id: `m${nextMinute}_tackle_fail`,
          action: 'tackle',
          turnKind: 'tackle',
          clubId: meta.club.id,
          fromSlot: ballCarrierSlot,
          fromX: carrierPos.x,
          fromY: carrierPos.y,
          toX: carrierPos.x,
          toY: carrierPos.y,
          carrierName: getShortPlayerName(carrierPlayer?.name),
          targetName: getShortPlayerName(tacklerPlayer?.name),
          defenderSlot: tacklerSlot,
          ballLockedToCarrier: true,
          movingActor: { clubId: meta.oppClub.id, slot: tacklerSlot },
        });

        ballX = carrierPos.x;
        ballY = carrierPos.y;
        lastHighlightText = `${nextMinute}' — ${tacklerPlayer?.name ?? 'Hậu vệ'} lao vào cướp bóng bất thành, ${carrierPlayer?.name ?? 'cầu thủ'} vẫn giữ chắc bóng trong chân.`;
      }
    }
    // -----------------------------------------------------------------------
    // TURN C: CHUYỀN BÓNG — Ball travels to teammate OR strays to opponent's feet!
    // -----------------------------------------------------------------------
    else if (roll < pShot + pTackle + pPass) {
      turnKind = 'pass';
      const teammates: { slot: number; pos: PitchCoord; score: number }[] = [];
      for (let s = 0; s < 11; s++) {
        if (s === ballCarrierSlot || !meta.activeMap.has(s)) continue;
        if (s === 0 && ((meta.isHome && carrierPos.x > 36) || (!meta.isHome && carrierPos.x < 64))) {
          continue;
        }
        const pos = ownPrev[s];
        const dist = Math.hypot(pos.x - carrierPos.x, pos.y - carrierPos.y);
        const forwardGain = (pos.x - carrierPos.x) * meta.dir;
        const stylePref =
          meta.tactics.passing === 'short'
            ? dist <= 26
              ? 18
              : -10
            : meta.tactics.passing === 'direct'
            ? forwardGain > 10
              ? 22
              : 0
            : forwardGain > 4
            ? 14
            : 2;
        const oppClose = findNearestOpponentOutfield(pos, oppPrev, meta.oppActiveMap);
        const spaceBonus = oppClose ? Math.min(12, oppClose.dist * 0.8) : 8;
        const score = Math.max(
          1,
          20 + forwardGain * 0.55 + stylePref + spaceBonus - Math.abs(dist - 20) * 0.25
        );
        teammates.push({ slot: s, pos, score });
      }

      teammates.sort((a, b) => b.score - a.score);
      const topTargets = teammates.slice(0, Math.min(4, teammates.length));
      const totalScore = topTargets.reduce((acc, t) => acc + t.score, 0);
      let rPick = rng() * totalScore;
      let chosen = topTargets[0];
      for (const t of topTargets) {
        rPick -= t.score;
        if (rPick <= 0) {
          chosen = t;
          break;
        }
      }

      if (chosen) {
        const targetPlayer = getPlayerBySlot(meta.activeMap, chosen.slot);
        const passDist = Math.hypot(chosen.pos.x - carrierPos.x, chosen.pos.y - carrierPos.y);
        const passAttr = carrierPlayer?.attributes.passing ?? 65;
        const pressPenalty =
          meta.oppTactics.pressing === 'gegenpress'
            ? 0.05
            : meta.oppTactics.pressing === 'medium'
            ? 0.02
            : 0;
        const distPenalty = Math.max(0, (passDist - 18) * 0.0045);
        const passAcc = clamp(0.84 + (passAttr - 65) * 0.004 - distPenalty - pressPenalty, 0.56, 0.93);

        const isLofted = passDist > 30;
        const passSuccess = rng() < passAcc;

        if (passSuccess) {
          if (meta.isHome) {
            stats.homePasses += 1;
            stats.homePassAcc = Math.round(stats.homePassAcc * 0.92 + 100 * 0.08);
          } else {
            stats.awayPasses += 1;
            stats.awayPassAcc = Math.round(stats.awayPassAcc * 0.92 + 100 * 0.08);
          }

          beats.push({
            id: `m${nextMinute}_pass_ok`,
            action: passDist > 26 ? 'through_ball' : 'pass',
            turnKind: 'pass',
            clubId: meta.club.id,
            fromSlot: ballCarrierSlot,
            toSlot: chosen.slot,
            fromX: carrierPos.x,
            fromY: carrierPos.y,
            toX: chosen.pos.x,
            toY: chosen.pos.y,
            lofted: isLofted,
            carrierName: getShortPlayerName(carrierPlayer?.name),
            targetName: getShortPlayerName(targetPlayer?.name),
            movingActor: 'none',
          });

          lastPasserPlayerId = carrierPlayer?.id;
          ballCarrierSlot = chosen.slot;
          ballX = chosen.pos.x;
          ballY = chosen.pos.y;
          nextMomentum = clamp(nextMomentum + (meta.isHome ? 3 : -3), -100, 100);
          lastHighlightText = `${nextMinute}' — Chuyền bóng: ${carrierPlayer?.name ?? 'Cầu thủ'} chuyền chính xác sang chân ${targetPlayer?.name ?? 'đồng đội'}.`;
        } else {
          // MISPLACED PASS -> Ball strays directly to an opponent player's feet!
          const midPt: PitchCoord = {
            x: (carrierPos.x + chosen.pos.x) * 0.55,
            y: (carrierPos.y + chosen.pos.y) * 0.55,
          };
          const interceptor =
            findNearestOpponentOutfield(midPt, oppPrev, meta.oppActiveMap) ??
            findNearestOpponentOutfield(chosen.pos, oppPrev, meta.oppActiveMap);

          if (meta.isHome) {
            stats.homePasses += 1;
            stats.homePassAcc = Math.round(stats.homePassAcc * 0.92);
          } else {
            stats.awayPasses += 1;
            stats.awayPassAcc = Math.round(stats.awayPassAcc * 0.92);
          }

          const intSlot = interceptor?.slot ?? 1;
          const intPos = interceptor?.pos ?? oppPrev[intSlot];
          const intPlayer = getPlayerBySlot(meta.oppActiveMap, intSlot);

          beats.push({
            id: `m${nextMinute}_pass_miss`,
            action: 'pass',
            turnKind: 'pass',
            clubId: meta.club.id,
            fromSlot: ballCarrierSlot,
            fromX: carrierPos.x,
            fromY: carrierPos.y,
            toX: intPos.x,
            toY: intPos.y,
            lofted: isLofted,
            carrierName: getShortPlayerName(carrierPlayer?.name),
            targetName: getShortPlayerName(intPlayer?.name),
            interceptedByClubId: meta.oppClub.id,
            interceptedBySlot: intSlot,
            movingActor: 'none',
          });

          possessionClubId = meta.oppClub.id;
          ballCarrierSlot = intSlot;
          ballX = intPos.x;
          ballY = intPos.y;
          lastPasserPlayerId = undefined;
          nextMomentum = clamp(nextMomentum + (meta.isHome ? -7 : 7), -100, 100);
          lastHighlightText = `${nextMinute}' — Chuyền hỏng: Đường chuyền của ${carrierPlayer?.name ?? 'cầu thủ'} trượt sang chân ${intPlayer?.name ?? 'cầu thủ đội bạn'}!`;
        }
      }
    }
    // -----------------------------------------------------------------------
    // TURN D: DI CHUYỂN NGẮN — Carrier dribbles a short step (ball fixed at feet) & all players move a short segment!
    // -----------------------------------------------------------------------
    else {
      turnKind = 'move';
      const pace = carrierPlayer?.attributes.pace ?? 66;
      const carrierStep = clamp(7.8 + (pace - 60) * 0.09 + rng() * 3.5, 7.0, 12.5);

      const inFinalThird = meta.isHome ? carrierPos.x >= 62 : carrierPos.x <= 38;
      const towardCenter = inFinalThird ? (50 - carrierPos.y) * 0.26 : 0;
      const lateralBias =
        carrierPos.y < 24
          ? 3.2 + rng() * 3.5
          : carrierPos.y > 76
          ? -(3.2 + rng() * 3.5)
          : towardCenter + (rng() - 0.5) * 7.5;
      const forwardPush = ballCarrierSlot === 0 ? 3.2 : carrierStep * 0.92;
      const newCarrierPos: PitchCoord = {
        x: clamp(carrierPos.x + meta.dir * forwardPush, 7, 93),
        y: clamp(carrierPos.y + lateralBias, 9, 91),
      };

      const homeTargets = computeShortTacticalTargets(
        state.homeTactics,
        true,
        meta.isHome,
        newCarrierPos.x,
        newCarrierPos.y
      );
      const awayTargets = computeShortTacticalTargets(
        state.awayTactics,
        false,
        !meta.isHome,
        newCarrierPos.x,
        newCarrierPos.y
      );

      const teamStepMax = 6.8;
      for (let i = 0; i < 11; i++) {
        nextHomePositions[i] = moveTowardShort(prevHomePositions[i], homeTargets[i], i === 0 ? 3.5 : teamStepMax);
        nextAwayPositions[i] = moveTowardShort(prevAwayPositions[i], awayTargets[i], i === 0 ? 3.5 : teamStepMax);
      }

      if (meta.isHome) {
        nextHomePositions[ballCarrierSlot] = newCarrierPos;
      } else {
        nextAwayPositions[ballCarrierSlot] = newCarrierPos;
      }

      if (nearestDef && ballCarrierSlot > 0) {
        const pressMax =
          meta.oppTactics.pressing === 'gegenpress'
            ? 9.2
            : meta.oppTactics.pressing === 'medium'
            ? 7.6
            : 6.0;
        const pressTarget: PitchCoord = {
          x: clamp(newCarrierPos.x + meta.dir * 3.5, 6, 94),
          y: newCarrierPos.y,
        };
        if (meta.isHome) {
          nextAwayPositions[nearestDef.slot] = moveTowardShort(
            prevAwayPositions[nearestDef.slot],
            pressTarget,
            pressMax
          );
        } else {
          nextHomePositions[nearestDef.slot] = moveTowardShort(
            prevHomePositions[nearestDef.slot],
            pressTarget,
            pressMax
          );
        }
      }

      beats.push({
        id: `m${nextMinute}_move`,
        action: 'dribble',
        turnKind: 'move',
        clubId: meta.club.id,
        fromSlot: ballCarrierSlot,
        toSlot: ballCarrierSlot,
        fromX: carrierPos.x,
        fromY: carrierPos.y,
        toX: newCarrierPos.x,
        toY: newCarrierPos.y,
        carrierName: getShortPlayerName(carrierPlayer?.name),
        defenderSlot: nearestDef?.slot,
        ballLockedToCarrier: true,
        movingActor: 'all',
      });

      ballX = newCarrierPos.x;
      ballY = newCarrierPos.y;
      nextMomentum = clamp(nextMomentum + (meta.isHome ? 2 : -2), -100, 100);
      const zoneLabel =
        (meta.isHome && newCarrierPos.x >= 70) || (!meta.isHome && newCarrierPos.x <= 30)
          ? 'áp sát vòng cấm địa'
          : 'qua khu vực giữa sân';
      lastHighlightText = `${nextMinute}' — Di chuyển: ${carrierPlayer?.name ?? 'Cầu thủ'} dẫn bóng ${zoneLabel}.`;
    }
  }

  if (beats.length === 0) {
    beats.push({
      id: `m${nextMinute}_hold`,
      action: 'dribble',
      turnKind: 'move',
      clubId: possessionClubId,
      fromSlot: ballCarrierSlot,
      toSlot: ballCarrierSlot,
      fromX: ballX,
      fromY: ballY,
      toX: ballX,
      toY: ballY,
      ballLockedToCarrier: true,
      movingActor: 'none',
    });
  }

  // Update running possession share cleanly (always sums to 100)
  const homeHasBallThisTurn = possessionClubId === homeClub.id;
  const prevHomeShare = state.stats.homePossession;
  const weight = 1 / Math.max(4, nextMinute);
  const nextHomePoss = clamp(
    Math.round(prevHomeShare * (1 - weight) + (homeHasBallThisTurn ? 100 : 0) * weight),
    22,
    78
  );
  stats.homePossession = nextHomePoss;
  stats.awayPossession = 100 - nextHomePoss;

  // Phase transitions: Halftime (45') & Fulltime (90')
  let phase: LiveMatchState['phase'] = state.phase;
  if (nextMinute < 45) {
    phase = 'first_half';
  } else if (nextMinute === 45 && phase === 'first_half') {
    phase = 'halftime';
    restartState = 'kickoff';
    possessionClubId = awayClub.id;
    ballCarrierSlot = findKickoffSlot(state.awayTactics, updatedAwayPlayers);
    const htText = `Hết hiệp 1! Tỷ số tạm thời: ${homeClub.shortName} ${homeGoals} - ${awayGoals} ${awayClub.shortName}.`;
    events.push({ minute: 45, type: 'halftime', clubId: homeClub.id, text: htText });
    lastHighlightText = `45' — ${htText}`;
  } else if (nextMinute < 90) {
    phase = 'second_half';
  } else {
    phase = 'fulltime';
    const ftText = `Hết giờ! Chung cuộc: ${homeClub.name} ${homeGoals} - ${awayGoals} ${awayClub.name}.`;
    events.push({ minute: 90, type: 'fulltime', clubId: homeClub.id, text: ftText });
    lastHighlightText = `90' — ${ftText}`;
    for (const p of updatedHomePlayers) {
      if (awayGoals === 0 && p.slotIndex <= 4) p.rating = Math.min(9.5, p.rating + 0.5);
      if (homeGoals > awayGoals) p.rating = Math.min(9.8, p.rating + 0.3);
      else if (homeGoals < awayGoals) p.rating = Math.max(4.8, p.rating - 0.25);
    }
    for (const p of updatedAwayPlayers) {
      if (homeGoals === 0 && p.slotIndex <= 4) p.rating = Math.min(9.5, p.rating + 0.5);
      if (awayGoals > homeGoals) p.rating = Math.min(9.8, p.rating + 0.3);
      else if (awayGoals < homeGoals) p.rating = Math.max(4.8, p.rating - 0.25);
    }
  }

  let nextState: LiveMatchState = {
    ...state,
    minute: nextMinute,
    phase,
    homeGoals,
    awayGoals,
    stats,
    events,
    ballX,
    ballY,
    possessionClubId,
    ballCarrierSlot,
    restartState,
    turnKind,
    lastPasserPlayerId,
    prevHomePositions,
    prevAwayPositions,
    homePositions: nextHomePositions,
    awayPositions: nextAwayPositions,
    momentum: Math.round(clamp(nextMomentum, -100, 100)),
    currentBeats: beats,
    homePlayers: updatedHomePlayers,
    awayPlayers: updatedAwayPlayers,
    lastHighlightText,
    goalFlashClubId,
  };

  // Stamina-driven injury evaluation (foul impact first, otherwise fatigue strain across active players)
  if (phase !== 'fulltime' && nextMinute >= 3) {
    if (foulInjuryCandidate) {
      nextState = applyMatchInjury(
        nextState,
        foulInjuryCandidate.clubId,
        foulInjuryCandidate.playerId,
        'foul',
        clubsMap,
        playerMap,
        rng
      );
    } else {
      const checkCandidates: { clubId: string; club: Club; live: LiveMatchPlayerState }[] = [];
      for (const lp of nextState.homePlayers) {
        if (!lp.subbedOff && !lp.redCard && !lp.injured) {
          checkCandidates.push({ clubId: homeClub.id, club: homeClub, live: lp });
        }
      }
      for (const lp of nextState.awayPlayers) {
        if (!lp.subbedOff && !lp.redCard && !lp.injured) {
          checkCandidates.push({ clubId: awayClub.id, club: awayClub, live: lp });
        }
      }
      // Prioritize checking lowest-stamina players first (max 1 fatigue injury per minute)
      checkCandidates.sort((a, b) => a.live.stamina - b.live.stamina);
      for (const item of checkCandidates) {
        const baseP = playerMap.get(item.live.playerId);
        const medMult = getClubMedicalEffects(item.club).staminaDrainMultiplier;
        const prob = calculateMinuteInjuryProbability(item.live.stamina, {
          physical: baseP?.attributes.physical,
          age: baseP?.age,
          medicalMultiplier: medMult,
          isGoalkeeper: item.live.slotIndex === 0,
        });
        if (rng() < prob) {
          nextState = applyMatchInjury(
            nextState,
            item.clubId,
            item.live.playerId,
            'fatigue',
            clubsMap,
            playerMap,
            rng
          );
          break;
        }
      }
    }
  }

  // Run Smart AI Manager decisions for AI-controlled clubs during live play
  if (phase === 'second_half') {
    if (homeClub.id !== userClubId) {
      nextState = applyAiClubManagement(nextState, homeClub.id, clubsMap, playerMap, rng);
    }
    if (awayClub.id !== userClubId) {
      nextState = applyAiClubManagement(nextState, awayClub.id, clubsMap, playerMap, rng);
    }
  }

  return nextState;
}

export function performLiveSubstitution(
  state: LiveMatchState,
  clubId: string,
  outPlayerId: string,
  inPlayerId: string,
  playerMap: Map<string, Player>,
  reasonPrefix = 'Thay người'
): LiveMatchState {
  const isHome = clubId === state.homeClubId;
  const subsUsed = isHome ? state.homeSubsUsed : state.awaySubsUsed;
  if (subsUsed >= 5) return state;

  const list = isHome ? [...state.homePlayers] : [...state.awayPlayers];
  const tactics = isHome
    ? { ...state.homeTactics, lineup: [...state.homeTactics.lineup], bench: [...state.homeTactics.bench] }
    : { ...state.awayTactics, lineup: [...state.awayTactics.lineup], bench: [...state.awayTactics.bench] };

  const outIdx = list.findIndex((p) => p.playerId === outPlayerId && !p.subbedOff && !p.redCard);
  if (outIdx === -1) return state;
  if (!tactics.bench.includes(inPlayerId)) return state;
  const inPlayer = playerMap.get(inPlayerId);
  if (inPlayer && isPlayerInjured(inPlayer)) return state;

  const slotIndex = list[outIdx].slotIndex;
  list[outIdx] = { ...list[outIdx], subbedOff: true };
  list.push({
    playerId: inPlayerId,
    slotIndex,
    stamina: inPlayer ? Math.min(100, inPlayer.stamina + 4) : 95,
    rating: 6.4,
    goals: 0,
    assists: 0,
    yellowCard: false,
    redCard: false,
    subbedOff: false,
  });

  tactics.lineup[slotIndex] = inPlayerId;
  tactics.bench = tactics.bench.filter((id) => id !== inPlayerId);

  const outPlayer = playerMap.get(outPlayerId);
  const subEvent: MatchEvent = {
    minute: state.minute,
    type: 'sub',
    clubId,
    playerId: inPlayerId,
    text: `${reasonPrefix}: ${inPlayer?.name ?? 'Dự bị'} vào sân thay cho ${outPlayer?.name ?? 'Cầu thủ'}.`,
  };

  return {
    ...state,
    homePlayers: isHome ? list : state.homePlayers,
    awayPlayers: isHome ? state.awayPlayers : list,
    homeTactics: isHome ? tactics : state.homeTactics,
    awayTactics: isHome ? state.awayTactics : tactics,
    homeSubsUsed: isHome ? subsUsed + 1 : state.homeSubsUsed,
    awaySubsUsed: isHome ? state.awaySubsUsed : subsUsed + 1,
    events: [...state.events, subEvent],
    lastHighlightText: `${state.minute}' — ${subEvent.text}`,
  };
}

export function simulateFullMatchQuick(
  fixture: Fixture,
  clubsMap: Map<string, Club>,
  playerMap: Map<string, Player>,
  seed: number,
  userClubId?: string
): LiveMatchState {
  const homeClub = clubsMap.get(fixture.homeClubId)!;
  const awayClub = clubsMap.get(fixture.awayClubId)!;
  let state = createInitialLiveMatch(fixture, homeClub, awayClub, Array.from(playerMap.values()));
  state.phase = 'first_half';
  const rng = createMatchRng(seed);

  for (let m = 0; m < 90; m++) {
    state = simulateMinuteStep(state, clubsMap, playerMap, rng, userClubId);
    if (state.phase === 'halftime') {
      state = { ...state, phase: 'second_half' };
    }
  }
  return state;
}

export interface LivePitchContext {
  clubId: string;
  possessionClubId: string;
  activeBeat?: MatchBeat | null;
  beatProgress?: number; // 0..1 within current beat
}

export function getPitchCoordinatesForLiveMatch(
  tactics: TeamTactics,
  isHome: boolean,
  ballX: number,
  ballY: number,
  context?: LivePitchContext
): { slotIndex: number; x: number; y: number }[] {
  const def = FORMATIONS[tactics.formation];
  const hasPossession = context ? context.clubId === context.possessionClubId : false;
  const beat = context?.activeBeat ?? null;
  const beatT = context?.beatProgress ?? 0.5;
  const isCornerSetPiece = beat?.action === 'corner';
  const isShotEvent =
    beat && (beat.action === 'shot' || beat.action === 'goal' || beat.action === 'save' || beat.action === 'woodwork' || beat.action === 'miss');

  const lineShift =
    tactics.defensiveLine === 'high' ? 8.5 : tactics.defensiveLine === 'deep' ? -7.5 : 0;
  const mentalityShift =
    tactics.mentality === 'all_out_attack'
      ? 10
      : tactics.mentality === 'control'
      ? 5
      : tactics.mentality === 'very_defensive'
      ? -8
      : tactics.mentality === 'counter'
      ? -3
      : 0;
  const widthFactor =
    hasPossession
      ? tactics.width === 'wide'
        ? 1.15
        : tactics.width === 'narrow'
        ? 0.85
        : 1.0
      : 0.78; // Compact horizontal block when defending!

  // Determine pressing defender slot when out of possession
  const pressingSlot =
    !hasPossession && beat?.defenderSlot !== undefined ? beat.defenderSlot : -1;

  const baseCoords = def.slots.map((slot) => {
    const slotInstr = tactics.slotInstructions[slot.index];
    const duty = slotInstr?.duty ?? slot.defaultDuty;
    const role = slotInstr?.role ?? slot.defaultRole;
    const depth = 100 - slot.y; // 10 = GK, 85 = ST
    const dir = isHome ? 1 : -1;

    // 1. Goalkeeper realistic angle-bisecting & diving logic
    if (slot.index === 0) {
      const sweeperPush = role === 'gk_sweeper' ? 3.5 : 0;
      const ballThreat = isHome ? clamp((50 - ballX) / 50, 0, 1) : clamp((ballX - 50) / 50, 0, 1);
      let gkX = isHome
        ? 4.2 + (1 - ballThreat) * (3.5 + sweeperPush)
        : 95.8 - (1 - ballThreat) * (3.5 + sweeperPush);
      let gkY = 50 + (ballY - 50) * 0.24;

      // Lateral dive when facing an active shot!
      if (!hasPossession && isShotEvent && beat?.keeperDiveY !== undefined) {
        gkX = isHome ? 4.8 : 95.2;
        gkY = 50 + (beat.keeperDiveY - 50) * Math.min(1, beatT * 1.4);
      }

      return {
        slotIndex: 0,
        x: clamp(gkX, 3.2, 96.8),
        y: clamp(gkY, 39, 61),
      };
    }

    // 2. Duty & possession progression adjustments
    let dutyPush = 0;
    if (hasPossession) {
      if (duty === 'attack') dutyPush = 8.5;
      else if (duty === 'support') dutyPush = 3.5;
      else dutyPush = -3;
    } else {
      if (duty === 'defend') dutyPush = -6.5;
      else if (duty === 'support') dutyPush = -3;
      else dutyPush = 2;
    }

    const baseDepth = clamp(
      depth + lineShift * 0.6 + mentalityShift * 0.55 + dutyPush,
      13,
      89
    );

    const anchorX = isHome ? baseDepth : 100 - baseDepth;
    const rawY = isHome ? slot.x : 100 - slot.x;
    const shapedY = 50 + (rawY - 50) * widthFactor;

    // Ball-side compactness when defending vs balanced spacing when attacking
    const xPull = hasPossession ? 0.34 : 0.42;
    const yPull = hasPossession ? 0.2 : 0.4;

    let targetX = anchorX * (1 - xPull) + ballX * xPull;
    let targetY = shapedY * (1 - yPull) + ballY * yPull;

    // Corner kick box crowding (CBs push into box on corners!)
    if (isCornerSetPiece && beat) {
      const boxX = beat.clubId === context?.clubId ? (isHome ? 88 : 12) : isHome ? 10 : 90;
      if (slot.positionGroup === 'FWD' || slot.position === 'CB') {
        targetX = boxX + ((slot.index % 3) - 1) * 3.5;
        targetY = 38 + (slot.index % 5) * 6;
      }
    }

    // Active ball carrier & pass receiver lock onto beat coordinates!
    if (beat && context && beat.clubId === context.clubId) {
      if (slot.index === beat.fromSlot) {
        if (beat.action === 'dribble') {
          targetX = beat.fromX + (beat.toX - beat.fromX) * beatT;
          targetY = beat.fromY + (beat.toY - beat.fromY) * beatT;
        } else {
          // Passer/shooter stays at release point with natural follow-through
          targetX = beat.fromX + dir * Math.min(2.2, beatT * 2.2);
          targetY = beat.fromY;
        }
      } else if (beat.toSlot !== undefined && slot.index === beat.toSlot) {
        // Receiver runs into the pass target cleanly
        targetX = targetX * (1 - beatT * 0.78) + beat.toX * (beatT * 0.78);
        targetY = targetY * (1 - beatT * 0.78) + beat.toY * (beatT * 0.78);
      } else if (hasPossession && duty === 'attack') {
        // Off-the-ball forward run into space ahead of the ball
        targetX += dir * 4.5;
      }
    }

    // Active pressing defender sprints to close down the ball carrier!
    if (!hasPossession && slot.index === pressingSlot) {
      const pressWeight =
        tactics.pressing === 'gegenpress' ? 0.88 : tactics.pressing === 'medium' ? 0.74 : 0.56;
      targetX = targetX * (1 - pressWeight) + (ballX - dir * 2.2) * pressWeight;
      targetY = targetY * (1 - pressWeight) + ballY * pressWeight;
    }

    return {
      slotIndex: slot.index,
      x: clamp(targetX, 4, 96),
      y: clamp(targetY, 6, 94),
    };
  });

  // Extra second-man press under Gegenpress (closest non-GK midfielder/defender closes passing lane)
  if (!hasPossession && tactics.pressing === 'gegenpress') {
    let secondBestIdx = -1;
    let bestDist = Infinity;
    for (let i = 1; i < baseCoords.length; i++) {
      if (i === pressingSlot) continue;
      const d = Math.hypot(baseCoords[i].x - ballX, baseCoords[i].y - ballY);
      if (d < bestDist) {
        bestDist = d;
        secondBestIdx = i;
      }
    }
    if (secondBestIdx > 0 && bestDist < 34) {
      baseCoords[secondBestIdx].x = clamp(baseCoords[secondBestIdx].x * 0.58 + ballX * 0.42, 6, 94);
      baseCoords[secondBestIdx].y = clamp(baseCoords[secondBestIdx].y * 0.58 + ballY * 0.42, 8, 92);
    }
  }

  return baseCoords;
}
