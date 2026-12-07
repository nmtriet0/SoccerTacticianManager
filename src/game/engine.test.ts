import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPlayerTimeProgression,
  calculateMinuteInjuryProbability,
  CLUB_TEMPLATES,
  createInitialWorld,
  DEFAULT_STARTING_CLUB_ID,
  FORMATIONS,
  getPlayerAgePhase,
  getUserPlayerOvrCap,
  isPlayerInjured,
  USER_PLAYER_MAX_OVR,
} from './data';
import {
  autoPickLineup,
  evaluateTactics,
  getPositionalFit,
  switchFormation,
} from './tactics';
import {
  canReleasePlayer,
  canSellPlayer,
  createTransferNegotiation,
  determinePlayerDemandedWage,
  evaluateClubFeeOffer,
  evaluateContractTerms,
  MIN_SQUAD_SIZE,
} from './transfers';
import {
  computeStandings,
  createInitialLiveMatch,
  createMatchRng,
  generateLeagueSchedule,
  getPitchCoordinatesForLiveMatch,
  performLiveSubstitution,
  simulateFullMatchQuick,
  simulateMinuteStep,
} from './matchEngine';
import {
  canUpgradeFacility,
  FACILITY_ORDER,
  generateScoutedGemPlayer,
  generateYouthAcademyGraduate,
  getClubCommercialEffects,
  getClubStadiumEffects,
  MAX_FACILITY_LEVEL,
  upgradeClubFacility,
} from './facilities';
import { applyCompletedMatchAndAdvanceRound, createNewCareer, startNextSeason } from './career';

test('world generation creates 30 clubs across 3 divisions (10 each) with selectable Division 3 starters and zero free agents', () => {
  const { clubs, players } = createInitialWorld(2026);
  assert.equal(clubs.length, 30, 'Should create 30 clubs across 3 divisions');
  for (const div of [1, 2, 3] as const) {
    const divClubs = clubs.filter((c) => c.division === div);
    assert.equal(divClubs.length, 10, `Division ${div} must have 10 clubs`);
  }
  const selectable = CLUB_TEMPLATES.filter((c) => c.featuredPlayable);
  assert.equal(selectable.length, 4, 'Should offer 4 selectable starting clubs');
  for (const tmpl of selectable) {
    assert.equal(tmpl.division, 3, `${tmpl.name} must start in Division 3`);
  }
  for (const club of clubs) {
    const squad = players.filter((p) => p.clubId === club.id);
    assert.equal(squad.length, 19, `${club.name} should have 19 players`);
    assert.equal(club.tactics.lineup.length, 11);
  }
  const freeAgents = players.filter((p) => !p.clubId);
  assert.equal(freeAgents.length, 0, 'Free agents must be completely removed');
});

test('tactical evaluation responds accurately to mentality, pressing, and out-of-position swaps', () => {
  const { clubs, players } = createInitialWorld(2026);
  const club = clubs[0];
  const squad = players.filter((p) => p.clubId === club.id);

  const balancedEval = evaluateTactics(squad, {
    ...club.tactics,
    mentality: 'balanced',
    pressing: 'low',
    tempo: 'slow',
  });

  const attackPressEval = evaluateTactics(squad, {
    ...club.tactics,
    mentality: 'all_out_attack',
    pressing: 'gegenpress',
    tempo: 'high',
  });

  assert.ok(attackPressEval.attack > balancedEval.attack, 'All-out attack must increase attack rating');
  assert.ok(attackPressEval.defense < balancedEval.defense, 'All-out attack must reduce defense rating');
  assert.ok(attackPressEval.staminaDrain > balancedEval.staminaDrain, 'Gegenpressing + high tempo must drain more stamina');

  // Swap GK with ST (index 0 and index 9 in 4-3-3)
  const swappedLineup = [...club.tactics.lineup];
  [swappedLineup[0], swappedLineup[9]] = [swappedLineup[9], swappedLineup[0]];
  const swappedEval = evaluateTactics(squad, { ...club.tactics, lineup: swappedLineup });
  assert.ok(swappedEval.outOfPositionCount >= 2, 'Swapping GK and ST must flag out-of-position players');
  assert.ok(swappedEval.cohesion < balancedEval.cohesion, 'Out-of-position swaps must lower cohesion');

  // Verify positional fit helper
  const gk = squad.find((p) => p.position === 'GK')!;
  assert.equal(getPositionalFit(gk, 'GK'), 1.0);
  assert.equal(getPositionalFit(gk, 'ST'), 0.35);

  // Verify formation switching preserves 11 starters and valid formation slots
  const switched = switchFormation(club.tactics, '3-5-2', squad);
  assert.equal(switched.formation, '3-5-2');
  assert.equal(switched.lineup.length, FORMATIONS['3-5-2'].slots.length);
});

