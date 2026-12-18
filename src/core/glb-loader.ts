// src/core/glb-loader.ts — Charge les vrais modèles .glb (meubles, toilettes, véhicules, nature…)
// dans L8NOVA_ENGINE tout en gardant le rendu cartoon toon + contour d'encre assorti aux personnages 2D.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const loader = new GLTFLoader();
const cache = new Map<string, THREE.Group>();

export interface GlbOptions {
  /** Hauteur cible en mètres (le modèle est mis à l'échelle automatiquement). */
  height?: number;
  /** Position dans la scène. */
  pos?: [number, number, number];
  /** Rotation en radians [rx, ry, rz]. */
  rot?: [number, number, number];
  /** Ajoute un contour d'encre cartoon (inverted hull) autour de chaque mesh. */
  outline?: boolean;
  /** Couleur du contour d'encre (défaut : violet-noir L8NOVA). */
  outlineColor?: string;
  /** Épaisseur du contour (1.03 à 1.05 recommandé). */
  outlineScale?: number;
  /** Teinte de remplacement éventuelle. */
  tint?: string;
}

/**
 * Charge un .glb (depuis public/kits/...) avec mise en cache et style toon.
 * Ex: await loadToonGlb("/kits/furniture/toilet.glb", { height: 0.9, pos: [0.3, 0, 0.2] })
 */
export async function loadToonGlb(url: string, opts: GlbOptions = {}): Promise<THREE.Group> {
  let base = cache.get(url);
  if (!base) {
    const gltf = await loader.loadAsync(url);
    base = gltf.scene;
    cache.set(url, base);
  }
  const group = base.clone(true);

  const outlineColor = opts.outlineColor ?? "#1a1426";
  const outlineScale = opts.outlineScale ?? 1.035;
  const outlineMat = new THREE.MeshBasicMaterial({
    color: outlineColor,
    side: THREE.BackSide,
  });

  const meshes: THREE.Mesh[] = [];
  group.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      meshes.push(child as THREE.Mesh);
    }
  });

  for (const m of meshes) {
    m.castShadow = true;
    m.receiveShadow = true;

    // Convertir les matériaux PBR en toon/lambert cohérents avec l'éclairage L8NOVA
    const srcMat = m.material as THREE.MeshStandardMaterial;
    if (srcMat && srcMat.isMaterial) {
      const mat = new THREE.MeshLambertMaterial({
        color: opts.tint ? new THREE.Color(opts.tint) : srcMat.color?.clone() ?? new THREE.Color("#ffffff"),
        map: srcMat.map ?? null,
      });
      m.material = mat;
    }

    if (opts.outline !== false && m.geometry) {
      const hull = new THREE.Mesh(m.geometry, outlineMat);
      hull.scale.setScalar(outlineScale);
      hull.castShadow = false;
      hull.receiveShadow = false;
      m.add(hull);
    }
  }

  // Normaliser la taille (hauteur) et poser automatiquement les pieds au sol (y = 0)
  const box = new THREE.Box3().setFromObject(group);
  const size = new THREE.Vector3();
  box.getSize(size);
  if (opts.height && size.y > 0.001) {
    const s = opts.height / size.y;
    group.scale.setScalar(s);
    box.setFromObject(group);
  }
  const center = new THREE.Vector3();
  box.getCenter(center);
  group.position.x -= center.x;
  group.position.z -= center.z;
  group.position.y -= box.min.y;

  const wrapper = new THREE.Group();
  wrapper.add(group);
  if (opts.pos) wrapper.position.set(...opts.pos);
  if (opts.rot) wrapper.rotation.set(...opts.rot);
  return wrapper;
}
