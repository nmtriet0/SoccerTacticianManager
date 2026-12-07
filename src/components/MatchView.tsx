import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, FastForward, HeartPulse, Pause, Play, RefreshCw, Volume2, VolumeX, X } from 'lucide-react';
import { soundEngine } from '../game/audio';
import { isPlayerInjured, MENTALITY_LABELS } from '../game/data';
import {
  createInitialLiveMatch,
  createMatchRng,
  getShortPlayerName,
  performLiveSubstitution,
  simulateMinuteStep,
} from '../game/matchEngine';
import {
  Club,
  Fixture,
  LiveMatchState,
  MatchBeat,
  MatchTurnKind,
  Mentality,
  PassingStyle,
  Player,
  PressingIntensity,
  TempoStyle,
} from '../game/types';
import { ClubCrest } from './ClubCrest';

const TURN_KIND_META: Record<MatchTurnKind, { label: string; colorClass: string }> = {
  kickoff: { label: 'ĐÁ GIỮA SÂN', colorClass: 'text-emerald-400' },
  move: { label: 'DI CHUYỂN', colorClass: 'text-sky-400' },
  tackle: { label: 'CƯỚP BÓNG', colorClass: 'text-amber-400' },
  pass: { label: 'CHUYỀN BÓNG', colorClass: 'text-slate-200' },
  shot: { label: 'SÚT BÓNG', colorClass: 'text-rose-400' },
  goalkick: { label: 'PHÁT BÓNG LÊN', colorClass: 'text-cyan-400' },
};

interface MatchViewProps {
  fixture: Fixture;
  clubs: Club[];
  players: Player[];
  userClubId: string;
  onFinishMatch: (completedMatch: LiveMatchState) => void;
  onBackToHub: () => void;
}

interface SmoothEntity {
  x: number;
  y: number;
}