test('transfer negotiation enforces budget, counters low bids, accepts fair offers, and completes contract', () => {
  const { clubs, players } = createInitialWorld(2026);
  const userClub = { ...clubs[0], budget: 60 };
  const rivalClub = clubs[1];
  const target = players.find((p) => p.clubId === rivalClub.id && p.position === 'ST')!;

  const neg = createTransferNegotiation(target, rivalClub, userClub);
  assert.equal(neg.stage, 'club_fee');
  assert.ok(neg.askingPrice > 0);

  // Insultingly low bid should fail immediately
  const failed = evaluateClubFeeOffer(neg, 0.5, 0, userClub.budget);
  assert.equal(failed.stage, 'failed');

  // Slightly below min should trigger a counter-offer
  const counter = evaluateClubFeeOffer(neg, neg.minAcceptableFee * 0.85, 0, userClub.budget);
  assert.equal(counter.stage, 'club_fee');
  assert.equal(counter.roundsRemaining, 2);

  // Offering asking price should advance to contract talks
  const agreedFee = evaluateClubFeeOffer(neg, neg.askingPrice, 0, userClub.budget);
  assert.equal(agreedFee.stage, 'player_contract');
  assert.equal(agreedFee.agreedFee, neg.askingPrice);

  // Accepting player-determined wage with starter role completes indefinite contract
  const signed = evaluateContractTerms(
    agreedFee,
    target,
    'starter',
    0.5,
    userClub
  );
  assert.equal(signed.stage, 'completed');
  assert.ok(signed.playerFeedback.includes('vô thời hạn'));
});

test('squad minimum guard prevents selling below 14 players or selling last GK', () => {
  const { clubs, players } = createInitialWorld(2026);
  const squad = players.filter((p) => p.clubId === clubs[0].id);
  assert.equal(canSellPlayer(squad, squad[5].id).allowed, true);

  const shrunkSquad = squad.slice(0, MIN_SQUAD_SIZE);
  assert.equal(canSellPlayer(shrunkSquad, shrunkSquad[5].id).allowed, false);

  const singleGkSquad = squad.filter((p, idx) => !(p.position === 'GK' && idx > 0));
  const onlyGk = singleGkSquad.find((p) => p.position === 'GK')!;
  assert.equal(canSellPlayer(singleGkSquad, onlyGk.id).allowed, false);
});

test('league schedule produces 18 balanced rounds across 3 divisions and live match + round advance work end-to-end', () => {
  const career = createNewCareer(DEFAULT_STARTING_CLUB_ID, 1, 2026);
  const userClub = career.clubs.find((c) => c.id === career.userClubId)!;
  assert.equal(userClub.division, 3, 'Default new career must start in Division 3');
  assert.equal(career.fixtures.length, 270, '3 divisions × 90 fixtures = 270 total fixtures');

  for (const div of [1, 2, 3] as const) {
    const divFixtures = career.fixtures.filter((f) => f.division === div);
    assert.equal(divFixtures.length, 90, `Division ${div} must have 90 fixtures`);
    for (let r = 1; r <= 18; r++) {
      const roundFixtures = divFixtures.filter((f) => f.round === r);
      assert.equal(roundFixtures.length, 5, `Div ${div} Round ${r} should have 5 fixtures`);
      const teamsInRound = new Set<string>();
      for (const f of roundFixtures) {
        assert.notEqual(f.homeClubId, f.awayClubId);
        teamsInRound.add(f.homeClubId);
        teamsInRound.add(f.awayClubId);
      }
      assert.equal(teamsInRound.size, 10, `All 10 clubs in Div ${div} must play once in round ${r}`);
    }
  }

  // Simulate round 1 user match with live substitution
  const round1UserFixture = career.fixtures.find(
    (f) => f.round === 1 && (f.homeClubId === career.userClubId || f.awayClubId === career.userClubId)
  )!;
  const clubsMap = new Map(career.clubs.map((c) => [c.id, c]));
  const playersMap = new Map(career.players.map((p) => [p.id, p]));

  const live = createInitialLiveMatch(
    round1UserFixture,
    clubsMap.get(round1UserFixture.homeClubId)!,
    clubsMap.get(round1UserFixture.awayClubId)!,
    career.players
  );

  // Test live substitution
  const isHome = live.homeClubId === career.userClubId;
  const subOutId = (isHome ? live.homeTactics.lineup : live.awayTactics.lineup)[9];
  const subInId = (isHome ? live.homeTactics.bench : live.awayTactics.bench)[0];
  const afterSub = performLiveSubstitution(live, career.userClubId, subOutId, subInId, playersMap);
  assert.equal(isHome ? afterSub.homeSubsUsed : afterSub.awaySubsUsed, 1);

  // Run full quick match and advance round
  const completed = simulateFullMatchQuick(round1UserFixture, clubsMap, playersMap, 42);
  assert.equal(completed.phase, 'fulltime');
  assert.equal(completed.minute, 90);
  assert.equal(completed.stats.homePossession + completed.stats.awayPossession, 100);

  const nextSave = applyCompletedMatchAndAdvanceRound(career, completed);
  assert.equal(nextSave.currentRound, 2);

  const div3Clubs = nextSave.clubs.filter((c) => c.division === 3);
  const div3Fixtures = nextSave.fixtures.filter((f) => f.division === 3);
  const standings = computeStandings(div3Clubs, div3Fixtures);
  assert.equal(standings.length, 10);
  for (const row of standings) {
    assert.equal(row.played, 1, 'Every team in Division 3 must have played 1 match after round 1');
  }
});

