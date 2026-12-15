# EcoFridge

App para controlar los alimentos de la nevera: escaneas productos por código de barras (o un ticket de compra), llevas el inventario con fechas de caducidad, registras lo que consumes y lo que tiras, y recibes recetas e informes para desperdiciar menos. Cada persona tiene su propia cuenta y su propia nevera.

## Qué incluye

- **Inicio**: resumen y avisos de productos que caducan pronto.
- **Escanear**: lector de códigos de barras (BarcodeDetector del navegador, con lectura por IA de una foto como alternativa) y lectura de tickets. Los datos del producto vienen de [Open Food Facts](https://world.openfoodfacts.org/).
- **Inventario**, **Consumidos** y **Desperdicio**: altas, bajas y registro de cada producto.
- **Recetas**: sugerencias con lo que tienes en la nevera.
- **Informes**: estadísticas y exportación en PDF.

## Tecnología

- Next.js 16 (App Router) + React 19 + TypeScript
- Tailwind CSS 4 + componentes shadcn/ui
- Prisma 6 sobre SQLite / [Turso](https://turso.tech/) (adaptador libSQL), con migraciones
- NextAuth (email y contraseña)
- Claude (`@anthropic-ai/sdk`) para recetas, tickets y lectura de códigos por foto
- Capacitor 8 para la app Android / iOS

## Cuentas de usuario

- Registro y login con email y contraseña (NextAuth, sesión en cookie durante 90 días).
- El inventario, los consumos, el desperdicio y los informes son de cada usuario. Ninguna ruta de la API
  devuelve ni modifica datos de otro usuario.
- El catálogo de productos (Open Food Facts) y la caché de recetas son compartidos.
- **Datos anteriores**: lo que hubiera en la base de datos antes de las cuentas se asigna automáticamente
  a la **primera cuenta que se registre**. Regístrate tú primero.
- La app Android (Capacitor) carga la web desplegada, así que el login funciona igual allí.

## Variables de entorno

Copia `.env.example` a `.env` y rellénalo. En Vercel, ponlas en *Settings → Environment Variables*:

| Variable | Para qué |
|---|---|
| `TURSO_DATABASE_URL` | URL `libsql://…` de tu base de Turso. **Obligatoria en Vercel.** |
| `TURSO_AUTH_TOKEN` | Token de Turso. **Obligatorio en Vercel.** |
| `NEXTAUTH_SECRET` | Secreto para firmar las sesiones (`openssl rand -base64 32`). **Obligatorio.** |
| `NEXTAUTH_URL` | URL pública de la app, p. ej. `https://eco-fridge-rlu1.vercel.app` |
| `DATABASE_URL` | Solo desarrollo local sin Turso (por defecto `file:./dev.db`). |
| `ANTHROPIC_API_KEY` | Clave de Claude para recetas, tickets y lectura de códigos por foto. |
| `ANTHROPIC_MODEL` | Opcional, por defecto `claude-opus-5-5`. |
| `DEBUG_TOKEN` | Opcional. Activa el diagnóstico `/api/debug` (ver abajo). |

Sin las variables de Turso, la app **ya no guarda en /tmp**: el build en Vercel falla con un mensaje
claro y la API responde con error, para que nunca se pierdan datos sin darte cuenta.

## Diagnóstico `/api/debug`

Dice si las variables están puestas y si la base de datos responde. Está cerrado por defecto: responde **404** salvo que `DEBUG_TOKEN` esté definido en el servidor y la petición lleve ese token.

```bash
curl -H "Authorization: Bearer TU_DEBUG_TOKEN" https://eco-fridge-rlu1.vercel.app/api/debug
```

Nunca devuelve URLs, credenciales ni datos de usuarios.

## Base de datos y migraciones

El esquema está en `prisma/schema.prisma` y los cambios en `prisma/migrations/`.

- `npm run build` aplica las migraciones pendientes antes de compilar (`scripts/migrate.mjs`), así que
  **cada despliegue en Vercel actualiza Turso solo**.
- Para aplicarlas a mano: `npm run db:migrate:deploy` (con las variables de Turso cargadas).
- Una base de Turso creada por la versión anterior de la app se detecta y se actualiza sin perder datos.
- En Turso el registro de migraciones está en la tabla `_ecofridge_migrations`.

Para cambiar el esquema en el futuro:

1. Edita `prisma/schema.prisma`.
2. En local (sin variables de Turso): `npm run db:migrate:dev -- --name descripcion_del_cambio`.
   Crea la carpeta de la migración y la aplica a `prisma/dev.db`.
3. Despliega: el build la aplica a Turso.

> Evita en SQLite cambios que obliguen a recrear tablas con datos (renombrar o quitar columnas, añadir
> columnas obligatorias sin valor por defecto). Revisa el `migration.sql` generado antes de desplegar.

## Desarrollo local

```bash
npm install
cp .env.example .env      # deja vacías las de Turso para usar SQLite local
npm run db:migrate:deploy # crea prisma/dev.db
npm run dev
```

## Despliegue en Vercel (pasos)

1. Crea la base en Turso (`turso db create ecofridge`) y saca URL y token
   (`turso db show ecofridge --url`, `turso db tokens create ecofridge`). Si ya tenías una, usa la misma.
2. Pon `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL` y `ANTHROPIC_API_KEY` en Vercel.
3. Despliega. En el log del build verás `[migrate] ✅ …`.
4. Abre la app y **crea tu cuenta la primera** para quedarte con los datos que ya había.

## Scripts

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Servidor de desarrollo en el puerto 3000. |
| `npm run build` | Aplica migraciones y compila (modo `standalone`). Falla si hay errores de TypeScript. |
| `npm run start` | Arranca la compilación de producción (usa [Bun](https://bun.sh/)). Con Node: `node .next/standalone/server.js`. |
| `npm run lint` | ESLint. |
| `npm run db:migrate:deploy` | Aplica las migraciones pendientes. |
| `npm run db:migrate:dev` | Crea una migración nueva en local. |
| `npm run mobile:sync` | Sincroniza el proyecto nativo de Capacitor. |
| `npm run mobile:android` / `mobile:ios` | Abre Android Studio / Xcode. |

## App móvil (Capacitor)

La app nativa es un contenedor que carga la web desplegada: la URL está en `server.url` de `capacitor.config.ts`. Si cambias de dominio, actualízala ahí y en `NEXTAUTH_URL`.

```bash
npx cap add android      # solo la primera vez
npm run mobile:sync
npm run mobile:android   # abre Android Studio para compilar
```

Los iconos y splash ya generados están en `mobile-resources/`. Para regenerarlos: coloca `assets/icon.png` (1024×1024) y `assets/splash.png` (2732×2732) y ejecuta `npx @capacitor/assets generate`.

## Limitaciones conocidas

- No hay tests automáticos.
