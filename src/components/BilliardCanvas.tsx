import React, { useEffect, useRef } from 'react';
import {
  BALL_RADIUS,
  type BallGroup,
  type BallState,
  HEAD_STRING_X,
  POCKETS,
  type ShotOutcome,
  type ShotPayload,
  type ShotPrediction,
  TABLE_HEIGHT,
  TABLE_WIDTH,
  type TableTheme,
  applyShotToBalls,
  getBallColor,
  getBallGroup,
  getCueSkin,
  getHitFxSkin,
  getTableTheme,
  isValidCuePlacement,
  stepPhysicsFrame,
} from '../shared/billiard';
import type { VisualSettings } from '../types/game';
import { soundEngine } from '../utils/audio';

const RAIL = 52;
const CANVAS_W = TABLE_WIDTH + RAIL * 2; // 1104
const CANVAS_H = TABLE_HEIGHT + RAIL * 2; // 604

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  streak: boolean;
}

interface RingEffect {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth: number;
}

interface SinkingBall {
  id: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  vx: number;
  vy: number;
  progress: number;
  duration: number;
  rollX: number;
  rollY: number;
  twist: number;
}

export interface PendingShotAnimation {
  key: number;
  actorSlot: 1 | 2;
  cueId: string;
  fxId: string;
  shot: ShotPayload;
  initialBalls?: BallState[];
  finalBalls: BallState[];
  outcome: ShotOutcome;
}

interface BilliardCanvasProps {
  balls: BallState[];
  isMyTurn: boolean;
  canShoot: boolean;
  myGroup: BallGroup | null;
  isBreakShot: boolean;
  ballInHand: boolean;
  equippedCueId: string;
  equippedFxId: string;
  spin: { x: number; y: number };
  externalPower: number; // 0..1 when pulled from side slider
  isExternalPulling: boolean;
  aimGuideLength: 'short' | 'standard' | 'extended';
  aimLocked?: boolean;
  spinControlActive?: boolean;
  ownerAssistEnabled?: boolean;
  ownerPrediction?: ShotPrediction | null;
  visualSettings: VisualSettings;
  pendingAnimation: PendingShotAnimation | null;
  remoteAim: { angle: number; power: number } | null;
  onSubmitShot: (shot: ShotPayload) => void;
  onPlaceCueBall: (x: number, y: number) => void;
  onAimSync: (angle: number, power: number) => void;
  onPowerPreviewChange: (power: number) => void;
  onToggleAimLock?: () => void;
  onOwnerAimPreview?: (angle: number, power: number, cueBallPos?: { x: number; y: number }) => void;
  onAnimationComplete: () => void;
}

