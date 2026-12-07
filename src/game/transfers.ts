import { getClubNegotiationEffects, getClubScoutingEffects } from './facilities';
import {
  Club,
  IncomingTransferOffer,
  Player,
  SquadRolePromise,
  TransferNegotiation,
} from './types';

export const MIN_SQUAD_SIZE = 14;

export function canSellPlayer(squad: Player[], playerId: string): { allowed: boolean; reason?: string } {
  if (squad.length <= MIN_SQUAD_SIZE) {
    return {
      allowed: false,
      reason: `Đội hình cần tối thiểu ${MIN_SQUAD_SIZE} cầu thủ để đảm bảo thi đấu cả mùa giải.`,
    };
  }
  const target = squad.find((p) => p.id === playerId);
  if (!target) {
    return { allowed: false, reason: 'Không tìm thấy cầu thủ trong đội hình.' };
  }
  if (target.isUserPlayer) {
    return { allowed: false, reason: 'Không thể bán hoặc thanh lý cầu thủ "Tôi".' };
  }
  if (target.position === 'GK') {
    const gkCount = squad.filter((p) => p.position === 'GK').length;
    if (gkCount <= 1) {
      return { allowed: false, reason: 'Không thể bán hoặc thanh lý thủ môn duy nhất của câu lạc bộ.' };
    }
  }
  return { allowed: true };
}

export function canReleasePlayer(squad: Player[], playerId: string): { allowed: boolean; reason?: string } {
  return canSellPlayer(squad, playerId);
}

/**
 * Players determine their own required salary based on their ability, prestige comparison,
 * and the club's Negotiation Office quality.
 */
export function determinePlayerDemandedWage(
  player: Player,
  sellingClub: Club,
  userClub: Club
): number {
  const negFx = getClubNegotiationEffects(userClub);
  const prestigeMult = userClub.prestige >= sellingClub.prestige ? 1.12 : 1.24;
  const rawWage = player.wage * prestigeMult;
  return Math.max(8, Math.round(rawWage * (1 - negFx.wageDiscount)));
}

export function createTransferNegotiation(
  player: Player,
  sellingClub: Club,
  userClub: Club
): TransferNegotiation {
  const negFx = getClubNegotiationEffects(userClub);
  const scoutFx = getClubScoutingEffects(userClub);
  const baseRounds = 3 + negFx.extraRounds;

  // Indefinite contracts: asking price reflects market value, youth upside, and transfer-listed status
  const youthPremium = player.age <= 22 ? 1.18 : player.age <= 25 ? 1.1 : 1.04;
  const listedDiscount = player.transferListed ? 0.85 : 1.14;

  const rawAsking = player.marketValue * youthPremium * listedDiscount;
  const askingPrice = Math.max(
    1.0,
    Math.round(rawAsking * (1 - negFx.feeDiscount) * 10) / 10
  );
  const minAcceptableFee = Math.max(
    0.8,
    Math.round(askingPrice * (player.transferListed ? 0.82 : 0.88) * 10) / 10
  );
  const demandedWage = determinePlayerDemandedWage(player, sellingClub, userClub);

  const scoutHint = scoutFx.revealsMinFee
    ? ` (Tuyển trạch báo cáo giá sàn khoảng €${minAcceptableFee.toFixed(1)}M)`
    : '';

  return {
    playerId: player.id,
    sellingClubId: sellingClub.id,
    stage: 'club_fee',
    askingPrice,
    minAcceptableFee,
    agreedFee: 0,
    agreedSellOnPct: 0,
    roundsRemaining: baseRounds,
    clubFeedback: `${sellingClub.name} định giá ${player.name} ở mức €${askingPrice.toFixed(1)}M${scoutHint}. Hãy đưa ra đề nghị ban đầu.`,
    expectedWage: demandedWage,
    playerFeedback: `${player.name} tự ấn định mức lương €${demandedWage}k/tuần cho hợp đồng vô thời hạn.`,
  };
}

