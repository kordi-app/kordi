"use client";

import { streamSection } from "../../engine/island";
import { BEACH_SHORE_GLSL } from "./beach-shore";
import { POOL_PROFILE_GLSL } from "./pool-shore";
import { SEA_SURFACE_GLSL } from "./sea-surface";
import { PIANO_SURF_PHASE_GLSL } from "./piano-surf";
import { SURF_ATLAS } from "./surf-contact";
import { useContext, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { quality } from "../quality";
import { skyAt } from "../../engine/day-night";
import { SEA, STREAM_ROCKS, WATER_RIPPLES, WATER_RIPPLE_SECONDS, waterRipples } from "../../engine/water";
import { visibleSeaRows } from "./reflection-budget";
import { excludeFromWaterReflection, reflectionUniforms } from "./water-reflection";
import { CastPreviewContext } from "../neon-fishing/cast-preview";

/**
 * Stylised water: rippling normals from layered noise, a Fresnel blend toward
 * the sky's reflection (which follows the time of day), a sun glint and sheen,
 * and foam where the water meets land — along the beach, the stream's banks,
 * and under the waterfall. Near the shore the bed shows through, sand and
 * pebbles, before the blue deepens. Rings spread from whoever wades in it
 * (engine/water.ts keeps the last few). The stream runs: streaks follow the
 * current, gravel shows through on the inside of bends and foam parts round the
 * boulders standing in it. On capable devices, caustics play over the shallows,
 * sparkles flash on inland water, and the scene is mirrored softly in the
 * surface (water-reflection.tsx). Fog-aware, so the sea fades into the horizon.
 *
 * One program for all three waters (the kind is a uniform); the tiers differ
 * by defines: LOW_QUALITY (not high) drops caustics, sparkles and lacy foam,
 * MINIMAL also the pebbles and the boulders' wakes, REFLECT (high) adds the mirror.
 */
export type WaterKind = "sea" | "stream" | "pool";

const MODE: Record<WaterKind, number> = { sea: 0, stream: 1, pool: 2 };

const VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uWaves;
  varying vec3 vWorld;
  varying vec3 vChannel;
#ifdef STREAM_BED
  attribute float aBend;
#endif
  /** wave height, −1…1: crests catch a little more light */
  varying float vCrest;
#ifdef REFLECT
  uniform mat4 uReflMatrix;
  varying vec4 vRefl;
#endif
  #include <fog_pars_vertex>
  ${SEA_SURFACE_GLSL}
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    float w = uWaves > 0.0 ? seaHeight(world.xz, uTime) : 0.0;
    world.y += w;
    vCrest = w / 0.26;
    vWorld = world.xyz;
    vChannel = vec3(uv, 0.0);
#ifdef STREAM_BED
    vChannel.z = aBend;
#endif
#ifdef REFLECT
    vRefl = uReflMatrix * world;
#endif
    vec4 mvPosition = viewMatrix * world;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uMode;
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  uniform vec3 uSky;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uDark;
  /* sea: halfX, zMin, zMax, corner radius | stream: deck xMin, xMax, halfDepth, height over water | pool: centreX, centreZ, radius, fallsZ */
  uniform vec4 uShore;
  uniform float uOpacity;
  uniform vec3 uCastPreview;
  uniform vec4 uSeaCoast;
  /** the sand under the shallows */
  uniform vec3 uBed;
#ifdef SEA_SURF
  uniform sampler2D uSurfAtlas;
  uniform float uSurfOn;
#endif
  /** rings from someone wading: x, z, start time, strength */
  uniform vec4 uRipples[RIPPLES];
#ifndef MINIMAL
  /** boulders standing in the stream: x, z, radius, cross-stream offset */
  uniform vec4 uRocks[ROCKS];
#endif
#ifdef REFLECT
  uniform sampler2D uRefl;
  uniform vec2 uReflTexel;
  uniform float uReflOn;
  varying vec4 vRefl;
#endif
  varying vec3 vWorld;
  varying vec3 vChannel;
  varying float vCrest;
  #include <fog_pars_fragment>

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  vec2 flow() {
    return uMode > 0.5 && uMode < 1.5 ? vec2(0.0, uTime * 1.3) : vec2(uTime * 0.12, uTime * 0.09);
  }
  float ripples(vec2 p) {
    vec2 f = flow();
    return noise(p * 0.35 + f * 0.3) * 0.55 + noise(p * 0.95 - f * 0.6) * 0.3 + noise(p * 2.3 + f) * 0.15;
  }
  ${BEACH_SHORE_GLSL}
  ${SEA_SURFACE_GLSL}
#ifdef SEA_SURF
  ${PIANO_SURF_PHASE_GLSL}

  float pianoFoam(vec2 p, float shore) {
    vec2 uv = (p - vec2(${SURF_ATLAS.x.toFixed(2)}, ${SURF_ATLAS.z.toFixed(2)}))
      / vec2(${SURF_ATLAS.width.toFixed(2)}, ${SURF_ATLAS.depth.toFixed(2)});
    vec4 contact = vec4(1.0, 0.5, 0.5, 0.5);
    if (uSurfOn > 0.5 && all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0)))) {
      contact = texture2D(uSurfAtlas, uv);
    }
    float edge = contact.r * ${SURF_ATLAS.reach.toFixed(2)};
    if (shore >= 5.3 && edge >= 2.10) return 0.0;

    float phase = surfPhase(p, uTime);
    float pulse = surfSet(p, uTime);
    // Broken crests start in the shallows, lift into fine lace, then leave a soft backwash.
    float seams = noise(p * vec2(1.25, 2.8) + vec2(uTime * 0.032, uTime * 0.23));
    float breaks = smoothstep(0.27, 0.74, noise(vec2(p.x * 0.57, shore * 0.81 + uTime * 0.16)));
    float crest = smoothstep(0.80, 0.99, cos(phase + (seams - 0.5) * 0.29));
    float whiteWater = crest * breaks * (0.37 + 0.63 * seams) * (1.0 - smoothstep(2.2, 5.3, shore));
    float tail = smoothstep(0.45, 0.96, cos(phase - 0.68)) * (1.0 - smoothstep(0.12, 2.3, shore));
    float rim = (1.0 - smoothstep(0.03, 0.22 + 0.38 * crest, shore)) * (0.09 + tail * 0.27);
    float backwash = tail * breaks * smoothstep(0.43, 0.82, seams) * 0.24;
    float foam = max(whiteWater * 0.62, max(rim, backwash)) * pulse;

    if (edge < 2.10) {
      vec2 relative = (contact.bg - 0.5) * 9.0;
      float facingSea = smoothstep(-0.65, 0.85, relative.y);
      float rockPhase = surfPhase(p - vec2(relative.x * 0.6, (contact.a - 0.5) * 9.0), uTime);
      // Reach the seaward face first, sweep around the sides, then split into two short wakes.
      float impact = pow(max(0.0, cos(rockPhase - (1.0 - facingSea) * 0.78 - edge * 0.62)), 5.0);
      float foamWidth = 0.36 + 0.47 * impact + 0.12 * seams;
      float collar = 1.0 - smoothstep(0.09, foamWidth, edge);
      float leeward = (1.0 - smoothstep(-2.0, 0.18, relative.y)) * smoothstep(0.22, 0.78, abs(relative.x));
      float spread = pow(max(0.0, cos(rockPhase - 0.97 - edge * 0.71)), 5.0);
      float leaflet = smoothstep(0.13, 0.48, edge) * (1.0 - smoothstep(0.73, 1.88, edge));
      float textureMask = mix(0.38, 1.0, smoothstep(0.24, 0.82, seams));
      float wrap = collar * (0.09 + impact * mix(0.43, 0.91, facingSea)) + leeward * leaflet * spread * 0.55;
      float wash = smoothstep(.56, .97, cos(edge * 12.0 - rockPhase + seams * 2.5));
      float froth = collar * .48 + wash * leaflet * .34;
      foam = max(foam, (froth + wrap * pulse) * textureMask);
    }
    return foam;
  }
