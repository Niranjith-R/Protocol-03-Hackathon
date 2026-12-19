import * as THREE from 'three';
import { RenderMode, ShaderStyle, ToneMappingMode } from '../types/floorplan';

export interface StylizedHdriPreset {
  id: string;
  name: string;
  subtitle: string;
  zenithColor: string;
  midSkyColor: string;
  horizonColor: string;
  groundColor: string;
  sunColor: string;
  sunDir: [number, number, number];
  sunIntensity: number;
  rimColor: string;
  rimDir: [number, number, number];
  rimIntensity: number;
}

export const STYLIZED_HDRI_PRESETS: StylizedHdriPreset[] = [
  {
    id: 'stylized-golden-dusk',
    name: 'Stylized Golden Dusk',
    subtitle: 'Warm apricot horizon · cool twilight sky',
    zenithColor: '#23315d',
    midSkyColor: '#695f94',
    horizonColor: '#ffae73',
    groundColor: '#766153',
    sunColor: '#ffd194',
    sunDir: [0.65, 0.42, 0.62],
    sunIntensity: 3.2,
    rimColor: '#82b8ff',
    rimDir: [-0.72, 0.48, -0.5],
    rimIntensity: 1.1,
  },
  {
    id: 'stylized-atelier-daylight',
    name: 'Stylized Atelier Daylight',
    subtitle: 'Crisp sky blue · studio softbox rim',
    zenithColor: '#3f73bf',
    midSkyColor: '#98c1eb',
    horizonColor: '#f3efe6',
    groundColor: '#c4b8a6',
    sunColor: '#fff5e0',
    sunDir: [0.58, 0.68, 0.45],
    sunIntensity: 2.8,
    rimColor: '#bce0ff',
    rimDir: [-0.66, 0.52, -0.54],
    rimIntensity: 1.3,
  },
  {
    id: 'stylized-blueprint-neon',
    name: 'Stylized Blueprint Dusk',
    subtitle: 'Midnight indigo · electric cyan & amber',
    zenithColor: '#0e172c',
    midSkyColor: '#1d3a78',
    horizonColor: '#38bdf8',
    groundColor: '#1f293d',
    sunColor: '#fb923c',
    sunDir: [0.68, 0.36, 0.63],
    sunIntensity: 2.6,
    rimColor: '#38bdf8',
    rimDir: [-0.7, 0.45, -0.55],
    rimIntensity: 1.8,
  },
  {
    id: 'stylized-terracotta-pastel',
    name: 'Stylized Terracotta Pastel',
    subtitle: 'Rose-coral sky · warm cream bounce',
    zenithColor: '#485886',
    midSkyColor: '#e2887b',
    horizonColor: '#ffe0b3',
    groundColor: '#9d7d6c',
    sunColor: '#ffe7b8',
    sunDir: [0.6, 0.46, 0.65],
    sunIntensity: 3.0,
    rimColor: '#c4b5fd',
    rimDir: [-0.68, 0.5, -0.54],
    rimIntensity: 1.0,
  },
  {
    id: 'stylized-nordic-mint',
    name: 'Stylized Nordic Mist',
    subtitle: 'Pale glacial teal · soft overcast light',
    zenithColor: '#335c67',
    midSkyColor: '#7ea8a8',
    horizonColor: '#e6f2ef',
    groundColor: '#9aa8a4',
    sunColor: '#fffbeb',
    sunDir: [0.5, 0.72, 0.48],
    sunIntensity: 2.4,
    rimColor: '#99f6e4',
    rimDir: [-0.64, 0.5, -0.58],
    rimIntensity: 1.2,
  },
  {
    id: 'stylized-velvet-noir',
    name: 'Stylized Velvet Noir',
    subtitle: 'Deep obsidian · warm gallery spotlights',
    zenithColor: '#090b12',
    midSkyColor: '#1b1d2b',
    horizonColor: '#4b3b47',
    groundColor: '#16141a',
    sunColor: '#fbbf24',
    sunDir: [0.62, 0.55, 0.56],
    sunIntensity: 3.4,
    rimColor: '#818cf8',
    rimDir: [-0.7, 0.42, -0.58],
    rimIntensity: 1.4,
  },
];

