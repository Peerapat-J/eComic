import { useRef } from 'react';
import type { EChartsOption } from 'echarts';
import ReactECharts from 'echarts-for-react';

export type ChartTable = {
  columns: Array<{ key: string; label: string }>;
  rows: Array<Record<string, string | number>>;
};

export function AnalyticsChart({
  title,
  description,
  option,
  table,
  height = 360,
  compact = false,
  emptyMessage = 'ยังไม่มีข้อมูลเพียงพอสำหรับกราฟนี้',
  onChartClick,
  onExport,
}: {
  title: string;
  description?: string;
  option: EChartsOption;
  table: ChartTable;
  height?: number;
  compact?: boolean;
  emptyMessage?: string;
  onChartClick?: (params: unknown) => void;
  onExport?: () => void | Promise<void>;
}) {
  const chartRef = useRef<ReactECharts>(null);
  const hasData = table.rows.length > 0;

  function downloadPng() {
    const chart = chartRef.current?.getEchartsInstance();
    if (!chart) return;
    const link = document.createElement('a');
    link.href = chart.getDataURL({
      type: 'png',
      pixelRatio: 2,
      backgroundColor: '#0b0c0f',
    });
    link.download = `${title.toLowerCase().replace(/[^a-z0-9]+/gi, '-') || 'chart'}.png`;
    link.click();
    void onExport?.();
  }

  if (compact) {
    return hasData ? (
      <ReactECharts
        ref={chartRef}
        option={option}
        opts={{ renderer: 'svg' }}
        style={{ height, width: '100%' }}
        notMerge
      />
    ) : (
      <span className="analytics-sparkline analytics-sparkline--empty">—</span>
    );
  }

  return (
    <article className="analytics-chart app-panel">
      <header className="analytics-chart__header">
        <div>
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
        {hasData && (
          <button
            className="analytics-chart__export"
            type="button"
            onClick={downloadPng}
            aria-label={`ดาวน์โหลดกราฟ ${title} เป็น PNG`}
          >
            PNG
          </button>
        )}
      </header>

      {hasData ? (
        <>
          <div
            className="analytics-chart__canvas"
            role="img"
            aria-label={title}
          >
            <ReactECharts
              ref={chartRef}
              option={option}
              opts={{ renderer: 'svg' }}
              style={{ height, width: '100%' }}
              notMerge
              onEvents={onChartClick ? { click: onChartClick } : undefined}
            />
          </div>
          <details className="analytics-chart__table">
            <summary>ดูข้อมูลกราฟแบบตาราง</summary>
            <div className="app-table-wrap">
              <table className="app-table">
                <thead>
                  <tr>
                    {table.columns.map((column) => (
                      <th key={column.key}>{column.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {table.rows.map((row, rowIndex) => (
                    <tr key={`${title}-${rowIndex}`}>
                      {table.columns.map((column) => (
                        <td key={column.key}>{row[column.key]}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      ) : (
        <p className="analytics-chart__empty">{emptyMessage}</p>
      )}
    </article>
  );
}
