import { bootstrapApplication } from '@angular/platform-browser';
import { Chart } from 'chart.js';
import ChartDataLabels from 'chartjs-plugin-datalabels';
import { appConfig } from './app/app.config';
import { App } from './app/app';

Chart.register(ChartDataLabels);

bootstrapApplication(App, appConfig)
  .catch((err) => console.error(err));
