<div align="center">

# NAVAJA

**El programa del barbero que atiende.**
Agenda, clientes, servicios y caja en una sola pantalla.

`Express 5` · `PostgreSQL` · `Tailwind CSS 4` · `Three.js` · `Node ≥ 18`

</div>

---

## Qué es

NAVAJA es una aplicación web para el barbero que atiende a sus clientes: la usa él mismo, desde el celular o la compu, entre corte y corte. Tiene dos caras:

| Página | Ruta | Para quién | Qué hace |
|---|---|---|---|
| **Landing** | `/` | Barberos que quieren probarlo | Presenta el producto con escenas 3D, una agenda interactiva de ejemplo y la carta de servicios **leída en vivo** de la base de datos. |
| **Ingreso** | `/ingresar.html` | El barbero | Inicio de sesión. La primera vez pide crear la cuenta. |
| **Panel** | `/panel.html` | El barbero | Agenda, clientes, caja, servicios y ajustes sobre la API real. Exige sesión. |

> **Estado:** MVP para un barbero. Funcionan el login, la agenda con cobro, las fichas de clientes,
> la caja diaria, el catálogo de servicios y los ajustes (jornada y contraseña).

---

## Arranque rápido

```powershell
npm install        # dependencias (incluye Three.js, servido localmente)
npm run db:setup   # crea usuario, base y tablas con datos de ejemplo
npm run build      # compila Tailwind → public/css/estilos.css
npm run dev        # http://localhost:3000
```

| Script | Para qué sirve |
|---|---|
| `npm run dev` | Servidor que se reinicia solo al editar `src/` |
| `npm start` | Servidor en modo producción |
| `npm run css` | Tailwind en modo observación mientras diseñás |
| `npm run build` | CSS minificado |
| `npm run db:setup` | Busca `psql.exe`, pide la clave de `postgres` y carga `db/schema.sql`. Se puede repetir sin duplicar datos. |

Si tu PostgreSQL usa otro puerto o credenciales, copiá `.env.example` a `.env` y editalo.

> **Sin base de datos la página sigue funcionando.** La landing muestra una carta de ejemplo con la etiqueta *Ejemplo*,
> y el panel explica qué revisar y ofrece un botón **Reintentar**.

---

## Diseño

### Concepto: una barbería de noche

La referencia visual es un hero de producto con un objeto 3D protagonista, un titular gigante y tarjetas flotantes.
Lo llevamos al mundo de la barbería: el objeto es un **sillón de barbero**, la lámpara es un **poste de barbería**
y la luz cálida de fondo es **brasa**, la misma que recorta el cromo y el cuero.

| Token | Valor | Uso |
|---|---|---|
| `void` / `night` / `card` | `#07080a` · `#0c0e11` · `#12151a` | Superficies oscuras, de la más profunda a la más elevada |
| `bone` | `#efe9df` | Sección clara de la agenda (“toalla caliente”), corta el ritmo oscuro |
| `ember` | `#ff6a1f` | Único acento: botones principales, luces del 3D, datos destacados |
| `pole-blue` · `pole-red` | `#3d7bff` · `#e5383b` | Poste de barbería y estados del sistema (error, hora actual) |
| `ok` | `#3ddc97` | Conexión activa, turnos atendidos |

**Tipografía:** *Big Shoulders Display* (titulares condensados con degradado cromado), *Geist* (interfaz) y
*Geist Mono* (etiquetas, horas y precios). Todos los tokens viven en `public/css/input.css` (`@theme` + `@utility`).

### Cada sección tiene su propio lenguaje

| # | Sección | Recurso de UX/UI |
|---|---|---|
| 1 | **Hero** | Sillón 3D sobre rocas iluminadas, titular cromado, tarjetas de vidrio unidas por líneas, botón circular sobre el modelo y estado **real** del backend (`/api/salud`). |
| 2 | **Marquesina** | Funciones del producto en movimiento continuo, como separador. |
| 3 | **Relato 3D** | Sección fija de 340 vh con **un modelo por paso** que se releva con el scroll: un reloj cuyas agujas avanzan mientras se encienden los turnos (agenda), unas tijeras que se abren y cierran (atender) y una registradora cuyo cajón sale mientras el visor cuenta lo facturado (caja). |
| 4 | **Agenda** | Sección clara con una demo funcional en línea de tiempo horizontal (la silla del barbero). Cuatro indicadores que filtran la grilla (ocupación, **huecos libres y plata por ganar**, por confirmar, próximo turno), pasado sombreado, línea de «ahora» y un detalle con acciones reales de la demo: confirmar, marcar atendido, cancelar o **agendar en un hueco**. Todo se recalcula en vivo. Código en `public/js/agenda.js`. |
| 5 | **Catálogo** | Pizarra de precios con líneas punteadas y barra de duración, alimentada por `GET /api/servicios`, con indicador *En vivo* / *Ejemplo*. |
| 6 | **Caja** | Bento con contadores animados, gráfico de ingresos que se dibuja solo, barras por medio de pago y anillo de asistencia. |
| 7 | **Puesta en marcha** | Tres pasos con numerales en contorno que se encienden al pasar el cursor. |
| 8 | **Preguntas** | Acordeón nativo (`<details>`), accesible sin JavaScript. |
| 9 | **Cierre** | Poste de barbería con resplandor y llamada final al panel. |

