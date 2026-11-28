import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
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
  cloneBalls,
  getBallColor,
  getCueSkin,
  getHitFxSkin,
  getLowestActiveBallId,
  getTableTheme,
  isValidCuePlacement,
  stepPhysicsFrame,
} from '../shared/billiard';
import type { GameType } from '../shared/billiard';
import type { VisualSettings } from '../types/game';
import { soundEngine } from '../utils/audio';

export type CameraPreset = 'cue' | 'arena' | 'top';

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

export interface BilliardCanvasProps {
  balls: BallState[];
  gameType: GameType;
  isMyTurn: boolean;
  canShoot: boolean;
  myGroup: BallGroup | null;
  isBreakShot: boolean;
  ballInHand: boolean;
  equippedCueId: string;
  equippedFxId: string;
  spin: { x: number; y: number };
  externalPower: number;
  isExternalPulling: boolean;
  aimGuideLength: 'short' | 'standard' | 'extended';
  aimLocked?: boolean;
  spinControlActive?: boolean;
  jumpMode: boolean;
  cameraPreset: CameraPreset;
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
  onToggleJumpMode?: () => void;
  onOwnerAimPreview?: (angle: number, power: number, cueBallPos?: { x: number; y: number }) => void;
  onShotCallout?: (text: string, tone: 'gold' | 'emerald' | 'cyan') => void;
  onAnimationComplete: () => void;
}

const SCALE = 0.01;
const WORLD_W = TABLE_WIDTH * SCALE; // 10
const WORLD_H = TABLE_HEIGHT * SCALE; // 5
const BALL_R = BALL_RADIUS * SCALE; // 0.135
const RAIL_W = 0.56;
const RAIL_H = 0.24;

function physToWorldX(px: number): number {
  return (px - TABLE_WIDTH * 0.5) * SCALE;
}
function physToWorldZ(py: number): number {
  return (py - TABLE_HEIGHT * 0.5) * SCALE;
}
function physToWorldY(pz = 0): number {
  return Math.max(0, pz) * SCALE + BALL_R;
}
function worldToPhysX(wx: number): number {
  return wx / SCALE + TABLE_WIDTH * 0.5;
}
function worldToPhysY(wz: number): number {
  return wz / SCALE + TABLE_HEIGHT * 0.5;
}

// Pre-allocated scratch math objects (zero allocations in frame loop)
const _v1 = new THREE.Vector3();
const _axis = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _qStep = new THREE.Quaternion();
const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _feltPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _planeHit = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (!dbg) return false;
    const renderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /swiftshader|llvmpipe|softpipe|software|mesa offscreen|basic render/i.test(renderer);
  } catch {
    return false;
  }
}

