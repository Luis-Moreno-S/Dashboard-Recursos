# Dashboard Oncología - Angular + Node + SQL Server

## Estructura

- `frontend`: aplicación Angular que renderiza el dashboard.
- `backend`: API Express que ejecuta la consulta en SQL Server.

## Configuración de conexión SQL Server

1. Edita `backend/.env` con tus valores reales:
   - `DB_SERVER`
   - `DB_DATABASE`
   - `DB_USER`
   - `DB_PASSWORD`
   - `DB_ENCRYPT`
   - `DB_TRUST_CERT`
2. La consulta usada por el reporte está en `backend/src/sql/recursos.sql`.

## Ejecución

Desde la raíz del proyecto:

```bash
npm run dev
```

Esto levanta:

- Backend en `http://localhost:3001`
- Frontend en `http://localhost:4200`

## Endpoints

- `GET /api/health`
- `GET /api/dashboard/recursos`

## Comportamiento del reporte

- Sin filtros ni parámetros.
- Actualización automática cada 15 segundos en frontend.
- Indicadores, tarjetas, gráficos y tabla alimentados desde la consulta SQL.
