export type PositionGroup = 'GK' | 'DEF' | 'MID' | 'FWD';

export type SpecificPosition =
  | 'GK'
  | 'CB'
  | 'LB'
  | 'RB'
  | 'DM'
  | 'CM'
  | 'AM'
  | 'LM'
  | 'RM'
  | 'LW'
  | 'RW'
  | 'ST';

export type PlayerDuty = 'defend' | 'support' | 'attack';

export type PlayerRoleId =
  | 'gk_traditional'
  | 'gk_sweeper'
  | 'cb_stopper'
  | 'cb_ball_playing'
  | 'fb_defensive'
  | 'fb_wingback'
  | 'fb_inverted'
  | 'mid_anchor'
  | 'mid_dlp'
  | 'mid_b2b'
  | 'mid_mezzala'
  | 'am_playmaker'
  | 'am_shadow'
  | 'w_winger'
  | 'w_inside_forward'
  | 'st_poacher'
  | 'st_target'
  | 'st_false_nine';

export interface PlayerAttributes {
  pace: number;       // Tốc độ
  shooting: number;   // Dứt điểm
  passing: number;    // Chuyền bóng
  dribbling: number;  // Rê bóng
  defending: number;  // Phòng ngự
  physical: number;   // Thể lực
}

export interface PlayerSeasonStats {
  appearances: number;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
  ratingSum: number;
}

export interface Player {
  id: string;
  name: string;
  nationality: string;
  age: number;
  position: SpecificPosition;
  positionGroup: PositionGroup;
  secondaryPositions: SpecificPosition[];
  ovr: number;
  attributes: PlayerAttributes;
  marketValue: number; // in €M (e.g. 14.5)
  wage: number;        // in €k / week — determined by the player themselves
  stamina: number;     // 0..100
  morale: number;      // 0..100
  preferredFoot: 'Phải' | 'Trái' | 'Hai chân';
  clubId: string;      // Every player belongs to a club until sold or terminated (no free agents)
  transferListed: boolean;
  ovrChange?: number;  // Cumulative OVR growth (+) or age decline (-)
  isUserPlayer?: boolean; // Special user-created player ("Tôi"): starts OVR 70, forever age 23, zero wage, slow growth up to OVR 110
  userGrowthProgress?: number; // 0..100 slow progression meter toward next +1 OVR for "Tôi"
  injuryRounds?: number; // Remaining rounds sidelined by injury (0 or undefined = healthy)
  injuryType?: string;   // Vietnamese injury diagnosis label
  stats: PlayerSeasonStats;
}

export type FormationId =
  | '4-3-3'
  | '4-2-3-1'
  | '4-4-2'
  | '3-5-2'
  | '3-4-3'
  | '5-3-2'
  | '4-1-4-1'
  | '4-2-2-2';

export interface FormationSlot {
  index: number;
  label: string;
  position: SpecificPosition;
  positionGroup: PositionGroup;
  x: number; // 0..100 (left to right on pitch)
  y: number; // 0..100 (top = opponent goal 0, bottom = own goal 100)
  defaultRole: PlayerRoleId;
  defaultDuty: PlayerDuty;
}

export interface FormationDefinition {
  id: FormationId;
  name: string;
  description: string;
  slots: FormationSlot[];
}

export type Mentality =
  | 'very_defensive'
  | 'counter'
  | 'balanced'
  | 'control'
  | 'all_out_attack';

export type PassingStyle = 'short' | 'mixed' | 'direct';
export type TempoStyle = 'slow' | 'normal' | 'high';
export type WidthStyle = 'narrow' | 'balanced' | 'wide';
export type FocusPlay = 'mixed' | 'middle' | 'left' | 'right' | 'both_flanks';
export type DefensiveLine = 'deep' | 'standard' | 'high';
export type PressingIntensity = 'low' | 'medium' | 'gegenpress';
export type MarkingStyle = 'zonal' | 'tight';
export type TacklingStyle = 'cautious' | 'normal' | 'aggressive';
export type TransitionAttack = 'counter_fast' | 'hold_shape';
export type TransitionDefense = 'counter_press' | 'regroup';

