# Contrato local de integración

Este documento registra las rutas que consume el frontend durante la iteración local. La URL base se define con `VITE_API_URL` y, para desarrollo, debe ser `http://localhost:3000/api/v1`.

## Matriz completa de operaciones integradas

| Operación | Método y ruta | JWT | Request | Respuesta | Consumidor |
|---|---|:---:|---|---|---|
| Salud | `GET /health` | No | — | `{ status, db, time }` | Verificación del backend |
| Catálogo público | `GET /restaurants/public` | No | — | `{ restaurantes: ApiRestaurant[] }` | `HomeView` |
| Detalle público | `GET /restaurants/:id/public` | No | — | `{ restaurante: ApiRestaurant }` | `BookingView`, `WaiterView` |
| Sesión actual | `GET /auth/me` | Sí | — | `{ user: ApiUser }` | `App.tsx` (restauración) |
| Login | `POST /auth/login` | No | `{ email, password }` | `{ token, user }` | `LoginView`, `AdminLoginView` |
| Registro cliente | `POST /auth/register` | No | `{ nombre, email, password }` | `{ token, user }` | `RegisterView`, `AdminRegisterView` |
| Comprobar disponibilidad | `GET /restaurants/:id/availability` | Sí | `date, time, duration, guests` | `{ disponible, motivo, mesas }` | `BookingForm` |
| Crear reserva online | `POST /reservations` | Sí (CLIENTE) | `{ restauranteId, inicio, duracionMin, personas, modalidad, mesaId }` | `{ reserva: ApiReservation }` | `BookingForm` |
| Mis reservas (cliente) | `GET /reservations/mine` | Sí (CLIENTE) | — | `{ reservas: ApiReservation[] }` | `ReservationsList`, `App.tsx` |
| Cancelar reserva (cliente) | `POST /reservations/:id/cancel` | Sí (CLIENTE) | `{ motivo? }` (mín. 2h antes) | `{ reserva: ApiReservation }` | `ReservationsList` |
| Listar restaurantes admin | `GET /restaurants` | Sí (ADMIN) | — | `{ restaurantes: ApiRestaurant[] }` | `AdminView` |
| Detalle restaurante admin | `GET /restaurants/:id` | Sí (ADMIN/STAFF) | — | `{ restaurante: ApiRestaurant }` | `AdminView`, `ReceptionView` |
| Crear restaurante | `POST /restaurants` | Sí (ADMIN) | `{ nombre, tipoCocina, ubicacion, rfc, limiteMesas, zonaHoraria }` | `{ restaurante: ApiRestaurant }` | `AdminView` |
| Modificar restaurante | `PATCH /restaurants/:id` | Sí (ADMIN) | `{ nombre?, tipoCocina?, ubicacion?, activo? }` | `{ restaurante: ApiRestaurant }` | `AdminView` |
| Pisos: crear / listar / eliminar | `POST/GET/DELETE /restaurants/:id/floors` | Sí (ADMIN) | `{ nombre, orden? }` | `{ piso }` / `{ pisos }` | `AdminView` |
| Áreas: crear / listar / eliminar | `POST/GET/DELETE /restaurants/:id/areas` | Sí (ADMIN) | `{ pisoId, nombre, posX?, posY?, ancho?, alto? }` (el panel envía un hueco libre del piso) | `{ area }` / `{ areas }` | `AdminView` |
| Mesas: crear / editar / eliminar | `POST/PATCH/DELETE /restaurants/:id/tables` | Sí (ADMIN) | `{ areaId, etiqueta, capacidad, forma, posX?, posY? }`; `forma` ∈ `cuadrada`, `redonda`, `rectangular`, `grupal`; el panel envía un hueco libre dentro del área | `{ mesa }` | `AdminView` |
| Estado de mesa manual | `PATCH /tables/:id/status` | Sí (ADMIN/RECEP) | `{ estado, motivo? }` | `{ mesa }` | `ReceptionView` |
| Horarios: consultar / guardar | `GET/PUT /restaurants/:id/hours` | Sí (ADMIN) | `{ horarios: [{ diaSemana, apertura, cierre }] }` | `{ horarios }` | `AdminView` |
| Modalidades de reserva | `GET/PUT /restaurants/:id/reservation-methods` | Sí (ADMIN) | `{ modalidades: [{ codigo, activa }] }` | `{ modalidades }` | `AdminView` |
| Personal: listar / crear / editar | `GET/POST /restaurants/:id/employees`, `PATCH /employees/:id` | Sí (ADMIN) | `{ nombre, email, password, rol }` | `{ empleado }` / `{ empleados }` | `AdminView` |
| Reservas operativas (recepción) | `GET /restaurants/:id/reservations` | Sí (ADMIN/RECEP) | Query: `date?, estado?, limit?` (máx. 200). Recepción consulta siempre un día (`date`, hoy por defecto en la zona del restaurante) y, para hoy, además `estado=CHECKED_IN` | `{ reservas: StaffReservation[] }` | `ReceptionView` |
| Check-in de reserva | `POST /reservations/:id/check-in` | Sí (ADMIN/RECEP) | — | `{ reserva, llegadaTardia }` | `ReceptionView` |
| Completar reserva | `POST /reservations/:id/complete` | Sí (ADMIN/RECEP) | — | `{ reserva, reputacion }` | `ReceptionView` |
| Marcar No-show | `POST /reservations/:id/noshow` | Sí (ADMIN/RECEP) | — (tras 15 min) | `{ reserva, reputacion }` | `ReceptionView` |
| Cancelación por staff | `POST /reservations/:id/cancel` | Sí (ADMIN/RECEP) | `{ motivo }` (obligatorio) | `{ reserva }` | `ReceptionView` |
| Reserva presencial (walk-in) | `POST /restaurants/:id/reservations` | Sí (ADMIN/RECEP) | `{ nombre, personas, mesaIds, duracion? }` | `{ reserva }` | `ReceptionView` |

## Zona horaria

- Las respuestas con reservas incluyen `restaurante: { id, nombre, zonaHoraria }` (rama del backend `fix/zona-horaria-en-reservas`). El frontend muestra `inicio` en esa zona; si falta (API anterior), usa la del navegador.
- «Hoy», la hora mínima para reservar, el día de la semana del horario y el horario de acceso del personal se calculan en la `zonaHoraria` del restaurante (`getZonedMoment` en `lib/date.ts`).

## Reglas de interfaz integradas

- **Catálogo:** Sin fallbacks a listas ficticias; gestión de estados de carga, vacío y reintento.
- **Cliente:** Deshabilitación de pasarelas de pago simuladas; validación de disponibilidad en vivo; renderizado fiel de estados de reservas (`Confirmada`, `En restaurante`, `Completada`, `Cancelada`, `No asistió`) y advertencia de la ventana de cancelación de 2 horas.
- **Recepción:** Consola operativa conectada a API real con acciones de Check-in, Completar, No-show, Cancelación con motivo y Reserva presencial.
- **Administración:** Formularios y gestores conectados a endpoints para restaurantes, empleados, pisos, áreas, mesas, horarios y modalidades.
- **Mesero:** Vista de monitoreo operativo configurada como solo lectura sin botones muertos, respetando los permisos de backend.