export const BilliardCanvas: React.FC<BilliardCanvasProps> = ({
  balls,
  isMyTurn,
  canShoot,
  myGroup,
  isBreakShot,
  ballInHand,
  equippedCueId,
  equippedFxId,
  spin,
  externalPower,
  isExternalPulling,
  aimGuideLength,
  aimLocked = false,
  spinControlActive = false,
  ownerAssistEnabled = false,
  ownerPrediction = null,
  visualSettings,
  pendingAnimation,
  remoteAim,
  onSubmitShot,
  onPlaceCueBall,
  onAimSync,
  onPowerPreviewChange,
  onToggleAimLock,
  onOwnerAimPreview,
  onAnimationComplete,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const offscreenTableRef = useRef<HTMLCanvasElement | null>(null);

  // Mutable simulation refs so React updates never disrupt 60fps loop
  const simBallsRef = useRef<BallState[]>(balls.map((b) => ({ ...b })));
  const isAnimatingRef = useRef(false);
  const trackerRef = useRef<{ firstHitBallId: number | null; cueHitObjectYet: boolean }>({
    firstHitBallId: null,
    cueHitObjectYet: false,
  });
  const activeAnimRef = useRef<PendingShotAnimation | null>(null);
  const lastHandledAnimKeyRef = useRef<number>(0);
  const accumulatorRef = useRef<number>(0);

  // Aiming & interaction refs
  const aimAngleRef = useRef(0);
  const aimLockedRef = useRef(aimLocked);
  aimLockedRef.current = aimLocked;
  const pullPowerRef = useRef(0);
  const isDraggingPowerRef = useRef(false);
  const isTouchAimingRef = useRef(false);
  const isDraggingCueBallRef = useRef(false);
  const dragStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const cueBallPosRef = useRef<{ x: number; y: number } | null>(null);
  const lastAimSyncSentRef = useRef(0);

  // Visual FX & realistic ball roll / pocket-drop refs
  const particlesRef = useRef<Particle[]>([]);
  const ringsRef = useRef<RingEffect[]>([]);
  const sinkingBallsRef = useRef<SinkingBall[]>([]);
  const ballRollRef = useRef<Record<number, { x: number; y: number; twist: number }>>({});
  const shakeRef = useRef(0);
  const hitstopMsRef = useRef(0);
  const activeFxIdRef = useRef(equippedFxId);

  // Keep latest props accessible inside RAF without re-binding loop
  const propsRef = useRef({
    isMyTurn,
    canShoot,
    myGroup,
    isBreakShot,
    ballInHand,
    equippedCueId,
    equippedFxId,
    spin,
    externalPower,
    isExternalPulling,
    aimGuideLength,
    spinControlActive,
    ownerAssistEnabled,
    ownerPrediction,
    visualSettings,
    remoteAim,
    onSubmitShot,
    onPlaceCueBall,
    onAimSync,
    onPowerPreviewChange,
    onToggleAimLock,
    onOwnerAimPreview,
    onAnimationComplete,
  });
  propsRef.current = {
    isMyTurn,
    canShoot,
    myGroup,
    isBreakShot,
    ballInHand,
    equippedCueId,
    equippedFxId,
    spin,
    externalPower,
    isExternalPulling,
    aimGuideLength,
    spinControlActive,
    ownerAssistEnabled,
    ownerPrediction,
    visualSettings,
    remoteAim,
    onSubmitShot,
    onPlaceCueBall,
    onAimSync,
    onPowerPreviewChange,
    onToggleAimLock,
    onOwnerAimPreview,
    onAnimationComplete,
  };

  // Trigger shot animation FIRST when server verifies a shot (before idle ball sync)
  useEffect(() => {
    if (!pendingAnimation || pendingAnimation.key === lastHandledAnimKeyRef.current) return;
    lastHandledAnimKeyRef.current = pendingAnimation.key;
    activeAnimRef.current = pendingAnimation;
    activeFxIdRef.current = pendingAnimation.fxId;

    const startBalls =
      pendingAnimation.initialBalls && pendingAnimation.initialBalls.length > 0
        ? pendingAnimation.initialBalls
        : simBallsRef.current;
    const localBalls = startBalls.map((b) => ({ ...b }));
    simBallsRef.current = localBalls;
    cueBallPosRef.current = null;
    accumulatorRef.current = 0;

    const cueSkin = getCueSkin(pendingAnimation.cueId);
    applyShotToBalls(localBalls, pendingAnimation.shot, cueSkin);

    trackerRef.current = { firstHitBallId: null, cueHitObjectYet: false };
    isAnimatingRef.current = true;
    aimLockedRef.current = false;
    pullPowerRef.current = 0;
    propsRef.current.onPowerPreviewChange(0);

    soundEngine.playCueStrike(pendingAnimation.shot.power);

    // Spawn initial cue strike FX at cue ball
    const cue = localBalls.find((b) => b.id === 0);
    if (cue) {
      spawnImpactFx(
        cue.x,
        cue.y,
        pendingAnimation.shot.power,
        pendingAnimation.fxId,
        true
      );
      if (pendingAnimation.shot.power > 0.72 && propsRef.current.visualSettings.screenShake) {
        shakeRef.current = pendingAnimation.shot.power * 5;
        hitstopMsRef.current = 32;
      }
    }
  }, [pendingAnimation]);

  // Sync authoritative balls ONLY when idle and no pending animation is queued
  useEffect(() => {
    const hasPendingAnim = Boolean(
      pendingAnimation && pendingAnimation.key !== lastHandledAnimKeyRef.current
    );
    if (!isAnimatingRef.current && !hasPendingAnim) {
      simBallsRef.current = balls.map((b) => ({ ...b }));
      cueBallPosRef.current = null;
    }
  }, [balls, pendingAnimation]);

  // Refresh Owner prediction when spin/turn/cue changes without touching ball positions
  useEffect(() => {
    if (!isAnimatingRef.current && ownerAssistEnabled && isMyTurn && canShoot && onOwnerAimPreview) {
      onOwnerAimPreview(
        aimAngleRef.current,
        externalPower >= 0.04 ? externalPower : 0.55,
        cueBallPosRef.current ?? undefined
      );
    }
  }, [balls, ownerAssistEnabled, isMyTurn, canShoot, spin.x, spin.y, equippedCueId]);

  // Trigger external power release from top cue pull bar + update owner live prediction
  const prevExternalPullRef = useRef(false);
  useEffect(() => {
    if (isExternalPulling && ownerAssistEnabled && isMyTurn && canShoot && !isAnimatingRef.current && onOwnerAimPreview) {
      onOwnerAimPreview(
        aimAngleRef.current,
        externalPower >= 0.04 ? externalPower : 0.55,
        cueBallPosRef.current ?? undefined
      );
    }
    if (prevExternalPullRef.current && !isExternalPulling && externalPower >= 0.04) {
      if (propsRef.current.isMyTurn && propsRef.current.canShoot && !isAnimatingRef.current) {
        fireShot(externalPower);
      }
    }
    prevExternalPullRef.current = isExternalPulling;
  }, [isExternalPulling, externalPower, ownerAssistEnabled, isMyTurn, canShoot]);

  function getMaxParticles(): number {
    const perf = propsRef.current.visualSettings.performanceMode;
    const intensity = propsRef.current.visualSettings.fxIntensity;
    const base = perf === 'eco' ? 36 : perf === 'ultra' ? 140 : 72;
    const mult = intensity === 'low' ? 0.4 : intensity === 'high' ? 1.5 : 1;
    return Math.round(base * mult);
  }

  function spawnImpactFx(
    x: number,
    y: number,
    intensity: number,
    fxId: string,
    isCueStrike = false
  ): void {
    const fx = getHitFxSkin(fxId);
    const maxP = getMaxParticles();
    const intensityMult =
      propsRef.current.visualSettings.fxIntensity === 'low'
        ? 0.45
        : propsRef.current.visualSettings.fxIntensity === 'high'
          ? 1.45
          : 1;

    // Subtle physical contact pinpoint flash ring
    if (fx.style === 'shockwave' || fx.style === 'aurora' || (isCueStrike && intensity > 0.55) || intensity > 0.35) {
      ringsRef.current.push({
        x,
        y,
        radius: 3,
        maxRadius: (fx.style === 'shockwave' || fx.style === 'aurora' ? 28 : 16) * (0.55 + intensity * 0.5),
        life: 0,
        maxLife: fx.style === 'shockwave' || fx.style === 'aurora' ? 0.28 : 0.16,
        color: fx.style === 'chalk' ? 'rgba(226, 232, 240, 0.7)' : fx.primaryColor,
        lineWidth: fx.style === 'shockwave' || fx.style === 'aurora' ? 1.8 : 1.1,
      });
    }

    const isStreakStyle = fx.style === 'sparks' || fx.style === 'ember' || fx.style === 'aurora';
    const baseCount = isCueStrike ? 8 : fx.style === 'chalk' ? 4 : 6;
    const count = Math.max(2, Math.round(baseCount * intensity * intensityMult));

    for (let i = 0; i < count; i++) {
      if (particlesRef.current.length >= maxP) {
        particlesRef.current.shift();
      }
      const angle = Math.random() * Math.PI * 2;
      const speed = (isStreakStyle ? 1.8 + Math.random() * 4.2 : 0.6 + Math.random() * 2.1) * (0.45 + intensity * 0.8);
      particlesRef.current.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0,
        maxLife: isStreakStyle ? 0.16 + Math.random() * 0.18 : 0.24 + Math.random() * 0.24,
        size: isStreakStyle ? 1.1 + Math.random() * 1.1 : 1.6 + Math.random() * 2.2,
        color: i % 2 === 0 ? fx.primaryColor : fx.secondaryColor,
        streak: isStreakStyle,
      });
    }
  }

  function fireShot(power: number): void {
    const cue = simBallsRef.current.find((b) => b.id === 0);
    if (!cue) return;
    const clampedPower = Math.max(0.04, Math.min(1, power));
    const shot: ShotPayload = {
      angle: aimAngleRef.current,
      power: clampedPower,
      spinX: propsRef.current.spin.x,
      spinY: propsRef.current.spin.y,
      cueBallPos: cueBallPosRef.current ?? undefined,
    };
    propsRef.current.onSubmitShot(shot);
  }

  // Build cached offscreen table bitmap whenever performanceMode changes
  useEffect(() => {
    const dpr =
      visualSettings.performanceMode === 'eco'
        ? 1
        : visualSettings.performanceMode === 'ultra'
          ? Math.min(window.devicePixelRatio || 1, 2)
          : Math.min(window.devicePixelRatio || 1, 1.5);

    const off = document.createElement('canvas');
    off.width = Math.round(CANVAS_W * dpr);
    off.height = Math.round(CANVAS_H * dpr);
    const octx = off.getContext('2d');
    if (octx) {
      octx.scale(dpr, dpr);
      drawStaticTable(octx, getTableTheme(visualSettings.tableThemeId));
    }
    offscreenTableRef.current = off;
  }, [visualSettings.performanceMode, visualSettings.tableThemeId]);

  // Main 60fps requestAnimationFrame loop (completely isolated from React state)
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    const FIXED_STEP = 1 / 60;

    const renderLoop = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(rawDt, 0.05); // Mandatory delta clamping

      const canvas = canvasRef.current;
      if (canvas) {
        const dpr =
          propsRef.current.visualSettings.performanceMode === 'eco'
            ? 1
            : propsRef.current.visualSettings.performanceMode === 'ultra'
              ? Math.min(window.devicePixelRatio || 1, 2)
              : Math.min(window.devicePixelRatio || 1, 1.5);

        const targetW = Math.round(CANVAS_W * dpr);
        const targetH = Math.round(CANVAS_H * dpr);
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          // Handle hitstop
          if (hitstopMsRef.current > 0) {
            hitstopMsRef.current = Math.max(0, hitstopMsRef.current - dt * 1000);
          } else if (isAnimatingRef.current) {
            accumulatorRef.current += dt;
            let safetySteps = 0;
            while (accumulatorRef.current >= FIXED_STEP && safetySteps < 4) {
              accumulatorRef.current -= FIXED_STEP;
              safetySteps++;
              const step = stepPhysicsFrame(simBallsRef.current, trackerRef.current);

              // Update physically grounded 3D ball rolling & spin rotation proportional to speed & spin power
              for (let i = 0; i < simBallsRef.current.length; i++) {
                const b = simBallsRef.current[i];
                if (b.pocketed) continue;
                if (!ballRollRef.current[b.id]) {
                  ballRollRef.current[b.id] = { x: 0, y: 0, twist: 0 };
                }
                const rState = ballRollRef.current[b.id];
                const spd = Math.hypot(b.vx, b.vy);
                rState.x += b.vx / BALL_RADIUS;
                rState.y += b.vy / BALL_RADIUS;
                if (b.id === 0) {
                  rState.twist += b.spinX * 0.34;
                  if (spd > 0.05) {
                    rState.x += (b.vx / spd) * b.spinY * 0.28;
                    rState.y += (b.vy / spd) * b.spinY * 0.28;
                  }
                } else {
                  rState.twist += (b.vx - b.vy) * 0.012;
                }
              }

              // Process physics events for audio & hit visual effects
              for (const ev of step.events) {
                if (ev.type === 'ball_hit') {
                  soundEngine.playBallClack(ev.intensity);
                  if (ev.intensity > 0.18) {
                    spawnImpactFx(ev.x, ev.y, ev.intensity, activeFxIdRef.current, false);
                    if (ev.intensity > 0.8 && propsRef.current.visualSettings.screenShake) {
                      shakeRef.current = Math.max(shakeRef.current, ev.intensity * 2.8);
                    }
                  }
                } else if (ev.type === 'rail_hit') {
                  soundEngine.playRailThud(ev.intensity);
                  if (ev.intensity > 0.4) {
                    // Subtle felt/chalk dust puff on hard rail rebound
                    spawnImpactFx(ev.x, ev.y, ev.intensity * 0.45, 'classic_chalk', false);
                  }
                } else if (ev.type === 'pocket' && typeof ev.ballId === 'number') {
                  soundEngine.playPocketDrop(ev.intensity);
                  const roll = ballRollRef.current[ev.ballId] ?? { x: 0, y: 0, twist: 0 };
                  sinkingBallsRef.current.push({
                    id: ev.ballId,
                    startX: ev.x,
                    startY: ev.y,
                    targetX: ev.targetX ?? ev.x,
                    targetY: ev.targetY ?? ev.y,
                    vx: ev.vx ?? 0,
                    vy: ev.vy ?? 0,
                    progress: 0,
                    duration: 0.3,
                    rollX: roll.x,
                    rollY: roll.y,
                    twist: roll.twist,
                  });
                  // Subtle pocket leather rim ripple instead of bright explosion
                  ringsRef.current.push({
                    x: ev.targetX ?? ev.x,
                    y: ev.targetY ?? ev.y,
                    radius: 14,
                    maxRadius: 27,
                    life: 0,
                    maxLife: 0.28,
                    color: 'rgba(245, 158, 11, 0.35)',
                    lineWidth: 1.5,
                  });
                }
              }

              // Subtle speed wake for comet/aurora/ember skins
              const cue = simBallsRef.current.find((b) => b.id === 0);
              const activeFx = getHitFxSkin(activeFxIdRef.current);
              if (
                cue &&
                !cue.pocketed &&
                (activeFx.style === 'comet' || activeFx.style === 'aurora' || activeFx.style === 'ember') &&
                Math.hypot(cue.vx, cue.vy) > 5.5 &&
                Math.random() < 0.45
              ) {
                if (particlesRef.current.length < getMaxParticles()) {
                  particlesRef.current.push({
                    x: cue.x + (Math.random() - 0.5) * 6,
                    y: cue.y + (Math.random() - 0.5) * 6,
                    vx: -cue.vx * 0.12,
                    vy: -cue.vy * 0.12,
                    life: 0,
                    maxLife: 0.18,
                    size: 1.4,
                    color: activeFx.primaryColor,
                    streak: true,
                  });
                }
              }

              if (!step.moving) {
                // Reconcile cleanly with authoritative server post-shot state
                isAnimatingRef.current = false;
                if (activeAnimRef.current) {
                  simBallsRef.current = activeAnimRef.current.finalBalls.map((b) => ({ ...b }));
                  if (activeAnimRef.current.outcome.foulReason) {
                    soundEngine.playFoul();
                  }
                  if (activeAnimRef.current.outcome.winner !== null) {
                    soundEngine.playVictory();
                  }
                  activeAnimRef.current = null;
                }
                propsRef.current.onAnimationComplete();
                break;
              }
            }
          }

          // Update sinking balls dropping into pocket wells
          const sinking = sinkingBallsRef.current;
          for (let i = sinking.length - 1; i >= 0; i--) {
            const sb = sinking[i];
            sb.progress += dt / sb.duration;
            sb.rollX += sb.vx * 0.04;
            sb.rollY += sb.vy * 0.04;
            if (sb.progress >= 1) {
              sinking.splice(i, 1);
            }
          }

          // Update particles & rings
          const parts = particlesRef.current;
          for (let i = parts.length - 1; i >= 0; i--) {
            const p = parts[i];
            p.life += dt;
            if (p.life >= p.maxLife) {
              parts.splice(i, 1);
            } else {
              p.x += p.vx;
              p.y += p.vy;
              p.vx *= 0.91;
              p.vy *= 0.91;
            }
          }

          const rings = ringsRef.current;
          for (let i = rings.length - 1; i >= 0; i--) {
            const r = rings[i];
            r.life += dt;
            if (r.life >= r.maxLife) {
              rings.splice(i, 1);
            } else {
              r.radius = 4 + (r.maxRadius - 4) * (r.life / r.maxLife);
            }
          }

          if (shakeRef.current > 0) {
            shakeRef.current = Math.max(0, shakeRef.current - dt * 22);
          }

          // Draw frame
          ctx.save();
          ctx.scale(dpr, dpr);

          if (shakeRef.current > 0.1) {
            const sx = (Math.random() - 0.5) * shakeRef.current * 2;
            const sy = (Math.random() - 0.5) * shakeRef.current * 2;
            ctx.translate(sx, sy);
          }

          if (offscreenTableRef.current) {
            ctx.drawImage(offscreenTableRef.current, 0, 0, CANVAS_W, CANVAS_H);
          } else {
            drawStaticTable(ctx, getTableTheme(propsRef.current.visualSettings.tableThemeId));
          }

          ctx.save();
          ctx.translate(RAIL, RAIL);

          // Draw Ball-in-Hand / Break Zone hint
          const {
            isMyTurn: myTurn,
            canShoot: shootAllowed,
            ballInHand: bih,
            isBreakShot: brk,
            myGroup: grp,
            equippedCueId: cueSkinId,
            aimGuideLength: guideLength,
            ownerAssistEnabled: assistOn,
            ownerPrediction: assistPred,
            remoteAim: rAim,
            isExternalPulling: extPulling,
            externalPower: extPow,
          } = propsRef.current;

          if (myTurn && shootAllowed && !isAnimatingRef.current && (bih || brk)) {
            ctx.save();
            ctx.strokeStyle = 'rgba(16, 185, 129, 0.25)';
            ctx.setLineDash([6, 6]);
            ctx.lineWidth = 1.5;
            if (brk) {
              ctx.strokeRect(2, 2, HEAD_STRING_X - 2, TABLE_HEIGHT - 4);
            } else {
              ctx.strokeRect(4, 4, TABLE_WIDTH - 8, TABLE_HEIGHT - 8);
            }
            ctx.restore();
          }

          // Draw balls currently dropping into pockets (shrinking into pocket well shadow)
          for (const sb of sinkingBallsRef.current) {
            const t = Math.min(1, sb.progress);
            const ease = t * t;
            // Partial momentum drift at start, then funneled to pocket center
            const driftX = sb.startX + sb.vx * 1.4 * t * (1 - t);
            const driftY = sb.startY + sb.vy * 1.4 * t * (1 - t);
            const bx = driftX + (sb.targetX - driftX) * ease;
            const by = driftY + (sb.targetY - driftY) * ease;
            const scale = 1 - 0.56 * ease;
            const alpha = t < 0.65 ? 1 : Math.max(0, 1 - (t - 0.65) / 0.35);

            ctx.save();
            ctx.globalAlpha = alpha;
            drawBall(ctx, { id: sb.id, x: bx, y: by }, scale, sb.rollX, sb.rollY, sb.twist, ease * 0.75);
            ctx.restore();
          }

          // Draw active balls on felt
          const currentBalls = simBallsRef.current;
          for (let i = 0; i < currentBalls.length; i++) {
            const b = currentBalls[i];
            if (b.pocketed) continue;
            const roll = ballRollRef.current[b.id] ?? { x: 0, y: 0, twist: 0 };
            drawBall(ctx, b, 1, roll.x, roll.y, roll.twist, 0);
          }

          // Draw rings & physically grounded hit particles
          for (const r of rings) {
            const alpha = 1 - r.life / r.maxLife;
            ctx.save();
            ctx.globalAlpha = alpha * 0.65;
            ctx.strokeStyle = r.color;
            ctx.lineWidth = r.lineWidth;
            ctx.beginPath();
            ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          for (const p of parts) {
            const alpha = (1 - p.life / p.maxLife) * (p.streak ? 0.85 : 0.45);
            ctx.save();
            ctx.globalAlpha = alpha;
            if (p.streak) {
              ctx.strokeStyle = p.color;
              ctx.lineWidth = p.size;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(p.x, p.y);
              ctx.lineTo(p.x - p.vx * 2.2, p.y - p.vy * 2.2);
              ctx.stroke();
            } else {
              ctx.fillStyle = p.color;
              ctx.beginPath();
              ctx.arc(p.x, p.y, p.size * (0.6 + (p.life / p.maxLife) * 0.7), 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          }

          // Draw Cue & Aim Guideline when idle
          const cueBall = currentBalls.find((b) => b.id === 0);
          if (cueBall && !cueBall.pocketed && !isAnimatingRef.current && shootAllowed) {
            if (myTurn) {
              const effectivePower = extPulling ? extPow : pullPowerRef.current;
              const cueSkin = getCueSkin(cueSkinId);
              if (assistOn && assistPred) {
                drawOwnerPrediction(ctx, assistPred);
              }
              drawAimGuide(ctx, cueBall, currentBalls, aimAngleRef.current, grp, cueSkin.aimStat, guideLength);
              drawCueStick(ctx, cueBall.x, cueBall.y, aimAngleRef.current, effectivePower, cueSkinId);
            } else if (rAim) {
              drawAimGuide(ctx, cueBall, currentBalls, rAim.angle, null, 5, 'short');
              drawCueStick(ctx, cueBall.x, cueBall.y, rAim.angle, rAim.power, cueSkinId);
            }
          }

          ctx.restore();
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(renderLoop);
    };

    rafId = requestAnimationFrame(renderLoop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Keyboard support: Spacebar to lock/shoot, Esc to cancel pull
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Escape' && isDraggingPowerRef.current) {
        isDraggingPowerRef.current = false;
        pullPowerRef.current = 0;
        propsRef.current.onPowerPreviewChange(0);
      }
      if (e.code === 'KeyL' && propsRef.current.isMyTurn && !isAnimatingRef.current) {
        if (propsRef.current.onToggleAimLock) {
          propsRef.current.onToggleAimLock();
        } else {
          aimLockedRef.current = !aimLockedRef.current;
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  function clientToTableCoords(clientX: number, clientY: number): { x: number; y: number } {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = CANVAS_W / rect.width;
    const scaleY = CANVAS_H / rect.height;
    return {
      x: (clientX - rect.left) * scaleX - RAIL,
      y: (clientY - rect.top) * scaleY - RAIL,
    };
  }

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>): void {
    if (!propsRef.current.isMyTurn || !propsRef.current.canShoot || isAnimatingRef.current || propsRef.current.spinControlActive) return;
    const canvas = canvasRef.current;
    if (canvas) {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore on mobile browsers/WebViews that reject pointer capture
      }
    }
    const pt = clientToTableCoords(e.clientX, e.clientY);
    const cue = simBallsRef.current.find((b) => b.id === 0);
    if (!cue) return;

    const isTouch = e.pointerType === 'touch';

    // Check if touching/clicking on cue ball during ballInHand or break placement
    const distToCue = Math.hypot(pt.x - cue.x, pt.y - cue.y);
    if ((propsRef.current.ballInHand || propsRef.current.isBreakShot) && distToCue <= BALL_RADIUS * (isTouch ? 2.8 : 2.1)) {
      isDraggingCueBallRef.current = true;
      return;
    }

    if (isTouch) {
      // On touchscreens (iOS/Android), dragging on the felt aims smoothly without accidental firing on lift,
      // unless aim is locked OR user touches the rear cue stick handle to pull & shoot.
      const dxCue = pt.x - cue.x;
      const dyCue = pt.y - cue.y;
      const rearDirX = -Math.cos(aimAngleRef.current);
      const rearDirY = -Math.sin(aimAngleRef.current);
      const alongStick = dxCue * rearDirX + dyCue * rearDirY;
      const perpStick = Math.abs(dxCue * -rearDirY + dyCue * rearDirX);
      const touchedCueHandle = alongStick >= 24 && alongStick <= 210 && perpStick <= 34;

      if (aimLockedRef.current || touchedCueHandle) {
        isDraggingPowerRef.current = true;
        isTouchAimingRef.current = false;
        dragStartRef.current = pt;
        pullPowerRef.current = 0;
        propsRef.current.onPowerPreviewChange(0);
      } else {
        isTouchAimingRef.current = true;
        isDraggingPowerRef.current = false;
        aimAngleRef.current = Math.atan2(pt.y - cue.y, pt.x - cue.x);
        propsRef.current.onAimSync(aimAngleRef.current, 0);
        if (propsRef.current.ownerAssistEnabled && propsRef.current.onOwnerAimPreview) {
          propsRef.current.onOwnerAimPreview(aimAngleRef.current, 0.55, cueBallPosRef.current ?? undefined);
        }
      }
      return;
    }

    // Desktop mouse: update aim toward cursor and start drag-to-pull power
    if (!aimLockedRef.current) {
      aimAngleRef.current = Math.atan2(pt.y - cue.y, pt.x - cue.x);
    }
    isDraggingPowerRef.current = true;
    dragStartRef.current = pt;
    pullPowerRef.current = 0;
    propsRef.current.onPowerPreviewChange(0);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>): void {
    if (!propsRef.current.isMyTurn || !propsRef.current.canShoot || isAnimatingRef.current || propsRef.current.spinControlActive) return;
    const pt = clientToTableCoords(e.clientX, e.clientY);
    const cue = simBallsRef.current.find((b) => b.id === 0);
    if (!cue) return;

    if (isDraggingCueBallRef.current) {
      const clampedX = Math.max(
        BALL_RADIUS + 3,
        Math.min(
          propsRef.current.isBreakShot ? HEAD_STRING_X - 2 : TABLE_WIDTH - BALL_RADIUS - 3,
          pt.x
        )
      );
      const clampedY = Math.max(BALL_RADIUS + 3, Math.min(TABLE_HEIGHT - BALL_RADIUS - 3, pt.y));
      if (isValidCuePlacement(clampedX, clampedY, simBallsRef.current, propsRef.current.isBreakShot)) {
        cue.x = clampedX;
        cue.y = clampedY;
        cueBallPosRef.current = { x: clampedX, y: clampedY };
        propsRef.current.onPlaceCueBall(clampedX, clampedY);
        if (propsRef.current.ownerAssistEnabled && propsRef.current.onOwnerAimPreview) {
          propsRef.current.onOwnerAimPreview(aimAngleRef.current, 0.55, cueBallPosRef.current);
        }
      }
      return;
    }

    if (isDraggingPowerRef.current) {
      // Pull distance opposite to aim vector (or total drag distance from start)
      const dx = pt.x - dragStartRef.current.x;
      const dy = pt.y - dragStartRef.current.y;
      const aimDirX = Math.cos(aimAngleRef.current);
      const aimDirY = Math.sin(aimAngleRef.current);
      const pullBack = -(dx * aimDirX + dy * aimDirY);
      const dist = pullBack > 8 ? pullBack : Math.hypot(dx, dy) * 0.85;
      const power = Math.max(0, Math.min(1, dist / 160));
      pullPowerRef.current = power;
      propsRef.current.onPowerPreviewChange(power);

      if (propsRef.current.ownerAssistEnabled && propsRef.current.onOwnerAimPreview) {
        propsRef.current.onOwnerAimPreview(
          aimAngleRef.current,
          power >= 0.04 ? power : 0.55,
          cueBallPosRef.current ?? undefined
        );
      }

      const now = performance.now();
      if (now - lastAimSyncSentRef.current > 60) {
        lastAimSyncSentRef.current = now;
        propsRef.current.onAimSync(aimAngleRef.current, power);
      }
      return;
    }

    if (isTouchAimingRef.current || (e.pointerType !== 'touch' && !aimLockedRef.current)) {
      aimAngleRef.current = Math.atan2(pt.y - cue.y, pt.x - cue.x);
      if (propsRef.current.ownerAssistEnabled && propsRef.current.onOwnerAimPreview) {
        const effPow = propsRef.current.isExternalPulling ? propsRef.current.externalPower : 0.55;
        propsRef.current.onOwnerAimPreview(
          aimAngleRef.current,
          effPow >= 0.04 ? effPow : 0.55,
          cueBallPosRef.current ?? undefined
        );
      }
      const now = performance.now();
      if (now - lastAimSyncSentRef.current > 75) {
        lastAimSyncSentRef.current = now;
        propsRef.current.onAimSync(aimAngleRef.current, 0);
      }
    }
  }

  function handlePointerUp(e: React.PointerEvent<HTMLCanvasElement>): void {
    const canvas = canvasRef.current;
    if (canvas) {
      try {
        if (canvas.hasPointerCapture(e.pointerId)) {
          canvas.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore on mobile WebViews
      }
    }

    if (isDraggingCueBallRef.current) {
      isDraggingCueBallRef.current = false;
      return;
    }

    if (isTouchAimingRef.current) {
      isTouchAimingRef.current = false;
      return;
    }

    if (isDraggingPowerRef.current) {
      const power = pullPowerRef.current;
      isDraggingPowerRef.current = false;
      pullPowerRef.current = 0;
      propsRef.current.onPowerPreviewChange(0);

      if (power >= 0.05 && propsRef.current.isMyTurn && propsRef.current.canShoot && !isAnimatingRef.current) {
        fireShot(power);
      }
    }
  }

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className="w-full h-auto select-none touch-none cursor-crosshair rounded-xl shadow-[0_24px_60px_rgba(0,0,0,0.65)]"
      style={{
        aspectRatio: `${CANVAS_W} / ${CANVAS_H}`,
        maxWidth: 'min(100%, calc((100dvh - 235px) * 1104 / 604))',
      }}
    />
  );
};

// --- Static Table Renderer (cached onto offscreen bitmap) ---
function drawStaticTable(ctx: CanvasRenderingContext2D, theme: TableTheme): void {
  // Outer hardwood rail frame
  const woodGrad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
  woodGrad.addColorStop(0, theme.railTop);
  woodGrad.addColorStop(0.45, theme.railMid);
  woodGrad.addColorStop(1, theme.railBottom);

  ctx.fillStyle = woodGrad;
  roundRect(ctx, 0, 0, CANVAS_W, CANVAS_H, 26);
  ctx.fill();

  // Polished hardwood top bevel highlight & dark outer rim
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, 2, 2, CANVAS_W - 4, CANVAS_H - 4, 24);
  ctx.stroke();

  ctx.strokeStyle = theme.trimColor;
  ctx.lineWidth = 1.6;
  roundRect(ctx, 6, 6, CANVAS_W - 12, CANVAS_H - 12, 22);
  ctx.stroke();

  // Corner & side metallic pocket castings
  const corners = [
    [0, 0],
    [CANVAS_W - 50, 0],
    [0, CANVAS_H - 50],
    [CANVAS_W - 50, CANVAS_H - 50],
  ];
  for (const [cx, cy] of corners) {
    ctx.fillStyle = theme.pocketPlate;
    roundRect(ctx, cx + 2, cy + 2, 46, 46, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  // Side pocket metallic plates
  for (const sy of [2, CANVAS_H - 28]) {
    ctx.fillStyle = theme.pocketPlate;
    roundRect(ctx, CANVAS_W / 2 - 28, sy, 56, 26, 9);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  // Dark recessed wood-to-cloth inner groove
  ctx.fillStyle = 'rgba(7, 10, 16, 0.68)';
  roundRect(ctx, RAIL - 24, RAIL - 24, TABLE_WIDTH + 48, TABLE_HEIGHT + 48, 16);
  ctx.fill();

  // Inner cushion apron trough
  ctx.fillStyle = theme.feltEdge;
  roundRect(ctx, RAIL - 22, RAIL - 22, TABLE_WIDTH + 44, TABLE_HEIGHT + 44, 15);
  ctx.fill();

  // Table Baize Cloth with soft overhead parlor lighting
  const feltGrad = ctx.createRadialGradient(
    CANVAS_W / 2,
    CANVAS_H / 2,
    40,
    CANVAS_W / 2,
    CANVAS_H / 2,
    CANVAS_W * 0.62
  );
  feltGrad.addColorStop(0, theme.feltCenter);
  feltGrad.addColorStop(0.65, theme.feltMid);
  feltGrad.addColorStop(1, theme.feltEdge);

  ctx.fillStyle = feltGrad;
  ctx.fillRect(RAIL - 14, RAIL - 14, TABLE_WIDTH + 28, TABLE_HEIGHT + 28);

  // Switch to table playfield coordinates (0..1000, 0..500)
  ctx.save();
  ctx.translate(RAIL, RAIL);

  // Head string (break line) & foot spot
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(HEAD_STRING_X, 0);
  ctx.lineTo(HEAD_STRING_X, TABLE_HEIGHT);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.beginPath();
  ctx.arc(720, TABLE_HEIGHT / 2, 4, 0, Math.PI * 2);
  ctx.fill();

  // Draw 6 recessed pocket wells & leather collars BEFORE cushions so cushions frame mouths cleanly
  for (const p of POCKETS) {
    // Outer leather collar
    ctx.fillStyle = '#181310';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius + 7, 0, Math.PI * 2);
    ctx.fill();

    // Deep pocket hole gradient
    const holeGrad = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, p.radius + 2);
    holeGrad.addColorStop(0, '#020305');
    holeGrad.addColorStop(0.75, '#070A0F');
    holeGrad.addColorStop(1, '#111827');
    ctx.fillStyle = holeGrad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius + 1, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = theme.trimColor;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  // Draw 6 physical cushion banks matching CUSHION_SEGMENTS exact jaw coordinates
  const cushionPolygons: [number, number][][] = [
    // Top-Left bank
    [
      [36, 0],
      [474, 0],
      [481, -22],
      [14, -22],
    ],
    // Top-Right bank
    [
      [526, 0],
      [964, 0],
      [986, -22],
      [519, -22],
    ],
    // Bottom-Left bank
    [
      [36, 500],
      [474, 500],
      [481, 522],
      [14, 522],
    ],
    // Bottom-Right bank
    [
      [526, 500],
      [964, 500],
      [986, 522],
      [519, 522],
    ],
    // Left bank
    [
      [0, 36],
      [0, 464],
      [-22, 486],
      [-22, 14],
    ],
    // Right bank
    [
      [1000, 36],
      [1000, 464],
      [1022, 486],
      [1022, 14],
    ],
  ];

  for (const poly of cushionPolygons) {
    // Cushion drop shadow onto felt
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 6;
    ctx.fillStyle = theme.cushionFill;
    ctx.beginPath();
    ctx.moveTo(poly[0][0], poly[0][1]);
    for (let i = 1; i < poly.length; i++) {
      ctx.lineTo(poly[i][0], poly[i][1]);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Crisp cushion nose highlight
    ctx.strokeStyle = theme.cushionHighlight;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(poly[0][0], poly[0][1]);
    ctx.lineTo(poly[1][0], poly[1][1]);
    ctx.stroke();
  }

  ctx.restore();

  // Diamond inlays along wooden rails
  ctx.fillStyle = theme.diamondColor;
  const diamondXs = [1, 2, 3, 5, 6, 7].map((n) => RAIL + (TABLE_WIDTH / 8) * n);
  for (const dx of diamondXs) {
    drawDiamond(ctx, dx, RAIL * 0.36, 3.3);
    drawDiamond(ctx, dx, CANVAS_H - RAIL * 0.36, 3.3);
  }
  const diamondYs = [1, 2, 3].map((n) => RAIL + (TABLE_HEIGHT / 4) * n);
  for (const dy of diamondYs) {
    drawDiamond(ctx, RAIL * 0.36, dy, 3.3);
    drawDiamond(ctx, CANVAS_W - RAIL * 0.36, dy, 3.3);
  }
}

function drawDiamond(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r, y);
  ctx.closePath();
  ctx.fill();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function projectSpherePoint(
  px: number,
  py: number,
  pz: number,
  rotY: number,
  rotX: number,
  rotZ: number
): { x: number; y: number; z: number } {
  const cz = Math.cos(rotZ);
  const sz = Math.sin(rotZ);
  const x1 = px * cz - py * sz;
  const y1 = px * sz + py * cz;
  const z1 = pz;

  const cy = Math.cos(rotY);
  const sy = Math.sin(rotY);
  const x2 = x1 * cy + z1 * sy;
  const z2 = -x1 * sy + z1 * cy;
  const y2 = y1;

  const cx = Math.cos(rotX);
  const sx = Math.sin(rotX);
  const y3 = y2 * cx - z2 * sx;
  const z3 = y2 * sx + z2 * cx;

  return { x: x2, y: y3, z: z3 };
}

// --- Ball Renderer (true 3D spherical rotation, Pro-Cup cue dots & pocket shadow depth) ---
function drawBall(
  ctx: CanvasRenderingContext2D,
  ball: { id: number; x: number; y: number },
  scale = 1,
  rollX = 0,
  rollY = 0,
  twist = 0,
  sinkDarkness = 0
): void {
  const { base, stripe } = getBallColor(ball.id);
  const r = BALL_RADIUS * scale;

  // Directional soft contact shadow away from overhead center parlor lamp
  if (sinkDarkness < 0.5) {
    const lightDx = (ball.x - TABLE_WIDTH / 2) / (TABLE_WIDTH / 2);
    const lightDy = (ball.y - TABLE_HEIGHT / 2) / (TABLE_HEIGHT / 2);
    const shOffX = 1.5 + lightDx * 2.8;
    const shOffY = 2.2 + lightDy * 2.4;
    ctx.fillStyle = `rgba(0, 0, 0, ${0.38 * (1 - sinkDarkness * 2)})`;
    ctx.beginPath();
    ctx.arc(ball.x + shOffX, ball.y + shOffY, r * 1.02, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, r, 0, Math.PI * 2);
  ctx.clip();

  if (ball.id === 0) {
    // Ivory Pro-Cup cue ball with 6 symmetric crimson spin-indicator spots
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(ball.x - r, ball.y - r, r * 2, r * 2);

    const proCupSpots: [number, number, number][] = [
      [0, 0, 1],
      [0, 0, -1],
      [1, 0, 0],
      [-1, 0, 0],
      [0, 1, 0],
      [0, -1, 0],
    ];
    for (const [sx, sy, sz] of proCupSpots) {
      const p = projectSpherePoint(sx, sy, sz, rollX, -rollY, twist);
      if (p.z > 0.08) {
        const dotX = ball.x + p.x * r * 0.9;
        const dotY = ball.y + p.y * r * 0.9;
        const dotR = r * 0.16 * (0.55 + 0.45 * p.z);
        ctx.save();
        ctx.globalAlpha = Math.min(0.88, p.z * 1.15);
        ctx.fillStyle = '#C81E1E';
        ctx.beginPath();
        ctx.ellipse(
          dotX,
          dotY,
          dotR,
          Math.max(0.8, dotR * Math.max(0.28, p.z)),
          Math.atan2(p.y, p.x),
          0,
          Math.PI * 2
        );
        ctx.fill();
        ctx.restore();
      }
    }
  } else if (stripe) {
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(ball.x - r, ball.y - r, r * 2, r * 2);
    const bandShift = Math.sin(rollY) * r * 0.42;
    ctx.save();
    ctx.translate(ball.x, ball.y);
    ctx.rotate(twist * 0.65 + rollX * 0.28);
    ctx.fillStyle = base;
    ctx.fillRect(-r * 1.25, -r * 0.54 + bandShift, r * 2.5, r * 1.08);
    ctx.restore();
  } else {
    ctx.fillStyle = base;
    ctx.fillRect(ball.x - r, ball.y - r, r * 2, r * 2);
  }

  // Number medallion on opposite poles (for 1..15) rotating across the sphere
  if (ball.id !== 0) {
    const poles: [number, number, number][] = [
      [0, 0, 1],
      [0, 0, -1],
    ];
    for (const [px, py, pz] of poles) {
      const p = projectSpherePoint(px, py, pz, rollX, -rollY, twist);
      if (p.z > 0.16) {
        const medX = ball.x + p.x * r * 0.88;
        const medY = ball.y + p.y * r * 0.88;
        const medScale = 0.62 + 0.38 * p.z;
        const medR = r * 0.46 * medScale;

        ctx.save();
        ctx.globalAlpha = Math.min(1, p.z * 1.35);
        ctx.fillStyle = '#F8FAFC';
        ctx.beginPath();
        ctx.arc(medX, medY, medR, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#0F172A';
        ctx.font = `700 ${Math.max(4.5, 8.5 * scale * medScale)}px "Chakra Petch", "Barlow Condensed", system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(ball.id), medX, medY + 0.4 * scale);
        ctx.restore();
      }
    }
  }

  // Glossy specular highlight + spherical shading
  const gloss = ctx.createRadialGradient(
    ball.x - r * 0.34,
    ball.y - r * 0.34,
    0.8 * scale,
    ball.x,
    ball.y,
    r
  );
  gloss.addColorStop(0, 'rgba(255, 255, 255, 0.58)');
  gloss.addColorStop(0.32, 'rgba(255, 255, 255, 0.08)');
  gloss.addColorStop(0.78, 'rgba(0, 0, 0, 0.14)');
  gloss.addColorStop(1, 'rgba(0, 0, 0, 0.38)');
  ctx.fillStyle = gloss;
  ctx.fillRect(ball.x - r, ball.y - r, r * 2, r * 2);

  // Increasing pocket-well shadow as ball drops deeper
  if (sinkDarkness > 0.01) {
    ctx.fillStyle = `rgba(2, 4, 8, ${sinkDarkness})`;
    ctx.fillRect(ball.x - r, ball.y - r, r * 2, r * 2);
  }

  ctx.restore();
}

// --- Aiming Guideline & Ghost Ball Preview (Normal 8-Ball Pool standard) ---
function drawAimGuide(
  ctx: CanvasRenderingContext2D,
  cue: BallState,
  balls: BallState[],
  angle: number,
  myGroup: BallGroup | null,
  cueAimStat: number,
  lengthSetting: 'short' | 'standard' | 'extended'
): void {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);

  // Standard & Extended aim rays always reach across the full table to the contact point (like normal 8-Ball Pool)
  const maxDist = lengthSetting === 'short' ? 220 + cueAimStat * 18 : 1150;

  let closestT = maxDist;
  let hitBall: BallState | null = null;

  // Ray-circle intersection against active object balls (radius = 2 * BALL_RADIUS)
  const hitRadius = BALL_RADIUS * 2;
  for (const b of balls) {
    if (b.id === 0 || b.pocketed) continue;
    const ocX = cue.x - b.x;
    const ocY = cue.y - b.y;
    const proj = ocX * dx + ocY * dy;
    const c = ocX * ocX + ocY * ocY - hitRadius * hitRadius;
    const disc = proj * proj - c;
    if (disc >= 0) {
      const t = -proj - Math.sqrt(disc);
      if (t > 0 && t < closestT) {
        closestT = t;
        hitBall = b;
      }
    }
  }

  // Clamp to table cushion boundaries if no ball hit sooner
  if (!hitBall) {
    const minX = BALL_RADIUS;
    const maxX = TABLE_WIDTH - BALL_RADIUS;
    const minY = BALL_RADIUS;
    const maxY = TABLE_HEIGHT - BALL_RADIUS;
    if (dx > 0.0001) closestT = Math.min(closestT, (maxX - cue.x) / dx);
    if (dx < -0.0001) closestT = Math.min(closestT, (minX - cue.x) / dx);
    if (dy > 0.0001) closestT = Math.min(closestT, (maxY - cue.y) / dy);
    if (dy < -0.0001) closestT = Math.min(closestT, (minY - cue.y) / dy);
  }

  const endX = cue.x + dx * closestT;
  const endY = cue.y + dy * closestT;

  // Check target legality
  let isIllegalTarget = false;
  if (hitBall && myGroup) {
    const remainingGroup = balls.some((b) => !b.pocketed && getBallGroup(b.id) === myGroup);
    const hitGrp = getBallGroup(hitBall.id);
    if (remainingGroup && hitGrp !== myGroup) {
      isIllegalTarget = true;
    } else if (!remainingGroup && hitBall.id !== 8) {
      isIllegalTarget = true;
    }
  }

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.68)';
  ctx.shadowBlur = 2.5;
  ctx.lineCap = 'round';

  // Main cue aiming line (crisp white like 8-Ball Pool)
  ctx.strokeStyle = isIllegalTarget ? 'rgba(239, 68, 68, 0.9)' : 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(cue.x, cue.y);
  ctx.lineTo(endX, endY);
  ctx.stroke();

  // Ghost ball circle
  ctx.strokeStyle = isIllegalTarget ? 'rgba(239, 68, 68, 0.95)' : 'rgba(255, 255, 255, 0.96)';
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.arc(endX, endY, BALL_RADIUS, 0, Math.PI * 2);
  ctx.stroke();

  // Target ball predicted path & cue tangent deflection stub (normal 8 Ball Pool length)
  if (hitBall && !isIllegalTarget) {
    const tx = hitBall.x - endX;
    const ty = hitBall.y - endY;
    const tLen = Math.hypot(tx, ty);
    if (tLen > 0.01) {
      const ux = tx / tLen;
      const uy = ty / tLen;
      const guideLen =
        lengthSetting === 'short'
          ? 24 + cueAimStat * 2.5
          : lengthSetting === 'extended'
            ? 120 + cueAimStat * 12
            : 44 + cueAimStat * 5.5;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(hitBall.x, hitBall.y);
      ctx.lineTo(hitBall.x + ux * guideLen, hitBall.y + uy * guideLen);
      ctx.stroke();

      // Short post-contact cue deflection line along tangent
      const dot = dx * ux + dy * uy;
      const defX = dx - dot * ux;
      const defY = dy - dot * uy;
      const defLen = Math.hypot(defX, defY);
      if (defLen > 0.05) {
        const cueStub = lengthSetting === 'extended' ? 48 + cueAimStat * 4 : 22 + cueAimStat * 2;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.moveTo(endX, endY);
        ctx.lineTo(endX + (defX / defLen) * cueStub, endY + (defY / defLen) * cueStub);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

// --- Custom Cue Skin Stick Renderer ---
function drawCueStick(
  ctx: CanvasRenderingContext2D,
  cueX: number,
  cueY: number,
  angle: number,
  power: number,
  cueId: string
): void {
  const skin = getCueSkin(cueId);
  const pullback = 18 + power * 78;
  const stickLen = 250;

  ctx.save();
  ctx.translate(cueX, cueY);
  ctx.rotate(angle);

  // Drop shadow under stick
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fillRect(-pullback - stickLen, 2, stickLen, 7);

  if (cueId === 'svb_carbon_premium') {
    // Tip & crisp white ferrule
    ctx.fillStyle = '#1E3A8A';
    ctx.fillRect(-pullback - 5, -2.2, 5, 4.4);
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(-pullback - 13, -2.4, 8, 4.8);

    // Matte carbon fiber shaft (-13 to -130)
    const carbonGrad = ctx.createLinearGradient(0, -4, 0, 4);
    carbonGrad.addColorStop(0, '#0C0E13');
    carbonGrad.addColorStop(0.35, '#2E3440');
    carbonGrad.addColorStop(0.75, '#151921');
    carbonGrad.addColorStop(1, '#090B0F');
    ctx.fillStyle = carbonGrad;
    ctx.beginPath();
    ctx.moveTo(-pullback - 13, -2.4);
    ctx.lineTo(-pullback - 130, -3.9);
    ctx.lineTo(-pullback - 130, 3.9);
    ctx.lineTo(-pullback - 13, 2.4);
    ctx.closePath();
    ctx.fill();

    // Brushed chrome joint collar (-130 to -137)
    const chromeGrad = ctx.createLinearGradient(0, -5, 0, 5);
    chromeGrad.addColorStop(0, '#64748B');
    chromeGrad.addColorStop(0.35, '#F8FAFC');
    chromeGrad.addColorStop(0.68, '#CBD5E1');
    chromeGrad.addColorStop(1, '#475569');
    ctx.fillStyle = chromeGrad;
    ctx.fillRect(-pullback - 137, -4.0, 7, 8.0);
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(-pullback - 134, -4.0, 1.2, 8.0);

    // Sapphire blue satin forearm (-137 to -186) + subtle signature mark
    const blueGrad = ctx.createLinearGradient(0, -5, 0, 5);
    blueGrad.addColorStop(0, '#123258');
    blueGrad.addColorStop(0.35, '#3B82C4');
    blueGrad.addColorStop(0.7, '#1D518A');
    blueGrad.addColorStop(1, '#0E2542');
    ctx.fillStyle = blueGrad;
    ctx.beginPath();
    ctx.moveTo(-pullback - 137, -4.0);
    ctx.lineTo(-pullback - 186, -4.5);
    ctx.lineTo(-pullback - 186, 4.5);
    ctx.lineTo(-pullback - 137, 4.0);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-pullback - 170, 0.5);
    ctx.lineTo(-pullback - 153, -0.5);
    ctx.stroke();

    // Upper chrome ring (-186 to -190)
    ctx.fillStyle = chromeGrad;
    ctx.fillRect(-pullback - 190, -4.5, 4, 9.0);

    // Textured black wrap (-190 to -228)
    ctx.fillStyle = '#12151B';
    ctx.fillRect(-pullback - 228, -4.7, 38, 9.4);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.fillRect(-pullback - 227, -2.5, 36, 1);

    // Lower chrome ring (-228 to -232)
    ctx.fillStyle = chromeGrad;
    ctx.fillRect(-pullback - 232, -4.7, 4, 9.4);

    // Sapphire blue butt sleeve (-232 to -243)
    ctx.fillStyle = blueGrad;
    ctx.fillRect(-pullback - 243, -4.9, 11, 9.8);

    // Polished chrome butt cap (-243 to -248) + black bumper (-248 to -250)
    ctx.fillStyle = chromeGrad;
    ctx.fillRect(-pullback - 248, -5.0, 5, 10.0);
    ctx.fillStyle = '#090B0F';
    ctx.fillRect(-pullback - stickLen, -4.2, 2.5, 8.4);

    ctx.restore();
    return;
  }

  // Tip
  ctx.fillStyle = skin.colors.tip;
  ctx.fillRect(-pullback - 5, -2.2, 5, 4.4);

  // Ferrule
  ctx.fillStyle = skin.colors.ferrule;
  ctx.fillRect(-pullback - 15, -2.5, 10, 5);

  // Shaft
  ctx.fillStyle = skin.colors.shaft;
  ctx.beginPath();
  ctx.moveTo(-pullback - 15, -2.5);
  ctx.lineTo(-pullback - 135, -4);
  ctx.lineTo(-pullback - 135, 4);
  ctx.lineTo(-pullback - 15, 2.5);
  ctx.closePath();
  ctx.fill();

  // Inlay collar
  ctx.fillStyle = skin.colors.inlay;
  ctx.fillRect(-pullback - 141, -4.2, 6, 8.4);

  // Wrap grip
  ctx.fillStyle = skin.colors.wrap;
  ctx.fillRect(-pullback - 195, -4.5, 54, 9);

  // Butt
  ctx.fillStyle = skin.colors.butt;
  ctx.beginPath();
  ctx.moveTo(-pullback - 195, -4.5);
  ctx.lineTo(-pullback - stickLen, -5.2);
  ctx.lineTo(-pullback - stickLen, 5.2);
  ctx.lineTo(-pullback - 195, 4.5);
  ctx.closePath();
  ctx.fill();

  // Butt inlay cap
  ctx.fillStyle = skin.colors.inlay;
  ctx.fillRect(-pullback - stickLen, -5.2, 7, 10.4);

  ctx.restore();
}

// --- Owner-Exclusive Trajectory & Next Ball Resting Position Predictor ---
function drawOwnerPrediction(ctx: CanvasRenderingContext2D, pred: ShotPrediction): void {
  ctx.save();

  // 1. Target & secondary object ball trails + next resting spot
  for (const trail of pred.targetTrails) {
    const { base } = getBallColor(trail.id);
    if (trail.path.length > 1) {
      ctx.save();
      ctx.strokeStyle = trail.pocketed ? 'rgba(92, 158, 126, 0.72)' : 'rgba(242, 237, 230, 0.38)';
      ctx.lineWidth = trail.pocketed ? 2 : 1.3;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(trail.path[0].x, trail.path[0].y);
      for (let i = 1; i < trail.path.length; i++) {
        ctx.lineTo(trail.path[i].x, trail.path[i].y);
      }
      ctx.stroke();
      ctx.restore();
    }

    if (trail.pocketed) {
      const px = trail.pocketX ?? trail.endX;
      const py = trail.pocketY ?? trail.endY;
      ctx.save();
      ctx.strokeStyle = '#7BC09D';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(px, py, BALL_RADIUS + 6, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#111216';
      roundRect(ctx, px - 22, py - BALL_RADIUS - 22, 44, 15, 4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(123, 192, 157, 0.7)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#7BC09D';
      ctx.font = 'bold 9px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`IN #${trail.id}`, px, py - BALL_RADIUS - 14.5);
      ctx.restore();
    } else {
      // Exact resting position ghost ball
      ctx.save();
      ctx.fillStyle = 'rgba(17, 18, 22, 0.48)';
      ctx.strokeStyle = base;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(trail.endX, trail.endY, BALL_RADIUS, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#F2EDE6';
      ctx.font = '700 9px "Chakra Petch", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(trail.id), trail.endX, trail.endY + 0.5);
      ctx.restore();
    }
  }

  // 2. Full cue ball trajectory (curved spin + rebounds)
  if (pred.cuePath.length > 1) {
    ctx.save();
    ctx.strokeStyle = pred.cueFinal.scratch
      ? 'rgba(244, 63, 94, 0.85)'
      : 'rgba(216, 184, 120, 0.82)';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(pred.cuePath[0].x, pred.cuePath[0].y);
    for (let i = 1; i < pred.cuePath.length; i++) {
      ctx.lineTo(pred.cuePath[i].x, pred.cuePath[i].y);
    }
    ctx.stroke();
    ctx.restore();
  }

  // 3. Exact cue ball next resting position (or SCRATCH warning)
  const cf = pred.cueFinal;
  ctx.save();
  ctx.strokeStyle = cf.scratch ? '#FB7185' : '#D8B878';
  ctx.fillStyle = cf.scratch ? 'rgba(244, 63, 94, 0.2)' : 'rgba(216, 184, 120, 0.16)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cf.x, cf.y, BALL_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = cf.scratch ? '#FB7185' : '#D8B878';
  ctx.font = 'bold 8.5px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(cf.scratch ? 'FOUL' : 'CUE', cf.x, cf.y + 0.5);
  ctx.restore();

  ctx.restore();
}
