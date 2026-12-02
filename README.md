# RIDS CRM (RIDS.CL): frontend

Aplicación web (SPA) del CRM interno de Asesorías RIDS. Consume la API REST del backend (`rids-intranet-backend`) y recibe eventos en tiempo real por Socket.IO.

## Stack

| Tecnología                                         | Uso                                |
| -------------------------------------------------- | ---------------------------------- |
| React **19** + TypeScript                          | Base de la SPA                     |
| Vite **7**                                         | Servidor de desarrollo y build     |
| Ant Design **5**                                   | Componentes de UI principales      |
| Tailwind CSS **4**                                 | Estilos utilitarios                |
| React Router **7**                                 | Rutas y rutas protegidas           |
| Axios (`src/api/api.ts`)                           | Cliente HTTP con el JWT            |
| Socket.IO client                                   | Notificaciones en tiempo real      |
| MSAL (`@azure/msal-*`)                             | Inicio de sesión con Microsoft     |
| heroicons v2, lucide-react                         | Íconos (finanzas usa lucide-react) |
| Chart.js / Recharts, FullCalendar, Leaflet, Tiptap | Gráficos, agenda, mapas y editor   |
| docx, jspdf, pdf-lib, xlsx                         | Exportación de Word, PDF y Excel   |

## Preparar el entorno

Requiere Node.js 20 (mínimo 18.18).

```powershell
npm install
copy .env.example .env    # y completa los valores
npm run dev               # http://localhost:5173
```

El backend debe estar corriendo (por defecto en `http://localhost:4000`).

## Scripts de npm

| Comando            | Qué hace                                                           |
| ------------------ | ------------------------------------------------------------------ |
| `npm run dev`      | Servidor de desarrollo de Vite.                                    |
| `npm run check`    | Revisión de tipos (`tsc -b`).                                      |
| `npm run build`    | Build de producción (`vite build`) → `dist/`. **No revisa tipos.** |
| `npm run build:ci` | `check` + `build`.                                                 |
| `npm run lint`     | ESLint.                                                            |
| `npm run preview`  | Sirve `dist/` en local.                                            |

Antes de hacer push, corre `npm run check` y revisa que no aparezcan errores nuevos.

## Variables de entorno

Las variables `VITE_*` **se incrustan en el JavaScript que descarga el navegador**: nunca pongas secretos en ellas.

| Variable                                                            | Uso                                                                                          |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `VITE_API_URL`                                                      | URL base de la API (ej. `http://localhost:4000/api`). Socket.IO usa la misma URL sin `/api`. |
| `VITE_SOCKET_PATH`                                                  | Ruta de Socket.IO (por defecto `/socket.io`).                                                |
| `VITE_MICROSOFT_CLIENT_ID`                                          | Client ID de la app de Microsoft (MSAL).                                                     |
| `VITE_SP_SITE_HOSTNAME`, `VITE_SP_SITE_PATH`, `VITE_SP_FOLDER_PATH` | Sitio y carpeta de SharePoint.                                                               |

- `.env`: desarrollo local (no se sube al repositorio).
- `.env.production`: valores del build de producción (solo URLs públicas).
- Plantilla: `.env.example`.

## Estructura

```
src/
├── main.tsx, App.tsx      # Arranque y router (rutas protegidas por rol)
├── host/                  # Una página por módulo (Equipos, Empresas, Ticketera, Finanzas, Funnel, Ley PD…)
├── components/            # Componentes por módulo (modals-equipos, modals-facturasBaseapi, modals-leypd…)
│   └── modals-facturasBaseapi/finanzas/   # Finanzas: CxC, cobranza, banco, clientes
├── api/api.ts             # Instancia de axios (JWT, 401 → /login)
├── service/http.ts        # Alias de api
├── auth/                  # MSAL / Microsoft
├── lib/                   # socket.ts, graph.ts, caché local
├── config/, context/, layouts/, types/, utils/
```

## Roles

`ADMIN`, `ADMINISTRACION`, `TECNICO`, `VENTAS` y `CLIENTE`. El frontend lee el rol del JWT solo para mostrar u ocultar opciones; **los permisos reales los valida el backend**. El `CLIENTE` ve solo su empresa (o las de su grupo, con el selector de empresa).

## Convenciones

- Archivos con **CRLF**, UTF-8.
- Patrón por módulo (mantener el del módulo que se edita):
  - Ley PD: `api` + `message` estático + `Modal.useModal()`.
  - Ficha de empresa: `http` + `message` estático (`App.useApp()` no funciona ahí).
  - Mercado Público, taller y funnel: `App.useApp()`.
  - Finanzas: Tailwind + lucide-react + `api`.
  - Dashboard de agentes y Equipos: antd + heroicons + Tailwind.
- Modales y popovers dentro de otro modal: usar portal a `body` y un `zIndex` mayor (ver `AvisoContactosCliente.tsx`).
- Entregables de trabajo en `Claude outputs/` (excluido del repositorio).

## Despliegue

`npm run build` genera `dist/` con las variables de `.env.production`. _(Completar: dónde se publica el frontend y cómo se despliega.)_
