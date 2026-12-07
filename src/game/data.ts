import { createDefaultFacilitiesForPrestige } from './facilities';
import {
  Club,
  DivisionLevel,
  FormationDefinition,
  FormationId,
  Player,
  PlayerAttributes,
  PlayerDuty,
  PlayerRoleId,
  PositionGroup,
  SpecificPosition,
  TeamTactics,
} from './types';

export const DIVISION_LABELS: Record<
  DivisionLevel,
  {
    name: string;
    shortName: string;
    seasonBonus: number;
    winBonus: number;
    drawBonus: number;
    lossBonus: number;
  }
> = {
  1: {
    name: 'Giải Hạng 1 (V-Premier)',
    shortName: 'Hạng 1',
    seasonBonus: 18.0,
    winBonus: 2.2,
    drawBonus: 1.0,
    lossBonus: 0.4,
  },
  2: {
    name: 'Giải Hạng 2 Quốc Gia',
    shortName: 'Hạng 2',
    seasonBonus: 10.0,
    winBonus: 1.3,
    drawBonus: 0.6,
    lossBonus: 0.25,
  },
  3: {
    name: 'Giải Hạng 3 Quốc Gia',
    shortName: 'Hạng 3',
    seasonBonus: 5.5,
    winBonus: 0.8,
    drawBonus: 0.4,
    lossBonus: 0.15,
  },
};

export const DEFAULT_STARTING_CLUB_ID = 'dongnai_fc';

export interface PlayerRoleDefinition {
  id: PlayerRoleId;
  name: string;
  shortName: string;
  description: string;
  allowedGroups: PositionGroup[];
  weights: Partial<Record<keyof PlayerAttributes, number>>;
  attackBonus: number;
  midfieldBonus: number;
  defenseBonus: number;
  creativityBonus: number;
  staminaFactor: number;
}

export const PLAYER_ROLES: Record<PlayerRoleId, PlayerRoleDefinition> = {
  gk_traditional: {
    id: 'gk_traditional',
    name: 'Thủ môn truyền thống',
    shortName: 'TM Cổ điển',
    description: 'Ưu tiên phản xạ cản phá trong vòng cấm, giữ vị trí an toàn.',
    allowedGroups: ['GK'],
    weights: { defending: 0.55, physical: 0.3, passing: 0.15 },
    attackBonus: 0,
    midfieldBonus: 0,
    defenseBonus: 3,
    creativityBonus: 0,
    staminaFactor: 0.85,
  },
  gk_sweeper: {
    id: 'gk_sweeper',
    name: 'Thủ môn quét',
    shortName: 'TM Quét',
    description: 'Băng ra cắt bóng sau lưng hàng thủ dâng cao và phát động tấn công.',
    allowedGroups: ['GK'],
    weights: { defending: 0.4, passing: 0.35, pace: 0.25 },
    attackBonus: 1,
    midfieldBonus: 2,
    defenseBonus: 2,
    creativityBonus: 2,
    staminaFactor: 1.0,
  },
  cb_stopper: {
    id: 'cb_stopper',
    name: 'Trung vệ dập',
    shortName: 'TV Dập',
    description: 'Áp sát quyết liệt tiền đạo đối phương, tranh chấp tay đôi mạnh mẽ.',
    allowedGroups: ['DEF'],
    weights: { defending: 0.5, physical: 0.35, pace: 0.15 },
    attackBonus: 0,
    midfieldBonus: 0,
    defenseBonus: 4,
    creativityBonus: 0,
    staminaFactor: 1.05,
  },
  cb_ball_playing: {
    id: 'cb_ball_playing',
    name: 'Trung vệ phát bóng',
    shortName: 'TV Phát bóng',
    description: 'Triển khai bóng từ tuyến dưới bằng đường chuyền xuyên tuyến.',
    allowedGroups: ['DEF'],
    weights: { defending: 0.4, passing: 0.35, dribbling: 0.15, physical: 0.1 },
    attackBonus: 1,
    midfieldBonus: 3,
    defenseBonus: 2,
    creativityBonus: 3,
    staminaFactor: 1.0,
  },
  fb_defensive: {
    id: 'fb_defensive',
    name: 'Hậu vệ biên phòng ngự',
    shortName: 'HV Biên thủ',
    description: 'Khóa chặt hành lang cánh, hạn chế dâng cao để bảo vệ hàng thủ.',
    allowedGroups: ['DEF'],
    weights: { defending: 0.45, pace: 0.3, physical: 0.25 },
    attackBonus: 0,
    midfieldBonus: 1,
    defenseBonus: 4,
    creativityBonus: 0,
    staminaFactor: 0.95,
  },
  fb_wingback: {
    id: 'fb_wingback',
    name: 'Hậu vệ biên tấn công',
    shortName: 'Wing-Back',
    description: 'Lên công về thủ toàn hành lang cánh, tạt bóng tạo đột biến.',
    allowedGroups: ['DEF'],
    weights: { pace: 0.35, passing: 0.25, dribbling: 0.2, defending: 0.2 },
    attackBonus: 3,
    midfieldBonus: 2,
    defenseBonus: 1,
    creativityBonus: 3,
    staminaFactor: 1.25,
  },
  fb_inverted: {
    id: 'fb_inverted',
    name: 'Hậu vệ cánh bó trong',
    shortName: 'HV Bó trong',
    description: 'Di chuyển vào trung lộ hỗ trợ kiểm soát bóng và chống phản công.',
    allowedGroups: ['DEF'],
    weights: { passing: 0.35, defending: 0.3, dribbling: 0.2, pace: 0.15 },
    attackBonus: 1,
    midfieldBonus: 4,
    defenseBonus: 2,
    creativityBonus: 2,
    staminaFactor: 1.1,
  },
  mid_anchor: {
    id: 'mid_anchor',
    name: 'Tiền vệ mỏ neo',
    shortName: 'Mỏ neo',
    description: 'Che chắn trực tiếp trước bộ đôi trung vệ, đánh chặn từ xa.',
    allowedGroups: ['MID'],
    weights: { defending: 0.45, physical: 0.3, passing: 0.25 },
    attackBonus: 0,
    midfieldBonus: 2,
    defenseBonus: 4,
    creativityBonus: 1,
    staminaFactor: 1.0,
  },
  mid_dlp: {
    id: 'mid_dlp',
    name: 'Kiến thiết lùi sâu',
    shortName: 'Regista / DLP',
    description: 'Điều tiết nhịp độ trận đấu, tung những đường phất bóng mở cánh.',
    allowedGroups: ['MID'],
    weights: { passing: 0.5, dribbling: 0.25, defending: 0.25 },
    attackBonus: 2,
    midfieldBonus: 4,
    defenseBonus: 1,
    creativityBonus: 5,
    staminaFactor: 0.95,
  },
  mid_b2b: {
    id: 'mid_b2b',
    name: 'Tiền vệ con thoi (Box-to-Box)',
    shortName: 'Box-to-Box',
    description: 'Hoạt động không biết mệt mỏi giữa hai vòng cấm, hỗ trợ cả công lẫn thủ.',
    allowedGroups: ['MID'],
    weights: { physical: 0.3, passing: 0.25, defending: 0.2, shooting: 0.15, pace: 0.1 },
    attackBonus: 2,
    midfieldBonus: 3,
    defenseBonus: 2,
    creativityBonus: 2,
    staminaFactor: 1.25,
  },
  mid_mezzala: {
    id: 'mid_mezzala',
    name: 'Tiền vệ lệch cánh (Mezzala)',
    shortName: 'Mezzala',
    description: 'Xâm nhập hành lang trong (half-space), phối hợp tạo cơ hội dứt điểm.',
    allowedGroups: ['MID'],
    weights: { dribbling: 0.3, passing: 0.35, pace: 0.2, shooting: 0.15 },
    attackBonus: 3,
    midfieldBonus: 3,
    defenseBonus: 0,
    creativityBonus: 4,
    staminaFactor: 1.15,
  },
  am_playmaker: {
    id: 'am_playmaker',
    name: 'Số 10 kiến thiết',
    shortName: 'Số 10',
    description: 'Nhạc trưởng tự do giữa các tuyến, chọc khe xé toang hàng thủ.',
    allowedGroups: ['MID', 'FWD'],
    weights: { passing: 0.45, dribbling: 0.35, shooting: 0.2 },
    attackBonus: 3,
    midfieldBonus: 3,
    defenseBonus: 0,
    creativityBonus: 6,
    staminaFactor: 1.0,
  },
  am_shadow: {
    id: 'am_shadow',
    name: 'Tiền đạo ảo tuyến hai',
    shortName: 'Hộ công săn bàn',
    description: 'Băng cắt từ tuyến hai vào vòng cấm dứt điểm khi trung phong hút người.',
    allowedGroups: ['MID', 'FWD'],
    weights: { shooting: 0.4, pace: 0.3, dribbling: 0.3 },
    attackBonus: 4,
    midfieldBonus: 1,
    defenseBonus: 0,
    creativityBonus: 2,
    staminaFactor: 1.15,
  },
  w_winger: {
    id: 'w_winger',
    name: 'Tiền vệ cánh thuần',
    shortName: 'Chạy cánh',
    description: 'Bám biên bứt tốc vượt hậu vệ rồi tạt bóng chuẩn xác vào vòng cấm.',
    allowedGroups: ['MID', 'FWD'],
    weights: { pace: 0.4, dribbling: 0.3, passing: 0.3 },
    attackBonus: 3,
    midfieldBonus: 2,
    defenseBonus: 0,
    creativityBonus: 4,
    staminaFactor: 1.15,
  },
  w_inside_forward: {
    id: 'w_inside_forward',
    name: 'Tiền đạo cánh cắt vào trong',
    shortName: 'Cánh cắt trong',
    description: 'Rẽ bóng vào trung lộ bằng chân thuận để cứa lòng hoặc bật tường.',
    allowedGroups: ['MID', 'FWD'],
    weights: { shooting: 0.35, dribbling: 0.35, pace: 0.3 },
    attackBonus: 5,
    midfieldBonus: 1,
    defenseBonus: 0,
    creativityBonus: 2,
    staminaFactor: 1.15,
  },
  st_poacher: {
    id: 'st_poacher',
    name: 'Sát thủ vòng cấm',
    shortName: 'Săn bàn',
    description: 'Rình rập phá bẫy việt vị, dứt điểm một chạm lạnh lùng.',
    allowedGroups: ['FWD'],
    weights: { shooting: 0.55, pace: 0.25, dribbling: 0.2 },
    attackBonus: 6,
    midfieldBonus: 0,
    defenseBonus: 0,
    creativityBonus: 1,
    staminaFactor: 0.95,
  },
  st_target: {
    id: 'st_target',
    name: 'Trung phong mục tiêu',
    shortName: 'Mục tiêu',
    description: 'Tì đè làm tường, không chiến mạnh mẽ mở khoảng trống cho đồng đội.',
    allowedGroups: ['FWD'],
    weights: { physical: 0.4, shooting: 0.4, passing: 0.2 },
    attackBonus: 5,
    midfieldBonus: 1,
    defenseBonus: 1,
    creativityBonus: 2,
    staminaFactor: 1.0,
  },
  st_false_nine: {
    id: 'st_false_nine',
    name: 'Số 9 ảo',
    shortName: 'Số 9 ảo',
    description: 'Lùi sâu kéo giãn trung vệ đối phương và kiến tạo cho hai cánh băng lên.',
    allowedGroups: ['FWD'],
    weights: { passing: 0.35, dribbling: 0.35, shooting: 0.3 },
    attackBonus: 3,
    midfieldBonus: 4,
    defenseBonus: 0,
    creativityBonus: 5,
    staminaFactor: 1.1,
  },
};

