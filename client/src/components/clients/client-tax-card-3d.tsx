'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

export type ClientTaxCard3DProps = {
  clientName: string;
  domain: string;
  email: string;
  phone: string;
  gstin: string;
  stateName: string;
  stateCode: string;
  studioStateCode: string;
  regime: 'intra' | 'inter' | 'none';
  billedLabel: string;
  invoiceCount: number;
};

function drawClientCardTexture(props: ClientTaxCard3DProps): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 560;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Matte archival paper card
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle 1px inner border
    ctx.strokeStyle = '#E4E0D8';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);

    const padX = 56;
    let y = 84;

    // Header micro-label + regime badge
    ctx.fillStyle = '#8C8981';
    ctx.font = '500 16px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText('INVO · GST CLIENT DOSSIER CARD', padX, y);

    const regimeLabel =
      props.regime === 'intra'
        ? 'INTRA-STATE · CGST + SGST'
        : props.regime === 'inter'
          ? 'INTER-STATE · IGST'
          : 'UNREGISTERED';
    const regimeColor =
      props.regime === 'intra' ? '#2B6B4F' : props.regime === 'inter' ? '#141413' : '#8C8981';

    ctx.textAlign = 'right';
    ctx.fillStyle = regimeColor;
    ctx.font = '600 16px "JetBrains Mono", monospace';
    ctx.fillText(`▪ ${regimeLabel}`, canvas.width - padX, y);

    // Client Legal Name
    y += 58;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#141413';
    ctx.font = '600 38px Inter, system-ui, sans-serif';
    ctx.fillText(props.clientName.slice(0, 34), padX, y);

    // Domain & Contact
    y += 32;
    ctx.fillStyle = '#5C5A54';
    ctx.font = '400 18px "JetBrains Mono", monospace';
    ctx.fillText(
      [props.domain || 'no-domain', props.email || 'no-email'].join('  ·  ').slice(0, 62),
      padX,
      y,
    );

    // GSTIN Box
    y += 44;
    ctx.fillStyle = '#F7F6F2';
    ctx.fillRect(padX, y, canvas.width - padX * 2, 108);
    ctx.strokeStyle = props.regime === 'intra' ? '#2B6B4F' : '#E4E0D8';
    ctx.lineWidth = 2;
    ctx.strokeRect(padX, y, canvas.width - padX * 2, 108);

    ctx.fillStyle = '#8C8981';
    ctx.font = '500 14px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText('15-CHAR GSTIN', padX + 24, y + 34);

    ctx.textAlign = 'right';
    ctx.fillText('SUPPLY ROUTE', canvas.width - padX - 24, y + 34);

    ctx.textAlign = 'left';
    ctx.fillStyle = props.gstin ? '#141413' : '#8C8981';
    ctx.font = '600 30px "JetBrains Mono", monospace';
    ctx.fillText(props.gstin || 'UNREGISTERED', padX + 24, y + 80);

    const routeText = props.stateCode
      ? `${props.studioStateCode} → ${props.stateCode} (${props.stateName || 'India'})`
      : props.stateName || 'Place of supply unset';
    ctx.textAlign = 'right';
    ctx.fillStyle = regimeColor;
    ctx.font = '500 20px "JetBrains Mono", monospace';
    ctx.fillText(routeText.slice(0, 28), canvas.width - padX - 24, y + 78);

    // Footer row: Phone | Invoices | Lifetime Billed
    const footY = canvas.height - 86;
    ctx.strokeStyle = '#E4E0D8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padX, footY - 36);
    ctx.lineTo(canvas.width - padX, footY - 36);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#8C8981';
    ctx.font = '500 13px "JetBrains Mono", monospace';
    ctx.fillText('PHONE', padX, footY - 8);
    ctx.fillStyle = '#141413';
    ctx.font = '500 19px "JetBrains Mono", monospace';
    ctx.fillText(props.phone || '—', padX, footY + 20);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#8C8981';
    ctx.font = '500 13px "JetBrains Mono", monospace';
    ctx.fillText('INVOICES', canvas.width / 2, footY - 8);
    ctx.fillStyle = '#141413';
    ctx.font = '500 19px "JetBrains Mono", monospace';
    ctx.fillText(String(props.invoiceCount), canvas.width / 2, footY + 20);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#8C8981';
    ctx.font = '500 13px "JetBrains Mono", monospace';
    ctx.fillText('LIFETIME BILLED', canvas.width - padX, footY - 8);
    ctx.fillStyle = '#141413';
    ctx.font = '600 22px "JetBrains Mono", monospace';
    ctx.fillText(props.billedLabel, canvas.width - padX, footY + 20);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

