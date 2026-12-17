import { BufferAttribute, BufferGeometry, Mesh, type LoadingManager } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const reduced = new WeakMap<BufferGeometry, BufferGeometry>();

/** Optional index buffers produced by scripts/pack-hall-lods.mjs. The two
 * geometries share all vertex data including skin weights and painted colours. */
export class HallModelLoader extends GLTFLoader {
  constructor(manager?: LoadingManager) {
    super(manager);
    this.register(parser => ({
      name: "KordiHallLod",
      afterRoot: async ({ scene }) => {
        const pending: Promise<void>[] = [];
        scene.traverse(object => {
          if (!(object instanceof Mesh)) return;
          const source = object.geometry;
          const id = source.userData.kordiLodIndex;
          if (!Number.isInteger(id)) return;
          pending.push(parser.getDependency("accessor", id).then((index: BufferAttribute) => {
            if (!(index instanceof BufferAttribute) || index.itemSize !== 1 || index.count % 3) return;
            const geometry = new BufferGeometry();
            geometry.userData = source.userData;
            for (const key in source.attributes) geometry.setAttribute(key, source.attributes[key]);
            geometry.setIndex(index);
            geometry.boundingBox = source.boundingBox;
            geometry.boundingSphere = source.boundingSphere;
            reduced.set(source, geometry);
          }).catch(() => { /* Keep the original mesh if an optional index is missing. */ }));
        });
        await Promise.all(pending);
      },
    }));
  }
}

export function reducedGeometry(source: BufferGeometry) {
  return reduced.get(source);
}