export const SHADER_OPTIONS: { id: ShaderStyle; label: string; short: string; desc: string }[] = [
  { id: 'stylized', label: 'Stylized Arch', short: 'Stylized', desc: '4-band ramp + rim' },
  { id: 'cel', label: 'Cel / Toon', short: 'Cel', desc: 'Graphic toon + ink' },
  { id: 'maquette', label: 'Clay Maquette', short: 'Clay', desc: 'Warm scale model' },
  { id: 'blueprint', label: 'Blueprint Tech', short: 'Blueprint', desc: 'Cobalt & cyan rim' },
  { id: 'halftone', label: 'Halftone Ink', short: 'Halftone', desc: 'Screen-dot shadows' },
  { id: 'pbr', label: 'Standard PBR', short: 'PBR', desc: 'Unmodified PBR' },
];

export const RENDER_MODE_OPTIONS: { id: RenderMode; label: string; short: string; desc: string }[] = [
  { id: 'shaded', label: 'Full Shaded', short: 'Shaded', desc: 'HDR + active shader' },
  { id: 'clay-wire', label: 'Clay + Wire', short: 'Clay+Wire', desc: 'Maquette + wireframe' },
  { id: 'wireframe', label: 'Wireframe', short: 'Wire', desc: 'Mesh topology view' },
  { id: 'normals', label: 'World Normals', short: 'Normals', desc: 'Surface orientation' },
  { id: 'xray', label: 'X-Ray Ghost', short: 'X-Ray', desc: 'Translucent walls' },
  { id: 'depth', label: 'Depth Pass', short: 'Depth', desc: 'Camera-space Z pass' },
];

export const TONE_MAPPING_OPTIONS: { id: ToneMappingMode; label: string }[] = [
  { id: 'aces', label: 'ACES Filmic' },
  { id: 'agx', label: 'AgX' },
  { id: 'neutral', label: 'Khronos Neutral' },
  { id: 'reinhard', label: 'Reinhard' },
  { id: 'linear', label: 'Linear (Raw)' },
];

export function resolveThreeToneMapping(mode?: ToneMappingMode): THREE.ToneMapping {
  switch (mode) {
    case 'agx':
      return THREE.AgXToneMapping;
    case 'neutral':
      return THREE.NeutralToneMapping;
    case 'reinhard':
      return THREE.ReinhardToneMapping;
    case 'linear':
      return THREE.LinearToneMapping;
    case 'aces':
    default:
      return THREE.ACESFilmicToneMapping;
  }
}

export const STYLIZED_HDRI_BY_ID = new Map(STYLIZED_HDRI_PRESETS.map((p) => [p.id, p]));

export function getStylizedHdriPreset(id?: string): StylizedHdriPreset | undefined {
  return id ? STYLIZED_HDRI_BY_ID.get(id) : undefined;
}

function toLinearColor(hex: string): THREE.Color {
  return new THREE.Color(hex).convertSRGBToLinear();
}

function normalizeVec3(v: [number, number, number]): THREE.Vector3 {
  return new THREE.Vector3(v[0], v[1], v[2]).normalize();
}

/**
 * Generates a floating-point equirectangular HalfFloat HDR DataTexture for PMREM IBL
 * so reflections and ambient bounce carry true HDR dynamic range offline.
 */
