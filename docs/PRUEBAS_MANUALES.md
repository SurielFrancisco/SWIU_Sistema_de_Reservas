# Pruebas manuales de las correcciones (diciembre 2026)

Casos para verificar en el navegador las 20 correcciones de la rama `fix/admin-plano-mesas` (frontend) y `fix/zona-horaria-en-reservas` (backend). Cada caso indica entre corchetes el número de error del reporte que comprueba.

Marca `[x]` al pasar. Si un caso falla, anota qué viste en lugar de lo esperado.

---

## 0. Preparación

### Levantar el sistema

```bash
# Backend (con la zona horaria en las reservas)
cd sdreservas-api
git switch fix/zona-horaria-en-reservas
npm run dev                      # http://localhost:3000/api/v1

# Frontend
cd SistemaDeReservas
git switch fix/admin-plano-mesas
pnpm dev                         # http://localhost:5173
```

`SistemaDeReservas/.env.local` debe tener `VITE_API_URL=http://localhost:3000/api/v1`.

### Cuentas

| Cuenta | Cómo obtenerla |
|---|---|
| Admin | `/register/admin`, o la que crea `prisma/seed-admin.ts` |
| Cliente A y Cliente B | `/register` (dos correos distintos) |
| Recepcionista y Mesero | Se crean en el caso D1, desde el panel de admin |

### Datos

- Un restaurante **publicado** con horario que incluya **la hora actual** (recepción y mesero solo dejan entrar en horario, y la reserva presencial empieza «ahora»). Zona horaria: `America/Mexico_City` (la que asigna el panel).
- Modalidades activas: «Elección de mesa en plano» y «Asignación automática de mesa».
- Al menos dos áreas y seis mesas, con capacidades distintas (2, 4, 6 y 8).

### Herramientas del navegador (Chrome, DevTools con F12)

| Para | Dónde |
|---|---|
| Ver peticiones a la API | **Network**, filtro `Fetch/XHR` |
| Simular la API caída | **Network → Throttling → Offline** (o detener el backend) |
| Hacer lentas las peticiones (doble clic, «Cargando…») | **Network → Throttling → Slow 3G** |
| Ver lo guardado en el navegador | **Application → Local Storage → `sdreservas-state`** |

Al terminar cada caso con Offline o Slow 3G, regresa a **No throttling**.

---

## A. Admin · plano de mesas

El plano está **bloqueado** por defecto. «Editar plano» activa el modo edición: mover mesas y áreas o cambiar el tamaño de un área modifica un borrador que solo se guarda con «Guardar cambios». Mesas y áreas **no pueden encimarse**: cada mesa debe caber completa dentro de su área y las áreas no pueden cruzarse.

- [ ] **A1 [2] Mesas nuevas sin encimarse.** En un piso nuevo (área «Principal»), pulsa «Añadir mesa» varias veces con distintas formas.
  **Esperado:** cada mesa aparece en un hueco libre, en filas, dentro del área y sin tocar a las demás. Tras recargar (F5) siguen en el mismo lugar. Cuando el área se llena, aparece «No hay espacio libre en «Principal»…» y **no** se crea la mesa.
- [ ] **A2 [2] Áreas nuevas sin encimarse.** Crea las áreas «Terraza» y «Barra».
  **Esperado:** cada una aparece en un espacio libre del plano. Si ya no hay espacio, aparece un aviso y no se crea.
- [ ] **A3 [2] Mesa en el área elegida.** Selecciona «Terraza» y añade una mesa.
  **Esperado:** la mesa aparece dentro de «Terraza».
- [ ] **A4 [3] Forma de la mesa.** Añade una mesa de cada tipo (Cuadrada, Redonda, Rectangular, Grupal) y recarga.
  **Esperado:** cada mesa conserva su forma y tamaño. En Network, el `POST /restaurants/:id/tables` lleva `"forma": "redonda"` (o `cuadrada`, `rectangular`, `grupal`).
- [ ] **A5 [4] Etiquetas sin repetirse.** Con mesas M-1, M-2 y M-3, elimina M-1 y añade otra mesa.
  **Esperado:** se crea **M-4** sin error.
- [ ] **A6 Plano bloqueado.** Sin pulsar «Editar plano», intenta arrastrar una mesa y un área.
  **Esperado:** nada se mueve y en Network no hay peticiones. La ✕ de una mesa aparece al pasar el cursor sobre ella.
