export const getLocalDate = (date = new Date()) => {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${date.getFullYear()}-${month}-${day}`;
};

export const getLocalTime = (date = new Date()) => {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');

  return `${hours}:${minutes}`;
};

/** Fecha `YYYY-MM-DD` en la zona horaria indicada (la del restaurante), no en la del navegador. */
export const getDateInTimeZone = (timeZone: string | null | undefined, date = new Date()) => {
  if (!timeZone) return getLocalDate(date);
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
  } catch {
    return getLocalDate(date);
  }
};

export const getNextReservationSlot = (date = new Date()) => {
  const nextSlot = new Date(date);
  const minutes = nextSlot.getMinutes();
  nextSlot.setMinutes(minutes + (30 - (minutes % 30)), 0, 0);

  return {
    date: getLocalDate(nextSlot),
    time: getLocalTime(nextSlot),
  };
};

const pad = (value: number) => String(value).padStart(2, '0');

export const timeToMinutes = (value: string) => {
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
};

export const minutesToTime = (minutes: number) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;

/** Día de la semana (0 = domingo) de una fecha `YYYY-MM-DD`, sin depender de la zona del navegador. */
export const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

export const addDays = (date: string, days: number) => {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
};

export interface ZonedMoment {
  date: string; // YYYY-MM-DD
  time: string; // HH:MM (24 h)
  minutes: number; // desde medianoche
  weekday: number; // 0 = domingo
}

/**
 * Fecha y hora de un instante en la zona horaria del restaurante. Sin zona, o con una
 * inválida, usa la del navegador. Las reglas de la API (horario, «hora ya pasada»,
 * día de la reserva) se evalúan en la zona del restaurante, no en la del dispositivo.
 */
export function getZonedMoment(timeZone?: string | null, instant = new Date()): ZonedMoment {
  if (timeZone) {
    try {
      const parts = Object.fromEntries(
        new Intl.DateTimeFormat('en-US', {
          timeZone,
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          hourCycle: 'h23',
        })
          .formatToParts(instant)
          .map((part) => [part.type, part.value]),
      );
      const hour = parts.hour === '24' ? '00' : parts.hour;
      const date = `${parts.year}-${parts.month}-${parts.day}`;
      return {
        date,
        time: `${hour}:${parts.minute}`,
        minutes: Number(hour) * 60 + Number(parts.minute),
        weekday: weekdayOf(date),
      };
    } catch {
      // Zona inválida: se usa la del navegador.
    }
  }
  return {
    date: getLocalDate(instant),
    time: getLocalTime(instant),
    minutes: instant.getHours() * 60 + instant.getMinutes(),
    weekday: instant.getDay(),
  };
}

/** Siguiente media hora (estrictamente posterior a «ahora») en la zona del restaurante. */
export function getNextSlotInTimeZone(timeZone?: string | null, instant = new Date()) {
  const now = getZonedMoment(timeZone, instant);
  const next = now.minutes + (30 - (now.minutes % 30));
  return next >= 1440 ? { date: addDays(now.date, 1), time: '00:00' } : { date: now.date, time: minutesToTime(next) };
}
