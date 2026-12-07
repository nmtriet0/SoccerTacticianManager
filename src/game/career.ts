import {
  applyPlayerTimeProgression,
  createInitialWorld,
  createUserAvatarPlayer,
  DEFAULT_STARTING_CLUB_ID,
  DIVISION_LABELS,
  getUserPlayerOvrCap,
  isPlayerInjured,
  USER_PLAYER_ETERNAL_AGE,
} from './data';
import {
  ensureClubFacilities,
  getClubCommercialEffects,
  getClubMedicalEffects,
  getClubNegotiationEffects,
  getClubStadiumEffects,
  getClubTrainingEffects,
} from './facilities';
import {
  computeStandings,
  generateLeagueSchedule,
  simulateFullMatchQuick,
} from './matchEngine';
import { autoPickLineup } from './tactics';
import { generateIncomingOfferForPlayer } from './transfers';
import {
  Club,
  DivisionLevel,
  GameSaveState,
  IncomingTransferOffer,
  LiveMatchState,
  Player,
  SpecificPosition,
} from './types';

export const SAVE_STORAGE_KEY = 'chi_huy_san_co_save_v1';

export function createNewCareer(
  userClubId: string = DEFAULT_STARTING_CLUB_ID,
  seasonNumber = 1,
  seed = 20260417,
  userPlayerOptions?: { name?: string; position?: SpecificPosition }
): GameSaveState {
  const { clubs: baseClubs, players: basePlayers } = createInitialWorld(seed + seasonNumber * 101);
  const resolvedClubId = baseClubs.some((c) => c.id === userClubId)
    ? userClubId
    : DEFAULT_STARTING_CLUB_ID;

  // Add the user's custom "Tôi" player (OVR 70, eternal age 23) to the user's club and re-pick starting XI
  const userAvatar = createUserAvatarPlayer(
    resolvedClubId,
    userPlayerOptions?.name,
    userPlayerOptions?.position ?? 'ST',
    seed
  );
  const players = [userAvatar, ...basePlayers];
  const clubs = baseClubs.map((c) => {
    if (c.id !== resolvedClubId) return c;
    const squad = players.filter((p) => p.clubId === resolvedClubId);
    const { lineup, bench } = autoPickLineup(squad, c.tactics.formation);
    return {
      ...c,
      tactics: {
        ...c.tactics,
        lineup,
        bench,
      },
    };
  });

  const fixtures = generateLeagueSchedule(clubs);

  // Seed 2 initial incoming transfer bids for user's transfer-listed or bench players (never for "Tôi")
  const userSquad = players.filter((p) => p.clubId === resolvedClubId && !p.isUserPlayer);
  const initialOffers: IncomingTransferOffer[] = [];
  const listed = userSquad.filter((p) => p.transferListed);
  const candidateTargets = listed.length > 0 ? listed.slice(0, 2) : userSquad.slice(12, 14);

  candidateTargets.forEach((p, idx) => {
    const offer = generateIncomingOfferForPlayer(p, clubs, resolvedClubId, 1, seed + idx * 37);
    if (offer) initialOffers.push(offer);
  });

  return {
    seasonNumber,
    currentRound: 1,
    userClubId: resolvedClubId,
    clubs,
    players,
    fixtures,
    shortlistIds: [],
    incomingOffers: initialOffers,
    transferHistory: [],
    boardConfidence: 76,
    lastMatchSummary: null,
  };
}

