import type { ManagedRestaurant, RestaurantHours, RestaurantSchedule, Weekday } from '@/features/restaurants/types';
import { getZonedMoment, timeToMinutes } from '@/lib/date';

const DEFAULT_SCHEDULE: RestaurantSchedule = {
  monday: { enabled: true, open: '12:00', close: '22:00' },
  tuesday: { enabled: true, open: '12:00', close: '22:00' },
  wednesday: { enabled: true, open: '12:00', close: '22:00' },
  thursday: { enabled: true, open: '12:00', close: '22:00' },
  friday: { enabled: true, open: '12:00', close: '23:00' },
  saturday: { enabled: true, open: '12:00', close: '23:00' },
  sunday: { enabled: false, open: '12:00', close: '22:00' },
};

const WEEKDAYS: Weekday[] = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

export function getRestaurantSchedule(restaurant?: ManagedRestaurant): RestaurantSchedule {
  return restaurant?.schedule
    ? { ...DEFAULT_SCHEDULE, ...restaurant.schedule }
    : DEFAULT_SCHEDULE;
}

/** ¿Está abierto a esta hora local del restaurante (minutos desde medianoche)? */
export function isWithinRestaurantHours(hours: RestaurantHours, minutes: number): boolean {
  if (!hours.enabled) return false;

  const openingMinutes = timeToMinutes(hours.open);
  const closingMinutes = timeToMinutes(hours.close);

  if (closingMinutes > openingMinutes) {
    return minutes >= openingMinutes && minutes < closingMinutes;
  }

  return minutes >= openingMinutes || minutes < closingMinutes;
}

/**
 * El día y la hora se toman en la zona del restaurante (antes, en la del navegador:
 * con el dispositivo en otra zona, el personal quedaba fuera o dentro del horario por error).
 */
export function isRestaurantOpen(restaurant: ManagedRestaurant | undefined, date = new Date()): boolean {
  if (!restaurant) return false;
  const schedule = getRestaurantSchedule(restaurant);
  const now = getZonedMoment(restaurant.timeZone, date);
  return isWithinRestaurantHours(schedule[WEEKDAYS[now.weekday]], now.minutes);
}

export function getRestaurantHoursMessage(restaurant?: ManagedRestaurant, date = new Date()): string {
  if (!restaurant) return 'No se encontró el restaurante asignado.';

  const schedule = getRestaurantSchedule(restaurant);
  const hours = schedule[WEEKDAYS[getZonedMoment(restaurant.timeZone, date).weekday]];
  if (!hours.enabled) return 'El restaurante está cerrado hoy.';
  return `El acceso está disponible de ${hours.open} a ${hours.close}.`;
}
