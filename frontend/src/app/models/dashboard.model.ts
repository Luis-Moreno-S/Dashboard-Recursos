export interface SummaryMetrics {
  pacientesHoy: number;
  enAtencion: number;
  esperando: number;
  consultoriosActivos: number;
}

export interface DashboardRow {
  ticket: string;
  paciente: string;
  horaCita: string;
  tipoCliente: string;
  unidad: string;
  recurso: string;
  especialidad: string;
  duracionMax: number;
  estado: string;
  asignado: number;
  atencion: number;
  usoRecurso: number;
}

export interface DashboardResponse {
  generatedAt: string;
  summary: SummaryMetrics;
  charts: {
    tipoCliente: { labels: string[]; values: number[] };
    minutos: { labels: string[]; asignado: number[]; atencion: number[] };
    estado: { labels: string[]; values: number[] };
  };
  rows: DashboardRow[];
}
