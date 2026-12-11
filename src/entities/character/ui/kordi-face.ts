import type { FaceId } from "../model/types";

export const FACE_STYLE: Record<FaceId, number> = { default: 0, smile: 1, sparkle: 2, sleepy: 3 };

/** Ink and catchlights are painted on the head in one pass, not overlapping its depth. */
export const FACE_PAINT = /* glsl */ `
float maskEdge(float d) {
  float pixel = max(fwidth(d), 0.001);
  return 1.0 - smoothstep(-pixel * 0.55, pixel * 0.55, d);
}

vec3 kordiFace(vec3 base, vec3 p, vec3 blushTint, float expression, out float inkMask) {
  float front = smoothstep(0.18, 0.30, p.z);
  vec2 cheek = (vec2(abs(p.x), p.y) - vec2(0.325, 0.856)) / vec2(0.081, 0.059);
  base = mix(base, blushTint, (1.0 - smoothstep(0.78, 1.04, length(cheek))) * 0.78 * front);

  vec2 eye = vec2(abs(p.x) - 0.19, p.y - 0.948);
  float eyeInk;
  float glint = 0.0;
  if (expression > 2.5) {
    eyeInk = maskEdge(length(vec2(eye.x, eye.y + eye.x * 0.12) / vec2(0.073, 0.013)) - 1.0);
  } else if (expression > 0.5 && expression < 1.5) {
    vec2 arch = eye + vec2(0.0, 0.054);
    eyeInk = maskEdge(max(abs(length(arch) - 0.060) - 0.014, 0.018 - arch.y));
  } else {
    float sparkle = step(1.5, expression);
    vec2 oval = eye / mix(1.0, 1.18, sparkle);
    oval.y -= 0.11 * oval.x;
    eyeInk = maskEdge(length(oval / vec2(0.057, 0.069)) - 1.0);
    float light = maskEdge(length((oval - vec2(0.009, 0.023)) / vec2(0.014, 0.012)) - 1.0);
    float star = maskEdge(length((oval + vec2(0.019, 0.015)) / vec2(0.010, 0.008)) - 1.0);
    glint = max(light, sparkle * star);
  }
  vec2 smile = vec2(p.x, p.y - 0.904);
  float mouth = maskEdge(max(abs(length(smile * vec2(1.0, 1.38)) - 0.046) - 0.009, smile.y - 0.008));
  vec3 ink = mix(vec3(0.038, 0.024, 0.018), vec3(0.66, 0.53, 0.43), glint);
  inkMask = front * max(eyeInk, mouth);
  return mix(base, ink, inkMask);
}
`;