test('discrete turn-based match engine enforces foot-locked ball, single-mover tackle/shot freezes, goal->kickoff, miss->goalkick, and realistic goals', () => {
  const career = createNewCareer('saigon_fc', 1, 2026);
  const clubsMap = new Map(career.clubs.map((c) => [c.id, c]));
  const playersMap = new Map(career.players.map((p) => [p.id, p]));
  const userFixture = career.fixtures.find(
    (f) => f.round === 1 && (f.homeClubId === career.userClubId || f.awayClubId === career.userClubId)
  )!;

  let state = createInitialLiveMatch(
    userFixture,
    clubsMap.get(userFixture.homeClubId)!,
    clubsMap.get(userFixture.awayClubId)!,
    career.players
  );
  assert.equal(state.restartState, 'kickoff');
  assert.equal(state.homePositions.length, 11);
  assert.equal(state.awayPositions.length, 11);
  state.phase = 'first_half';
  const rng = createMatchRng(202601);

  const countMoved = (prev: { x: number; y: number }[], next: { x: number; y: number }[]) => {
    const moved: number[] = [];
    for (let i = 0; i < 11; i++) {
      if (Math.hypot(next[i].x - prev[i].x, next[i].y - prev[i].y) > 0.001) {
        moved.push(i);
      }
    }
    return moved;
  };

  let observedMoves = 0;
  let observedPasses = 0;
  let observedInterceptedPasses = 0;
  let observedTackles = 0;
  let observedTackleCards = 0;
  let observedShots = 0;
  let observedKickoffs = 0;
  let observedGoalKicks = 0;

  // Verify 1 user match step-by-step for AI subs + turn invariants
  let expectedNextRestart: 'kickoff' | 'goalkick' | null = 'kickoff';
  for (let m = 0; m < 90; m++) {
    state = simulateMinuteStep(state, clubsMap, playersMap, rng, career.userClubId);
    assert.ok(state.currentBeats.length >= 1, `Minute ${state.minute} must emit at least 1 play beat`);
    assert.ok(state.momentum >= -100 && state.momentum <= 100, 'Momentum must stay within [-100, 100]');
    const beat = state.currentBeats[0];
    assert.ok(beat.fromSlot >= 0 && beat.fromSlot <= 10, 'fromSlot must be 0..10');
    assert.ok(beat.fromX >= 0 && beat.fromX <= 100 && beat.toX >= 0 && beat.toX <= 100, 'Beat X coords must be 0..100');
    assert.ok(beat.fromY >= 0 && beat.fromY <= 100 && beat.toY >= 0 && beat.toY <= 100, 'Beat Y coords must be 0..100');

    if (expectedNextRestart === 'kickoff') {
      assert.equal(state.turnKind, 'kickoff', `Minute ${state.minute} must execute center kickoff`);
      assert.equal(beat.fromX, 50);
      assert.equal(beat.fromY, 50);
    } else if (expectedNextRestart === 'goalkick') {
      assert.equal(state.turnKind, 'goalkick', `Minute ${state.minute} must execute goal kick after missed shot`);
      assert.equal(beat.fromSlot, 0);
    }

    const movedHome = countMoved(state.prevHomePositions, state.homePositions);
    const movedAway = countMoved(state.prevAwayPositions, state.awayPositions);
    const totalMoved = movedHome.length + movedAway.length;

    if (state.turnKind === 'tackle') {
      observedTackles += 1;
      if (beat.cardShown) observedTackleCards += 1;
      // CRITICAL RULE: Only the tackling player moves; all 21 other players stand completely still!
      assert.equal(totalMoved, 1, `Tackle turn at min ${state.minute} must move strictly 1 player (got ${totalMoved})`);
      assert.ok(beat.movingActor && typeof beat.movingActor === 'object');
      const movedSlot = beat.movingActor.clubId === state.homeClubId ? movedHome[0] : movedAway[0];
      assert.equal(movedSlot, beat.movingActor.slot);
    } else if (state.turnKind === 'shot') {
      observedShots += 1;
      // Verify shots are only taken close to opponent's goal (<= 28 units)
      const targetGoalX = beat.clubId === state.homeClubId ? 98 : 2;
      const shotDist = Math.hypot(targetGoalX - beat.fromX, 50 - beat.fromY);
      assert.ok(shotDist <= 28.5, `Shot at min ${state.minute} must be taken close to goal (got ${shotDist.toFixed(1)})`);
      // CRITICAL RULE: Only the defending GK (slot 0) moves out to save; all 21 other players stand still!
      assert.equal(totalMoved, 1, `Shot turn at min ${state.minute} must move strictly 1 player (defending GK), got ${totalMoved}`);
      assert.ok(beat.movingActor && typeof beat.movingActor === 'object');
      assert.equal(beat.movingActor.slot, 0);
      const movedSlot = beat.movingActor.clubId === state.homeClubId ? movedHome[0] : movedAway[0];
      assert.equal(movedSlot, 0);
    } else if (state.turnKind === 'pass') {
      observedPasses += 1;
      if (beat.interceptedBySlot !== undefined) observedInterceptedPasses += 1;
      assert.equal(totalMoved, 0, 'Pass turn must keep all 22 players still while ball travels');
    } else if (state.turnKind === 'kickoff') {
      observedKickoffs += 1;
      assert.equal(totalMoved, 0);
    } else if (state.turnKind === 'goalkick') {
      observedGoalKicks += 1;
      assert.equal(totalMoved, 0);
    } else if (state.turnKind === 'move') {
      observedMoves += 1;
      assert.equal(beat.ballLockedToCarrier, true, 'Move turn must lock ball to carrier feet');
    }

    if (beat.action === 'goal') {
      assert.equal(state.restartState, 'kickoff', 'Goal must schedule center kickoff');
      expectedNextRestart = 'kickoff';
    } else if (beat.action === 'miss' || beat.action === 'woodwork') {
      assert.equal(state.restartState, 'goalkick', 'Missed shot must schedule opponent goal kick');
      expectedNextRestart = 'goalkick';
    } else {
      expectedNextRestart = null;
    }

    if (state.phase === 'halftime') {
      state = { ...state, phase: 'second_half' };
      expectedNextRestart = 'kickoff';
    }
  }

  // AI opponent must substitute tired players in 2nd half, while user club is never auto-subbed
  const userIsHome = userFixture.homeClubId === career.userClubId;
  const userSubs = userIsHome ? state.homeSubsUsed : state.awaySubsUsed;
  const aiSubs = userIsHome ? state.awaySubsUsed : state.homeSubsUsed;
  assert.equal(userSubs, 0, 'User club must never receive automatic AI substitutions');
  assert.ok(aiSubs >= 1, 'AI opponent should perform at least 1 smart substitution in 2nd half');

  // Run 4 more matches step-by-step to ensure all turn outcomes (cards, intercepted passes, goalkicks, goals) occur cleanly
  for (let fIdx = 0; fIdx < 4; fIdx++) {
    const fx = career.fixtures[fIdx];
    let st = createInitialLiveMatch(fx, clubsMap.get(fx.homeClubId)!, clubsMap.get(fx.awayClubId)!, career.players);
    st.phase = 'first_half';
    const r = createMatchRng(900 + fIdx * 41);
    for (let m = 0; m < 90; m++) {
      st = simulateMinuteStep(st, clubsMap, playersMap, r);
      const b = st.currentBeats[0];
      if (st.turnKind === 'move') observedMoves += 1;
      else if (st.turnKind === 'pass') {
        observedPasses += 1;
        if (b.interceptedBySlot !== undefined) observedInterceptedPasses += 1;
      } else if (st.turnKind === 'tackle') {
        observedTackles += 1;
        if (b.cardShown) observedTackleCards += 1;
        assert.equal(countMoved(st.prevHomePositions, st.homePositions).length + countMoved(st.prevAwayPositions, st.awayPositions).length, 1);
      } else if (st.turnKind === 'shot') {
        observedShots += 1;
        const targetGoalX = b.clubId === st.homeClubId ? 98 : 2;
        assert.ok(Math.hypot(targetGoalX - b.fromX, 50 - b.fromY) <= 28.5);
        assert.equal(countMoved(st.prevHomePositions, st.homePositions).length + countMoved(st.prevAwayPositions, st.awayPositions).length, 1);
      } else if (st.turnKind === 'kickoff') observedKickoffs += 1;
      else if (st.turnKind === 'goalkick') observedGoalKicks += 1;
      if (st.phase === 'halftime') st = { ...st, phase: 'second_half' };
    }
  }

  assert.ok(observedMoves > observedPasses * 1.4, 'Move turns should strongly outnumber pass turns');
  assert.ok(observedPasses >= 20, 'Should observe passing turns');
  assert.ok(observedInterceptedPasses >= 3, 'Should observe misplaced/intercepted passes');
  assert.ok(observedTackles >= 10, 'Should observe tackling turns');
  assert.ok(observedTackleCards >= 1, 'Should observe failed tackles leading to cards');
  assert.ok(observedShots >= 10, 'Should observe shooting turns');
  assert.ok(observedKickoffs >= 10, 'Should observe kickoffs at start of halves & after goals');
  assert.ok(observedGoalKicks >= 2, 'Should observe goal kicks after missed shots');

  // Verify tactical pressing positioning helper remains accurate
  const homeClub = clubsMap.get(userFixture.homeClubId)!;
  const awayClub = clubsMap.get(userFixture.awayClubId)!;
  const activeBeat = state.currentBeats[0];
  const lowPressCoords = getPitchCoordinatesForLiveMatch(
    { ...awayClub.tactics, pressing: 'low' },
    false,
    60,
    25,
    { clubId: awayClub.id, possessionClubId: homeClub.id, activeBeat: { ...activeBeat, clubId: homeClub.id, defenderSlot: 5 } }
  );
  const gegenPressCoords = getPitchCoordinatesForLiveMatch(
    { ...awayClub.tactics, pressing: 'gegenpress' },
    false,
    60,
    25,
    { clubId: awayClub.id, possessionClubId: homeClub.id, activeBeat: { ...activeBeat, clubId: homeClub.id, defenderSlot: 5 } }
  );
  const distLow = Math.hypot(lowPressCoords[5].x - 60, lowPressCoords[5].y - 25);
  const distGegen = Math.hypot(gegenPressCoords[5].x - 60, gegenPressCoords[5].y - 25);
  assert.ok(distGegen < distLow, 'Gegenpressing must pull the pressing defender closer to the ball carrier');

  // Realistic multi-match goal averages across 15 simulated fixtures
  let totalGoals = 0;
  for (let i = 0; i < 15; i++) {
    const res = simulateFullMatchQuick(career.fixtures[i], clubsMap, playersMap, 500 + i * 37);
    totalGoals += res.homeGoals + res.awayGoals;
  }
  const avgGoals = totalGoals / 15;
  assert.ok(avgGoals >= 1.4 && avgGoals <= 4.5, `Average goals per match (${avgGoals.toFixed(2)}) should be realistic`);
});

