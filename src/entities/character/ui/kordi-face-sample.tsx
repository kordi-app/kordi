import { BODY_COLORS } from "../model/catalog";
import { FACE_DESIGN } from "../model/face-design";
import type { BodyColor, FaceId } from "../model/types";

const { cheek, eye, sparkleEye, glint, star, sleepy, happy, mouth, ink, light, blush } = FACE_DESIGN;
const happyEdge = Math.sqrt(happy.radius ** 2 - happy.cutoff ** 2);

function Eye({ face, side }: { face: FaceId; side: number }) {
  if (face === "sleepy") {
    return <ellipse rx={sleepy.rx} ry={sleepy.ry} fill={ink} transform={`matrix(1 ${sleepy.tilt} 0 1 0 0)`} />;
  }
  if (face === "smile") {
    return <path d={`M ${-happyEdge} ${happy.cutoff} A ${happy.radius} ${happy.radius} 0 0 0 ${happyEdge} ${happy.cutoff}`}
      transform={`translate(0 ${happy.center})`} fill="none" stroke={ink} strokeWidth={happy.stroke} strokeLinecap="round" />;
  }
  const sparkle = face === "sparkle";
  const glintScale = sparkle ? glint.sparkleScale : glint.defaultScale;
  const oval = sparkle ? sparkleEye : eye;
  return <g transform={sparkle ? `scale(${sparkleEye.scale}) matrix(1 ${sparkleEye.tilt} 0 1 0 0)` : undefined}>
    <ellipse rx={oval.rx} ry={oval.ry} fill={ink} />
    <ellipse cx={glint.x * (sparkle ? 1 : -side)} cy={glint.y} rx={glint.rx * glintScale} ry={glint.ry * glintScale} fill={light} />
    {sparkle && <ellipse cx={star.x} cy={star.y} rx={star.rx} ry={star.ry} fill={light} />}
  </g>;
}

/** A lightweight front view of the same face paint. No second 3D scene per inventory tile. */
export function KordiFaceSample({ face, body = "cream", className }: { face: FaceId; body?: BodyColor; className?: string }) {
  return <svg aria-hidden="true" focusable="false" className={className} data-face-preview={face} viewBox="-0.56 -1.44 1.12 0.99">
    <g transform="scale(1 -1)">
      <path d="M 0 1.39 C .29 1.39 .50 1.19 .50 .90 S .36 .50 0 .50 -.50 .62 -.50 .90 -.29 1.39 0 1.39 Z"
        fill={BODY_COLORS[body]} stroke={ink} strokeOpacity=".14" strokeWidth=".014" />
      {[-1, 1].map(side => <g key={side} transform={`scale(${side} 1)`}>
        <ellipse cx={cheek.x} cy={cheek.y} rx={cheek.rx} ry={cheek.ry} fill={blush} opacity={cheek.opacity} />
        <g transform={`translate(${eye.x} ${eye.y})`}><Eye face={face} side={side} /></g>
      </g>)}
      <path d={`M ${-mouth.radius} ${mouth.y} A ${mouth.radius} ${mouth.radius / mouth.squash} 0 0 1 ${mouth.radius} ${mouth.y}`}
        fill="none" stroke={ink} strokeWidth={mouth.stroke} strokeLinecap="round" />
    </g>
  </svg>;
}
