import { Search, Calendar as CalendarIcon, X, Utensils, SlidersHorizontal } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { lazy, Suspense, useEffect, useState } from 'react';
import { getPublicRestaurants, mapRestaurant } from '@/lib/api/restaurants';
import type { Restaurant } from '@/features/restaurants/types';
import UserMenu from '@/features/auth/components/UserMenu';
import RestaurantCard from './components/RestaurantCard';
import RestaurantCarousel from './components/RestaurantCarousel';
import SelectField from './components/SelectField';
import BrandLogo from '@/components/BrandLogo';

const ReservationsList = lazy(() => import('../reservations/components/ReservationsList'));

export default function HomeView({ preview = false }: { preview?: boolean }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [showReservations, setShowReservations] = useState(searchParams.get('reservas') === '1');

  useEffect(() => {
    if (searchParams.get('reservas') !== '1') return;
    setShowReservations(true);
    setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams]);

  const [apiRestaurants, setApiRestaurants] = useState<Restaurant[]>([]);
  const [isLoadingRestaurants, setIsLoadingRestaurants] = useState(true);
  const [restaurantsError, setRestaurantsError] = useState<string | null>(null);
  const [catalogVersion, setCatalogVersion] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [category, setCategory] = useState('all');
  const [zone, setZone] = useState('all');
  const [sort, setSort] = useState<'name-asc' | 'name-desc'>('name-asc');

  useEffect(() => {
    let cancelled = false;
    getPublicRestaurants()
      .then(({ restaurantes }) => {
        if (!cancelled) setApiRestaurants(restaurantes.map((restaurant) => mapRestaurant(restaurant)));
      })
      .catch((error) => {
        if (!cancelled) {
          setApiRestaurants([]);
          setRestaurantsError(error instanceof Error ? error.message : 'No se pudieron cargar los restaurantes.');
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingRestaurants(false);
      });
    return () => {
      cancelled = true;
    };
  }, [catalogVersion]);

  const restaurants = apiRestaurants;
  const normalizedSearchTerm = searchTerm.trim().toLocaleLowerCase();
  const zoneOf = (restaurant: Restaurant) => restaurant.location.split(',').pop()?.trim() ?? restaurant.location;
  const categories = [...new Set(restaurants.map((restaurant) => restaurant.type))].sort((a, b) => a.localeCompare(b, 'es'));
  const zones = [...new Set(restaurants.map(zoneOf))].sort((a, b) => a.localeCompare(b, 'es'));
  const hasActiveFilters = Boolean(normalizedSearchTerm) || category !== 'all' || zone !== 'all' || sort !== 'name-asc';

  const filteredRestaurants = restaurants
    .filter((restaurant) => {
      if (category !== 'all' && restaurant.type !== category) return false;
      if (zone !== 'all' && zoneOf(restaurant) !== zone) return false;
      if (!normalizedSearchTerm) return true;
      return [restaurant.name, restaurant.type, restaurant.location]
        .some((value) => value.toLocaleLowerCase().includes(normalizedSearchTerm));
    })
    .sort((a, b) => (sort === 'name-desc' ? -1 : 1) * a.name.localeCompare(b.name, 'es'));

  const groupedRestaurants = categories
    .map((name) => ({ name, items: filteredRestaurants.filter((restaurant) => restaurant.type === name) }))
    .filter((group) => group.items.length > 0);

  const featuredRestaurants = restaurants.slice(0, 8);

  const clearFilters = () => {
    setSearchTerm('');
    setCategory('all');
    setZone('all');
    setSort('name-asc');
  };

  const scrollToRestaurants = () => {
    document.getElementById('restaurants')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSearchTerm((currentTerm) => currentTerm.trim());
    scrollToRestaurants();
  };

  const retryCatalog = () => {
    setIsLoadingRestaurants(true);
    setRestaurantsError(null);
    setCatalogVersion((version) => version + 1);
  };

  return (
    <div className="min-h-screen bg-brand-secondary text-brand-primary selection:bg-brand-primary/10 relative overflow-hidden">
      {preview && (
        <div className="fixed inset-x-0 top-0 z-[60] flex items-center justify-center gap-3 bg-brand-primary px-4 py-2 text-center text-xs font-medium text-white shadow-lg">
          Vista previa del cliente
          <Link to="/admin" className="rounded-full bg-white/15 px-3 py-1 transition-colors hover:bg-white/25">Volver a administración</Link>
        </div>
      )}
      {/* Top Navigation / Logo */}
      <nav className={`absolute left-0 right-0 z-50 px-6 py-6 md:px-12 md:py-8 flex items-center justify-between pointer-events-none ${preview ? 'top-10' : 'top-0'}`}>
        <BrandLogo className="pointer-events-auto" />
        
        <div className="pointer-events-auto flex items-center gap-3">
          <button 
            onClick={() => setShowReservations(true)}
            className="flex items-center gap-2 bg-white/50 backdrop-blur-md px-4 py-2 rounded-full border border-gray-200/50 hover:bg-white hover:shadow-md transition-all shadow-sm text-sm font-medium text-brand-primary"
          >
            <CalendarIcon className="w-4 h-4" />
            <span className="hidden sm:inline">Mis Reservas</span>
          </button>
          <UserMenu />
        </div>
      </nav>

      {/* Hero Section */}
      <div className="pt-32 pb-10 px-4 sm:px-6 lg:px-8 relative overflow-hidden flex flex-col items-center justify-center text-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          className="absolute -top-40 -left-40 w-[600px] h-[600px] bg-brand-primary/[0.03] rounded-full blur-3xl pointer-events-none"
        />
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.8, ease: "easeOut", delay: 0.2 }}
          className="absolute -bottom-40 -right-40 w-[500px] h-[500px] bg-brand-primary/[0.02] rounded-full blur-3xl pointer-events-none"
        />

        <div className="max-w-4xl mx-auto relative z-10">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white border border-gray-200 text-sm font-medium text-gray-600 mb-8 shadow-sm"
          >
            <Utensils className="w-4 h-4 text-brand-primary" />
            Descubre experiencias gastronómicas
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1, duration: 0.6 }}
            className="text-5xl md:text-7xl font-serif font-medium tracking-tight text-brand-primary leading-tight"
          >
            Encuentra tu mesa <br className="hidden md:block" />
            perfecta hoy.
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2, duration: 0.6 }}
            className="mt-6 text-lg md:text-xl text-gray-500 font-light max-w-2xl mx-auto"
          >
            Reserva al instante en los restaurantes más exclusivos de la ciudad. Sin llamadas, sin esperas.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3, duration: 0.6 }}
            className="mt-12 max-w-2xl mx-auto relative"
          >
            <form onSubmit={handleSearch} className="flex items-center bg-white rounded-full shadow-lg shadow-gray-200/50 p-2 border border-gray-100 transition-shadow focus-within:shadow-xl focus-within:shadow-gray-200/80 focus-within:border-gray-200">
              <div className="pl-6 pr-2">
                <Search className="h-5 w-5 text-gray-400" />
              </div>
              <input
                type="text"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                className="flex-1 w-full h-12 md:h-14 bg-transparent text-brand-primary placeholder-gray-400 focus:outline-none text-base md:text-lg min-w-0"
                placeholder="Buscar restaurantes..."
                aria-label="Buscar restaurantes"
              />
              <button type="submit" className="px-5 md:px-8 h-12 md:h-14 rounded-full text-white bg-brand-primary hover:bg-brand-primary/90 transition-colors font-medium text-base md:text-lg flex items-center gap-2 shrink-0">
                Buscar
              </button>
            </form>
          </motion.div>
        </div>
      </div>

      {/* Carrusel destacado */}
      {!isLoadingRestaurants && !restaurantsError && (
        <div className="relative z-20 mb-16">
          <RestaurantCarousel restaurants={featuredRestaurants} title="Destacados para ti" />
        </div>
      )}

      {/* Catálogo con filtros y categorías */}
      <div id="restaurants" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-20 scroll-mt-6">
        <div className="mb-8 flex flex-col gap-1">
          <h2 className="text-3xl font-serif font-medium text-brand-primary">Todos los restaurantes</h2>
          {!isLoadingRestaurants && !restaurantsError && (
            <p className="text-sm text-gray-500" aria-live="polite">
              {filteredRestaurants.length} {filteredRestaurants.length === 1 ? 'resultado' : 'resultados'}
            </p>
          )}
        </div>

        {restaurants.length > 0 && (
          <div className="mb-10 space-y-4">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por categoría">
              {['all', ...categories].map((name) => {
                const active = category === name;
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setCategory(name)}
                    aria-pressed={active}
                    className={`rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
                      active
                        ? 'border-brand-primary bg-brand-primary text-white'
                        : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300 hover:text-brand-primary'
                    }`}
                  >
                    {name === 'all' ? 'Todas las categorías' : name}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <SlidersHorizontal className="h-4 w-4 text-gray-400" aria-hidden="true" />
              <SelectField label="Ubicación" value={zone} onChange={setZone}>
                <option value="all">Todas</option>
                {zones.map((name) => <option key={name} value={name}>{name}</option>)}
              </SelectField>
              <SelectField label="Ordenar" value={sort} onChange={(value) => setSort(value as 'name-asc' | 'name-desc')}>
                <option value="name-asc">Nombre (A-Z)</option>
                <option value="name-desc">Nombre (Z-A)</option>
              </SelectField>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="ml-auto flex items-center gap-1 text-sm font-medium text-gray-500 transition-colors hover:text-brand-primary"
                >
                  <X className="h-4 w-4" /> Limpiar filtros
                </button>
              )}
            </div>
          </div>
        )}

        {isLoadingRestaurants && (
          <p className="py-12 text-center text-gray-500" role="status">
            Cargando restaurantes…
          </p>
        )}
        {restaurantsError && !isLoadingRestaurants && (
          <div role="alert" className="mx-auto max-w-lg rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-center text-sm text-red-800">
            <p>{restaurantsError}</p>
            <button
              type="button"
              onClick={retryCatalog}
              className="mt-3 rounded-full border border-red-300 px-4 py-2 font-medium transition-colors hover:bg-red-100"
            >
              Reintentar
            </button>
          </div>
        )}
        {!isLoadingRestaurants && !restaurantsError && filteredRestaurants.length === 0 && (
          <div className="py-12 text-center text-gray-500">
            <p>{hasActiveFilters ? 'No encontramos restaurantes con esos filtros.' : 'No hay restaurantes disponibles por ahora.'}</p>
            {hasActiveFilters && (
              <button type="button" onClick={clearFilters} className="mt-3 text-sm font-medium text-brand-primary underline">
                Limpiar filtros
              </button>
            )}
          </div>
        )}

        <div className="space-y-14">
          {groupedRestaurants.map((group) => (
            <section key={group.name} aria-labelledby={`cat-${group.name}`}>
              <div className="mb-6 flex items-baseline gap-3">
                <h3 id={`cat-${group.name}`} className="text-2xl font-serif font-medium text-brand-primary">{group.name}</h3>
                <span className="text-sm text-gray-400">{group.items.length}</span>
              </div>
              <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:gap-10">
                {group.items.map((restaurant) => (
                  <RestaurantCard key={restaurant.id} restaurant={restaurant} />
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>

      {/* Slide-Over de Reservas */}
      <AnimatePresence>
        {showReservations && (
          <div className="fixed inset-0 z-[100] flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowReservations(false)}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            />
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="relative w-full max-w-2xl bg-brand-secondary h-full shadow-2xl flex flex-col"
            >
              <div className="p-6 border-b border-border flex justify-between items-center bg-white z-10 shadow-sm shrink-0">
                <div>
                  <h2 className="text-2xl font-serif font-medium text-brand-primary">Mis Reservas</h2>
                  <p className="text-sm text-gray-500">Historial y próximas visitas</p>
                </div>
                <button 
                  onClick={() => setShowReservations(false)} 
                  className="p-2 hover:bg-gray-100 rounded-full transition-colors flex items-center justify-center"
                >
                  <X className="w-6 h-6 text-gray-500" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">
                <Suspense fallback={<div className="p-6 text-sm text-gray-500">Cargando reservas...</div>}>
                  <ReservationsList />
                </Suspense>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