test('club infrastructure supports all 7 facilities up to max level 20, upgrades, budget/max guards, youth/scout generation, and negotiation discounts', () => {
  const { clubs, players } = createInitialWorld(2026);
  const club = clubs[0];
  assert.equal(FACILITY_ORDER.length, 7, 'Must have exactly 7 club infrastructure facilities');
  assert.equal(MAX_FACILITY_LEVEL, 20, 'Maximum facility level must be 20');

  for (const id of FACILITY_ORDER) {
    assert.ok(club.facilities[id] >= 1 && club.facilities[id] <= MAX_FACILITY_LEVEL);
  }

  // Upgrade Stadium repeatedly up to Level 20 with generous budget and verify monotonic growth
  let richClub = { ...club, budget: 1000 };
  const initialStadiumLevel = richClub.facilities.stadium;
  const beforeStadiumFx = getClubStadiumEffects(richClub);
  const firstUpgrade = upgradeClubFacility(richClub, 'stadium');
  assert.equal(firstUpgrade.upgraded, true);
  assert.equal(firstUpgrade.newLevel, initialStadiumLevel + 1);
  richClub = firstUpgrade.updatedClub;

  while (richClub.facilities.stadium < MAX_FACILITY_LEVEL) {
    const step = upgradeClubFacility(richClub, 'stadium');
    assert.equal(step.upgraded, true);
    richClub = step.updatedClub;
  }
  assert.equal(richClub.facilities.stadium, 20, 'Stadium must reach level 20');
  assert.equal(canUpgradeFacility(richClub, 'stadium').allowed, false, 'Cannot upgrade past level 20');

  const afterStadiumFx = getClubStadiumEffects(richClub);
  assert.ok(afterStadiumFx.capacity > beforeStadiumFx.capacity);
  assert.ok(afterStadiumFx.gateRevenue > beforeStadiumFx.gateRevenue);
  assert.ok(afterStadiumFx.homeAdvantage > beforeStadiumFx.homeAdvantage);

  // Budget guard rejects upgrade when club lacks funds
  const brokeClub = { ...club, budget: 0.2 };
  assert.equal(canUpgradeFacility(brokeClub, 'commercial_hub').allowed, false);
  assert.equal(upgradeClubFacility(brokeClub, 'commercial_hub').upgraded, false);

  // Max level guard rejects upgrade past Level 20
  const maxedClub = {
    ...club,
    budget: 500,
    facilities: {
      ...club.facilities,
      medical_center: MAX_FACILITY_LEVEL,
      youth_academy: MAX_FACILITY_LEVEL,
      scouting_network: MAX_FACILITY_LEVEL,
    },
  };
  assert.equal(canUpgradeFacility(maxedClub, 'medical_center').allowed, false);

  // Negotiation office upgrade (Lvl 1 vs Lvl 20) lowers transfer asking price & wage demands and grants extra rounds
  const rival = clubs.find((c) => c.division === 1)!;
  const target = players.find((p) => p.clubId === rival.id && p.position === 'ST')!;
  const lvl1NegClub = { ...club, facilities: { ...club.facilities, negotiation_office: 1 } };
  const lvl20NegClub = { ...club, facilities: { ...club.facilities, negotiation_office: 20 } };
  const negLow = createTransferNegotiation(target, rival, lvl1NegClub);
  const negHigh = createTransferNegotiation(target, rival, lvl20NegClub);
  assert.ok(negHigh.askingPrice < negLow.askingPrice, 'Higher negotiation office must lower asking price');
  assert.ok(negHigh.expectedWage < negLow.expectedWage, 'Higher negotiation office must lower expected wage');
  assert.ok(negHigh.roundsRemaining > negLow.roundsRemaining, 'Higher negotiation office must grant extra rounds');

  // Youth academy & scouting network generators produce valid players without POT cap
  const existingNames = new Set(players.map((p) => p.name));
  const youth = generateYouthAcademyGraduate(maxedClub, existingNames, 777);
  assert.equal(youth.clubId, maxedClub.id);
  assert.ok(youth.age <= 19 && youth.ovr >= 75);
  assert.equal('potential' in youth, false, 'Player should not have a potential (POT) field');

  const rivalClubs = clubs.filter((c) => c.id !== maxedClub.id);
  const scoutedGem = generateScoutedGemPlayer(maxedClub, rivalClubs, existingNames, 888);
  assert.ok(
    rivalClubs.some((c) => c.id === scoutedGem.clubId),
    'Scouted gem must belong to a rival club, never null'
  );
  assert.equal(scoutedGem.transferListed, true);
  assert.ok(scoutedGem.ovr >= 80);

  // Commercial hub income scales cleanly from Lvl 1 to Lvl 20
  const lowComm = getClubCommercialEffects({ ...club, facilities: { ...club.facilities, commercial_hub: 1 } });
  const highComm = getClubCommercialEffects({ ...club, facilities: { ...club.facilities, commercial_hub: 20 } });
  assert.ok(highComm.roundIncome > lowComm.roundIncome);
  assert.ok(highComm.seasonStartBonus > lowComm.seasonStartBonus);
});

