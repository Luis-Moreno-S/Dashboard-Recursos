import fs from 'node:fs/promises';
import path from 'node:path';
import sql from 'mssql';
import type { DashboardResponse, ResourceCard, ResourceRow } from './types/dashboard';

const statusOrder = ['Atención', 'Esperando', 'Completado', 'Cancelado'];

function toPercent(value: number): number {
  return Number.isFinite(value) ? Math.round(value * 100) / 100 : 0;
}

function groupCount<T>(items: T[], keySelector: (item: T) => string): Map<string, number> {
  const grouped = new Map<string, number>();
  for (const item of items) {
    const key = keySelector(item) || 'N/D';
    grouped.set(key, (grouped.get(key) ?? 0) + 1);
  }
  return grouped;
}

function toNum(value: unknown, fallback = 0): number {
  if (value == null || value === '') return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export async function buildDashboard(pool: sql.ConnectionPool): Promise<DashboardResponse> {
  const queryPath = path.resolve(process.cwd(), 'src', 'sql', 'recursos.sql');
  const query = await fs.readFile(queryPath, 'utf-8');
  const result = await pool.request().query<ResourceRow>(query);
  const rows = result.recordset ?? [];

  const resourceRows: ResourceCard[] = rows.map((row) => {
    const max = row.MaxLockDuration || 0;
    const atenc = toNum(row.Atención);
    const uso = max > 0 ? (atenc / max) * 100 : 0;
    return {
      ticket: row.Ticket,
      paciente: row.Names,
      horaCita: row.AppointmentTime,
      tipoCliente: row.CustomerLevelName,
      unidad: row.UnitName,
      recurso: row.ResourceName,
      especialidad: row.ResourceTypeName,
      duracionMax: max,
      estado: row.Status,
      asignado: toNum(row.Asignado),
      atencion: atenc,
      usoRecurso: toPercent(uso)
    };
  });

  const pacientesHoy = resourceRows.length;
  const enAtencion = resourceRows.filter((r) => r.estado === 'Atención').length;
  const esperando = resourceRows.filter((r) => r.estado === 'Esperando').length;
  const consultoriosActivos = new Set(
    resourceRows.filter((r) => r.estado === 'Atención').map((r) => r.recurso)
  ).size;

  const tipoMap = groupCount(resourceRows, (row) => row.tipoCliente);
  const estadoMap = groupCount(resourceRows, (row) => row.estado);

  const tipoCliente = {
    labels: Array.from(tipoMap.keys()),
    values: Array.from(tipoMap.values())
  };

  const minutos = {
    labels: resourceRows.map((row) => row.paciente),
    asignado: resourceRows.map((row) => row.asignado),
    atencion: resourceRows.map((row) => row.atencion)
  };

  const orderedEstados = statusOrder.filter((status) => estadoMap.has(status));
  const remainder = Array.from(estadoMap.keys()).filter((key) => !orderedEstados.includes(key));
  const estadoLabels = [...orderedEstados, ...remainder];
  const estado = {
    labels: estadoLabels,
    values: estadoLabels.map((label) => estadoMap.get(label) ?? 0)
  };

  return {
    generatedAt: new Date().toISOString(),
    summary: {
      pacientesHoy,
      enAtencion,
      esperando,
      consultoriosActivos
    },
    charts: {
      tipoCliente,
      minutos,
      estado
    },
    rows: resourceRows
  };
}