- [ ] **A7 Entrar en modo edición.** Pulsa «Editar plano».
  **Esperado:** el plano se marca con un borde, aparecen las esquinas para cambiar el tamaño de las áreas y la barra muestra «Editando el plano · Sin cambios», «Salir» y «Guardar cambios» (desactivado). Quedan bloqueados: cambiar de piso, de pestaña o de restaurante, «⋯», «+ Piso», crear o borrar áreas y «Añadir mesa».
- [ ] **A8 [8] Clic sin arrastrar.** En modo edición, haz clic sobre una mesa y sobre un área sin moverlas.
  **Esperado:** nada cambia y el contador sigue en «Sin cambios».
- [ ] **A9 Mover y guardar.** En modo edición, mueve una mesa dentro de su área y otra a un área distinta.
  **Esperado:** la barra indica «2 cambios sin guardar» y en Network **no** hay peticiones todavía. Pulsa «Guardar cambios»: aparecen los `PATCH /tables/:id` (el de la mesa que cambió de área lleva `areaId`), el aviso «Plano guardado: 2 cambios» y el plano vuelve a quedar bloqueado. Tras recargar, todo sigue donde lo dejaste.
- [ ] **A10 No encimar mesas.** En modo edición, suelta una mesa encima de otra, sobre el borde de su área y fuera de cualquier área.
  **Esperado:** en cada caso la mesa **regresa** a donde estaba y aparece un mensaje que explica el motivo («…se encima con la mesa M-2», «…no cabe completa dentro del área…», «…debe quedar dentro de un área»).
- [ ] **A11 Mover un área con sus mesas.** En modo edición, arrastra un área a un espacio libre.
  **Esperado:** sus mesas se mueven con ella. Si la sueltas encima de otra área, regresa con sus mesas y aparece «No se puede mover «…» ahí: se encima con el área «…»».
- [ ] **A12 Cambiar el tamaño de un área.** En modo edición, arrastra la esquina inferior derecha de un área para agrandarla. Luego intenta achicarla hasta dejar fuera una mesa, y también hasta tocar otra área.
  **Esperado:** agrandar funciona; en los otros dos casos el área vuelve a su tamaño y aparece ««…» no puede quedar de ese tamaño: …».
- [ ] **A13 Descartar.** En modo edición, mueve algo y pulsa «Descartar».
  **Esperado:** pide confirmación («¿Descartar el cambio?»). «Seguir editando» conserva el borrador; «Descartar» devuelve el plano a lo guardado y sale del modo edición.
- [ ] **A14 Plano ya encimado (como el de antes).** Abre un piso que tenga mesas o áreas encimadas, creadas antes de este cambio.
  **Esperado:** en modo lectura, la barra avisa cuántos elementos están encimados. En modo edición se marcan en rojo (al pasar el cursor se ve el motivo), aparece «Acomodar automáticamente» y «Guardar cambios» está desactivado. Pulsa «Acomodar automáticamente»: las áreas encimadas se reubican con sus mesas y las mesas que no cabían pasan al hueco libre más cercano. Si algo no se puede resolver, el mensaje dice qué (p. ej. «agranda el área»). Revisa y guarda.
- [ ] **A15 Error al guardar.** En modo edición, mueve una mesa, pon Network en Offline y pulsa «Guardar cambios».
  **Esperado:** el mensaje indica cuántos cambios se guardaron y cuáles fallaron; el plano **sigue** en modo edición con los cambios pendientes. Vuelve a en línea y guarda de nuevo.
- [ ] **A16 Cambio de área rechazado por la API.** Prepara una reserva futura en la mesa X (ver H1 o I1). En modo edición, mueve la mesa X a **otra área** y guarda.
  **Esperado:** «Mesa X: La mesa tiene reservas futuras; no se puede cambiar su capacidad o área»; ese cambio queda pendiente y los demás se guardan.
- [ ] **A17 Aviso al salir con cambios.** En modo edición, mueve algo e intenta recargar o cerrar la pestaña.
  **Esperado:** el navegador pide confirmación para salir.
- [ ] **A18 [13] Confirmar antes de borrar.** Fuera del modo edición, pulsa la ✕ de una mesa, luego la de un área y luego la de un piso (la ✕ del piso aparece en el piso activo cuando hay más de uno).
  **Esperado:** en los tres casos se abre un diálogo que explica qué pasará. «Cancelar» o Escape no borran nada; el botón rojo sí.
- [ ] **A19 [13] Piso con mesas.** Intenta eliminar un piso que tenga mesas.
  **Esperado:** tras confirmar, aparece el mensaje de la API («El piso tiene mesas…») y el piso sigue ahí.
