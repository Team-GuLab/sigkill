import { MeshBasicMaterial, MeshStandardMaterial } from "three";

// 조각을 합친 도형(mergeParts)이 함께 쓰는 재질. 색은 정점에 들어 있다
/** 장신구와 소품. MATTE보다 살짝만 매끈하다 */
export const SATIN = new MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.6,
});

export const MATTE = new MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.8,
});

export const METAL = new MeshStandardMaterial({
  vertexColors: true,
  metalness: 0.35,
  roughness: 0.55,
});

/** 조명과 무관하게 또렷해야 하는 표정과 표시 */
export const FLAT = new MeshBasicMaterial({
  vertexColors: true,
  transparent: true,
  toneMapped: false,
});