export function applyCompletedMatchAndAdvanceRound(
  save: GameSaveState,
  completedUserMatch: LiveMatchState
): GameSaveState {
  const round = save.currentRound;
  const clubsMap = new Map(save.clubs.map((c) => [c.id, { ...c }]));
  const playersMap = new Map(
    save.players.map((p) => [
      p.id,
      { ...p, stats: { ...p.stats }, attributes: { ...p.attributes } },
    ])
  );

  // Track players who suffer a fresh injury in this round so we don't immediately tick them down by 1
  const newlyInjuredIds = new Set<string>();

  // Apply match results & player stats helper
  const applyMatchStatsToPlayers = (match: LiveMatchState) => {
    const allAppearances = [...match.homePlayers, ...match.awayPlayers];
    for (const mp of allAppearances) {
      const p = playersMap.get(mp.playerId);
      if (!p) continue;
      p.stats.appearances += 1;
      p.stats.goals += mp.goals;
      p.stats.assists += mp.assists;
      if (mp.yellowCard) p.stats.yellowCards += 1;
      if (mp.redCard) p.stats.redCards += 1;
      p.stats.ratingSum = Math.round((p.stats.ratingSum + mp.rating) * 10) / 10;
      p.stamina = Math.max(20, Math.round(mp.stamina));

      // Persist match injury
      if (mp.injured && (mp.injuryRounds ?? 0) > 0) {
        p.injuryRounds = mp.injuryRounds;
        p.injuryType = mp.injuryType ?? 'Chấn thương cơ';
        p.morale = Math.max(35, p.morale - 6);
        newlyInjuredIds.add(p.id);
      }

      // Morale shift
      const isHome = p.clubId === match.homeClubId;
      const myGoals = isHome ? match.homeGoals : match.awayGoals;
      const oppGoals = isHome ? match.awayGoals : match.homeGoals;
      const moraleDelta = myGoals > oppGoals ? 4 : myGoals < oppGoals ? -4 : 1;
      p.morale = Math.max(35, Math.min(99, p.morale + moraleDelta + (mp.goals > 0 ? 3 : 0)));
    }
  };

  applyMatchStatsToPlayers(completedUserMatch);

  // Simulate all other fixtures in this round deterministically
  const updatedFixtures = save.fixtures.map((f) => {
    if (f.id === completedUserMatch.fixtureId) {
      return {
        ...f,
        played: true,
        homeGoals: completedUserMatch.homeGoals,
        awayGoals: completedUserMatch.awayGoals,
        homeXg: completedUserMatch.stats.homeXg,
        awayXg: completedUserMatch.stats.awayXg,
        events: completedUserMatch.events,
      };
    }
    if (f.round === round && !f.played) {
      const seed = save.seasonNumber * 10000 + round * 100 + parseInt(f.id.replace(/\D/g, ''), 10);
      const sim = simulateFullMatchQuick(f, clubsMap, playersMap, seed);
      applyMatchStatsToPlayers(sim);
      return {
        ...f,
        played: true,
        homeGoals: sim.homeGoals,
        awayGoals: sim.awayGoals,
        homeXg: sim.stats.homeXg,
        awayXg: sim.stats.awayXg,
        events: sim.events,
      };
    }
    return f;
  });

  // Weekly stamina recovery (scaled by Medical Center) + age-based OVR/attribute evolution (scaled by Training Ground)
  const playedIds = new Set([
    ...completedUserMatch.homePlayers.map((p) => p.playerId),
    ...completedUserMatch.awayPlayers.map((p) => p.playerId),
  ]);

  // Evolve regular players first, then evolve user avatar ("Tôi") against the club's top-11 avg + 5 OVR cap
  const userAvatarIds: string[] = [];
  for (const [pid, p] of playersMap.entries()) {
    const club = clubsMap.get(p.clubId);
    const med = getClubMedicalEffects(club);
    const train = getClubTrainingEffects(club);

    const recovery = playedIds.has(p.id) ? med.recoveryPlayed : med.recoveryRested;
    p.stamina = Math.min(100, p.stamina + recovery);

    // Tick down pre-existing injuries (players injured before this round recover 1 round per week)
    if (!newlyInjuredIds.has(p.id) && (p.injuryRounds ?? 0) > 0) {
      const nextRounds = (p.injuryRounds ?? 0) - 1;
      p.injuryRounds = nextRounds > 0 ? nextRounds : 0;
      if (nextRounds <= 0) {
        p.injuryType = undefined;
      }
    }

    if (p.isUserPlayer) {
      userAvatarIds.push(pid);
      continue;
    }

    const evolved = applyPlayerTimeProgression(p, {
      isSeasonEnd: false,
      round,
      growthIntervalRounds: train.growthIntervalRounds,
      maxGrowthAge: train.maxGrowthAge,
    });
    playersMap.set(pid, evolved);
  }

  for (const pid of userAvatarIds) {
    const p = playersMap.get(pid);
    if (!p) continue;
    const club = clubsMap.get(p.clubId);
    const train = getClubTrainingEffects(club);
    const evolved = applyPlayerTimeProgression(p, {
      isSeasonEnd: false,
      round,
      growthIntervalRounds: train.growthIntervalRounds,
      maxGrowthAge: train.maxGrowthAge,
      maxOvrCap: getUserPlayerOvrCap(),
      playedThisRound: playedIds.has(p.id),
    });
    playersMap.set(pid, evolved);
  }

  // Keep AI club lineups healthy by re-picking if any starter is injured;
  // for the user's club, auto-swap any newly injured starter onto the bench so they rest cleanly
  for (const [cid, c] of clubsMap.entries()) {
    const hasInjuredStarter = c.tactics.lineup.some((pid) => isPlayerInjured(playersMap.get(pid)));
    if (!hasInjuredStarter) continue;
    const clubSquad = Array.from(playersMap.values()).filter((p) => p.clubId === cid);
    if (cid !== save.userClubId) {
      const { lineup, bench } = autoPickLineup(clubSquad, c.tactics.formation);
      c.tactics = { ...c.tactics, lineup, bench };
    } else {
      const lineup = [...c.tactics.lineup];
      const bench = [...c.tactics.bench];
      const inLineupSet = new Set(lineup);
      for (let i = 0; i < lineup.length; i++) {
        const starter = playersMap.get(lineup[i]);
        if (!starter || !isPlayerInjured(starter)) continue;
        const healthyCandidates = clubSquad
          .filter((p) => !inLineupSet.has(p.id) && !isPlayerInjured(p))
          .sort((a, b) => {
            const grpA = a.positionGroup === starter.positionGroup ? 12 : 0;
            const grpB = b.positionGroup === starter.positionGroup ? 12 : 0;
            return b.ovr + grpB - (a.ovr + grpA);
          });
        if (healthyCandidates.length === 0) continue;
        const sub = healthyCandidates[0];
        inLineupSet.delete(lineup[i]);
        inLineupSet.add(sub.id);
        const bIdx = bench.indexOf(sub.id);
        if (bIdx >= 0) bench[bIdx] = lineup[i];
        lineup[i] = sub.id;
      }
      c.tactics = { ...c.tactics, lineup, bench };
    }
  }

  // Gate receipts (Stadium) + Sponsorship (Commercial Hub) + match prize money - weekly wages for user club
  const userClub = clubsMap.get(save.userClubId)!;
  const stadiumFx = getClubStadiumEffects(userClub);
  const commercialFx = getClubCommercialEffects(userClub);
  const negotiationFx = getClubNegotiationEffects(userClub);

  const userIsHome = completedUserMatch.homeClubId === save.userClubId;
  const userGoals = userIsHome ? completedUserMatch.homeGoals : completedUserMatch.awayGoals;
  const oppGoals = userIsHome ? completedUserMatch.awayGoals : completedUserMatch.homeGoals;

  const divMeta = DIVISION_LABELS[userClub.division ?? 3];
  const winBonus =
    userGoals > oppGoals
      ? divMeta.winBonus
      : userGoals === oppGoals
      ? divMeta.drawBonus
      : divMeta.lossBonus;
  const gateBonus = userIsHome ? stadiumFx.gateRevenue : Math.round(divMeta.lossBonus * 10) / 10;
  const commercialBonus = commercialFx.roundIncome;
  const userSquad = Array.from(playersMap.values()).filter((p) => p.clubId === save.userClubId);
  const weeklyWageM = userSquad.reduce((s, p) => s + p.wage, 0) / 1000;
  const netPrize = Math.round((winBonus + gateBonus + commercialBonus - weeklyWageM) * 10) / 10;

  userClub.budget = Math.max(0.5, Math.round((userClub.budget + netPrize) * 10) / 10);

  // Board confidence adjustment (Negotiation Office cushions defeat penalty)
  const rawConfDelta = userGoals > oppGoals ? 4 : userGoals < oppGoals ? -5 : 0;
  const confDelta =
    rawConfDelta < 0 ? Math.min(-1, rawConfDelta + negotiationFx.boardLossShield) : rawConfDelta;
  const nextConfidence = Math.max(15, Math.min(99, save.boardConfidence + confDelta));

  // Pick Man of the Match
  const allMatchPlayers = [...completedUserMatch.homePlayers, ...completedUserMatch.awayPlayers];
  allMatchPlayers.sort((a, b) => b.rating - a.rating);
  const motmPlayerId = allMatchPlayers[0]?.playerId ?? '';

  // Generate 1 new AI incoming offer if user has transfer-listed players without pending offers
  const nextOffers = [...save.incomingOffers.filter((o) => o.status === 'pending')];
  const pendingPlayerIds = new Set(nextOffers.map((o) => o.playerId));
  const listedAvailable = userSquad.filter(
    (p) => p.transferListed && !p.isUserPlayer && !pendingPlayerIds.has(p.id)
  );
  if (listedAvailable.length > 0 && nextOffers.length < 4) {
    const newOffer = generateIncomingOfferForPlayer(
      listedAvailable[0],
      Array.from(clubsMap.values()),
      save.userClubId,
      round + 1,
      round * 97 + save.seasonNumber * 13
    );
    if (newOffer) nextOffers.push(newOffer);
  }

  return {
    ...save,
    currentRound: round + 1,
    clubs: Array.from(clubsMap.values()),
    players: Array.from(playersMap.values()),
    fixtures: updatedFixtures,
    incomingOffers: nextOffers,
    boardConfidence: nextConfidence,
    lastMatchSummary: {
      fixtureId: completedUserMatch.fixtureId,
      prizeMoney: netPrize,
      motmPlayerId,
    },
  };
}

