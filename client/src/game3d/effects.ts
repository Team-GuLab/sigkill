import {
  AdditiveBlending,
  BoxGeometry,
  type BufferGeometry,
  Color,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  MathUtils,
  type Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  type Quaternion,
  SphereGeometry,
  Vector3,
} from "three";
import type { Point } from "./layout";
import { addMesh, createCanvasTexture } from "./shapes";

const CONFETTI_COLORS = ["#ffd23f", "#ff5d8f", "#4dabff", "#5be49b", "#b58cff"];

interface Particle {
  position: Vector3;
  velocity: Vector3;
  size: number;
  life: number;
  duration: number;
}

interface ParticleStyle {
  gravity: number;
  drag: number;
  spin: number;
  /** 연기처럼 커졌다가 사라지는지 여부 */
  isPuff?: boolean;
}

const dummy = new Object3D();

/** 정해진 개수를 돌려쓰는 파티클. 새로 만들지 않아 메모리가 늘지 않는다 */
class ParticlePool {
  readonly mesh: InstancedMesh;
  private readonly particles: (Particle | null)[];
  private readonly style: ParticleStyle;
  private next = 0;

  constructor(
    geometry: BufferGeometry,
    capacity: number,
    style: ParticleStyle,
  ) {
    this.style = style;
    this.particles = Array.from({ length: capacity }, () => null);
    this.mesh = new InstancedMesh(
      geometry,
      new MeshStandardMaterial({
        roughness: style.isPuff ? 1 : 0.3,
        transparent: style.isPuff,
        opacity: style.isPuff ? 0.7 : 1,
      }),
      capacity,
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    dummy.scale.setScalar(0);
    dummy.updateMatrix();
    for (let i = 0; i < capacity; i++) {
      this.mesh.setMatrixAt(i, dummy.matrix);
      this.mesh.setColorAt(i, new Color("#ffffff"));
    }
  }

  emit(particle: Omit<Particle, "duration">, color: string) {
    this.particles[this.next] = { ...particle, duration: particle.life };
    this.mesh.setColorAt(this.next, new Color(color));
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.visible = true;
    this.next = (this.next + 1) % this.particles.length;
  }

  update(delta: number) {
    if (!this.mesh.visible) return;
    const { gravity, drag, spin, isPuff } = this.style;
    let isActive = false;

    this.particles.forEach((particle, index) => {
      if (!particle) return;
      const { position, velocity } = particle;
      particle.life -= delta;
      velocity.y -= gravity * delta;
      velocity.multiplyScalar(Math.exp(-drag * delta));
      position.addScaledVector(velocity, delta);
      position.y = Math.max(0.04, position.y);

      const remain = Math.max(0, particle.life / particle.duration);
      const scale = isPuff
        ? (1 - remain * remain) * MathUtils.smoothstep(remain, 0, 0.5) * 1.5
        : Math.min(1, remain * 2.5);
      dummy.position.copy(position);
      dummy.rotation.set(particle.life * spin, particle.life * spin * 0.7, 0);
      dummy.scale.setScalar(particle.size * scale);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(index, dummy.matrix);

      if (remain === 0) this.particles[index] = null;
      else isActive = true;
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.visible = isActive;
  }
}

const createRingTexture = () =>
  createCanvasTexture(256, 256, context => {
    const ring = context.createRadialGradient(128, 128, 60, 128, 128, 126);
    ring.addColorStop(0, "rgba(255, 255, 255, 0)");
    ring.addColorStop(0.72, "rgba(255, 255, 255, 0.95)");
    ring.addColorStop(0.86, "rgba(255, 240, 200, 0.5)");
    ring.addColorStop(1, "rgba(255, 255, 255, 0)");
    context.fillStyle = ring;
    context.fillRect(0, 0, 256, 256);
  });

const createStarTexture = () =>
  createCanvasTexture(128, 128, context => {
    context.translate(64, 64);
    context.fillStyle = "#fff6c8";
    context.shadowColor = "#ffd84a";
    context.shadowBlur = 16;
    context.beginPath();
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4;
      const radius = i % 2 ? 8 : 54;
      context.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
    }
    context.fill();
  });

/** 잠깐 나타났다 사라지는 평면 (충격파, 별) */
interface Flash {
  mesh: Mesh;
  elapsed: number;
  duration: number;
  animate: (mesh: Mesh, progress: number) => void;
}

const PLANE = new PlaneGeometry(1, 1);

/** 먼지·젤리 방울·색종이·충격파·별 */
export class Effects {
  readonly group = new Group();
  private readonly dustPool = new ParticlePool(
    new IcosahedronGeometry(1, 1),
    60,
    { gravity: 0.4, drag: 3.2, spin: 0, isPuff: true },
  );
  private readonly dropPool = new ParticlePool(
    new SphereGeometry(1, 8, 6),
    80,
    { gravity: 13, drag: 0, spin: 0 },
  );
  private readonly confettiPool = new ParticlePool(
    new BoxGeometry(1.5, 1, 0.12),
    120,
    { gravity: 7.5, drag: 1.1, spin: 8 },
  );
  private readonly ringTexture = createRingTexture();
  private readonly starTexture = createStarTexture();
  private flashes: Flash[] = [];

  constructor() {
    for (const pool of [this.dustPool, this.dropPool, this.confettiPool]) {
      this.group.add(pool.mesh);
    }
  }

  dust({ x, z }: Point, count: number, radius: number, speed: number) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const direction = new Vector3(Math.cos(angle), 0, Math.sin(angle));
      this.dustPool.emit(
        {
          position: new Vector3(x, 0.1, z).addScaledVector(direction, radius),
          velocity: direction
            .multiplyScalar(speed)
            .setY(0.5 + Math.random() * 0.8),
          size: 0.05 + Math.random() * 0.04 * Math.min(2.5, speed),
          life: 0.5 + Math.random() * 0.4,
        },
        "#ffffff",
      );
    }
  }