export const FORMATIONS: Record<FormationId, FormationDefinition> = {
  '4-3-3': {
    id: '4-3-3',
    name: '4-3-3 Tấn Công',
    description: 'Cân bằng hoàn hảo giữa kiểm soát trung lộ và áp lực hai biên.',
    slots: [
      { index: 0, label: 'GK', position: 'GK', positionGroup: 'GK', x: 50, y: 90, defaultRole: 'gk_sweeper', defaultDuty: 'defend' },
      { index: 1, label: 'LB', position: 'LB', positionGroup: 'DEF', x: 16, y: 72, defaultRole: 'fb_wingback', defaultDuty: 'support' },
      { index: 2, label: 'CB', position: 'CB', positionGroup: 'DEF', x: 38, y: 76, defaultRole: 'cb_ball_playing', defaultDuty: 'defend' },
      { index: 3, label: 'CB', position: 'CB', positionGroup: 'DEF', x: 62, y: 76, defaultRole: 'cb_stopper', defaultDuty: 'defend' },
      { index: 4, label: 'RB', position: 'RB', positionGroup: 'DEF', x: 84, y: 72, defaultRole: 'fb_wingback', defaultDuty: 'support' },
      { index: 5, label: 'DM', position: 'DM', positionGroup: 'MID', x: 50, y: 58, defaultRole: 'mid_anchor', defaultDuty: 'defend' },
      { index: 6, label: 'CM', position: 'CM', positionGroup: 'MID', x: 30, y: 46, defaultRole: 'mid_b2b', defaultDuty: 'support' },
      { index: 7, label: 'CM', position: 'CM', positionGroup: 'MID', x: 70, y: 46, defaultRole: 'mid_mezzala', defaultDuty: 'attack' },
      { index: 8, label: 'LW', position: 'LW', positionGroup: 'FWD', x: 20, y: 24, defaultRole: 'w_inside_forward', defaultDuty: 'attack' },
      { index: 9, label: 'ST', position: 'ST', positionGroup: 'FWD', x: 50, y: 16, defaultRole: 'st_poacher', defaultDuty: 'attack' },
      { index: 10, label: 'RW', position: 'RW', positionGroup: 'FWD', x: 80, y: 24, defaultRole: 'w_winger', defaultDuty: 'attack' },
    ],
  },
  '4-2-3-1': {
    id: '4-2-3-1',
    name: '4-2-3-1 Hiện Đại',
    description: 'Hai tiền vệ trụ chắc chắn hỗ trợ bộ tứ tấn công linh hoạt phía trên.',
    slots: [
      { index: 0, label: 'GK', position: 'GK', positionGroup: 'GK', x: 50, y: 90, defaultRole: 'gk_sweeper', defaultDuty: 'defend' },
      { index: 1, label: 'LB', position: 'LB', positionGroup: 'DEF', x: 16, y: 73, defaultRole: 'fb_wingback', defaultDuty: 'support' },
      { index: 2, label: 'CB', position: 'CB', positionGroup: 'DEF', x: 38, y: 77, defaultRole: 'cb_ball_playing', defaultDuty: 'defend' },
      { index: 3, label: 'CB', position: 'CB', positionGroup: 'DEF', x: 62, y: 77, defaultRole: 'cb_stopper', defaultDuty: 'defend' },
      { index: 4, label: 'RB', position: 'RB', positionGroup: 'DEF', x: 84, y: 73, defaultRole: 'fb_defensive', defaultDuty: 'defend' },
      { index: 5, label: 'DM', position: 'DM', positionGroup: 'MID', x: 37, y: 58, defaultRole: 'mid_dlp', defaultDuty: 'support' },
      { index: 6, label: 'DM', position: 'DM', positionGroup: 'MID', x: 63, y: 58, defaultRole: 'mid_anchor', defaultDuty: 'defend' },
      { index: 7, label: 'LW', position: 'LW', positionGroup: 'FWD', x: 20, y: 34, defaultRole: 'w_inside_forward', defaultDuty: 'attack' },
      { index: 8, label: 'AM', position: 'AM', positionGroup: 'MID', x: 50, y: 34, defaultRole: 'am_playmaker', defaultDuty: 'attack' },
      { index: 9, label: 'RW', position: 'RW', positionGroup: 'FWD', x: 80, y: 34, defaultRole: 'w_winger', defaultDuty: 'support' },
      { index: 10, label: 'ST', position: 'ST', positionGroup: 'FWD', x: 50, y: 15, defaultRole: 'st_poacher', defaultDuty: 'attack' },
    ],
  },
  '4-4-2': {
    id: '4-4-2',
    name: '4-4-2 Cổ Điển',
    description: 'Hai khối phòng ngự kỷ luật kết hợp cặp tiền đạo ăn ý phản công nhanh.',
    slots: [
      { index: 0, label: 'GK', position: 'GK', positionGroup: 'GK', x: 50, y: 90, defaultRole: 'gk_traditional', defaultDuty: 'defend' },
      { index: 1, label: 'LB', position: 'LB', positionGroup: 'DEF', x: 16, y: 74, defaultRole: 'fb_defensive', defaultDuty: 'defend' },
      { index: 2, label: 'CB', position: 'CB', positionGroup: 'DEF', x: 38, y: 77, defaultRole: 'cb_stopper', defaultDuty: 'defend' },
      { index: 3, label: 'CB', position: 'CB', positionGroup: 'DEF', x: 62, y: 77, defaultRole: 'cb_stopper', defaultDuty: 'defend' },
      { index: 4, label: 'RB', position: 'RB', positionGroup: 'DEF', x: 84, y: 74, defaultRole: 'fb_wingback', defaultDuty: 'support' },
      { index: 5, label: 'LM', position: 'LM', positionGroup: 'MID', x: 17, y: 47, defaultRole: 'w_winger', defaultDuty: 'support' },
      { index: 6, label: 'CM', position: 'CM', positionGroup: 'MID', x: 39, y: 50, defaultRole: 'mid_b2b', defaultDuty: 'support' },
      { index: 7, label: 'CM', position: 'CM', positionGroup: 'MID', x: 61, y: 50, defaultRole: 'mid_dlp', defaultDuty: 'defend' },
      { index: 8, label: 'RM', position: 'RM', positionGroup: 'MID', x: 83, y: 47, defaultRole: 'w_winger', defaultDuty: 'attack' },
      { index: 9, label: 'ST', position: 'ST', positionGroup: 'FWD', x: 38, y: 18, defaultRole: 'st_target', defaultDuty: 'support' },
      { index: 10, label: 'ST', position: 'ST', positionGroup: 'FWD', x: 62, y: 18, defaultRole: 'st_poacher', defaultDuty: 'attack' },
    ],
  },
  '3-5-2': {
    id: '3-5-2',
    name: '3-5-2 Áp Đảo Trung Tuyến',
    description: 'Kiểm soát hoàn toàn khu trung tuyến với 5 tiền vệ và cặp song sát.',
    slots: [
      { index: 0, label: 'GK', position: 'GK', positionGroup: 'GK', x: 50, y: 90, defaultRole: 'gk_sweeper', defaultDuty: 'defend' },
      { index: 1, label: 'CB', position: 'CB', positionGroup: 'DEF', x: 26, y: 76, defaultRole: 'cb_ball_playing', defaultDuty: 'defend' },
      { index: 2, label: 'CB', position: 'CB', positionGroup: 'DEF', x: 50, y: 78, defaultRole: 'cb_stopper', defaultDuty: 'defend' },
      { index: 3, label: 'CB', position: 'CB', positionGroup: 'DEF', x: 74, y: 76, defaultRole: 'cb_ball_playing', defaultDuty: 'defend' },
      { index: 4, label: 'LM', position: 'LM', positionGroup: 'MID', x: 14, y: 49, defaultRole: 'w_winger', defaultDuty: 'support' },
      { index: 5, label: 'DM', position: 'DM', positionGroup: 'MID', x: 50, y: 58, defaultRole: 'mid_dlp', defaultDuty: 'defend' },
      { index: 6, label: 'CM', position: 'CM', positionGroup: 'MID', x: 33, y: 44, defaultRole: 'mid_b2b', defaultDuty: 'support' },
      { index: 7, label: 'CM', position: 'CM', positionGroup: 'MID', x: 67, y: 44, defaultRole: 'mid_mezzala', defaultDuty: 'attack' },
      { index: 8, label: 'RM', position: 'RM', positionGroup: 'MID', x: 86, y: 49, defaultRole: 'w_winger', defaultDuty: 'support' },
      { index: 9, label: 'ST', position: 'ST', positionGroup: 'FWD', x: 38, y: 18, defaultRole: 'st_false_nine', defaultDuty: 'support' },
      { index: 10, label: 'ST', position: 'ST', positionGroup: 'FWD', x: 62, y: 18, defaultRole: 'st_poacher', defaultDuty: 'attack' },
    ],
  },
  '3-4-3': {
    id: '3-4-3',
    name: '3-4-3 Pressing Toàn Diện',
    description: 'Bóp nghẹt đối thủ ở 1/3 sân đối phương với bộ ba tấn công tốc độ.',
    slots: [
      { index: 0, label: 'GK', position: 'GK', positionGroup: 'GK', x: 50, y: 90, defaultRole: 'gk_sweeper', defaultDuty: 'defend' },
      { index: 1, label: 'CB', position: 'CB', positionGroup: 'DEF', x: 26, y: 76, defaultRole: 'cb_ball_playing', defaultDuty: 'defend' },
      { index: 2, label: 'CB', position: 'CB', positionGroup: 'DEF', x: 50, y: 78, defaultRole: 'cb_stopper', defaultDuty: 'defend' },
      { index: 3, label: 'CB', position: 'CB', positionGroup: 'DEF', x: 74, y: 76, defaultRole: 'cb_ball_playing', defaultDuty: 'defend' },
      { index: 4, label: 'LM', position: 'LM', positionGroup: 'MID', x: 15, y: 50, defaultRole: 'w_winger', defaultDuty: 'support' },
      { index: 5, label: 'CM', position: 'CM', positionGroup: 'MID', x: 38, y: 53, defaultRole: 'mid_b2b', defaultDuty: 'support' },
      { index: 6, label: 'CM', position: 'CM', positionGroup: 'MID', x: 62, y: 53, defaultRole: 'mid_dlp', defaultDuty: 'defend' },
      { index: 7, label: 'RM', position: 'RM', positionGroup: 'MID', x: 85, y: 50, defaultRole: 'w_winger', defaultDuty: 'support' },
      { index: 8, label: 'LW', position: 'LW', positionGroup: 'FWD', x: 22, y: 24, defaultRole: 'w_inside_forward', defaultDuty: 'attack' },
      { index: 9, label: 'ST', position: 'ST', positionGroup: 'FWD', x: 50, y: 16, defaultRole: 'st_poacher', defaultDuty: 'attack' },
      { index: 10, label: 'RW', position: 'RW', positionGroup: 'FWD', x: 78, y: 24, defaultRole: 'w_inside_forward', defaultDuty: 'attack' },
    ],
  },
  '5-3-2': {
    id: '5-3-2',
    name: '5-3-2 Phòng Ngự Phản Công',
    description: 'Bức tường 5 hậu vệ kiên cố chờ thời cơ tung đòn phản công sắc lẹm.',
    slots: [
      { index: 0, label: 'GK', position: 'GK', positionGroup: 'GK', x: 50, y: 90, defaultRole: 'gk_traditional', defaultDuty: 'defend' },
      { index: 1, label: 'LB', position: 'LB', positionGroup: 'DEF', x: 14, y: 69, defaultRole: 'fb_wingback', defaultDuty: 'support' },
      { index: 2, label: 'CB', position: 'CB', positionGroup: 'DEF', x: 32, y: 76, defaultRole: 'cb_stopper', defaultDuty: 'defend' },
      { index: 3, label: 'CB', position: 'CB', positionGroup: 'DEF', x: 50, y: 79, defaultRole: 'cb_ball_playing', defaultDuty: 'defend' },
      { index: 4, label: 'CB', position: 'CB', positionGroup: 'DEF', x: 68, y: 76, defaultRole: 'cb_stopper', defaultDuty: 'defend' },
      { index: 5, label: 'RB', position: 'RB', positionGroup: 'DEF', x: 86, y: 69, defaultRole: 'fb_wingback', defaultDuty: 'support' },
      { index: 6, label: 'CM', position: 'CM', positionGroup: 'MID', x: 30, y: 49, defaultRole: 'mid_b2b', defaultDuty: 'support' },
      { index: 7, label: 'DM', position: 'DM', positionGroup: 'MID', x: 50, y: 55, defaultRole: 'mid_anchor', defaultDuty: 'defend' },
      { index: 8, label: 'CM', position: 'CM', positionGroup: 'MID', x: 70, y: 49, defaultRole: 'mid_dlp', defaultDuty: 'support' },
      { index: 9, label: 'ST', position: 'ST', positionGroup: 'FWD', x: 38, y: 20, defaultRole: 'st_target', defaultDuty: 'support' },
      { index: 10, label: 'ST', position: 'ST', positionGroup: 'FWD', x: 62, y: 20, defaultRole: 'st_poacher', defaultDuty: 'attack' },
    ],
  },
  '4-1-4-1': {
    id: '4-1-4-1',
    name: '4-1-4-1 Kiểm Soát Khối',
    description: 'Chặt chẽ ở khu vực 14 với tiền vệ mỏ neo và hàng tiền vệ 4 người.',
    slots: [
      { index: 0, label: 'GK', position: 'GK', positionGroup: 'GK', x: 50, y: 90, defaultRole: 'gk_traditional', defaultDuty: 'defend' },
      { index: 1, label: 'LB', position: 'LB', positionGroup: 'DEF', x: 16, y: 74, defaultRole: 'fb_defensive', defaultDuty: 'defend' },
      { index: 2, label: 'CB', position: 'CB', positionGroup: 'DEF', x: 38, y: 77, defaultRole: 'cb_ball_playing', defaultDuty: 'defend' },
      { index: 3, label: 'CB', position: 'CB', positionGroup: 'DEF', x: 62, y: 77, defaultRole: 'cb_stopper', defaultDuty: 'defend' },
      { index: 4, label: 'RB', position: 'RB', positionGroup: 'DEF', x: 84, y: 74, defaultRole: 'fb_inverted', defaultDuty: 'support' },
      { index: 5, label: 'DM', position: 'DM', positionGroup: 'MID', x: 50, y: 61, defaultRole: 'mid_anchor', defaultDuty: 'defend' },
      { index: 6, label: 'LM', position: 'LM', positionGroup: 'MID', x: 17, y: 42, defaultRole: 'w_winger', defaultDuty: 'support' },
      { index: 7, label: 'CM', position: 'CM', positionGroup: 'MID', x: 38, y: 44, defaultRole: 'mid_b2b', defaultDuty: 'support' },
      { index: 8, label: 'CM', position: 'CM', positionGroup: 'MID', x: 62, y: 44, defaultRole: 'mid_mezzala', defaultDuty: 'attack' },
      { index: 9, label: 'RM', position: 'RM', positionGroup: 'MID', x: 83, y: 42, defaultRole: 'w_inside_forward', defaultDuty: 'attack' },
      { index: 10, label: 'ST', position: 'ST', positionGroup: 'FWD', x: 50, y: 17, defaultRole: 'st_poacher', defaultDuty: 'attack' },
    ],
  },
  '4-2-2-2': {
    id: '4-2-2-2',
    name: '4-2-2-2 Hộp Trung Lộ',
    description: 'Bốn tiền vệ tạo hình hộp trung lộ áp đảo trực diện, hai mũi nhọn tấn công.',
    slots: [
      { index: 0, label: 'GK', position: 'GK', positionGroup: 'GK', x: 50, y: 90, defaultRole: 'gk_sweeper', defaultDuty: 'defend' },
      { index: 1, label: 'LB', position: 'LB', positionGroup: 'DEF', x: 16, y: 72, defaultRole: 'fb_wingback', defaultDuty: 'attack' },
      { index: 2, label: 'CB', position: 'CB', positionGroup: 'DEF', x: 38, y: 76, defaultRole: 'cb_ball_playing', defaultDuty: 'defend' },
      { index: 3, label: 'CB', position: 'CB', positionGroup: 'DEF', x: 62, y: 76, defaultRole: 'cb_stopper', defaultDuty: 'defend' },
      { index: 4, label: 'RB', position: 'RB', positionGroup: 'DEF', x: 84, y: 72, defaultRole: 'fb_wingback', defaultDuty: 'attack' },
      { index: 5, label: 'DM', position: 'DM', positionGroup: 'MID', x: 37, y: 58, defaultRole: 'mid_anchor', defaultDuty: 'defend' },
      { index: 6, label: 'DM', position: 'DM', positionGroup: 'MID', x: 63, y: 58, defaultRole: 'mid_dlp', defaultDuty: 'support' },
      { index: 7, label: 'AM', position: 'AM', positionGroup: 'MID', x: 33, y: 37, defaultRole: 'am_playmaker', defaultDuty: 'attack' },
      { index: 8, label: 'AM', position: 'AM', positionGroup: 'MID', x: 67, y: 37, defaultRole: 'am_shadow', defaultDuty: 'attack' },
      { index: 9, label: 'ST', position: 'ST', positionGroup: 'FWD', x: 38, y: 17, defaultRole: 'st_target', defaultDuty: 'support' },
      { index: 10, label: 'ST', position: 'ST', positionGroup: 'FWD', x: 62, y: 17, defaultRole: 'st_poacher', defaultDuty: 'attack' },
    ],
  },
};

