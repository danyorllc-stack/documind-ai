import { useEffect, useRef } from "react";
import * as THREE from "three";

/**
 * Deep violet galaxy background. WebGL shader nebula + starfield + shooting stars.
 * Fixed full-viewport, behind everything, pointer-events none.
 * Skips heavy rendering on reduced-motion.
 */
export function GalaxyBackground({ variant = "dark" }: { variant?: "dark" | "light" }) {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isMobile = window.matchMedia("(max-width: 768px)").matches;

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.5 : 2));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, mount.clientWidth / mount.clientHeight, 0.1, 1000);
    camera.position.z = 5;

    // ── Nebula shader plane (full-screen) ──────────────────────────────
    const nebulaGeo = new THREE.PlaneGeometry(2, 2);
    const nebulaMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uRes: { value: new THREE.Vector2(mount.clientWidth, mount.clientHeight) },
        uMouse: { value: new THREE.Vector2(0.5, 0.5) },
        uLight: { value: variant === "light" ? 1 : 0 },
      },
      vertexShader: /* glsl */ `
        void main() { gl_Position = vec4(position, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform float uTime;
        uniform vec2 uRes;
        uniform vec2 uMouse;
        uniform float uLight;

        // hash / noise
        float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.7))) * 45758.5453); }
        float noise(vec2 p){
          vec2 i = floor(p); vec2 f = fract(p);
          float a = hash(i);
          float b = hash(i + vec2(1.0, 0.0));
          float c = hash(i + vec2(0.0, 1.0));
          float d = hash(i + vec2(1.0, 1.0));
          vec2 u = f*f*(3.0-2.0*f);
          return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
        }
        float fbm(vec2 p){
          float v = 0.0; float a = 0.5;
          for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.02; a *= 0.5; }
          return v;
        }

        void main(){
          vec2 uv = gl_FragCoord.xy / uRes.xy;
          vec2 p = (gl_FragCoord.xy - 0.5 * uRes.xy) / min(uRes.x, uRes.y);
          float t = uTime * 0.03;

          // Base dark space
          vec3 col = mix(vec3(0.02, 0.01, 0.06), vec3(0.96, 0.95, 1.0), uLight);

          // Nebula clouds — layered fbm
          float n1 = fbm(p * 1.3 + vec2(t, -t * 0.5));
          float n2 = fbm(p * 2.6 - vec2(t * 0.7, t));
          float n3 = fbm(p * 4.0 + vec2(-t * 0.4, t * 0.9));

          vec3 violet = vec3(0.43, 0.16, 0.85);   // #6d28d9-ish
          vec3 magenta = vec3(0.55, 0.10, 0.65);
          vec3 cyan   = vec3(0.13, 0.83, 0.93);   // #22d3ee
          vec3 deep   = vec3(0.10, 0.04, 0.24);   // #1a0b3d

          col += violet  * pow(n1, 2.2) * 0.55;
          col += magenta * pow(n2, 2.8) * 0.35;
          col += cyan    * pow(n3, 3.0) * 0.28;
          col += deep    * n1 * 0.4;

          // Mouse-driven soft glow
          vec2 m = uMouse - uv;
          m.x *= uRes.x / uRes.y;
          float glow = exp(-dot(m, m) * 5.0) * 0.35;
          col += mix(violet, cyan, 0.5) * glow;

          // Radial vignette
          float vig = smoothstep(1.2, 0.3, length(p));
          col *= mix(0.55, 1.0, vig);

          // Light-mode invert-ish
          col = mix(col, 1.0 - col * 0.4, uLight * 0.9);
          col = mix(col, vec3(0.94, 0.95, 1.0), uLight * 0.55);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
      depthWrite: false,
      depthTest: false,
    });
    const nebulaMesh = new THREE.Mesh(nebulaGeo, nebulaMat);
    scene.add(nebulaMesh);

    // ── Starfield (points) ─────────────────────────────────────────────
    const starCount = isMobile ? 900 : 2200;
    const starGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(starCount * 3);
    const sizes = new Float32Array(starCount);
    const phases = new Float32Array(starCount);
    for (let i = 0; i < starCount; i++) {
      // spherical shell
      const r = 20 + Math.random() * 60;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3 + 0] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi) - 30;
      sizes[i] = Math.random() * 1.4 + 0.3;
      phases[i] = Math.random() * Math.PI * 2;
    }
    starGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    starGeo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));

    const starMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixel: { value: renderer.getPixelRatio() },
        uLight: { value: variant === "light" ? 1 : 0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aPhase;
        uniform float uTime;
        uniform float uPixel;
        varying float vTwinkle;
        varying float vHue;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float twinkle = 0.5 + 0.5 * sin(uTime * 1.5 + aPhase);
          vTwinkle = twinkle;
          vHue = fract(aPhase * 0.15);
          gl_PointSize = aSize * (250.0 / -mv.z) * uPixel * (0.6 + twinkle * 0.6);
        }
      `,
      fragmentShader: /* glsl */ `
        precision mediump float;
        varying float vTwinkle;
        varying float vHue;
        uniform float uLight;
        void main(){
          vec2 c = gl_PointCoord - 0.5;
          float d = length(c);
          float a = smoothstep(0.5, 0.0, d);
          a *= a;
          vec3 white = vec3(1.0);
          vec3 tint = mix(vec3(0.75, 0.7, 1.0), vec3(0.6, 0.95, 1.0), vHue);
          vec3 col = mix(white, tint, 0.4) * (0.6 + vTwinkle * 0.8);
          col = mix(col, vec3(0.15, 0.05, 0.4), uLight * 0.6);
          gl_FragColor = vec4(col, a);
        }
      `,
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    // ── Shooting stars ────────────────────────────────────────────────
    type Shoot = { line: THREE.Line; life: number; ttl: number; dir: THREE.Vector3; start: THREE.Vector3 };
    const shooters: Shoot[] = [];
    function spawnShoot() {
      if (reduced) return;
      const start = new THREE.Vector3(
        (Math.random() - 0.5) * 60,
        (Math.random() - 0.5) * 40,
        -10 - Math.random() * 15,
      );
      const dir = new THREE.Vector3(-1 - Math.random(), -0.4 - Math.random() * 0.6, 0).normalize();
      const geo = new THREE.BufferGeometry().setFromPoints([start, start.clone().addScaledVector(dir, 4)]);
      const mat = new THREE.LineBasicMaterial({ color: 0xa78bfa, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending });
      const line = new THREE.Line(geo, mat);
      scene.add(line);
      shooters.push({ line, life: 0, ttl: 1.1 + Math.random() * 0.6, dir, start });
    }

    // ── Resize (no mouse interaction — quiet auto-drift only) ─────────
    const onResize = () => {
      const w = mount.clientWidth, h = mount.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / h; camera.updateProjectionMatrix();
      nebulaMat.uniforms.uRes.value.set(w, h);
    };
    window.addEventListener("resize", onResize);

    // ── Loop ──────────────────────────────────────────────────────────
    let raf = 0; let last = performance.now(); let acc = 0; let elapsed = 0;
    const targetInterval = reduced ? 1000 / 24 : 1000 / 60;
    let shootTimer = 0;

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = now - last; last = now; acc += dt;
      if (acc < targetInterval) return;
      const step = acc / 1000; acc = 0;
      elapsed += step;

      nebulaMat.uniforms.uTime.value += step;
      // gentle, slow auto-drift of the glow center — replaces mouse tracking
      nebulaMat.uniforms.uMouse.value.set(
        0.5 + Math.sin(elapsed * 0.06) * 0.18,
        0.5 + Math.cos(elapsed * 0.045) * 0.12,
      );
      starMat.uniforms.uTime.value += step;

      // subtle time-based camera drift
      camera.position.x = Math.sin(elapsed * 0.05) * 0.4;
      camera.position.y = Math.cos(elapsed * 0.04) * 0.25;
      camera.lookAt(0, 0, -30);

      stars.rotation.y += step * 0.008;
      stars.rotation.x += step * 0.003;

      // shooters
      shootTimer += step;
      if (shootTimer > 2.2 + Math.random() * 3) { shootTimer = 0; spawnShoot(); }
      for (let i = shooters.length - 1; i >= 0; i--) {
        const s = shooters[i];
        s.life += step;
        const pos = s.line.geometry.attributes.position as THREE.BufferAttribute;
        const head = s.start.clone().addScaledVector(s.dir, s.life * 30);
        const tail = head.clone().addScaledVector(s.dir, -4);
        pos.setXYZ(0, tail.x, tail.y, tail.z);
        pos.setXYZ(1, head.x, head.y, head.z);
        pos.needsUpdate = true;
        (s.line.material as THREE.LineBasicMaterial).opacity = Math.max(0, 1 - s.life / s.ttl);
        if (s.life > s.ttl) {
          scene.remove(s.line);
          s.line.geometry.dispose();
          (s.line.material as THREE.Material).dispose();
          shooters.splice(i, 1);
        }
      }

      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(tick);

    // Pause when tab hidden
    const onVis = () => {
      if (document.hidden) cancelAnimationFrame(raf);
      else { last = performance.now(); raf = requestAnimationFrame(tick); }
    };
    document.addEventListener("visibilitychange", onVis);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVis);
      renderer.dispose();
      nebulaGeo.dispose(); nebulaMat.dispose();
      starGeo.dispose(); starMat.dispose();
      shooters.forEach((s) => { s.line.geometry.dispose(); (s.line.material as THREE.Material).dispose(); });
      if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
    };
  }, [variant]);

  return (
    <div
      ref={mountRef}
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-50"
      style={{ contain: "strict" }}
    />
  );
}
