import * as THREE from 'three';
import { FrameDesign, FrameShapeKind, LensKind } from './frame-designs';

const LENS_CX = 1.05;
export const FRAME_LENS_SPACING = 2 * LENS_CX;
const TAU = Math.PI * 2;

type PathLike = THREE.Shape | THREE.Path;

function traceLens(p: PathLike, kind: FrameShapeKind, s: number, side: number): void {
  const X = (x: number) => x * s * side;
  const Y = (y: number) => y * s;

  switch (kind) {
    case 'round':
      p.absellipse(0, 0, 0.9 * s, 0.82 * s, 0, TAU, false);
      break;
    case 'square': {
      const w = 0.86 * s;
      const h = 0.66 * s;
      const r = 0.24 * s;
      p.moveTo(-w + r, -h);
      p.lineTo(w - r, -h);
      p.quadraticCurveTo(w, -h, w, -h + r);
      p.lineTo(w, h - r);
      p.quadraticCurveTo(w, h, w - r, h);
      p.lineTo(-w + r, h);
      p.quadraticCurveTo(-w, h, -w, h - r);
      p.lineTo(-w, -h + r);
      p.quadraticCurveTo(-w, -h, -w + r, -h);
      break;
    }
    case 'rect': {
      const w = 0.82 * s;
      const h = 0.78 * s;
      const r = 0.2 * s;
      p.moveTo(-w + r, -h);
      p.lineTo(w - r, -h);
      p.quadraticCurveTo(w, -h, w, -h + r);
      p.lineTo(w, h - r);
      p.quadraticCurveTo(w, h, w - r, h);
      p.lineTo(-w + r, h);
      p.quadraticCurveTo(-w, h, -w, h - r);
      p.lineTo(-w, -h + r);
      p.quadraticCurveTo(-w, -h, -w + r, -h);
      break;
    }
    case 'clubmaster':
      p.moveTo(X(-0.92), Y(0.68));
      p.lineTo(X(0.92), Y(0.68));
      p.bezierCurveTo(X(0.98), Y(0.3), X(0.92), Y(-0.1), X(0.72), Y(-0.42));
      p.bezierCurveTo(X(0.55), Y(-0.72), X(0.2), Y(-0.78), X(0), Y(-0.78));
      p.bezierCurveTo(X(-0.2), Y(-0.78), X(-0.55), Y(-0.72), X(-0.72), Y(-0.42));
      p.bezierCurveTo(X(-0.92), Y(-0.1), X(-0.98), Y(0.3), X(-0.92), Y(0.68));
      break;
    case 'aviator':
      p.moveTo(X(-0.9), Y(0.58));
      p.bezierCurveTo(X(-0.4), Y(0.78), X(0.45), Y(0.78), X(0.9), Y(0.58));
      p.bezierCurveTo(X(0.96), Y(0.2), X(0.88), Y(-0.25), X(0.62), Y(-0.55));
      p.bezierCurveTo(X(0.4), Y(-0.8), X(0.05), Y(-0.78), X(-0.2), Y(-0.6));
      p.bezierCurveTo(X(-0.55), Y(-0.36), X(-0.86), Y(0.05), X(-0.9), Y(0.58));
      break;
    case 'cateye':
      p.moveTo(X(-0.86), Y(0.5));
      p.bezierCurveTo(X(-0.4), Y(0.68), X(0.35), Y(0.78), X(0.96), Y(0.82));
      p.bezierCurveTo(X(1.06), Y(0.5), X(0.96), Y(0.05), X(0.68), Y(-0.34));
      p.bezierCurveTo(X(0.45), Y(-0.7), X(0), Y(-0.76), X(-0.3), Y(-0.6));
      p.bezierCurveTo(X(-0.68), Y(-0.38), X(-0.9), Y(-0.02), X(-0.86), Y(0.5));
      break;
    case 'butterfly':
      p.moveTo(X(-0.84), Y(0.46));
      p.bezierCurveTo(X(-0.3), Y(0.6), X(0.3), Y(0.76), X(1.0), Y(0.9));
      p.bezierCurveTo(X(1.12), Y(0.55), X(1.0), Y(0), X(0.7), Y(-0.4));
      p.bezierCurveTo(X(0.42), Y(-0.78), X(-0.05), Y(-0.82), X(-0.38), Y(-0.62));
      p.bezierCurveTo(X(-0.72), Y(-0.38), X(-0.9), Y(0), X(-0.84), Y(0.46));
      break;
  }
  p.closePath();
}

