// Reading 3D model files (GLB, glTF, OBJ, STL, PLY, FBX). The loaders are
// large, so this module loads only when someone imports a model.
import { Box3, BufferGeometry, Color, Mesh, type Material, type Object3D, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { PLYLoader } from 'three/examples/jsm/loaders/PLYLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ModelMesh, ModelSource } from '../state/assets';
import { boxProjectUVs } from '../generators/geometry-utils';
import { extensionOf, MAX_TRIANGLES } from './importers';
export async function readModelFile(file: File): Promise<ModelSource> {
  const ext = extensionOf(file.name);
  let root: Object3D;
  switch (ext) {
    case 'glb':
    case 'gltf': {
      const buf = await file.arrayBuffer();
      const gltf = await new GLTFLoader().parseAsync(buf, '');
      root = gltf.scene;
      break;
    }
    case 'obj':
      root = new OBJLoader().parse(await file.text());
      break;
    case 'stl': {
      const g = new STLLoader().parse(await file.arrayBuffer());
      root = new Mesh(g);
      break;
    }
    case 'ply': {
      const g = new PLYLoader().parse(await file.arrayBuffer());
      root = new Mesh(g);
      break;
    }
    case 'fbx':
      root = new FBXLoader().parse(await file.arrayBuffer(), '');
      break;
    default:
      throw new Error(`Formscape can't read .${ext} files. Use GLB, glTF, OBJ, STL, PLY or FBX.`);
  }
  return flattenModel(root, file.name);
}

export function flattenModel(root: Object3D, name: string): ModelSource {
  root.updateMatrixWorld(true);
  const meshes: ModelMesh[] = [];
  let triangles = 0;
  root.traverse((obj) => {
    const mesh = obj as Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    let g = (mesh.geometry as BufferGeometry).clone();
    // Keep only what styling needs; skinning and morph data would fight the baked transform.
    for (const attr of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(attr)) g.deleteAttribute(attr);
    g.morphAttributes = {};
    g.applyMatrix4(mesh.matrixWorld);
    if (!g.getIndex()) g = mergeVertices(g, 1e-5);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (!g.getAttribute('uv')) boxProjectUVs(g);
    triangles += (g.getIndex()?.count ?? g.getAttribute('position').count) / 3;
    const material = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as Material & { color?: Color };
    meshes.push({
      geometry: g,
      material,
      color: material?.color ? `#${material.color.getHexString()}` : undefined,
      name: mesh.name || `Mesh ${meshes.length + 1}`,
    });
  });
  if (!meshes.length) throw new Error(`${name} contains no meshes.`);
  if (triangles > MAX_TRIANGLES)
    throw new Error(`${name} has ${Math.round(triangles).toLocaleString()} triangles. Decimate it below ${MAX_TRIANGLES.toLocaleString()} and try again.`);

  // Fit to one unit; the Fit size control scales it from there.
  const box = new Box3();
  meshes.forEach((m) => {
    m.geometry.computeBoundingBox();
    if (m.geometry.boundingBox) box.union(m.geometry.boundingBox);
  });
  const size = box.getSize(new Vector3());
  const center = box.getCenter(new Vector3());
  const k = 1 / (Math.max(size.x, size.y, size.z) || 1);
  meshes.forEach((m) => {
    m.geometry.translate(-center.x, -center.y, -center.z);
    m.geometry.scale(k, k, k);
    m.geometry.computeBoundingSphere();
  });
  return { kind: 'model', name, meshes, triangles: Math.round(triangles) };
}