export interface TacticalPreset {
  id: string;
  name: string;
  summary: string;
  formation: FormationId;
  settings: Pick<
    TeamTactics,
    | 'mentality'
    | 'passing'
    | 'tempo'
    | 'width'
    | 'focusPlay'
    | 'defensiveLine'
    | 'pressing'
    | 'marking'
    | 'tackling'
    | 'transitionAttack'
    | 'transitionDefense'
  >;
}

export const TACTICAL_PRESETS: TacticalPreset[] = [
  {
    id: 'gegenpress',
    name: 'Gegenpressing',
    summary: 'Áp sát nghẹt thở ngay khi mất bóng, chuyển trạng thái tốc độ cao.',
    formation: '4-3-3',
    settings: {
      mentality: 'control',
      passing: 'mixed',
      tempo: 'high',
      width: 'balanced',
      focusPlay: 'mixed',
      defensiveLine: 'high',
      pressing: 'gegenpress',
      marking: 'tight',
      tackling: 'aggressive',
      transitionAttack: 'counter_fast',
      transitionDefense: 'counter_press',
    },
  },
  {
    id: 'tikitaka',
    name: 'Tiki-Taka Kiểm Soát',
    summary: 'Chuyền ngắn tam giác, giữ bóng áp đảo và kéo giãn khối phòng ngự.',
    formation: '4-2-3-1',
    settings: {
      mentality: 'control',
      passing: 'short',
      tempo: 'slow',
      width: 'narrow',
      focusPlay: 'middle',
      defensiveLine: 'high',
      pressing: 'medium',
      marking: 'zonal',
      tackling: 'cautious',
      transitionAttack: 'hold_shape',
      transitionDefense: 'counter_press',
    },
  },
  {
    id: 'catenaccio',
    name: 'Phản Công Thực Dụng',
    summary: 'Khối phòng ngự thấp chắc chắn, thu hồi bóng rồi phóng dài sau lưng đối thủ.',
    formation: '5-3-2',
    settings: {
      mentality: 'counter',
      passing: 'direct',
      tempo: 'high',
      width: 'narrow',
      focusPlay: 'mixed',
      defensiveLine: 'deep',
      pressing: 'low',
      marking: 'zonal',
      tackling: 'normal',
      transitionAttack: 'counter_fast',
      transitionDefense: 'regroup',
    },
  },
  {
    id: 'wingplay',
    name: 'Tạt Cánh Đánh Đầu',
    summary: 'Mở rộng biên tối đa, dồn bóng hai hành lang cánh tạt cho trung phong.',
    formation: '4-4-2',
    settings: {
      mentality: 'balanced',
      passing: 'direct',
      tempo: 'normal',
      width: 'wide',
      focusPlay: 'both_flanks',
      defensiveLine: 'standard',
      pressing: 'medium',
      marking: 'zonal',
      tackling: 'normal',
      transitionAttack: 'counter_fast',
      transitionDefense: 'regroup',
    },
  },
];

// Deterministic PRNG for initial world generation
function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(v)));
}

export function positionToGroup(pos: SpecificPosition): PositionGroup {
  if (pos === 'GK') return 'GK';
  if (pos === 'CB' || pos === 'LB' || pos === 'RB') return 'DEF';
  if (pos === 'DM' || pos === 'CM' || pos === 'AM' || pos === 'LM' || pos === 'RM') return 'MID';
  return 'FWD';
}

function secondaryPositionsFor(pos: SpecificPosition): SpecificPosition[] {
  const map: Record<SpecificPosition, SpecificPosition[]> = {
    GK: [],
    CB: ['DM'],
    LB: ['LM', 'CB'],
    RB: ['RM', 'CB'],
    DM: ['CM', 'CB'],
    CM: ['DM', 'AM'],
    AM: ['CM', 'LW', 'RW'],
    LM: ['LW', 'LB'],
    RM: ['RW', 'RB'],
    LW: ['LM', 'ST', 'RW'],
    RW: ['RM', 'ST', 'LW'],
    ST: ['LW', 'RW', 'AM'],
  };
  return map[pos];
}