export function evaluateClubFeeOffer(
  neg: TransferNegotiation,
  offerFee: number,
  sellOnPct: number,
  userBudget: number
): TransferNegotiation {
  if (neg.stage !== 'club_fee') return neg;

  const cleanFee = Math.max(0, Math.round(offerFee * 10) / 10);
  const cleanSellOn = Math.max(0, Math.min(25, Math.round(sellOnPct)));

  if (cleanFee > userBudget) {
    return {
      ...neg,
      clubFeedback: `Ngân sách hiện tại (€${userBudget.toFixed(1)}M) không đủ cho mức đề nghị €${cleanFee.toFixed(1)}M.`,
    };
  }

  // Sell-on clause adds effective value (~0.6% of asking price per 1% sell-on)
  const effectiveOffer = cleanFee + neg.askingPrice * (cleanSellOn * 0.006);

  if (effectiveOffer >= neg.minAcceptableFee) {
    return {
      ...neg,
      stage: 'player_contract',
      agreedFee: cleanFee,
      agreedSellOnPct: cleanSellOn,
      clubFeedback: `CLB chủ quản đã chấp thuận mức phí €${cleanFee.toFixed(1)}M${cleanSellOn > 0 ? ` (+${cleanSellOn}% phí bán lại)` : ''}. Chuyển sang thống nhất vai trò & xác nhận mức lương cầu thủ yêu cầu!`,
    };
  }

  const nextRounds = neg.roundsRemaining - 1;
  if (nextRounds <= 0 || effectiveOffer < neg.minAcceptableFee * 0.58) {
    return {
      ...neg,
      roundsRemaining: 0,
      stage: 'failed',
      clubFeedback: 'Đề nghị quá thấp so với định giá. CLB chủ quản đã chấm dứt đàm phán.',
    };
  }

  const counterPrice = Math.max(
    neg.minAcceptableFee,
    Math.round(((neg.askingPrice + Math.max(cleanFee, neg.minAcceptableFee)) / 2) * 10) / 10
  );

  return {
    ...neg,
    askingPrice: counterPrice,
    roundsRemaining: nextRounds,
    clubFeedback: `Họ từ chối €${cleanFee.toFixed(1)}M và phản hồi muốn nhận €${counterPrice.toFixed(1)}M (còn ${nextRounds} lượt đàm phán).`,
  };
}

/**
 * Stage 2 contract signing: salary is fixed & determined by the player (neg.expectedWage),
 * and contract duration is indefinite (vô thời hạn) until sold or released.
 * The manager agrees to squad role promise & signing bonus.
 */
export function evaluateContractTerms(
  neg: TransferNegotiation,
  player: Player,
  squadRole: SquadRolePromise,
  signingBonus: number,
  userClub: Club
): TransferNegotiation {
  if (neg.stage !== 'player_contract') return neg;

  const cleanBonus = Math.max(0, Math.round(signingBonus * 10) / 10);
  const totalUpfront = neg.agreedFee + cleanBonus;
  if (totalUpfront > userClub.budget) {
    return {
      ...neg,
      playerFeedback: `Ngân sách CLB (€${userClub.budget.toFixed(1)}M) không đủ chi trả phí chuyển nhượng + lót tay (€${totalUpfront.toFixed(1)}M).`,
    };
  }

  // Stars (OVR >= 78) demand at least 'starter' or 'key' role unless compensated by generous signing bonus
  const needsBiggerRole =
    player.ovr >= 78 &&
    squadRole === 'rotation' &&
    cleanBonus < Math.max(1.0, player.marketValue * 0.12);

  if (!needsBiggerRole) {
    return {
      ...neg,
      stage: 'completed',
      playerFeedback: `${player.name} đồng ý ký hợp đồng vô thời hạn với mức lương tự ấn định €${neg.expectedWage}k/tuần để gia nhập ${userClub.name}!`,
    };
  }

  const nextRounds = neg.roundsRemaining - 1;
  if (nextRounds <= 0) {
    return {
      ...neg,
      roundsRemaining: 0,
      stage: 'failed',
      playerFeedback: `${player.name} không chấp nhận vai trò dự bị xoay tua và đã rút khỏi bàn đàm phán.`,
    };
  }

  return {
    ...neg,
    roundsRemaining: nextRounds,
    playerFeedback: `${player.name} muốn cam kết suất Đá chính hoặc Trụ cột (còn ${nextRounds} lượt đàm phán).`,
  };
}

export function generateIncomingOfferForPlayer(
  player: Player,
  clubs: Club[],
  userClubId: string,
  currentRound: number,
  seed: number
): IncomingTransferOffer | null {
  const candidates = clubs.filter(
    (c) => c.id !== userClubId && c.budget >= Math.max(1.5, player.marketValue * 0.72)
  );
  if (candidates.length === 0) return null;

  const idx = Math.abs(seed) % candidates.length;
  const buyer = candidates[idx];

  const multiplier = player.transferListed ? 0.88 + ((seed % 18) / 100) : 0.96 + ((seed % 20) / 100);
  const rawOffer = Math.min(buyer.budget * 0.85, player.marketValue * multiplier);
  const offerAmount = Math.max(0.8, Math.round(rawOffer * 10) / 10);

  return {
    id: `offer_${player.id}_${currentRound}_${seed}`,
    playerId: player.id,
    buyingClubId: buyer.id,
    offerAmount,
    createdRound: currentRound,
    status: 'pending',
  };
}

export function getSquadWeeklyWageBill(squad: Player[]): number {
  return squad.reduce((sum, p) => sum + p.wage, 0);
}