export function ClientTaxCard3D(props: ClientTaxCard3DProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frontMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const textureRef = useRef<THREE.CanvasTexture | null>(null);
  const renderOnceRef = useRef<(() => void) | null>(null);
  const didMountRef = useRef(false);
  const [webglFailed, setWebglFailed] = useState(false);

  const {
    clientName,
    domain,
    email,
    phone,
    gstin,
    stateName,
    stateCode,
    studioStateCode,
    regime,
    billedLabel,
    invoiceCount,
  } = props;

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;

    let renderer: THREE.WebGLRenderer | null = null;
    let geo: THREE.BoxGeometry | null = null;
    let planeGeo: THREE.PlaneGeometry | null = null;
    let frameGeo: THREE.EdgesGeometry | null = null;
    let frameMat: THREE.LineBasicMaterial | null = null;
    let edgeMat: THREE.MeshStandardMaterial | null = null;
    let backMat: THREE.MeshStandardMaterial | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let rafId = 0;

    try {
      const scene = new THREE.Scene();
      const w = wrap.clientWidth || 460;
      const h = wrap.clientHeight || 290;
      const camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 100);
      camera.position.set(0, 0, 4.9);

      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);

      scene.add(new THREE.AmbientLight(0xffffff, 0.9));
      const dir = new THREE.DirectionalLight(0xfffcf5, 0.32);
      dir.position.set(3, 5, 6);
      scene.add(dir);

      const tex = drawClientCardTexture(props);
      textureRef.current = tex;

      geo = new THREE.BoxGeometry(3.4, 1.98, 0.035);
      edgeMat = new THREE.MeshStandardMaterial({ color: 0xe4e0d8, roughness: 0.95, metalness: 0 });
      const frontMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, metalness: 0 });
      frontMatRef.current = frontMat;
      backMat = new THREE.MeshStandardMaterial({ color: 0xf7f6f2, roughness: 0.95, metalness: 0 });

      const mesh = new THREE.Mesh(geo, [edgeMat, edgeMat, edgeMat, edgeMat, frontMat, backMat]);
      let rotY = -0.1;
      let rotX = 0.06;
      let targetRotY = -0.1;
      let targetRotX = 0.06;
      mesh.rotation.set(rotX, rotY, 0);
      scene.add(mesh);

      planeGeo = new THREE.PlaneGeometry(3.64, 2.22);
      frameGeo = new THREE.EdgesGeometry(planeGeo);
      planeGeo.dispose();
      planeGeo = null;
      frameMat = new THREE.LineBasicMaterial({ color: 0x9c988e, transparent: true, opacity: 0.32 });
      const frame = new THREE.LineSegments(frameGeo, frameMat);
      frame.position.z = -0.32;
      scene.add(frame);

      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const renderScene = () => {
        renderer?.render(scene, camera);
      };

      let dragging = false;
      let prevX = 0;
      let prevY = 0;

      const cancelTick = () => {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      };

      const isSettled = () =>
        !dragging &&
        Math.abs(targetRotY - rotY) <= 0.0005 &&
        Math.abs(targetRotX - rotX) <= 0.0005;

      const tick = () => {
        rafId = 0;
        if (document.hidden) return;
        const dy = targetRotY - rotY;
        const dx = targetRotX - rotX;
        if (!dragging && Math.abs(dy) <= 0.0005 && Math.abs(dx) <= 0.0005) {
          rotY = targetRotY;
          rotX = targetRotX;
          mesh.rotation.set(rotX, rotY, 0);
          renderScene();
          return;
        }
        rotY += dy * 0.1;
        rotX += dx * 0.1;
        mesh.rotation.y = rotY;
        mesh.rotation.x = rotX;
        renderScene();
        rafId = window.requestAnimationFrame(tick);
      };

      const scheduleTick = () => {
        if (reduceMotion || rafId || document.hidden || isSettled()) return;
        rafId = window.requestAnimationFrame(tick);
      };

      renderOnceRef.current = () => {
        renderScene();
        scheduleTick();
      };

      const onPointerDown = (event: PointerEvent) => {
        dragging = true;
        prevX = event.clientX;
        prevY = event.clientY;
        try {
          canvas.setPointerCapture(event.pointerId);
        } catch {
          // Ignore synthetic pointer events without an active pointer ID
        }
        scheduleTick();
      };

      const onPointerMove = (event: PointerEvent) => {
        if (!dragging) return;
        const dx = event.clientX - prevX;
        const dy = event.clientY - prevY;
        prevX = event.clientX;
        prevY = event.clientY;
        targetRotY = Math.max(-0.85, Math.min(0.85, targetRotY + dx * 0.008));
        targetRotX = Math.max(-0.5, Math.min(0.5, targetRotX + dy * 0.008));
        if (reduceMotion) {
          rotY = targetRotY;
          rotX = targetRotX;
          mesh.rotation.set(rotX, rotY, 0);
          renderScene();
        } else {
          scheduleTick();
        }
      };

      const onPointerUp = (event: PointerEvent) => {
        dragging = false;
        if (canvas.hasPointerCapture(event.pointerId)) {
          canvas.releasePointerCapture(event.pointerId);
        }
        scheduleTick();
      };

      const onContextLost = (event: Event) => {
        event.preventDefault();
        cancelTick();
        setWebglFailed(true);
      };

      const onVisibilityChange = () => {
        if (document.hidden) {
          cancelTick();
        } else {
          renderScene();
          scheduleTick();
        }
      };

      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('pointermove', onPointerMove);
      canvas.addEventListener('pointerup', onPointerUp);
      canvas.addEventListener('pointercancel', onPointerUp);
      canvas.addEventListener('webglcontextlost', onContextLost);
      document.addEventListener('visibilitychange', onVisibilityChange);

      const resize = () => {
        if (!renderer) return;
        const nextW = wrap.clientWidth || 460;
        const nextH = wrap.clientHeight || 290;
        camera.aspect = nextW / nextH;
        camera.updateProjectionMatrix();
        renderer.setSize(nextW, nextH, false);
        renderScene();
        scheduleTick();
      };
      resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(wrap);

      renderScene();

      return () => {
        cancelTick();
        resizeObserver?.disconnect();
        document.removeEventListener('visibilitychange', onVisibilityChange);
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerup', onPointerUp);
        canvas.removeEventListener('pointercancel', onPointerUp);
        canvas.removeEventListener('webglcontextlost', onContextLost);
        renderOnceRef.current = null;
        geo?.dispose();
        planeGeo?.dispose();
        frameGeo?.dispose();
        frameMat?.dispose();
        edgeMat?.dispose();
        backMat?.dispose();
        frontMatRef.current?.dispose();
        frontMatRef.current = null;
        textureRef.current?.dispose();
        textureRef.current = null;
        renderer?.dispose();
      };
    } catch {
      setWebglFailed(true);
      resizeObserver?.disconnect();
      renderOnceRef.current = null;
      geo?.dispose();
      planeGeo?.dispose();
      frameGeo?.dispose();
      frameMat?.dispose();
      edgeMat?.dispose();
      backMat?.dispose();
      frontMatRef.current?.dispose();
      frontMatRef.current = null;
      textureRef.current?.dispose();
      textureRef.current = null;
      renderer?.dispose();
      return undefined;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    if (!frontMatRef.current) return;
    const nextTex = drawClientCardTexture({
      clientName,
      domain,
      email,
      phone,
      gstin,
      stateName,
      stateCode,
      studioStateCode,
      regime,
      billedLabel,
      invoiceCount,
    });
    const prevTex = textureRef.current;
    frontMatRef.current.map = nextTex;
    frontMatRef.current.needsUpdate = true;
    textureRef.current = nextTex;
    prevTex?.dispose();
    renderOnceRef.current?.();
  }, [
    clientName,
    domain,
    email,
    phone,
    gstin,
    stateName,
    stateCode,
    studioStateCode,
    regime,
    billedLabel,
    invoiceCount,
  ]);

  if (webglFailed) {
    return (
      <div className="rounded-lg border border-line bg-paper p-5">
        <p className="micro-label">GST Client Card</p>
        <p className="mt-2 text-base font-semibold text-ink">{props.clientName}</p>
        <p className="mono-num mt-1 text-xs text-muted">{props.gstin || 'Unregistered'}</p>
      </div>
    );
  }

  return (
    <div
      ref={wrapRef}
      data-cursor="Drag 3D"
      className="relative h-[290px] w-full cursor-grab overflow-hidden rounded-lg border border-line bg-surface/70 active:cursor-grabbing"
    >
      <canvas ref={canvasRef} className="block h-full w-full touch-none" />
      <div className="mono-num pointer-events-none absolute bottom-2.5 left-2.5 rounded border border-line bg-paper/90 px-2 py-0.5 text-xs text-muted">
        Drag to tilt 3D GST Card
      </div>
    </div>
  );
}