function buildAttributes(pos: SpecificPosition, ovr: number, rng: () => number): PlayerAttributes {
  const jitter = () => Math.round((rng() - 0.5) * 10);
  const base = ovr;
  let pace = base + jitter();
  let shooting = base + jitter();
  let passing = base + jitter();
  let dribbling = base + jitter();
  let defending = base + jitter();
  let physical = base + jitter();

  switch (pos) {
    case 'GK':
      defending = base + 5 + Math.round(rng() * 4);
      physical = base + 1 + jitter() * 0.4;
      passing = base - 8 + jitter() * 0.5;
      pace = base - 22 + jitter() * 0.5;
      shooting = base - 35 + jitter() * 0.3;
      dribbling = base - 25 + jitter() * 0.4;
      break;
    case 'CB':
      defending = base + 5 + Math.round(rng() * 4);
      physical = base + 4 + Math.round(rng() * 4);
      pace = base - 5 + jitter() * 0.6;
      passing = base - 4 + jitter() * 0.5;
      shooting = base - 20 + jitter() * 0.4;
      dribbling = base - 12 + jitter() * 0.5;
      break;
    case 'LB':
    case 'RB':
      pace = base + 4 + Math.round(rng() * 4);
      defending = base + 1 + jitter() * 0.4;
      passing = base + jitter() * 0.5;
      dribbling = base - 1 + jitter() * 0.5;
      physical = base + jitter() * 0.4;
      shooting = base - 15 + jitter() * 0.5;
      break;
    case 'DM':
      defending = base + 3 + Math.round(rng() * 3);
      physical = base + 3 + Math.round(rng() * 3);
      passing = base + 2 + jitter() * 0.4;
      dribbling = base - 3 + jitter() * 0.5;
      pace = base - 5 + jitter() * 0.5;
      shooting = base - 10 + jitter() * 0.5;
      break;
    case 'CM':
      passing = base + 4 + Math.round(rng() * 3);
      dribbling = base + 1 + jitter() * 0.4;
      physical = base + jitter() * 0.5;
      defending = base - 3 + jitter() * 0.5;
      shooting = base - 4 + jitter() * 0.5;
      pace = base - 2 + jitter() * 0.5;
      break;
    case 'AM':
      passing = base + 5 + Math.round(rng() * 3);
      dribbling = base + 4 + Math.round(rng() * 3);
      shooting = base + 1 + jitter() * 0.4;
      pace = base + jitter() * 0.5;
      physical = base - 8 + jitter() * 0.4;
      defending = base - 22 + jitter() * 0.4;
      break;
    case 'LM':
    case 'RM':
    case 'LW':
    case 'RW':
      pace = base + 6 + Math.round(rng() * 4);
      dribbling = base + 4 + Math.round(rng() * 4);
      passing = base + 1 + jitter() * 0.4;
      shooting = base + (pos === 'LW' || pos === 'RW' ? 2 : -4) + jitter() * 0.4;
      physical = base - 6 + jitter() * 0.5;
      defending = base - 22 + jitter() * 0.5;
      break;
    case 'ST':
      shooting = base + 6 + Math.round(rng() * 4);
      pace = base + 2 + jitter() * 0.5;
      physical = base + 2 + jitter() * 0.5;
      dribbling = base + 1 + jitter() * 0.4;
      passing = base - 6 + jitter() * 0.4;
      defending = base - 30 + jitter() * 0.4;
      break;
  }

  return {
    pace: clamp(pace, 32, 97),
    shooting: clamp(shooting, 25, 97),
    passing: clamp(passing, 35, 97),
    dribbling: clamp(dribbling, 30, 97),
    defending: clamp(defending, 22, 97),
    physical: clamp(physical, 38, 97),
  };
}

export function calculateMarketValue(ovr: number, age: number): number {
  const baseScore = Math.pow(Math.max(1, ovr - 52), 2.02) * 0.0165;
  const ageFactor =
    age <= 21 ? 1.45 : age <= 24 ? 1.25 : age <= 27 ? 1.05 : age <= 30 ? 0.84 : age <= 32 ? 0.60 : 0.40;
  const raw = baseScore * ageFactor;
  return Math.max(0.5, Math.round(raw * 10) / 10);
}

export function calculateWeeklyWage(ovr: number, age: number): number {
  const base = Math.pow(Math.max(1, ovr - 54), 1.72) * 0.26;
  const expFactor = age >= 26 && age <= 31 ? 1.15 : age >= 32 ? 0.92 : age <= 21 ? 0.75 : 1.0;
  return Math.max(5, Math.round(base * expFactor));
}

export const USER_PLAYER_ID = 'p_user_avatar';
export const USER_PLAYER_INITIAL_OVR = 70;
export const USER_PLAYER_ETERNAL_AGE = 23;
export const USER_PLAYER_MAX_OVR = 110;

export function getTop11AverageOvr(clubSquad: Player[]): number {
  if (clubSquad.length === 0) return USER_PLAYER_INITIAL_OVR;
  const top11 = clubSquad
    .slice()
    .sort((a, b) => b.ovr - a.ovr)
    .slice(0, Math.min(11, clubSquad.length));
  const sum = top11.reduce((acc, p) => acc + p.ovr, 0);
  return sum / top11.length;
}

/**
 * Maximum OVR cap for the user's avatar player ("Tôi"): 110.
 */
export function getUserPlayerOvrCap(_clubSquad?: Player[]): number {
  return USER_PLAYER_MAX_OVR;
}

export function createUserAvatarPlayer(
  clubId: string,
  rawName?: string,
  position: SpecificPosition = 'ST',
  seed = 2026
): Player {
  const cleanName = rawName?.trim() || 'Tôi';
  const rng = createSeededRng(seed + cleanName.length * 97);
  const ovr = USER_PLAYER_INITIAL_OVR;
  const age = USER_PLAYER_ETERNAL_AGE;
  const attributes = buildAttributes(position, ovr, rng);

  return {
    id: USER_PLAYER_ID,
    name: cleanName,
    nationality: 'Việt Nam',
    age,
    position,
    positionGroup: positionToGroup(position),
    secondaryPositions: secondaryPositionsFor(position),
    ovr,
    attributes,
    marketValue: calculateMarketValue(ovr, age),
    wage: 0,
    stamina: 100,
    morale: 92,
    preferredFoot: position === 'LB' || position === 'LM' || position === 'LW' ? 'Trái' : 'Phải',
    clubId,
    transferListed: false,
    ovrChange: 0,
    isUserPlayer: true,
    userGrowthProgress: 0,
    stats: {
      appearances: 0,
      goals: 0,
      assists: 0,
      yellowCards: 0,
      redCards: 0,
      ratingSum: 0,
    },
  };
}

export type PlayerAgePhase = 'developing' | 'peak' | 'declining';

export function getPlayerAgePhase(
  player: Pick<Player, 'age' | 'position' | 'ovr' | 'isUserPlayer'>
): PlayerAgePhase {
  if (player.isUserPlayer) {
    return player.ovr < USER_PLAYER_MAX_OVR ? 'developing' : 'peak';
  }
  const declineAge = player.position === 'GK' ? 34 : 31;
  if (player.age >= declineAge) return 'declining';
  if (player.age <= 24 && player.ovr < 99) return 'developing';
  return 'peak';
}

export function isPlayerInjured(player: Pick<Player, 'injuryRounds'> | null | undefined): boolean {
  return Boolean(player && (player.injuryRounds ?? 0) > 0);
}

export type InjuryRiskTier = 'low' | 'medium' | 'high' | 'critical';

export function getPlayerInjuryRiskLabel(stamina: number): {
  label: string;
  tier: InjuryRiskTier;
} {
  if (stamina >= 75) return { label: 'Thấp', tier: 'low' };
  if (stamina >= 55) return { label: 'Trung bình', tier: 'medium' };
  if (stamina >= 35) return { label: 'Cao', tier: 'high' };
  return { label: 'Rất cao', tier: 'critical' };
}

/**
 * Per-minute injury probability driven primarily by low stamina:
 * - Fresh (>= 85% stamina): extremely rare (~0.008%/min -> ~0.7% per 90 mins).
 * - Tired (50–65% stamina): noticeably elevated (~8–20% over 90 mins).
 * - Exhausted (< 40% stamina): very dangerous (~35–60% over 90 mins).
 * Hard fouls multiply injury risk further, especially when fatigued.
 */
export function calculateMinuteInjuryProbability(
  stamina: number,
  opts?: {
    physical?: number;
    age?: number;
    medicalMultiplier?: number;
    isTackleFoul?: boolean;
    isGoalkeeper?: boolean;
  }
): number {
  const clampedStamina = Math.max(0, Math.min(100, stamina));
  const fatigue = Math.max(0, (85 - clampedStamina) / 70); // 0 at >=85%, ~0.5 at 50%, 1.0 at 15%
  const phys = opts?.physical ?? 70;
  const age = opts?.age ?? 25;
  const medMult = opts?.medicalMultiplier ?? 1.0;

  const physicalFactor = Math.max(0.72, Math.min(1.06, 1.12 - phys / 260));
  const ageFactor = age >= 31 ? 1 + (age - 30) * 0.04 : 1.0;
  const gkFactor = opts?.isGoalkeeper ? 0.35 : 1.0;

  if (opts?.isTackleFoul) {
    // Contact injury during a foul: base 1.5% when fresh, rising steeply up to ~15% when exhausted
    const foulBase = 0.015 + Math.pow(fatigue, 1.55) * 0.135;
    return Math.min(0.28, foulBase * physicalFactor * ageFactor * medMult * gkFactor);
  }

  // Non-contact / fatigue strain per minute
  const minuteBase = 0.00008 + Math.pow(fatigue, 2.35) * 0.0115;
  return Math.min(0.035, minuteBase * physicalFactor * ageFactor * medMult * gkFactor);
}

const LIGHT_INJURIES = ['Căng cơ nhẹ', 'Đau bắp chân', 'Bầm dập cổ chân'] as const;
const MODERATE_INJURIES = ['Căng cơ đùi sau', 'Quá tải cơ háng', 'Lật cổ chân'] as const;
const SEVERE_INJURIES = [
  'Rách cơ gân kheo',
  'Giãn dây chằng đầu gối',
  'Chấn thương cơ đùi nghiêm trọng',
] as const;

export function rollInjuryDetails(
  stamina: number,
  rng: () => number,
  medicalLevel = 1
): { injuryType: string; injuryRounds: number } {
  const fatigue = Math.max(0, (85 - Math.max(0, Math.min(100, stamina))) / 70);
  const severeChance = 0.08 + fatigue * 0.32;
  const moderateChance = 0.34 + fatigue * 0.24;
  const roll = rng();

  let injuryType: string;
  let baseRounds: number;
  if (roll < severeChance) {
    injuryType = SEVERE_INJURIES[Math.floor(rng() * SEVERE_INJURIES.length) % SEVERE_INJURIES.length];
    baseRounds = rng() < 0.45 ? 4 : 3;
  } else if (roll < severeChance + moderateChance) {
    injuryType =
      MODERATE_INJURIES[Math.floor(rng() * MODERATE_INJURIES.length) % MODERATE_INJURIES.length];
    baseRounds = rng() < 0.55 ? 2 : 3;
  } else {
    injuryType = LIGHT_INJURIES[Math.floor(rng() * LIGHT_INJURIES.length) % LIGHT_INJURIES.length];
    baseRounds = rng() < 0.7 ? 1 : 2;
  }

  // Advanced Medical Center (Lv 10+) shaves 1 round off multi-round injuries
  const reduced = medicalLevel >= 10 && baseRounds > 1 ? baseRounds - 1 : baseRounds;
  return {
    injuryType,
    injuryRounds: Math.max(1, reduced),
  };
}