test('age-based attribute progression & decline, player-determined wages, indefinite release guards, and season rollover', () => {
  const career = createNewCareer(DEFAULT_STARTING_CLUB_ID, 1, 2026);
  const userClub = career.clubs.find((c) => c.id === career.userClubId)!;
  const rivalClub = career.clubs.find((c) => c.id !== career.userClubId)!;
  const squad = career.players.filter((p) => p.clubId === userClub.id);

  // Young prospect grows gradually (+1 OVR/season) without POT ceiling
  const youngSample = {
    ...squad.find((p) => p.positionGroup === 'FWD' && !p.isUserPlayer)!,
    age: 19,
    ovr: 72,
    ovrChange: 0,
  };
  assert.equal(getPlayerAgePhase(youngSample), 'developing');
  const grown = applyPlayerTimeProgression(youngSample, {
    isSeasonEnd: true,
    round: 18,
    growthIntervalRounds: 15,
    maxGrowthAge: 24,
  });
  assert.equal(grown.age, 20);
  assert.equal(grown.ovr, youngSample.ovr + 1, 'Young player OVR should grow gradually (+1/season)');
  assert.equal(grown.ovrChange, 1, 'Young player must record +1 ovrChange');
  assert.ok(grown.attributes.pace > youngSample.attributes.pace, 'Young player attributes must grow');

  // Aging veteran declines slowly (-1 OVR/season, no mid-season cliff at age 32)
  const vetSample = {
    ...squad.find((p) => p.positionGroup === 'MID' && !p.isUserPlayer)!,
    age: 32,
    ovr: 80,
    ovrChange: 0,
  };
  assert.equal(getPlayerAgePhase(vetSample), 'declining');
  const midSeasonVet = applyPlayerTimeProgression(vetSample, {
    isSeasonEnd: false,
    round: 9,
    growthIntervalRounds: 15,
    maxGrowthAge: 24,
  });
  assert.equal(midSeasonVet.ovr, vetSample.ovr, '32-year-old veteran should not drop mid-season');
  const declined = applyPlayerTimeProgression(vetSample, {
    isSeasonEnd: true,
    round: 18,
    growthIntervalRounds: 15,
    maxGrowthAge: 24,
  });
  assert.equal(declined.age, 33);
  assert.equal(declined.ovr, vetSample.ovr - 1, 'Veteran OVR should decline slowly (-1/season)');
  assert.equal(declined.ovrChange, -1, 'Veteran must record -1 ovrChange');
  assert.equal(declined.attributes.pace, vetSample.attributes.pace - 1, 'Veteran pace should decline slowly (-1)');
  assert.equal(declined.attributes.physical, vetSample.attributes.physical - 1, 'Veteran physical should decline slowly (-1)');

  // Player-determined wage calculation & release guard
  const demandedWage = determinePlayerDemandedWage(youngSample, rivalClub, userClub);
  assert.ok(demandedWage >= 8, 'Player-determined wage must be valid positive weekly wage');
  assert.equal(canReleasePlayer(squad, squad[5].id).allowed, true);
  assert.equal(canReleasePlayer(squad.slice(0, MIN_SQUAD_SIZE), squad[5].id).allowed, false);

  // Season rollover ages all players, maintains zero free agents, and promotes top 2 of Division 3
  const simulatedCareer = {
    ...career,
    fixtures: career.fixtures.map((f) => {
      const userWonHome = f.homeClubId === userClub.id;
      const userWonAway = f.awayClubId === userClub.id;
      return {
        ...f,
        played: true,
        homeGoals: userWonHome ? 3 : userWonAway ? 0 : 1,
        awayGoals: userWonAway ? 3 : userWonHome ? 0 : 1,
      };
    }),
  };
  const nextSeason = startNextSeason(simulatedCareer);
  assert.equal(nextSeason.seasonNumber, 2);
  assert.equal(nextSeason.players.filter((p) => !p.clubId).length, 0);
  const promotedUser = nextSeason.clubs.find((c) => c.id === userClub.id)!;
  assert.equal(promotedUser.division, 2, 'Division 3 winner must promote to Division 2 next season');
  assert.equal(nextSeason.clubs.filter((c) => c.division === 1).length, 10);
  assert.equal(nextSeason.clubs.filter((c) => c.division === 2).length, 10);
  assert.equal(nextSeason.clubs.filter((c) => c.division === 3).length, 10);
  const firstBefore = career.players.find((p) => !p.isUserPlayer)!;
  const firstAfter = nextSeason.players.find((p) => p.id === firstBefore.id)!;
  assert.equal(firstAfter.age, firstBefore.age + 1);
});