export function createStylizedHdriTexture(
  preset: StylizedHdriPreset,
  width = 256,
  height = 128,
): THREE.DataTexture {
  const data = new Uint16Array(width * height * 4);
  const zenith = toLinearColor(preset.zenithColor);
  const midSky = toLinearColor(preset.midSkyColor);
  const horizon = toLinearColor(preset.horizonColor);
  const ground = toLinearColor(preset.groundColor);
  const sunCol = toLinearColor(preset.sunColor);
  const rimCol = toLinearColor(preset.rimColor);
  const sunDir = normalizeVec3(preset.sunDir);
  const rimDir = normalizeVec3(preset.rimDir);

  const dir = new THREE.Vector3();
  const c = new THREE.Color();

  for (let y = 0; y < height; y++) {
    // Three.js equirectUv maps v=0 -> -Y (nadir) and v=1 -> +Y (zenith)
    const v = (y + 0.5) / height;
    const elevation = (v - 0.5) * Math.PI;
    const sinEl = Math.sin(elevation);
    const cosEl = Math.cos(elevation);

    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const azimuth = (u - 0.5) * Math.PI * 2;

      dir.set(cosEl * Math.cos(azimuth), sinEl, cosEl * Math.sin(azimuth));

      if (dir.y >= 0) {
        const tMid = Math.min(1, dir.y / 0.32);
        const tTop = Math.max(0, Math.min(1, (dir.y - 0.25) / 0.75));
        c.copy(horizon).lerp(midSky, tMid).lerp(zenith, tTop);
      } else {
        const tGround = Math.min(1, Math.pow(-dir.y, 0.55));
        c.copy(horizon).lerp(ground, tGround);
      }

      // Stylized HDR sun lobe + subtle atmospheric glow
      const sunDot = Math.max(0, dir.dot(sunDir));
      const sunGlow = Math.pow(sunDot, 16) * 0.2 + Math.pow(sunDot, 96) * preset.sunIntensity;
      c.r += sunCol.r * sunGlow;
      c.g += sunCol.g * sunGlow;
      c.b += sunCol.b * sunGlow;

      // Stylized studio counter-rim panel
      const rimDot = Math.max(0, dir.dot(rimDir));
      const rimGlow = Math.pow(rimDot, 14) * 0.16 + Math.pow(rimDot, 48) * preset.rimIntensity;
      c.r += rimCol.r * rimGlow;
      c.g += rimCol.g * rimGlow;
      c.b += rimCol.b * rimGlow;

      const idx = (y * width + x) * 4;
      data[idx] = THREE.DataUtils.toHalfFloat(c.r);
      data[idx + 1] = THREE.DataUtils.toHalfFloat(c.g);
      data[idx + 2] = THREE.DataUtils.toHalfFloat(c.b);
      data[idx + 3] = THREE.DataUtils.toHalfFloat(1.0);
    }
  }

  const tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.colorSpace = THREE.LinearSRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Custom GLSL stylized sky dome shader matching the active Stylized HDR preset.
 */