#endif

  vec2 bayNormalOffset(vec2 p, float e) {
    // A little wind ripple over the slow, landward swells.
    vec2 scale = vec2(0.75, 1.5);
    vec2 q = p * scale + vec2(0.013, 0.052) * uTime;
    float h = noise(q);
    vec2 textureSlope = vec2(h - noise(q + vec2(e * scale.x, 0.0)),
                             h - noise(q + vec2(0.0, e * scale.y))) * (0.16 / e);
    return textureSlope - pianoBayWaves(p, uTime).yz;
  }

  void main() {
    vec2 p = vWorld.xz;
    float e = 0.2;
    float bay = uMode < 0.5 ? pianoBay(p) : 0.0;
    vec2 slope = vec2(0.0);
    if (bay < 1.0) {
      float h = ripples(p);
      float strength = uMode < 0.5 ? 0.9 : 0.6;
      slope = vec2(h - ripples(p + vec2(e, 0.0)), h - ripples(p + vec2(0.0, e))) * (strength / e);
    }
    if (bay > 0.0) slope = mix(slope, bayNormalOffset(p, e), bay);
#ifdef SEA_SURF
    float depthInBay = p.y - ${SEA.zMax.toFixed(2)};
    if (bay > 0.0 && depthInBay > -0.3 && depthInBay < 14.0) {
      // The advancing crest has a slightly steeper face. Its light travels with the foam.
      float phase = surfPhase(p, uTime);
      float crestFace = sin(phase) + 0.46 * sin(2.0 * phase);
      float shoaling = (1.0 - smoothstep(3.4, 14.0, depthInBay)) * surfSet(p, uTime) * bay;
      slope += surfPhaseSlope(p) * (crestFace * shoaling * 0.078);
    }
#endif
    vec3 n = normalize(vec3(slope.x, 1.0, slope.y));

    // rings spreading from wading feet: a bright crest, a fainter one trailing inside, a push on the ripples
    float rings = 0.0;
    vec2 push = vec2(0.0);
    for (int i = 0; i < RIPPLES; i++) {
      vec4 ring = uRipples[i];
      float age = uTime - ring.z;
      if (ring.w <= 0.0 || age < 0.0 || age > RIPPLE_LIFE) continue;
      vec2 away = p - ring.xy;
      float dist = length(away);
      float front = dist - (0.3 + age * 1.6);
      float fade = 1.0 - age / RIPPLE_LIFE;
      fade *= fade * ring.w;
      rings += (smoothstep(0.17, 0.0, abs(front)) + 0.45 * smoothstep(0.12, 0.0, abs(front + 0.55)) * step(0.35, age)) * fade;
      push += away / max(dist, 0.001) * sin(clamp(front * 8.0, -3.1416, 3.1416)) * fade;
    }
    n = normalize(n + vec3(push.x, 0.0, push.y) * 0.45);

    vec3 V = normalize(cameraPosition - vWorld);
    float fresnel = 0.03 + 0.97 * pow(1.0 - max(dot(n, V), 0.0), 4.0);

    // distance to the water's edge (in world units), for depth colour and foam
    float shore;
    if (uMode < 0.5) {
      shore = max(beachShore(p, uShore), 0.0);
    } else if (uMode < 1.5) {
      shore = max(0.0, vChannel.y - abs(vChannel.x));
    } else {
      vec2 fromCentre = p - uShore.xy;
      float radial = length(fromCentre);
      float angle = radial > 0.001 ? atan(fromCentre.y, fromCentre.x) : 0.0;
      shore = max(0.0, uShore.z * (1.0 ${POOL_PROFILE_GLSL}) - radial);
    }
    // depth falls off exponentially: a clear shallow shelf, then the blue deepens steadily
    float reach = uMode < 0.5 ? 7.0 : 1.1;
    float bedDepth = shore;
    if (uMode < .5 && shore > 5.0) {
      // Match seaDepth. Only the surf follows the scallops at the sand's edge.
      float distanceOut = coastDistance(p, uShore);
      float contour = 2.0 * sin(dot(p, vec2(.18, .11))) + 1.6 * cos(dot(p, vec2(-.07, .21)));
      float shelf = distanceOut + clamp((distanceOut - 6.0) / 8.0, 0.0, 1.0) * contour;
      bedDepth = mix(shore, shelf, smoothstep(5.0, 8.0, shore));
    }
#ifdef STREAM_BED
    float side = clamp(vChannel.x / vChannel.y, -1.0, 1.0);
    float gravel = max(0.0, vChannel.z * side);
    float outerBank = max(0.0, -vChannel.z * side);
    bedDepth *= mix(1.0, 0.24, gravel) + 1.5 * outerBank;
#endif
    float depth = 1.0 - exp(-bedDepth / reach);
    vec3 water = mix(uShallow, uDeep, depth);
    if (uMode < .5) water *= mix(vec3(1.), vec3(.58, .71, .92), smoothstep(9., 16., bedDepth));
    // a band of lighter turquoise where the shelf drops off
    water += (uShallow - uDeep) * 0.18 * smoothstep(0.25, 0.5, depth) * smoothstep(0.85, 0.5, depth) * (1.0 - uDark);
    // see-through shallows: by the shore the bed shows, sand and pebbles, wobbling under the ripples
    float clearReach = uMode < 0.5 ? 3.4 : uMode < 1.5 ? 0.75 : 0.55;
    float clear = exp(-bedDepth / clearReach);
    vec3 bed = uBed;
#ifdef STREAM_BED
    bed *= mix(vec3(1.0), vec3(1.12, 1.01, 0.79), gravel);
#endif
#ifndef MINIMAL
    {
      vec2 g = (p + n.xz * 0.5) * (uMode < 0.5 ? 1.25 : 2.2);
      vec2 id = floor(g);
      float rnd = hash(id);
      vec2 spot = fract(g) - 0.5 - (vec2(rnd, hash(id + 7.3)) - 0.5) * 0.45;
      float size = 0.14 + rnd * 0.2;
      float pebble = smoothstep(size, size - 0.06, length(spot)) * step(0.3, rnd);
      bed *= mix(vec3(1.0), mix(vec3(0.58, 0.57, 0.56), vec3(0.86, 0.76, 0.64), hash(id + 3.1)), pebble);
    }
#endif
    // the water tints what lies under it
    water = mix(water, bed * mix(vec3(1.0), uShallow * 1.3, 0.45), clear * 0.85);
    // crests are a touch lighter, troughs a touch deeper
    water *= 1.0 + vCrest * 0.06;
    vec3 colour = mix(water, uSky, clamp(fresnel * 0.85, 0.0, 1.0));

    vec3 L = normalize(uSunDir);
    vec3 R = reflect(-L, n);
    float facing = max(dot(R, V), 0.0);
    float glint = pow(facing, 160.0);
    colour += uSunColor * glint * mix(1.6, 0.75, bay);
    // a broad, soft sheen around the sun's reflection
    colour += uSunColor * pow(facing, 18.0) * 0.08;

#ifndef LOW_QUALITY
    // light caustics dancing on the shallow bottom
    float c1 = noise(p * 1.15 + vec2(uTime * 0.35, uTime * 0.2));
    float c2 = noise(p * 1.4 - vec2(uTime * 0.25, -uTime * 0.3) + 3.7);
    float caustic = smoothstep(0.12, 0.0, abs(c1 - c2));
    colour += vec3(0.9, 1.0, 0.95) * caustic * (1.0 - depth) * mix(0.16, 0.055, bay) * (1.0 - uDark * 0.8);
    // Tessellated sparkles are hard to see on inland water, but read as square
    // flashes out at sea. Let the continuous sun reflection light the ocean.
    if (uMode > 0.5) {
      vec2 cell = floor(p * 3.0 + flow() * 2.0);
      float flash = step(0.94, hash(cell + floor(uTime * 3.0)));
      colour += uSunColor * flash * pow(facing, 6.0) * 0.6 * (1.0 - uDark * 0.6);
    }
#endif

    // foam: at the edge, broken up by moving noise
    float churn = noise(p * 1.7 + vec2(uTime * 0.7, -uTime * 0.5));
    float band = uMode < 0.5 ? 2.4 : 0.45;
    float foam = smoothstep(band, 0.0, shore + (churn - 0.5) * band);
    if (uMode < 0.5) {
      // Thin wash that separates into two interrupted seams, rather than
      // painting a solid white band along the entire beach.
      float wash = 0.5 + 0.5 * sin(uTime * 0.84 + p.x * 0.057 + p.y * 0.04);
      float rim = (1.0 - smoothstep(0.05, 0.88 + wash * 0.55, shore)) * (0.64 + 0.36 * churn);
      float rolling = 0.5 + 0.5 * sin(shore * 2.2 + uTime * 1.65 + churn * 1.3);
      float streak = smoothstep(0.82, 0.97, rolling) * (1.0 - smoothstep(1.3, 7.0, shore)) * churn;
      foam = max(rim, streak * 0.65);
#ifdef SEA_SURF
      if (bay > 0.0) {
        foam = mix(foam, pianoFoam(p, shore), bay);
      }
#endif
    } else if (uMode < 1.5) {
      // the current: long streaks running downstream (−z), quick ones midstream, lazy ones by the banks
      float mid = clamp(shore / vChannel.y, 0.0, 1.0);
      float drift = vChannel.x + 0.20 * sin(p.y * 0.83 + vChannel.x * 1.7 + uTime * 0.8);
      float lace = smoothstep(0.32, 0.76, noise(vec2(drift * 1.4, p.y * 1.1 + uTime * 1.8)));
      float slow = smoothstep(0.68, 0.90, noise(vec2(drift * 2.6, p.y * 0.70 + uTime * 1.3)));
      float quick = smoothstep(0.74, 0.96, noise(vec2(drift * 4.5 + 4.0, p.y * 0.62 + uTime * 2.4)));
      foam = max(foam * (0.38 + churn * 0.6), (slow * 0.22 + quick * 0.31 * mid) * lace);
#ifndef MINIMAL
      // …and parting round the boulders: a collar piled against the upstream face, a wake opening behind
      for (int i = 0; i < ROCKS; i++) {
        vec2 rel = p - uRocks[i].xy;
        float r = uRocks[i].z;
        if (rel.y > 1.6 || rel.y < -6.5) continue;
        float along = -rel.y;
        float across = vChannel.x - uRocks[i].w;
        float upstream = smoothstep(-0.24 * r, 0.85 * r, rel.y);
        float collar = (1.0 - smoothstep(r * 0.9, r + 0.23, length(rel))) * upstream * (0.34 + 0.46 * lace);
        float arm = r * 0.85 + along * 0.2;
        float behind = step(0.0, along);
        float wake = smoothstep(0.14 + along * 0.06, 0.0, abs(abs(across) - arm)) * smoothstep(5.5, 0.4, along) * behind * (0.45 + 0.55 * lace);
        float eddy = smoothstep(arm, arm * 0.2, abs(across)) * smoothstep(2.6, 0.2, along) * behind * lace * 0.55;
        foam = max(foam, max(collar, max(wake, eddy)));
      }
#endif
    } else {
      float d = abs(p.y - uShore.w);
      foam = max(foam * 0.42, (1.0 - smoothstep(0.1, 1.25, d + (churn - 0.5))) * (1.0 - smoothstep(1.4, 2.4, abs(p.x - uShore.x))));
      // rings pushed out across the pool from where the falls land
      float fromFalls = length(vec2(max(abs(p.x - uShore.x) - 1.8, 0.0), p.y - uShore.w - 0.3));
      foam = max(foam, smoothstep(0.7, 1.0, sin(fromFalls * 6.5 - uTime * 4.5)) * smoothstep(3.4, 0.6, fromFalls) * 0.22);
    }
#ifndef LOW_QUALITY
    // bubbly, lacy foam rather than flat white
    foam *= mix(0.55, 1.0, smoothstep(0.25, 0.7, noise(p * 5.5 + vec2(0.0, uTime * 0.4))));
#endif
    foam = clamp(foam, 0.0, 1.0);
    vec3 white = vec3(0.96, 0.98, 1.0) * (1.0 - uDark * 0.55);
    colour = mix(colour, white, foam * 0.85);
    colour = mix(colour, white, clamp(rings, 0.0, 1.0) * 0.6);
#ifdef STREAM_BED
    // Project the deck onto the water along the same sun or moon direction as the island.
    vec2 beneath = p + uSunDir.xz * (uShore.w / max(uSunDir.y, 0.25));
    float offDeck = max(max(uShore.x - beneath.x, beneath.x - uShore.y), abs(beneath.y) - uShore.z);
    float shade = 1.0 - smoothstep(-0.15, 0.40, offDeck);
    colour *= mix(vec3(1.0), vec3(0.61, 0.74, 0.81), shade * (1.0 - 0.5 * uDark));
#endif

    float opacity = uOpacity;
    if (uMode > 0.5 && uMode < 1.5) {
      float ocean = beachShore(p, uSeaCoast);
      opacity *= smoothstep(0.0, 0.22, shore) * (1.0 - smoothstep(-0.2, 2.7, ocean));
    }
    gl_FragColor = vec4(colour, opacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
#ifdef REFLECT
    if (uReflOn > 0.0 && vRefl.w > 0.0) {
      // the mirror: a small picture of the scene, blurred and wobbled by the ripples, laid in weakly
      // (it is already tone-mapped, so it goes in here; where it is empty the sky colour above stays)
      vec2 uv = vRefl.xy / vRefl.w + n.xz * 0.014;
      vec2 t = uReflTexel * 1.35;
      vec4 mirrored = texture2D(uRefl, uv) * 0.28
        + (texture2D(uRefl, uv + vec2(t.x, 0.0)) + texture2D(uRefl, uv + vec2(-t.x, 0.0))
        + texture2D(uRefl, uv + vec2(0.0, t.y)) + texture2D(uRefl, uv + vec2(0.0, -t.y))) * 0.12
        + (texture2D(uRefl, uv + vec2(t.x, t.y)) + texture2D(uRefl, uv + vec2(-t.x, t.y))
        + texture2D(uRefl, uv + vec2(t.x, -t.y)) + texture2D(uRefl, uv - vec2(t.x, t.y))) * 0.06;
      float border = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
      float k = (0.11 + 0.35 * fresnel) * (1.0 - foam) * smoothstep(0.0, 0.035, border);
      gl_FragColor.rgb = gl_FragColor.rgb * (1.0 - mirrored.a * k) + mirrored.rgb * k;
    }
#endif
    // A landing guide painted on the water, so the waves, depth and scenery all affect it.
    if (uCastPreview.z > 0.0 && abs(uCastPreview.z - (uMode + 1.0)) < 0.5) {
      float d = length(p - uCastPreview.xy);
      float aa = clamp(fwidth(d), 0.008, 0.053);
      float edge = abs(d - 0.38);
      float dark = 1.0 - smoothstep(0.068, 0.068 + aa, edge);
      float rim = 1.0 - smoothstep(0.031, 0.031 + aa, edge);
      float center = 1.0 - smoothstep(0.055, 0.055 + aa, d);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.065, 0.23, 0.27), dark * 0.86);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.76, 1.0, 0.93), max(rim * 0.94, center * 0.78));
    }
    #include <fog_fragment>
  }
