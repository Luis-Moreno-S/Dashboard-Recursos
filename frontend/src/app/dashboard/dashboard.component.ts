import { DecimalPipe } from '@angular/common';
import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { BaseChartDirective } from 'ng2-charts';
import { Subject, timer } from 'rxjs';
import { switchMap, takeUntil } from 'rxjs/operators';
import { ChartConfiguration } from 'chart.js';
import { DashboardApiService } from '../core/services/dashboard-api.service';
import { DashboardResponse, DashboardRow } from '../models/dashboard.model';

@Component({
  selector: 'app-dashboard',
  imports: [BaseChartDirective, DecimalPipe],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss'
})
export class DashboardComponent implements OnInit, OnDestroy {
  private readonly api = inject(DashboardApiService);
  private readonly destroy$ = new Subject<void>();
  private readonly cdr = inject(ChangeDetectorRef);

  /** Cuántas tarjetas de recurso se muestran a la vez en TV */
  readonly resourcesPerPage = 4;
  /** Cada cuánto se pasa al siguiente lote (ms) */
  private readonly resourceRotationMs = 8000;

  data: DashboardResponse | null = null;
  loading = true;
  error = '';
  isDarkMode = true;
  /** Subconjunto de filas visibles en “Estado de recursos” */
  visibleResourceRows: DashboardRow[] = [];
  /** Página actual (0-based) dentro de la rotación */
  resourcePageIndex = 0;

  /** Índices fijos (siempre 4 ranuras de altura igual en TV) */
  readonly resourceRowSlots: readonly number[] = [0, 1, 2, 3];

  tipoClienteChart: ChartConfiguration<'doughnut'>['data'] = { labels: [], datasets: [{ data: [] }] };
  minutosChart: ChartConfiguration<'bar'>['data'] = { labels: [], datasets: [] };
  estadoChart: ChartConfiguration<'doughnut'>['data'] = { labels: [], datasets: [{ data: [] }] };

  tipoClienteOptions: ChartConfiguration<'doughnut'>['options'] = {};
  estadoOptions: ChartConfiguration<'doughnut'>['options'] = {};
  minutosOptions: ChartConfiguration<'bar'>['options'] = {};

  /** Valores originales de Asignado (BD) para etiquetas del gráfico de minutos */
  private minutosAsignadoBd: number[] = [];

  ngOnInit(): void {
    this.isDarkMode = localStorage.getItem('dashboard-theme') !== 'light';
    this.refreshChartOptions();

    timer(0, 15000)
      .pipe(
        switchMap(() => this.api.getDashboard()),
        takeUntil(this.destroy$)
      )
      .subscribe({
        next: (res) => {
          this.data = res;
          this.loading = false;
          this.error = '';
          this.resourcePageIndex = 0;
          this.syncVisibleResourceRows();
          this.updateCharts(res);
          this.cdr.detectChanges();
        },
        error: () => {
          this.error = 'No fue posible cargar la información del dashboard.';
          this.loading = false;
          this.visibleResourceRows = [];
          this.cdr.detectChanges();
        }
      });

    timer(this.resourceRotationMs, this.resourceRotationMs)
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => this.advanceResourcePage());
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  statusClass(estado: string): string {
    if (estado === 'Atención') return 'badge-success';
    if (estado === 'Esperando') return 'badge-warning';
    return 'badge-neutral';
  }

  /** Ancho de la barra de uso (0–100 %) */
  usoRecursoWidth(pct: number): number {
    return Math.min(100, Math.max(0, Number(pct) || 0));
  }

  /** Semáforo: más uso → más rojo (verde → ámbar → rojo) */
  usoRecursoColor(pct: number): string {
    const p = this.usoRecursoWidth(pct);
    const hue = 120 - (p / 100) * 120;
    const light = this.isDarkMode ? 46 : 40;
    const sat = 72;
    return `hsl(${Math.round(hue)}, ${sat}%, ${light}%)`;
  }

