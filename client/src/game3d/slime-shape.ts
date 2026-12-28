import {
  MathUtils,
  type Object3D,
  Quaternion,
  SphereGeometry,
  SplineCurve,
  Vector2,
  Vector3,
} from "three";

/** 물방울 모양 몸의 옆선 (바닥 중심 → 꼭대기) */
export const OUTLINE = new SplineCurve(
  [
    [0, 0],
    [0.36, 0],
    [0.53, 0.05],
    [0.575, 0.2],
    [0.53, 0.4],
    [0.4, 0.6],
    [0.22, 0.74],
    [0.09, 0.82],
    [0, 0.85],
  ].map(([x, y]) => new Vector2(x, y)),
);
export const PROFILE = OUTLINE.getPoints(24);

export const BALL = new SphereGeometry(1, 14, 10);

/** 몸 표면의 (높이, 좌우 각도) 위치에 바깥을 보도록 붙인다 */
export const stick = (
  part: Object3D,
  height: number,
  angle: number,
  gap = 0,
) => {
  const upper = PROFILE.findIndex(({ x, y }) => y > height && x < 0.575);
  const a = PROFILE[upper - 1];
  const b = PROFILE[upper];
  const ratio = MathUtils.clamp((height - a.y) / (b.y - a.y), 0, 1);
  const radius = MathUtils.lerp(a.x, b.x, ratio);
  const normal = new Vector3(
    Math.sin(angle) * (b.y - a.y),
    a.x - b.x,
    Math.cos(angle) * (b.y - a.y),
  ).normalize();
  part.position
    .set(Math.sin(angle) * radius, height, Math.cos(angle) * radius)
    .addScaledVector(normal, gap);
  part.quaternion.copy(
    new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), normal),
  );
};
