import {
  buildDefaultSlotInstructions,
  FORMATIONS,
  isPlayerInjured,
  PLAYER_ROLES,
} from './data';
import {
  FormationId,
  Player,
  PlayerDuty,
  PlayerRoleId,
  SpecificPosition,
  TacticalEvaluation,
  TeamTactics,
} from './types';

export function getPositionalFit(player: Player, slotPos: SpecificPosition): number {
  if (player.position === slotPos) return 1.0;
  if (player.position === 'GK' || slotPos === 'GK') return 0.35;
  if (player.secondaryPositions.includes(slotPos)) return 0.9;
  // Same line/group
  const slotGroup =
    slotPos === 'CB' || slotPos === 'LB' || slotPos === 'RB'
      ? 'DEF'
      : slotPos === 'DM' || slotPos === 'CM' || slotPos === 'AM' || slotPos === 'LM' || slotPos === 'RM'
      ? 'MID'
      : 'FWD';
  if (player.positionGroup === slotGroup) return 0.8;
  return 0.65;
}

export function getFitLabel(fit: number): { label: string; tier: 'natural' | 'good' | 'poor' } {
  if (fit >= 0.98) return { label: 'Sở trường', tier: 'natural' };
  if (fit >= 0.8) return { label: 'Phù hợp', tier: 'good' };
  return { label: 'Trái sở trường', tier: 'poor' };
}

export function getRoleWeightedScore(player: Player, roleId: PlayerRoleId): number {
  const role = PLAYER_ROLES[roleId];
  if (!role) return player.ovr;
  let weighted = 0;
  let totalW = 0;
  for (const [key, w] of Object.entries(role.weights)) {
    const attrVal = player.attributes[key as keyof Player['attributes']];
    weighted += attrVal * (w ?? 0);
    totalW += w ?? 0;
  }
  const roleScore = totalW > 0 ? weighted / totalW : player.ovr;
  // Blend 65% OVR + 35% role-specific attributes
  return player.ovr * 0.65 + roleScore * 0.35;
}

export function getEffectivePlayerOvr(
  player: Player,
  slotPos: SpecificPosition,
  roleId: PlayerRoleId,
  duty: PlayerDuty
): number {
  const fit = getPositionalFit(player, slotPos);
  const roleScore = getRoleWeightedScore(player, roleId);
  const staminaFactor = 0.72 + (Math.max(20, Math.min(100, player.stamina)) / 100) * 0.28;
  const moraleFactor = 0.94 + (Math.max(20, Math.min(100, player.morale)) / 100) * 0.1;
  const dutyAdjustment = duty === 'support' ? 1.01 : 1.0;
  const injuryPenalty = isPlayerInjured(player) ? 0.52 : 1.0;
  return Math.round(roleScore * fit * staminaFactor * moraleFactor * dutyAdjustment * injuryPenalty);
}

export function getRolesForSlot(slotPos: SpecificPosition): PlayerRoleId[] {
  switch (slotPos) {
    case 'GK':
      return ['gk_traditional', 'gk_sweeper'];
    case 'CB':
      return ['cb_stopper', 'cb_ball_playing'];
    case 'LB':
    case 'RB':
      return ['fb_defensive', 'fb_wingback', 'fb_inverted'];
    case 'DM':
      return ['mid_anchor', 'mid_dlp', 'mid_b2b'];
    case 'CM':
      return ['mid_b2b', 'mid_dlp', 'mid_mezzala', 'mid_anchor'];
    case 'AM':
      return ['am_playmaker', 'am_shadow', 'mid_mezzala'];
    case 'LM':
    case 'RM':
      return ['w_winger', 'w_inside_forward', 'mid_mezzala'];
    case 'LW':
    case 'RW':
      return ['w_inside_forward', 'w_winger', 'am_shadow'];
    case 'ST':
      return ['st_poacher', 'st_target', 'st_false_nine'];
  }
}

export function autoPickLineup(
  squad: Player[],
  formationId: FormationId
): { lineup: string[]; bench: string[] } {
  const formation = FORMATIONS[formationId];
  const pool = [...squad];
  const lineup: string[] = [];

  for (const slot of formation.slots) {
    pool.sort((a, b) => {
      const injDiff = (isPlayerInjured(a) ? 1 : 0) - (isPlayerInjured(b) ? 1 : 0);
      if (injDiff !== 0) return injDiff;
      const scoreA =
        getEffectivePlayerOvr(a, slot.position, slot.defaultRole, slot.defaultDuty) +
        (a.position === slot.position ? 6 : 0);
      const scoreB =
        getEffectivePlayerOvr(b, slot.position, slot.defaultRole, slot.defaultDuty) +
        (b.position === slot.position ? 6 : 0);
      return scoreB - scoreA;
    });
    const best = pool.shift();
    if (best) {
      lineup.push(best.id);
    }
  }

  pool.sort((a, b) => {
    const injDiff = (isPlayerInjured(a) ? 1 : 0) - (isPlayerInjured(b) ? 1 : 0);
    if (injDiff !== 0) return injDiff;
    return b.ovr - a.ovr;
  });
  const bench = pool.slice(0, 7).map((p) => p.id);
  return { lineup, bench };
}