export function startNextSeason(save: GameSaveState): GameSaveState {
  const nextSeason = save.seasonNumber + 1;
  const clubsMap = new Map(save.clubs.map((c) => [c.id, c]));

  // Determine Promotion & Relegation across the 3-division pyramid (Top 2 up, Bottom 2 down)
  const nextDivisionMap = new Map<string, DivisionLevel>();
  const movementMap = new Map<string, 'promoted' | 'relegated' | 'stayed'>();
  const presentDivisions = ([1, 2, 3] as DivisionLevel[]).filter((d) =>
    save.clubs.some((c) => (c.division ?? 1) === d)
  );
  const multiDivision = presentDivisions.length >= 2;

  for (const c of save.clubs) {
    nextDivisionMap.set(c.id, c.division ?? 1);
    movementMap.set(c.id, 'stayed');
  }

  if (multiDivision) {
    const adjacentPairs: Array<[DivisionLevel, DivisionLevel]> = [
      [1, 2],
      [2, 3],
    ];
    for (const [upperDiv, lowerDiv] of adjacentPairs) {
      const upperClubs = save.clubs.filter((c) => (c.division ?? 1) === upperDiv);
      const lowerClubs = save.clubs.filter((c) => (c.division ?? 1) === lowerDiv);
      const upperFixtures = save.fixtures.filter((f) => (f.division ?? 1) === upperDiv);
      const lowerFixtures = save.fixtures.filter((f) => (f.division ?? 1) === lowerDiv);
      if (
        upperClubs.length < 4 ||
        lowerClubs.length < 4 ||
        !upperFixtures.some((f) => f.played) ||
        !lowerFixtures.some((f) => f.played)
      ) {
        continue;
      }

      const upperStandings = computeStandings(upperClubs, upperFixtures);
      const lowerStandings = computeStandings(lowerClubs, lowerFixtures);

      // Bottom 2 of upperDiv relegate to lowerDiv
      for (const row of upperStandings.slice(-2)) {
        nextDivisionMap.set(row.clubId, lowerDiv);
        movementMap.set(row.clubId, 'relegated');
      }
      // Top 2 of lowerDiv promote to upperDiv
      for (const row of lowerStandings.slice(0, 2)) {
        nextDivisionMap.set(row.clubId, upperDiv);
        movementMap.set(row.clubId, 'promoted');
      }
    }
  }

  // Evolve regular players by +1 year first, then evolve user avatar ("Tôi") at eternal age 23 with top-11 avg + 5 cap
  const resetSeasonPlayer = (evolved: Player): Player => ({
    ...evolved,
    stamina: 96,
    morale: 80,
    injuryRounds: 0,
    injuryType: undefined,
    stats: {
      appearances: 0,
      goals: 0,
      assists: 0,
      yellowCards: 0,
      redCards: 0,
      ratingSum: 0,
    },
  });

  const baseEvolved: Player[] = save.players.map((p) => {
    if (p.isUserPlayer) return p;
    const club = clubsMap.get(p.clubId);
    const train = getClubTrainingEffects(club);
    const evolved = applyPlayerTimeProgression(p, {
      isSeasonEnd: true,
      round: 18,
      growthIntervalRounds: train.growthIntervalRounds,
      maxGrowthAge: train.maxGrowthAge,
    });
    return resetSeasonPlayer(evolved);
  });

  const players: Player[] = baseEvolved.map((p) => {
    if (!p.isUserPlayer) return p;
    const club = clubsMap.get(p.clubId);
    const train = getClubTrainingEffects(club);
    const evolved = applyPlayerTimeProgression(p, {
      isSeasonEnd: true,
      round: 18,
      growthIntervalRounds: train.growthIntervalRounds,
      maxGrowthAge: train.maxGrowthAge,
      maxOvrCap: getUserPlayerOvrCap(),
    });
    return resetSeasonPlayer(evolved);
  });

  const clubs: Club[] = save.clubs.map((c) => {
    const squad = players.filter((p) => p.clubId === c.id);
    const { lineup, bench } = autoPickLineup(squad, c.tactics.formation);
    const nextDiv = nextDivisionMap.get(c.id) ?? c.division ?? 1;
    const movement = movementMap.get(c.id) ?? 'stayed';
    const facilities = ensureClubFacilities({ ...c, division: nextDiv });
    const commercialFx = getClubCommercialEffects({ ...c, division: nextDiv, facilities });
    const divBonus = DIVISION_LABELS[nextDiv].seasonBonus;

    let boardExpectation = c.boardExpectation;
    let targetRank = c.targetRank;
    if (movement === 'promoted') {
      boardExpectation = nextDiv === 1 ? 'Trụ hạng Giải Hạng 1' : 'Trụ hạng Giải Hạng 2';
      targetRank = 8;
    } else if (movement === 'relegated') {
      boardExpectation = 'Thăng hạng (Top 2)';
      targetRank = 2;
    }

    const prestigeDelta = movement === 'promoted' ? 4 : movement === 'relegated' ? -3 : 0;

    return {
      ...c,
      division: nextDiv,
      prestige: Math.max(40, Math.min(99, c.prestige + prestigeDelta)),
      boardExpectation,
      targetRank,
      facilities,
      budget: Math.round((c.budget + divBonus + commercialFx.seasonStartBonus) * 10) / 10,
      tactics: {
        ...c.tactics,
        lineup,
        bench,
      },
    };
  });

  return {
    ...save,
    seasonNumber: nextSeason,
    currentRound: 1,
    clubs,
    players,
    fixtures: generateLeagueSchedule(clubs),
    boardConfidence: 76,
    lastYouthIntakeRound: undefined,
    lastScoutDiscoveryRound: undefined,
    lastMatchSummary: null,
  };
}