`;

const PALETTE: Record<WaterKind, { shallow: string; deep: string; waves: number }> = {
  sea: { shallow: "#5fcfc9", deep: "#1c6a9e", waves: 1 },
  stream: { shallow: "#86dcd6", deep: "#2f8fb5", waves: 0 },
  pool: { shallow: "#83c9bc", deep: "#297a88", waves: 0 },
};
const NIGHT_WATER = new THREE.Color("#0b1836");
/** The sand and silt under the shallows */
const BED = "#eadfc2";
/** uRocks: x, z, radius and cross-stream offset of each boulder (fixed, so one array for every water) */
const ROCKS = new Float32Array(STREAM_ROCKS.flatMap((rock) => [rock.x, rock.z, rock.r, rock.x - streamSection(rock.z).x]));

function tierDefines(kind: WaterKind) {
  const defines: Record<string, string | number> = {
    RIPPLES: WATER_RIPPLES,
    RIPPLE_LIFE: WATER_RIPPLE_SECONDS.toFixed(2),
    ROCKS: STREAM_ROCKS.length,
  };
  if (kind === "stream") defines.STREAM_BED = "";
  if (kind === "sea") defines.SEA_SURF = "";
  // phones skip the caustics, sparkles and lacy foam (three fewer noise lookups per pixel)
  if (quality.tier !== "high") defines.LOW_QUALITY = "";
  // the CPU renderer also skips the pebbles on the bed and the boulders' wakes
  if (quality.tier === "minimal") defines.MINIMAL = "";
  // only the capable tier mirrors the scene (water-reflection.tsx is mounted only there)
  if (quality.tier === "high") defines.REFLECT = "";
  return defines;
}

/**
 * A water surface. Pass a flat geometry lying in x/z (already rotated) and
 * the shore parameters for its kind (see FRAGMENT's uShore).
 */
export function Water({
  kind,
  geometry,
  shore,
  position = [0, 0, 0],
  opacity = 1,
  surfAtlas,
}: {
  kind: WaterKind;
  geometry: THREE.BufferGeometry;
  shore: [number, number, number, number];
  position?: [number, number, number];
  opacity?: number;
  surfAtlas?: THREE.DataTexture;
}) {
  const mesh = useRef<THREE.Mesh>(null);
  const last = useRef(-Infinity);
  const castPreview = useContext(CastPreviewContext);
  const material = useMemo(() => {
    const palette = PALETTE[kind];
    const built = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        {
          uTime: { value: 0 },
          uMode: { value: MODE[kind] },
          uWaves: { value: palette.waves },
          uDeep: { value: new THREE.Color(palette.deep) },
          uShallow: { value: new THREE.Color(palette.shallow) },
          uSky: { value: new THREE.Color("#9fd0ee") },
          uSunDir: { value: new THREE.Vector3(0.3, 0.9, 0.4) },
          uSunColor: { value: new THREE.Color("#ffffff") },
          uDark: { value: 0 },
          uShore: { value: new THREE.Vector4(...shore) },
          uOpacity: { value: opacity },
          uSeaCoast: { value: new THREE.Vector4(SEA.halfX, SEA.zMin, SEA.zMax, SEA.radius) },
          uBed: { value: new THREE.Color(BED) },
        },
      ]),
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      defines: tierDefines(kind),
      fog: true,
      transparent: opacity < 1 || kind === "stream",
      depthWrite: opacity >= 1 && kind !== "stream",
    });
    // shared with every water, by reference (merge above would have copied them):
    // the rings are written in place by the frame loop, the mirror by its own pass
    built.uniforms.uRipples = { value: waterRipples.data };
    built.uniforms.uRocks = { value: ROCKS };
    built.uniforms.uCastPreview = castPreview ?? { value: new THREE.Vector3() };
    built.uniforms.uSurfAtlas = { value: surfAtlas ?? null };
    built.uniforms.uSurfOn = { value: surfAtlas ? 1 : 0 };
    Object.assign(built.uniforms, reflectionUniforms(kind));
    return built;
  }, [kind, shore, opacity, surfAtlas, castPreview]);
  useEffect(() => () => material.dispose(), [material]);

  useFrame(({ clock }) => {
    if (!mesh.current) return;
    const m = mesh.current.material as THREE.ShaderMaterial;
    const now = clock.elapsedTime;
    m.uniforms.uTime.value = now;
    if (now - last.current < 0.25) return;
    last.current = now;
    const sky = skyAt(Date.now());
    const palette = PALETTE[kind];
    m.uniforms.uSky.value.set(sky.reflection);
    m.uniforms.uSunColor.value.set(sky.sunColor).multiplyScalar(1 - sky.night * 0.7);
    m.uniforms.uSunDir.value.set(...sky.lightDir);
    m.uniforms.uDark.value = sky.night;
    m.uniforms.uDeep.value.set(palette.deep).lerp(NIGHT_WATER, sky.night * 0.75);
    m.uniforms.uShallow.value.set(palette.shallow).lerp(NIGHT_WATER, sky.night * 0.6);
    m.uniforms.uBed.value.set(BED).lerp(NIGHT_WATER, sky.night * 0.7);
  });

  return (
    // the group is what the mirror hides while it draws (a ref callback: there for as long as the water is)
    <group ref={excludeFromWaterReflection}>
      <mesh ref={mesh} geometry={geometry} material={material} position={position} receiveShadow
        intersectsFrustum={kind === "sea" ? visibleSeaRows : THREE.Mesh.prototype.intersectsFrustum} />
    </group>
  );
}
