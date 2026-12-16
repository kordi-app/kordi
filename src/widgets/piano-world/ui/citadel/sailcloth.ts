import * as THREE from "three";
import { canvasMap, panels } from "./sailcloth-map";
import { softenShadows } from "./visibility";

const tau = 2 * Math.PI;

function split(u: number, at: number) {
  return Math.max(0, 1 - Math.abs(u - at) * 22);
}

// Each panel is pinned along its support. The first row hangs off the spar,
// the pennant attaches at the left, and the awning rests on a walkable deck.
export function sailcloth(kind: keyof typeof panels, far = false, cut: "fore" | "main" | "aft" = "main") {
  const [left, top, width, height] = panels[kind];
  const columns = kind === "pennant" ? 12 : !far ? 48 : kind === "awning" ? 32 : 24;
  const rows = kind === "pennant" ? 4 : kind === "awning" || far ? 6 : 12;
  const lip = [-.5, .47, .49, .5, .502, .505, .51];
  const hem = [0, .82, .83, .84, .88, .94, 1];
  const cloth = new THREE.PlaneGeometry(1, 1, columns, rows);
  const { position, uv } = cloth.attributes;
  const wind = new THREE.BufferAttribute(new Float32Array(position.count * 3), 3);
  for (let i = 0; i < position.count; i++) {
    const u = (i % (columns + 1)) / columns, v = Math.floor(i / (columns + 1)) / rows;
    const x = u - .5;
    // Leave two texels inside the borders when sampling the shared atlas.
    uv.setXY(i, (left + 2 + (width - 4) * u) / 1024, 1 - (top + 2 + (height - 4) * v) / 1024);
    if (kind === "pennant") {
      const fork = 1 - Math.abs(2 * v - 1);
      const reach = u * (1 - .24 * fork * u ** 3);
      position.setXYZ(i, reach, (.5 - v) * (1 - .22 * u) - .14 * u + .06 * Math.sin(u * 7),
        .08 * u * Math.sin(8 * u + v));
      wind.setXYZ(i, 1.08 * reach + v * .13, .21 * u, 4.2);
    } else if (kind === "awning") {
      // Curve over the front beam, then hang in eight scallops. Only the
      // edge beyond the landing moves. The upper surface stays level.
      const row = Math.round(v * rows);
      const drop = Math.max(0, (row - 3) / 3);
      const scallop = Math.sin(8 * Math.PI * u);
      position.setXYZ(i, x, (row < 2 ? 0 : row === 2 ? -.025 : -.1) - drop * (.38 + .23 * scallop ** 2),
        lip[row] + .008 * drop * Math.sin(8 * tau * u));
      uv.setY(i, 1 - (top + 2 + (height - 4) * hem[row]) / 1024);
      wind.setXYZ(i, u * 3, .006 * drop, 2.1);
    } else {
      const ship = kind === "sail";
      const fold = tau * ((ship ? 6 : 4) * u + .09 * Math.sin(8 * u + v * 3));
      const belly = Math.sin(Math.PI * u) * Math.sin(Math.PI * v * .86);
      const tension = .5 - .5 * Math.cos(tau * 8 * u);
      // Keep the splits on matching grid lines at both levels of detail.
      let wear = .17 * u + .10 * split(u, 5 / 6);
      if (ship) {
        if (cut === "fore") wear = .19 * (1 - u) + .43 * split(u, .75) + .1 * split(u, .625);
        else if (cut === "aft") wear = .22 * u + .34 * split(u, .25) + .15 * split(u, 1 / 6);
        else wear = .24 * split(u, 1 / 6) + .19 * split(u, 17 / 24);
      }
      wear += .036 * Math.sin(u * 15) + .019 * Math.cos(u * 38) + .012 * Math.sin(u * 91);
      const sag = (ship ? .016 : .009) * tension * (1 - v);
      const billow = (ship ? 1.43 : .16) * belly + (.42 + v * .58) *
        ((ship ? .093 : .117) * Math.sin(fold) + .034 * Math.sin(2 * fold + v));
      position.setXYZ(i, x * (1 - .068 * v) + .015 * v * Math.sin(v * 7 + u * 4),
        -v - sag + wear * v ** 5, billow);
      wind.setXYZ(i, 1.4 * u + .39 * v, (ship ? .18 : .073) * v, ship ? 1.72 : 1.36);
    }
  }
  cloth.setAttribute("wind", wind);
  cloth.computeVertexNormals();
  return cloth;
}

export function rigging() {
  const time = { value: 0 };
  const map = typeof document === "undefined" ? null : canvasMap();
  const material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .95, map });
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  // Both passes use the same travelling wave. Vertex weights are zero at
  // the fastenings. Individual towers see the gust at different times.
  for (const m of [material, depth]) {
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = time;
      shader.vertexShader = "uniform float uWindTime; attribute vec3 wind;\n" + shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
         float phase = uWindTime * wind.z - 6.283185 * wind.x + dot(instanceMatrix[3].xyz, vec3(.14,.17,.21));
         transformed.z += wind.y * (sin(phase) + .28 * sin(1.83 * phase + 1.4));
         transformed.y += wind.y * .115 * cos(phase + wind.x);`,
      );
    };
  }
  softenShadows(material);
  return {
    material, depth, time,
    dispose() {
      map?.dispose();
      material.dispose();
      depth.dispose();
    },
  };
}