interface KitColors {
  fill: string;
  text: string;
  outline: string;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function colorDistance(hexA: string, hexB: string): number {
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

function resolveMatchKits(homePrimary: string, awayPrimary: string): { home: KitColors; away: KitColors } {
  const homeTooGreen = colorDistance(homePrimary, '#165935') < 115;
  const homeFill = homeTooGreen ? '#10B981' : homePrimary;
  const home: KitColors = {
    fill: homeFill,
    text: '#FFFFFF',
    outline: '#FFFFFF',
  };

  const clashesHome = colorDistance(homeFill, awayPrimary) < 130;
  const awayTooGreen = colorDistance(awayPrimary, '#165935') < 120;
  if (clashesHome || awayTooGreen) {
    const away: KitColors = {
      fill: '#F8FAFC',
      text: '#0F172A',
      outline: '#0F172A',
    };
    return { home, away };
  }

  return {
    home,
    away: {
      fill: awayPrimary,
      text: '#FFFFFF',
      outline: '#F8FAFC',
    },
  };
}

function getMinuteIntervalMs(speed: 1 | 2 | 4): number {
  return speed === 1 ? 1080 : speed === 2 ? 580 : 240;
}

export const MatchView: React.FC<MatchViewProps> = ({
  fixture,
  clubs,
  players,
  userClubId,
  onFinishMatch,
  onBackToHub,
}) => {
  const clubsMap = useMemo(() => new Map(clubs.map((c) => [c.id, c])), [clubs]);
  const playersMap = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);

  const homeClub = clubsMap.get(fixture.homeClubId)!;
  const awayClub = clubsMap.get(fixture.awayClubId)!;
  const userIsHome = userClubId === homeClub.id;
  const kits = useMemo(
    () => resolveMatchKits(homeClub.primaryColor, awayClub.primaryColor),
    [homeClub.primaryColor, awayClub.primaryColor]
  );

  const [matchState, setMatchState] = useState<LiveMatchState>(() =>
    createInitialLiveMatch(fixture, homeClub, awayClub, players)
  );
  const [speed, setSpeed] = useState<1 | 2 | 4>(2);
  const [paused, setPaused] = useState(true);
  const [muted, setMuted] = useState(soundEngine.muted);
  const [selectedOutId, setSelectedOutId] = useState<string>('');
  const [selectedInId, setSelectedInId] = useState<string>('');
  const [injuryToastDismissed, setInjuryToastDismissed] = useState<boolean>(false);

  const rngRef = useRef<() => number>(
    createMatchRng(fixture.round * 7919 + parseInt(fixture.id.replace(/\D/g, ''), 10) * 31)
  );
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const liveStateRef = useRef<LiveMatchState>(matchState);
  liveStateRef.current = matchState;
  const speedRef = useRef<1 | 2 | 4>(speed);
  speedRef.current = speed;
  const pausedRef = useRef<boolean>(paused);
  pausedRef.current = paused;

  // Smooth interpolated 60fps entity & beat animation state kept outside React state
  const animRef = useRef<{
    ball: SmoothEntity;
    ballHeight: number;
    ballTrail: { x: number; y: number; h: number }[];
    homePos: SmoothEntity[];
    awayPos: SmoothEntity[];
    flashAlpha: number;
    flashText: string;
    goalNetRipple: number;
    goalSide: 'left' | 'right' | null;
    lastMinute: number;
    beats: MatchBeat[];
    beatIndex: number;
    beatElapsed: number;
    beatSoundTriggered: boolean;
    beatImpactTriggered: boolean;
  }>({
    ball: { x: matchState.ballX, y: matchState.ballY },
    ballHeight: 0,
    ballTrail: [],
    homePos: matchState.homePositions.map((p) => ({ x: p.x, y: p.y })),
    awayPos: matchState.awayPositions.map((p) => ({ x: p.x, y: p.y })),
    flashAlpha: 0,
    flashText: 'VÀO!!!',
    goalNetRipple: 0,
    goalSide: null,
    lastMinute: 0,
    beats: [],
    beatIndex: 0,
    beatElapsed: 0,
    beatSoundTriggered: false,
    beatImpactTriggered: false,
  });

  // Simulation minute ticker
  useEffect(() => {
    if (paused || matchState.phase === 'fulltime' || matchState.phase === 'halftime' || matchState.phase === 'pre_match') {
      return;
    }
    const intervalMs = getMinuteIntervalMs(speed);
    const timer = window.setInterval(() => {
      setMatchState((prev) => {
        if (prev.phase === 'fulltime' || prev.phase === 'halftime') return prev;
        const next = simulateMinuteStep(prev, clubsMap, playersMap, rngRef.current, userClubId);
        if (next.phase === 'halftime' || next.phase === 'fulltime') {
          soundEngine.playWhistle(true);
          setPaused(true);
        }
        return next;
      });
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [paused, speed, matchState.phase, clubsMap, playersMap, userClubId]);

  // Decoupled 60fps Canvas2D Match Pitch Renderer with Multi-Beat Playback
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const rect = canvas.getBoundingClientRect();
          const w = Math.max(320, Math.round(rect.width));
          const h = Math.max(200, Math.round(rect.height));

          if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
            canvas.width = Math.round(w * dpr);
            canvas.height = Math.round(h * dpr);
          }

          ctx.save();
          ctx.scale(dpr, dpr);

          const st = liveStateRef.current;
          const anim = animRef.current;

          // Detect new minute tick and enqueue its discrete turn beat
          if (st.minute !== anim.lastMinute) {
            // If a goal beat in the previous minute was skipped at 4x speed, ensure celebration fired
            if (st.goalFlashClubId && speedRef.current === 4) {
              anim.flashAlpha = 1;
              anim.flashText = 'VÀO!!!';
              anim.goalNetRipple = 1;
              anim.goalSide = st.goalFlashClubId === st.homeClubId ? 'right' : 'left';
              soundEngine.playGoalCelebration();
            }
            anim.lastMinute = st.minute;
            anim.beats = st.currentBeats.length > 0 ? st.currentBeats : [];
            anim.beatIndex = 0;
            anim.beatElapsed = 0;
            anim.beatSoundTriggered = false;
            anim.beatImpactTriggered = false;
            if (st.turnKind === 'kickoff' || st.turnKind === 'goalkick' || st.turnKind === 'move') {
              anim.ballTrail = [];
            }
          }

          // Advance beat playback clock
          const intervalSec = getMinuteIntervalMs(speedRef.current) / 1000;
          const totalBeats = Math.max(1, anim.beats.length);
          const beatDur = Math.max(0.09, (intervalSec * 0.94) / totalBeats);

          let activeBeat: MatchBeat | null = null;
          let beatT = 1;

          if (anim.beats.length > 0 && !pausedRef.current && st.phase !== 'fulltime' && st.phase !== 'halftime') {
            anim.beatElapsed += dt;
            if (anim.beatElapsed >= beatDur && anim.beatIndex < anim.beats.length - 1) {
              anim.beatElapsed -= beatDur;
              anim.beatIndex += 1;
              anim.beatSoundTriggered = false;
              anim.beatImpactTriggered = false;
            }
            activeBeat = anim.beats[anim.beatIndex] ?? null;
            beatT = Math.max(0, Math.min(1, anim.beatElapsed / beatDur));

            if (activeBeat) {
              // Start-of-beat audio cues (throttled cleanly at 4x)
              if (!anim.beatSoundTriggered) {
                anim.beatSoundTriggered = true;
                const isShot =
                  activeBeat.turnKind === 'shot' ||
                  activeBeat.action === 'shot' ||
                  activeBeat.action === 'goal' ||
                  activeBeat.action === 'save' ||
                  activeBeat.action === 'woodwork' ||
                  activeBeat.action === 'miss';
                if (isShot) {
                  soundEngine.playBallKick('shot');
                } else if (
                  speedRef.current !== 4 &&
                  (activeBeat.turnKind === 'pass' ||
                    activeBeat.turnKind === 'kickoff' ||
                    activeBeat.turnKind === 'goalkick')
                ) {
                  soundEngine.playBallKick('pass');
                }
              }

              // Impact-of-beat audio & visual cues (goal net ripple, woodwork clang, save gasp, card whistle)
              if (!anim.beatImpactTriggered && beatT >= 0.72) {
                anim.beatImpactTriggered = true;
                if (activeBeat.action === 'goal' && speedRef.current !== 4) {
                  anim.flashAlpha = 1;
                  anim.flashText = 'VÀO!!!';
                  anim.goalNetRipple = 1;
                  anim.goalSide = activeBeat.toX > 50 ? 'right' : 'left';
                  soundEngine.playGoalCelebration();
                } else if (activeBeat.action === 'woodwork') {
                  anim.flashAlpha = 0.72;
                  anim.flashText = 'DỘI KHUNG GỖ!';
                  soundEngine.playWoodwork();
                  soundEngine.playCrowdGasp();
                } else if (activeBeat.action === 'save') {
                  soundEngine.playCrowdGasp();
                } else if (activeBeat.cardShown === 'red') {
                  anim.flashAlpha = 0.75;
                  anim.flashText = 'THẺ ĐỎ!';
                  soundEngine.playWhistle(true);
                } else if (activeBeat.cardShown === 'yellow' && speedRef.current !== 4) {
                  soundEngine.playWhistle(false);
                }
              }
            }
          } else if (anim.beats.length > 0) {
            activeBeat = anim.beats[Math.min(anim.beatIndex, anim.beats.length - 1)] ?? null;
            beatT = 1;
          }

          // --- EXACT DISCRETE TURN INTERPOLATION (ZERO WOBBLE ON FROZEN PLAYERS) ---
          // Players whose prevPos === nextPos remain 100% motionless on screen!
          const moveEased = st.phase === 'pre_match' ? 1 : 1 - Math.pow(1 - beatT, 2.15);
          for (let i = 0; i < 11; i++) {
            const ph = st.prevHomePositions[i] ?? st.homePositions[i];
            const nh = st.homePositions[i];
            anim.homePos[i].x = ph.x + (nh.x - ph.x) * moveEased;
            anim.homePos[i].y = ph.y + (nh.y - ph.y) * moveEased;

            const pa = st.prevAwayPositions[i] ?? st.awayPositions[i];
            const na = st.awayPositions[i];
            anim.awayPos[i].x = pa.x + (na.x - pa.x) * moveEased;
            anim.awayPos[i].y = pa.y + (na.y - pa.y) * moveEased;
          }

          const getPlayerRenderedPos = (clubId: string, slot: number): SmoothEntity => {
            const list = clubId === st.homeClubId ? anim.homePos : anim.awayPos;
            return list[slot] ?? { x: 50, y: 50 };
          };

          const getFootOffset = (clubId: string): { dx: number; dy: number } => ({
            dx: clubId === st.homeClubId ? 1.55 : -1.55,
            dy: 0.75,
          });

          // Determine active ball carrier & exact ball position (locked to feet or in flight)
          let targetBallX = st.ballX;
          let targetBallY = st.ballY;
          let targetBallHeight = 0;
          let isBallInFlight = false;
          let haloClubId: string | null = st.possessionClubId;
          let haloSlot: number | null = st.ballCarrierSlot;

          if (st.phase === 'pre_match' || !activeBeat) {
            const carrierPos = getPlayerRenderedPos(st.possessionClubId, st.ballCarrierSlot);
            const off = getFootOffset(st.possessionClubId);
            targetBallX = st.phase === 'pre_match' ? 50 : carrierPos.x + off.dx;
            targetBallY = st.phase === 'pre_match' ? 50 : carrierPos.y + off.dy;
            anim.ballTrail = [];
          } else if (activeBeat.turnKind === 'move' || activeBeat.ballLockedToCarrier) {
            if (activeBeat.turnKind === 'tackle') {
              const isCleanSteal = activeBeat.id.endsWith('_tackle_win');
              if (isCleanSteal) {
                const victimClubId = activeBeat.clubId === st.homeClubId ? st.awayClubId : st.homeClubId;
                if (beatT < 0.72) {
                  const vOff = getFootOffset(victimClubId);
                  targetBallX = activeBeat.fromX + vOff.dx;
                  targetBallY = activeBeat.fromY + vOff.dy;
                  haloClubId = null;
                  haloSlot = null;
                } else {
                  const tacklerPos = getPlayerRenderedPos(activeBeat.clubId, activeBeat.fromSlot);
                  const tOff = getFootOffset(activeBeat.clubId);
                  targetBallX = tacklerPos.x + tOff.dx;
                  targetBallY = tacklerPos.y + tOff.dy;
                  haloClubId = activeBeat.clubId;
                  haloSlot = activeBeat.fromSlot;
                }
              } else {
                const cPos = getPlayerRenderedPos(activeBeat.clubId, activeBeat.fromSlot);
                const cOff = getFootOffset(activeBeat.clubId);
                targetBallX = cPos.x + cOff.dx;
                targetBallY = cPos.y + cOff.dy;
                haloClubId = activeBeat.clubId;
                haloSlot = activeBeat.fromSlot;
              }
            } else {
              // 'move' turn: ball stays strictly locked at the moving carrier's feet!
              const cPos = getPlayerRenderedPos(activeBeat.clubId, activeBeat.fromSlot);
              const cOff = getFootOffset(activeBeat.clubId);
              targetBallX = cPos.x + cOff.dx;
              targetBallY = cPos.y + cOff.dy;
              haloClubId = activeBeat.clubId;
              haloSlot = activeBeat.fromSlot;
            }
          } else {
            // In-flight ball: 'pass' | 'kickoff' | 'goalkick' | 'shot'
            isBallInFlight = true;
            const flightEased = 1 - Math.pow(1 - beatT, 1.85);
            const fromOff =
              activeBeat.turnKind === 'kickoff' ? { dx: 0, dy: 0 } : getFootOffset(activeBeat.clubId);
            const endClubId = activeBeat.interceptedByClubId ?? activeBeat.clubId;
            const hasEndPlayer =
              activeBeat.turnKind !== 'shot' || activeBeat.action === 'save';
            const toOff = hasEndPlayer ? getFootOffset(endClubId) : { dx: 0, dy: 0 };

            const startX = activeBeat.fromX + fromOff.dx;
            const startY = activeBeat.fromY + fromOff.dy;
            const endX = activeBeat.toX + toOff.dx;
            const endY = activeBeat.toY + toOff.dy;

            targetBallX = startX + (endX - startX) * flightEased;
            targetBallY = startY + (endY - startY) * flightEased;

            if (activeBeat.lofted) {
              const peakPx = activeBeat.turnKind === 'goalkick' ? 15 : 11;
              targetBallHeight = Math.sin(beatT * Math.PI) * peakPx;
            }

            if (beatT < 0.82) {
              haloClubId = activeBeat.clubId;
              haloSlot = activeBeat.fromSlot;
            } else if (activeBeat.interceptedByClubId && activeBeat.interceptedBySlot !== undefined) {
              haloClubId = activeBeat.interceptedByClubId;
              haloSlot = activeBeat.interceptedBySlot;
            } else if (activeBeat.toSlot !== undefined) {
              haloClubId = activeBeat.clubId;
              haloSlot = activeBeat.toSlot;
            } else {
              haloClubId = null;
              haloSlot = null;
            }
          }

          // Snap directly when locked to carrier's feet so zero lag occurs; smooth fast trail when in flight
          if (isBallInFlight) {
            anim.ball.x = targetBallX;
            anim.ball.y = targetBallY;
            anim.ballHeight = targetBallHeight;
            anim.ballTrail.push({ x: anim.ball.x, y: anim.ball.y, h: anim.ballHeight });
            if (anim.ballTrail.length > 12) anim.ballTrail.shift();
          } else {
            anim.ball.x = targetBallX;
            anim.ball.y = targetBallY;
            anim.ballHeight = 0;
            if (anim.ballTrail.length > 0) anim.ballTrail.shift();
          }

          if (anim.flashAlpha > 0) {
            anim.flashAlpha = Math.max(0, anim.flashAlpha - dt * 1.25);
          }
          if (anim.goalNetRipple > 0) {
            anim.goalNetRipple = Math.max(0, anim.goalNetRipple - dt * 0.9);
          }

          // --- 1. PITCH TURF STRIPES & STADIUM FLOODLIGHT AMBIENCE ---
          const pad = 18;
          const pw = w - pad * 2;
          const ph = h - pad * 2;
          const toPxX = (pct: number) => pad + (pct / 100) * pw;
          const toPxY = (pct: number) => pad + (pct / 100) * ph;

          ctx.fillStyle = '#0B2417';
          ctx.fillRect(0, 0, w, h);

          const stripeCount = 12;
          const stripeW = pw / stripeCount;
          for (let i = 0; i < stripeCount; i++) {
            ctx.fillStyle = i % 2 === 0 ? '#134E2E' : '#175B36';
            ctx.fillRect(pad + i * stripeW, pad, stripeW + 0.5, ph);
          }

          const glow = ctx.createRadialGradient(w / 2, h / 2, ph * 0.25, w / 2, h / 2, w * 0.72);
          glow.addColorStop(0, 'rgba(255, 255, 255, 0.04)');
          glow.addColorStop(1, 'rgba(0, 0, 0, 0.26)');
          ctx.fillStyle = glow;
          ctx.fillRect(pad, pad, pw, ph);

          // --- 2. AUTHENTIC PITCH MARKINGS ---
          ctx.strokeStyle = 'rgba(241, 245, 249, 0.5)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(pad, pad, pw, ph);

          ctx.beginPath();
          ctx.moveTo(pad + pw / 2, pad);
          ctx.lineTo(pad + pw / 2, pad + ph);
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(pad + pw / 2, pad + ph / 2, ph * 0.155, 0, Math.PI * 2);
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(pad + pw / 2, pad + ph / 2, 2.6, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(241, 245, 249, 0.7)';
          ctx.fill();

          const boxW = pw * 0.155;
          const boxH = ph * 0.54;
          const sixW = pw * 0.055;
          const sixH = ph * 0.26;
          const penSpotOffset = pw * 0.11;
          const dArcRadius = ph * 0.145;

          ctx.strokeRect(pad, pad + (ph - boxH) / 2, boxW, boxH);
          ctx.strokeRect(pad, pad + (ph - sixH) / 2, sixW, sixH);
          ctx.strokeRect(pad + pw - boxW, pad + (ph - boxH) / 2, boxW, boxH);
          ctx.strokeRect(pad + pw - sixW, pad + (ph - sixH) / 2, sixW, sixH);

          ctx.beginPath();
          ctx.arc(pad + penSpotOffset, pad + ph / 2, 2.2, 0, Math.PI * 2);
          ctx.arc(pad + pw - penSpotOffset, pad + ph / 2, 2.2, 0, Math.PI * 2);
          ctx.fill();

          const dAngle = Math.acos((boxW - penSpotOffset) / dArcRadius);
          if (!Number.isNaN(dAngle)) {
            ctx.beginPath();
            ctx.arc(pad + penSpotOffset, pad + ph / 2, dArcRadius, -dAngle, dAngle);
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(pad + pw - penSpotOffset, pad + ph / 2, dArcRadius, Math.PI - dAngle, Math.PI + dAngle);
            ctx.stroke();
          }

          const cornerR = 8;
          ctx.beginPath();
          ctx.arc(pad, pad, cornerR, 0, Math.PI / 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(pad + pw, pad, cornerR, Math.PI / 2, Math.PI);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(pad, pad + ph, cornerR, -Math.PI / 2, 0);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(pad + pw, pad + ph, cornerR, Math.PI, Math.PI * 1.5);
          ctx.stroke();

          // Animated Goal Nets (left & right)
          const goalTop = pad + ph * 0.405;
          const goalH = ph * 0.19;
          const drawGoalNet = (side: 'left' | 'right') => {
            const isRippling = anim.goalSide === side && anim.goalNetRipple > 0.02;
            const rippleOffset = isRippling
              ? Math.sin(now * 0.04) * 3.5 * anim.goalNetRipple
              : 0;
            const depth = 9 + Math.abs(rippleOffset);
            const gx = side === 'left' ? pad - depth : pad + pw;

            ctx.fillStyle = isRippling ? 'rgba(52, 211, 153, 0.25)' : 'rgba(255, 255, 255, 0.14)';
            ctx.fillRect(gx, goalTop, depth, goalH);

            ctx.strokeStyle = 'rgba(241, 245, 249, 0.45)';
            ctx.lineWidth = 1;
            ctx.strokeRect(gx, goalTop, depth, goalH);

            ctx.strokeStyle = 'rgba(241, 245, 249, 0.22)';
            for (let m = 1; m < 6; m++) {
              const my = goalTop + (goalH * m) / 6;
              ctx.beginPath();
              ctx.moveTo(gx, my);
              ctx.lineTo(gx + depth, my + rippleOffset * 0.4);
              ctx.stroke();
            }
          };
          drawGoalNet('left');
          drawGoalNet('right');

          // --- 3. DISCRETE TURN VECTOR INDICATORS (PASS / SHOT / TACKLE LUNGE) ---
          if (activeBeat && st.phase !== 'pre_match') {
            if (
              activeBeat.turnKind === 'pass' ||
              activeBeat.turnKind === 'kickoff' ||
              activeBeat.turnKind === 'goalkick'
            ) {
              const isIntercepted = activeBeat.interceptedBySlot !== undefined;
              ctx.save();
              ctx.setLineDash([4, 4]);
              ctx.beginPath();
              ctx.moveTo(toPxX(activeBeat.fromX), toPxY(activeBeat.fromY));
              ctx.lineTo(toPxX(activeBeat.toX), toPxY(activeBeat.toY));
              ctx.strokeStyle = isIntercepted
                ? 'rgba(244, 63, 94, 0.62)'
                : activeBeat.action === 'through_ball'
                ? 'rgba(251, 191, 36, 0.48)'
                : 'rgba(248, 250, 252, 0.34)';
              ctx.lineWidth = isIntercepted ? 1.8 : 1.5;
              ctx.stroke();
              ctx.restore();
            } else if (activeBeat.turnKind === 'shot') {
              ctx.save();
              ctx.setLineDash([5, 3]);
              ctx.beginPath();
              ctx.moveTo(toPxX(activeBeat.fromX), toPxY(activeBeat.fromY));
              ctx.lineTo(toPxX(activeBeat.toX), toPxY(activeBeat.toY));
              ctx.strokeStyle =
                activeBeat.action === 'goal'
                  ? 'rgba(52, 211, 153, 0.72)'
                  : activeBeat.action === 'save'
                  ? 'rgba(56, 189, 248, 0.62)'
                  : 'rgba(251, 191, 36, 0.58)';
              ctx.lineWidth = 2;
              ctx.stroke();
              ctx.restore();
            } else if (
              activeBeat.turnKind === 'tackle' &&
              activeBeat.movingActor &&
              typeof activeBeat.movingActor === 'object'
            ) {
              const actor = activeBeat.movingActor;
              const prevList = actor.clubId === st.homeClubId ? st.prevHomePositions : st.prevAwayPositions;
              const curList = actor.clubId === st.homeClubId ? anim.homePos : anim.awayPos;
              const p0 = prevList[actor.slot];
              const p1 = curList[actor.slot];
              if (p0 && p1) {
                ctx.save();
                ctx.setLineDash([3, 3]);
                ctx.beginPath();
                ctx.moveTo(toPxX(p0.x), toPxY(p0.y));
                ctx.lineTo(toPxX(p1.x), toPxY(p1.y));
                ctx.strokeStyle = activeBeat.cardShown
                  ? 'rgba(244, 63, 94, 0.85)'
                  : 'rgba(251, 191, 36, 0.72)';
                ctx.lineWidth = 2;
                ctx.stroke();
                ctx.restore();
              }
            }
          }

          // --- 4. DRAW PLAYERS + CARRIER HALO, MOVING ACTOR RING, CARD ICON & SURNAMES ---
          const activeLabelQueue: { px: number; py: number; text: string; highlight: boolean }[] = [];
          const cardQueue: { px: number; py: number; card: 'yellow' | 'red' }[] = [];

          const movingSingle =
            activeBeat?.movingActor && typeof activeBeat.movingActor === 'object'
              ? activeBeat.movingActor
              : null;

          const drawTeam = (
            clubId: string,
            positions: SmoothEntity[],
            states: LiveMatchState['homePlayers'],
            kit: KitColors
          ) => {
            const activeBySlot = new Map<number, LiveMatchState['homePlayers'][number]>();
            for (const s of states) {
              if (!s.subbedOff) activeBySlot.set(s.slotIndex, s);
            }

            const isBeatTeam = activeBeat?.clubId === clubId;

            for (let i = 0; i < 11; i++) {
              const pState = activeBySlot.get(i);
              const isCardedActor =
                Boolean(activeBeat?.cardShown) &&
                movingSingle?.clubId === clubId &&
                movingSingle.slot === i;
              // Keep a red-carded tackler visible on the exact turn they get sent off so the user sees the red card!
              if (pState?.redCard && !isCardedActor) continue;

              const px = toPxX(positions[i].x);
              const py = toPxY(positions[i].y);
              const radius = Math.max(8, Math.min(11.5, w * 0.014));
              const isCarrier = haloClubId === clubId && haloSlot === i;
              const isReceiver =
                (isBeatTeam && activeBeat?.toSlot === i && activeBeat.toSlot !== activeBeat.fromSlot) ||
                (activeBeat?.interceptedByClubId === clubId && activeBeat.interceptedBySlot === i);
              const isSoloMover = movingSingle?.clubId === clubId && movingSingle.slot === i;

              // Possession carrier crisp golden halo ring
              if (isCarrier) {
                ctx.beginPath();
                ctx.arc(px, py, radius + 5.2, 0, Math.PI * 2);
                ctx.strokeStyle = 'rgba(250, 204, 21, 0.88)';
                ctx.lineWidth = 2;
                ctx.stroke();
              }

              // Solo moving actor highlight ring (tackler lunging or GK rushing out to save!)
              if (isSoloMover) {
                ctx.beginPath();
                ctx.arc(px, py, radius + 6.4, 0, Math.PI * 2);
                ctx.strokeStyle = activeBeat?.cardShown
                  ? 'rgba(244, 63, 94, 0.92)'
                  : activeBeat?.turnKind === 'shot'
                  ? 'rgba(56, 189, 248, 0.9)'
                  : 'rgba(251, 191, 36, 0.9)';
                ctx.lineWidth = 2;
                ctx.stroke();
              }

              // Drop shadow
              ctx.beginPath();
              ctx.arc(px, py + 2.4, radius, 0, Math.PI * 2);
              ctx.fillStyle = 'rgba(0,0,0,0.44)';
              ctx.fill();

              // Player disc
              ctx.beginPath();
              ctx.arc(px, py, radius, 0, Math.PI * 2);
              ctx.fillStyle = i === 0 ? '#1E293B' : kit.fill;
              ctx.fill();
              ctx.lineWidth = 1.9;
              ctx.strokeStyle = i === 0 ? '#FBBF24' : kit.outline;
              ctx.stroke();

              // Stamina ring arc
              if (pState) {
                const stamPct = Math.max(0, Math.min(1, pState.stamina / 100));
                ctx.beginPath();
                ctx.arc(px, py, radius + 2.6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * stamPct);
                ctx.strokeStyle =
                  stamPct > 0.65 ? '#34D399' : stamPct > 0.4 ? '#FBBF24' : '#F43F5E';
                ctx.lineWidth = 1.5;
                ctx.stroke();
              }

              // Jersey number
              ctx.fillStyle = i === 0 ? '#FFFFFF' : kit.text;
              ctx.font = `700 ${Math.round(radius * 0.92)}px "JetBrains Mono", monospace`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(String(i + 1), px, py + 0.5);

              // Queue floating card icon if this tackler committed a carded foul
              if (isCardedActor && activeBeat?.cardShown && beatT >= 0.52) {
                cardQueue.push({ px: px + radius * 0.85, py: py - radius - 8, card: activeBeat.cardShown });
              }

              // Queue floating nameplate ONLY for active ball carrier, receiver, or solo mover (zero clutter)
              if (isCarrier || isReceiver || isSoloMover) {
                const pObj = pState ? playersMap.get(pState.playerId) : undefined;
                const shortName = getShortPlayerName(pObj?.name);
                if (shortName) {
                  activeLabelQueue.push({
                    px,
                    py: py + radius + 11,
                    text: shortName,
                    highlight: isCarrier,
                  });
                }
              }
            }
          };

          drawTeam(st.homeClubId, anim.homePos, st.homePlayers, kits.home);
          drawTeam(st.awayClubId, anim.awayPos, st.awayPlayers, kits.away);

          // Render yellow / red referee cards above fouling tackler
          for (const c of cardQueue) {
            ctx.save();
            ctx.translate(c.px, c.py);
            ctx.rotate(-0.14);
            ctx.fillStyle = c.card === 'red' ? '#EF4444' : '#FACC15';
            ctx.strokeStyle = '#0F172A';
            ctx.lineWidth = 1.4;
            ctx.fillRect(-5, -7, 10, 14);
            ctx.strokeRect(-5, -7, 10, 14);
            ctx.restore();
          }

          // Render active player surname tags
          for (const lbl of activeLabelQueue) {
            ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
            const textW = ctx.measureText(lbl.text).width;
            const tagW = textW + 10;
            const tagH = 15;
            const tx = Math.max(pad + 2, Math.min(w - pad - tagW - 2, lbl.px - tagW / 2));
            const ty = Math.max(pad + 2, Math.min(h - pad - tagH - 2, lbl.py - tagH / 2));

            ctx.fillStyle = lbl.highlight ? 'rgba(11, 17, 23, 0.88)' : 'rgba(11, 17, 23, 0.68)';
            ctx.fillRect(tx, ty, tagW, tagH);
            if (lbl.highlight) {
              ctx.strokeStyle = 'rgba(250, 204, 21, 0.6)';
              ctx.lineWidth = 0.8;
              ctx.strokeRect(tx, ty, tagW, tagH);
            }
            ctx.fillStyle = lbl.highlight ? '#FEF08A' : '#E2E8F0';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(lbl.text, tx + tagW / 2, ty + tagH / 2 + 0.5);
          }

          // --- 5. BALL MOTION TRAIL + 3D LOFTED BALL & GROUND SHADOW ---
          if (anim.ballTrail.length > 1) {
            for (let i = 1; i < anim.ballTrail.length; i++) {
              const p0 = anim.ballTrail[i - 1];
              const p1 = anim.ballTrail[i];
              ctx.beginPath();
              ctx.moveTo(toPxX(p0.x), toPxY(p0.y) - p0.h);
              ctx.lineTo(toPxX(p1.x), toPxY(p1.y) - p1.h);
              ctx.strokeStyle = `rgba(255, 255, 255, ${(i / anim.ballTrail.length) * 0.45})`;
              ctx.lineWidth = 2.1;
              ctx.stroke();
            }
          }

          const bx = toPxX(anim.ball.x);
          const by = toPxY(anim.ball.y);
          const bh = anim.ballHeight;
          const shadowScale = Math.max(0.55, 1 - bh / 34);

          ctx.beginPath();
          ctx.ellipse(bx, by + 3, 5.2 * shadowScale, 3.2 * shadowScale, 0, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(0, 0, 0, ${0.46 * shadowScale})`;
          ctx.fill();

          const ballR = 5.0 + bh * 0.11;
          ctx.beginPath();
          ctx.arc(bx, by - bh, ballR, 0, Math.PI * 2);
          ctx.fillStyle = '#FFFFFF';
          ctx.fill();
          ctx.lineWidth = 1.2;
          ctx.strokeStyle = '#0F172A';
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(bx, by - bh, ballR * 0.34, 0, Math.PI * 2);
          ctx.fillStyle = '#1E293B';
          ctx.fill();

          // --- 6. GOAL / WOODWORK / RED CARD BROADCAST FLASH OVERLAY ---
          if (anim.flashAlpha > 0.01) {
            const isRedFlash = anim.flashText === 'THẺ ĐỎ!';
            const isWoodworkFlash = anim.flashText === 'DỘI KHUNG GỖ!';
            ctx.fillStyle = isRedFlash
              ? `rgba(239, 68, 68, ${anim.flashAlpha * 0.22})`
              : isWoodworkFlash
              ? `rgba(245, 158, 11, ${anim.flashAlpha * 0.16})`
              : `rgba(16, 185, 129, ${anim.flashAlpha * 0.24})`;
            ctx.fillRect(0, 0, w, h);
            ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(1, anim.flashAlpha * 1.4)})`;
            ctx.font = '800 38px "Barlow Condensed", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(anim.flashText, w / 2, h / 2);
          }

          ctx.restore();
        }
      }

      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [kits, playersMap]);

  const handleKickoffOrResume = () => {
    if (matchState.phase === 'pre_match') {
      soundEngine.playWhistle(false);
      setMatchState((prev) => ({
        ...prev,
        phase: 'first_half',
        lastHighlightText: `Hiệp 1 bắt đầu! ${homeClub.name} giao bóng tấn công từ trái sang phải.`,
      }));
      setPaused(false);
    } else if (matchState.phase === 'halftime') {
      soundEngine.playWhistle(false);
      setMatchState((prev) => ({
        ...prev,
        phase: 'second_half',
        lastHighlightText: 'Hiệp 2 chính thức bắt đầu!',
      }));
      setPaused(false);
    } else if (matchState.phase !== 'fulltime') {
      setPaused((p) => !p);
    }
  };

  const handleInstantSimRemainder = () => {
    setPaused(true);
    setMatchState((prev) => {
      let cur = prev.phase === 'pre_match' ? { ...prev, phase: 'first_half' as const } : prev;
      while (cur.phase !== 'fulltime') {
        if (cur.phase === 'halftime') {
          cur = { ...cur, phase: 'second_half' };
        }
        cur = simulateMinuteStep(cur, clubsMap, playersMap, rngRef.current, userClubId);
      }
      soundEngine.playWhistle(true);
      return cur;
    });
  };

  const userTactics = userIsHome ? matchState.homeTactics : matchState.awayTactics;
  const userLivePlayers = (userIsHome ? matchState.homePlayers : matchState.awayPlayers).filter(
    (p) => !p.subbedOff && !p.redCard && !p.injured
  );
  const userSubsUsed = userIsHome ? matchState.homeSubsUsed : matchState.awaySubsUsed;
  const userBenchPlayers = userTactics.bench
    .map((id) => playersMap.get(id))
    .filter((p): p is Player => Boolean(p && !isPlayerInjured(p)));

  const matchInjuries = useMemo(() => {
    const userSide = (userIsHome ? matchState.homePlayers : matchState.awayPlayers)
      .filter((lp) => lp.injured)
      .map((lp) => ({
        isUserClub: true,
        clubName: userIsHome ? homeClub.name : awayClub.name,
        player: playersMap.get(lp.playerId),
        stamina: Math.round(lp.stamina),
        injuryType: lp.injuryType ?? 'Chấn thương cơ',
        injuryRounds: lp.injuryRounds ?? 1,
      }));
    const oppSide = (userIsHome ? matchState.awayPlayers : matchState.homePlayers)
      .filter((lp) => lp.injured)
      .map((lp) => ({
        isUserClub: false,
        clubName: userIsHome ? awayClub.name : homeClub.name,
        player: playersMap.get(lp.playerId),
        stamina: Math.round(lp.stamina),
        injuryType: lp.injuryType ?? 'Chấn thương cơ',
        injuryRounds: lp.injuryRounds ?? 1,
      }));
    return { userSide, oppSide, all: [...userSide, ...oppSide] };
  }, [matchState.homePlayers, matchState.awayPlayers, userIsHome, homeClub.name, awayClub.name, playersMap]);

  const updateUserLiveTactic = (
    patch: Partial<{
      mentality: Mentality;
      pressing: PressingIntensity;
      tempo: TempoStyle;
      passing: PassingStyle;
    }>,
    note: string
  ) => {
    setMatchState((prev) => {
      const nextTactics = userIsHome
        ? { ...prev.homeTactics, ...patch }
        : { ...prev.awayTactics, ...patch };
      return {
        ...prev,
        homeTactics: userIsHome ? nextTactics : prev.homeTactics,
        awayTactics: userIsHome ? prev.awayTactics : nextTactics,
        events: [
          ...prev.events,
          {
            minute: prev.minute,
            type: 'tactic',
            clubId: userClubId,
            text: `Điều chỉnh chiến thuật: ${note}`,
          },
        ],
      };
    });
  };

  const handleMakeSubstitution = () => {
    if (!selectedOutId || !selectedInId || userSubsUsed >= 5) return;
    setMatchState((prev) =>
      performLiveSubstitution(prev, userClubId, selectedOutId, selectedInId, playersMap)
    );
    setSelectedOutId('');
    setSelectedInId('');
  };

  const toggleMute = () => {
    soundEngine.muted = !muted;
    setMuted(!muted);
  };

  const motm = useMemo(() => {
    const all = [...matchState.homePlayers, ...matchState.awayPlayers];
    all.sort((a, b) => b.rating - a.rating);
    const best = all[0];
    return best ? { state: best, player: playersMap.get(best.playerId) } : null;
  }, [matchState.homePlayers, matchState.awayPlayers, playersMap]);

  // Convert momentum (-100..+100) into 0..100 visual pressure split
  const homeMomentumPct = Math.max(12, Math.min(88, Math.round(50 + matchState.momentum * 0.38)));

  return (
    <div className="space-y-4">
      {/* Broadcast Scoreboard HUD */}
      <div className="bg-[#121A23] border border-[#223040] rounded-lg px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-[160px]">
          <ClubCrest club={homeClub} size={42} />
          <div>
            <div className="font-semibold text-sm text-white">{homeClub.name}</div>
            <div className="text-[11px] text-slate-400">
              <span className="font-mono-num">{matchState.homeTactics.formation}</span> · Sân nhà
            </div>
          </div>
        </div>

        {/* Center Live Score & Match Clock */}
        <div className="flex flex-col items-center">
          <div className="flex items-center gap-4 font-display font-bold font-mono-num">
            <span className="text-4xl text-white">{matchState.homeGoals}</span>
            <span className="text-2xl text-slate-500">-</span>
            <span className="text-4xl text-white">{matchState.awayGoals}</span>
          </div>
          <div className="text-xs font-mono-num text-emerald-400 font-semibold mt-0.5">
            {matchState.phase === 'pre_match'
              ? 'CHUẨN BỊ GIAO BÓNG'
              : matchState.phase === 'halftime'
              ? 'NGHỈ GIỮA HIỆP (45\')'
              : matchState.phase === 'fulltime'
              ? 'HẾT GIỜ (90\')'
              : `PHÚT ${matchState.minute}'`}
          </div>
        </div>

        <div className="flex items-center gap-3 min-w-[160px] justify-end text-right">
          <div>
            <div className="font-semibold text-sm text-white">{awayClub.name}</div>
            <div className="text-[11px] text-slate-400">
              <span className="font-mono-num">{matchState.awayTactics.formation}</span> · Sân khách
            </div>
          </div>
          <ClubCrest club={awayClub} size={42} />
        </div>
      </div>

      {/* Main 12-Col Match Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left 8 Cols: 2D Canvas Pitch + Controls + Live Tactics */}
        <div className="xl:col-span-8 space-y-4">
          {/* Pitch Canvas Container */}
          <div className="bg-[#121A23] border border-[#223040] rounded-lg p-3 space-y-2.5">
            {/* Compact Kit Legend + Live Momentum Pressure Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-300 px-1">
              <div className="flex items-center gap-2">
                <span
                  className="inline-block w-3 h-3 rounded-full border"
                  style={{ backgroundColor: kits.home.fill, borderColor: kits.home.outline }}
                  aria-hidden="true"
                />
                <span className="font-medium">{homeClub.shortName} (Tấn công →)</span>
              </div>

              {/* Minimal Thế Trận (Momentum) indicator */}
              <div className="flex items-center gap-2 min-w-[160px] max-w-[230px] flex-1">
                <span className="text-[10px] text-slate-400 shrink-0">Thế trận</span>
                <div className="h-1.5 flex-1 rounded-full bg-[#1C2836] overflow-hidden flex">
                  <div
                    className="h-full transition-all duration-300"
                    style={{
                      width: `${homeMomentumPct}%`,
                      backgroundColor: kits.home.fill,
                    }}
                  />
                  <div
                    className="h-full flex-1 transition-all duration-300"
                    style={{
                      backgroundColor: kits.away.fill === '#F8FAFC' ? '#94A3B8' : kits.away.fill,
                    }}
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="font-medium">(← Tấn công) {awayClub.shortName}</span>
                <span
                  className="inline-block w-3 h-3 rounded-full border"
                  style={{ backgroundColor: kits.away.fill, borderColor: kits.away.outline }}
                  aria-hidden="true"
                />
              </div>
            </div>

            <div className="relative w-full aspect-[16/9] rounded-md overflow-hidden border border-[#1E3B2B]">
              <canvas
                ref={canvasRef}
                data-testid="live-match-canvas"
                className="w-full h-full block"
              />
            </div>

            {/* Latest highlight strip with discrete turn-kind prefix */}
            <div className="px-3 py-2 rounded bg-[#0B1117] border border-[#1E2B3A] text-xs text-slate-200 flex items-center gap-2 min-w-0">
              <span
                className={`font-display font-bold tracking-wide text-[11px] shrink-0 ${
                  TURN_KIND_META[matchState.turnKind].colorClass
                }`}
              >
                {TURN_KIND_META[matchState.turnKind].label}
              </span>
              <span className="text-slate-600 shrink-0">·</span>
              <span className="truncate">{matchState.lastHighlightText}</span>
            </div>

            {/* Match Playback Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {matchState.phase !== 'fulltime' ? (
                  <button
                    type="button"
                    onClick={handleKickoffOrResume}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                    <span>
                      {matchState.phase === 'pre_match'
                        ? 'Bắt đầu trận đấu'
                        : matchState.phase === 'halftime'
                        ? 'Bắt đầu Hiệp 2'
                        : paused
                        ? 'Tiếp tục'
                        : 'Tạm dừng'}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onFinishMatch(matchState)}
                    className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Lưu Kết Quả & Sang Vòng Tiếp Theo
                  </button>
                )}

                {matchState.phase !== 'fulltime' && (
                  <button
                    type="button"
                    onClick={handleInstantSimRemainder}
                    className="px-3.5 py-2 rounded-lg bg-[#1A2533] hover:bg-[#243447] text-slate-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <FastForward className="w-3.5 h-3.5 text-amber-400" />
                    <span>Mô phỏng nhanh hết trận</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 p-0.5 bg-[#0B1117] border border-[#1E2B3A] rounded-md">
                  {([1, 2, 4] as const).map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => setSpeed(sp)}
                      className={`px-2.5 py-1 rounded text-xs font-mono-num font-semibold cursor-pointer ${
                        speed === sp
                          ? 'bg-[#223447] text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {sp}x
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={muted ? 'Bật âm thanh trận đấu' : 'Tắt âm thanh trận đấu'}
                  className="p-2 rounded-md bg-[#0B1117] border border-[#1E2B3A] text-slate-300 hover:text-white cursor-pointer"
                >
                  {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>

                {matchState.phase === 'pre_match' && (
                  <button
                    type="button"
                    onClick={onBackToHub}
                    className="px-3 py-2 rounded-md bg-[#1A2533] hover:bg-[#243447] text-xs text-slate-300 cursor-pointer"
                  >
                    Quay lại
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Live Touchline Tactical Tweaks & Substitutions */}
          {matchState.phase !== 'fulltime' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Live Shout / Tactic Adjust */}
              <div className="bg-[#121A23] border border-[#223040] rounded-lg p-4 space-y-3">
                <h3 className="text-sm font-semibold text-white">
                  Chỉ Đạo Trực Tiếp Ngoài Đường Biên
                </h3>
                <div className="space-y-2.5 text-xs">
                  <div>
                    <div className="text-slate-400 mb-1">Tâm thế</div>
                    <div className="grid grid-cols-5 gap-1">
                      {(
                        [
                          ['very_defensive', 'Tử thủ'],
                          ['counter', 'Phản công'],
                          ['balanced', 'Cân bằng'],
                          ['control', 'Kiểm soát'],
                          ['all_out_attack', 'Tổng lực'],
                        ] as const
                      ).map(([val, lbl]) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() =>
                            updateUserLiveTactic(
                              { mentality: val },
                              `Chuyển tâm thế sang ${MENTALITY_LABELS[val].label}`
                            )
                          }
                          className={`py-1.5 px-1 rounded text-[11px] font-medium cursor-pointer truncate ${
                            userTactics.mentality === val
                              ? 'bg-emerald-600 text-white'
                              : 'bg-[#0B1117] text-slate-400 hover:text-white'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <div className="text-slate-400 mb-1">Pressing</div>
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            ['low', 'Thấp'],
                            ['medium', 'Vừa'],
                            ['gegenpress', 'Cao'],
                          ] as const
                        ).map(([val, lbl]) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() =>
                              updateUserLiveTactic({ pressing: val }, `Pressing: ${lbl}`)
                            }
                            className={`py-1 rounded text-[11px] cursor-pointer ${
                              userTactics.pressing === val
                                ? 'bg-emerald-600 text-white'
                                : 'bg-[#0B1117] text-slate-400 hover:text-white'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400 mb-1">Nhịp độ</div>
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            ['slow', 'Chậm'],
                            ['normal', 'Vừa'],
                            ['high', 'Nhanh'],
                          ] as const
                        ).map(([val, lbl]) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() =>
                              updateUserLiveTactic({ tempo: val }, `Nhịp độ: ${lbl}`)
                            }
                            className={`py-1 rounded text-[11px] cursor-pointer ${
                              userTactics.tempo === val
                                ? 'bg-emerald-600 text-white'
                                : 'bg-[#0B1117] text-slate-400 hover:text-white'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Live Substitutions */}
              <div className="bg-[#121A23] border border-[#223040] rounded-lg p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white">Thay Người Trực Tiếp</h3>
                  <span className="text-xs font-mono-num text-slate-400">
                    Đã dùng {userSubsUsed} / 5
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <select
                    value={selectedOutId}
                    onChange={(e) => setSelectedOutId(e.target.value)}
                    aria-label="Chọn cầu thủ rời sân"
                    className="bg-[#0B1117] border border-[#263649] rounded-md px-2.5 py-2 text-slate-200 cursor-pointer"
                  >
                    <option value="">-- Ra sân --</option>
                    {userLivePlayers
                      .slice()
                      .sort((a, b) => a.stamina - b.stamina)
                      .map((lp) => {
                        const p = playersMap.get(lp.playerId);
                        if (!p) return null;
                        const riskTag = lp.stamina < 55 ? ' · Nguy cơ CT!' : '';
                        return (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.position} · TL {Math.round(lp.stamina)}%{riskTag})
                          </option>
                        );
                      })}
                  </select>

                  <select
                    value={selectedInId}
                    onChange={(e) => setSelectedInId(e.target.value)}
                    aria-label="Chọn cầu thủ dự bị vào sân"
                    className="bg-[#0B1117] border border-[#263649] rounded-md px-2.5 py-2 text-slate-200 cursor-pointer"
                  >
                    <option value="">-- Vào sân --</option>
                    {userBenchPlayers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.position} · OVR {p.ovr})
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  disabled={!selectedOutId || !selectedInId || userSubsUsed >= 5}
                  onClick={handleMakeSubstitution}
                  className="w-full py-2 rounded-md bg-[#1D2D3E] hover:bg-[#263B52] disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Thực Hiện Thay Người</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right 4 Cols: Match Stats + Commentary Feed */}
        <div className="xl:col-span-4 space-y-4">
          {/* Live Match Statistics */}
          <div className="bg-[#121A23] border border-[#223040] rounded-lg p-4 space-y-3">
            <h3 className="text-sm font-semibold text-white">Thống Kê Trận Đấu</h3>
            <div className="space-y-2.5 text-xs">
              <StatCompareRow
                label="Kiểm soát bóng"
                homeVal={`${matchState.stats.homePossession}%`}
                awayVal={`${matchState.stats.awayPossession}%`}
                homePct={matchState.stats.homePossession}
              />
              <StatCompareRow
                label="Bàn thắng kỳ vọng (xG)"
                homeVal={matchState.stats.homeXg.toFixed(2)}
                awayVal={matchState.stats.awayXg.toFixed(2)}
                homePct={
                  matchState.stats.homeXg + matchState.stats.awayXg > 0
                    ? (matchState.stats.homeXg / (matchState.stats.homeXg + matchState.stats.awayXg)) * 100
                    : 50
                }
              />
              <StatCompareRow
                label="Cú sút (Trúng đích)"
                homeVal={`${matchState.stats.homeShots} (${matchState.stats.homeShotsOnTarget})`}
                awayVal={`${matchState.stats.awayShots} (${matchState.stats.awayShotsOnTarget})`}
                homePct={
                  matchState.stats.homeShots + matchState.stats.awayShots > 0
                    ? (matchState.stats.homeShots / (matchState.stats.homeShots + matchState.stats.awayShots)) * 100
                    : 50
                }
              />
              <StatCompareRow
                label="Chuyền chính xác"
                homeVal={`${matchState.stats.homePassAcc}%`}
                awayVal={`${matchState.stats.awayPassAcc}%`}
                homePct={
                  (matchState.stats.homePassAcc / (matchState.stats.homePassAcc + matchState.stats.awayPassAcc)) * 100
                }
              />
              <StatCompareRow
                label="Phạt góc"
                homeVal={String(matchState.stats.homeCorners)}
                awayVal={String(matchState.stats.awayCorners)}
                homePct={
                  matchState.stats.homeCorners + matchState.stats.awayCorners > 0
                    ? (matchState.stats.homeCorners / (matchState.stats.homeCorners + matchState.stats.awayCorners)) * 100
                    : 50
                }
              />
              <StatCompareRow
                label="Tắc bóng thành công"
                homeVal={String(matchState.stats.homeTackles)}
                awayVal={String(matchState.stats.awayTackles)}
                homePct={
                  matchState.stats.homeTackles + matchState.stats.awayTackles > 0
                    ? (matchState.stats.homeTackles / (matchState.stats.homeTackles + matchState.stats.awayTackles)) * 100
                    : 50
                }
              />
            </div>
          </div>

          {/* Live Commentary Log */}
          <div className="bg-[#121A23] border border-[#223040] rounded-lg p-4 space-y-2.5">
            <h3 className="text-sm font-semibold text-white">Diễn Biến Chính</h3>
            <div className="max-h-[340px] overflow-y-auto space-y-2 pr-1">
              {[...matchState.events].reverse().map((ev, idx) => (
                <div
                  key={`${ev.minute}-${idx}`}
                  className={`p-2 rounded text-xs flex items-start gap-2 ${
                    ev.type === 'goal'
                      ? 'bg-emerald-950/55 border border-emerald-500/45 text-emerald-100'
                      : ev.type === 'penalty' || ev.type === 'woodwork'
                      ? 'bg-amber-950/45 border border-amber-400/45 text-amber-100'
                      : ev.type === 'injury'
                      ? 'bg-rose-950/65 border border-rose-500/55 text-rose-100'
                      : ev.type === 'red'
                      ? 'bg-rose-950/50 border border-rose-500/40 text-rose-100'
                      : ev.type === 'yellow'
                      ? 'bg-amber-950/30 border border-amber-500/25 text-amber-100'
                      : ev.type === 'sub' || ev.type === 'tactic'
                      ? 'bg-sky-950/35 border border-sky-500/30 text-sky-100'
                      : 'bg-[#0D141C] text-slate-300'
                  }`}
                >
                  <span className="font-mono-num font-bold text-slate-400 shrink-0 w-7">
                    {ev.minute}&apos;
                  </span>
                  <span className="leading-snug">{ev.text}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Post-Match Report Summary Card */}
          {matchState.phase === 'fulltime' && (
            <div className="bg-[#121A23] border border-emerald-500/50 rounded-lg p-4 space-y-3">
              <div className="text-xs font-semibold text-emerald-400">Tổng Kết Sau Trận</div>
              {motm?.player && (
                <div className="flex items-center justify-between text-xs">
                  <div>
                    <div className="text-slate-400">Cầu thủ xuất sắc nhất trận</div>
                    <div className="text-sm font-semibold text-white mt-0.5">
                      {motm.player.name}
                    </div>
                  </div>
                  <div className="text-right font-mono-num">
                    <div className="text-xl font-bold text-amber-400">
                      {motm.state.rating.toFixed(1)}
                    </div>
                    <div className="text-[10px] text-slate-400">ĐIỂM SỐ</div>
                  </div>
                </div>
              )}

              {matchInjuries.userSide.length > 0 && (
                <div className="p-2.5 rounded-md bg-rose-950/45 border border-rose-500/40 text-xs space-y-1">
                  <div className="font-semibold text-rose-300 flex items-center gap-1.5">
                    <HeartPulse className="w-3.5 h-3.5 shrink-0" />
                    <span>Chấn thương đội nhà ({matchInjuries.userSide.length})</span>
                  </div>
                  {matchInjuries.userSide.map((inj, i) => (
                    <div key={i} className="text-rose-100/90">
                      • <span className="font-medium">{inj.player?.name ?? 'Cầu thủ'}</span>: {inj.injuryType} (nghỉ{' '}
                      <span className="font-mono-num font-semibold">{inj.injuryRounds}</span> vòng)
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => onFinishMatch(matchState)}
                className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold cursor-pointer"
              >
                Hoàn Tất & Cập Nhật Bảng Xếp Hạng
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Post-Match Injury Toast / Small Medical Pop-up */}
      {matchState.phase === 'fulltime' && matchInjuries.all.length > 0 && !injuryToastDismissed && (
        <div
          role="alert"
          data-testid="post-match-injury-toast"
          className="fixed bottom-5 right-5 z-50 w-[calc(100vw-2.5rem)] max-w-md bg-[#121A23] border border-rose-500/65 rounded-lg p-4 shadow-2xl space-y-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 text-rose-300">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <h4 className="text-sm font-display font-bold tracking-wide text-white">
                Thông Báo Chấn Thương Sau Trận
              </h4>
            </div>
            <button
              type="button"
              onClick={() => setInjuryToastDismissed(true)}
              aria-label="Đóng thông báo chấn thương"
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-1.5 text-xs max-h-56 overflow-y-auto pr-0.5">
            {matchInjuries.userSide.map((inj, idx) => (
              <div
                key={`u-${idx}`}
                className="px-2.5 py-2 rounded bg-rose-950/50 border border-rose-500/35 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-white truncate">
                    {inj.player?.name ?? 'Cầu thủ'}{' '}
                    <span className="font-mono-num text-rose-300">({inj.player?.position})</span>
                  </div>
                  <div className="text-rose-200/90 mt-0.5">{inj.injuryType}</div>
                </div>
                <span className="font-mono-num font-bold text-rose-300 whitespace-nowrap shrink-0">
                  Nghỉ {inj.injuryRounds} vòng
                </span>
              </div>
            ))}

            {matchInjuries.oppSide.length > 0 && (
              <div className="text-[11px] text-slate-400 pt-0.5">
                Đội bạn: {matchInjuries.oppSide.map((inj) => `${inj.player?.name ?? 'Cầu thủ'} (${inj.injuryType}, ${inj.injuryRounds} vòng)`).join('; ')}
              </div>
            )}
          </div>

          <p className="text-xs text-slate-300 leading-relaxed bg-[#0B1117] border border-[#1E2B3A] rounded p-2.5">
            <span className="font-semibold text-amber-300">Chỉ dẫn y tế:</span> Cầu thủ vừa chấn thương cần{' '}
            <span className="text-white font-medium">nghỉ ngơi hoàn toàn</span> đến khi hồi phục. Hãy xoay tua đội hình, thay người sớm khi thể lực xuống thấp (&lt;60%) và nâng cấp Trung Tâm Y Tế để giảm nguy cơ chấn thương.
          </p>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setInjuryToastDismissed(true)}
              className="px-3.5 py-1.5 rounded-md bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white cursor-pointer"
            >
              Đã hiểu
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

interface StatCompareRowProps {
  label: string;
  homeVal: string;
  awayVal: string;
  homePct: number;
}

const StatCompareRow: React.FC<StatCompareRowProps> = ({
  label,
  homeVal,
  awayVal,
  homePct,
}) => {
  const clamped = Math.max(8, Math.min(92, homePct));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between font-mono-num">
        <span className="text-white font-semibold">{homeVal}</span>
        <span className="text-slate-400 font-sans text-[11px]">{label}</span>
        <span className="text-white font-semibold">{awayVal}</span>
      </div>
      <div className="h-1.5 rounded-full bg-[#1C2836] overflow-hidden flex">
        <div className="bg-emerald-500 h-full transition-all" style={{ width: `${clamped}%` }} />
        <div className="bg-sky-500 h-full flex-1" />
      </div>
    </div>
  );
};
