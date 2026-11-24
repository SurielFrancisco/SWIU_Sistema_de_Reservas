import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { Restaurant } from '@/features/restaurants/types';
import RestaurantCard from './RestaurantCard';

const SPEED = 45; // px por segundo
const DRAG_THRESHOLD = 6; // px para distinguir un arrastre de un clic

/** Carrusel de borde a borde: avanza solo, se pausa al pasar el cursor y se puede arrastrar. */
export default function RestaurantCarousel({ restaurants, title }: { restaurants: Restaurant[]; title: string }) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const position = useRef(0);
  const paused = useRef(false);
  const drag = useRef({ active: false, startX: 0, startPos: 0, moved: false });
  const [dragging, setDragging] = useState(false);

  // Se repite la lista hasta cubrir el ancho; la mitad se duplica para el bucle sin cortes
  const copies = restaurants.length ? Math.max(1, Math.ceil(8 / restaurants.length)) : 0;
  const half = Array.from({ length: copies }, () => restaurants).flat();
  const items = [...half, ...half];

  const wrap = useCallback((value: number) => {
    const track = trackRef.current;
    if (!track) return value;
    const loop = track.scrollWidth / 2;
    if (loop <= 0) return value;
    return ((value % loop) + loop) % loop;
  }, []);

  const apply = useCallback((value: number) => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    position.current = wrap(value);
    viewport.scrollLeft = position.current;
  }, [wrap]);

  // Desplazamiento automático
  useEffect(() => {
    if (!items.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(now - last, 64) / 1000;
      last = now;
      if (!paused.current && !drag.current.active) apply(position.current + SPEED * dt);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [apply, items.length]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    drag.current = { active: true, startX: event.clientX, startPos: position.current, moved: false };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (!state.active) return;
    const dx = event.clientX - state.startX;
    if (!state.moved && Math.abs(dx) > DRAG_THRESHOLD) {
      state.moved = true;
      setDragging(true);
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    if (state.moved) apply(state.startPos - dx);
  };

  const endDrag = () => {
    if (!drag.current.active) return;
    drag.current.active = false;
    setDragging(false);
    // El clic que sigue a un arrastre se ignora en handleClickCapture
    window.setTimeout(() => { drag.current.moved = false; }, 0);
  };

  const handleClickCapture = (event: React.MouseEvent) => {
    if (drag.current.moved) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  // Rueda o trackpad horizontal: se sincroniza la posición interna
  const handleScroll = () => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    if (Math.abs(viewport.scrollLeft - position.current) > 2) apply(viewport.scrollLeft);
  };

  if (!restaurants.length) return null;

  return (
    <section aria-label={title}>
      <div className="mx-auto mb-6 max-w-7xl px-4 sm:px-6 lg:px-8">
        <h2 className="font-serif text-2xl font-medium text-brand-primary md:text-3xl">{title}</h2>
        <p className="mt-1 text-sm text-gray-500">Arrastra para ver más restaurantes</p>
      </div>
      <div
        ref={viewportRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerEnter={(event) => { if (event.pointerType === 'mouse') paused.current = true; }}
        onPointerLeave={(event) => { if (event.pointerType === 'mouse') paused.current = false; }}
        onFocus={() => { paused.current = true; }}
        onBlur={() => { paused.current = false; }}
        onClickCapture={handleClickCapture}
        onDragStart={(event) => event.preventDefault()}
        onScroll={handleScroll}
        className={`w-full select-none overflow-x-auto py-4 [mask-image:linear-gradient(to_right,transparent,black_4%,black_96%,transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
          dragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
        style={{ touchAction: 'pan-y' }}
      >
        <div ref={trackRef} className="flex w-max">
          {items.map((restaurant, index) => (
            <div key={`${restaurant.id}-${index}`} className="mr-6" aria-hidden={index >= half.length ? true : undefined}>
              <RestaurantCard restaurant={restaurant} compact priority={index < 4} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