export function switchFormation(
  currentTactics: TeamTactics,
  newFormation: FormationId,
  squad: Player[]
): TeamTactics {
  const { lineup, bench } = autoPickLineup(squad, newFormation);
  return {
    ...currentTactics,
    formation: newFormation,
    lineup,
    bench,
    slotInstructions: buildDefaultSlotInstructions(newFormation),
  };
}

export function evaluateTactics(squad: Player[], tactics: TeamTactics): TacticalEvaluation {
  const formation = FORMATIONS[tactics.formation];
  const playerMap = new Map(squad.map((p) => [p.id, p]));

  let atkSum = 0;
  let atkCount = 0;
  let midSum = 0;
  let midCount = 0;
  let defSum = 0;
  let defCount = 0;
  let creativitySum = 0;
  let paceSum = 0;
  let fitSum = 0;
  let outOfPositionCount = 0;
  let injuredStarterCount = 0;
  let roleStaminaMultiplier = 0;
  let cbPaceSum = 0;
  let cbCount = 0;
  let avgPassing = 0;

  for (let i = 0; i < formation.slots.length; i++) {
    const slot = formation.slots[i];
    const pId = tactics.lineup[i];
    const player = playerMap.get(pId);
    if (!player) continue;

    if (isPlayerInjured(player)) injuredStarterCount++;

    const instr = tactics.slotInstructions[i] ?? {
      role: slot.defaultRole,
      duty: slot.defaultDuty,
    };
    const roleDef = PLAYER_ROLES[instr.role] ?? PLAYER_ROLES[slot.defaultRole];
    const fit = getPositionalFit(player, slot.position);
    const eff = getEffectivePlayerOvr(player, slot.position, instr.role, instr.duty);

    fitSum += fit;
    if (fit < 0.78) outOfPositionCount++;

    roleStaminaMultiplier += roleDef.staminaFactor;
    paceSum += player.attributes.pace;
    avgPassing += player.attributes.passing;
    creativitySum += (player.attributes.passing * 0.55 + player.attributes.dribbling * 0.45) + roleDef.creativityBonus * 1.4;

    if (slot.position === 'CB') {
      cbPaceSum += player.attributes.pace;
      cbCount++;
    }

    const dutyAtk = instr.duty === 'attack' ? 3 : instr.duty === 'defend' ? -2 : 0.5;
    const dutyDef = instr.duty === 'defend' ? 3 : instr.duty === 'attack' ? -2 : 0.5;

    if (slot.positionGroup === 'GK' || slot.positionGroup === 'DEF') {
      defSum += eff + roleDef.defenseBonus + dutyDef;
      defCount++;
      if (roleDef.attackBonus > 0) {
        atkSum += eff * 0.35 + roleDef.attackBonus * 2;
        atkCount += 0.35;
      }
    } else if (slot.positionGroup === 'MID') {
      midSum += eff + roleDef.midfieldBonus;
      midCount++;
      atkSum += (eff + roleDef.attackBonus + dutyAtk) * 0.45;
      atkCount += 0.45;
      defSum += (eff + roleDef.defenseBonus + dutyDef) * 0.4;
      defCount += 0.4;
    } else {
      atkSum += eff + roleDef.attackBonus + dutyAtk;
      atkCount++;
      if (roleDef.midfieldBonus > 0) {
        midSum += eff * 0.35 + roleDef.midfieldBonus * 2;
        midCount += 0.35;
      }
    }
  }

  let attack = atkCount > 0 ? atkSum / atkCount : 60;
  let midfield = midCount > 0 ? midSum / midCount : 60;
  let defense = defCount > 0 ? defSum / defCount : 60;

  // Apply team instruction modifiers
  if (tactics.mentality === 'all_out_attack') {
    attack += 5.5;
    defense -= 5.0;
  } else if (tactics.mentality === 'control') {
    attack += 2.5;
    midfield += 3.0;
    defense -= 1.5;
  } else if (tactics.mentality === 'counter') {
    attack += 1.5;
    defense += 2.5;
    midfield -= 1.5;
  } else if (tactics.mentality === 'very_defensive') {
    defense += 5.5;
    attack -= 4.5;
  }

  if (tactics.passing === 'short') {
    midfield += 2.5;
  } else if (tactics.passing === 'direct') {
    attack += 2.0;
    midfield -= 1.0;
  }

  if (tactics.defensiveLine === 'high') {
    midfield += 2.0;
    defense -= 1.5;
  } else if (tactics.defensiveLine === 'deep') {
    defense += 2.5;
    midfield -= 1.5;
  }

  let pressingScore = 62;
  if (tactics.pressing === 'gegenpress') {
    pressingScore = 90;
    midfield += 2.5;
    attack += 2.0;
  } else if (tactics.pressing === 'medium') {
    pressingScore = 74;
    midfield += 1.0;
  } else {
    pressingScore = 54;
    defense += 1.5;
  }

  if (tactics.transitionDefense === 'counter_press') {
    pressingScore = Math.min(98, pressingScore + 6);
  }
  if (tactics.transitionAttack === 'counter_fast') {
    attack += 1.5;
  }

  // Expected stamina drain per full 90 min match (typical range 14..32)
  const baseDrain = 15;
  const pressDrain = tactics.pressing === 'gegenpress' ? 8.5 : tactics.pressing === 'medium' ? 3.5 : 0;
  const tempoDrain = tactics.tempo === 'high' ? 4.5 : tactics.tempo === 'normal' ? 1.5 : -1.5;
  const transDrain = tactics.transitionDefense === 'counter_press' ? 2.5 : 0;
  const roleAvgFactor = roleStaminaMultiplier / 11;
  const staminaDrain = Math.round((baseDrain + pressDrain + tempoDrain + transDrain) * roleAvgFactor);

  const avgFit = fitSum / 11;
  const cohesion = Math.max(45, Math.min(99, Math.round(avgFit * 88 + (outOfPositionCount === 0 ? 10 : -outOfPositionCount * 4))));
  const creativity = Math.max(45, Math.min(99, Math.round(creativitySum / 11)));
  const paceScore = Math.max(45, Math.min(99, Math.round(paceSum / 11)));
  const avgCbPace = cbCount > 0 ? cbPaceSum / cbCount : 70;
  const avgTeamPassing = avgPassing / 11;

  const warnings: string[] = [];
  const strengths: string[] = [];

  if (injuredStarterCount > 0) {
    warnings.push(`Có ${injuredStarterCount} cầu thủ đang chấn thương trong đội hình xuất phát — cần thay thế ngay.`);
  }
  if (outOfPositionCount > 0) {
    warnings.push(`Có ${outOfPositionCount} cầu thủ đá trái sở trường — giảm hiệu suất phối hợp.`);
  }
  if (tactics.defensiveLine === 'high' && avgCbPace < 72) {
    warnings.push('Hàng thủ dâng cao nhưng trung vệ tốc độ thấp (<72), dễ bị chọc khe sau lưng.');
  }
  if (staminaDrain >= 27) {
    warnings.push('Cường độ pressing & nhịp độ rất cao sẽ bào mòn thể lực nhanh và tăng nguy cơ chấn thương ở hiệp 2.');
  }
  if (tactics.passing === 'short' && avgTeamPassing < 73) {
    warnings.push('Lối đá chuyền ngắn đòi hỏi chỉ số chuyền bóng cao hơn để tránh mất bóng nguy hiểm.');
  }
  if (tactics.tackling === 'aggressive') {
    warnings.push('Tắc bóng quyết liệt giúp thu hồi bóng tốt nhưng tăng nguy cơ thẻ phạt.');
  }

  if (cohesion >= 90) {
    strengths.push('Đội hình ăn ý cao, toàn bộ cầu thủ đá đúng vai trò sở trường.');
  }
  if (pressingScore >= 85) {
    strengths.push('Khả năng vây ráp đoạt bóng tầm cao cực mạnh, ép đối thủ mắc sai lầm.');
  }
  if (attack >= 80) {
    strengths.push('Hỏa lực tấn công sắc bén với nhiều mũi nhọn tạo đột biến.');
  }
  if (defense >= 80) {
    strengths.push('Hệ thống phòng ngự kín kẽ, hạn chế tối đa cơ hội nguy hiểm của đối thủ.');
  }
  if (strengths.length === 0) {
    strengths.push('Cấu trúc đội hình cân bằng, dễ điều chỉnh linh hoạt trong trận đấu.');
  }

  const finalAtk = Math.max(50, Math.min(99, Math.round(attack)));
  const finalMid = Math.max(50, Math.min(99, Math.round(midfield)));
  const finalDef = Math.max(50, Math.min(99, Math.round(defense)));
  const overall = Math.round((finalAtk + finalMid + finalDef) / 3);

  return {
    attack: finalAtk,
    midfield: finalMid,
    defense: finalDef,
    overall,
    pressingScore,
    creativity,
    paceScore,
    cohesion,
    staminaDrain,
    outOfPositionCount,
    warnings,
    strengths,
  };
}