test('user avatar player ("Tôi") supports custom name, starts at OVR 70, zero wage, eternal age 23, slow growth, and cap 110', () => {
  const career = createNewCareer(DEFAULT_STARTING_CLUB_ID, 1, 2026, {
    name: 'Nguyễn Minh Triết',
    position: 'AM',
  });
  const userClub = career.clubs.find((c) => c.id === career.userClubId)!;
  const userSquad = career.players.filter((p) => p.clubId === userClub.id);
  const avatar = userSquad.find((p) => p.isUserPlayer);

  assert.ok(avatar, 'Career must include user avatar player ("Tôi")');
  assert.equal(avatar.name, 'Nguyễn Minh Triết');
  assert.equal(avatar.position, 'AM');
  assert.equal(avatar.ovr, 70, 'Initial OVR must be exactly 70');
  assert.equal(avatar.age, 23, 'Initial age must be 23');
  assert.equal(avatar.wage, 0, 'User avatar must have zero wage');
  assert.equal(avatar.userGrowthProgress, 0, 'Initial slow growth progress must be 0');
  assert.equal(getPlayerAgePhase(avatar), 'developing');
  assert.equal(getUserPlayerOvrCap(userSquad), 110, 'User avatar OVR cap must be 110');
  assert.equal(USER_PLAYER_MAX_OVR, 110);
  assert.equal(canSellPlayer(userSquad, avatar.id).allowed, false, 'User avatar cannot be sold');
  assert.equal(canReleasePlayer(userSquad, avatar.id).allowed, false, 'User avatar cannot be released');

  // Strongly reduced growth: 1 full 18-round season + season-end does NOT immediately grant +1 OVR
  let progAvatar = { ...avatar, stats: { ...avatar.stats, appearances: 18, ratingSum: 126 } };
  for (let r = 1; r <= 18; r++) {
    progAvatar = applyPlayerTimeProgression(progAvatar, {
      isSeasonEnd: false,
      round: r,
      growthIntervalRounds: 12,
      maxGrowthAge: 24,
      playedThisRound: true,
    });
  }
  progAvatar = applyPlayerTimeProgression(progAvatar, {
    isSeasonEnd: true,
    round: 18,
    growthIntervalRounds: 12,
    maxGrowthAge: 24,
  });
  assert.equal(progAvatar.age, 23, 'User avatar age must stay 23 forever');
  assert.equal(progAvatar.wage, 0, 'User avatar wage must always remain 0');
  assert.equal(progAvatar.ovr, 70, 'Slow growth should not grant +1 OVR after just 1 normal season');
  assert.ok((progAvatar.userGrowthProgress ?? 0) >= 40 && (progAvatar.userGrowthProgress ?? 0) < 100);

  // Playing a second full season crosses 100% progress and grants +1 OVR (70 -> 71)
  for (let r = 1; r <= 18; r++) {
    progAvatar = applyPlayerTimeProgression(progAvatar, {
      isSeasonEnd: false,
      round: r,
      growthIntervalRounds: 12,
      maxGrowthAge: 24,
      playedThisRound: true,
    });
  }
  progAvatar = applyPlayerTimeProgression(progAvatar, {
    isSeasonEnd: true,
    round: 18,
    growthIntervalRounds: 12,
    maxGrowthAge: 24,
  });
  assert.equal(progAvatar.age, 23);
  assert.equal(progAvatar.wage, 0);
  assert.equal(progAvatar.ovr, 71, 'User avatar should grow +1 OVR after ~2 full seasons');
  assert.ok(progAvatar.attributes.passing > avatar.attributes.passing);

  // Can grow past 99 up to 110 (including attributes up to 110), then stops cleanly at 110
  const nearCap = {
    ...avatar,
    ovr: 109,
    userGrowthProgress: 99,
    attributes: {
      pace: 108,
      shooting: 109,
      passing: 109,
      dribbling: 109,
      defending: 70,
      physical: 105,
    },
    stats: { ...avatar.stats, appearances: 15, ratingSum: 112 },
  };
  const reachedCap = applyPlayerTimeProgression(nearCap, {
    isSeasonEnd: true,
    round: 18,
    growthIntervalRounds: 12,
    maxGrowthAge: 24,
  });
  assert.equal(reachedCap.ovr, 110, 'User avatar must be able to reach OVR 110');
  assert.equal(reachedCap.attributes.passing, 110, 'Core attributes must scale up to 110');
  assert.equal(reachedCap.wage, 0);
  assert.equal(reachedCap.age, 23);
  assert.equal(getPlayerAgePhase(reachedCap), 'peak');

  const pastCap = applyPlayerTimeProgression(
    { ...reachedCap, userGrowthProgress: 99 },
    {
      isSeasonEnd: true,
      round: 18,
      growthIntervalRounds: 12,
      maxGrowthAge: 24,
    }
  );
  assert.equal(pastCap.ovr, 110, 'User avatar must never exceed OVR 110');
  assert.equal(pastCap.wage, 0);
  assert.equal(pastCap.age, 23);

  // Full season rollover preserves eternal age 23, zero wage, and advances slow progress
  const nextSeason = startNextSeason(career);
  const avatarNext = nextSeason.players.find((p) => p.isUserPlayer)!;
  assert.equal(avatarNext.age, 23, 'Avatar age must still be 23 in Season 2');
  assert.equal(avatarNext.wage, 0, 'Avatar wage must still be 0 in Season 2');
  assert.equal(avatarNext.ovr, 70, 'Single season rollover without full play should not jump OVR');
  assert.ok((avatarNext.userGrowthProgress ?? 0) > 0, 'Season rollover must record slow progress');
});