  /** 슬라임에서 튀는 젤리 방울 */
  splash({ x, z }: Point, color: string, count: number) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2 + Math.random() * 3;
      this.dropPool.emit(
        {
          position: new Vector3(x, 0.3, z),
          velocity: new Vector3(
            Math.cos(angle) * speed,
            2.5 + Math.random() * 3.5,
            Math.sin(angle) * speed,
          ),
          size: 0.05 + Math.random() * 0.08,
          life: 0.7 + Math.random() * 0.4,
        },
        color,
      );
    }
  }

  confetti({ x, z }: Point, count: number) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.2 + Math.random() * 3.6;
      this.confettiPool.emit(
        {
          position: new Vector3(x + (Math.random() - 0.5) * 2, 0.4, z),
          velocity: new Vector3(
            Math.cos(angle) * speed,
            5 + Math.random() * 4.5,
            Math.sin(angle) * speed * 0.7,
          ),
          size: 0.055 + Math.random() * 0.035,
          life: 1.6 + Math.random() * 1.2,
        },
        CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      );
    }
  }

  shockwave({ x, z }: Point, size: number) {
    this.flash(this.ringTexture, 0.45, (mesh, progress) => {
      mesh.position.set(x, 0.1, z);
      mesh.rotation.x = -Math.PI / 2;
      mesh.scale.setScalar(size * (0.4 + 0.6 * (1 - (1 - progress) ** 3)));
      (mesh.material as MeshBasicMaterial).opacity = (1 - progress) * 0.6;
    });
  }

  /** 멀리 날아간 슬라임이 반짝 */
  star(position: Vector3, facing: Quaternion) {
    this.flash(this.starTexture, 0.55, (mesh, progress) => {
      mesh.position.copy(position);
      mesh.quaternion.copy(facing);
      mesh.rotateZ(progress * 1.6);
      mesh.scale.setScalar(Math.sin(progress * Math.PI) * 2.6 + 0.001);
    });
  }

  update(delta: number) {
    this.dustPool.update(delta);
    this.dropPool.update(delta);
    this.confettiPool.update(delta);
    this.flashes = this.flashes.filter(flash => {
      flash.elapsed += delta;
      const progress = Math.min(1, flash.elapsed / flash.duration);
      flash.animate(flash.mesh, progress);
      if (progress < 1) return true;
      this.group.remove(flash.mesh);
      (flash.mesh.material as MeshBasicMaterial).dispose();
      return false;
    });
  }

  private flash(
    map: MeshBasicMaterial["map"],
    duration: number,
    animate: Flash["animate"],
  ) {
    const material = new MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      toneMapped: false,
    });
    const mesh = addMesh(this.group, PLANE, material);
    animate(mesh, 0);
    this.flashes.push({ mesh, elapsed: 0, duration, animate });
  }
}