- [ ] **A20 [12] Doble clic en «Añadir mesa».** Con Slow 3G, haz doble clic rápido en «Añadir mesa».
  **Esperado:** se crea una sola mesa y el botón queda desactivado mientras se guarda.
- [ ] **A21 [12] Nombre de piso libre.** Crea «Piso 2» y «Piso 3», elimina «Piso 2» y pulsa «+ Piso».
  **Esperado:** se crea un piso sin error 409 y queda seleccionado.
- [ ] **A22 Mismo plano en todas las vistas.** Compara el plano del admin con el del cliente (`/restaurant/:id`) y con recepción (plano de mesas).
  **Esperado:** las tres vistas usan la misma proporción (4:3) y las mesas no se enciman en ninguna, también con la ventana más angosta (prueba el cliente a 1440, 1024 y 768 px de ancho).

## B. Admin · restaurante

- [ ] **B1 [5] Límite de mesas por restaurante.** En el restaurante A cambia «Límite de mesas» a 20 y guarda. Cambia al restaurante B.
  **Esperado:** el campo muestra el límite de B, no 20.
  Luego, en A escribe 30 **sin guardar**, cambia a B y pulsa «Guardar».
  **Esperado:** al recargar, A sigue en 20 y B conserva su propio valor.
- [ ] **B2 [1] Despublicar.** En un restaurante publicado, menú «⋯» → «Despublicar restaurante».
  **Esperado:** un diálogo explica que sale del catálogo y conserva sus reservas. Al confirmar, pasa a «Borrador» y aparece «Publicar restaurante». Tras recargar sigue abierto el mismo restaurante (la URL lleva `?restaurante=<id>`) y en borrador. En una ventana privada, el restaurante ya no aparece en el catálogo.
  Pulsa «Publicar restaurante»: **vuelve** a aparecer en el catálogo.
- [ ] **B3 [6] Botones de publicación.** En un restaurante publicado no existe «Publicar cambios». En uno en borrador, el menú «⋯» no ofrece «Despublicar».
- [ ] **B4 [11] Sin recargas repetidas.** Con Network filtrado por `restaurants`, cambia varias veces de restaurante en el selector.
  **Esperado:** no se disparan peticiones. Después añade una mesa: aparece **un solo** `GET /restaurants/<id>`.
- [ ] **B5 [11] Error de carga.** Detén el backend (o pon Offline) y recarga `/admin`.
  **Esperado:** primero «Cargando tus restaurantes…» y luego un mensaje de error con «Reintentar». Reactiva el backend y pulsa «Reintentar»: carga normal.
- [ ] **B6 [12] Doble clic al crear restaurante.** Con Slow 3G, llena el formulario de «Nuevo restaurante» y haz doble clic en «Registrar Restaurante».
  **Esperado:** el botón cambia a «Registrando…» y se crea un solo restaurante.

## C. Admin · horario y tipos de reserva

- [ ] **C1 [9] Activar un día cerrado.** En «Horario», desactiva el domingo, guarda y recarga. Vuelve a activar el domingo.
  **Esperado:** las horas se rellenan con las de otro día abierto (no `00:00`). Un cierre a medianoche se ve como «24:00 (medianoche)», no en blanco. «Guardar horario» muestra «Horario guardado».
- [ ] **C2 [9] Rango inválido.** Pon en un día un cierre anterior a la apertura.
  **Esperado:** la fila se marca en rojo con «El cierre debe ser posterior a la apertura». Al pulsar «Guardar horario», el mensaje nombra ese día y en Network no aparece ningún `PUT`.
- [ ] **C3 [10] Cambios como borrador.** En «Tipos de reserva», cambia dos interruptores.
  **Esperado:** aparece «Tienes cambios sin guardar» y en Network no hay `PUT` hasta pulsar «Guardar cambios». «Descartar» regresa al estado guardado.
- [ ] **C4 [10] Tarifa obligatoria.** Activa «Asignación automática con tarifa fija».
  **Esperado:** el campo de tarifa aparece **vacío**. «Guardar cambios» muestra un error que pide la tarifa. Escribe 150 y guarda; tras recargar sigue activa con 150.
- [ ] **C5 [10] Rechazo al guardar.** Con Offline, cambia algo y pulsa «Guardar cambios».
  **Esperado:** aparece el error y sigue «Tienes cambios sin guardar». Al recargar (ya en línea) se ve lo que realmente estaba guardado.
- [ ] **C6 [10] Error de carga.** Con Offline, abre la pestaña «Tipos de reserva».
  **Esperado:** un error con «Reintentar», no interruptores con valores inventados.
