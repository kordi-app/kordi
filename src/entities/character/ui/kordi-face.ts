import { Color } from "three";
import { FACE_DESIGN } from "../model/face-design";
import type { FaceId } from "../model/types";

export const FACE_STYLE: Record<FaceId, number> = { default: 0, smile: 1, sparkle: 2, sleepy: 3 };
const { cheek, eye, sparkleEye, glint, star, sleepy, happy, mouth, ink, light } = FACE_DESIGN;
const num = (n: number) => n.toFixed(4);
const vec = (x: number, y: number) => `vec2(${num(x)}, ${num(y)})`;
const rgb = (hex: string) => `vec3(${new Color(hex).toArray().map(num).join(", ")})`;

/** Ink and catchlights are painted on the head in one pass, not overlapping its depth. */
export const FACE_PAINT = /* glsl */ `
float maskEdge(float d) {
  float pixel = max(fwidth(d), 0.001);
  return 1.0 - smoothstep(-pixel * 0.55, pixel * 0.55, d);
}

vec3 kordiFace(vec3 base, vec3 p, vec3 blushTint, float expression, out float inkMask) {
  float front = smoothstep(0.18, 0.30, p.z);
  vec2 cheek = (vec2(abs(p.x), p.y) - ${vec(cheek.x, cheek.y)}) / ${vec(cheek.rx, cheek.ry)};
  base = mix(base, blushTint, (1.0 - smoothstep(0.78, 1.04, length(cheek))) * ${num(cheek.opacity)} * front);

  vec2 eye = vec2(abs(p.x), p.y) - ${vec(eye.x, eye.y)};
  float eyeInk;
  float glint = 0.0;
  if (expression > 2.5) {
    eyeInk = maskEdge(length(vec2(eye.x, eye.y - eye.x * ${num(sleepy.tilt)}) / ${vec(sleepy.rx, sleepy.ry)}) - 1.0);
  } else if (expression > 0.5 && expression < 1.5) {
    vec2 arch = eye - ${vec(0, happy.center)};
    eyeInk = maskEdge(max(abs(length(arch) - ${num(happy.radius)}) - ${num(happy.stroke / 2)}, ${num(happy.cutoff)} - arch.y));
  } else {
    float sparkle = step(1.5, expression);
    vec2 oval = eye / mix(1.0, ${num(sparkleEye.scale)}, sparkle);
    oval.y -= sparkle * ${num(sparkleEye.tilt)} * oval.x;
    vec2 radius = mix(${vec(eye.rx, eye.ry)}, ${vec(sparkleEye.rx, sparkleEye.ry)}, sparkle);
    eyeInk = maskEdge(length(oval / radius) - 1.0);
    vec2 glintSize = ${vec(glint.rx, glint.ry)} * mix(${num(glint.defaultScale)}, ${num(glint.sparkleScale)}, sparkle);
    vec2 catchlight = ${vec(glint.x, glint.y)};
    catchlight.x *= mix(-sign(p.x), 1.0, sparkle);
    float light = maskEdge(length((oval - catchlight) / glintSize) - 1.0);
    float star = maskEdge(length((oval - ${vec(star.x, star.y)}) / ${vec(star.rx, star.ry)}) - 1.0);
    glint = max(light, sparkle * star);
  }
  vec2 smile = vec2(p.x, p.y - ${num(mouth.y)});
  float mouth = maskEdge(max(abs(length(smile * ${vec(1, mouth.squash)}) - ${num(mouth.radius)}) - ${num(mouth.stroke / 2)}, smile.y - 0.008));
  vec3 ink = mix(${rgb(ink)}, ${rgb(light)}, glint);
  inkMask = front * max(eyeInk, mouth);
  return mix(base, ink, inkMask);
}
`;