  toggleTheme(): void {
    this.isDarkMode = !this.isDarkMode;
    localStorage.setItem('dashboard-theme', this.isDarkMode ? 'dark' : 'light');
    this.refreshChartOptions();
    this.cdr.detectChanges();
  }

  /** Total de “páginas” de recursos cuando hay rotación */
  resourcePageCount(rows: DashboardRow[]): number {
    if (!rows?.length) return 1;
    return Math.max(1, Math.ceil(rows.length / this.resourcesPerPage));
  }

  private syncVisibleResourceRows(): void {
    const rows = this.data?.rows ?? [];
    const pages = this.resourcePageCount(rows);
    if (this.resourcePageIndex >= pages) {
      this.resourcePageIndex = 0;
    }
    const start = this.resourcePageIndex * this.resourcesPerPage;
    this.visibleResourceRows = rows.slice(start, start + this.resourcesPerPage);
  }

  private advanceResourcePage(): void {
    const rows = this.data?.rows ?? [];
    if (rows.length <= this.resourcesPerPage) {
      return;
    }
    const pages = this.resourcePageCount(rows);
    this.resourcePageIndex = (this.resourcePageIndex + 1) % pages;
    this.syncVisibleResourceRows();
    this.cdr.detectChanges();
  }

  /** Fila visible en un slot (0–3), o sin datos → ranura vacía */
  visibleResourceRowAt(slot: number): DashboardRow | undefined {
    return this.visibleResourceRows[slot];
  }

  private refreshChartOptions(): void {
    const fg = this.isDarkMode ? '#f0f0f0' : '#1a1a18';
    const gridColor = this.isDarkMode ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.08)';
    const donutLabelColor = '#ffffff';

    const doughnutTitleLegend = (title: string) => ({
      title: { display: true, text: title, align: 'start' as const, color: fg, font: { size: 14, weight: 'bold' as const } },
      legend: {
        display: true,
        position: 'bottom' as const,
        align: 'center' as const,
        labels: { color: fg, font: { size: 12 }, boxWidth: 14, boxHeight: 12, padding: 6 }
      }
    });

    const donutDataLabels = {
      display: true,
      clip: false,
      color: donutLabelColor,
      font: { size: 14, weight: 'bold' as const },
      textStrokeColor: 'rgba(0, 0, 0, 0.35)',
      textStrokeWidth: 3,
      formatter: (value: number, ctx: { chart: { data: { datasets: { data: unknown[] }[] } } }) => {
        const dataArr = ctx.chart.data.datasets[0].data as number[];
        const total = dataArr.reduce((a, b) => Number(a) + Number(b), 0);
        if (!total) return '';
        return `${Math.round((Number(value) / total) * 100)}%`;
      }
    };

    this.tipoClienteOptions = {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '62%',
      layout: { padding: { top: 4, bottom: 6, left: 4, right: 4 } },
      plugins: {
        ...doughnutTitleLegend('Distribución por tipo de cliente'),
        datalabels: donutDataLabels
      }
    };

    this.estadoOptions = {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '62%',
      layout: { padding: { top: 4, bottom: 6, left: 4, right: 4 } },
      plugins: {
        ...doughnutTitleLegend('Estado de pacientes'),
        datalabels: donutDataLabels
      }
    };

