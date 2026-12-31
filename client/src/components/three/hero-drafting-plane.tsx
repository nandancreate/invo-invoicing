'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';

function readThemeColor(vars: string[], fallback: string): string {
  if (typeof window === 'undefined') return fallback;
  const styles = getComputedStyle(document.documentElement);
  for (const name of vars) {
    const val = styles.getPropertyValue(name).trim();
    if (val) return val;
  }
  return fallback;
}

export function HeroDraftingPlane() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;

    let renderer: THREE.WebGLRenderer | null = null;
    let gridGeo: THREE.BufferGeometry | null = null;
    let tickGeo: THREE.BufferGeometry | null = null;
    let lineMat: THREE.LineBasicMaterial | null = null;
    let accentMat: THREE.LineBasicMaterial | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let intersectionObserver: IntersectionObserver | null = null;
    let themeObserver: MutationObserver | null = null;
    let rafId = 0;

    try {
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
      camera.position.set(0, 0, 12);

      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: 'low-power',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

      const group = new THREE.Group();

      lineMat = new THREE.LineBasicMaterial({
        color: new THREE.Color(readThemeColor(['--hairline-strong', '--line-strong'], '#CCC7BC')),
        transparent: true,
        opacity: 0.45,
      });

      accentMat = new THREE.LineBasicMaterial({
        color: new THREE.Color(readThemeColor(['--accent', '--paid'], '#2B6B4F')),
        transparent: true,
        opacity: 0.35,
      });

      const size = 14;
      const pts: THREE.Vector3[] = [];
      for (let i = -size; i <= size; i += 1) {
        pts.push(new THREE.Vector3(-size, i, 0), new THREE.Vector3(size, i, 0));
        pts.push(new THREE.Vector3(i, -size, 0), new THREE.Vector3(i, size, 0));
      }
      gridGeo = new THREE.BufferGeometry().setFromPoints(pts);
      group.add(new THREE.LineSegments(gridGeo, lineMat));

      const tickPts: THREE.Vector3[] = [];
      for (let x = -6; x <= 6; x += 3) {
        for (let y = -4; y <= 4; y += 2) {
          tickPts.push(new THREE.Vector3(x - 0.14, y, 0.02), new THREE.Vector3(x + 0.14, y, 0.02));
          tickPts.push(new THREE.Vector3(x, y - 0.14, 0.02), new THREE.Vector3(x, y + 0.14, 0.02));
        }
      }
      tickGeo = new THREE.BufferGeometry().setFromPoints(tickPts);
      group.add(new THREE.LineSegments(tickGeo, accentMat));

      group.rotation.x = -0.18;
      scene.add(group);

      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

      let targetRotY = 0;
      let targetRotX = -0.18;
      let inView = true;

      const cancelTick = () => {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      };

      const isSettled = () =>
        Math.abs(targetRotY - group.rotation.y) <= 0.0005 &&
        Math.abs(targetRotX - group.rotation.x) <= 0.0005;

      const tick = () => {
        rafId = 0;
        if (document.hidden || !inView) return;
        const dy = targetRotY - group.rotation.y;
        const dx = targetRotX - group.rotation.x;
        if (Math.abs(dy) <= 0.0005 && Math.abs(dx) <= 0.0005) {
          group.rotation.y = targetRotY;
          group.rotation.x = targetRotX;
          renderer?.render(scene, camera);
          return;
        }
        group.rotation.y += dy * 0.06;
        group.rotation.x += dx * 0.06;
        renderer?.render(scene, camera);
        rafId = window.requestAnimationFrame(tick);
      };

      const scheduleTick = () => {
        if (reduceMotion || rafId || document.hidden || !inView || isSettled()) return;
        rafId = window.requestAnimationFrame(tick);
      };

      const resize = () => {
        if (!renderer) return;
        const w = wrap.clientWidth || 500;
        const h = wrap.clientHeight || 500;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        renderer.render(scene, camera);
        scheduleTick();
      };
      resize();

      resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(wrap);

      if (typeof IntersectionObserver !== 'undefined') {
        intersectionObserver = new IntersectionObserver(
          (entries) => {
            const entry = entries[0];
            if (!entry) return;
            inView = entry.isIntersecting;
            if (inView && !document.hidden) {
              renderer?.render(scene, camera);
              scheduleTick();
            } else {
              cancelTick();
            }
          },
          { threshold: 0 },
        );
        intersectionObserver.observe(wrap);
      }

      const onVisibilityChange = () => {
        if (document.hidden) {
          cancelTick();
        } else if (inView) {
          renderer?.render(scene, camera);
          scheduleTick();
        }
      };
      document.addEventListener('visibilitychange', onVisibilityChange);

      themeObserver = new MutationObserver(() => {
        if (lineMat) {
          lineMat.color.set(readThemeColor(['--hairline-strong', '--line-strong'], '#CCC7BC'));
        }
        if (accentMat) {
          accentMat.color.set(readThemeColor(['--accent', '--paid'], '#2B6B4F'));
        }
        if (renderer) renderer.render(scene, camera);
        scheduleTick();
      });
      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-theme', 'class'],
      });

      const stageEl = wrap.parentElement;

      const onPointerMove = (event: PointerEvent) => {
        if (!stageEl || reduceMotion || !finePointer) return;
        const rect = stageEl.getBoundingClientRect();
        const nx = (event.clientX - rect.left) / rect.width - 0.5;
        const ny = (event.clientY - rect.top) / rect.height - 0.5;
        targetRotY = nx * 0.14;
        targetRotX = -0.18 + ny * 0.1;
        scheduleTick();
      };

      const onPointerLeave = () => {
        targetRotY = 0;
        targetRotX = -0.18;
        scheduleTick();
      };

      if (stageEl && finePointer && !reduceMotion) {
        stageEl.addEventListener('pointermove', onPointerMove, { passive: true });
        stageEl.addEventListener('pointerleave', onPointerLeave);
      }

      const onContextLost = (event: Event) => {
        event.preventDefault();
        cancelTick();
      };
      canvas.addEventListener('webglcontextlost', onContextLost);

      renderer.render(scene, camera);

      return () => {
        cancelTick();
        resizeObserver?.disconnect();
        intersectionObserver?.disconnect();
        themeObserver?.disconnect();
        document.removeEventListener('visibilitychange', onVisibilityChange);
        canvas.removeEventListener('webglcontextlost', onContextLost);
        if (stageEl) {
          stageEl.removeEventListener('pointermove', onPointerMove);
          stageEl.removeEventListener('pointerleave', onPointerLeave);
        }
        gridGeo?.dispose();
        tickGeo?.dispose();
        lineMat?.dispose();
        accentMat?.dispose();
        renderer?.dispose();
      };
    } catch {
      // Graceful fallback when WebGL is unavailable
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      themeObserver?.disconnect();
      gridGeo?.dispose();
      tickGeo?.dispose();
      lineMat?.dispose();
      accentMat?.dispose();
      renderer?.dispose();
      return undefined;
    }
  }, []);

  return (
    <div
      ref={wrapRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 opacity-85"
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
