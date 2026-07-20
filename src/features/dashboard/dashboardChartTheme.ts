import type { EChartsOption } from 'echarts';

export const chartColors = {
  accent: '#ef7658',
  accentSoft: '#f3a28f',
  teal: '#53c7c2',
  blue: '#6e9ff5',
  purple: '#a98af4',
  green: '#6fc58f',
  yellow: '#e3bd62',
  grid: '#30333a',
  text: '#f4f1ec',
  muted: '#a7a8ad',
};

export const sharedChartStyle: EChartsOption = {
  animationDuration: 300,
  textStyle: {
    color: chartColors.text,
    fontFamily: 'Inter, system-ui, sans-serif',
  },
  tooltip: {
    trigger: 'axis',
    backgroundColor: '#17191f',
    borderColor: chartColors.grid,
    textStyle: { color: chartColors.text },
  },
};