test('injury system: lower stamina sharply increases injury risk, triggers match injuries & auto-subs, persists & recovers across rounds', () => {
  // 1. Monotonic stamina -> injury probability curve (both fatigue & foul contact)
  const p90 = calculateMinuteInjuryProbability(90);
  const p70 = calculateMinuteInjuryProbability(70);
  const p50 = calculateMinuteInjuryProbability(50);
  const p30 = calculateMinuteInjuryProbability(30);
  const p15 = calculateMinuteInjuryProbability(15);
  assert.ok(p90 < p70 && p70 < p50 && p50 < p30 && p30 < p15, 'Injury probability must increase as stamina decreases');
  assert.ok(p30 / p90 > 30, 'Exhausted player (30%) must be dramatically more likely to be injured than fresh player (90%)');

  const f90 = calculateMinuteInjuryProbability(90, { isTackleFoul: true });
  const f30 = calculateMinuteInjuryProbability(30, { isTackleFoul: true });
  assert.ok(f30 > f90 * 4, 'Hard foul injury probability must be much higher at low stamina');

  // 2. Statistical check across 16 matches: exhausted squads suffer far more injuries than fresh squads
  const career = createNewCareer(DEFAULT_STARTING_CLUB_ID, 1, 2026);
  const fixture = career.fixtures.find(
    (f) => f.round === 1 && (f.homeClubId === career.userClubId || f.awayClubId === career.userClubId)
  )!;
  const clubsMap = new Map(career.clubs.map((c) => [c.id, c]));

  let freshInjuries = 0;
  let tiredInjuries = 0;
  const freshPlayersMap = new Map(career.players.map((p) => [p.id, { ...p, stamina: 96 }]));
  const tiredPlayersMap = new Map(career.players.map((p) => [p.id, { ...p, stamina: 32 }]));

  for (let i = 0; i < 16; i++) {
    const freshSim = simulateFullMatchQuick(fixture, clubsMap, freshPlayersMap, 5000 + i * 31);
    const tiredSim = simulateFullMatchQuick(fixture, clubsMap, tiredPlayersMap, 5000 + i * 31);
    freshInjuries += freshSim.events.filter((e) => e.type === 'injury').length;
    tiredInjuries += tiredSim.events.filter((e) => e.type === 'injury').length;
  }
  assert.ok(
    tiredInjuries > freshInjuries * 3 && tiredInjuries >= 8,
    `Exhausted teams must suffer many more injuries (tired=${tiredInjuries}, fresh=${freshInjuries})`
  );

  // 3. Persistence, auto-benching injured starters, recovery tick-down, and lineup protection
  const userClub = career.clubs.find((c) => c.id === career.userClubId)!;
  const starterId = userClub.tactics.lineup[9]; // ST
  const simMatch = simulateFullMatchQuick(fixture, clubsMap, freshPlayersMap, 999);
  const isUserHome = simMatch.homeClubId === userClub.id;
  const sidePlayers = isUserHome ? simMatch.homePlayers : simMatch.awayPlayers;
  const targetLive = sidePlayers.find((lp) => lp.playerId === starterId)!;
  targetLive.injured = true;
  targetLive.injuryType = 'Căng cơ đùi sau';
  targetLive.injuryRounds = 2;

  const afterRound1 = applyCompletedMatchAndAdvanceRound(career, simMatch);
  const injuredPlayerAfter1 = afterRound1.players.find((p) => p.id === starterId)!;
  assert.equal(isPlayerInjured(injuredPlayerAfter1), true);
  assert.equal(injuredPlayerAfter1.injuryRounds, 2, 'Newly injured player keeps full 2 rounds out');
  assert.equal(injuredPlayerAfter1.injuryType, 'Căng cơ đùi sau');

  const updatedUserClub = afterRound1.clubs.find((c) => c.id === userClub.id)!;
  assert.equal(
    updatedUserClub.tactics.lineup.includes(starterId),
    false,
    'Newly injured starter must be moved out of the starting XI to rest'
  );

  // autoPickLineup excludes injured player from starting XI
  const userSquadAfter1 = afterRound1.players.filter((p) => p.clubId === userClub.id);
  const picked = autoPickLineup(userSquadAfter1, updatedUserClub.tactics.formation);
  assert.equal(picked.lineup.includes(starterId), false, 'autoPickLineup must skip injured players');

  // Round 2 ticks injury down from 2 -> 1
  const r2Fix = afterRound1.fixtures.find(
    (f) => f.round === 2 && (f.homeClubId === userClub.id || f.awayClubId === userClub.id)
  )!;
  const r2ClubsMap = new Map(afterRound1.clubs.map((c) => [c.id, c]));
  const r2PlayersMap = new Map(afterRound1.players.map((p) => [p.id, p]));
  const r2Match = simulateFullMatchQuick(r2Fix, r2ClubsMap, r2PlayersMap, 1001);
  const afterRound2 = applyCompletedMatchAndAdvanceRound(afterRound1, r2Match);
  const injuredPlayerAfter2 = afterRound2.players.find((p) => p.id === starterId)!;
  assert.equal(injuredPlayerAfter2.injuryRounds, 1, 'Existing injury must tick down by 1 round');

  // Season rollover clears all injuries
  const nextSeason = startNextSeason(afterRound2);
  const clearedPlayer = nextSeason.players.find((p) => p.id === starterId)!;
  assert.equal(isPlayerInjured(clearedPlayer), false, 'Off-season recovery must clear injuries');
});