/**
 * Evolves a player's OVR, 6 core attributes, market value, and self-determined salary over time:
 * - User avatar player ("Tôi"): age stays forever 23, wage is always 0, cap is 110, and progression is strongly slowed (~2-4 seasons per +1 OVR).
 * - Other players: no artificial POT ceiling; young players grow gradually, aging veterans decline slowly.
 */
export function applyPlayerTimeProgression(
  player: Player,
  opts: {
    isSeasonEnd: boolean;
    round: number;
    growthIntervalRounds: number;
    maxGrowthAge: number;
    maxOvrCap?: number;
    playedThisRound?: boolean;
  }
): Player {
  const isUserAvatar = Boolean(player.isUserPlayer);
  const avgRating =
    player.stats.appearances > 0
      ? player.stats.ratingSum / player.stats.appearances
      : 6.5;

  // Dedicated slow progression path for the user's avatar ("Tôi"):
  // Eternal age 23, zero salary, cap up to 110, ~4x–8x slower development than standard young players.
  if (isUserAvatar) {
    const effectiveMaxOvr = Math.min(USER_PLAYER_MAX_OVR, opts.maxOvrCap ?? USER_PLAYER_MAX_OVR);
    const attrs = { ...player.attributes };
    let ovr = player.ovr;

    if (ovr >= effectiveMaxOvr) {
      return {
        ...player,
        age: USER_PLAYER_ETERNAL_AGE,
        wage: 0,
        userGrowthProgress: 0,
        ovrChange: opts.isSeasonEnd ? 0 : (player.ovrChange ?? 0),
      };
    }

    const played = opts.playedThisRound ?? player.stats.appearances > 0;
    const trainingNudge = opts.growthIntervalRounds <= 7 ? (opts.isSeasonEnd ? 2 : 0.3) : 0;
    const formNudge =
      avgRating >= 7.5 && player.stats.appearances >= 5 ? (opts.isSeasonEnd ? 3 : 0.3) : 0;

    let progressGain = 0;
    if (opts.isSeasonEnd) {
      if (ovr < 85) {
        progressGain = (player.stats.appearances >= 8 ? 14 : 6) + trainingNudge + formNudge;
      } else if (ovr < 95) {
        progressGain = (player.stats.appearances >= 10 ? 10 : 4) + trainingNudge + formNudge;
      } else {
        progressGain = (player.stats.appearances >= 12 ? 7 : 3) + trainingNudge + formNudge;
      }
    } else {
      if (ovr < 85) {
        progressGain = (played ? 2.0 : 0.4) + trainingNudge + formNudge;
      } else if (ovr < 95) {
        progressGain = (played ? 1.5 : 0.3) + trainingNudge + formNudge;
      } else {
        progressGain = (played ? 1.0 : 0.2) + trainingNudge + formNudge;
      }
    }

    const totalProgress = Math.round(((player.userGrowthProgress ?? 0) + progressGain) * 10) / 10;
    let delta = 0;
    let remainingProgress = totalProgress;

    if (totalProgress >= 100) {
      delta = 1;
      ovr = Math.min(effectiveMaxOvr, ovr + 1);
      remainingProgress =
        ovr >= effectiveMaxOvr ? 0 : Math.round((totalProgress - 100) * 10) / 10;

      attrs.passing = clamp(attrs.passing + 1, 30, USER_PLAYER_MAX_OVR);
      attrs.dribbling = clamp(attrs.dribbling + 1, 30, USER_PLAYER_MAX_OVR);
      attrs.pace = clamp(attrs.pace + 1, 30, USER_PLAYER_MAX_OVR);
      attrs.physical = clamp(attrs.physical + 1, 30, USER_PLAYER_MAX_OVR);
      if (player.positionGroup === 'FWD' || player.position === 'AM') {
        attrs.shooting = clamp(attrs.shooting + 1, 25, USER_PLAYER_MAX_OVR);
      } else if (
        player.positionGroup === 'DEF' ||
        player.positionGroup === 'GK' ||
        player.position === 'DM'
      ) {
        attrs.defending = clamp(attrs.defending + 1, 22, USER_PLAYER_MAX_OVR);
      } else {
        attrs.shooting = clamp(attrs.shooting + 1, 25, USER_PLAYER_MAX_OVR);
        attrs.defending = clamp(attrs.defending + 1, 22, USER_PLAYER_MAX_OVR);
      }
    }

    return {
      ...player,
      age: USER_PLAYER_ETERNAL_AGE,
      ovr,
      attributes: attrs,
      marketValue: calculateMarketValue(ovr, USER_PLAYER_ETERNAL_AGE),
      wage: 0,
      userGrowthProgress: remainingProgress,
      ovrChange: opts.isSeasonEnd ? delta : (player.ovrChange ?? 0) + delta,
    };
  }

  const effectiveMaxOvr = Math.min(99, opts.maxOvrCap ?? 99);
  const declineAge = player.position === 'GK' ? 34 : 31;
  const attrs = { ...player.attributes };
  let ovr = player.ovr;
  let delta = 0;

  if (opts.isSeasonEnd) {
    const nextAge = player.age + 1;
    if (nextAge <= opts.maxGrowthAge && ovr < effectiveMaxOvr) {
      const canGrow =
        ovr < 84 ||
        (ovr < 92 && (player.stats.appearances >= 6 || nextAge <= 21)) ||
        (ovr >= 92 && player.stats.appearances >= 10 && avgRating >= 7.1);

      if (canGrow) {
        delta = 1;
        ovr = Math.min(effectiveMaxOvr, ovr + 1);
        attrs.passing = clamp(attrs.passing + 1, 30, 97);
        attrs.dribbling = clamp(attrs.dribbling + 1, 30, 97);
        if (nextAge <= 23) {
          attrs.pace = clamp(attrs.pace + 1, 30, 97);
          attrs.physical = clamp(attrs.physical + 1, 30, 97);
        }
        if (player.positionGroup === 'FWD' || player.position === 'AM') {
          attrs.shooting = clamp(attrs.shooting + 1, 25, 97);
        } else if (player.positionGroup === 'DEF' || player.positionGroup === 'GK' || player.position === 'DM') {
          attrs.defending = clamp(attrs.defending + 1, 22, 97);
        }
      }
    } else if (nextAge >= declineAge) {
      // Slow, realistic veteran decline: -1 OVR/year; only -2 OVR/year at very late age (37+ outfield / 40+ GK)
      const veryLateDecline = nextAge >= declineAge + 6;
      const drop = veryLateDecline ? 2 : 1;
      delta = -drop;
      ovr = Math.max(54, ovr - drop);
      attrs.pace = clamp(attrs.pace - (veryLateDecline ? 2 : 1), 28, 97);
      attrs.physical = clamp(attrs.physical - (veryLateDecline ? 2 : 1), 30, 97);
      if (nextAge >= declineAge + 2) {
        attrs.dribbling = clamp(attrs.dribbling - 1, 28, 97);
      }
      if (veryLateDecline) {
        if (player.positionGroup === 'FWD') {
          attrs.shooting = clamp(attrs.shooting - 1, 25, 97);
        } else if (player.positionGroup === 'DEF' || player.positionGroup === 'GK') {
          attrs.defending = clamp(attrs.defending - 1, 22, 97);
        }
      }
    } else if (ovr < Math.min(96, effectiveMaxOvr) && player.stats.appearances >= 12 && avgRating >= 7.3) {
      // Prime player rewarded with +1 for an exceptional campaign
      delta = 1;
      ovr = Math.min(Math.min(96, effectiveMaxOvr), ovr + 1);
      attrs.passing = clamp(attrs.passing + 1, 30, 97);
      attrs.dribbling = clamp(attrs.dribbling + 1, 30, 97);
    }

    const nextWage = calculateWeeklyWage(ovr, nextAge);
    return {
      ...player,
      age: nextAge,
      ovr,
      attributes: attrs,
      marketValue: calculateMarketValue(ovr, nextAge),
      wage: nextWage,
      ovrChange: delta,
    };
  }

  // Slower mid-season progression / decline tick
  const effectiveAge = player.age;
  if (
    opts.round % opts.growthIntervalRounds === 0 &&
    effectiveAge <= opts.maxGrowthAge &&
    ovr < Math.min(88, effectiveMaxOvr) &&
    player.stats.appearances >= 3 &&
    (ovr < 82 || avgRating >= 7.0)
  ) {
    delta = 1;
    ovr = Math.min(effectiveMaxOvr, ovr + 1);
    attrs.passing = clamp(attrs.passing + 1, 30, 97);
    if (effectiveAge <= 23) {
      attrs.pace = clamp(attrs.pace + 1, 30, 97);
    }
    if (player.positionGroup === 'FWD' || player.position === 'AM') {
      attrs.shooting = clamp(attrs.shooting + 1, 25, 97);
    } else if (player.positionGroup === 'DEF' || player.positionGroup === 'GK' || player.position === 'DM') {
      attrs.defending = clamp(attrs.defending + 1, 22, 97);
    } else {
      attrs.dribbling = clamp(attrs.dribbling + 1, 30, 97);
    }
  } else if (effectiveAge >= declineAge + 4 && opts.round === 14) {
    // Only late-career veterans (35+ outfield, 38+ GK) experience a single -1 mid-season dip
    delta = -1;
    ovr = Math.max(54, ovr - 1);
    attrs.pace = clamp(attrs.pace - 1, 28, 97);
    attrs.physical = clamp(attrs.physical - 1, 30, 97);
  }

  if (delta === 0) {
    return player;
  }

  return {
    ...player,
    age: effectiveAge,
    ovr,
    attributes: attrs,
    marketValue: calculateMarketValue(ovr, effectiveAge),
    wage: calculateWeeklyWage(ovr, effectiveAge),
    ovrChange: (player.ovrChange ?? 0) + delta,
  };
}

const FIRST_NAMES_VN = [
  'Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Huỳnh', 'Phan', 'Vũ', 'Đặng', 'Bùi', 'Đỗ', 'Hồ', 'Ngô', 'Dương',
  'Lý', 'Trương', 'Đoàn', 'Võ',
];
const MIDDLE_GIVEN_VN = [
  'Quang Hải', 'Hoàng Đức', 'Tiến Linh', 'Tuấn Hải', 'Văn Toàn', 'Thành Chung', 'Việt Anh', 'Văn Hậu',
  'Minh Vương', 'Xuân Trường', 'Công Phượng', 'Văn Thanh', 'Ngọc Hải', 'Duy Mạnh', 'Tấn Tài', 'Thái Sơn',
  'Đình Bắc', 'Văn Khang', 'Thanh Bình', 'Văn Lâm', 'Nguyên Mạnh', 'Đình Triệu', 'Trung Kiên', 'Minh Khoa',
  'Vĩ Hào', 'Hai Long', 'Ngọc Quang', 'Văn Tùng', 'Đức Chiến', 'Hùng Dũng', 'Trọng Hoàng', 'Quốc Việt',
  'Văn Trường', 'Minh Trọng', 'Tuấn Tài', 'Hồng Duy', 'Tiến Anh', 'Xuân Mạnh', 'Văn Quyết', 'Thành Long',
  'Bảo Toàn', 'Hữu Thắng', 'Quốc Bảo', 'Anh Tuấn', 'Đức Việt', 'Nhật Nam',
];