function createFeltTexture(theme: TableTheme): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 1024;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createRadialGradient(1024, 512, 80, 1024, 512, 1240);
  grad.addColorStop(0, theme.feltCenter);
  grad.addColorStop(0.65, theme.feltMid);
  grad.addColorStop(1, theme.feltEdge);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 2048, 1024);

  // Fast micro-woven worsted wool pattern tile (crisp HD cloth grain)
  const tile = document.createElement('canvas');
  tile.width = 32;
  tile.height = 32;
  const tctx = tile.getContext('2d')!;
  for (let y = 0; y < 32; y += 2) {
    for (let x = 0; x < 32; x += 2) {
      const alt = ((x + y) & 2) === 0;
      tctx.fillStyle = alt ? 'rgba(255,255,255,0.016)' : 'rgba(0,0,0,0.022)';
      tctx.fillRect(x, y, 1, 1);
    }
  }
  const pat = ctx.createPattern(tile, 'repeat');
  if (pat) {
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, 2048, 1024);
  }

  // Head string (baulk line) at x = 250 / 1000 -> 512
  ctx.strokeStyle = 'rgba(255,255,255,0.24)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(512, 18);
  ctx.lineTo(512, 1006);
  ctx.stroke();

  // Head spot & foot spot
  ctx.fillStyle = 'rgba(255,255,255,0.32)';
  ctx.beginPath();
  ctx.arc(512, 512, 8, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(Math.round(0.72 * 2048), 512, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.48)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(Math.round(0.72 * 2048), 512, 16, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function createWoodTexture(railTop: string, railMid: string, railBottom: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, railTop);
  grad.addColorStop(0.5, railMid);
  grad.addColorStop(1, railBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 2.5;
  for (let y = 6; y < 512; y += 12) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(320, y + ((y % 3) - 1) * 9, 680, y - ((y % 4) - 1.5) * 8, 1024, y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,215,170,0.05)';
  ctx.lineWidth = 1.5;
  for (let y = 10; y < 512; y += 18) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(360, y - ((y % 5) - 2) * 6, 700, y + ((y % 3) - 1) * 7, 1024, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function createBallTexture(id: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const { base, stripe } = getBallColor(id);

  if (id === 0) {
    ctx.fillStyle = '#FAF8F4';
    ctx.fillRect(0, 0, 512, 256);
    // Pro Cup style crisp red spin indicator dots
    ctx.fillStyle = '#DC2626';
    const spots = [
      [128, 128],
      [384, 128],
      [256, 44],
      [256, 212],
      [0, 128],
      [512, 128],
    ];
    for (const [sx, sy] of spots) {
      ctx.beginPath();
      ctx.arc(sx, sy, 12, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (stripe) {
    ctx.fillStyle = '#FAF8F4';
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = base;
    ctx.fillRect(0, 62, 512, 132);
    // Subtle dark pinstripe border for crisp stripe separation
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(0, 61, 512, 2);
    ctx.fillRect(0, 193, 512, 2);
  } else {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 512, 256);
  }

  if (id !== 0) {
    const centers = [128, 384];
    for (const cx of centers) {
      ctx.fillStyle = '#FCFBF8';
      ctx.beginPath();
      ctx.arc(cx, 128, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(15,23,42,0.28)';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.fillStyle = '#0F172A';
      ctx.font = '800 44px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(id), cx, 130);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.66)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function createPocketLeatherTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#020203');
  grad.addColorStop(0.45, '#07080A');
  grad.addColorStop(0.82, '#111216');
  grad.addColorStop(1, '#18191E');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle dark leather grain & pocket net ribs inside the deep pocket gullet
  for (let y = 0; y < 256; y += 8) {
    ctx.strokeStyle = y % 16 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  for (let x = 0; x < 256; x += 16) {
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createGarageFloorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1E242E';
  ctx.fillRect(0, 0, 1024, 1024);

  // Subtle concrete tile grid & epoxy micro-flecks
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 1024; i += 128) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 1024);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(1024, i);
    ctx.stroke();
  }
  for (let i = 0; i < 1600; i++) {
    const x = (i * 197) % 1024;
    const y = (i * 353) % 1024;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.09)';
    ctx.fillRect(x, y, 2, 2);
  }
  // Subtle yellow parking bay lines near top-right zone
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.38)';
  ctx.lineWidth = 6;
  ctx.strokeRect(580, 120, 340, 380);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

interface BurstParticle3D {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export const BilliardCanvas: React.FC<BilliardCanvasProps> = (props) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const isSoftwareGlRef = useRef<boolean>(false);

  // Persistent aiming & animation refs accessed inside the Three.js loop
  const aimAngleRef = useRef<number>(0);
  const freeYawOffsetRef = useRef<number>(0);
  const camPitchOffsetRef = useRef<number>(0);
  const lastLocalCuePosRef = useRef<{ x: number; y: number } | null>(null);
  const currentBallsRef = useRef<BallState[]>(cloneBalls(props.balls));
  const lastHandledAnimKeyRef = useRef<number>(0);
  const lastAutoAimKeyRef = useRef<string>('');

  // Sync incoming balls snapshot when no local animation is running
  useEffect(() => {
    if (!props.pendingAnimation) {
      currentBallsRef.current = cloneBalls(props.balls);
    }
  }, [props.balls, props.pendingAnimation]);

  // Dynamically apply DPR quality setting if player switches Eco / Auto / Ultra
  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    if (isSoftwareGlRef.current) {
      renderer.setPixelRatio(1);
      return;
    }
    const dprCap = props.visualSettings.performanceMode === 'eco' ? 1.25 : 2;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
  }, [props.visualSettings.performanceMode]);

  // Point cue toward lowest/first target automatically on turn start, break, or rack change
  useEffect(() => {
    if (!props.isMyTurn || props.pendingAnimation) return;
    const cue = props.balls.find((b) => b.id === 0);
    if (!cue || cue.pocketed) return;

    const lowestId = props.gameType === '9BALL' ? getLowestActiveBallId(props.balls) : null;
    const activeCount = props.balls.filter((b) => !b.pocketed && b.id !== 0).length;
    const autoKey = `${props.isMyTurn}_${props.isBreakShot}_${props.gameType}_${props.myGroup ?? 'none'}_${lowestId ?? 'none'}_${activeCount}`;
    if (lastAutoAimKeyRef.current === autoKey) return;
    lastAutoAimKeyRef.current = autoKey;
    freeYawOffsetRef.current = 0;

    if (props.isBreakShot) {
      aimAngleRef.current = 0;
      return;
    }
    const target =
      lowestId !== null
        ? props.balls.find((b) => b.id === lowestId)
        : props.balls.find(
            (b) =>
              !b.pocketed &&
              b.id !== 0 &&
              (props.myGroup
                ? props.myGroup === 'SOLIDS'
                  ? b.id >= 1 && b.id <= 7
                  : b.id >= 9 && b.id <= 15
                : b.id !== 8)
          ) ?? props.balls.find((b) => !b.pocketed && b.id !== 0);
    if (target) {
      aimAngleRef.current = Math.atan2(target.y - cue.y, target.x - cue.x);
    }
  }, [props.isMyTurn, props.isBreakShot, props.gameType, props.myGroup, props.pendingAnimation, props.balls]);

  // Track external power slider release to fire a shot
  const prevExternalPullRef = useRef(props.isExternalPulling);
  const prevExternalPowerRef = useRef(props.externalPower);
  const fireRequestedPowerRef = useRef<number | null>(null);

  useEffect(() => {
    const wasPulling = prevExternalPullRef.current;
    const prevPow = prevExternalPowerRef.current;
    prevExternalPullRef.current = props.isExternalPulling;
    prevExternalPowerRef.current = props.externalPower;

    if (wasPulling && !props.isExternalPulling) {
      if (prevPow >= 0.045 && props.isMyTurn && !props.pendingAnimation) {
        fireRequestedPowerRef.current = Math.min(1, prevPow);
      } else {
        props.onPowerPreviewChange(0);
      }
    }
  }, [props.isExternalPulling, props.externalPower, props.isMyTurn, props.pendingAnimation]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    isSoftwareGlRef.current = isSoftwareGl;
    const dprCap =
      propsRef.current.visualSettings.performanceMode === 'eco' ? 1.25 : 2;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    rendererRef.current = renderer;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, dprCap));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const loungeBgColor = new THREE.Color('#140F0C');
    const garageBgColor = new THREE.Color('#131820');
    let currentArenaScene: 'lounge' | 'garage' =
      propsRef.current.visualSettings.arenaScene === 'lounge' ? 'lounge' : 'garage';

    const scene = new THREE.Scene();
    scene.background = currentArenaScene === 'garage' ? garageBgColor : loungeBgColor;
    scene.fog = new THREE.Fog(
      currentArenaScene === 'garage' ? '#131820' : '#16100C',
      12,
      30
    );

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;

    const camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.1, 45);
    camera.position.set(-5.8, 2.25, 0);
    camera.lookAt(0.4, 0.12, 0);

    // Three-point warm lounge / crisp showroom lighting
    const hemiLight = new THREE.HemisphereLight(
      currentArenaScene === 'garage' ? '#DCE8FA' : '#C7D9F2',
      currentArenaScene === 'garage' ? '#1E242E' : '#2E1F14',
      0.78
    );
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFF5E4', 1.9);
    keyLight.position.set(1.2, 6.8, 1.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 14;
    keyLight.shadow.camera.left = -5.8;
    keyLight.shadow.camera.right = 5.8;
    keyLight.shadow.camera.top = 3.2;
    keyLight.shadow.camera.bottom = -3.2;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.015;
    scene.add(keyLight);

    const poolLampSpot1 = new THREE.PointLight(
      currentArenaScene === 'garage' ? '#F1F5F9' : '#FFF0C8',
      9.5,
      16,
      1.6
    );
    poolLampSpot1.position.set(-2.2, 3.6, 0);
    scene.add(poolLampSpot1);

    const poolLampSpot2 = new THREE.PointLight(
      currentArenaScene === 'garage' ? '#F1F5F9' : '#FFF0C8',
      9.5,
      16,
      1.6
    );
    poolLampSpot2.position.set(2.2, 3.6, 0);
    scene.add(poolLampSpot2);

    const rimLight = new THREE.DirectionalLight('#93C5FD', 0.54);
    rimLight.position.set(-5, 3, -5);
    scene.add(rimLight);

    // Track disposable resources
    const disposableGeometries: THREE.BufferGeometry[] = [];
    const disposableMaterials: THREE.Material[] = [];
    const disposableTextures: THREE.Texture[] = [];

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      disposableGeometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      disposableMaterials.push(m);
      return m;
    };
    const trackTex = <T extends THREE.Texture>(t: T): T => {
      disposableTextures.push(t);
      return t;
    };

    const maxAniso = Math.min(16, renderer.capabilities.getMaxAnisotropy());

    // ==================== 1. LUXURY LOUNGE ROOM ENVIRONMENT ====================
    const loungeGroup = new THREE.Group();
    loungeGroup.visible = currentArenaScene === 'lounge';
    scene.add(loungeGroup);

    const floorMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#1F1611', roughness: 0.85, metalness: 0.05 })
    );
    const floor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(36, 32)), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -2.65;
    floor.receiveShadow = true;
    loungeGroup.add(floor);

    const wallMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#271A13', roughness: 0.88, metalness: 0.04 })
    );
    const wainscotMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#19100C', roughness: 0.72, metalness: 0.08 })
    );
    const trimWoodMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#3B2316', roughness: 0.52, metalness: 0.1 })
    );

    const wallSpecs: [number, number, number, number][] = [
      [0, -10.5, 0, 32],
      [0, 10.5, Math.PI, 32],
      [12.5, 0, -Math.PI / 2, 26],
      [-12.5, 0, Math.PI / 2, 26],
    ];
    for (const [wx, wz, ry, width] of wallSpecs) {
      const w = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(width, 9)), wallMat);
      w.position.set(wx, 1.8, wz);
      w.rotation.y = ry;
      loungeGroup.add(w);

      const panel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(width, 2.4, 0.08)), wainscotMat);
      panel.position.set(wx, -1.45, wz);
      panel.rotation.y = ry;
      loungeGroup.add(panel);

      const railLedge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(width, 0.12, 0.18)), trimWoodMat);
      railLedge.position.set(wx, -0.22, wz);
      railLedge.rotation.y = ry;
      loungeGroup.add(railLedge);
    }

    // Bar stools along walls
    const stoolSeatMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#3A2319', roughness: 0.55, metalness: 0.08 })
    );
    const stoolLegMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#18181B', roughness: 0.42, metalness: 0.68 })
    );
    const stoolPositions: [number, number][] = [
      [8.6, -5.8],
      [8.6, -3.2],
      [8.6, -0.6],
      [3.8, -8.3],
      [6.4, -8.3],
      [-8.6, -5.2],
    ];
    const seatGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.44, 0.14, 24));
    const legGeo = trackGeo(new THREE.CylinderGeometry(0.035, 0.03, 1.95, 10));
    const ringGeo = trackGeo(new THREE.TorusGeometry(0.29, 0.025, 10, 24));
    for (const [sx, sz] of stoolPositions) {
      const stool = new THREE.Group();
      stool.position.set(sx, -2.65, sz);
      const seat = new THREE.Mesh(seatGeo, stoolSeatMat);
      seat.position.y = 1.95;
      stool.add(seat);
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + 0.4;
        const leg = new THREE.Mesh(legGeo, stoolLegMat);
        leg.position.set(Math.cos(a) * 0.25, 0.96, Math.sin(a) * 0.25);
        leg.rotation.z = Math.cos(a) * -0.06;
        leg.rotation.x = Math.sin(a) * 0.06;
        stool.add(leg);
      }
      const footRing = new THREE.Mesh(ringGeo, stoolLegMat);
      footRing.rotation.x = Math.PI / 2;
      footRing.position.y = 0.68;
      stool.add(footRing);
      loungeGroup.add(stool);
    }

    // Overhead suspended brass parlor lamp shades (hidden automatically when Top camera is active!)
    const loungeOverheadLamps = new THREE.Group();
    loungeGroup.add(loungeOverheadLamps);
    const shadeMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#1A3B2B', roughness: 0.32, metalness: 0.45 })
    );
    const brassMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#D8B878', roughness: 0.24, metalness: 0.85 })
    );
    for (const lx of [-2.0, 2.0]) {
      const shade = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.95, 0.52, 28, 1, true)), shadeMat);
      shade.position.set(lx, 4.3, 0);
      loungeOverheadLamps.add(shade);
      const rod = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.03, 0.03, 2.0, 12)), brassMat);
      rod.position.set(lx, 5.4, 0);
      loungeOverheadLamps.add(rod);
    }

    // ==================== 2. CAR GARAGE SHOWROOM ENVIRONMENT (3D Garage + Sports Car) ====================
    const garageGroup = new THREE.Group();
    garageGroup.visible = currentArenaScene === 'garage';
    scene.add(garageGroup);

    const garageFloorTex = trackTex(createGarageFloorTexture());
    garageFloorTex.anisotropy = maxAniso;
    const garageFloorMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: garageFloorTex,
        roughness: 0.34,
        metalness: 0.14,
      })
    );
    const garageFloor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(36, 32)), garageFloorMat);
    garageFloor.rotation.x = -Math.PI / 2;
    garageFloor.position.y = -2.65;
    garageFloor.receiveShadow = true;
    garageGroup.add(garageFloor);

    const garageWallMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#222834', roughness: 0.82, metalness: 0.1 })
    );
    const garageSteelMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#333C4A', roughness: 0.36, metalness: 0.72 })
    );
    const garageBaseMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#151921', roughness: 0.65, metalness: 0.2 })
    );
    const garageLedMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#F8FAFC',
        emissive: '#E0F2FE',
        emissiveIntensity: 1.4,
        roughness: 0.2,
      })
    );

    const garageWallSpecs: [number, number, number, number][] = [
      [0, -11.5, 0, 32],
      [0, 11.5, Math.PI, 32],
      [13.5, 0, -Math.PI / 2, 26],
      [-13.5, 0, Math.PI / 2, 26],
    ];
    for (const [wx, wz, ry, width] of garageWallSpecs) {
      const w = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(width, 9.5)), garageWallMat);
      w.position.set(wx, 2.0, wz);
      w.rotation.y = ry;
      garageGroup.add(w);

      const dado = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(width, 2.1, 0.1)), garageBaseMat);
      dado.position.set(wx, -1.6, wz);
      dado.rotation.y = ry;
      garageGroup.add(dado);

      const stripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(width, 0.08, 0.14)), garageSteelMat);
      stripe.position.set(wx, -0.52, wz);
      stripe.rotation.y = ry;
      garageGroup.add(stripe);
    }

    // Steel structural I-beam columns around garage perimeter
    const beamColGeo = trackGeo(new THREE.BoxGeometry(0.28, 9.2, 0.28));
    for (const [bx, bz] of [
      [-13.2, -11.2],
      [0, -11.2],
      [13.2, -11.2],
      [-13.2, 0],
      [13.2, 0],
      [-13.2, 11.2],
      [13.2, 11.2],
    ]) {
      const col = new THREE.Mesh(beamColGeo, garageSteelMat);
      col.position.set(bx, 1.9, bz);
      garageGroup.add(col);
    }

    // Sectional Roll-Up Garage Door on back wall
    const doorGroup = new THREE.Group();
    doorGroup.position.set(5.4, -2.65, -11.35);
    const doorPanelMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#2B3240', roughness: 0.48, metalness: 0.38 })
    );
    const doorGlassMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#93C5FD',
        emissive: '#38BDF8',
        emissiveIntensity: 0.28,
        roughness: 0.18,
        metalness: 0.2,
      })
    );
    for (let row = 0; row < 5; row++) {
      const panel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.6, 0.88, 0.12)), doorPanelMat);
      panel.position.set(0, 0.48 + row * 0.94, 0);
      doorGroup.add(panel);
      if (row === 3) {
        for (let wx = -2.4; wx <= 2.4; wx += 1.6) {
          const win = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.15, 0.42, 0.15)), doorGlassMat);
          win.position.set(wx, 0.48 + row * 0.94, 0.01);
          doorGroup.add(win);
        }
      }
    }
    const doorFrameLeft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 5.1, 0.22)), garageSteelMat);
    doorFrameLeft.position.set(-3.92, 2.55, 0.04);
    doorGroup.add(doorFrameLeft);
    const doorFrameRight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 5.1, 0.22)), garageSteelMat);
    doorFrameRight.position.set(3.92, 2.55, 0.04);
    doorGroup.add(doorFrameRight);
    garageGroup.add(doorGroup);

    // Red Mechanic Rolling Tool Chest & Wall Pegboard (left bay)
    const toolChest = new THREE.Group();
    toolChest.position.set(-11.4, -2.65, -4.6);
    toolChest.rotation.y = Math.PI / 2;
    const toolRedMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#B91C1C', roughness: 0.3, metalness: 0.45 })
    );
    const chromeMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.2, metalness: 0.92 })
    );
    const chestBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 1.65, 0.95)), toolRedMat);
    chestBody.position.y = 0.98;
    toolChest.add(chestBody);
    const chestTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.66, 0.09, 1.0)), garageBaseMat);
    chestTop.position.y = 1.84;
    toolChest.add(chestTop);
    for (let d = 0; d < 4; d++) {
      const handle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 0.04, 0.06)), chromeMat);
      handle.position.set(0, 0.48 + d * 0.34, 0.5);
      toolChest.add(handle);
    }
    const casterGeo = trackGeo(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 12));
    casterGeo.rotateZ(Math.PI / 2);
    for (const [cx, cz] of [[-1.1, -0.35], [1.1, -0.35], [-1.1, 0.35], [1.1, 0.35]]) {
      const w = new THREE.Mesh(casterGeo, garageBaseMat);
      w.position.set(cx, 0.09, cz);
      toolChest.add(w);
    }
    garageGroup.add(toolChest);

    // Tire & Alloy Rim Storage Rack (left wall)
    const tireRack = new THREE.Group();
    tireRack.position.set(-11.6, -2.65, 2.2);
    tireRack.rotation.y = Math.PI / 2;
    const tireMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#14161A', roughness: 0.88, metalness: 0.04 })
    );
    const rackPostGeo = trackGeo(new THREE.BoxGeometry(0.08, 2.2, 0.08));
    for (const [rx, rz] of [[-1.15, -0.36], [1.15, -0.36], [-1.15, 0.36], [1.15, 0.36]]) {
      const post = new THREE.Mesh(rackPostGeo, garageSteelMat);
      post.position.set(rx, 1.1, rz);
      tireRack.add(post);
    }
    const rackTireGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 0.32, 22));
    rackTireGeo.rotateZ(Math.PI / 2);
    const rackRimGeo = trackGeo(new THREE.CylinderGeometry(0.25, 0.25, 0.34, 16));
    rackRimGeo.rotateZ(Math.PI / 2);
    for (const tx of [-0.62, 0, 0.62]) {
      const rt = new THREE.Mesh(rackTireGeo, tireMat);
      rt.position.set(tx, 1.35, 0);
      tireRack.add(rt);
      const rr = new THREE.Mesh(rackRimGeo, chromeMat);
      rr.position.set(tx, 1.35, 0);
      tireRack.add(rr);
    }
    garageGroup.add(tireRack);

    // Composite 10-Part 3D Sports Car parked in Showroom Bay (clearly visible without blocking cameras!)
    const carGroup = new THREE.Group();
    carGroup.position.set(8.8, -2.65, -6.1);
    carGroup.rotation.y = -0.64;
    garageGroup.add(carGroup);

    const carPaintMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#1D4ED8',
        roughness: 0.16,
        metalness: 0.72,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
      })
    );
    const carGlassMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#090E18',
        roughness: 0.08,
        metalness: 0.18,
        clearcoat: 1.0,
      })
    );
    const carCarbonMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#11141B', roughness: 0.42, metalness: 0.28 })
    );
    const carHeadlightMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#F8FAFC',
        emissive: '#BAE6FD',
        emissiveIntensity: 1.8,
        roughness: 0.12,
      })
    );
    const carTaillightMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#EF4444',
        emissive: '#DC2626',
        emissiveIntensity: 1.6,
        roughness: 0.18,
      })
    );
    const caliperMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#DC2626', roughness: 0.35, metalness: 0.4 })
    );

    // Car contact shadow
    const carShadow = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(5.8, 3.0)),
      trackMat(new THREE.MeshBasicMaterial({ map: trackTex(createContactShadowTexture()), transparent: true, depthWrite: false, opacity: 0.85 }))
    );
    carShadow.rotation.x = -Math.PI / 2;
    carShadow.position.y = 0.012;
    carGroup.add(carShadow);

    // 1) Lower sculpted coupe hull (ExtrudeGeometry along X side profile, centered in Z)
    const carBodyShape = new THREE.Shape();
    carBodyShape.moveTo(-2.35, 0.22);
    carBodyShape.lineTo(2.22, 0.22);
    carBodyShape.lineTo(2.38, 0.42);
    carBodyShape.lineTo(2.32, 0.72);
    carBodyShape.quadraticCurveTo(1.85, 0.94, 1.05, 0.96);
    carBodyShape.lineTo(-1.15, 1.02);
    carBodyShape.lineTo(-2.22, 1.04);
    carBodyShape.lineTo(-2.38, 0.78);
    carBodyShape.lineTo(-2.35, 0.22);
    carBodyShape.closePath();

    const carHullGeo = trackGeo(
      new THREE.ExtrudeGeometry(carBodyShape, {
        depth: 1.92,
        bevelEnabled: true,
        bevelThickness: 0.14,
        bevelSize: 0.08,
        bevelSegments: 3,
      })
    );
    carHullGeo.translate(0, 0, -0.96);
    const carHull = new THREE.Mesh(carHullGeo, carPaintMat);
    carHull.castShadow = !isSoftwareGl;
    carHull.receiveShadow = true;
    carGroup.add(carHull);

    // 2) Fastback tinted glass cabin
    const cabinShape = new THREE.Shape();
    cabinShape.moveTo(-1.42, 0.96);
    cabinShape.lineTo(1.06, 0.92);
    cabinShape.quadraticCurveTo(0.68, 1.44, 0.12, 1.46);
    cabinShape.lineTo(-0.52, 1.46);
    cabinShape.quadraticCurveTo(-1.08, 1.38, -1.42, 0.96);
    cabinShape.closePath();
    const cabinGeo = trackGeo(
      new THREE.ExtrudeGeometry(cabinShape, {
        depth: 1.56,
        bevelEnabled: true,
        bevelThickness: 0.1,
        bevelSize: 0.05,
        bevelSegments: 2,
      })
    );
    cabinGeo.translate(0, 0, -0.78);
    const carCabin = new THREE.Mesh(cabinGeo, carGlassMat);
    carGroup.add(carCabin);

    // 3) Roof paint cap
    const roofCap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 0.06, 1.44)), carPaintMat);
    roofCap.position.set(-0.2, 1.51, 0);
    carGroup.add(roofCap);

    // 4) Front carbon splitter & rear diffuser
    const frontSplitter = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.45, 0.06, 2.08)), carCarbonMat);
    frontSplitter.position.set(2.24, 0.2, 0);
    carGroup.add(frontSplitter);
    const rearDiffuser = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.14, 1.98)), carCarbonMat);
    rearDiffuser.position.set(-2.26, 0.25, 0);
    carGroup.add(rearDiffuser);

    // 5) GT Rear Carbon Spoiler Wing
    const wingBlade = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.34, 0.045, 2.02)), carCarbonMat);
    wingBlade.position.set(-2.12, 1.38, 0);
    wingBlade.rotation.z = -0.14;
    carGroup.add(wingBlade);
    for (const wz of [-0.55, 0.55]) {
      const pylon = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.34, 0.05)), carCarbonMat);
      pylon.position.set(-2.08, 1.2, wz);
      carGroup.add(pylon);
    }

    // 6) LED Headlights, Tail-light bar & Twin Chrome Exhausts
    for (const hz of [-0.72, 0.72]) {
      const hl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.11, 0.36)), carHeadlightMat);
      hl.position.set(2.36, 0.62, hz);
      carGroup.add(hl);
    }
    const tailBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.09, 1.72)), carTaillightMat);
    tailBar.position.set(-2.4, 0.84, 0);
    carGroup.add(tailBar);
    const exhaustGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.065, 0.18, 14));
    exhaustGeo.rotateZ(Math.PI / 2);
    for (const ez of [-0.55, -0.38, 0.38, 0.55]) {
      const ex = new THREE.Mesh(exhaustGeo, chromeMat);
      ex.position.set(-2.42, 0.28, ez);
      carGroup.add(ex);
    }

    // 7) 4 Performance Wheels (Tire + Metallic Multi-Spoke Rim + Red Caliper)
    const wheelTireGeo = trackGeo(new THREE.CylinderGeometry(0.41, 0.41, 0.3, 28));
    wheelTireGeo.rotateX(Math.PI / 2);
    const wheelRimGeo = trackGeo(new THREE.CylinderGeometry(0.27, 0.27, 0.31, 18));
    wheelRimGeo.rotateX(Math.PI / 2);
    const wheelHubGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 0.33, 12));
    wheelHubGeo.rotateX(Math.PI / 2);
    const caliperGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.22, 0.14));

    for (const [wx, wz] of [[1.48, -1.0], [1.48, 1.0], [-1.42, -1.0], [-1.42, 1.0]]) {
      const wheel = new THREE.Group();
      wheel.position.set(wx, 0.41, wz);
      const tMesh = new THREE.Mesh(wheelTireGeo, tireMat);
      tMesh.castShadow = !isSoftwareGl;
      wheel.add(tMesh);
      const rMesh = new THREE.Mesh(wheelRimGeo, chromeMat);
      wheel.add(rMesh);
      const hMesh = new THREE.Mesh(wheelHubGeo, carCarbonMat);
      wheel.add(hMesh);
      const cMesh = new THREE.Mesh(caliperGeo, caliperMat);
      cMesh.position.set(-0.14, 0.06, wz > 0 ? 0.08 : -0.08);
      wheel.add(cMesh);
      carGroup.add(wheel);
    }

    // Garage Car Bay Overhead LED Light & Spotlight (stays on in Top View since it's over car bay, not table!)
    const carBayLedBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.4, 0.08, 0.26)), garageLedMat);
    carBayLedBar.position.set(8.6, 3.6, -6.1);
    carBayLedBar.rotation.y = -0.64;
    garageGroup.add(carBayLedBar);
    const garageCarSpot = new THREE.PointLight('#E0F2FE', 8.5, 16, 1.5);
    garageCarSpot.position.set(7.2, 2.2, -4.4);
    garageGroup.add(garageCarSpot);

    // Garage Overhead Table LED Light Canopy (automatically hidden on Top Camera View!)
    const garageOverheadLamps = new THREE.Group();
    garageGroup.add(garageOverheadLamps);
    const canopyMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#11151C', roughness: 0.4, metalness: 0.72 })
    );
    const canopyFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.6, 0.09, 1.35)), canopyMat);
    canopyFrame.position.set(0, 4.45, 0);
    garageOverheadLamps.add(canopyFrame);
    for (const lz of [-0.46, 0.46]) {
      const strip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.2, 0.04, 0.14)), garageLedMat);
      strip.position.set(0, 4.39, lz);
      garageOverheadLamps.add(strip);
    }
    for (const [cx, cz] of [[-2.4, -0.55], [2.4, -0.55], [-2.4, 0.55], [2.4, 0.55]]) {
      const wire = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 2.2, 8)), garageSteelMat);
      wire.position.set(cx, 5.55, cz);
      garageOverheadLamps.add(wire);
    }

    // ==================== 3. 3D BILLIARD TABLE (Ash-Grey & Tournament Pro Geometry) ====================
    const initialTheme = getTableTheme(propsRef.current.visualSettings.tableThemeId);
    let currentThemeId = initialTheme.id;

    let feltTex = trackTex(createFeltTexture(initialTheme));
    feltTex.anisotropy = maxAniso;
    const feltMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: feltTex,
        roughness: 0.86,
        metalness: 0.02,
      })
    );

    let woodTex = trackTex(createWoodTexture(initialTheme.railTop, initialTheme.railMid, initialTheme.railBottom));
    woodTex.anisotropy = maxAniso;
    const railWoodMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: woodTex,
        roughness: 0.34,
        metalness: 0.06,
      })
    );
    const apronMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: woodTex,
        color: '#E5E7EB',
        roughness: 0.44,
        metalness: 0.08,
      })
    );
    const cushionMat = trackMat(
      new THREE.MeshStandardMaterial({ color: initialTheme.cushionFill, roughness: 0.78, metalness: 0.03 })
    );
    const pocketPlateMat = trackMat(
      new THREE.MeshStandardMaterial({ color: initialTheme.pocketPlate, roughness: 0.24, metalness: 0.86 })
    );
    const slateMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#0B0D11', roughness: 0.9, metalness: 0.05 })
    );
    const diamondMat = trackMat(
      new THREE.MeshStandardMaterial({ color: initialTheme.diamondColor, roughness: 0.22, metalness: 0.2 })
    );

    const tableGroup = new THREE.Group();
    scene.add(tableGroup);

    // 1. Perforated Felt Bed with 6 true circular pocket holes (prevents flat-plane pocket occlusion)
    const feltHalfW = WORLD_W * 0.5 + 0.30;
    const feltHalfH = WORLD_H * 0.5 + 0.30;
    const feltShape = new THREE.Shape();
    feltShape.moveTo(-feltHalfW, -feltHalfH);
    feltShape.lineTo(feltHalfW, -feltHalfH);
    feltShape.lineTo(feltHalfW, feltHalfH);
    feltShape.lineTo(-feltHalfW, feltHalfH);
    feltShape.closePath();

    for (const p of POCKETS) {
      const hole = new THREE.Path();
      const px = physToWorldX(p.x);
      const pz = physToWorldZ(p.y);
      const pr = p.radius * SCALE * 1.03;
      hole.absarc(px, -pz, pr, 0, Math.PI * 2, true);
      feltShape.holes.push(hole);
    }

    const feltGeo = trackGeo(
      new THREE.ExtrudeGeometry(feltShape, {
        depth: 0.14,
        bevelEnabled: false,
        curveSegments: 28,
      })
    );
    feltGeo.rotateX(-Math.PI / 2);
    feltGeo.translate(0, -0.14, 0);

    // Planar UV projection matched 1:1 to createFeltTexture (2048x1024)
    const feltPosAttr = feltGeo.attributes.position;
    const feltUvAttr = feltGeo.attributes.uv;
    for (let i = 0; i < feltPosAttr.count; i++) {
      const vx = feltPosAttr.getX(i);
      const vz = feltPosAttr.getZ(i);
      const u = Math.max(0.002, Math.min(0.998, (vx + WORLD_W * 0.5) / WORLD_W));
      const v = Math.max(0.002, Math.min(0.998, (WORLD_H * 0.5 - vz) / WORLD_H));
      feltUvAttr.setXY(i, u, v);
    }
    feltUvAttr.needsUpdate = true;

    const feltBed = new THREE.Mesh(feltGeo, feltMat);
    feltBed.receiveShadow = true;
    tableGroup.add(feltBed);

    // Dark slate sub-liner well below pocket cups so nothing peeks through open pocket mouths
    const slateUnder = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(WORLD_W + 0.65, 0.06, WORLD_H + 0.65)),
      slateMat
    );
    slateUnder.position.set(0, -0.45, 0);
    tableGroup.add(slateUnder);

    // 2. Modern Ash-Grey Cabinet Apron + Brushed Silver Lower Trim Strip (matches images_6c700eeb.jpeg)
    const apronW = WORLD_W + RAIL_W * 2 - 0.18;
    const apronD = WORLD_H + RAIL_W * 2 - 0.18;
    const apron = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(apronW, 0.56, apronD)), apronMat);
    apron.position.set(0, -0.50, 0);
    apron.castShadow = !isSoftwareGl;
    apron.receiveShadow = true;
    tableGroup.add(apron);

    const apronTrim = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(apronW + 0.02, 0.045, apronD + 0.02)),
      pocketPlateMat
    );
    apronTrim.position.set(0, -0.785, 0);
    tableGroup.add(apronTrim);

    // 3. Tapered Outward-Angled Legs + Brushed Silver Foot Caps
    const legGeoTable = trackGeo(new THREE.CylinderGeometry(0.25, 0.16, 2.16, 4));
    legGeoTable.rotateY(Math.PI / 4);
    const footGeoTable = trackGeo(new THREE.CylinderGeometry(0.165, 0.175, 0.11, 4));
    footGeoTable.rotateY(Math.PI / 4);

    for (const [sx, sz] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      const legGroup = new THREE.Group();
      legGroup.position.set(sx * (WORLD_W * 0.43), -1.58, sz * (WORLD_H * 0.40));
      legGroup.rotation.z = sx * 0.11;
      legGroup.rotation.x = -sz * 0.05;

      const leg = new THREE.Mesh(legGeoTable, apronMat);
      leg.scale.set(1.18, 1, 0.82);
      leg.castShadow = !isSoftwareGl;
      leg.receiveShadow = true;
      legGroup.add(leg);

      const foot = new THREE.Mesh(footGeoTable, pocketPlateMat);
      foot.position.y = -1.03;
      foot.scale.set(1.18, 1, 0.82);
      legGroup.add(foot);

      tableGroup.add(legGroup);
    }

    // 4. Wood Top Rails (0.40 wide outer wood framing flush behind cushions)
    const woodRailW = 0.40;
    const outerHalfX = WORLD_W * 0.5 + RAIL_W; // 5.56
    const outerHalfZ = WORLD_H * 0.5 + RAIL_W; // 3.06
    const innerRailX = outerHalfX - woodRailW; // 5.16
    const innerRailZ = outerHalfZ - woodRailW; // 2.66

    const addRailSegment = (x: number, z: number, w: number, d: number) => {
      const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, RAIL_H, d)), railWoodMat);
      rail.position.set(x, RAIL_H * 0.5 - 0.005, z);
      rail.castShadow = !isSoftwareGl;
      rail.receiveShadow = true;
      tableGroup.add(rail);
    };

    const topBottomSpan = 4.36; // [-4.64 .. -0.28] and [0.28 .. 4.64]
    const railMidX = (4.64 + 0.28) * 0.5; // 2.46
    const railCenterZ = innerRailZ + woodRailW * 0.5; // 2.86
    addRailSegment(-railMidX, -railCenterZ, topBottomSpan, woodRailW);
    addRailSegment(railMidX, -railCenterZ, topBottomSpan, woodRailW);
    addRailSegment(-railMidX, railCenterZ, topBottomSpan, woodRailW);
    addRailSegment(railMidX, railCenterZ, topBottomSpan, woodRailW);

    const sideSpan = 4.28; // [-2.14 .. +2.14]
    const railCenterX = innerRailX + woodRailW * 0.5; // 5.36
    addRailSegment(-railCenterX, 0, woodRailW, sideSpan);
    addRailSegment(railCenterX, 0, woodRailW, sideSpan);

    // 5. Exact Mitered 3D Cushions & Pocket Jaws (aligned 1:1 with physics CUSHION_SEGMENTS)
    const addExtrudedWorldShape = (pts: [number, number][], topY: number, height: number, mat: THREE.Material, bevel = false) => {
      const s = new THREE.Shape();
      s.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) {
        s.lineTo(pts[i][0], pts[i][1]);
      }
      s.closePath();
      const geo = trackGeo(
        new THREE.ExtrudeGeometry(s, {
          depth: height,
          bevelEnabled: bevel,
          bevelThickness: bevel ? 0.012 : 0,
          bevelSize: bevel ? 0.006 : 0,
          bevelSegments: bevel ? 2 : 1,
        })
      );
      geo.rotateX(Math.PI / 2);
      geo.translate(0, topY, 0);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = !isSoftwareGl;
      mesh.receiveShadow = true;
      tableGroup.add(mesh);
    };

    const cushTopY = 0.16;
    const cushH = 0.155;
    // Top-Left & Top-Right cushions
    addExtrudedWorldShape(
      [[-4.64, -2.50], [-0.26, -2.50], [-0.19, -2.74], [-0.28, -2.66], [-4.64, -2.66], [-4.86, -2.72]],
      cushTopY, cushH, cushionMat
    );
    addExtrudedWorldShape(
      [[0.26, -2.50], [4.64, -2.50], [4.86, -2.72], [4.64, -2.66], [0.28, -2.66], [0.19, -2.74]],
      cushTopY, cushH, cushionMat
    );
    // Bottom-Left & Bottom-Right cushions
    addExtrudedWorldShape(
      [[-4.64, 2.50], [-0.26, 2.50], [-0.19, 2.74], [-0.28, 2.66], [-4.64, 2.66], [-4.86, 2.72]],
      cushTopY, cushH, cushionMat
    );
    addExtrudedWorldShape(
      [[0.26, 2.50], [4.64, 2.50], [4.86, 2.72], [4.64, 2.66], [0.28, 2.66], [0.19, 2.74]],
      cushTopY, cushH, cushionMat
    );
    // Left & Right end cushions
    addExtrudedWorldShape(
      [[-5.00, -2.14], [-5.00, 2.14], [-5.22, 2.36], [-5.16, 2.14], [-5.16, -2.14], [-5.22, -2.36]],
      cushTopY, cushH, cushionMat
    );
    addExtrudedWorldShape(
      [[5.00, -2.14], [5.00, 2.14], [5.22, 2.36], [5.16, 2.14], [5.16, -2.14], [5.22, -2.36]],
      cushTopY, cushH, cushionMat
    );

    // 6. 18 Diamond Sights centered along wood rails
    const diamondGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.02, 0.06));
    for (let i = 1; i <= 7; i++) {
      if (i === 4) continue;
      const dx = -WORLD_W * 0.5 + (i / 8) * WORLD_W;
      for (const rz of [-railCenterZ, railCenterZ]) {
        const dMesh = new THREE.Mesh(diamondGeo, diamondMat);
        dMesh.position.set(dx, RAIL_H - 0.006, rz);
        dMesh.rotation.y = Math.PI / 4;
        tableGroup.add(dMesh);
      }
    }
    for (let i = 1; i <= 3; i++) {
      const dz = -WORLD_H * 0.5 + (i / 4) * WORLD_H;
      for (const rx of [-railCenterX, railCenterX]) {
        const dMesh = new THREE.Mesh(diamondGeo, diamondMat);
        dMesh.position.set(rx, RAIL_H - 0.006, dz);
        dMesh.rotation.y = Math.PI / 4;
        tableGroup.add(dMesh);
      }
    }

    // 7. Realistic Sculpted Leather 3D Pocket Gullets, Contoured Rubber Liners & Brushed-Silver Castings
    const pocketLeatherTex = trackTex(createPocketLeatherTexture());
    pocketLeatherTex.anisotropy = maxAniso;
    const pocketLeatherMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: pocketLeatherTex,
        roughness: 0.88,
        metalness: 0.03,
        side: THREE.DoubleSide,
      })
    );
    const pocketLinerMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#111317',
        roughness: 0.80,
        metalness: 0.05,
      })
    );
    const pocketRimBevelMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#0A0B0E', roughness: 0.92, metalness: 0.02 })
    );

    for (const p of POCKETS) {
      const px = physToWorldX(p.x);
      const pz = physToWorldZ(p.y);
      const pr = p.radius * SCALE;

      // Smooth flush chamfered felt-to-slate drop lip around pocket cutout
      const dropLip = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(pr * 1.02, 0.014, 14, 36)),
        pocketRimBevelMat
      );
      dropLip.rotation.x = Math.PI / 2;
      dropLip.position.set(px, -0.005, pz);
      tableGroup.add(dropLip);

      // Deep dark drop-pocket cavity (starts flush beneath felt at y = -0.002 down to -0.40)
      const lathePts = [
        new THREE.Vector2(0.001, -0.40),
        new THREE.Vector2(pr * 0.64, -0.38),
        new THREE.Vector2(pr * 0.80, -0.24),
        new THREE.Vector2(pr * 0.94, -0.10),
        new THREE.Vector2(pr * 1.02, -0.002),
      ];
      const cupGeo = trackGeo(new THREE.LatheGeometry(lathePts, 36));
      const cupMesh = new THREE.Mesh(cupGeo, pocketLeatherMat);
      cupMesh.position.set(px, 0, pz);
      cupMesh.receiveShadow = true;
      tableGroup.add(cupMesh);

      const isCorner = p.label !== 'TM' && p.label !== 'BM';
      if (isCorner) {
        const sx = px > 0 ? 1 : -1;
        const sz = pz > 0 ? 1 : -1;
        const cs = new THREE.Shape();
        cs.moveTo(sx * 4.64, sz * outerHalfZ);
        cs.lineTo(sx * 5.26, sz * outerHalfZ);
        cs.quadraticCurveTo(sx * outerHalfX, sz * outerHalfZ, sx * outerHalfX, sz * 2.76);
        cs.lineTo(sx * outerHalfX, sz * 2.14);
        cs.lineTo(sx * innerRailX, sz * 2.14);
        cs.lineTo(sx * 5.22, sz * 2.36);

        const rCast = pr * 1.15;
        const a1 = Math.atan2(sz * 2.36 - pz, sx * 5.22 - px);
        const a2 = Math.atan2(sz * 2.72 - pz, sx * 4.86 - px);
        const cornerA = Math.atan2(sz * outerHalfZ - pz, sx * outerHalfX - px);
        const normA = (ang: number) => {
          let v = ang;
          while (v <= -Math.PI) v += Math.PI * 2;
          while (v > Math.PI) v -= Math.PI * 2;
          return v;
        };
        let dPlus = a2 - a1;
        while (dPlus < 0) dPlus += Math.PI * 2;
        const midPlus = normA(a1 + dPlus * 0.5);
        const diffCornerPlus = Math.abs(normA(midPlus - cornerA));
        const delta = diffCornerPlus < Math.PI * 0.5 ? dPlus : dPlus - Math.PI * 2;

        for (let k = 0; k <= 20; k++) {
          const a = a1 + delta * (k / 20);
          cs.lineTo(px + Math.cos(a) * rCast, pz + Math.sin(a) * rCast);
        }

        cs.lineTo(sx * 4.86, sz * 2.72);
        cs.lineTo(sx * 4.64, sz * innerRailZ);
        cs.closePath();

        const capGeo = trackGeo(
          new THREE.ExtrudeGeometry(cs, {
            depth: RAIL_H - 0.005,
            bevelEnabled: true,
            bevelThickness: 0.012,
            bevelSize: 0.008,
            bevelSegments: 2,
          })
        );
        capGeo.rotateX(Math.PI / 2);
        capGeo.translate(0, RAIL_H, 0);
        const capMesh = new THREE.Mesh(capGeo, pocketPlateMat);
        capMesh.castShadow = !isSoftwareGl;
        capMesh.receiveShadow = true;
        tableGroup.add(capMesh);

        // Contoured matte dark rubber/leather pocket liner framing the pocket throat inside the corner plate
        const rInner = pr * 1.00;
        const rOuter = pr * 1.17;
        const linerShape = new THREE.Shape();
        for (let k = 0; k <= 20; k++) {
          const a = a1 + delta * (k / 20);
          const lx = px + Math.cos(a) * rOuter;
          const lz = pz + Math.sin(a) * rOuter;
          if (k === 0) linerShape.moveTo(lx, lz);
          else linerShape.lineTo(lx, lz);
        }
        for (let k = 20; k >= 0; k--) {
          const a = a1 + delta * (k / 20);
          linerShape.lineTo(px + Math.cos(a) * rInner, pz + Math.sin(a) * rInner);
        }
        linerShape.closePath();

        const linerGeo = trackGeo(
          new THREE.ExtrudeGeometry(linerShape, {
            depth: RAIL_H + 0.004,
            bevelEnabled: true,
            bevelThickness: 0.014,
            bevelSize: 0.010,
            bevelSegments: 3,
          })
        );
        linerGeo.rotateX(Math.PI / 2);
        linerGeo.translate(0, RAIL_H + 0.003, 0);
        const linerMesh = new THREE.Mesh(linerGeo, pocketLinerMat);
        linerMesh.castShadow = !isSoftwareGl;
        linerMesh.receiveShadow = true;
        tableGroup.add(linerMesh);
      } else {
        const sz = pz > 0 ? 1 : -1;
        const ss = new THREE.Shape();
        ss.moveTo(-0.28, sz * outerHalfZ);
        ss.lineTo(0.28, sz * outerHalfZ);
        ss.lineTo(0.28, sz * innerRailZ);
        ss.lineTo(0.19, sz * 2.74);

        const rCast = pr * 1.15;
        const aStart = sz < 0 ? -0.25 * Math.PI : 0.25 * Math.PI;
        const aEnd = sz < 0 ? -0.75 * Math.PI : 0.75 * Math.PI;
        for (let k = 0; k <= 18; k++) {
          const a = aStart + (aEnd - aStart) * (k / 18);
          ss.lineTo(px + Math.cos(a) * rCast, pz + Math.sin(a) * rCast);
        }

        ss.lineTo(-0.19, sz * 2.74);
        ss.lineTo(-0.28, sz * innerRailZ);
        ss.closePath();

        const sideGeo = trackGeo(
          new THREE.ExtrudeGeometry(ss, {
            depth: RAIL_H - 0.005,
            bevelEnabled: true,
            bevelThickness: 0.012,
            bevelSize: 0.008,
            bevelSegments: 2,
          })
        );
        sideGeo.rotateX(Math.PI / 2);
        sideGeo.translate(0, RAIL_H, 0);
        const sideMesh = new THREE.Mesh(sideGeo, pocketPlateMat);
        sideMesh.castShadow = !isSoftwareGl;
        sideMesh.receiveShadow = true;
        tableGroup.add(sideMesh);

        // Contoured matte dark rubber/leather side pocket liner framing the drop mouth
        const rInner = pr * 1.00;
        const rOuter = pr * 1.17;
        const sLinerShape = new THREE.Shape();
        for (let k = 0; k <= 18; k++) {
          const a = aStart + (aEnd - aStart) * (k / 18);
          const lx = px + Math.cos(a) * rOuter;
          const lz = pz + Math.sin(a) * rOuter;
          if (k === 0) sLinerShape.moveTo(lx, lz);
          else sLinerShape.lineTo(lx, lz);
        }
        for (let k = 18; k >= 0; k--) {
          const a = aStart + (aEnd - aStart) * (k / 18);
          sLinerShape.lineTo(px + Math.cos(a) * rInner, pz + Math.sin(a) * rInner);
        }
        sLinerShape.closePath();

        const sLinerGeo = trackGeo(
          new THREE.ExtrudeGeometry(sLinerShape, {
            depth: RAIL_H + 0.004,
            bevelEnabled: true,
            bevelThickness: 0.014,
            bevelSize: 0.010,
            bevelSegments: 3,
          })
        );
        sLinerGeo.rotateX(Math.PI / 2);
        sLinerGeo.translate(0, RAIL_H + 0.003, 0);
        const sLinerMesh = new THREE.Mesh(sLinerGeo, pocketLinerMat);
        sLinerMesh.castShadow = !isSoftwareGl;
        sLinerMesh.receiveShadow = true;
        tableGroup.add(sLinerMesh);
      }
    }

    // ==================== 16 HD GLOSSY 3D BILLIARD BALLS + CONTACT SHADOWS ====================
    const ballGeo = trackGeo(new THREE.SphereGeometry(BALL_R, 48, 36));
    const shadowGeo = trackGeo(new THREE.PlaneGeometry(BALL_R * 2.5, BALL_R * 2.5));
    const shadowTex = trackTex(createContactShadowTexture());
    const shadowMatBase = trackMat(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      })
    );

    const ballMeshes = new Map<number, THREE.Mesh>();
    const shadowMeshes = new Map<number, THREE.Mesh>();
    const shadowMaterials = new Map<number, THREE.MeshBasicMaterial>();
    const prevWorldPos = new Map<number, { x: number; z: number }>();

    for (let id = 0; id <= 15; id++) {
      const tex = trackTex(createBallTexture(id));
      tex.anisotropy = maxAniso;
      const mat = trackMat(
        new THREE.MeshPhysicalMaterial({
          map: tex,
          roughness: 0.11,
          metalness: 0.02,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05,
        })
      );
      const mesh = new THREE.Mesh(ballGeo, mat);
      mesh.castShadow = !isSoftwareGl;
      mesh.receiveShadow = false;
      mesh.visible = false;
      scene.add(mesh);
      ballMeshes.set(id, mesh);

      const sMat = trackMat(shadowMatBase.clone());
      const sMesh = new THREE.Mesh(shadowGeo, sMat);
      sMesh.rotation.x = -Math.PI / 2;
      sMesh.position.y = 0.004;
      sMesh.visible = false;
      scene.add(sMesh);
      shadowMeshes.set(id, sMesh);
      shadowMaterials.set(id, sMat);
    }

    // ==================== COMPOSITE 3D CUE STICK ====================
    const cuePivot = new THREE.Group();
    scene.add(cuePivot);
    const cueMeshGroup = new THREE.Group();
    cuePivot.add(cueMeshGroup);

    const makePartMat = (col: string, metal = 0.1, rough = 0.35) =>
      trackMat(new THREE.MeshStandardMaterial({ color: col, metalness: metal, roughness: rough }));

    const cueTipMat = makePartMat('#2563EB', 0.05, 0.75);
    const cueFerruleMat = makePartMat('#F8FAFC', 0.05, 0.25);
    const cueShaftMat = makePartMat('#E6C896', 0.08, 0.35);
    const cueJointMat = makePartMat('#CBD5E1', 0.85, 0.2);
    const cueButtMat = makePartMat('#4A2511', 0.12, 0.32);
    const cueWrapMat = makePartMat('#14171D', 0.05, 0.78);
    const cueInlayMat = makePartMat('#D97706', 0.65, 0.25);

    const addCuePart = (
      rFront: number,
      rBack: number,
      len: number,
      distFromTip: number,
      mat: THREE.Material
    ) => {
      const geo = trackGeo(new THREE.CylinderGeometry(rFront, rBack, len, 24));
      geo.rotateZ(Math.PI / 2);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(-(distFromTip + len * 0.5), 0, 0);
      m.castShadow = !isSoftwareGl;
      cueMeshGroup.add(m);
    };

    addCuePart(0.017, 0.018, 0.028, 0, cueTipMat);
    addCuePart(0.018, 0.019, 0.055, 0.028, cueFerruleMat);
    addCuePart(0.019, 0.026, 1.55, 0.083, cueShaftMat);
    addCuePart(0.027, 0.027, 0.075, 1.633, cueJointMat);
    addCuePart(0.027, 0.032, 0.55, 1.708, cueButtMat);
    addCuePart(0.032, 0.035, 0.65, 2.258, cueWrapMat);
    addCuePart(0.035, 0.037, 0.25, 2.908, cueButtMat);
    addCuePart(0.037, 0.038, 0.07, 3.158, cueInlayMat);

    let appliedCueId = '';
    const syncCueSkinMaterials = (cueId: string, jumpActive: boolean) => {
      const key = `${cueId}_${jumpActive ? 'J' : 'R'}`;
      if (appliedCueId === key) return;
      appliedCueId = key;
      const skin = getCueSkin(cueId);
      cueTipMat.color.set(jumpActive ? '#38BDF8' : skin.colors.tip);
      cueFerruleMat.color.set(skin.colors.ferrule);
      cueShaftMat.color.set(jumpActive ? '#1E293B' : skin.colors.shaft);
      cueJointMat.color.set(jumpActive ? '#FACC15' : skin.colors.inlay);
      cueButtMat.color.set(skin.colors.butt);
      cueWrapMat.color.set(skin.colors.wrap);
      cueInlayMat.color.set(jumpActive ? '#38BDF8' : skin.colors.inlay);
      cueMeshGroup.scale.set(jumpActive ? 0.72 : 1.0, 1, 1);
    };

    // ==================== HD 3D RIBBON AIMING GUIDES, GHOST BALL & JUMP PARABOLA ====================
    const aimGroup = new THREE.Group();
    scene.add(aimGroup);

    const beamGeo = trackGeo(new THREE.PlaneGeometry(1, 0.034));
    beamGeo.rotateX(-Math.PI / 2);

    const makeRibbon = (color: string, opacity: number) => {
      const mat = trackMat(
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity,
          depthWrite: false,
        })
      );
      const mesh = new THREE.Mesh(beamGeo, mat);
      mesh.visible = false;
      aimGroup.add(mesh);
      return { mesh, mat };
    };

    const setRibbonSegment = (
      ribbon: { mesh: THREE.Mesh },
      x1: number,
      z1: number,
      x2: number,
      z2: number,
      y = 0.015,
      thickness = 1
    ) => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 0.01) {
        ribbon.mesh.visible = false;
        return;
      }
      ribbon.mesh.visible = true;
      ribbon.mesh.position.set((x1 + x2) * 0.5, y, (z1 + z2) * 0.5);
      ribbon.mesh.rotation.y = -Math.atan2(dz, dx);
      ribbon.mesh.scale.set(len, 1, thickness);
    };

    const mainAimBeam = makeRibbon('#FFFFFF', 0.94);
    const objTargetBeam = makeRibbon('#F8FAFC', 0.88);
    const cueDeflectBeam = makeRibbon('#E2E8F0', 0.76);

    const makeLine = (color: string, opacity: number, maxVerts = 90) => {
      const geo = trackGeo(new THREE.BufferGeometry());
      const positions = new Float32Array(maxVerts * 3);
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setDrawRange(0, 0);
      const mat = trackMat(
        new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false })
      );
      const line = new THREE.Line(geo, mat);
      line.frustumCulled = false;
      aimGroup.add(line);
      return line;
    };

    const setLinePoints = (line: THREE.Line, pts: number[]) => {
      const attr = line.geometry.getAttribute('position') as THREE.BufferAttribute;
      const count = Math.min(attr.count, Math.floor(pts.length / 3));
      for (let i = 0; i < count * 3; i++) {
        attr.array[i] = pts[i];
      }
      attr.needsUpdate = true;
      line.geometry.setDrawRange(0, count);
    };

    const jumpArcLine = makeLine('#38BDF8', 0.95, 90);
    const ownerCueLine = makeLine('#FACC15', 0.9, 90);
    const ownerTargetLines: THREE.Line[] = Array.from({ length: 6 }, () =>
      makeLine('#4ADE80', 0.85, 64)
    );

    const ghostRingMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#FFFFFF',
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const ghostRing = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(BALL_R * 0.84, BALL_R * 1.15, 40)),
      ghostRingMat
    );
    ghostRing.rotation.x = -Math.PI / 2;
    ghostRing.position.y = 0.014;
    aimGroup.add(ghostRing);

    const jumpLandMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#38BDF8',
        transparent: true,
        opacity: 0.94,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const jumpLandRing = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(BALL_R * 0.75, BALL_R * 1.32, 40)),
      jumpLandMat
    );
    jumpLandRing.rotation.x = -Math.PI / 2;
    jumpLandRing.position.y = 0.016;
    jumpLandRing.visible = false;
    aimGroup.add(jumpLandRing);

    // 9-Ball lowest active target ring
    const targetHaloMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#FACC15',
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const targetHalo = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(BALL_R * 1.16, BALL_R * 1.48, 40)),
      targetHaloMat
    );
    targetHalo.rotation.x = -Math.PI / 2;
    targetHalo.position.y = 0.009;
    targetHalo.visible = false;
    scene.add(targetHalo);

    // Zero-GC Pre-allocated 3D Particle Pool
    const PARTICLE_POOL_SIZE = 72;
    const burstPool: BurstParticle3D[] = [];
    const burstGeo = trackGeo(new THREE.SphereGeometry(0.025, 8, 8));
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const mat = trackMat(
        new THREE.MeshBasicMaterial({ color: '#FACC15', transparent: true, opacity: 1 })
      );
      const mesh = new THREE.Mesh(burstGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      burstPool.push({ mesh, mat, active: false, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.4 });
    }

    const spawnBurst3D = (px: number, py: number, pz: number, color: string, count: number, intensity: number) => {
      const cap =
        propsRef.current.visualSettings.fxIntensity === 'low'
          ? Math.min(4, count)
          : propsRef.current.visualSettings.fxIntensity === 'high'
            ? count
            : Math.ceil(count * 0.7);
      let spawned = 0;
      for (let i = 0; i < burstPool.length && spawned < cap; i++) {
        const p = burstPool[i];
        if (p.active) continue;
        p.active = true;
        p.mat.color.set(color);
        p.mat.opacity = 1;
        p.mesh.visible = true;
        p.mesh.position.set(physToWorldX(px), Math.max(0.05, pz * SCALE + BALL_R), physToWorldZ(py));
        const a = Math.random() * Math.PI * 2;
        const spd = (0.8 + Math.random() * 2.4) * (0.5 + intensity * 0.8);
        p.vx = Math.cos(a) * spd;
        p.vy = 0.9 + Math.random() * 2.2;
        p.vz = Math.sin(a) * spd;
        p.life = 0;
        p.maxLife = 0.34 + Math.random() * 0.24;
        spawned++;
      }
    };

    // Pre-compile all WebGL shaders before first frame to avoid mid-game hitch
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // ==================== POINTER (HOVER-TO-PAN/AIM WITHOUT HOLDING) & KEYBOARD CONTROLS ====================
    let isDraggingAim = false;
    let isDraggingPower = false;
    let isDraggingCueBall = false;
    let pointerDownClient = { x: 0, y: 0 };
    let lastClient = { x: 0, y: 0 };
    let hoverClient: { x: number; y: number } | null = null;
    let pointerPower = 0;
    let hasMovedSinceDown = false;
    let lastSyncSentAt = 0;

    const getCanvasWorldHit = (clientX: number, clientY: number): { wx: number; wz: number } | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      _ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
      _raycaster.setFromCamera(_ndc, camera);
      const hit = _raycaster.ray.intersectPlane(_feltPlane, _planeHit);
      if (!hit) return null;
      return { wx: hit.x, wz: hit.z };
    };

    const submitLocalShot = (power: number) => {
      const curProps = propsRef.current;
      if (!curProps.isMyTurn || !curProps.canShoot || curProps.pendingAnimation) return;
      const clamped = Math.max(0.04, Math.min(1, power));
      const cue = currentBallsRef.current.find((b) => b.id === 0);
      curProps.onPowerPreviewChange(0);
      curProps.onSubmitShot({
        angle: aimAngleRef.current,
        power: clamped,
        spinX: curProps.spin.x,
        spinY: curProps.spin.y,
        jump: curProps.jumpMode,
        cueBallPos: lastLocalCuePosRef.current ?? (cue ? { x: cue.x, y: cue.y } : undefined),
      });
      lastLocalCuePosRef.current = null;
    };

    const syncAimThrottled = (curProps: BilliardCanvasProps) => {
      const now = performance.now();
      if (now - lastSyncSentAt > 65) {
        lastSyncSentAt = now;
        curProps.onAimSync(aimAngleRef.current, pointerPower);
        if (curProps.ownerAssistEnabled && curProps.onOwnerAimPreview) {
          const cue = currentBallsRef.current.find((b) => b.id === 0);
          curProps.onOwnerAimPreview(
            aimAngleRef.current,
            Math.max(0.3, curProps.isExternalPulling ? curProps.externalPower : 0.65),
            cue ? { x: cue.x, y: cue.y } : undefined
          );
        }
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      const curProps = propsRef.current;
      soundEngine.unlock();
      pointerDownClient = { x: e.clientX, y: e.clientY };
      lastClient = { x: e.clientX, y: e.clientY };
      hoverClient = { x: e.clientX, y: e.clientY };
      hasMovedSinceDown = false;

      if (!curProps.isMyTurn || !curProps.canShoot || curProps.pendingAnimation) return;
      try {
        renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }

      const hit = getCanvasWorldHit(e.clientX, e.clientY);
      const cue = currentBallsRef.current.find((b) => b.id === 0);

      if (hit && cue && (curProps.ballInHand || curProps.isBreakShot)) {
        const px = worldToPhysX(hit.wx);
        const py = worldToPhysY(hit.wz);
        if (Math.hypot(px - cue.x, py - cue.y) < BALL_RADIUS * 2.8) {
          isDraggingCueBall = true;
          return;
        }
      }

      if (curProps.aimLocked) {
        isDraggingPower = true;
      } else {
        isDraggingAim = true;
      }
    };

    // Free hover-to-pan / hover-to-aim directly on canvas WITHOUT holding mouse button
    const onCanvasHoverMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      if (isDraggingAim || isDraggingPower || isDraggingCueBall) return;
      const curProps = propsRef.current;
      if (curProps.aimLocked || curProps.spinControlActive || curProps.isExternalPulling) {
        hoverClient = { x: e.clientX, y: e.clientY };
        return;
      }

      if (!hoverClient) {
        hoverClient = { x: e.clientX, y: e.clientY };
        return;
      }

      const dx = e.clientX - hoverClient.x;
      const dy = e.clientY - hoverClient.y;
      hoverClient = { x: e.clientX, y: e.clientY };

      // Ignore huge pointer warps on entry
      if (Math.abs(dx) > 120 || Math.abs(dy) > 120) return;

      if (curProps.cameraPreset === 'cue') {
        if (curProps.isMyTurn && curProps.canShoot && !curProps.pendingAnimation) {
          aimAngleRef.current += dx * 0.0046;
          camPitchOffsetRef.current = Math.max(-0.28, Math.min(0.6, camPitchOffsetRef.current + dy * 0.0016));
          syncAimThrottled(curProps);
        } else {
          // Allow free camera inspection around the cue ball even between turns
          freeYawOffsetRef.current += dx * 0.0046;
          camPitchOffsetRef.current = Math.max(-0.28, Math.min(0.6, camPitchOffsetRef.current + dy * 0.0016));
        }
      } else if (curProps.cameraPreset === 'arena') {
        if (curProps.isMyTurn && curProps.canShoot && !curProps.pendingAnimation) {
          const hit = getCanvasWorldHit(e.clientX, e.clientY);
          const cue = currentBallsRef.current.find((b) => b.id === 0);
          if (hit && cue && Math.hypot(dx, dy) > 0.35) {
            aimAngleRef.current = Math.atan2(worldToPhysY(hit.wz) - cue.y, worldToPhysX(hit.wx) - cue.x);
            syncAimThrottled(curProps);
          }
        } else {
          freeYawOffsetRef.current = Math.max(-0.85, Math.min(0.85, freeYawOffsetRef.current + dx * 0.003));
          camPitchOffsetRef.current = Math.max(-0.35, Math.min(0.65, camPitchOffsetRef.current + dy * 0.002));
        }
      } else if (curProps.isMyTurn && curProps.canShoot && !curProps.pendingAnimation) {
        const hit = getCanvasWorldHit(e.clientX, e.clientY);
        const cue = currentBallsRef.current.find((b) => b.id === 0);
        if (hit && cue && Math.hypot(dx, dy) > 0.35) {
          aimAngleRef.current = Math.atan2(worldToPhysY(hit.wz) - cue.y, worldToPhysX(hit.wx) - cue.x);
          syncAimThrottled(curProps);
        }
      }
    };

    const onCanvasPointerLeave = () => {
      hoverClient = null;
    };

    const onWindowPointerMove = (e: PointerEvent) => {
      if (!isDraggingCueBall && !isDraggingPower && !isDraggingAim) return;
      const curProps = propsRef.current;
      if (!curProps.isMyTurn || !curProps.canShoot || curProps.pendingAnimation) return;

      const dx = e.clientX - lastClient.x;
      lastClient = { x: e.clientX, y: e.clientY };

      if (Math.hypot(e.clientX - pointerDownClient.x, e.clientY - pointerDownClient.y) > 5) {
        hasMovedSinceDown = true;
      }

      if (isDraggingCueBall) {
        const hit = getCanvasWorldHit(e.clientX, e.clientY);
        if (hit) {
          const px = Math.max(BALL_RADIUS + 4, Math.min(TABLE_WIDTH - BALL_RADIUS - 4, worldToPhysX(hit.wx)));
          const py = Math.max(BALL_RADIUS + 4, Math.min(TABLE_HEIGHT - BALL_RADIUS - 4, worldToPhysY(hit.wz)));
          const clampedX = curProps.isBreakShot ? Math.min(HEAD_STRING_X, px) : px;
          if (isValidCuePlacement(clampedX, py, currentBallsRef.current, curProps.isBreakShot)) {
            const cue = currentBallsRef.current.find((b) => b.id === 0);
            if (cue) {
              cue.x = clampedX;
              cue.y = py;
              lastLocalCuePosRef.current = { x: clampedX, y: py };
              curProps.onPlaceCueBall(clampedX, py);
            }
          }
        }
        return;
      }

      if (isDraggingPower) {
        const pullDy = Math.max(0, e.clientY - pointerDownClient.y);
        pointerPower = Math.min(1, pullDy / 180);
        curProps.onPowerPreviewChange(pointerPower);
        return;
      }

      if (isDraggingAim) {
        if (curProps.cameraPreset === 'cue') {
          aimAngleRef.current += dx * 0.0052;
        } else {
          const hit = getCanvasWorldHit(e.clientX, e.clientY);
          const cue = currentBallsRef.current.find((b) => b.id === 0);
          if (hit && cue) {
            aimAngleRef.current = Math.atan2(worldToPhysY(hit.wz) - cue.y, worldToPhysX(hit.wx) - cue.x);
          }
        }
        syncAimThrottled(curProps);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      try {
        if (renderer.domElement.hasPointerCapture(e.pointerId)) {
          renderer.domElement.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
      const curProps = propsRef.current;

      if (isDraggingAim && !hasMovedSinceDown && curProps.isMyTurn && !curProps.aimLocked) {
        const hit = getCanvasWorldHit(e.clientX, e.clientY);
        const cue = currentBallsRef.current.find((b) => b.id === 0);
        if (hit && cue) {
          const px = worldToPhysX(hit.wx);
          const py = worldToPhysY(hit.wz);
          if (Math.hypot(px - cue.x, py - cue.y) > BALL_RADIUS * 1.4) {
            aimAngleRef.current = Math.atan2(py - cue.y, px - cue.x);
            curProps.onAimSync(aimAngleRef.current, 0);
            if (curProps.ownerAssistEnabled && curProps.onOwnerAimPreview) {
              curProps.onOwnerAimPreview(aimAngleRef.current, 0.65, { x: cue.x, y: cue.y });
            }
          }
        }
      }

      if (isDraggingPower && pointerPower >= 0.045) {
        const p = pointerPower;
        pointerPower = 0;
        isDraggingPower = false;
        submitLocalShot(p);
        return;
      }

      isDraggingAim = false;
      isDraggingPower = false;
      isDraggingCueBall = false;
      pointerPower = 0;
      curProps.onPowerPreviewChange(0);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      const curProps = propsRef.current;
      if (e.code === 'KeyL' && curProps.onToggleAimLock) {
        curProps.onToggleAimLock();
      } else if (e.code === 'KeyJ' && curProps.onToggleJumpMode) {
        curProps.onToggleJumpMode();
      } else if (curProps.isMyTurn && !curProps.pendingAnimation) {
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
          aimAngleRef.current -= e.shiftKey ? 0.008 : 0.032;
        } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
          aimAngleRef.current += e.shiftKey ? 0.008 : 0.032;
        } else if (e.code === 'Space' && curProps.externalPower >= 0.04) {
          e.preventDefault();
          submitLocalShot(curProps.externalPower);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onCanvasHoverMove, { passive: true });
    renderer.domElement.addEventListener('pointerleave', onCanvasPointerLeave);
    window.addEventListener('pointermove', onWindowPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);

    const handleResize = () => {
      const w = Math.max(280, container.clientWidth);
      const h = Math.max(240, container.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    handleResize();
    const ro = new ResizeObserver(handleResize);
    ro.observe(container);

    // ==================== ANIMATION & SUB-STEP INTERPOLATED PHYSICS LOOP ====================
    let disposed = false;
    let rafId = 0;
    let timerId = 0;
    let lastTime = performance.now();
    let strikeFlashTimer = 0;
    let camShake = 0;
    let lastJumpCacheKey = '';
    let cachedJumpPts: number[] = [];
    let cachedJumpLand = { x: 0, y: 0 };

    // Pre-allocated interpolated render snapshot (zero GC)
    const interpBalls: BallState[] = Array.from({ length: 16 }, (_, id) => ({
      id,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      pocketed: false,
      spinX: 0,
      spinY: 0,
    }));

    let activeSim: {
      key: number;
      prevBalls: BallState[];
      balls: BallState[];
      tracker: { firstHitBallId: number | null; cueHitObjectYet: boolean };
      fxId: string;
      cueId: string;
      jumpShot: boolean;
      accumulator: number;
      frames: number;
      finalBalls: BallState[];
      outcome: ShotOutcome;
      sunkOffsets: Map<number, number>;
      pocketedCount: number;
    } | null = null;

    const simStepMs = 1000 / 60;
    const desiredCamPos = new THREE.Vector3();
    const desiredLookAt = new THREE.Vector3();
    const currentLookAt = new THREE.Vector3(0.5, 0.12, 0);

    const copyBallArrayInto = (src: BallState[], dst: BallState[]) => {
      for (let i = 0; i < src.length; i++) {
        const s = src[i];
        const d = dst[i];
        if (!d) continue;
        d.id = s.id;
        d.x = s.x;
        d.y = s.y;
        d.z = s.z ?? 0;
        d.vx = s.vx;
        d.vy = s.vy;
        d.vz = s.vz ?? 0;
        d.pocketed = s.pocketed;
      }
    };

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (!sync) {
        timerId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          timerId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          timerId = window.setTimeout(cb, 80);
        }
      };
      timerId = window.setTimeout(poll, 5);
    };

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const curProps = propsRef.current;

      // 1. Hot-swap ArenaScene (Garage vs Lounge) & TableTheme seamlessly
      const nextArena = curProps.visualSettings.arenaScene === 'lounge' ? 'lounge' : 'garage';
      if (nextArena !== currentArenaScene) {
        currentArenaScene = nextArena;
        loungeGroup.visible = nextArena === 'lounge';
        garageGroup.visible = nextArena === 'garage';
        if (nextArena === 'garage') {
          scene.background = garageBgColor;
          if (scene.fog instanceof THREE.Fog) scene.fog.color.copy(garageBgColor);
          hemiLight.color.set('#DCE8FA');
          hemiLight.groundColor.set('#1E242E');
          poolLampSpot1.color.set('#F1F5F9');
          poolLampSpot2.color.set('#F1F5F9');
        } else {
          scene.background = loungeBgColor;
          if (scene.fog instanceof THREE.Fog) scene.fog.color.copy(loungeBgColor);
          hemiLight.color.set('#C7D9F2');
          hemiLight.groundColor.set('#2E1F14');
          poolLampSpot1.color.set('#FFF0C8');
          poolLampSpot2.color.set('#FFF0C8');
        }
      }

      const nextTheme = getTableTheme(curProps.visualSettings.tableThemeId);
      if (nextTheme.id !== currentThemeId) {
        currentThemeId = nextTheme.id;
        const oldFelt = feltTex;
        feltTex = trackTex(createFeltTexture(nextTheme));
        feltTex.anisotropy = maxAniso;
        feltMat.map = feltTex;
        feltMat.needsUpdate = true;
        oldFelt.dispose();

        const oldWood = woodTex;
        woodTex = trackTex(createWoodTexture(nextTheme.railTop, nextTheme.railMid, nextTheme.railBottom));
        woodTex.anisotropy = maxAniso;
        railWoodMat.map = woodTex;
        railWoodMat.needsUpdate = true;
        apronMat.map = woodTex;
        apronMat.needsUpdate = true;
        oldWood.dispose();

        cushionMat.color.set(nextTheme.cushionFill);
        pocketPlateMat.color.set(nextTheme.pocketPlate);
        diamondMat.color.set(nextTheme.diamondColor);
      }

      // 2. Fire shot queued from external vertical Power Cue slider
      if (fireRequestedPowerRef.current !== null) {
        const p = fireRequestedPowerRef.current;
        fireRequestedPowerRef.current = null;
        submitLocalShot(p);
      }

      // 3. Cancel stale animation if pendingAnimation cleared, or start newly verified shot animation
      if (!curProps.pendingAnimation && activeSim !== null) {
        activeSim = null;
        currentBallsRef.current = cloneBalls(curProps.balls);
        prevWorldPos.clear();
      }
      if (curProps.pendingAnimation && curProps.pendingAnimation.key !== lastHandledAnimKeyRef.current) {
        const anim = curProps.pendingAnimation;
        lastHandledAnimKeyRef.current = anim.key;
        const simBalls = cloneBalls(anim.initialBalls ?? curProps.balls);
        const prevBalls = cloneBalls(simBalls);
        const cueSkin = getCueSkin(anim.cueId);
        applyShotToBalls(simBalls, anim.shot, cueSkin);

        if (anim.shot.jump) {
          soundEngine.playJumpStrike(anim.shot.power);
          curProps.onShotCallout?.('JUMP SHOT!', 'cyan');
        } else {
          soundEngine.playCueStrike(anim.shot.power);
          if (curProps.isBreakShot && anim.shot.power > 0.78) {
            curProps.onShotCallout?.('BREAK KERAS!', 'gold');
          }
        }
        strikeFlashTimer = 0.22;
        const fxSkin = getHitFxSkin(anim.fxId);
        const cueStart = simBalls.find((b) => b.id === 0);
        if (cueStart) {
          spawnBurst3D(cueStart.x, cueStart.y, 0, fxSkin.primaryColor, 14, anim.shot.power);
        }

        activeSim = {
          key: anim.key,
          prevBalls,
          balls: simBalls,
          tracker: { firstHitBallId: null, cueHitObjectYet: false },
          fxId: anim.fxId,
          cueId: anim.cueId,
          jumpShot: Boolean(anim.shot.jump),
          accumulator: 0,
          frames: 0,
          finalBalls: anim.finalBalls,
          outcome: anim.outcome,
          sunkOffsets: new Map(),
          pocketedCount: 0,
        };
      }

      // 4. Advance deterministic 60Hz physics simulation with native refresh-rate interpolation
      let ballsToRender: BallState[] = currentBallsRef.current;

      if (activeSim) {
        activeSim.accumulator += dt * 1000;
        let safetySteps = 0;
        let finished = false;
        const fxSkin = getHitFxSkin(activeSim.fxId);

        while (activeSim.accumulator >= simStepMs && safetySteps < 4) {
          copyBallArrayInto(activeSim.balls, activeSim.prevBalls);
          activeSim.accumulator -= simStepMs;
          safetySteps++;
          const res = stepPhysicsFrame(activeSim.balls, activeSim.tracker);
          activeSim.frames++;

          for (const ev of res.events) {
            if (ev.type === 'ball_hit') {
              soundEngine.playBallClack(ev.intensity);
              if (ev.intensity > 0.88 && curProps.visualSettings.screenShake) {
                camShake = Math.max(camShake, Math.min(0.011, ev.intensity * 0.0085));
              }
              spawnBurst3D(ev.x, ev.y, ev.z ?? 0, fxSkin.primaryColor, 10, ev.intensity);
            } else if (ev.type === 'rail_hit') {
              soundEngine.playRailThud(ev.intensity);
              spawnBurst3D(ev.x, ev.y, 0, fxSkin.secondaryColor, 5, ev.intensity * 0.6);
            } else if (ev.type === 'jump_bounce') {
              soundEngine.playJumpBounce(ev.intensity);
              spawnBurst3D(ev.x, ev.y, 0, '#38BDF8', 7, ev.intensity);
            } else if (ev.type === 'pocket') {
              soundEngine.playPocketDrop(ev.intensity);
              activeSim.sunkOffsets.set(ev.ballId ?? 0, 0.01);
              activeSim.pocketedCount += 1;
              spawnBurst3D(ev.x, ev.y, 0, '#FACC15', 14, 0.9);
              if (ev.ballId !== 0) {
                curProps.onShotCallout?.(
                  activeSim.pocketedCount >= 2 ? `KOMBO x${activeSim.pocketedCount}!` : `BOLA #${ev.ballId} MASUK!`,
                  'emerald'
                );
              }
            }
          }

          if (!res.moving || activeSim.frames >= 900) {
            finished = true;
            break;
          }
        }

        if (finished) {
          const outcome = activeSim.outcome;
          currentBallsRef.current = cloneBalls(activeSim.finalBalls);
          ballsToRender = currentBallsRef.current;
          if (outcome.winner !== null) {
            soundEngine.playVictory();
          } else if (outcome.foulReason) {
            soundEngine.playFoul();
          }
          activeSim = null;
          curProps.onAnimationComplete();
        } else {
          // Interpolate between prevBalls and currBalls at native monitor FPS (60/120/144Hz)
          const alpha = Math.max(0, Math.min(1, activeSim.accumulator / simStepMs));
          const len = activeSim.balls.length;
          for (let i = 0; i < len; i++) {
            const p = activeSim.prevBalls[i];
            const c = activeSim.balls[i];
            const dst = interpBalls[i];
            dst.id = c.id;
            dst.pocketed = c.pocketed;
            if (!p || c.pocketed || p.pocketed) {
              dst.x = c.x;
              dst.y = c.y;
              dst.z = c.z ?? 0;
            } else {
              dst.x = p.x + (c.x - p.x) * alpha;
              dst.y = p.y + (c.y - p.y) * alpha;
              dst.z = (p.z ?? 0) + ((c.z ?? 0) - (p.z ?? 0)) * alpha;
            }
          }
          ballsToRender = interpBalls.slice(0, len);
          currentBallsRef.current = activeSim.balls;
        }
      }

      // 5. Update 3D Ball Meshes, Quaternion Rolling, Vertical Jump Height & Contact Shadows
      // Hide all 16 pre-allocated ball/shadow meshes first so unused balls (e.g. #10-#15 in 9-Ball) never linger at (0,0,0)
      const activeBallIds = new Set<number>();
      for (const b of ballsToRender) {
        activeBallIds.add(b.id);
      }
      for (let id = 0; id <= 15; id++) {
        if (!activeBallIds.has(id)) {
          const m = ballMeshes.get(id);
          if (m) m.visible = false;
          const sm = shadowMeshes.get(id);
          if (sm) sm.visible = false;
          prevWorldPos.delete(id);
        }
      }

      for (const b of ballsToRender) {
        const mesh = ballMeshes.get(b.id);
        const sMesh = shadowMeshes.get(b.id);
        const sMat = shadowMaterials.get(b.id);
        if (!mesh || !sMesh || !sMat) continue;

        const wx = physToWorldX(b.x);
        const wz = physToWorldZ(b.y);
        const pz = b.z ?? 0;

        if (b.pocketed) {
          const sunk = activeSim?.sunkOffsets.get(b.id) ?? 1;
          if (sunk < 1) {
            const nextSunk = Math.min(1, sunk + dt * 3.2);
            activeSim?.sunkOffsets.set(b.id, nextSunk);
            mesh.visible = true;
            // Pull ball smoothly inward toward the nearest pocket center as it drops into the leather cup
            let nearestPx = wx;
            let nearestPz = wz;
            let bestDist = Infinity;
            for (const pk of POCKETS) {
              const pwx = physToWorldX(pk.x);
              const pwz = physToWorldZ(pk.y);
              const d = Math.hypot(wx - pwx, wz - pwz);
              if (d < bestDist) {
                bestDist = d;
                nearestPx = pwx;
                nearestPz = pwz;
              }
            }
            const pull = Math.min(1, nextSunk * 1.4);
            const dropX = wx + (nearestPx - wx) * pull;
            const dropZ = wz + (nearestPz - wz) * pull;
            const dropY = BALL_R - nextSunk * nextSunk * 0.36;
            mesh.position.set(dropX, dropY, dropZ);
            sMesh.visible = false;
          } else {
            mesh.visible = false;
            sMesh.visible = false;
          }
          prevWorldPos.delete(b.id);
          continue;
        }

        mesh.visible = true;
        mesh.position.set(wx, physToWorldY(pz), wz);

        const prev = prevWorldPos.get(b.id);
        if (prev) {
          const dx = wx - prev.x;
          const dz = wz - prev.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.0001 && dist < 1.2) {
            _v1.set(dx, 0, dz).normalize();
            _axis.crossVectors(_up, _v1).normalize();
            if (_axis.lengthSq() > 0.001) {
              _qStep.setFromAxisAngle(_axis, dist / BALL_R);
              mesh.quaternion.premultiply(_qStep);
            }
          }
        }
        prevWorldPos.set(b.id, { x: wx, z: wz });

        sMesh.visible = true;
        sMesh.position.set(wx, 0.004, wz);
        const heightNorm = Math.min(1, pz / 110);
        const sScale = 1 + heightNorm * 0.55;
        sMesh.scale.set(sScale, sScale, 1);
        sMat.opacity = Math.max(0.16, 0.72 - heightNorm * 0.48);
      }

      // 6. 9-Ball lowest active ball golden floor halo
      const lowestId = curProps.gameType === '9BALL' && !activeSim ? getLowestActiveBallId(ballsToRender) : null;
      const lowestBall = lowestId !== null ? ballsToRender.find((b) => b.id === lowestId && !b.pocketed) : null;
      if (lowestBall) {
        targetHalo.visible = true;
        targetHalo.position.set(physToWorldX(lowestBall.x), 0.009, physToWorldZ(lowestBall.y));
        const pulse = 1 + Math.sin(now * 0.006) * 0.06;
        targetHalo.scale.set(pulse, pulse, 1);
      } else {
        targetHalo.visible = false;
      }

      // 7. Update 3D Cue Stick & HD Ribbon Aiming Guides
      const cueBall = ballsToRender.find((b) => b.id === 0);
      const showAimState =
        !activeSim &&
        !curProps.pendingAnimation &&
        curProps.canShoot &&
        cueBall &&
        !cueBall.pocketed &&
        (curProps.isMyTurn || curProps.remoteAim !== null);

      if (showAimState && cueBall) {
        const displayAngle = curProps.isMyTurn
          ? aimAngleRef.current
          : (curProps.remoteAim?.angle ?? aimAngleRef.current);
        const displayPower = curProps.isMyTurn
          ? (curProps.isExternalPulling ? curProps.externalPower : pointerPower)
          : (curProps.remoteAim?.power ?? 0);

        syncCueSkinMaterials(curProps.equippedCueId, curProps.isMyTurn && curProps.jumpMode);

        cuePivot.visible = true;
        const cwx = physToWorldX(cueBall.x);
        const cwz = physToWorldZ(cueBall.y);
        const pullbackDist = BALL_R * 1.45 + displayPower * 0.85;
        const pitchRad = curProps.isMyTurn && curProps.jumpMode ? 0.44 : 0.07;

        cuePivot.position.set(cwx, BALL_R + (curProps.jumpMode ? 0.05 : 0.015), cwz);
        cuePivot.rotation.set(0, -displayAngle, 0);
        cueMeshGroup.position.set(-pullbackDist, Math.sin(pitchRad) * pullbackDist * 0.25, 0);
        cueMeshGroup.rotation.set(0, 0, -pitchRad);

        const dirX = Math.cos(displayAngle);
        const dirY = Math.sin(displayAngle);
        let bestT = 1800;
        let hitBall: BallState | null = null;

        if (!curProps.jumpMode) {
          for (const b of ballsToRender) {
            if (b.id === 0 || b.pocketed) continue;
            const ocX = b.x - cueBall.x;
            const ocY = b.y - cueBall.y;
            const proj = ocX * dirX + ocY * dirY;
            if (proj <= 0) continue;
            const perpSq = ocX * ocX + ocY * ocY - proj * proj;
            const sumR = BALL_RADIUS * 2;
            if (perpSq < sumR * sumR) {
              const tHit = proj - Math.sqrt(sumR * sumR - perpSq);
              if (tHit > 0 && tHit < bestT) {
                bestT = tHit;
                hitBall = b;
              }
            }
          }
        }

        const maxX = TABLE_WIDTH - BALL_RADIUS;
        const minX = BALL_RADIUS;
        const maxY = TABLE_HEIGHT - BALL_RADIUS;
        const minY = BALL_RADIUS;
        if (dirX > 0.0001) bestT = Math.min(bestT, (maxX - cueBall.x) / dirX);
        else if (dirX < -0.0001) bestT = Math.min(bestT, (minX - cueBall.x) / dirX);
        if (dirY > 0.0001) bestT = Math.min(bestT, (maxY - cueBall.y) / dirY);
        else if (dirY < -0.0001) bestT = Math.min(bestT, (minY - cueBall.y) / dirY);

        const ghostPx = cueBall.x + dirX * bestT;
        const ghostPy = cueBall.y + dirY * bestT;
        const gwx = physToWorldX(ghostPx);
        const gwz = physToWorldZ(ghostPy);

        if (curProps.isMyTurn && curProps.jumpMode) {
          aimGroup.visible = true;
          setRibbonSegment(mainAimBeam, cwx, cwz, gwx, gwz, 0.015, 0.75);
          objTargetBeam.mesh.visible = false;
          cueDeflectBeam.mesh.visible = false;
          ghostRing.visible = false;

          const previewPower = Math.max(0.2, displayPower > 0.04 ? displayPower : 0.68);
          const cacheKey = `${displayAngle.toFixed(4)}_${previewPower.toFixed(3)}_${cueBall.x.toFixed(1)}_${cueBall.y.toFixed(1)}_${curProps.spin.x.toFixed(2)}_${curProps.spin.y.toFixed(2)}_${curProps.equippedCueId}`;

          if (cacheKey !== lastJumpCacheKey) {
            lastJumpCacheKey = cacheKey;
            const previewSim = cloneBalls(ballsToRender);
            applyShotToBalls(
              previewSim,
              {
                angle: displayAngle,
                power: previewPower,
                spinX: curProps.spin.x,
                spinY: curProps.spin.y,
                jump: true,
              },
              getCueSkin(curProps.equippedCueId)
            );
            const pTracker = { firstHitBallId: null as number | null, cueHitObjectYet: false };
            const arcPts: number[] = [];
            const pCue = previewSim.find((b) => b.id === 0)!;
            arcPts.push(physToWorldX(pCue.x), physToWorldY(pCue.z ?? 0), physToWorldZ(pCue.y));
            let landX = pCue.x;
            let landY = pCue.y;
            for (let f = 0; f < 65; f++) {
              const st = stepPhysicsFrame(previewSim, pTracker);
              arcPts.push(physToWorldX(pCue.x), physToWorldY(pCue.z ?? 0), physToWorldZ(pCue.y));
              landX = pCue.x;
              landY = pCue.y;
              if (pTracker.firstHitBallId !== null || !st.moving) break;
            }
            cachedJumpPts = arcPts;
            cachedJumpLand = { x: landX, y: landY };
          }

          setLinePoints(jumpArcLine, cachedJumpPts);
          jumpLandRing.visible = true;
          jumpLandRing.position.set(physToWorldX(cachedJumpLand.x), 0.016, physToWorldZ(cachedJumpLand.y));
        } else {
          aimGroup.visible = true;
          jumpArcLine.geometry.setDrawRange(0, 0);
          jumpLandRing.visible = false;

          const maxGuide =
            curProps.aimGuideLength === 'extended'
              ? 1800
              : curProps.aimGuideLength === 'standard'
                ? 420
                : 215;

          const isWrongNineBallTarget =
            curProps.gameType === '9BALL' &&
            hitBall !== null &&
            lowestId !== null &&
            hitBall.id !== lowestId;

          const guideColor = isWrongNineBallTarget ? '#F87171' : '#FFFFFF';
          mainAimBeam.mat.color.set(guideColor);
          ghostRingMat.color.set(guideColor);

          setRibbonSegment(mainAimBeam, cwx, cwz, gwx, gwz, 0.015, 1.0);
          ghostRing.visible = true;
          ghostRing.position.set(gwx, 0.016, gwz);

          if (hitBall) {
            const ox = hitBall.x - ghostPx;
            const oy = hitBall.y - ghostPy;
            const olen = Math.hypot(ox, oy) || 1;
            const oux = ox / olen;
            const ouy = oy / olen;

            const stubObjLen = Math.min(maxGuide * 0.72, 165);
            objTargetBeam.mat.color.set(isWrongNineBallTarget ? '#FCA5A5' : '#F8FAFC');
            setRibbonSegment(
              objTargetBeam,
              physToWorldX(hitBall.x),
              physToWorldZ(hitBall.y),
              physToWorldX(hitBall.x + oux * stubObjLen),
              physToWorldZ(hitBall.y + ouy * stubObjLen),
              0.015,
              0.92
            );

            const cross = dirX * ouy - dirY * oux;
            const sign = cross >= 0 ? -1 : 1;
            const tx = -ouy * sign;
            const ty = oux * sign;
            const deflectLen = Math.min(92, maxGuide * 0.45);
            setRibbonSegment(
              cueDeflectBeam,
              gwx,
              gwz,
              physToWorldX(ghostPx + tx * deflectLen),
              physToWorldZ(ghostPy + ty * deflectLen),
              0.015,
              0.8
            );
          } else {
            objTargetBeam.mesh.visible = false;
            cueDeflectBeam.mesh.visible = false;
          }
        }

        if (curProps.ownerAssistEnabled && curProps.ownerPrediction) {
          const pred = curProps.ownerPrediction;
          const cuePts: number[] = [];
          for (const pt of pred.cuePath) {
            cuePts.push(physToWorldX(pt.x), 0.025, physToWorldZ(pt.y));
          }
          setLinePoints(ownerCueLine, cuePts);
          ownerTargetLines.forEach((line, idx) => {
            const tr = pred.targetTrails[idx];
            if (tr && tr.path.length > 1) {
              const tPts: number[] = [];
              for (const pt of tr.path) {
                tPts.push(physToWorldX(pt.x), 0.025, physToWorldZ(pt.y));
              }
              setLinePoints(line, tPts);
            } else {
              line.geometry.setDrawRange(0, 0);
            }
          });
        } else {
          ownerCueLine.geometry.setDrawRange(0, 0);
          ownerTargetLines.forEach((l) => l.geometry.setDrawRange(0, 0));
        }
      } else {
        if (strikeFlashTimer > 0) {
          strikeFlashTimer = Math.max(0, strikeFlashTimer - dt);
          cueMeshGroup.position.x = THREE.MathUtils.damp(cueMeshGroup.position.x, -BALL_R * 0.85, 24, dt);
        } else {
          cuePivot.visible = false;
        }
        aimGroup.visible = false;
      }

      // 8. Update Pre-allocated 3D Particle Pool (zero allocations!)
      for (let i = 0; i < burstPool.length; i++) {
        const p = burstPool[i];
        if (!p.active) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          p.mesh.visible = false;
          continue;
        }
        p.vy -= 5.8 * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y = Math.max(0.02, p.mesh.position.y + p.vy * dt);
        p.mesh.position.z += p.vz * dt;
        const alpha = 1 - p.life / p.maxLife;
        p.mat.opacity = alpha;
        p.mesh.scale.setScalar(0.5 + alpha * 0.7);
      }

      // 9. Smooth Camera Framing (Behind Cue 3D, Arena 3D, Top 3D with hover look)
      const camPreset = curProps.cameraPreset;
      const pitchOff = camPitchOffsetRef.current;
      if (camPreset === 'top') {
        desiredCamPos.set(0, 9.6, 0.01);
        desiredLookAt.set(0, 0, 0);
      } else if (camPreset === 'arena') {
        const yaw = freeYawOffsetRef.current;
        desiredCamPos.set(Math.sin(yaw) * 6.4, 4.9 + pitchOff * 2.1, Math.cos(yaw) * 6.2);
        desiredLookAt.set(0, -0.05, 0);
      } else {
        const cPosX = cueBall && !cueBall.pocketed ? physToWorldX(cueBall.x) : -2.5;
        const cPosZ = cueBall && !cueBall.pocketed ? physToWorldZ(cueBall.y) : 0;
        const baseAngle =
          curProps.isMyTurn || curProps.remoteAim === null
            ? aimAngleRef.current + (curProps.isMyTurn && !activeSim ? 0 : freeYawOffsetRef.current)
            : curProps.remoteAim.angle + freeYawOffsetRef.current;
        const backDist = 3.25 - pitchOff * 0.45;
        const height = Math.max(0.95, (curProps.jumpMode ? 2.28 : 1.72) + pitchOff * 1.45);
        desiredCamPos.set(
          cPosX - Math.cos(baseAngle) * backDist,
          height,
          cPosZ - Math.sin(baseAngle) * backDist
        );
        desiredLookAt.set(
          cPosX + Math.cos(baseAngle) * 2.55,
          0.08,
          cPosZ + Math.sin(baseAngle) * 2.55
        );
      }

      if (camShake > 0.0005) {
        desiredCamPos.x += (Math.random() - 0.5) * camShake;
        desiredCamPos.y += (Math.random() - 0.5) * camShake;
        camShake *= 0.72;
      } else {
        camShake = 0;
      }

      const dampSpeed = activeSim ? 4.2 : 9.5;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredCamPos.x, dampSpeed, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredCamPos.y, dampSpeed, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredCamPos.z, dampSpeed, dt);
      currentLookAt.x = THREE.MathUtils.damp(currentLookAt.x, desiredLookAt.x, dampSpeed, dt);
      currentLookAt.y = THREE.MathUtils.damp(currentLookAt.y, desiredLookAt.y, dampSpeed, dt);
      currentLookAt.z = THREE.MathUtils.damp(currentLookAt.z, desiredLookAt.z, dampSpeed, dt);
      camera.lookAt(currentLookAt);

      // Hide overhead table lamps automatically in Top View (or when camera rises above lamps) so table stays 100% unobstructed
      const hideTopLamps = camPreset === 'top' || camera.position.y > 4.05;
      loungeOverheadLamps.visible = currentArenaScene === 'lounge' && !hideTopLamps;
      garageOverheadLamps.visible = currentArenaScene === 'garage' && !hideTopLamps;

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(() => {
          if (!disposed) rafId = requestAnimationFrame(tick);
        });
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      rendererRef.current = null;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onCanvasHoverMove);
      renderer.domElement.removeEventListener('pointerleave', onCanvasPointerLeave);
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);

      for (const g of disposableGeometries) g.dispose();
      for (const m of disposableMaterials) m.dispose();
      for (const t of disposableTextures) t.dispose();
      envTarget.dispose();
      roomEnv.dispose();
      pmremGenerator.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div ref={mountRef} className="w-full h-full relative overflow-hidden select-none" />;
};