- [ ] **C7 [10] Al menos una modalidad.** Desactiva todas y pulsa «Guardar cambios».
  **Esperado:** «Debes mantener al menos una modalidad activa».

## D. Admin · equipo

- [ ] **D1 [12] Crear personal.** En «Equipo y Accesos», crea una cuenta de Recepcionista y otra de Mesero (contraseña de 8+ caracteres). Repite una con Slow 3G y doble clic en «Crear cuenta de personal».
  **Esperado:** el botón muestra «Creando cuenta…» y no se crean duplicados (un segundo intento con el mismo correo daría «Ya existe una cuenta con ese correo»).
- [ ] **D2 [11] Equipo del restaurante correcto.** Con la pestaña de equipo abierta, cambia a otro restaurante.
  **Esperado:** se ve «Cargando equipo…» y después el equipo de ese restaurante, nunca el del anterior.
- [ ] **D3 [11] Error de carga del equipo.** Con Offline, abre la pestaña de equipo.
  **Esperado:** un error con «Reintentar», no «No hay empleados registrados».

## E. Recepción

Entra como recepcionista por `/login/admin`, o como admin desde «⋯ → Abrir recepción».

- [ ] **E1 [16] Carga.** Con Slow 3G, abre la recepción.
  **Esperado:** «Cargando recepción…», no «Restaurante no disponible».
  Con el backend detenido y datos de la sesión (lo normal para el personal): la consola muestra el último plano conocido con el aviso fijo «La información puede no estar actualizada…» y «Reintentar», y la lista dice «No se pudieron cargar las reservas» (no «No hay reservas para hoy»). Sin datos previos (p. ej. como admin, un restaurante creado después de iniciar sesión): «No se pudo abrir la recepción», el motivo y «Reintentar»; para el admin también «Volver a administración».
- [ ] **E2 [14] Reservas del día.** Ten una reserva para hoy y otra para mañana.
  **Esperado:** se muestran solo las de hoy. Al elegir la fecha de mañana aparecen las de mañana, y «Hoy» regresa. La hora de cada reserva coincide con la hora local del restaurante.
- [ ] **E3 [15] Formulario de reserva presencial.** Pulsa «Reserva presencial».
  **Esperado:** «Duración» es una lista con 30 min, 1 h, 1 h 30 min, 2 h y 3 h. Las mesas aparecen agrupadas por piso. Con 7 personas, las mesas para menos de 7 aparecen desactivadas («capacidad insuficiente»), igual que las fuera de servicio. Se sugiere la mesa disponible más pequeña que alcance.
- [ ] **E4 [15] Crear reserva presencial.** Crea una con una mesa libre.
  **Esperado:** el diálogo se cierra, aparece «Reserva presencial creada con éxito» y la reserva sale en la lista de hoy.
- [ ] **E5 [15] Error dentro del diálogo.** Crea otra reserva presencial en la **misma** mesa del caso E4.
  **Esperado:** el mensaje «Mesa(s) ocupadas o reservadas en ese horario: …» aparece **dentro** del diálogo, que sigue abierto.
- [ ] **E6 [15] Doble clic.** Con Slow 3G, doble clic en «Crear reserva».
  **Esperado:** el botón muestra «Creando…» y se crea una sola reserva.

## F. Mesero

- [ ] **F1 [16] Carga.** Entra como mesero por `/login/admin` con Slow 3G.
  **Esperado:** «Cargando vista de mesero…» y después el plano. Con el backend detenido: el último plano conocido con el aviso fijo «La información puede no estar actualizada…», el motivo y «Reintentar».

## G. Sesión

- [ ] **G1 [17] Cerrar sesión borra los datos.** Como Cliente A, con al menos una reserva, cierra sesión.
  **Esperado:** en la portada, «Mis reservas» está vacío. En Local Storage, `sdreservas-state` tiene `"reservations":[]` y `"admin":{"restaurants":[],"employees":[]}`.
- [ ] **G2 [17] Cambiar de cuenta sin cerrar sesión.** Como Cliente A, ve a `/login` y entra como Cliente B.
  **Esperado:** «Mis reservas» muestra solo las de B.
- [ ] **G3 [17] Personal tras otra cuenta.** Como Cliente A, ve a `/login/admin` y entra como recepcionista (en horario).
  **Esperado:** se abre la recepción normalmente, sin «El restaurante está fuera de horario».
- [ ] **G5 Recargar actualiza «Mis reservas».** Como cliente, crea una reserva desde otro dispositivo (o la API) y recarga la página.
  **Esperado:** la nueva reserva aparece sin volver a iniciar sesión.