const INTL_PLAYERS: { name: string; nat: string }[] = [
  { name: 'Lucas Silva', nat: 'Brazil' },
  { name: 'Matteo Conti', nat: 'Ý' },
  { name: 'Riku Takahashi', nat: 'Nhật Bản' },
  { name: 'Min-Jae Park', nat: 'Hàn Quốc' },
  { name: 'Diego Morales', nat: 'Argentina' },
  { name: 'Théo Laurent', nat: 'Pháp' },
  { name: 'Rafael Mendes', nat: 'Bồ Đào Nha' },
  { name: 'Sander Lindqvist', nat: 'Thụy Điển' },
  { name: 'Kofi Mensah', nat: 'Ghana' },
  { name: 'Javier Ortega', nat: 'Tây Ban Nha' },
  { name: 'Niklas Weber', nat: 'Đức' },
  { name: 'Callum Reid', nat: 'Anh' },
  { name: 'Dario Kovačić', nat: 'Croatia' },
  { name: 'Yuki Sato', nat: 'Nhật Bản' },
  { name: 'Seung-Ho Kim', nat: 'Hàn Quốc' },
  { name: 'Gabriel Costa', nat: 'Brazil' },
  { name: 'Enzo Bellini', nat: 'Ý' },
  { name: 'Amadou Diallo', nat: 'Senegal' },
  { name: 'Bram van Dijk', nat: 'Hà Lan' },
  { name: 'Mateo Rojas', nat: 'Colombia' },
  { name: 'Henrik Solberg', nat: 'Na Uy' },
  { name: 'Ibrahim Koné', nat: 'Bờ Biển Ngà' },
  { name: 'Álvaro Navarro', nat: 'Tây Ban Nha' },
  { name: 'Hugo Lefèvre', nat: 'Pháp' },
  { name: 'Tomás Herrera', nat: 'Uruguay' },
  { name: 'Daiki Nakamura', nat: 'Nhật Bản' },
  { name: 'Joon-Woo Lee', nat: 'Hàn Quốc' },
  { name: 'Thiago Oliveira', nat: 'Brazil' },
  { name: 'Luka Novak', nat: 'Slovenia' },
  { name: 'Samir Haddad', nat: 'Maroc' },
  { name: 'Oliver Grant', nat: 'Scotland' },
  { name: 'Emil Forsberg Jr', nat: 'Đan Mạch' },
  { name: 'Bruno Teixeira', nat: 'Bồ Đào Nha' },
  { name: 'Federico Russo', nat: 'Ý' },
  { name: 'Kieran Gallagher', nat: 'Ireland' },
  { name: 'Youssef Benali', nat: 'Algeria' },
  { name: 'Marcel Baumann', nat: 'Áo' },
  { name: 'Victor Alvarez', nat: 'Mexico' },
  { name: 'Shinji Hayashi', nat: 'Nhật Bản' },
  { name: 'Hyun-Bin Cho', nat: 'Hàn Quốc' },
  { name: 'Caio Henriquez', nat: 'Brazil' },
  { name: 'Bastien Girard', nat: 'Pháp' },
  { name: 'Marek Zielinski', nat: 'Ba Lan' },
  { name: 'Samuel Boateng', nat: 'Ghana' },
  { name: 'Niko Petrović', nat: 'Serbia' },
  { name: 'Esteban Díaz', nat: 'Chile' },
  { name: 'Florian Schuster', nat: 'Đức' },
  { name: 'Joao Pereira', nat: 'Bồ Đào Nha' },
];

interface ClubTemplate {
  id: string;
  name: string;
  shortName: string;
  city: string;
  stadium: string;
  primaryColor: string;
  secondaryColor: string;
  crestStyle: Club['crestStyle'];
  division: DivisionLevel;
  prestige: number;
  budget: number;
  avgOvr: number;
  boardExpectation: string;
  targetRank: number;
  formation: FormationId;
  presetId: string;
  featuredPlayable: boolean;
}