export interface PlayerSlotInstruction {
  role: PlayerRoleId;
  duty: PlayerDuty;
}

export interface TeamTactics {
  formation: FormationId;
  lineup: string[]; // 11 player IDs matching formation.slots[0..10]
  bench: string[];  // up to 7 substitute player IDs
  slotInstructions: Record<number, PlayerSlotInstruction>;
  mentality: Mentality;
  passing: PassingStyle;
  tempo: TempoStyle;
  width: WidthStyle;
  focusPlay: FocusPlay;
  defensiveLine: DefensiveLine;
  pressing: PressingIntensity;
  marking: MarkingStyle;
  tackling: TacklingStyle;
  transitionAttack: TransitionAttack;
  transitionDefense: TransitionDefense;
}

export interface TacticalEvaluation {
  attack: number;
  midfield: number;
  defense: number;
  overall: number;
  pressingScore: number;
  creativity: number;
  paceScore: number;
  cohesion: number;
  staminaDrain: number; // expected average drain per match
  outOfPositionCount: number;
  warnings: string[];
  strengths: string[];
}

export type FacilityId =
  | 'stadium'
  | 'youth_academy'
  | 'medical_center'
  | 'training_ground'
  | 'scouting_network'
  | 'commercial_hub'
  | 'negotiation_office';

export type DivisionLevel = 1 | 2 | 3;

export type ClubFacilities = Record<FacilityId, number>; // Level 1..20

export interface Club {
  id: string;
  name: string;
  shortName: string;
  city: string;
  stadium: string;
  primaryColor: string;
  secondaryColor: string;
  crestStyle: 'stripes' | 'chevron' | 'diagonal' | 'halves' | 'cross';
  division: DivisionLevel;
  prestige: number; // 1..100
  budget: number;   // €M
  boardExpectation: string;
  targetRank: number;
  tactics: TeamTactics;
  facilities: ClubFacilities;
}

export interface Fixture {
  id: string;
  division: DivisionLevel;
  round: number;
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeGoals: number;
  awayGoals: number;
  homeXg: number;
  awayXg: number;
  events: MatchEvent[];
}

export type MatchEventType =
  | 'kickoff'
  | 'goal'
  | 'save'
  | 'miss'
  | 'woodwork'
  | 'corner'
  | 'penalty'
  | 'yellow'
  | 'red'
  | 'injury'
  | 'sub'
  | 'tactic'
  | 'halftime'
  | 'fulltime';

export interface MatchEvent {
  minute: number;
  type: MatchEventType;
  clubId: string;
  playerId?: string;
  assistPlayerId?: string;
  text: string;
}

export interface PitchCoord {
  x: number; // 0..100
  y: number; // 0..100
}

export type MatchRestartState = 'open_play' | 'kickoff' | 'goalkick';

export type MatchTurnKind =
  | 'kickoff'
  | 'move'
  | 'tackle'
  | 'shot'
  | 'pass'
  | 'goalkick';

export type MatchBeatAction =
  | 'kickoff'
  | 'pass'
  | 'dribble'
  | 'through_ball'
  | 'cross'
  | 'tackle'
  | 'corner'
  | 'shot'
  | 'save'
  | 'woodwork'
  | 'goal'
  | 'miss'
  | 'goalkick';

export interface MatchBeat {
  id: string;
  action: MatchBeatAction;
  clubId: string;
  fromSlot: number;       // 0..10
  toSlot?: number;        // 0..10 if pass/cross/through_ball
  fromX: number;          // 0..100
  fromY: number;          // 0..100
  toX: number;            // 0..100
  toY: number;            // 0..100
  lofted?: boolean;       // visual arc height for crosses/long balls/shots
  carrierName?: string;
  targetName?: string;
  defenderSlot?: number;  // defender pressing or tackling
  keeperDiveY?: number;   // target Y for keeper dive on shots/saves
  turnKind?: MatchTurnKind;
  ballLockedToCarrier?: boolean;
  interceptedByClubId?: string;
  interceptedBySlot?: number;
  cardShown?: 'yellow' | 'red';
  movingActor?: { clubId: string; slot: number } | 'all' | 'none';
}