export function createStylizedSkyShaderMaterial(
  preset: StylizedHdriPreset,
  intensity = 1.0,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenithColor: { value: toLinearColor(preset.zenithColor) },
      uMidSkyColor: { value: toLinearColor(preset.midSkyColor) },
      uHorizonColor: { value: toLinearColor(preset.horizonColor) },
      uGroundColor: { value: toLinearColor(preset.groundColor) },
      uSunColor: { value: toLinearColor(preset.sunColor) },
      uSunDir: { value: normalizeVec3(preset.sunDir) },
      uRimColor: { value: toLinearColor(preset.rimColor) },
      uRimDir: { value: normalizeVec3(preset.rimDir) },
      uIntensity: { value: Math.max(0.35, Math.min(1.5, intensity)) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenithColor;
      uniform vec3 uMidSkyColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uGroundColor;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform vec3 uRimColor;
      uniform vec3 uRimDir;
      uniform float uIntensity;
      varying vec3 vWorldDir;

      void main() {
        vec3 d = normalize(vWorldDir);
        float y = d.y;

        // Subtle stylized banding blended with smooth gradient
        float bandedY = mix(y, floor(y * 18.0 + 0.5) / 18.0, 0.16);
        vec3 col;
        if (bandedY >= 0.0) {
          float tMid = smoothstep(0.0, 0.34, bandedY);
          float tTop = smoothstep(0.24, 0.95, bandedY);
          col = mix(uHorizonColor, uMidSkyColor, tMid);
          col = mix(col, uZenithColor, tTop);
        } else {
          float tGround = smoothstep(0.0, 0.55, -bandedY);
          col = mix(uHorizonColor, uGroundColor, tGround);
        }

        // Stylized sun halo + crisp disc
        float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
        float halo = pow(sunDot, 10.0) * 0.32;
        float disc = smoothstep(0.9945, 0.9975, sunDot) * 1.35;
        col += uSunColor * (halo + disc);

        // Counter-rim atmospheric wash
        float rimDot = max(dot(d, normalize(uRimDir)), 0.0);
        col += uRimColor * pow(rimDot, 8.0) * 0.22;

        // Soft horizon haze band
        float horizonGlow = exp(-abs(y) * 9.5) * 0.14;
        col += uHorizonColor * horizonGlow;

        gl_FragColor = vec4(col * uIntensity, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

/**
 * Custom GLSL camera-space depth shader for architectural Depth rendering mode.
 */
export function createDepthShaderMaterial(maxDistance = 32): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMaxDist: { value: Math.max(8, maxDistance) },
    },
    vertexShader: /* glsl */ `
      varying float vViewDepth;
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vViewDepth = -mvPosition.z;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uMaxDist;
      varying float vViewDepth;
      void main() {
        float d = clamp(1.0 - (vViewDepth / uMaxDist), 0.04, 1.0);
        vec3 nearCol = vec3(0.96, 0.97, 0.99);
        vec3 farCol = vec3(0.08, 0.12, 0.20);
        vec3 col = mix(farCol, nearCol, pow(d, 0.85));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

const ROUGHNESS_CALIBRATION_CHUNK = /* glsl */ `
  #include <metalnessmap_fragment>
  {
    // Prevent near-zero glossy floor/wood roughness maps (0.04-0.18) from making
    // dielectric architectural surfaces look mirror-reflective while keeping bare metals crisp.
    float minDielectricRough = mix( 0.38, 0.08, metalnessFactor );
    roughnessFactor = clamp( mix( minDielectricRough, 0.98, roughnessFactor ), minDielectricRough, 0.98 );
  }
`;

const SHADER_SNIPPETS: Record<Exclude<ShaderStyle, 'pbr'>, string> = {
  stylized: /* glsl */ `
    {
      float stylDiffLum = dot( totalDiffuse, vec3( 0.299, 0.587, 0.114 ) );
      float stylBaseLum = max( dot( diffuseColor.rgb, vec3( 0.299, 0.587, 0.114 ) ), 0.04 );
      float stylLightRatio = clamp( stylDiffLum / stylBaseLum, 0.0, 2.2 );

      float stylBand = smoothstep( 0.10, 0.24, stylLightRatio ) * 0.32
                     + smoothstep( 0.40, 0.56, stylLightRatio ) * 0.34
                     + smoothstep( 0.76, 0.95, stylLightRatio ) * 0.34;
      float stylBlend = mix( stylLightRatio, stylBand * 1.12, 0.45 );
      float stylScale = stylLightRatio > 0.001 ? ( stylBlend / stylLightRatio ) : 1.0;

      vec3 stylShadowTint = vec3( 0.78, 0.84, 0.98 );
      vec3 stylLightTint = vec3( 1.06, 1.00, 0.93 );
      vec3 stylTint = mix( stylShadowTint, stylLightTint, smoothstep( 0.16, 0.82, stylLightRatio ) );

      float stylNdotV = clamp( dot( normalize( geometryNormal ), normalize( geometryViewDir ) ), 0.0, 1.0 );
      float stylRim = pow( 1.0 - stylNdotV, 3.6 ) * smoothstep( 0.12, 0.78, stylLightRatio );
      vec3 stylRimColor = mix( diffuseColor.rgb, vec3( 1.0, 0.94, 0.84 ), 0.6 ) * stylRim * 0.14;

      outgoingLight = totalDiffuse * stylScale * stylTint + totalSpecular * 0.55 + totalEmissiveRadiance + stylRimColor;
    }
    #include <opaque_fragment>
  `,
  cel: /* glsl */ `
    {
      float stylDiffLum = dot( totalDiffuse, vec3( 0.299, 0.587, 0.114 ) );
      float stylBaseLum = max( dot( diffuseColor.rgb, vec3( 0.299, 0.587, 0.114 ) ), 0.04 );
      float stylLightRatio = clamp( stylDiffLum / stylBaseLum, 0.0, 2.2 );

      float stylBand = 0.28
                     + smoothstep( 0.22, 0.28, stylLightRatio ) * 0.34
                     + smoothstep( 0.56, 0.63, stylLightRatio ) * 0.38
                     + smoothstep( 0.92, 1.02, stylLightRatio ) * 0.18;
      float stylScale = stylLightRatio > 0.001 ? ( stylBand / stylLightRatio ) : 1.0;

      vec3 stylShadowTint = vec3( 0.72, 0.78, 0.96 );
      vec3 stylLightTint = vec3( 1.07, 1.01, 0.94 );
      vec3 stylTint = mix( stylShadowTint, stylLightTint, smoothstep( 0.24, 0.62, stylLightRatio ) );

      float stylSpecLum = dot( totalSpecular, vec3( 0.299, 0.587, 0.114 ) );
      vec3 stylSpec = totalSpecular * ( 0.22 + 0.55 * smoothstep( 0.14, 0.24, stylSpecLum ) );

      float stylNdotV = clamp( dot( normalize( geometryNormal ), normalize( geometryViewDir ) ), 0.0, 1.0 );
      float stylInkEdge = smoothstep( 0.24, 0.10, stylNdotV );
      float stylRim = pow( 1.0 - stylNdotV, 4.2 ) * smoothstep( 0.3, 0.85, stylLightRatio );

      outgoingLight = ( totalDiffuse * stylScale * stylTint + stylSpec + totalEmissiveRadiance ) * ( 1.0 - 0.34 * stylInkEdge )
                    + vec3( 1.0, 0.95, 0.88 ) * stylRim * 0.18;
    }
    #include <opaque_fragment>
  `,
  maquette: /* glsl */ `
    {
      float stylDiffLum = dot( totalDiffuse, vec3( 0.299, 0.587, 0.114 ) );
      float stylBaseLum = max( dot( diffuseColor.rgb, vec3( 0.299, 0.587, 0.114 ) ), 0.04 );
      float stylLightRatio = clamp( stylDiffLum / stylBaseLum, 0.0, 2.2 );

      vec3 clayAlbedo = mix( vec3( 0.87, 0.83, 0.77 ), diffuseColor.rgb, 0.16 );
      vec3 stylTint = mix( vec3( 0.76, 0.80, 0.90 ), vec3( 1.04, 1.00, 0.94 ), smoothstep( 0.20, 0.80, stylLightRatio ) );

      float stylNdotV = clamp( dot( normalize( geometryNormal ), normalize( geometryViewDir ) ), 0.0, 1.0 );
      float stylRim = pow( 1.0 - stylNdotV, 3.2 ) * 0.11;

      outgoingLight = clayAlbedo * ( 0.24 + stylLightRatio * 0.88 ) * stylTint + totalEmissiveRadiance + vec3( 0.98, 0.95, 0.90 ) * stylRim;
    }
    #include <opaque_fragment>
  `,
  blueprint: /* glsl */ `
    {
      float stylDiffLum = dot( totalDiffuse, vec3( 0.299, 0.587, 0.114 ) );
      float stylBaseLum = max( dot( diffuseColor.rgb, vec3( 0.299, 0.587, 0.114 ) ), 0.04 );
      float stylLightRatio = clamp( stylDiffLum / stylBaseLum, 0.0, 2.2 );

      vec3 bpDark = vec3( 0.06, 0.14, 0.34 );
      vec3 bpMid = vec3( 0.16, 0.36, 0.72 );
      vec3 bpLight = vec3( 0.56, 0.82, 0.99 );
      vec3 bpCol = mix( bpDark, bpMid, smoothstep( 0.12, 0.55, stylLightRatio ) );
      bpCol = mix( bpCol, bpLight, smoothstep( 0.55, 1.15, stylLightRatio ) );
      bpCol = mix( bpCol, diffuseColor.rgb * vec3( 0.55, 0.8, 1.1 ), 0.22 );

      float stylNdotV = clamp( dot( normalize( geometryNormal ), normalize( geometryViewDir ) ), 0.0, 1.0 );
      float stylRim = pow( 1.0 - stylNdotV, 2.8 );

      outgoingLight = bpCol + vec3( 0.35, 0.82, 1.0 ) * stylRim * 0.32 + totalSpecular * 0.32;
    }
    #include <opaque_fragment>
  `,
  halftone: /* glsl */ `
    {
      float stylDiffLum = dot( totalDiffuse, vec3( 0.299, 0.587, 0.114 ) );
      float stylBaseLum = max( dot( diffuseColor.rgb, vec3( 0.299, 0.587, 0.114 ) ), 0.04 );
      float stylLightRatio = clamp( stylDiffLum / stylBaseLum, 0.0, 2.2 );

      // Screen-space halftone dot grid in darker shadow bands
      vec2 grid = fract( gl_FragCoord.xy / 6.0 ) - 0.5;
      float dist = length( grid );
      float shadowMask = 1.0 - smoothstep( 0.18, 0.68, stylLightRatio );
      float dotRadius = 0.42 * shadowMask;
      float dotInk = 1.0 - smoothstep( dotRadius - 0.08, dotRadius + 0.08, dist );

      float stylBand = 0.35
                     + smoothstep( 0.24, 0.32, stylLightRatio ) * 0.35
                     + smoothstep( 0.62, 0.72, stylLightRatio ) * 0.35;
      float stylScale = stylLightRatio > 0.001 ? ( stylBand / stylLightRatio ) : 1.0;

      vec3 paperTint = mix( vec3( 0.84, 0.85, 0.90 ), vec3( 1.04, 1.01, 0.95 ), smoothstep( 0.2, 0.8, stylLightRatio ) );
      vec3 baseLit = totalDiffuse * stylScale * paperTint + totalSpecular * 0.42 + totalEmissiveRadiance;
      outgoingLight = mix( baseLit, baseLit * 0.45, dotInk * shadowMask * 0.85 );
    }
    #include <opaque_fragment>
  `,
};

/**
 * Patches a MeshStandardMaterial (in place) with calibrated dielectric roughness
 * and a stylized GLSL fragment pass while preserving PBR maps.
 */
export function applyStylizedShaderToMaterial(
  material: THREE.Material,
  style: ShaderStyle = 'stylized',
): void {
  if (!(material instanceof THREE.MeshStandardMaterial)) return;
  // Keep transparent glass crisp & physically reflective
  if (material.transparent && material.opacity < 0.95) return;

  if (style === 'pbr') {
    material.customProgramCacheKey = () => 'plancraft-pbr-calibrated';
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <metalnessmap_fragment>',
        ROUGHNESS_CALIBRATION_CHUNK,
      );
    };
    material.needsUpdate = true;
    return;
  }

  const snippet = SHADER_SNIPPETS[style];
  material.customProgramCacheKey = () => `plancraft-shader-${style}-v2`;
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <metalnessmap_fragment>', ROUGHNESS_CALIBRATION_CHUNK)
      .replace('#include <opaque_fragment>', snippet);
  };
  material.needsUpdate = true;
}

/**
 * Creates or transforms a cloned GLTF mesh material to match the active RenderMode and ShaderStyle.
 */
export function createMaterialForRenderMode(
  source: THREE.Material,
  renderMode: RenderMode,
  shaderStyle: ShaderStyle,
  maxDepthDist = 28,
): THREE.Material {
  if (renderMode === 'normals') {
    return new THREE.MeshNormalMaterial({ flatShading: false });
  }
  if (renderMode === 'depth') {
    return createDepthShaderMaterial(maxDepthDist);
  }
  if (renderMode === 'xray') {
    return new THREE.MeshStandardMaterial({
      color: '#60a5fa',
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      roughness: 0.35,
      metalness: 0.1,
    });
  }

  const cloned = source.clone();
  if (renderMode === 'wireframe') {
    if ('wireframe' in cloned) {
      (cloned as THREE.MeshStandardMaterial).wireframe = true;
    }
    if ('color' in cloned && cloned.color instanceof THREE.Color) {
      cloned.color.set('#334155');
    }
    return cloned;
  }

  if (renderMode === 'clay-wire') {
    if ('wireframe' in cloned) {
      (cloned as THREE.MeshStandardMaterial).wireframe = true;
    }
    applyStylizedShaderToMaterial(cloned, 'maquette');
    return cloned;
  }

  // 'shaded'
  applyStylizedShaderToMaterial(cloned, shaderStyle);
  return cloned;
}