export const CLUB_TEMPLATES: ClubTemplate[] = [
  // ================= GIẢI HẠNG 3 QUỐC GIA (10 CLB — 4 CLB khởi đầu có thể chọn) =================
  {
    id: 'dongnai_fc',
    name: 'Đồng Nai FC',
    shortName: 'DNF',
    city: 'Biên Hòa',
    stadium: 'Biên Hòa Ground',
    primaryColor: '#10B981',
    secondaryColor: '#064E3B',
    crestStyle: 'stripes',
    division: 3,
    prestige: 54,
    budget: 6.5,
    avgOvr: 64,
    boardExpectation: 'Thăng hạng (Top 2)',
    targetRank: 2,
    formation: '4-3-3',
    presetId: 'gegenpress',
    featuredPlayable: true,
  },
  {
    id: 'phutho_utd',
    name: 'Phú Thọ United',
    shortName: 'PTU',
    city: 'Việt Trì',
    stadium: 'Việt Trì Park',
    primaryColor: '#E11D48',
    secondaryColor: '#FBBF24',
    crestStyle: 'chevron',
    division: 3,
    prestige: 52,
    budget: 6.0,
    avgOvr: 63,
    boardExpectation: 'Thăng hạng (Top 2)',
    targetRank: 2,
    formation: '4-2-3-1',
    presetId: 'tikitaka',
    featuredPlayable: true,
  },
  {
    id: 'longan_rovers',
    name: 'Long An Rovers',
    shortName: 'LAR',
    city: 'Tân An',
    stadium: 'Tân An Field',
    primaryColor: '#0EA5E9',
    secondaryColor: '#0C4A6E',
    crestStyle: 'diagonal',
    division: 3,
    prestige: 50,
    budget: 5.5,
    avgOvr: 62,
    boardExpectation: 'Top 4 Giải Hạng 3',
    targetRank: 4,
    formation: '4-4-2',
    presetId: 'wingplay',
    featuredPlayable: true,
  },
  {
    id: 'bacninh_fc',
    name: 'Bắc Ninh Athletic',
    shortName: 'BNA',
    city: 'Bắc Ninh',
    stadium: 'Kinh Bắc Ground',
    primaryColor: '#F59E0B',
    secondaryColor: '#1E293B',
    crestStyle: 'halves',
    division: 3,
    prestige: 49,
    budget: 5.0,
    avgOvr: 61,
    boardExpectation: 'Top 5 Giải Hạng 3',
    targetRank: 5,
    formation: '5-3-2',
    presetId: 'catenaccio',
    featuredPlayable: true,
  },
  {
    id: 'thainguyen_fc',
    name: 'Thái Nguyên Steel',
    shortName: 'TNS',
    city: 'Thái Nguyên',
    stadium: 'Gang Thép Pitch',
    primaryColor: '#6366F1',
    secondaryColor: '#1E1B4B',
    crestStyle: 'cross',
    division: 3,
    prestige: 50,
    budget: 5.4,
    avgOvr: 62,
    boardExpectation: 'Top 4 Giải Hạng 3',
    targetRank: 4,
    formation: '3-5-2',
    presetId: 'tikitaka',
    featuredPlayable: false,
  },
  {
    id: 'binhthuan_coast',
    name: 'Bình Thuận Coast',
    shortName: 'BTC',
    city: 'Phan Thiết',
    stadium: 'Phan Thiết Park',
    primaryColor: '#14B8A6',
    secondaryColor: '#134E4A',
    crestStyle: 'diagonal',
    division: 3,
    prestige: 48,
    budget: 4.8,
    avgOvr: 61,
    boardExpectation: 'Top 6 Giải Hạng 3',
    targetRank: 6,
    formation: '4-1-4-1',
    presetId: 'catenaccio',
    featuredPlayable: false,
  },
  {
    id: 'daklak_fc',
    name: 'Đắk Lắk Highlanders',
    shortName: 'DLK',
    city: 'Buôn Ma Thuột',
    stadium: 'Buôn Mê Field',
    primaryColor: '#EAB308',
    secondaryColor: '#14532D',
    crestStyle: 'stripes',
    division: 3,
    prestige: 48,
    budget: 4.8,
    avgOvr: 61,
    boardExpectation: 'Top 6 Giải Hạng 3',
    targetRank: 6,
    formation: '4-2-2-2',
    presetId: 'gegenpress',
    featuredPlayable: false,
  },
  {
    id: 'tiengiang_delta',
    name: 'Tiền Giang Delta',
    shortName: 'TGD',
    city: 'Mỹ Tho',
    stadium: 'Mỹ Tho Ground',
    primaryColor: '#3B82F6',
    secondaryColor: '#DBEAFE',
    crestStyle: 'halves',
    division: 3,
    prestige: 46,
    budget: 4.5,
    avgOvr: 60,
    boardExpectation: 'Nửa trên bảng xếp hạng',
    targetRank: 6,
    formation: '4-4-2',
    presetId: 'wingplay',
    featuredPlayable: false,
  },
  {
    id: 'angiang_sport',
    name: 'An Giang Sporting',
    shortName: 'AGS',
    city: 'Long Xuyên',
    stadium: 'Long Xuyên Park',
    primaryColor: '#A855F7',
    secondaryColor: '#FDE047',
    crestStyle: 'chevron',
    division: 3,
    prestige: 45,
    budget: 4.4,
    avgOvr: 60,
    boardExpectation: 'Trụ hạng an toàn',
    targetRank: 8,
    formation: '3-4-3',
    presetId: 'gegenpress',
    featuredPlayable: false,
  },
  {
    id: 'quangngai_bay',
    name: 'Quảng Ngãi Bay FC',
    shortName: 'QNB',
    city: 'Quảng Ngãi',
    stadium: 'Trà Khúc Field',
    primaryColor: '#22C55E',
    secondaryColor: '#14532D',
    crestStyle: 'cross',
    division: 3,
    prestige: 44,
    budget: 4.2,
    avgOvr: 59,
    boardExpectation: 'Trụ hạng an toàn',
    targetRank: 8,
    formation: '5-3-2',
    presetId: 'catenaccio',
    featuredPlayable: false,
  },

  // ================= GIẢI HẠNG 2 QUỐC GIA (10 CLB) =================
  {
    id: 'danang_city',
    name: 'Đà Nẵng Mariners',
    shortName: 'DNM',
    city: 'Đà Nẵng',
    stadium: 'Sông Hàn Stadium',
    primaryColor: '#0EA5E9',
    secondaryColor: '#0C4A6E',
    crestStyle: 'diagonal',
    division: 2,
    prestige: 68,
    budget: 20,
    avgOvr: 72,
    boardExpectation: 'Thăng hạng (Top 2)',
    targetRank: 2,
    formation: '4-4-2',
    presetId: 'wingplay',
    featuredPlayable: false,
  },
  {
    id: 'haiphong_rovers',
    name: 'Hải Phòng Rovers',
    shortName: 'HPR',
    city: 'Hải Phòng',
    stadium: 'Lạch Tray Fortress',
    primaryColor: '#F59E0B',
    secondaryColor: '#1E293B',
    crestStyle: 'halves',
    division: 2,
    prestige: 66,
    budget: 18,
    avgOvr: 71,
    boardExpectation: 'Thăng hạng (Top 2)',
    targetRank: 2,
    formation: '5-3-2',
    presetId: 'catenaccio',
    featuredPlayable: false,
  },
  {
    id: 'hue_royal',
    name: 'Huế Imperial FC',
    shortName: 'HUE',
    city: 'Huế',
    stadium: 'Tự Do Coliseum',
    primaryColor: '#A855F7',
    secondaryColor: '#FDE047',
    crestStyle: 'chevron',
    division: 2,
    prestige: 64,
    budget: 16,
    avgOvr: 70,
    boardExpectation: 'Top 4 Giải Hạng 2',
    targetRank: 4,
    formation: '4-1-4-1',
    presetId: 'catenaccio',
    featuredPlayable: false,
  },
  {
    id: 'nghean_strikers',
    name: 'Nghệ An Sporting',
    shortName: 'NAS',
    city: 'Vinh',
    stadium: 'Vinh Stadium',
    primaryColor: '#EAB308',
    secondaryColor: '#14532D',
    crestStyle: 'stripes',
    division: 2,
    prestige: 65,
    budget: 17,
    avgOvr: 70,
    boardExpectation: 'Top 4 Giải Hạng 2',
    targetRank: 4,
    formation: '4-2-2-2',
    presetId: 'gegenpress',
    featuredPlayable: false,
  },
  {
    id: 'cantho_delta',
    name: 'Cần Thơ Delta FC',
    shortName: 'CTD',
    city: 'Cần Thơ',
    stadium: 'Tây Đô Park',
    primaryColor: '#14B8A6',
    secondaryColor: '#134E4A',
    crestStyle: 'diagonal',
    division: 2,
    prestige: 62,
    budget: 14,
    avgOvr: 69,
    boardExpectation: 'Top 6 Giải Hạng 2',
    targetRank: 6,
    formation: '4-4-2',
    presetId: 'wingplay',
    featuredPlayable: false,
  },
  {
    id: 'nhatrang_bay',
    name: 'Nha Trang Bay FC',
    shortName: 'NTB',
    city: 'Nha Trang',
    stadium: 'Biển Đông Arena',
    primaryColor: '#3B82F6',
    secondaryColor: '#DBEAFE',
    crestStyle: 'halves',
    division: 2,
    prestige: 63,
    budget: 15,
    avgOvr: 69,
    boardExpectation: 'Top 6 Giải Hạng 2',
    targetRank: 6,
    formation: '3-4-3',
    presetId: 'gegenpress',
    featuredPlayable: false,
  },
  {
    id: 'dalat_highlands',
    name: 'Đà Lạt Highlands',
    shortName: 'DLH',
    city: 'Đà Lạt',
    stadium: 'Cao Nguyên Ground',
    primaryColor: '#22C55E',
    secondaryColor: '#14532D',
    crestStyle: 'cross',
    division: 2,
    prestige: 60,
    budget: 13,
    avgOvr: 68,
    boardExpectation: 'Trụ hạng an toàn',
    targetRank: 8,
    formation: '5-3-2',
    presetId: 'catenaccio',
    featuredPlayable: false,
  },
  {
    id: 'khanhhoa_fc',
    name: 'Khánh Hòa United',
    shortName: 'KHU',
    city: 'Cam Ranh',
    stadium: 'Vịnh Xanh Park',
    primaryColor: '#06B6D4',
    secondaryColor: '#164E63',
    crestStyle: 'stripes',
    division: 2,
    prestige: 61,
    budget: 13.5,
    avgOvr: 68,
    boardExpectation: 'Trụ hạng an toàn',
    targetRank: 7,
    formation: '4-3-3',
    presetId: 'tikitaka',
    featuredPlayable: false,
  },
  {
    id: 'quangnam_city',
    name: 'Quảng Nam City',
    shortName: 'QNC',
    city: 'Tam Kỳ',
    stadium: 'Tam Kỳ Arena',
    primaryColor: '#F97316',
    secondaryColor: '#7C2D12',
    crestStyle: 'chevron',
    division: 2,
    prestige: 59,
    budget: 12.5,
    avgOvr: 67,
    boardExpectation: 'Trụ hạng an toàn',
    targetRank: 8,
    formation: '4-2-3-1',
    presetId: 'wingplay',
    featuredPlayable: false,
  },
  {
    id: 'binhdinh_warriors',
    name: 'Bình Định Warriors',
    shortName: 'BDW',
    city: 'Quy Nhơn',
    stadium: 'Quy Nhơn Fortress',
    primaryColor: '#EF4444',
    secondaryColor: '#7F1D1D',
    crestStyle: 'cross',
    division: 2,
    prestige: 62,
    budget: 14.5,
    avgOvr: 69,
    boardExpectation: 'Top 5 Giải Hạng 2',
    targetRank: 5,
    formation: '3-5-2',
    presetId: 'gegenpress',
    featuredPlayable: false,
  },

  // ================= GIẢI HẠNG 1 — V-PREMIER (10 CLB) =================
  {
    id: 'saigon_fc',
    name: 'Sài Gòn Athletic',
    shortName: 'SGA',
    city: 'TP. Hồ Chí Minh',
    stadium: 'Thống Nhất Arena',
    primaryColor: '#10B981',
    secondaryColor: '#064E3B',
    crestStyle: 'stripes',
    division: 1,
    prestige: 84,
    budget: 58,
    avgOvr: 79,
    boardExpectation: 'Vô địch giải đấu',
    targetRank: 1,
    formation: '4-3-3',
    presetId: 'gegenpress',
    featuredPlayable: false,
  },
  {
    id: 'hanoi_united',
    name: 'Hà Nội Hoàng Gia',
    shortName: 'HNH',
    city: 'Hà Nội',
    stadium: 'Hàng Đẫy Park',
    primaryColor: '#E11D48',
    secondaryColor: '#FBBF24',
    crestStyle: 'chevron',
    division: 1,
    prestige: 86,
    budget: 65,
    avgOvr: 80,
    boardExpectation: 'Vô địch giải đấu',
    targetRank: 1,
    formation: '4-2-3-1',
    presetId: 'tikitaka',
    featuredPlayable: false,
  },
  {
    id: 'binhduong_titans',
    name: 'Bình Dương Titans',
    shortName: 'BDT',
    city: 'Thủ Dầu Một',
    stadium: 'Gò Đậu Arena',
    primaryColor: '#6366F1',
    secondaryColor: '#1E1B4B',
    crestStyle: 'cross',
    division: 1,
    prestige: 80,
    budget: 48,
    avgOvr: 78,
    boardExpectation: 'Top 3 Giải Hạng 1',
    targetRank: 3,
    formation: '3-5-2',
    presetId: 'tikitaka',
    featuredPlayable: false,
  },
  {
    id: 'namdinh_steel',
    name: 'Nam Định Steel FC',
    shortName: 'NDS',
    city: 'Nam Định',
    stadium: 'Thiên Trường Arena',
    primaryColor: '#F59E0B',
    secondaryColor: '#78350F',
    crestStyle: 'stripes',
    division: 1,
    prestige: 82,
    budget: 52,
    avgOvr: 79,
    boardExpectation: 'Top 3 Giải Hạng 1',
    targetRank: 3,
    formation: '4-3-3',
    presetId: 'gegenpress',
    featuredPlayable: false,
  },
  {
    id: 'thanhhoa_stars',
    name: 'Thanh Hóa Stars',
    shortName: 'THS',
    city: 'Thanh Hóa',
    stadium: 'Lam Sơn Stadium',
    primaryColor: '#EAB308',
    secondaryColor: '#1E3A8A',
    crestStyle: 'diagonal',
    division: 1,
    prestige: 78,
    budget: 42,
    avgOvr: 77,
    boardExpectation: 'Top 4 Giải Hạng 1',
    targetRank: 4,
    formation: '4-2-3-1',
    presetId: 'wingplay',
    featuredPlayable: false,
  },
  {
    id: 'thudo_fc',
    name: 'Thủ Đô Warriors',
    shortName: 'TDW',
    city: 'Hà Nội',
    stadium: 'Mỹ Đình Grand',
    primaryColor: '#DC2626',
    secondaryColor: '#FEF08A',
    crestStyle: 'halves',
    division: 1,
    prestige: 81,
    budget: 50,
    avgOvr: 78,
    boardExpectation: 'Top 3 Giải Hạng 1',
    targetRank: 3,
    formation: '4-3-3',
    presetId: 'gegenpress',
    featuredPlayable: false,
  },
  {
    id: 'haiduong_utd',
    name: 'Hải Dương United',
    shortName: 'HDU',
    city: 'Hải Dương',
    stadium: 'Đông Bắc Park',
    primaryColor: '#0EA5E9',
    secondaryColor: '#1E293B',
    crestStyle: 'chevron',
    division: 1,
    prestige: 76,
    budget: 38,
    avgOvr: 76,
    boardExpectation: 'Top 6 Giải Hạng 1',
    targetRank: 6,
    formation: '4-4-2',
    presetId: 'wingplay',
    featuredPlayable: false,
  },
  {
    id: 'phohien_city',
    name: 'Phố Hiến City',
    shortName: 'PHC',
    city: 'Hưng Yên',
    stadium: 'PVF Arena',
    primaryColor: '#14B8A6',
    secondaryColor: '#0F172A',
    crestStyle: 'cross',
    division: 1,
    prestige: 75,
    budget: 36,
    avgOvr: 76,
    boardExpectation: 'Top 6 Giải Hạng 1',
    targetRank: 6,
    formation: '3-4-3',
    presetId: 'tikitaka',
    featuredPlayable: false,
  },
  {
    id: 'gialai_fc',
    name: 'Gia Lai Academy FC',
    shortName: 'GLA',
    city: 'Pleiku',
    stadium: 'Pleiku Arena',
    primaryColor: '#22C55E',
    secondaryColor: '#064E3B',
    crestStyle: 'diagonal',
    division: 1,
    prestige: 77,
    budget: 38,
    avgOvr: 76,
    boardExpectation: 'Top 5 Giải Hạng 1',
    targetRank: 5,
    formation: '4-2-3-1',
    presetId: 'tikitaka',
    featuredPlayable: false,
  },
  {
    id: 'songlam_elite',
    name: 'Sông Lam Elite',
    shortName: 'SLE',
    city: 'Vinh',
    stadium: 'Lam Giang Arena',
    primaryColor: '#FACC15',
    secondaryColor: '#1E293B',
    crestStyle: 'stripes',
    division: 1,
    prestige: 74,
    budget: 34,
    avgOvr: 75,
    boardExpectation: 'Trụ hạng an toàn',
    targetRank: 8,
    formation: '5-3-2',
    presetId: 'catenaccio',
    featuredPlayable: false,
  },
];

