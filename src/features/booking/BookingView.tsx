import { Map as MapIcon, Calendar as CalendarIcon, MapPin, Clock, UtensilsCrossed } from 'lucide-react';
import { useParams } from 'react-router-dom';
import TableMapContainer from '../restaurants/components/TableMapContainer';
import BookingForm from '../reservations/components/BookingForm';
import ReservationsList from '../reservations/components/ReservationsList';
import { motion, AnimatePresence } from 'framer-motion';
import { useEffect, useState } from 'react';
import { useAppSelector } from '@/app/hooks';
import UserMenu from '@/features/auth/components/UserMenu';
import type { Restaurant, RestaurantLayout, RestaurantSchedule, Weekday } from '@/features/restaurants/types';
import { getPublicRestaurant, getRestaurant, mapLayout, mapRestaurant, mapSchedule } from '@/lib/api/restaurants';
import BrandLogo from '@/components/BrandLogo';
import { getZonedMoment } from '@/lib/date';

export default function BookingView() {
  const { id } = useParams();
  const managedLayout = useAppSelector((state) => state.admin.restaurants.find((restaurant) => restaurant.id === id)?.layout);
  const token = useAppSelector((state) => state.auth.token);
  const [apiLayout, setApiLayout] = useState<RestaurantLayout>();
  const [apiSchedule, setApiSchedule] = useState<RestaurantSchedule>();
  const [restaurantInfo, setRestaurantInfo] = useState<Restaurant>();
  // Zona horaria del restaurante: el horario y «hoy» se evalúan en ella, no en la del navegador.
  const [timeZone, setTimeZone] = useState<string | null>(null);
  const restaurantName = restaurantInfo?.name;
  const [activeTab, setActiveTab] = useState<'mapa' | 'reservas'>('mapa');
  const [availableTableIds, setAvailableTableIds] = useState<string[] | null>(null);

  useEffect(() => {
    if (!id) return;
    const request = token ? getRestaurant(id, token) : getPublicRestaurant(id);
    request
      .then(({ restaurante }) => {
        setApiLayout(mapLayout(restaurante));
        setApiSchedule(mapSchedule(restaurante));
        setRestaurantInfo(mapRestaurant(restaurante));
        setTimeZone(restaurante.zonaHoraria ?? null);
      })
      .catch(() => {
        setApiLayout(undefined);
        setApiSchedule(undefined);
      });
  }, [id, token]);

  const layout = apiLayout ?? managedLayout;

  const weekdayKeys: Weekday[] = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const todayHours = apiSchedule?.[weekdayKeys[getZonedMoment(timeZone).weekday]];
  const todayLabel = !apiSchedule
    ? null
    : todayHours?.enabled
      ? `Hoy ${todayHours.open} a ${todayHours.close}`
      : 'Cerrado hoy';

  return (
    <div className="flex flex-col lg:flex-row h-[100dvh] bg-brand-secondary text-brand-primary font-sans selection:bg-brand-primary/10 overflow-hidden">
      
      {/* Mobile Header */}
      <div className="lg:hidden flex flex-col bg-card border-b border-border z-20 shadow-sm shrink-0">
        <div className="flex items-center justify-between p-4 border-b border-border/50">
          <BrandLogo />
          <UserMenu />
        </div>
        
        {/* Mobile Tabs */}
        <div className="flex p-2 gap-2">
          <button
            onClick={() => setActiveTab('mapa')}
            className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium rounded-md transition-colors ${activeTab === 'mapa' ? 'bg-brand-secondary text-brand-primary font-semibold' : 'text-gray-500'}`}
          >
            <MapIcon className="w-4 h-4" />
            Mapa
          </button>
          <button
            onClick={() => setActiveTab('reservas')}
            className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium rounded-md transition-colors ${activeTab === 'reservas' ? 'bg-brand-secondary text-brand-primary font-semibold' : 'text-gray-500'}`}
          >
            <CalendarIcon className="w-4 h-4" />
            Reservas
          </button>
        </div>
      </div>

      {/* Left Sidebar (Desktop) */}
      <div className="hidden lg:flex w-64 bg-card border-r border-border h-full flex-col z-10 relative shadow-sm shrink-0">
        <div className="p-6 border-b border-border">
          <BrandLogo />
        </div>

        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          <button
            onClick={() => setActiveTab('mapa')}
            className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-md transition-colors ${activeTab === 'mapa' ? 'bg-brand-secondary text-brand-primary font-semibold' : 'text-gray-500 hover:bg-brand-secondary/50 hover:text-brand-primary'}`}
          >
            <MapIcon className="w-4 h-4" />
            Mapa de Mesas
          </button>

          <button
            onClick={() => setActiveTab('reservas')}
            className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-md transition-colors ${activeTab === 'reservas' ? 'bg-brand-secondary text-brand-primary font-semibold' : 'text-gray-500 hover:bg-brand-secondary/50 hover:text-brand-primary'}`}
          >
            <CalendarIcon className="w-4 h-4" />
            Mis Reservas
          </button>
        </nav>

      </div>

      {/* Main Content Area */}
      <main className="flex-1 overflow-y-auto overflow-x-hidden p-4 md:p-8 relative">
        <AnimatePresence mode="wait">
          {activeTab === 'mapa' ? (
            <motion.div 
              key="mapa"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3 }}
              className="max-w-[1400px] mx-auto flex flex-col min-h-full"
            >
              {/* Datos del restaurante */}
              <div className="mb-6 md:mb-8 flex-shrink-0 flex items-start justify-between gap-4">
                <div className="flex min-w-0 items-center gap-5">
                  <div className="relative h-16 w-20 shrink-0 overflow-hidden rounded-2xl bg-brand-primary sm:h-24 sm:w-36">
                    {restaurantInfo?.image ? (
                      <img src={restaurantInfo.image} alt={`Imagen de ${restaurantInfo.name}`} className="absolute inset-0 h-full w-full object-cover" />
                    ) : (
                      <div
                        className="absolute inset-0 flex items-center justify-center bg-[radial-gradient(circle_at_top_right,_rgba(255,255,255,0.22),_transparent_42%),linear-gradient(135deg,_#30251f,_#6c4e3a)]"
                        aria-hidden="true"
                      >
                        <UtensilsCrossed className="h-6 w-6 text-white/60" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm text-gray-500">Crear nueva reserva</p>
                    <h2 className="text-2xl md:text-3xl font-serif font-medium text-brand-primary sm:truncate">
                      {restaurantInfo?.name ?? 'Restaurante'}
                    </h2>
                    {restaurantInfo && (
                      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-500">
                        <span>{restaurantInfo.type}</span>
                        <span className="flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          {restaurantInfo.location}
                        </span>
                        {todayLabel && (
                          <span className="flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            {todayLabel}
                          </span>
                        )}
                      </p>
                    )}
                  </div>
                </div>
                <div className="hidden lg:block shrink-0">
                  <UserMenu />
                </div>
              </div>

              <div className="flex-1 flex flex-col xl:flex-row gap-6 md:gap-8 min-h-0">
                {/* Map Column */}
                <div className="flex-1 bg-card rounded-2xl border border-border shadow-sm flex flex-col overflow-hidden relative">
                  <div className="p-4 md:p-5 border-b border-border flex flex-col sm:flex-row gap-3 sm:gap-0 sm:justify-between sm:items-center bg-white z-10 relative">
                    <h3 className="font-medium text-brand-primary text-sm">
                      Plano del Restaurante
                    </h3>
                    <div aria-label="Estados de las mesas" className="flex flex-wrap gap-3 md:gap-4 text-[11px] md:text-xs font-medium text-gray-600">
                      <span className="flex items-center gap-1.5">
                        <span aria-hidden="true" className="font-bold text-brand-primary">○</span> Disponible
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span aria-hidden="true" className="font-bold text-brand-primary">✓</span> Seleccionada
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span aria-hidden="true" className="font-bold text-gray-500">×</span> Ocupada
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span aria-hidden="true" className="font-bold text-blue-700">◷</span> Reservada
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span aria-hidden="true" className="font-bold text-red-700">—</span> Fuera de servicio
                      </span>
                    </div>
                  </div>
                  
                  {/* Container for the table map with zoom and full-view adaptation */}
                  <div className="flex-1 relative overflow-hidden p-2 sm:p-4 md:p-6 bg-brand-secondary/30 min-h-[420px] md:min-h-[560px]">
                     <TableMapContainer restaurantId={id} layout={layout} availableTableIds={availableTableIds} />
                  </div>
                </div>

                {/* Form Column */}
                <div className="w-full xl:w-[420px] flex-shrink-0">
                  <BookingForm
                    restaurantId={id}
                    restaurantName={restaurantName}
                    layout={layout}
                    schedule={apiSchedule}
                    timeZone={timeZone}
                    onAvailabilityChecked={setAvailableTableIds}
                    onReservationCreated={() => {
                      if (!id) return;
                      const request = token ? getRestaurant(id, token) : getPublicRestaurant(id);
                      request.then(({ restaurante }) => {
                        setApiLayout(mapLayout(restaurante));
                      }).catch(() => {});
                    }}
                  />
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="reservas"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3 }}
              className="max-w-[1400px] mx-auto flex flex-col min-h-full"
            >
              <div className="mb-6 md:mb-8 flex-shrink-0 flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-2xl md:text-3xl font-serif font-medium text-brand-primary">
                    Mis Reservas
                  </h2>
                  <p className="text-sm md:text-base text-gray-500 mt-1">
                    Administra tus reservas actuales y revisa tu historial.
                  </p>
                </div>
                <div className="hidden lg:block shrink-0">
                  <UserMenu />
                </div>
              </div>
              <ReservationsList />
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
