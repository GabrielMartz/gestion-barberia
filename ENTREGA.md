# Entrega · Gestión de barbería

Software de gestión para barberías: backend Express + PostgreSQL, landing con escenas 3D (Three.js) y panel de gestión.
MVP para el barbero que atiende: login, agenda con cobro, clientes, caja diaria, servicios y ajustes.

## 1. Requisitos

- Node.js 18 o superior
- PostgreSQL instalado y en ejecución

## 2. Instalación y base de datos (una sola vez)

```powershell
npm install
npm run db:setup
npm run build
```

`db:setup` pide la contraseña de `postgres`, busca `psql.exe` automáticamente,
crea el usuario `barberia_user`, la base `gestion_barberia` y carga el schema
con datos de ejemplo. Si se ejecuta de nuevo, no duplica registros.

> Si PostgreSQL está en otro puerto o las credenciales son distintas, editar `.env`.
> Si no encuentra `psql.exe`, el script pide la ruta completa.

## 3. Ejecutar el proyecto

```powershell
npm run dev
```

Abrir <http://localhost:3000>.

> El archivo `.env` incluido trae la configuración local. Si la base de datos
> tiene otras credenciales, copiar `.env.example` como `.env` y editarlo.

## 4. Comprobación

| Comprobación | Resultado esperado |
|---|---|
| `http://localhost:3000` | Landing de NAVAJA con escenas 3D y la carta de 4 servicios (indicador *En vivo*) |
| `http://localhost:3000/panel.html` | Sin sesión redirige a `/ingresar.html`. La primera vez pide crear la cuenta del barbero |
| Panel → Agenda | Tocar un hueco, agendar un turno, abrirlo y **cobrarlo**: aparece en Caja |
| `http://localhost:3000/api/salud` | `"baseDeDatos": "conectada"` |
| `http://localhost:3000/api/servicios` | Listado de servicios desde PostgreSQL |

También está `peticiones.http` con las rutas listas para Postman, Thunder Client o REST Client.

## 5. Demostración en vivo

Mientras el servidor y el túnel estén abiertos, la URL pública es:

**https://short-bags-hear.loca.lt**

El túnel se levanta con:

```powershell
npx --yes localtunnel --port 3000
```

Es temporal: cambia en cada ejecución y deja de funcionar al cerrar la terminal.
La primera visita muestra una página de confirmación de localtunnel.

## 6. Evidencia sugerida

Adjuntar capturas de:

1. Terminal con el mensaje "Barbería · Backend iniciado".
2. Navegador en `http://localhost:3000` mostrando la página.
3. Respuesta de `http://localhost:3000/api/salud`.

## Notas

- Los datos de contacto de la página (teléfono, WhatsApp y dirección) son de
  ejemplo y están marcados en `public/index.html`.
- El ZIP no incluye `node_modules`; se instalan con `npm install`.