// 18-man balanced roster positions per club
const SQUAD_POSITIONS: SpecificPosition[] = [
  'GK', 'GK',
  'LB', 'CB', 'CB', 'CB', 'RB',
  'DM', 'CM', 'CM', 'AM', 'LM', 'RM',
  'LW', 'RW', 'ST', 'ST', 'CB',
];

export function buildDefaultSlotInstructions(formation: FormationId): TeamTactics['slotInstructions'] {
  const def = FORMATIONS[formation];
  const map: TeamTactics['slotInstructions'] = {};
  for (const slot of def.slots) {
    map[slot.index] = {
      role: slot.defaultRole,
      duty: slot.defaultDuty,
    };
  }
  return map;
}

export function createInitialWorld(seed = 20260417): { clubs: Club[]; players: Player[] } {
  const rng = createSeededRng(seed);
  const usedNames = new Set<string>();
  let intlCursor = 0;

  const pickPlayerName = (allowIntl: boolean): { name: string; nationality: string } => {
    if (allowIntl && intlCursor < INTL_PLAYERS.length && rng() < 0.32) {
      const p = INTL_PLAYERS[intlCursor++];
      usedNames.add(p.name);
      return { name: p.name, nationality: p.nat };
    }
    for (let attempt = 0; attempt < 50; attempt++) {
      const fn = FIRST_NAMES_VN[Math.floor(rng() * FIRST_NAMES_VN.length)];
      const mn = MIDDLE_GIVEN_VN[Math.floor(rng() * MIDDLE_GIVEN_VN.length)];
      const full = `${fn} ${mn}`;
      if (!usedNames.has(full)) {
        usedNames.add(full);
        return { name: full, nationality: 'Việt Nam' };
      }
    }
    const fallback = `Nguyễn Minh ${usedNames.size + 1}`;
    usedNames.add(fallback);
    return { name: fallback, nationality: 'Việt Nam' };
  };

  const allPlayers: Player[] = [];
  const clubs: Club[] = [];
  let playerCounter = 1;

  for (const tmpl of CLUB_TEMPLATES) {
    const clubPlayers: Player[] = [];
    for (let i = 0; i < SQUAD_POSITIONS.length; i++) {
      const pos = SQUAD_POSITIONS[i];
      const isStarterTier = i < 15 && i !== 1; // 2nd GK & last 3 slightly lower
      const tierOffset = isStarterTier ? Math.round((rng() - 0.35) * 6) : Math.round(-4 - rng() * 4);
      const minOvrFloor = tmpl.division === 3 ? 54 : tmpl.division === 2 ? 60 : 65;
      const maxOvrCeil = tmpl.division === 3 ? 71 : tmpl.division === 2 ? 78 : 88;
      const ovr = clamp(tmpl.avgOvr + tierOffset, minOvrFloor, maxOvrCeil);
      const age = clamp(18 + Math.floor(rng() * 16), 18, 34);
      const allowIntl = tmpl.division === 1 && (i >= 10 || i === 3);
      const { name, nationality } = pickPlayerName(allowIntl);
      const attributes = buildAttributes(pos, ovr, rng);
      const marketValue = calculateMarketValue(ovr, age);
      const wage = calculateWeeklyWage(ovr, age);
      const footRoll = rng();
      const preferredFoot: Player['preferredFoot'] =
        pos === 'LB' || pos === 'LM' || pos === 'LW'
          ? footRoll < 0.65 ? 'Trái' : 'Phải'
          : footRoll < 0.72 ? 'Phải' : footRoll < 0.9 ? 'Trái' : 'Hai chân';

      const player: Player = {
        id: `p_${playerCounter++}`,
        name,
        nationality,
        age,
        position: pos,
        positionGroup: positionToGroup(pos),
        secondaryPositions: secondaryPositionsFor(pos),
        ovr,
        attributes,
        marketValue,
        wage,
        stamina: clamp(88 + Math.round(rng() * 12), 85, 100),
        morale: clamp(72 + Math.round(rng() * 20), 65, 95),
        preferredFoot,
        clubId: tmpl.id,
        transferListed: rng() < 0.14 && !isStarterTier,
        ovrChange: 0,
        stats: {
          appearances: 0,
          goals: 0,
          assists: 0,
          yellowCards: 0,
          redCards: 0,
          ratingSum: 0,
        },
      };
      clubPlayers.push(player);
      allPlayers.push(player);
    }

    const preset = TACTICAL_PRESETS.find((p) => p.id === tmpl.presetId) ?? TACTICAL_PRESETS[0];
    const formationDef = FORMATIONS[tmpl.formation];

    // Pick best initial XI greedily
    const remaining = [...clubPlayers];
    const lineup: string[] = [];
    for (const slot of formationDef.slots) {
      remaining.sort((a, b) => {
        const fitA = a.position === slot.position ? 15 : a.secondaryPositions.includes(slot.position) ? 8 : a.positionGroup === slot.positionGroup ? 4 : -25;
        const fitB = b.position === slot.position ? 15 : b.secondaryPositions.includes(slot.position) ? 8 : b.positionGroup === slot.positionGroup ? 4 : -25;
        return b.ovr + fitB - (a.ovr + fitA);
      });
      const chosen = remaining.shift()!;
      lineup.push(chosen.id);
    }
    const bench = remaining.slice(0, 7).map((p) => p.id);

    clubs.push({
      id: tmpl.id,
      name: tmpl.name,
      shortName: tmpl.shortName,
      city: tmpl.city,
      stadium: tmpl.stadium,
      primaryColor: tmpl.primaryColor,
      secondaryColor: tmpl.secondaryColor,
      crestStyle: tmpl.crestStyle,
      division: tmpl.division,
      prestige: tmpl.prestige,
      budget: tmpl.budget,
      boardExpectation: tmpl.boardExpectation,
      targetRank: tmpl.targetRank,
      tactics: {
        formation: tmpl.formation,
        lineup,
        bench,
        slotInstructions: buildDefaultSlotInstructions(tmpl.formation),
        ...preset.settings,
      },
      facilities: createDefaultFacilitiesForPrestige(tmpl.prestige, tmpl.division),
    });
  }

  // Distribute 1 division-calibrated key player per club so every club has 19 players & 0 free agents
  const div1Marquee: { name: string; nat: string; pos: SpecificPosition; age: number; ovr: number }[] = [
    { name: 'Santiago Vera', nat: 'Argentina', pos: 'ST', age: 21, ovr: 81 },
    { name: 'Kenji Watanabe', nat: 'Nhật Bản', pos: 'AM', age: 23, ovr: 80 },
    { name: 'Lukas Lindner', nat: 'Đức', pos: 'CB', age: 25, ovr: 82 },
    { name: 'Moussa Diaby-Kone', nat: 'Pháp', pos: 'RW', age: 20, ovr: 79 },
    { name: 'Tiago Carvalho', nat: 'Bồ Đào Nha', pos: 'CM', age: 22, ovr: 80 },
    { name: 'Hyun-Woo Sung', nat: 'Hàn Quốc', pos: 'GK', age: 26, ovr: 81 },
    { name: 'Pedro Henrique', nat: 'Brazil', pos: 'LW', age: 19, ovr: 77 },
    { name: 'Nemanja Ilić', nat: 'Serbia', pos: 'DM', age: 24, ovr: 79 },
    { name: 'Marco Esposito', nat: 'Ý', pos: 'LB', age: 23, ovr: 78 },
    { name: 'Nguyễn Gia Bảo', nat: 'Việt Nam', pos: 'ST', age: 19, ovr: 76 },
  ];

  const div2FeaturedPos: SpecificPosition[] = ['ST', 'AM', 'CM', 'LW', 'RW', 'CB', 'DM', 'LB', 'RB', 'ST'];
  const div3FeaturedPos: SpecificPosition[] = ['ST', 'CM', 'LW', 'AM', 'CB', 'RW', 'DM', 'ST', 'LB', 'CM'];

  const div1Clubs = clubs.filter((c) => c.division === 1);
  const div2Clubs = clubs.filter((c) => c.division === 2);
  const div3Clubs = clubs.filter((c) => c.division === 3);

  const pushExtraPlayer = (
    club: Club,
    name: string,
    nationality: string,
    pos: SpecificPosition,
    age: number,
    ovr: number,
    transferListed: boolean
  ) => {
    const attributes = buildAttributes(pos, ovr, rng);
    allPlayers.push({
      id: `p_${playerCounter++}`,
      name,
      nationality,
      age,
      position: pos,
      positionGroup: positionToGroup(pos),
      secondaryPositions: secondaryPositionsFor(pos),
      ovr,
      attributes,
      marketValue: calculateMarketValue(ovr, age),
      wage: calculateWeeklyWage(ovr, age),
      stamina: 96,
      morale: 84,
      preferredFoot: pos === 'LB' || pos === 'LW' ? 'Trái' : 'Phải',
      clubId: club.id,
      transferListed,
      ovrChange: 0,
      stats: {
        appearances: 0,
        goals: 0,
        assists: 0,
        yellowCards: 0,
        redCards: 0,
        ratingSum: 0,
      },
    });
  };

  div1Marquee.forEach((spec, idx) => {
    const club = div1Clubs[idx % div1Clubs.length];
    usedNames.add(spec.name);
    pushExtraPlayer(club, spec.name, spec.nat, spec.pos, spec.age, spec.ovr, idx >= 2);
  });

  div2Clubs.forEach((club, idx) => {
    const { name, nationality } = pickPlayerName(false);
    const pos = div2FeaturedPos[idx % div2FeaturedPos.length];
    const age = 20 + (idx % 5);
    const ovr = 71 + (idx % 3);
    pushExtraPlayer(club, name, nationality, pos, age, ovr, idx >= 3);
  });

  div3Clubs.forEach((club, idx) => {
    const { name, nationality } = pickPlayerName(false);
    const pos = div3FeaturedPos[idx % div3FeaturedPos.length];
    const age = 19 + (idx % 4);
    const ovr = 64 + (idx % 3);
    pushExtraPlayer(club, name, nationality, pos, age, ovr, idx >= 2);
  });

  return { clubs, players: allPlayers };
}

export const MENTALITY_LABELS: Record<TeamTactics['mentality'], { label: string; desc: string }> = {
  very_defensive: { label: 'Phòng ngự chặt', desc: 'Ưu tiên giữ sạch lưới, ít dâng cao.' },
  counter: { label: 'Phản công', desc: 'Nhường thế trận, tung đòn bất ngờ tốc độ.' },
  balanced: { label: 'Cân bằng', desc: 'Linh hoạt chuyển đổi công thủ theo diễn biến.' },
  control: { label: 'Kiểm soát', desc: 'Cầm bóng áp đặt, kéo giãn hàng thủ đối phương.' },
  all_out_attack: { label: 'Tổng lực', desc: 'Dồn toàn đội hình tìm bàn thắng, rủi ro hở sườn.' },
};

export const DUTY_LABELS: Record<PlayerDuty, string> = {
  defend: 'Phòng ngự',
  support: 'Hỗ trợ',
  attack: 'Tấn công',
};
