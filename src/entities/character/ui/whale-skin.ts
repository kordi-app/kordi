import * as THREE from "three";

/** Unwrapped lengthwise, with the snout at the top and the seam along the belly. */
export function makeWhaleSkin() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(512, 512);
  const back = ctx.createLinearGradient(0, 0, 1, 0);
  back.addColorStop(0, "#c6dce7");
  back.addColorStop(0.23, "#82adc8");
  back.addColorStop(0.31, "#557fae");
  back.addColorStop(0.5, "#353f72");
  back.addColorStop(0.69, "#557fae");
  back.addColorStop(0.77, "#82adc8");
  back.addColorStop(1, "#c6dce7");
  ctx.fillStyle = back;
  ctx.fillRect(0, 0, 1, 1);
  ctx.lineCap = "round";

  for (const mirror of [false, true]) {
    ctx.save();
    if (mirror) {
      ctx.translate(1, 0);
      ctx.scale(-1, 1);
    }

    // Two low ridges flank the blowholes on the crown.
    ctx.beginPath();
    ctx.moveTo(0.488, 0.33);
    ctx.bezierCurveTo(0.473, 0.348, 0.477, 0.371, 0.489, 0.379);
    ctx.bezierCurveTo(0.484, 0.359, 0.485, 0.345, 0.488, 0.33);
    ctx.fillStyle = "#303e67";
    ctx.fill();

    // The countershading follows the jaw and runs out in a fine line on the tail stock.
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0.24, 0);
    ctx.bezierCurveTo(0.215, 0.12, 0.196, 0.20, 0.222, 0.30);
    ctx.bezierCurveTo(0.215, 0.43, 0.145, 0.72, 0.10, 1);
    ctx.lineTo(0, 1);
    ctx.closePath();
    const belly = ctx.createLinearGradient(0, 0, 0.25, 0.2);
    belly.addColorStop(0, "#f3eaf0");
    belly.addColorStop(0.72, "#dce6ee");
    belly.addColorStop(1, "#a7c6dd");
    ctx.fillStyle = belly;
    ctx.fill();

    // Parallel folds fan from the chin and fade out behind the pectoral fin.
    for (let i = 1; i <= 5; i++) {
      const x = i * 0.032;
      ctx.beginPath();
      ctx.moveTo(x * 0.86, 0.048);
      ctx.bezierCurveTo(x * 1.18, 0.18, x * 1.24, 0.37, x * 0.65, 0.52 - i * 0.012);
      ctx.strokeStyle = "rgba(102,130,164,0.56)";
      ctx.lineWidth = 0.0024;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(0.235, 0);
    ctx.bezierCurveTo(0.216, 0.13, 0.197, 0.21, 0.239, 0.28);
    ctx.strokeStyle = "#56637d";
    ctx.lineWidth = 0.004;
    ctx.stroke();

    // A small, amber-rimmed eye with two reflections. It stays flush when viewed head-on.
    ctx.beginPath();
    ctx.ellipse(0.256, 0.274, 0.021, 0.018, -0.16, 0, Math.PI * 2);
    ctx.fillStyle = "#c3a78a";
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0.257, 0.273, 0.017, 0.015, -0.16, 0, Math.PI * 2);
    ctx.fillStyle = "#171e37";
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0.264, 0.267, 0.005, 0.004, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#fff4db";
    ctx.fill();

    // A crescent on each temple reads in profile as well as from the high game camera.
    ctx.beginPath();
    ctx.moveTo(0.389, 0.175);
    ctx.bezierCurveTo(0.324, 0.170, 0.316, 0.245, 0.389, 0.260);
    ctx.bezierCurveTo(0.355, 0.239, 0.352, 0.200, 0.389, 0.175);
    ctx.fillStyle = "#ffdf98";
    ctx.fill();

    for (let i = 0; i < 34; i++) {
      const t = i / 34;
      const x = 0.315 + 0.048 * Math.sin(t * 4.3) + 0.024 * Math.sin(i * 5.51);
      const y = 0.34 + 0.48 * t + 0.018 * Math.cos(i * 2.17);
      const r = 0.0017 + (i % 5) * 0.00055;
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.86, 0, 0, Math.PI * 2);
      ctx.fillStyle = i % 6 === 0 ? "#f4d9a7" : "#b2ccd9";
      ctx.fill();
    }
    ctx.restore();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
