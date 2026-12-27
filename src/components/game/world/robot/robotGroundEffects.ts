import * as THREE from 'three';
import { getRoadCenterX } from '../env/environmentConfig';

export interface GroundSample {
  height: number;
  mudFactor: number;
}

/**
 * Computes road & muddy-shoulder elevation + mud wetness factor at (worldX, worldZ).
 */
export function sampleRobotGround(worldX: number, worldZ: number): GroundSample {
  const center = getRoadCenterX(worldZ);
  const ax = Math.abs(worldX - center);

  // Subtle tyre-rut depression on muddy shoulders (matching roadMudShader.ts)
  if (ax > 4.5 && ax < 8.8) {
    const rut1 = Math.exp(-Math.pow((ax - 5.72) / 0.42, 2) * 1.65);
    const rut2 = Math.exp(-Math.pow((ax - 6.98) / 0.42, 2) * 1.65);
    const rutDepth = Math.max(rut1, rut2) * 0.045;
    const mudFactor = THREE.MathUtils.smoothstep(ax, 4.4, 5.2) * (1 - THREE.MathUtils.smoothstep(ax, 8.0, 9.0));
    return {
      height: -rutDepth,
      mudFactor: Math.max(0.25, mudFactor),
    };
  }

  return {
    height: 0,
    mudFactor: ax > 3.6 ? 0.35 : 0.16,
  };
}

export function createSoftShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    size * 0.08,
    size * 0.5,
    size * 0.5,
    size * 0.5
  );
  grad.addColorStop(0, 'rgba(10, 8, 6, 0.72)');
  grad.addColorStop(0.55, 'rgba(12, 10, 8, 0.32)');
  grad.addColorStop(1, 'rgba(12, 10, 8, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createFootprintTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);

  // Boot tread sole silhouette (toe pad + heel pad + tread lugs)
  ctx.fillStyle = 'rgba(42, 30, 18, 0.9)';
  // Toe block
  ctx.beginPath();
  ctx.roundRect(size * 0.28, size * 0.14, size * 0.44, size * 0.38, 12);
  ctx.fill();
  // Heel block
  ctx.beginPath();
  ctx.roundRect(size * 0.31, size * 0.60, size * 0.38, size * 0.26, 10);
  ctx.fill();

  // Tread grooves
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = 'rgba(0,0,0,0.85)';
  for (let y = 0.22; y < 0.84; y += 0.12) {
    ctx.fillRect(size * 0.24, size * y, size * 0.52, size * 0.035);
  }
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

interface FootprintEntry {
  x: number;
  y: number;
  z: number;
  yaw: number;
  age: number;
  opacity: number;
  side: number;
}

interface SplashParticle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  life: number;
  scale: number;
  active: boolean;
}

export class RobotFootEffectsController {
  public readonly maxFootprints = 32;
  public readonly maxSplashes = 48;

  private footprints: FootprintEntry[] = [];
  private fpHead = 0;
  private splashes: SplashParticle[] = [];
  private spHead = 0;

  private dummy = new THREE.Object3D();
  private color = new THREE.Color();

  constructor() {
    for (let i = 0; i < this.maxFootprints; i++) {
      this.footprints.push({ x: 0, y: -10, z: 0, yaw: 0, age: 99, opacity: 0, side: 1 });
    }
    for (let i = 0; i < this.maxSplashes; i++) {
      this.splashes.push({
        pos: new THREE.Vector3(0, -10, 0),
        vel: new THREE.Vector3(),
        age: 99,
        life: 0.45,
        scale: 0.04,
        active: false,
      });
    }
  }

  public emitFootfall(
    worldX: number,
    worldZ: number,
    yaw: number,
    side: -1 | 1,
    speedFactor: number
  ) {
    const ground = sampleRobotGround(worldX, worldZ);

    // Stamp footprint
    const fp = this.footprints[this.fpHead];
    this.fpHead = (this.fpHead + 1) % this.maxFootprints;
    fp.x = worldX;
    fp.y = ground.height + 0.016;
    fp.z = worldZ;
    fp.yaw = yaw;
    fp.age = 0;
    fp.opacity = THREE.MathUtils.clamp(ground.mudFactor * 1.35 + 0.22, 0.2, 0.85);
    fp.side = side;

    // Kick up mud/dust splash droplets behind footfall
    const burstCount = speedFactor > 0.35 ? 6 : 3;
    for (let i = 0; i < burstCount; i++) {
      const sp = this.splashes[this.spHead];
      this.spHead = (this.spHead + 1) % this.maxSplashes;
      const spreadX = (Math.sin(i * 19.7 + worldZ * 3.1) * 0.5) * 0.9;
      const backZ = 0.7 + ((i * 0.37) % 1) * 1.2;
      sp.pos.set(worldX + spreadX * 0.14, ground.height + 0.04, worldZ + 0.12);
      sp.vel.set(spreadX * 0.85, 0.95 + ((i * 0.53) % 1) * 1.15 * speedFactor, backZ * speedFactor);
      sp.age = 0;
      sp.life = 0.36 + ((i * 0.29) % 0.22);
      sp.scale = (0.025 + ((i * 0.17) % 0.03)) * (0.65 + ground.mudFactor * 0.75);
      sp.active = true;
    }
  }

  public update(
    dt: number,
    footprintMesh: THREE.InstancedMesh | null,
    splashMesh: THREE.InstancedMesh | null
  ) {
    if (footprintMesh) {
      let count = 0;
      for (let i = 0; i < this.maxFootprints; i++) {
        const fp = this.footprints[i];
        fp.age += dt;
        const fade = Math.max(0, 1 - fp.age / 6.5);
        if (fade <= 0.01 || fp.opacity <= 0.01) continue;

        this.dummy.position.set(fp.x, fp.y, fp.z);
        this.dummy.rotation.set(-Math.PI / 2, 0, fp.yaw);
        this.dummy.scale.set(0.26 * fp.side, 0.44, 1);
        this.dummy.updateMatrix();
        footprintMesh.setMatrixAt(count, this.dummy.matrix);

        const shade = THREE.MathUtils.lerp(0.24, 0.48, 1 - fade);
        this.color.setRGB(shade * 0.85, shade * 0.68, shade * 0.52).multiplyScalar(fade * fp.opacity);
        footprintMesh.setColorAt(count, this.color);
        count++;
      }
      footprintMesh.count = count;
      footprintMesh.instanceMatrix.needsUpdate = true;
      if (footprintMesh.instanceColor) footprintMesh.instanceColor.needsUpdate = true;
    }

    if (splashMesh) {
      let sCount = 0;
      for (let i = 0; i < this.maxSplashes; i++) {
        const sp = this.splashes[i];
        if (!sp.active) continue;
        sp.age += dt;
        if (sp.age >= sp.life) {
          sp.active = false;
          continue;
        }
        sp.vel.y -= 8.5 * dt;
        sp.pos.addScaledVector(sp.vel, dt);
        if (sp.pos.y < 0.01) {
          sp.pos.y = 0.01;
          sp.vel.y *= -0.2;
          sp.vel.multiplyScalar(0.6);
        }

        const lifeT = 1 - sp.age / sp.life;
        this.dummy.position.copy(sp.pos);
        this.dummy.rotation.set(sp.age * 6, sp.age * 4, 0);
        this.dummy.scale.setScalar(sp.scale * lifeT);
        this.dummy.updateMatrix();
        splashMesh.setMatrixAt(sCount, this.dummy.matrix);
        sCount++;
      }
      splashMesh.count = sCount;
      splashMesh.instanceMatrix.needsUpdate = true;
    }
  }
}