    const barDataLabelsDiverging = {
      display: true,
      clip: false,
      color: fg,
      font: { size: 11, weight: 'bold' as const },
      formatter: (_v: unknown, ctx: { datasetIndex: number; dataset: { data: unknown[] }; dataIndex: number }) => {
        const d = ctx.dataset.data[ctx.dataIndex];
        if (ctx.datasetIndex === 0) {
          const raw = this.minutosAsignadoBd[ctx.dataIndex];
          if (raw === undefined || !Number.isFinite(raw)) return '';
          if (raw === 0 && typeof d === 'number' && d === 0) return '0';
          if (raw === 0 && (!Array.isArray(d) || (d[0] === 0 && d[1] === 0))) return '0';
          return `${Math.round(raw)}`;
        }
        if (typeof d === 'number') {
          if (!Number.isFinite(d)) return '';
          return `${Math.round(d)}`;
        }
        if (!Array.isArray(d) || d.length < 2) return '';
        const p0 = Number(d[0]);
        const p1 = Number(d[1]);
        if (!Number.isFinite(p0) || !Number.isFinite(p1)) return '';
        const hi = Math.max(p0, p1);
        const lo = Math.min(p0, p1);
        if (hi === 0 && lo === 0) return '0';
        return `${Math.round(hi)}`;
      },
      anchor: 'center' as const,
      align: 'center' as const
    };

    this.minutosOptions = {
      indexAxis: 'y' as const,
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: 4, bottom: 6, left: 6, right: 12 } },
      datasets: {
        bar: { barPercentage: 0.88, categoryPercentage: 0.72 }
      },
      plugins: {
        title: {
          display: true,
          text: 'Minutos asignados vs atendidos',
          align: 'start',
          color: fg,
          font: { size: 14, weight: 'bold' as const },
          padding: { bottom: 10 }
        },
        legend: {
          display: true,
          position: 'bottom',
          align: 'center',
          labels: {
            color: fg,
            font: { size: 11 },
            boxWidth: 12,
            boxHeight: 12,
            padding: 10,
            usePointStyle: true
          }
        },
        datalabels: barDataLabelsDiverging
      },
      scales: {
        x: {
          type: 'linear',
          stacked: false,
          grid: { color: gridColor },
          ticks: { color: fg, padding: 6 },
          border: { display: false }
        },
        y: {
          type: 'category',
          stacked: false,
          grid: { display: false },
          ticks: { color: fg, padding: 6, autoSkip: false, font: { size: 11 } },
          border: { display: false }
        }
      }
    };
  }

  private updateCharts(res: DashboardResponse): void {
    this.tipoClienteChart = {
      labels: res.charts.tipoCliente.labels,
      datasets: [{ data: res.charts.tipoCliente.values, backgroundColor: ['#378ADD', '#1D9E75', '#EF9F27', '#E24B4A'] }]
    };

    const asignadosRaw = res.charts.minutos.asignado;
    const atencionRaw = res.charts.minutos.atencion;
    this.minutosAsignadoBd = asignadosRaw.map((v) => {
      const n = Number(v);
      return Number.isFinite(n) ? n : 0;
    });
    this.minutosChart = {
      labels: res.charts.minutos.labels,
      datasets: [
        {
          label: 'Asignado',
          data: asignadosRaw.map((v) => {
            const n = Number(v);
            if (!Number.isFinite(n)) return 0;
            if (n === 0) return 0;
            /* Barras flotantes: positivos [0, n] → derecha; negativos [n, 0] → izquierda (signo real de BD). */
            const lo = Math.min(0, n);
            const hi = Math.max(0, n);
            return [lo, hi] as [number, number];
          }),
          backgroundColor: '#14b8a6',
          borderWidth: 0,
          maxBarThickness: 22,
          borderSkipped: false
        },
        {
          label: 'Atención real',
          data: atencionRaw.map((v) => {
            const n = Number(v);
            if (!Number.isFinite(n) || n === 0) return 0;
            const lo = Math.min(0, n);
            const hi = Math.max(0, n);
            return [lo, hi] as [number, number];
          }),
          backgroundColor: '#f97373',
          borderWidth: 0,
          maxBarThickness: 22,
          borderSkipped: false
        }
      ]
    };

    this.estadoChart = {
      labels: res.charts.estado.labels,
      datasets: [{ data: res.charts.estado.values, backgroundColor: ['#1D9E75', '#EF9F27', '#B5B5B0', '#E24B4A'] }]
    };
  }
}