function traceBrow(p: PathLike, s: number, side: number): void {
  const X = (x: number) => x * s * side;
  const Y = (y: number) => y * s;
  p.moveTo(X(-0.98), Y(0.78));
  p.quadraticCurveTo(X(0), Y(0.94), X(1.04), Y(0.88));
  p.lineTo(X(1.08), Y(0.66));
  p.quadraticCurveTo(X(0.1), Y(0.72), X(-0.8), Y(0.56));
  p.quadraticCurveTo(X(-1.0), Y(0.6), X(-0.98), Y(0.78));
  p.closePath();
}

function lensShape(kind: FrameShapeKind, scale: number, side: number): THREE.Shape {
  const shape = new THREE.Shape();
  traceLens(shape, kind, scale, side);
  return shape;
}

function tube(points: number[][], radius: number, radial = 14): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  return new THREE.TubeGeometry(curve, 36, radius, radial, false);
}

export interface GlassesModel {
  group: THREE.Group;
  lensMeshes: THREE.Mesh[];
  fitTemples: (clearance: (dir: number, x: number, y: number, z: number) => number) => void;
  dispose: () => void;
}

export function buildGlassesModel(design: FrameDesign): GlassesModel {
  const group = new THREE.Group();
  const lensMeshes: THREE.Mesh[] = [];
  const templeFitters: Array<(clearance: Parameters<GlassesModel['fitTemples']>[0]) => void> = [];
  const disposeList: { dispose: () => void }[] = [];
  const trackG = <T extends THREE.BufferGeometry>(g: T): T => {
    disposeList.push(g);
    return g;
  };
  const trackM = <T extends THREE.Material>(m: T): T => {
    disposeList.push(m);
    return m;
  };

  const isMetal = design.finish === 'metal';
  const isAcetate = design.finish === 'acetate';

  const frameMat = trackM(
    new THREE.MeshPhysicalMaterial({
      color: design.color,
      metalness: isMetal ? 0.85 : 0.18,
      roughness: isMetal ? 0.2 : 0.26,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
      envMapIntensity: isMetal ? 1.5 : 1.15
    })
  );
  const secondaryMat = trackM(
    new THREE.MeshPhysicalMaterial({
      color: design.color2 ?? design.color,
      metalness: isMetal ? 0.85 : 0.18,
      roughness: isMetal ? 0.22 : 0.28,
      clearcoat: 1,
      clearcoatRoughness: 0.14,
      envMapIntensity: isMetal ? 1.45 : 1.1
    })
  );
  const accentMat = trackM(
    new THREE.MeshPhysicalMaterial({
      color: design.accent ?? 0xd9b06a,
      metalness: 0.95,
      roughness: 0.18,
      clearcoat: 0.6,
      envMapIntensity: 1.7
    })
  );
  const browMat = trackM(
    new THREE.MeshPhysicalMaterial({
      color: design.brow ?? 0x1b1916,
      metalness: 0.05,
      roughness: 0.42,
      clearcoat: 0.65,
      clearcoatRoughness: 0.25,
      envMapIntensity: 0.45
    })
  );
  const lensMat = trackM(
    new THREE.MeshPhysicalMaterial({
      color: 0xdbe9ff,
      transparent: true,
      opacity: 0.08,
      roughness: 0.02,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
      side: THREE.FrontSide,
      depthWrite: false,
      envMapIntensity: 1.8
    })
  );

  const holeScale = Math.min(0.93, Math.max(0.79, 1 - design.rim * 0.014));
  const rimDepth = isMetal ? 0.14 : 0.22;
  const bevel = isMetal ? 0.022 : 0.035;
  const rimRadius = isMetal ? 0.058 : 0.078;
  const side = 1;
  const model = new THREE.Group();

  for (const dir of [-1, 1]) {
    const lensGroup = new THREE.Group();
    lensGroup.position.x = dir * LENS_CX;

    // Rim: extruded ring with a hole for the lens
    const outer = lensShape(design.shape, 1, side);
    const hole = new THREE.Path();
    traceLens(hole, design.shape, holeScale, side);
    outer.holes.push(hole);
    const rimGeo = trackG(
      new THREE.ExtrudeGeometry(outer, {
        depth: rimDepth,
        bevelEnabled: true,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelSegments: 3,
        curveSegments: 26
      })
    );
    rimGeo.translate(0, 0, -rimDepth / 2);
    const rim = new THREE.Mesh(rimGeo, frameMat);
    if (dir === -1) rim.rotation.y = Math.PI;
    lensGroup.add(rim);

    // Mirror across X so the single-sided clear lens still faces the camera.
    const lensGeo = trackG(new THREE.ShapeGeometry(lensShape(design.shape, holeScale * 1.02, side), 26));
    const lens = new THREE.Mesh(lensGeo, lensMat);
    lens.scale.x = dir;
    lens.position.z = 0.05;
    lens.renderOrder = 2;
    lensMeshes.push(lens);
    lensGroup.add(lens);

    // Browline for clubmaster
    if (design.shape === 'clubmaster') {
      const browShape = new THREE.Shape();
      traceBrow(browShape, 1, side);
      const browPlateGeo = trackG(
        new THREE.ExtrudeGeometry(browShape, {
          depth: 0.26,
          bevelEnabled: true,
          bevelThickness: 0.03,
          bevelSize: 0.025,
          bevelSegments: 2,
          curveSegments: 16
        })
      );
      browPlateGeo.translate(0, 0, -0.03);
      const browPlate = new THREE.Mesh(browPlateGeo, browMat);
      if (dir === -1) browPlate.rotation.y = Math.PI;
      lensGroup.add(browPlate);
    }

    model.add(lensGroup);
  }

  // Bridge(s)
  const innerEdge = LENS_CX - 0.9;
  const bridgeR = isMetal ? 0.052 : 0.074;
  const bridgeMat = design.finish === 'mixed' ? accentMat : frameMat;
  const bEnd = innerEdge + 0.14;
  const bridgePts = [
    [-bEnd, 0.27, 0.03],
    [-bEnd * 0.5, 0.38, 0.09],
    [0, 0.41, 0.1],
    [bEnd * 0.5, 0.38, 0.09],
    [bEnd, 0.27, 0.03]
  ];
  if (!design.doubleBridge) {
    model.add(new THREE.Mesh(trackG(tube(bridgePts, bridgeR)), bridgeMat));
  } else {
    const upper = [
      [-bEnd - 0.04, 0.38, 0.04],
      [0, 0.44, 0.12],
      [bEnd + 0.04, 0.38, 0.04]
    ];
    const lower = [
      [-bEnd - 0.02, 0.18, 0.04],
      [0, 0.2, 0.1],
      [bEnd + 0.02, 0.18, 0.04]
    ];
    model.add(new THREE.Mesh(trackG(tube(upper, 0.05)), accentMat));
    model.add(new THREE.Mesh(trackG(tube(lower, 0.045)), accentMat));
  }

  // Temples (arms)
  for (const dir of [-1, 1]) {
    const pts = [
      [dir * 1.88, 0.3, 0.02],
      [dir * 2.06, 0.33, -0.28],
      [dir * 2.13, 0.31, -1.1],
      [dir * 2.1, 0.18, -2.0],
      [dir * 2.0, -0.04, -2.55],
      [dir * 1.92, -0.22, -2.72]
    ];
    const templeMat = design.color2 !== undefined && isAcetate ? secondaryMat : frameMat;
    const arm = trackG(tube(pts, rimRadius + 0.012, 16));
    model.add(new THREE.Mesh(arm, templeMat));

    const tip = new THREE.Mesh(
      trackG(new THREE.SphereGeometry(rimRadius + 0.018, 16, 12)),
      isAcetate ? secondaryMat : accentMat
    );
    tip.position.set(dir * 1.92, -0.22, -2.72);
    model.add(tip);

    const vertices = arm.getAttribute('position');
    const rest = vertices.clone();
    templeFitters.push((clearance) => {
      const offsets = pts.map(([x, y, z], i) => i ? clearance(dir, x, y, z) * Math.min(1, -z / 0.65) : 0);
      for (let i = 0; i < vertices.count; i++) {
        const z = rest.getZ(i);
        let j = 0;
        while (j < pts.length - 2 && z < pts[j + 1][2]) j++;
        const t = THREE.MathUtils.clamp((pts[j][2] - z) / (pts[j][2] - pts[j + 1][2]), 0, 1);
        vertices.setX(i, rest.getX(i) + dir * THREE.MathUtils.lerp(offsets[j], offsets[j + 1], t));
      }
      vertices.needsUpdate = true;
      arm.computeVertexNormals();
      arm.computeBoundingSphere();
      tip.position.x = pts[pts.length - 1][0] + dir * offsets[offsets.length - 1];
    });

    // Hinge
    if (design.accent !== undefined || isMetal) {
      const hinge = new THREE.Mesh(
        trackG(new THREE.CylinderGeometry(rimRadius + 0.025, rimRadius + 0.025, 0.18, 20)),
        accentMat
      );
      hinge.rotation.x = Math.PI / 2;
      hinge.position.set(dir * 1.9, 0.3, -0.02);
      model.add(hinge);
    }
  }

  // Nose pads for metal frames
  if (isMetal || design.finish === 'mixed') {
    const padMat = trackM(
      new THREE.MeshPhysicalMaterial({
        color: 0xfff8ef,
        transparent: true,
        opacity: 0.78,
        roughness: 0.18,
        clearcoat: 1,
        envMapIntensity: 1
      })
    );
    for (const dir of [-1, 1]) {
      const pad = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.075, 16, 12)), padMat);
      pad.scale.set(0.65, 1.1, 0.5);
      pad.position.set(dir * 0.26, -0.04, 0.15);
      pad.rotation.z = dir * 0.35;
      model.add(pad);

      const arm = new THREE.Mesh(trackG(tube([[dir * 0.18, 0.2, 0.06], [dir * 0.24, 0.08, 0.13], [dir * 0.27, -0.02, 0.16]], 0.018, 8)), accentMat);
      model.add(arm);
    }
  }

  model.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = false;
      obj.receiveShadow = false;
    }
  });

  group.add(model);
  group.userData['model'] = model;

  const dispose = () => {
    disposeList.forEach((d) => {
      try {
        d.dispose();
      } catch {
        // ignore dispose errors
      }
    });
  };

  return { group, lensMeshes, fitTemples: (clearance) => templeFitters.forEach((fit) => fit(clearance)), dispose };
}

export function applyLensKind(model: GlassesModel, kind: LensKind): void {
  const mat = model.lensMeshes[0]?.material as THREE.MeshPhysicalMaterial | undefined;
  const visible = kind !== 'none';
  model.lensMeshes.forEach((m) => (m.visible = visible));
  if (!mat) return;
  if (kind === 'clear') {
    mat.color.setHex(0xdbe9ff);
    mat.opacity = 0.08;
    mat.metalness = 0;
    mat.clearcoat = 0.1;
    mat.envMapIntensity = 0.28;
  } else if (kind === 'sun') {
    mat.color.setHex(0x241c18);
    mat.opacity = 0.82;
    mat.metalness = 0.35;
    mat.clearcoat = 1;
    mat.envMapIntensity = 1.8;
  } else if (kind === 'blue') {
    mat.color.setHex(0x6f8bff);
    mat.opacity = 0.46;
    mat.metalness = 0.12;
    mat.clearcoat = 1;
    mat.envMapIntensity = 1.8;
  }
  mat.needsUpdate = true;
}

export function removeModel(model: GlassesModel): void {
  model.group.parent?.remove(model.group);
  model.dispose();
}