### Escenas 3D

Los modelos se construyen **por código** con primitivas de Three.js (sin archivos `.glb`), así que pesan unos pocos KB:

- `public/js/3d/silla.js`: sillón con base cromada, columna hidráulica, cuero con barniz, costuras de luz, apoyapiés y palanca. Sigue al cursor, gira con el scroll y sube desde las rocas al cargar.
- `public/js/3d/relato.js`: reloj de pared, tijeras de barbero y caja registradora antigua. Cada paso del relato tiene su modelo: el que sale se va hacia arriba girando y el siguiente sube desde abajo. Polvo cálido flotando en la luz.
- `public/js/3d/comun.js`: renderer transparente, reflejos de estudio, redimensionado y un bucle que **solo dibuja cuando el lienzo está en pantalla**.

Una **pantalla de carga** sin texto (ícono latiendo y una línea con barrido naranja) tapa la página hasta que el sillón dibuja
su primer cuadro y las fuentes están listas, con 12 s como tope. Sus estilos están en línea en el `<head>` y Google Fonts
carga sin bloquear el render, así que aparece al instante.

Three.js se instala con npm y Express lo sirve en `/vendor/three` (*import map* en `index.html`): no depende de un CDN.

### Accesibilidad y rendimiento

- `prefers-reduced-motion`: se desactivan las animaciones, el giro automático y el polvo; el scroll sigue funcionando.
- Si WebGL no está disponible, se muestra una silueta de respaldo.
- Enlace para saltar al contenido, foco visible en color brasa, objetivos táctiles de 44 px como mínimo en el panel.
- Formularios del panel con `<dialog>` nativo, validación con los mismos criterios que el servidor y avisos en `aria-live`.
- Atajo de teclado en Servicios: <kbd>N</kbd> abre un servicio nuevo.

---

## Panel (MVP)

Lo usa **una sola persona: el barbero que atiende a sus clientes**. No hay roles, equipo ni comisiones.

| Módulo | Qué hace |
|---|---|
| **Agenda** | Tu día de arriba hacia abajo. Tocás un hueco libre y se abre el turno con esa hora cargada. No deja encimar turnos ni salirse de tu jornada. Desde el detalle se confirma, se reprograma, se cancela, se avisa por WhatsApp (`wa.me`) y **se cobra**. |
| **Cobro** | Cobrar = marcar atendido + registrar pago (efectivo, transferencia o tarjeta) en un solo paso. El monto se puede ajustar (propina, descuento) y el cobro se puede anular. |
| **Clientes** | Se crean solos al agendar (si el teléfono ya existe, se reutiliza la ficha). Búsqueda por nombre o teléfono, notas, visitas, cancelaciones e historial. |
| **Caja** | Total del día, cuánto tiene que haber en efectivo, ticket promedio, por medio de pago y lo que falta cobrar. |
| **Servicios** | Catálogo con duración y precio. Cada turno guarda la duración y el precio del momento en que se agendó. |
| **Ajustes** | Tu nombre, tu jornada (de qué hora a qué hora atendés) y cambio de contraseña. |

### Acceso

- **Primera vez:** `/ingresar.html` detecta que no hay cuenta y pide crearla. Después ya no se pueden crear más.
- Sin dependencias nuevas: la contraseña se guarda con `scrypt` (módulo `crypto` de Node) y una sal aleatoria. La sesión es un token aleatorio en una cookie `HttpOnly` + `SameSite=Lax` (con `Secure` detrás de HTTPS); en la base solo se guarda su hash.
- Sesiones de 7 días. Cambiar la contraseña cierra las otras sesiones. Tras 5 intentos fallidos desde una IP se bloquea el ingreso 15 minutos.

---

## API

