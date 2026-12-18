import * as THREE from "three";

// The Earth's shadow on a Lambert-lit Moon, as one shader patch used by both the observers' tiles and the outside view.
// The shadow is a circular cylinder about an axis (a point on it, a unit direction); a fragment is compared by its distance q from that axis:
//   q < r_u: in the umbra, painted with the Danjon colours (an illustration: the colour of totality is not predicted);  r_u < q < r_p: the penumbra, a smooth ramp.
// Radii and positions are in the same units as the Moon's own world coordinates (tiles: Moon radii; outside view: Earth radii).

export interface ShadowUniforms {
  /** x = umbra radius, y = penumbra radius. */
  radii: { value: THREE.Vector2 };
  centre: { value: THREE.Vector3 };
  axis: { value: THREE.Vector3 };
  on: { value: number };
  core: { value: THREE.Color };
  rim: { value: THREE.Color };
}

export const newShadowUniforms = (): ShadowUniforms => ({
  radii: { value: new THREE.Vector2(1, 2) },
  centre: { value: new THREE.Vector3() },
  axis: { value: new THREE.Vector3(0, 0, 1) },
  on: { value: 0 },
  core: { value: new THREE.Color(0.32, 0.12, 0.07) },
  rim: { value: new THREE.Color(0.65, 0.35, 0.18) },
});

export function addShadow(mat: THREE.MeshLambertMaterial, u: ShadowUniforms): void {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms["uRadii"] = u.radii;
    sh.uniforms["uCentre"] = u.centre;
    sh.uniforms["uAxis"] = u.axis;
    sh.uniforms["uShadowOn"] = u.on;
    sh.uniforms["uCore"] = u.core;
    sh.uniforms["uRim"] = u.rim;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP;").replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWP;\nuniform vec2 uRadii;\nuniform vec3 uCentre;\nuniform vec3 uAxis;\nuniform float uShadowOn;\nuniform vec3 uCore;\nuniform vec3 uRim;")
      .replace(
        "#include <opaque_fragment>",
        `if (uShadowOn > 0.5) {
          vec3 w = vWP - uCentre;
          float q = length(w - uAxis * dot(w, uAxis));
          float ru = uRadii.x;
          float rp = uRadii.y;
          // penumbra: an approximation of the share of the Sun still visible, a smooth ramp from the penumbra's edge down to the umbra's
          float t = clamp((rp - q) / max(rp - ru, 0.0001), 0.0, 1.0);
          float pen = 1.0 - 0.5 * t * t * (3.0 - 2.0 * t);
          float edgeW = max(0.012 * ru, 0.0001);
          float inU = 1.0 - smoothstep(ru - edgeW, ru + edgeW, q);
          float lum = dot(outgoingLight, vec3(0.3, 0.59, 0.11));
          float rimW = smoothstep(0.72, 1.0, q / max(ru, 0.0001));
          vec3 umbra = mix(uCore, uRim, rimW) * (0.5 + 0.9 * lum);
          outgoingLight = mix(outgoingLight * pen, umbra, inU);
        }
        #include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => "eclipse-moon-shadow-v2";
}