export interface MatchStats {
  homePossession: number;
  awayPossession: number;
  homeShots: number;
  awayShots: number;
  homeShotsOnTarget: number;
  awayShotsOnTarget: number;
  homeXg: number;
  awayXg: number;
  homePasses: number;
  awayPasses: number;
  homePassAcc: number;
  awayPassAcc: number;
  homeTackles: number;
  awayTackles: number;
  homeCorners: number;
  awayCorners: number;
}

export interface LiveMatchPlayerState {
  playerId: string;
  slotIndex: number; // 0..10
  stamina: number;
  rating: number;
  goals: number;
  assists: number;
  yellowCard: boolean;
  redCard: boolean;
  subbedOff: boolean;
  injured?: boolean;
  injuryRounds?: number;
  injuryType?: string;
}

export interface LiveMatchState {
  fixtureId: string;
  round: number;
  homeClubId: string;
  awayClubId: string;
  minute: number;
  phase: 'pre_match' | 'first_half' | 'halftime' | 'second_half' | 'fulltime';
  homeGoals: number;
  awayGoals: number;
  stats: MatchStats;
  events: MatchEvent[];
  ballX: number; // 0..100 (left = home goal, right = away goal)
  ballY: number; // 0..100 (top to bottom)
  possessionClubId: string;
  ballCarrierSlot: number; // 0..10 active carrier slot
  restartState: MatchRestartState;
  turnKind: MatchTurnKind;
  lastPasserPlayerId?: string;
  prevHomePositions: PitchCoord[];
  prevAwayPositions: PitchCoord[];
  homePositions: PitchCoord[];
  awayPositions: PitchCoord[];
  momentum: number; // -100 (away dominance) .. +100 (home dominance)
  currentBeats: MatchBeat[]; // play-by-play sequence for this turn
  homePlayers: LiveMatchPlayerState[];
  awayPlayers: LiveMatchPlayerState[];
  homeSubsUsed: number;
  awaySubsUsed: number;
  homeTactics: TeamTactics;
  awayTactics: TeamTactics;
  lastHighlightText: string;
  goalFlashClubId: string | null;
}

export interface StandingRow {
  clubId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  form: ('W' | 'D' | 'L')[];
}

export type SquadRolePromise = 'key' | 'starter' | 'rotation';

export interface TransferNegotiation {
  playerId: string;
  sellingClubId: string;
  stage: 'club_fee' | 'player_contract' | 'completed' | 'failed';
  askingPrice: number;
  minAcceptableFee: number;
  agreedFee: number;
  agreedSellOnPct: number;
  roundsRemaining: number;
  clubFeedback: string;
  expectedWage: number; // Fixed wage determined by the player
  playerFeedback: string;
}

export interface IncomingTransferOffer {
  id: string;
  playerId: string;
  buyingClubId: string;
  offerAmount: number;
  createdRound: number;
  status: 'pending' | 'accepted' | 'rejected';
}

export interface TransferRecord {
  id: string;
  round: number;
  playerId: string;
  playerName: string;
  position: SpecificPosition;
  fromClubName: string;
  toClubName: string;
  fee: number;
  type: 'buy' | 'sell' | 'release';
}

export type ActiveTab =
  | 'dashboard'
  | 'tactics'
  | 'transfers'
  | 'facilities'
  | 'squad'
  | 'league'
  | 'match';

export interface GameSaveState {
  seasonNumber: number;
  currentRound: number; // 1..18 (19 = season complete)
  userClubId: string;
  clubs: Club[];
  players: Player[];
  fixtures: Fixture[];
  shortlistIds: string[];
  incomingOffers: IncomingTransferOffer[];
  transferHistory: TransferRecord[];
  boardConfidence: number; // 0..100
  lastYouthIntakeRound?: number;
  lastScoutDiscoveryRound?: number;
  lastMatchSummary: {
    fixtureId: string;
    prizeMoney: number;
    motmPlayerId: string;
  } | null;
}
