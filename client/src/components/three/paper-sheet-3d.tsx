'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { formatMoney } from '@/lib/format';

export type PaperSheetItem = {
  id: number;
  desc: string;
  hsn: string;
  qty: number;
  ratePaise: number;
  gstBps: number;
};

export type PaperSheet3DProps = {
  invoiceNumber: string;
  issueDate: string;
  studioName: string;
  studioGstin: string;
  studioCity: string;
  studioStateCode: string;
  clientName: string;
  clientGstin: string;
  clientCity: string;
  clientStateCode: string;
  clientStateName: string;
  status: string;
  items: PaperSheetItem[];
  subtotalPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalPaise: number;
  isIntra: boolean;
  bankName: string;
  accountNo: string;
  ifsc: string;
  upiId: string;
};

function drawInvoiceTexture(props: PaperSheet3DProps): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 840;
  canvas.height = 1188;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#E4E0D8';
    ctx.lineWidth = 2;
    ctx.strokeRect(36, 36, canvas.width - 72, canvas.height - 72);

    const padX = 72;
    let y = 104;

    ctx.fillStyle = '#141413';
    ctx.font = '600 28px Inter, system-ui, sans-serif';
    ctx.fillText(props.studioName, padX, y);

    ctx.textAlign = 'right';
    ctx.font = '600 24px "JetBrains Mono", monospace';
    ctx.fillText(props.invoiceNumber, canvas.width - padX, y);

    y += 28;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#6B6860';
    ctx.font = '400 16px "JetBrains Mono", monospace';
    ctx.fillText(
      `GSTIN ${props.studioGstin} · ${props.studioCity} (${props.studioStateCode})`,
      padX,
      y,
    );

    ctx.textAlign = 'right';
    ctx.fillText(`Issued ${props.issueDate}`, canvas.width - padX, y);

    y += 34;
    ctx.strokeStyle = '#E4E0D8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padX, y);
    ctx.lineTo(canvas.width - padX, y);
    ctx.stroke();

    y += 38;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#8C8981';
    ctx.font = '500 13px "JetBrains Mono", monospace';
    ctx.fillText('BILLED TO', padX, y);
    ctx.textAlign = 'right';
    ctx.fillText('PLACE OF SUPPLY', canvas.width - padX, y);

    y += 28;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#141413';
    ctx.font = '600 22px Inter, system-ui, sans-serif';
    ctx.fillText(props.clientName, padX, y);

    ctx.textAlign = 'right';
    ctx.font = '500 18px "JetBrains Mono", monospace';
    ctx.fillText(`${props.clientStateCode} — ${props.clientStateName}`, canvas.width - padX, y);

    y += 24;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#6B6860';
    ctx.font = '400 15px "JetBrains Mono", monospace';
    ctx.fillText(`GSTIN ${props.clientGstin} · ${props.clientCity}`, padX, y);

    ctx.textAlign = 'right';
    ctx.fillStyle = props.status === 'Paid' ? '#2B6B4F' : '#5C5A54';
    ctx.font = '600 15px "JetBrains Mono", monospace';
    ctx.fillText(`● ${props.status.toUpperCase()}`, canvas.width - padX, y);

    y += 42;
    ctx.fillStyle = '#F7F6F2';
    ctx.fillRect(padX, y - 24, canvas.width - padX * 2, 36);
    ctx.fillStyle = '#8C8981';
    ctx.textAlign = 'left';
    ctx.font = '500 13px "JetBrains Mono", monospace';
    ctx.fillText('DESCRIPTION / HSN', padX + 12, y);
    ctx.textAlign = 'right';
    ctx.fillText('AMOUNT (INR)', canvas.width - padX - 12, y);

    y += 44;
    const maxVisibleItems = 6;
    const visibleItems = props.items.slice(0, maxVisibleItems);
    for (const item of visibleItems) {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#141413';
      ctx.font = '500 20px Inter, system-ui, sans-serif';
      ctx.fillText(item.desc.slice(0, 40), padX + 8, y);

      ctx.textAlign = 'right';
      ctx.font = '500 20px "JetBrains Mono", monospace';
      ctx.fillText(formatMoney(Math.round(item.qty * item.ratePaise)), canvas.width - padX - 8, y);

      y += 24;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#8C8981';
      ctx.font = '400 14px "JetBrains Mono", monospace';
      ctx.fillText(
        `HSN ${item.hsn} · Qty ${item.qty} × ${formatMoney(item.ratePaise)} · GST ${item.gstBps / 100}%`,
        padX + 8,
        y,
      );

      y += 20;
      ctx.strokeStyle = '#EAE7DF';
      ctx.beginPath();
      ctx.moveTo(padX, y);
      ctx.lineTo(canvas.width - padX, y);
      ctx.stroke();
      y += 34;
    }

    if (props.items.length > maxVisibleItems) {
      const remaining = props.items.length - maxVisibleItems;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#8C8981';
      ctx.font = '400 15px "JetBrains Mono", monospace';
      ctx.fillText(`+ ${remaining} more ${remaining === 1 ? 'item' : 'items'} (see 2D / PDF)`, padX + 8, y);
      y += 28;
    }

    y = Math.max(y + 20, 740);
    const sumX = canvas.width - padX - 320;
    const drawRow = (label: string, value: string, bold = false) => {
      ctx.textAlign = 'left';
      ctx.fillStyle = bold ? '#141413' : '#5C5A54';
      ctx.font = bold ? '600 22px Inter, sans-serif' : '400 17px Inter, sans-serif';
      ctx.fillText(label, sumX, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#141413';
      ctx.font = bold ? '600 24px "JetBrains Mono", monospace' : '500 18px "JetBrains Mono", monospace';
      ctx.fillText(value, canvas.width - padX, y);
      y += bold ? 38 : 30;
    };

    drawRow('Taxable subtotal', formatMoney(props.subtotalPaise));
    if (props.isIntra) {
      drawRow('CGST', formatMoney(props.cgstPaise));
      drawRow('SGST', formatMoney(props.sgstPaise));
    } else {
      drawRow('IGST (Inter-state)', formatMoney(props.igstPaise));
    }

    ctx.strokeStyle = '#141413';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sumX, y - 10);
    ctx.lineTo(canvas.width - padX, y - 10);
    ctx.stroke();
    y += 22;
    drawRow('Total Due', formatMoney(props.totalPaise), true);

    const footY = canvas.height - 130;
    ctx.strokeStyle = '#E4E0D8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padX, footY);
    ctx.lineTo(canvas.width - padX, footY);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#8C8981';
    ctx.font = '500 13px "JetBrains Mono", monospace';
    ctx.fillText('SETTLEMENT DETAILS', padX, footY + 30);
    ctx.fillStyle = '#5C5A54';
    ctx.font = '400 15px "JetBrains Mono", monospace';
    ctx.fillText(
      `${props.bankName} · A/C ${props.accountNo} · IFSC ${props.ifsc}`,
      padX,
      footY + 56,
    );
    ctx.fillText(`UPI: ${props.upiId}`, padX, footY + 80);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