- [ ] **G6 Un corte de red no cierra la sesión.** Con la sesión iniciada, detén el backend y recarga la página; vuelve a levantarlo.
  **Esperado:** la sesión sigue abierta. Solo un token inválido o vencido (401) la cierra.
- [ ] **G4 [17] Restos de versiones anteriores.** Con la sesión cerrada, edita en Local Storage `sdreservas-state` y agrega una reserva cualquiera en `reservations`. Recarga.
  **Esperado:** la reserva no aparece en «Mis reservas» ni bloquea mesas. (Se borra de Local Storage en cuanto la app vuelve a guardar, por ejemplo al iniciar sesión.)

## H. Reserva del cliente

- [ ] **H1 [18] Horas según la duración.** En un restaurante que cierra a las 22:00, con duración de 2 h, abre el selector de hora.
  **Esperado:** la última opción es 8:00 p.m. Con duración de 30 min, la última es 9:30 p.m.
- [ ] **H2 [18] Ajuste automático.** Elige 9:30 p.m. con 30 min y después cambia la duración a 2 h.
  **Esperado:** la hora pasa sola a 8:00 p.m. En Network, la siguiente consulta de disponibilidad lleva `time=20:00`.
- [ ] **H3 [18] Sin horarios.** Elige un día cerrado y, si es tarde, el día de hoy.
  **Esperado:** «El restaurante no recibe reservaciones este día» o «Ya no quedan horarios para hoy. Elige otra fecha.». En ambos casos no se puede confirmar.
- [ ] **H4 [19] Dispositivo en otra zona horaria.** En el Mac: Ajustes del Sistema → General → Fecha y hora; desactiva el ajuste automático de zona y elige, por ejemplo, Madrid. Recarga la página de un restaurante de `America/Mexico_City`.
  **Esperado:** «Hoy de X a Y», la fecha mínima y las horas ofrecidas siguen la hora de Ciudad de México. Crea una reserva a las 8:00 p.m.: en «Mis reservas» aparece a las 8:00 p.m. (no a la hora de Madrid).
  **Al terminar, restablece la zona horaria del Mac.**
- [ ] **H5 [19] Acceso del personal en otra zona.** Con el Mac todavía en otra zona, entra como recepcionista a una hora en la que el restaurante esté abierto según la hora de Ciudad de México.
  **Esperado:** entra a la recepción. Si la sesión se inició antes de esta versión, cierra sesión y vuelve a entrar.

## I. Cancelación de reservas

- [ ] **I1 [20] Error de la API dentro del diálogo.** Como cliente, crea una reserva para dentro de unos minutos y deja abierta la pestaña «Mis Reservas» **sin recargar**. Cuando llegue la hora, en recepción (otra ventana) haz check-in de esa reserva. En la ventana del cliente pulsa «Cancelar Reserva» → «Sí, Cancelar».
  **Esperado:** el error («No se puede cancelar una reserva en estado CHECKED_IN») aparece **dentro** del diálogo, «Sí, Cancelar» queda desactivado y el otro botón dice «Cerrar» (reintentar no serviría). La lista se actualiza sola con el estado real de la reserva. Al cerrar el diálogo, el error desaparece y no queda ningún aviso fijo en pantalla.
  *Alternativa más rápida:* abre «Mis Reservas» en dos pestañas, cancela la reserva en la primera y luego intenta cancelarla en la segunda sin recargar (error «…en estado CANCELLED»).
- [ ] **I2 [20] Error de red y reintento.** Con una reserva cancelable, pon Offline y confirma la cancelación.
  **Esperado:** error dentro del diálogo y el botón dice «Reintentar». Vuelve a en línea, pulsa «Reintentar» y la reserva queda cancelada.
- [ ] **I3 [20] Escape.** Abre el diálogo de cancelación y pulsa Escape.
  **Esperado:** se cierra sin cancelar y sin dejar avisos en pantalla.

---

## Notas

- Las reglas de tiempo de la API afectan a algunos casos: el check-in solo se acepta desde la hora de inicio y el no-show, 15 minutos después.
- **La ventana de 2 horas para que el cliente cancele está desactivada en el backend actual** (`lifecycle.routes.ts`: «Temporalmente no se aplica una ventana mínima de cancelación»), aunque `docs/API.md` la describe. Por eso hoy no se puede probar el bloqueo de «Sí, Cancelar» por `CANCELLATION_WINDOW_CLOSED`; el frontend ya lo maneja para cuando se reactive.
- Sin la rama `fix/zona-horaria-en-reservas` en el backend, todo funciona salvo H4: «Mis reservas» mostraría la hora del navegador.