Todas las rutas, salvo `/api/salud`, `/api/auth/estado`, `/api/auth/configurar`, `/api/auth/ingresar` y la lectura de `/api/servicios`, piden sesión.

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/api/salud` | Estado de Express y de PostgreSQL |
| `GET` | `/api/auth/estado` | Si ya hay cuenta creada y quién está logueado |
| `POST` | `/api/auth/configurar` | Crea la cuenta (solo si no hay ninguna) |
| `POST` | `/api/auth/ingresar` | Login (`email`, `clave`) |
| `POST` | `/api/auth/salir` | Cierra la sesión |
| `GET` | `/api/auth/yo` | Tu cuenta y tu jornada |
| `PUT` | `/api/auth/perfil` | Nombre y jornada (`nombre`, `horaEntrada`, `horaSalida`) |
| `PUT` | `/api/auth/clave` | Cambiar contraseña (`actual`, `nueva`) |
| `GET` | `/api/servicios` · `/:id` | Servicios activos (público) |
| `POST` · `PUT` · `DELETE` | `/api/servicios[/:id]` | Crear, editar, baja lógica |
| `GET` | `/api/clientes?q=` | Buscar por nombre o teléfono |
| `GET` | `/api/clientes/:id` | Ficha con historial |
| `POST` · `PUT` | `/api/clientes[/:id]` | Crear / editar ficha |
| `GET` | `/api/citas?fecha=YYYY-MM-DD` | Turnos del día |
| `POST` | `/api/citas` | Agendar (`servicioId`, `fecha`, `hora`, `clienteId` o `cliente: {nombre, telefono}`) |
| `PUT` | `/api/citas/:id` | Reprogramar |
| `PATCH` | `/api/citas/:id/estado` | `pendiente`, `confirmada` o `cancelada` |
| `POST` | `/api/citas/:id/cobro` | Cobrar (`metodo`, `monto` opcional): marca atendido |
| `DELETE` | `/api/citas/:id/cobro` | Anular cobro |
| `GET` | `/api/caja?fecha=YYYY-MM-DD` | Cierre del día |

Errores: `400` validación, `401` sin sesión, `404` no existe, `409` duplicado, turno encimado o fuera de la jornada, `429` demasiados intentos de login y `503` si la base no responde.
En `peticiones.http` están las rutas listas para REST Client (guarda la cookie de sesión sola).

---

## Estructura

```
gestion-barberia/
├─ db/
│  ├─ schema.sql            # tablas + servicios de ejemplo (repetible)
│  └─ setup.ps1            # instalación de la base en Windows
├─ src/
│  ├─ db.js                # pool de pg
│  ├─ auth.js              # login, sesión, jornada y clave (crypto de Node)
│  ├─ util.js              # transacciones, fechas, errores HTTP
│  ├─ server.js            # arranque, estáticos y montaje de rutas
│  └─ rutas/               # servicios, clientes, citas, caja
└─ public/
   ├─ index.html           # landing
   ├─ ingresar.html        # login y primera configuración
   ├─ panel.html           # panel de gestión
   ├─ css/input.css        # sistema de diseño (Tailwind v4)
   └─ js/
      ├─ app.js            # landing: catálogo, contadores, relato
      ├─ agenda.js         # demo interactiva de la agenda (landing)
      ├─ ingresar.js       # pantalla de ingreso
      ├─ panel/            # un módulo por sección del panel
      └─ 3d/               # escenas Three.js
```

## Deploy (Neon + Render)

1. **Base en Neon** (neon.tech): crear un proyecto y copiar la *connection string* (`postgresql://…?sslmode=require`).
2. **App en Render** (render.com): *New → Web Service* desde este repositorio de GitHub.
   - Build command: `npm install && npm run build && npm run db:migrar`
   - Start command: `npm start`
   - Variables de entorno: `DATABASE_URL` (la de Neon) y `TRUST_PROXY=1`.
3. Abrir `https://<tu-app>.onrender.com/panel.html` y crear la cuenta.

`npm run db:migrar` aplica `db/schema.sql` con la conexión configurada (no necesita `psql`) y se puede repetir en cada deploy sin perder datos.

## Compartir la demo

```powershell
npx --yes localtunnel --port 3000
```

Genera una URL pública temporal hacia tu `localhost:3000`. La primera visita pide confirmar tu IP pública.

## Próximos pasos

- [ ] Reserva online para que el cliente agende solo
- [ ] Recordatorios automáticos por WhatsApp
- [ ] Horarios distintos por día de la semana y días libres
- [ ] Código de país por defecto para que el mismo teléfono no genere dos fichas
- [ ] Reportes por rango de fechas y exportación