export function PaperSheet3D(props: PaperSheet3DProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frontMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const textureRef = useRef<THREE.CanvasTexture | null>(null);
  const renderOnceRef = useRef<(() => void) | null>(null);
  const didMountRef = useRef(false);
  const [webglFailed, setWebglFailed] = useState(false);

  const itemsKey = JSON.stringify(props.items);
  const textureKey = [
    props.invoiceNumber,
    props.issueDate,
    props.studioName,
    props.studioGstin,
    props.studioCity,
    props.studioStateCode,
    props.clientName,
    props.clientGstin,
    props.clientCity,
    props.clientStateCode,
    props.clientStateName,
    props.status,
    itemsKey,
    props.subtotalPaise,
    props.cgstPaise,
    props.sgstPaise,
    props.igstPaise,
    props.totalPaise,
    props.isIntra,
    props.bankName,
    props.accountNo,
    props.ifsc,
    props.upiId,
  ].join('\0');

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
      const w = wrap.clientWidth || 620;
      const h = wrap.clientHeight || 460;
      const camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 100);
      camera.position.set(0, 0, 5.1);

      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);

      scene.add(new THREE.AmbientLight(0xffffff, 0.88));
      const dir = new THREE.DirectionalLight(0xfffcf5, 0.35);
      dir.position.set(3, 5, 6);
      scene.add(dir);

      const tex = drawInvoiceTexture(props);
      textureRef.current = tex;

      geo = new THREE.BoxGeometry(2.1, 2.97, 0.025);
      edgeMat = new THREE.MeshStandardMaterial({ color: 0xe4e0d8, roughness: 0.95, metalness: 0 });
      const frontMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, metalness: 0 });
      frontMatRef.current = frontMat;
      backMat = new THREE.MeshStandardMaterial({ color: 0xf7f6f2, roughness: 0.95, metalness: 0 });

      const mesh = new THREE.Mesh(geo, [edgeMat, edgeMat, edgeMat, edgeMat, frontMat, backMat]);
      let rotY = -0.14;
      let rotX = 0.06;
      let targetRotY = -0.14;
      let targetRotX = 0.06;
      mesh.rotation.set(rotX, rotY, 0);
      scene.add(mesh);

      planeGeo = new THREE.PlaneGeometry(2.35, 3.22);
      frameGeo = new THREE.EdgesGeometry(planeGeo);
      planeGeo.dispose();
      planeGeo = null;
      frameMat = new THREE.LineBasicMaterial({ color: 0x9c988e, transparent: true, opacity: 0.32 });
      const frame = new THREE.LineSegments(frameGeo, frameMat);
      frame.position.z = -0.35;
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
        targetRotY = Math.max(-0.9, Math.min(0.9, targetRotY + dx * 0.008));
        targetRotX = Math.max(-0.55, Math.min(0.55, targetRotX + dy * 0.008));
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
        const nextW = wrap.clientWidth || 620;
        const nextH = wrap.clientHeight || 460;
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
    const nextTex = drawInvoiceTexture(props);
    const prevTex = textureRef.current;
    frontMatRef.current.map = nextTex;
    frontMatRef.current.needsUpdate = true;
    textureRef.current = nextTex;
    prevTex?.dispose();
    renderOnceRef.current?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [textureKey]);

  if (webglFailed) {
    return (
      <div className="mx-auto max-w-[680px] rounded-lg border border-line bg-paper p-6">
        <p className="micro-label">Invoice 3D Preview</p>
        <p className="mt-2 text-base font-semibold text-ink">{props.invoiceNumber}</p>
        <p className="mt-1 text-xs text-muted">
          {props.clientName} · {formatMoney(props.totalPaise)}
        </p>
      </div>
    );
  }

  return (
    <div
      ref={wrapRef}
      data-cursor="Drag 3D"
      className="relative mx-auto h-[460px] max-w-[680px] cursor-grab overflow-hidden rounded-[8px] border border-line bg-surface/70 active:cursor-grabbing"
    >
      <canvas ref={canvasRef} className="block h-full w-full touch-none" />
      <div className="mono-num pointer-events-none absolute bottom-3 left-3 rounded-[6px] border border-line bg-paper/90 px-2.5 py-1 text-[10.5px] text-muted">
        Three.js Matte Paper · Live Invoice Texture · Drag to tilt
      </div>
    </div>
  );
}
