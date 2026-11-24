import { Link } from 'react-router-dom';
import { ArrowRight, MapPin } from 'lucide-react';
import type { Restaurant } from '@/features/restaurants/types';

interface RestaurantCardProps {
  restaurant: Restaurant;
  /** Tarjeta de ancho fijo para el carrusel. */
  compact?: boolean;
  priority?: boolean;
}

export default function RestaurantCard({ restaurant, compact = false, priority = false }: RestaurantCardProps) {
  return (
    <Link
      to={`/restaurant/${restaurant.id}`}
      className={`block rounded-[2rem] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-primary/40 ${
        compact ? 'w-[320px] shrink-0 sm:w-[400px] lg:w-[460px]' : ''
      }`}
    >
      <div
        className={`group relative overflow-hidden rounded-[2rem] bg-brand-primary shadow-md transition-all duration-500 hover:shadow-xl ${
          compact ? 'aspect-[4/5]' : 'aspect-[4/3]'
        }`}
      >
        {restaurant.image ? (
          <img
            src={restaurant.image}
            alt={restaurant.name}
            loading={priority ? 'eager' : 'lazy'}
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
          />
        ) : (
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_rgba(255,255,255,0.22),_transparent_42%),linear-gradient(135deg,_#30251f,_#6c4e3a)]" aria-hidden="true" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-80 transition-opacity group-hover:opacity-90" />
        <div className={`absolute inset-x-0 bottom-0 flex items-end justify-between ${compact ? 'p-6' : 'p-8'}`}>
          <div className="min-w-0">
            <span className="mb-3 inline-block rounded-full border border-white/20 bg-white/20 px-3 py-1 text-xs font-medium uppercase tracking-wider text-white backdrop-blur-sm">
              {restaurant.type}
            </span>
            <h3 className={`mb-2 font-serif font-medium leading-tight text-white ${compact ? 'text-3xl' : 'text-3xl lg:text-4xl'}`}>
              {restaurant.name}
            </h3>
            <div className="flex items-center text-sm font-medium text-white/80">
              <MapPin className="mr-1.5 h-4 w-4 shrink-0" />
              <span className="truncate">{restaurant.location}</span>
            </div>
          </div>
          <div className="ml-3 flex h-11 w-11 shrink-0 translate-y-4 items-center justify-center rounded-full bg-white text-brand-primary opacity-0 shadow-lg transition-all duration-500 group-hover:translate-y-0 group-hover:opacity-100">
            <ArrowRight className="h-5 w-5 -rotate-45" />
          </div>
        </div>
      </div>
    </Link>
  );
}
