import * as THREE from "three";

// One mipmapped atlas for the whole keep. UVs follow the folds, including
// the repaired cloth at the loft and the same insignia on the ship.
export const panels = {
  sail: [0, 0, 1024, 512],
  hanging: [0, 512, 384, 512],
  pennant: [384, 512, 640, 192],
  awning: [384, 704, 640, 320],
} as const;

function crest(c: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  const gold = "#ddb367", linen = "#ffedbd";
  c.save();
  c.translate(x, y);
  c.scale(radius / 100, radius / 100);
  c.strokeStyle = gold;
  c.lineWidth = 4;
  c.fillStyle = "#28444b";
  c.beginPath();
  c.arc(0, 0, 96, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.lineWidth = 1.5;
  c.beginPath();
  c.arc(0, 0, 86, 0, Math.PI * 2);
  c.stroke();
  for (let i = 0; i < 16; i++) {
    c.fillStyle = gold;
    c.fillRect(-1.5, -94, 3, i % 4 ? 5 : 12);
    c.rotate(Math.PI / 8);
  }
  // Flukes, stock and the little compass star in the anchor ring.
  c.strokeStyle = linen;
  c.lineWidth = 8;
  c.stroke(new Path2D("M0 -27 V61 M-32 -15 H32 M-59 21 Q-50 50 0 62 Q50 50 59 21"));
  c.fillStyle = linen;
  c.fill(new Path2D("M-66 10 L-68 40 L-39 24 Z M66 10 L68 40 L39 24 Z"));
  c.beginPath();
  c.arc(0, -46, 18, 0, Math.PI * 2);
  c.lineWidth = 4;
  c.stroke();
  c.fillStyle = gold;
  c.fill(new Path2D("M0 -74 L5 -51 L26 -46 L5 -41 L0 -24 L-5 -41 L-26 -46 L-5 -51 Z"));
  c.restore();
}

export function canvasMap() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const c = canvas.getContext("2d")!;
  const red = "#963e30", gold = "#f0c177", cream = "#dfc99e";
  for (const [kind, [x, y, w, h]] of Object.entries(panels)) {
    c.save();
    c.translate(x, y);
    c.beginPath();
    c.rect(0, 0, w, h);
    c.clip();
    const flag = kind === "pennant";
    const count = kind === "awning" ? 8 : kind === "hanging" ? 3 : flag ? 1 : 10;
    for (let i = 0; i < count; i++) {
      const stripe = kind === "awning" ? i % 2 : kind === "hanging" ? i === 1 : i === 0 || i === count - 1;
      c.fillStyle = flag ? "#ffffff" : stripe ? red : i % 2 ? cream : "#d6b98c";
      c.fillRect(Math.floor(w * i / count), 0, Math.ceil(w / count) + 1, h);
    }
    // Doubled hems and hand stitching down the panel seams.
    c.strokeStyle = flag ? "#442f26" : "#6f442b";
    c.lineWidth = 8;
    c.strokeRect(4, 4, w - 8, h - 8);
    c.strokeStyle = flag ? "#b99157" : gold;
    c.lineWidth = 3;
    c.strokeRect(11, 11, w - 22, h - 22);
    c.lineWidth = 1.5;
    for (let i = 1; i < count; i++) {
      const at = i * w / count;
      c.fillStyle = "#42250e66";
      c.fillRect(at - 3, 0, 4, h);
      c.setLineDash([5, 4]);
      c.strokeStyle = "#ffedb6c7";
      c.strokeRect(at - 4, 0, 7, h);
    }
    c.setLineDash([]);
    if (kind === "sail" || kind === "hanging") {
      const ship = kind === "sail";
      for (const side of [-1, 1]) {
        c.save();
        c.translate(side === 1 ? 0 : w, 0);
        c.scale(side, 1);
        c.fillStyle = "#80472d";
        c.fill(new Path2D("M0 0 H83 Q36 24 0 94 Z"));
        c.fillStyle = "#ccaa7f";
        c.translate(ship ? 238 : 59, side === 1 ? h * .69 : h * .21);
        c.rotate(side * .14);
        c.fillRect(-23, -32, 46, 64);
        c.setLineDash([4, 3]);
        c.strokeStyle = "#815933";
        c.strokeRect(-22, -31, 44, 62);
        c.restore();
      }
      for (let i = 0; i <= 8; i++) {
        c.fillStyle = "#d8ac68";
        c.strokeStyle = "#452c1b";
        c.lineWidth = 3;
        c.beginPath();
        c.arc(12 + i * (w - 24) / 8, 17, 6, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      }
      crest(c, w / 2, ship ? 218 : 181, ship ? 137 : 94);
    } else if (flag) {
      c.fillStyle = "#633e26";
      c.fill(new Path2D("M97 22 L110 80 L184 96 L110 112 L97 170 L84 112 L24 96 L84 80 Z"));
      c.fillRect(200, 92, w, 8);
    } else {
      c.fillStyle = gold;
      c.fillRect(0, 265, w, 5);
    }
    const shade = c.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, "#2e120d57");
    shade.addColorStop(.16, "#ffecb70a");
    shade.addColorStop(.78, "#fff1c300");
    shade.addColorStop(1, "#48251755");
    c.fillStyle = shade;
    c.fillRect(0, 0, w, h);
    c.restore();
  }
  c.fillStyle = "#48341b23";
  for (let i = 0; i < 1024; i += 3) {
    c.fillRect(i, 0, 1, 1024);
    c.fillRect(0, i, 1024, 1);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}
