# Changelog — SDReservas

> Registro cronológico de todos los cambios relevantes del sistema: nuevas funcionalidades, modificaciones, correcciones y decisiones de diseño.
>
> **Convención de tipos:**
> - `feat` — nueva funcionalidad
> - `fix` — corrección de error
> - `refactor` — reestructuración sin cambio de comportamiento
> - `docs` — cambios solo en documentación
> - `style` — ajustes visuales o de estilo sin lógica nueva
> - `chore` — tareas de mantenimiento (dependencias, configuración, etc.)

---

## Cómo registrar un cambio

Agrega una fila a la tabla de la versión activa (o crea una nueva sección si inicias un ciclo distinto). Completa todos los campos:

| Campo | Descripción |
|---|---|
| **Fecha** | `YYYY-MM-DD` en hora local |
| **Tipo** | Uno de los tipos listados arriba |
| **Área** | Feature o módulo afectado (`auth`, `admin`, `reservations`, `restaurants`, `booking`, `reception`, `app`, `docs`) |
| **Descripción** | Qué cambió y por qué, en una línea concisa |
| **Archivos clave** | Archivos creados o modificados más relevantes |

---

## [Sin versión] — En desarrollo

| Fecha | Tipo | Área | Descripción | Archivos clave |
|---|---|---|---|---|
| 2026-12-07 | `feat` | `reservations` | Las tarjetas de «Mis reservas» (próximas e historial) muestran el restaurante, con enlace a su página, y el diálogo de cancelación indica de qué reserva se trata. El nombre sale de `restaurante.nombre`, que la API ya enviaba | `ReservationsList.tsx`, `reservations.ts`, `BookingForm.tsx`, `types.ts` |
| 2026-12-07 | `fix` | `reservations` | Tras recargar, la tarjeta de «Mis reservas» dejaba en blanco el nombre de la persona porque `/reservations/mine` no incluye al cliente; ahora se usa el nombre de la sesión | `reservations.ts`, `App.tsx`, `ReservationsList.tsx` |
| 2026-12-07 | `fix` | `admin` | «Límite de mesas» pasa a campo de texto numérico sin flechas: se puede vaciar y escribir cualquier valor con el teclado (antes al borrarlo quedaba en 0), la rueda del mouse no lo cambia, se valida (1 a 500 y no menos que las mesas colocadas) y Enter guarda | `AdminView.tsx` |
| 2026-12-06 | `fix` | `booking` | El selector de pisos del plano del cliente pasa a una fila encima del plano (con `aria-pressed`): flotaba sobre él en columna y, con varios pisos, tapaba mesas | `TableMapContainer.tsx` |
| 2026-12-06 | `fix` | `admin` | El restaurante abierto en el panel se guarda en la URL (`?restaurante=<id>`): al recargar ya no vuelve al primero de la lista | `AdminView.tsx` |
| 2026-12-06 | `fix` | `reception` | Recepción y mesero muestran un aviso fijo «La información puede no estar actualizada…» con «Reintentar» cuando la carga falla pero hay datos de la sesión; la lista de recepción dice «No se pudieron cargar las reservas» en vez de «No hay reservas para hoy» | `operations/components.tsx`, `ReceptionView.tsx`, `WaiterView.tsx` |
| 2026-12-06 | `fix` | `admin` | Al guardar el plano sin conexión ya no aparece «El cambio se guardó…»: si nada se guardó no se recarga, y el aviso de recarga fallida no afirma que algo se guardó | `PlanEditor.tsx`, `AdminView.tsx` |
| 2026-12-06 | `fix` | `booking` | Con el dispositivo en otra zona horaria, el borrador de reserva arranca en el próximo horario del restaurante: la inicialización ya no lo valida con la hora del navegador, que deshacía el ajuste | `BookingForm.tsx`, `reservationsSlice.ts` |
| 2026-12-06 | `fix` | `admin` | El selector de restaurantes locales ya no devuelve un arreglo nuevo en cada llamada (renders innecesarios y aviso de React-Redux) | `AdminView.tsx` |
| 2026-12-06 | `fix` | `app` | Al cargar la app se vuelve a validar la sesión y a pedir las reservas del cliente: con el doble montaje de React en desarrollo, un `ref` lo anulaba y «Mis reservas» mostraba la copia vieja del navegador. La sesión solo se cierra con un 401; antes cualquier error (p. ej. un corte de red) la cerraba | `App.tsx` |
| 2026-12-06 | `fix` | `reservations` | Si la cancelación choca con el estado actual (409, p. ej. ya cancelada en otra pestaña), la lista se actualiza desde la API y el diálogo no ofrece «Reintentar» | `ReservationsList.tsx` |
| 2026-12-06 | `fix` | `admin` | El horario usa selectores cada 15 min con «24:00 (medianoche)»: el campo de hora del navegador mostraba en blanco un cierre a medianoche y no permitía elegirlo | `AdminView.tsx` |
| 2026-12-06 | `fix` | `admin` | El aviso de elementos encimados se muestra debajo del plano: arriba empujaba el lienzo durante un arrastre y la mesa dejaba de seguir al cursor | `PlanEditor.tsx` |
| 2026-12-06 | `fix` | `booking` | Las mesas del plano del cliente miden un % del lienzo 4:3 (igual que en el editor) en lugar de píxeles con escalado por escalones; en lienzos de menos de 800 px se encimaban. Separación mínima entre mesas ampliada para las sillas decorativas | `Table.tsx`, `TableMapContainer.tsx`, `floorGeometry.ts` |
| 2026-12-06 | `style` | `app` | Se retiran los avisos en caja tintada con borde (errores, confirmaciones, disponibilidad, plano) y los íconos en círculo de color de los diálogos; los mensajes pasan a texto simple en su color | `PlanEditor.tsx`, `AdminView.tsx`, `BookingForm.tsx`, `ReservationsList.tsx`, `ReceptionView.tsx`, `HomeView.tsx`, `LoginView.tsx` |
| 2026-12-06 | `feat` | `admin` | Plano con modo edición: bloqueado por defecto; «Editar plano» permite mover mesas y áreas y cambiar el tamaño de las áreas en un borrador que se confirma con «Guardar cambios» o se descarta. Mientras tanto se bloquean las acciones que cambiarían el plano o perderían el borrador, y el navegador avisa al salir con cambios | `PlanEditor.tsx`, `AdminView.tsx` |
| 2026-12-06 | `feat` | `restaurants` | Reglas de plano sin elementos encimados (áreas sin cruzarse, mesas completas dentro de su área y separadas entre sí) con el tamaño real de cada mesa en un lienzo 4:3 común; soltar algo donde no cabe lo regresa y explica el motivo; «Acomodar automáticamente» corrige planos ya encimados | `floorGeometry.ts`, `PlanEditor.tsx` |
| 2026-12-06 | `fix` | `admin` | Mesas y áreas nuevas se colocan con las mismas reglas; si no hay espacio, se avisa en lugar de crearlas encimadas. Las áreas nuevas son más grandes y el área inicial de un piso ocupa buena parte del plano | `AdminView.tsx`, `floorGeometry.ts`, `layoutPlacement.ts` |
| 2026-12-06 | `fix` | `reception` | El plano de recepción y mesero usa el lienzo 4:3 y el tamaño real de las mesas, igual que el editor y el cliente | `operations/components.tsx` |
| 2026-12-06 | `fix` | `reservations` | El error al cancelar una reserva se muestra dentro del diálogo y se borra al cerrarlo (antes era un aviso fijo sin forma de cerrarlo). Si la API indica que ya no se puede cancelar (fuera de plazo o de pago) se desactiva el botón; si es otro error se ofrece «Reintentar». Se evita el doble envío | `ReservationsList.tsx` |
| 2026-12-06 | `fix` | `booking` | El formulario solo ofrece horas de inicio que la API acepta (dentro del horario y terminando antes del cierre según la duración) y ajusta el borrador a la válida más cercana: antes el selector podía mostrar una hora y consultar otra, y ofrecía la hora de cierre como inicio. Avisa cuando no quedan horarios | `BookingForm.tsx` |
| 2026-12-06 | `fix` | `app` | «Hoy», la hora mínima, el día del horario, «Mis reservas» y el acceso del personal usan la zona horaria del restaurante en vez de la del navegador | `date.ts`, `restaurantHours.ts`, `BookingForm.tsx`, `BookingView.tsx`, `reservations.ts`, `restaurants.ts`, `types.ts` |
| 2026-12-06 | `fix` | `app` | Al cerrar sesión (botón, 401 o sesión inválida) o entrar con otra cuenta se borran de memoria y de `localStorage` las reservas y la copia de restaurantes de la cuenta anterior; antes el siguiente usuario del navegador veía «Mis reservas» ajenas y mesas bloqueadas por ellas. Al cargar se descartan los restos sin sesión de versiones anteriores. El login de personal guarda sus restaurantes después de `signIn` | `store.ts`, `AdminLoginView.tsx` |
| 2026-12-06 | `fix` | `reception` | Reserva presencial: la duración se elige entre las que acepta la API (30, 60, 90, 120, 180 min); las mesas de todos los pisos aparecen agrupadas y se desactivan las fuera de servicio o sin capacidad para el grupo; se valida antes de enviar, el error se muestra dentro del diálogo y se evita el doble envío | `ReceptionView.tsx` |
| 2026-12-06 | `fix` | `reception` | Recepción y mesero muestran «Cargando…» mientras llega el restaurante y, si falla, el motivo con «Reintentar»; antes ambos casos decían «Restaurante no disponible». Un restaurante sin pisos ya no bloquea la lista de reservas en recepción | `ReceptionView.tsx`, `WaiterView.tsx`, `operations/components.tsx` |
| 2026-12-06 | `fix` | `admin` | La lista de restaurantes se carga una vez (y al reintentar); tras una edición solo se vuelve a pedir el restaurante afectado. Antes cada cambio de restaurante repetía una petición por restaurante. Los fallos de carga muestran error y «Reintentar» en vez de la copia local del login | `AdminView.tsx` |
| 2026-12-06 | `fix` | `admin` | El equipo indica carga y error con reintento (antes decía «No hay empleados» si fallaba) y no muestra el del restaurante anterior; crear restaurante avisa si no se pudo preparar el plano inicial | `AdminView.tsx` |
| 2026-12-06 | `fix` | `admin` | Protección contra doble clic al crear restaurante, crear o (des)activar empleados y en las acciones del plano (pisos, áreas, mesas); el piso nuevo usa el primer «Piso n» libre para evitar el 409 | `AdminView.tsx` |
| 2026-12-06 | `feat` | `admin` | Eliminar un piso, un área o una mesa pide confirmación con lo que implica (cascada de áreas, traslado de mesas, historial de reservas) | `AdminView.tsx` |
| 2026-12-06 | `fix` | `admin` | Horario: al activar un día cerrado se proponen las horas de otro día abierto (o 12:00–22:00) en vez de 00:00–00:00, que la API rechaza; los rangos inválidos se marcan en su fila y se validan antes de enviar | `AdminView.tsx` |
| 2026-12-06 | `fix` | `admin` | Tipos de reserva pasa a borrador con «Guardar cambios» y «Descartar»: ya no queda un interruptor activado si la API lo rechaza, las modalidades de pago exigen una tarifa escrita por el admin (sin valores por defecto) y la carga muestra estado y reintento en vez de valores inventados | `AdminView.tsx` |
| 2026-12-06 | `feat` | `app` | `describeApiError` incluye en el mensaje el motivo que la API envía en `details` (antes solo se veía «Revisa los datos ingresados»); se usa en horario y tipos de reserva | `client.ts`, `AdminView.tsx` |
| 2026-12-06 | `fix` | `admin` | Al arrastrar mesas y áreas en el plano se espera la respuesta de la API: si rechaza el cambio (p. ej. 409 al cambiar de área una mesa con reservas futuras) el plano vuelve al último estado confirmado y se muestra el error; antes el fallo se ignoraba | `AdminView.tsx` |
| 2026-12-06 | `fix` | `admin` | Un clic sobre una mesa o área sin arrastrar (menos de 4 px) ya no envía cambios a la API; antes podía cambiar la mesa de área. Si el navegador cancela el gesto, se deshace el movimiento | `AdminView.tsx` |
| 2026-12-06 | `fix` | `admin` | «Eliminar restaurante» se reemplaza por «Despublicar restaurante» (`PATCH activo: false`, con confirmación): antes solo lo quitaba de la pantalla y reaparecía al recargar, porque la API no permite borrar restaurantes. «Publicar restaurante» solo se muestra en borradores; se retira «Publicar cambios», que no guardaba nada | `AdminView.tsx` |
| 2026-12-06 | `fix` | `admin` | El campo «Límite de mesas» muestra el límite del restaurante seleccionado; antes conservaba el del restaurante anterior y «Guardar» lo escribía en el nuevo | `AdminView.tsx` |
| 2026-12-06 | `fix` | `reception` | La consola consulta las reservas de un día (hoy por defecto, en la zona del restaurante) con selector de fecha, e incluye las que siguen en el salón; antes recibía las 100 más antiguas y las de hoy podían no aparecer. Las horas se muestran en la zona del restaurante | `ReceptionView.tsx`, `reservations.ts`, `date.ts` |
| 2026-12-06 | `fix` | `admin` | Las mesas y áreas nuevas se colocan en un hueco libre (la mesa dentro de su área) en lugar de encimarse en la posición por defecto de la base de datos | `layoutPlacement.ts`, `AdminView.tsx`, `structure.ts` |
| 2026-12-06 | `fix` | `admin` | La forma de la mesa se guarda con el vocabulario de la API (`cuadrada`, `redonda`, `rectangular`, `grupal`) y se lee correctamente, incluidas las mesas guardadas antes con el código interno | `restaurants.ts`, `AdminView.tsx` |
| 2026-12-06 | `fix` | `admin` | La etiqueta de una mesa nueva parte del número `M-n` más alto en uso, para evitar el 409 por etiqueta repetida tras borrar una mesa | `layoutPlacement.ts`, `AdminView.tsx` |
| 2026-11-17 | `fix` | `app` | Se restaura como destino predeterminado la API desplegada en Render en lugar del backend local | `client.ts`, `.env.example`, `README.md`, `CONTEXTO_SISTEMA.md` |
| 2026-11-17 | `docs` | `app` | Se documenta el uso del backend local `sdreservas-api`, su URL y el arranque coordinado de frontend y API | `README.md`, `CONTEXTO_SISTEMA.md` |
| 2026-11-17 | `feat` | `home` | Se habilita el buscador de la pantalla principal para filtrar restaurantes por nombre, tipo o ubicación, confirmar la búsqueda y restaurar el catálogo completo | `HomeView.tsx`, `CONTEXTO_SISTEMA.md` |
| 2026-10-28 | `feat` | `auth` | Pantalla de registro de usuario nuevo (`/register`) con campos de nombre, correo y contraseña con validación, animación de error y redirección automática al inicio tras el registro | `RegisterView.tsx`, `App.tsx`, `authSlice.ts` |
| 2026-10-28 | `fix` | `auth` | Botón "Crea una cuenta" en `LoginView` convertido a `<Link to="/register">` para navegar correctamente a la nueva pantalla | `LoginView.tsx` |
| 2026-10-28 | `refactor` | `auth` | `signIn` acepta campo `userName?` opcional para preservar el nombre real ingresado en el registro, en lugar de derivarlo del correo | `authSlice.ts` |
| 2026-10-28 | `docs` | `docs` | Creación de este archivo `CHANGELOG.md` y referencia en `CONTEXTO_SISTEMA.md` | `CHANGELOG.md`, `CONTEXTO_SISTEMA.md` |
| 2026-10-28 | `feat` | `auth` | Pantalla de inicio de sesión para administradores de restaurantes (`/login/admin`) con diseño operativo, cuentas demo y acceso al panel `/admin` | `AdminLoginView.tsx`, `App.tsx`, `LoginView.tsx` |
| 2026-10-28 | `fix` | `auth` | Enlace "¿Tienes un restaurante?" en `LoginView` conectado a `/login/admin` y guardias `AdminRoute`/`AdminPreviewRoute` apuntando a `/login/admin` | `LoginView.tsx`, `App.tsx` |
| 2026-10-28 | `style` | `auth` | Eliminación de redirección automática en el logo de las pantallas de autenticación (`LoginView`, `RegisterView`, `AdminLoginView`), dejándolo como elemento estático de marca | `LoginView.tsx`, `RegisterView.tsx`, `AdminLoginView.tsx` |
| 2026-10-28 | `feat` | `auth` | Pantalla de registro para administradores de restaurantes (`/register/admin`) con validación de credenciales, feedback de error y redirección al panel de administración | `AdminRegisterView.tsx`, `App.tsx`, `AdminLoginView.tsx` |
| 2026-10-28 | `style` | `reservations` | Estilización del botón «Cancelar Reserva» con fondo sólido rojo (`bg-red-600`), texto blanco y sombra para coincidir con la apariencia del botón del modal de confirmación | `ReservationsList.tsx` |
| 2026-10-28 | `feat` | `admin` | Vista operativa de mesero (`/mesero/:restaurantId`) accesible desde el perfil de administrador, con permisos restringidos exclusivamente a liberar mesas ocupadas (`occupied` → `available`) o marcar/quitar mesas fuera de servicio (`out-of-service`) | `WaiterView.tsx`, `App.tsx`, `AdminView.tsx` |
| 2026-11-01 | `feat` | `booking` | Optimización del mapa de mesas en móvil: visualización completa del plano a primera vista (sin requerir scroll horizontal), soporte para gestos táctiles de pellizco (pinch-to-zoom) y arrastre, controles flotantes manuales (+ / - / restablecer) y escalado responsive de mesas | `TableMapContainer.tsx`, `Table.tsx`, `BookingView.tsx` |
| 2026-11-01 | `fix` | `booking` | Corrección del mapa responsive para evitar que las mesas se encimen en móvil y tableta, y reemplazo del manejo táctil por Pointer Events para hacer confiable el zoom con pellizco | `TableMapContainer.tsx`, `Table.tsx` |
| 2026-11-01 | `fix` | `booking` | Reducción específica del tamaño de las mesas en teléfonos y tabletas para conservar separación visual sin alterar la vista de escritorio | `TableMapContainer.tsx` |
| 2026-11-01 | `style` | `reception` | Unificación visual de las consolas de recepción y mesero con el lenguaje editorial del sistema: superficies blancas, paleta neutra, tipografía serif, bordes suaves y estados consistentes | `ReceptionView.tsx`, `WaiterView.tsx` |
| 2026-11-01 | `fix` | `reservations` | RF-01: se normaliza el borrador al siguiente intervalo válido de 30 minutos y se rechazan reservas cuyo inicio ya pasó al confirmar | `date.ts`, `reservationsSlice.ts`, `BookingForm.tsx` |
| 2026-11-02 | `fix` | `booking` | Se preserva la selección de mesas al excluir los botones interactivos de la captura de gestos del lienzo | `TableMapContainer.tsx` |
| 2026-11-02 | `feat` | `admin` | El panel permite editar el horario semanal y seleccionar las modalidades de reserva ofrecidas por cada restaurante, según `TIPOS_RESERVAS.md` | `AdminView.tsx`, `adminSlice.ts`, `types.ts` |
| 2026-11-02 | `feat` | `admin` | Se añade eliminación de restaurantes desde el panel con confirmación y selección automática de otro restaurante disponible | `AdminView.tsx`, `adminSlice.ts` |
| 2026-11-02 | `style` | `admin` | Se reemplaza la confirmación nativa del navegador por un modal visual coherente con el sistema para eliminar restaurantes | `AdminView.tsx` |
| 2026-11-02 | `feat` | `booking` | El formulario de reserva respeta el horario del restaurante, muestra las modalidades configuradas por el administrador y conecta las modalidades de pago con la pasarela simulada existente | `BookingForm.tsx`, `PaymentModal.tsx`, `types.ts` |
| 2026-11-02 | `feat` | `admin` | El administrador define la superficie del restaurante en m² y el número de mesas; el plano muestra la superficie configurada y limita la colocación de mesas al total indicado | `AdminView.tsx`, `adminSlice.ts`, `types.ts` |
| 2026-11-02 | `refactor` | `admin` | Se elimina la configuración y visualización de metros cuadrados; se conserva únicamente el límite de mesas del restaurante | `AdminView.tsx`, `adminSlice.ts`, `types.ts` |
| 2026-11-02 | `feat` | `auth` | El administrador puede crear cuentas de mesero o recepcionista por restaurante; los empleados usan el login común y son redirigidos a su vista operativa | `AdminView.tsx`, `adminSlice.ts`, `LoginView.tsx`, `authSlice.ts`, `App.tsx` |
| 2026-11-02 | `refactor` | `auth` | Se unifica el acceso en `/login`; las cuentas de administrador y empleados se redirigen según su rol, con alcance restringido al restaurante asignado en frontend | `LoginView.tsx`, `App.tsx` |
| 2026-11-02 | `style` | `admin` | Se reorganiza el panel en secciones desplegables de capacidad, equipo y reservas para reducir el ruido visual y mantener el plano como foco principal | `AdminView.tsx` |
| 2026-11-02 | `style` | `admin` | Se reemplazan las secciones desplegables por una navegación paginada de configuración para mostrar una sola tarea a la vez | `AdminView.tsx` |
| 2026-11-02 | `style` | `admin` | Se separan las opciones administrativas en pantallas internas independientes y se mantiene el ordenamiento de mesas como pantalla principal | `AdminView.tsx` |
| 2026-11-02 | `refactor` | `auth` | Se restauran accesos separados para clientes (`/login`) y administradores (`/login/admin`); los empleados conservan el login general | `App.tsx`, `LoginView.tsx`, `AdminLoginView.tsx`, `CONTEXTO_SISTEMA.md` |
| 2026-11-02 | `feat` | `auth` | Meseros y recepcionistas acceden exclusivamente desde `/login/admin` y solo pueden iniciar o mantener su sesión durante el horario configurado de su restaurante | `AdminLoginView.tsx`, `LoginView.tsx`, `App.tsx`, `restaurantHours.ts` |
| 2026-11-03 | `docs` | `docs` | Se crea un diagrama Mermaid de base de datos adaptado a clientes, restaurantes, empleados, planos, reservas, modalidades y pagos | `DIAGRAMA_BASE_DATOS.md` |
| 2026-11-09 | `feat` | `app` | Se inicia la integración con `sdreservas-api`: autenticación real con JWT, catálogo y planos desde API, creación y carga de reservas | `src/lib/api/`, `LoginView.tsx`, `RegisterView.tsx`, `BookingForm.tsx`, `BookingView.tsx`, `App.tsx` |
| 2026-11-09 | `fix` | `home` | El catálogo de restaurantes se carga desde un endpoint público del backend antes del inicio de sesión | `HomeView.tsx`, `restaurants.ts`, `restaurants.routes.ts` |
| 2026-11-03 | `style` | `admin` | Se eliminan los accesos flotantes «Vista de mesero» y «Abrir recepción» del panel administrativo | `App.tsx` |
| 2026-11-03 | `feat` | `reservations` | Se aplican reglas específicas por modalidad: asignación automática por capacidad y disponibilidad, selección de zona con mesa automática y selección manual únicamente cuando corresponde | `BookingForm.tsx`, `Table.tsx`, `reservationsSlice.ts`, `types.ts` |
| 2026-11-03 | `fix` | `reservations` | Se invalidan mesas que dejan de cumplir capacidad o disponibilidad y se calcula correctamente el importe de las tarifas por persona y el estado del pago | `BookingForm.tsx`, `Table.tsx`, `types.ts` |
