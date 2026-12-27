'use client';

import { useEffect, useRef } from 'react';

export function PrecisionCursor() {
  const cursorRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const finePointer = window.matchMedia('(pointer: fine)').matches;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!finePointer || reduceMotion) return;

    const cursor = cursorRef.current;
    const pill = pillRef.current;
    if (!cursor || !pill) return;

    let tx = -100;
    let ty = -100;
    let cx = -100;
    let cy = -100;
    let visible = false;
    let rafId = 0;

    const onMouseMove = (event: MouseEvent) => {
      tx = event.clientX;
      ty = event.clientY;
      if (!visible) {
        visible = true;
        cx = tx;
        cy = ty;
        cursor.style.opacity = '1';
      }

      const target = event.target as HTMLElement | null;
      const tagged = target?.closest<HTMLElement>('[data-cursor]');
      const interactive = target?.closest('button, a, input, select, textarea, [role="button"]');

      if (tagged?.dataset.cursor) {
        pill.textContent = tagged.dataset.cursor;
        cursor.classList.add('has-label');
        cursor.classList.remove('is-ring');
      } else if (interactive) {
        pill.textContent = '';
        cursor.classList.remove('has-label');
        cursor.classList.add('is-ring');
      } else {
        pill.textContent = '';
        cursor.classList.remove('has-label', 'is-ring');
      }
    };

    const onMouseDown = () => cursor.classList.add('is-pressed');
    const onMouseUp = () => cursor.classList.remove('is-pressed');
    const onMouseLeave = () => {
      cursor.style.opacity = '0';
      visible = false;
    };

    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    document.addEventListener('mouseleave', onMouseLeave);

    const loop = () => {
      cx += (tx - cx) * 0.24;
      cy += (ty - cy) * 0.24;
      cursor.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0)`;
      rafId = window.requestAnimationFrame(loop);
    };
    loop();

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      document.removeEventListener('mouseleave', onMouseLeave);
    };
  }, []);

  return (
    <div id="precision-cursor" ref={cursorRef} aria-hidden="true">
      <div id="precision-cursor-pill" ref={pillRef} />
    </div>
  );
}
