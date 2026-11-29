import * as THREE from 'three';

// The city sky (V6-A): a dome that follows the camera. Warm gradient, a low sun with a soft halo, and lit clouds.
// The sun lives INSIDE the sky only: it never overlays the road (no additive sprite, no streak on the asphalt), and the glow is
// capped so the road ahead is never washed out. Clouds can be switched off for weak phones (a flat gradient is much cheaper).

export const CITY_SUN_DIR = new THREE.Vector3(-0.62, 0.27, -0.55).normalize();       // about 15 degrees up, to the left of the road ahead

const VERT = `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`;
const FRAG = `
  varying vec3 vDir; uniform vec3 sunDir; uniform float clouds; uniform float time;
  float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 3; i++) { v += a * n2(p); p *= 2.07; a *= .5; } return v; }
  void main(){
    vec3 d = normalize(vDir); float h = d.y; float s = max(dot(d, sunDir), 0.);
    vec3 top = vec3(.16, .20, .46), mid = vec3(.72, .38, .42), hor = vec3(.98, .60, .34);
    vec3 col = mix(hor, mid, smoothstep(-.02, .16, h)); col = mix(col, top, smoothstep(.14, .65, h));
    col += vec3(1., .52, .22) * pow(s, 6.) * .32 + vec3(1., .78, .45) * pow(s, 60.) * .5 + vec3(1., .94, .8) * pow(s, 1800.) * 1.4;
    if (clouds > .5 && h > .0) {
      vec2 uv = d.xz / (h + .14) * .85 + vec2(time * .004, 0.);
      float c = fbm(uv * 1.4 + vec2(4., 2.)); c = smoothstep(.46, .76, c) * smoothstep(.0, .05, h) * (1. - smoothstep(.5, .8, h));
      vec3 cc = mix(vec3(.50, .30, .44), vec3(1., .62, .38), clamp(pow(s, 1.6) * 1.3 + .22, 0., 1.));
      col = mix(col, cc, c * .85);
    }
    col = mix(col, vec3(.95, .6, .36), (1. - smoothstep(-.06, .03, h)) * .85);        // the haze that the fog continues
    gl_FragColor = vec4(col, 1.);
  }`;

export function createCitySky() {
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, toneMapped: false,
    uniforms: { sunDir: { value: CITY_SUN_DIR }, clouds: { value: 1 }, time: { value: 0 } } });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), mat);
  mesh.renderOrder = -100; mesh.frustumCulled = false;
  return {
    mesh,
    setClouds(on) { mat.uniforms.clouds.value = on ? 1 : 0; },
    update(camera, t) { mesh.position.copy(camera.position); mat.uniforms.time.value = t; },
  };
}