export function saveGameToStorage(state: GameSaveState): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function loadGameFromStorage(): GameSaveState | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as GameSaveState;
      if (parsed && parsed.userClubId && Array.isArray(parsed.clubs) && Array.isArray(parsed.players)) {
        const clubIds = new Set(parsed.clubs.map((c) => c.id));
        const migratedClubs = parsed.clubs.map((c) => {
          const division: DivisionLevel = c.division ?? 1;
          return {
            ...c,
            division,
            facilities: ensureClubFacilities({ ...c, division }),
          };
        });
        const divByClub = new Map(migratedClubs.map((c) => [c.id, c.division]));
        return {
          ...parsed,
          clubs: migratedClubs,
          fixtures: (parsed.fixtures ?? []).map((f) => ({
            ...f,
            division: f.division ?? divByClub.get(f.homeClubId) ?? 1,
          })),
          // Migrate legacy saves: remove old free agents, strip deprecated potential, and enforce zero wage + eternal age 23 on "Tôi"
          players: parsed.players
            .filter((p) => Boolean(p.clubId && clubIds.has(p.clubId)))
            .map((p) => {
              const { potential: _legacyPot, ...cleanPlayer } = p as Player & { potential?: number };
              void _legacyPot;
              if (cleanPlayer.isUserPlayer) {
                return {
                  ...cleanPlayer,
                  age: USER_PLAYER_ETERNAL_AGE,
                  wage: 0,
                  userGrowthProgress: cleanPlayer.userGrowthProgress ?? 0,
                };
              }
              return cleanPlayer;
            }),
        };
      }
    }
  } catch {
    return null;
  }
  return null;
}
