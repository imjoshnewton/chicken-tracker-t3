"use client";

import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  LinearScale,
  type ChartConfiguration,
  type ChartType,
  type Plugin,
} from "chart.js";
import { useLayoutEffect, useRef, useState } from "react";
import {
  VALUE_GAP,
  overlayOps,
  type ChartColors,
  type Geometry,
  type OverlayOptions,
  type TrendChartModel,
  type WeekChartModel,
} from "../../../lib/screens/charts";
import { readChartColors, useChartScheme } from "./useChartScheme";

declare module "chart.js" {
  interface PluginOptionsByType<TType extends ChartType> {
    homesteadOverlay?: OverlayOptions;
  }
}

// Only what a bar chart needs. Re-registering an already registered item is a no-op, so the
// legacy charts' own registrations are unaffected. The overlay is NOT registered globally.
Chart.register(CategoryScale, LinearScale, BarController, BarElement);

const LINE_DASH = [6, 4];

/** Root font size in px, so canvas text follows the user's text size like `rem` does. */
function remPx(): number {
  return parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
}

/**
 * Draws the pending bar's dashed outline, the trend target line and the week values on top of
 * the bars. Per instance (`plugins: [homesteadOverlay]`), stateless: each draw uses the options
 * of that moment, and anything without `model` is ignored.
 */
export const homesteadOverlay: Plugin<"bar", OverlayOptions> = {
  id: "homesteadOverlay",
  afterDatasetsDraw(chart, _args, options) {
    if (!options?.model) return;
    const area = chart.chartArea;
    const bars = chart.getDatasetMeta(0).data.map((el) => {
      const bar = el as unknown as { x: number; y: number; width: number };
      return { x: bar.x, width: bar.width, top: bar.y };
    });
    const geometry: Geometry = { top: area.top, bottom: area.bottom, bars };
    const ops = overlayOps(options, geometry);
    const { ctx } = chart;
    const family = getComputedStyle(chart.canvas).fontFamily;
    ctx.save();
    ctx.lineWidth = 2;
    ctx.setLineDash(LINE_DASH);
    ctx.font = `600 ${0.9375 * remPx()}px ${family}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    for (const op of ops) {
      if (op.op === "text") {
        ctx.fillStyle = op.color;
        ctx.fillText(op.text, op.x, op.y);
      } else if (op.op === "dashedLine") {
        ctx.strokeStyle = op.color;
        ctx.beginPath();
        ctx.moveTo(op.x1, op.y);
        ctx.lineTo(op.x2, op.y);
        ctx.stroke();
      } else {
        // Inset by half the line width so the outline sits inside the bar's box.
        ctx.strokeStyle = op.color;
        ctx.beginPath();
        const x = op.x + 1;
        const y = op.y + 1;
        const w = Math.max(0, op.w - 2);
        const h = Math.max(0, op.h - 2);
        if (typeof ctx.roundRect === "function") ctx.roundRect(x, y, w, h, Math.min(7, w / 2, h / 2));
        else ctx.rect(x, y, w, h);
        ctx.stroke();
      }
    }
    ctx.restore();
  },
};

type Props =
  | { kind: "week"; model: WeekChartModel; height: number; label: string; description: string }
  | { kind: "trend"; model: TrendChartModel; height: number; label: string; description: string };

type BarConfig = ChartConfiguration<"bar", number[], string>;

/**
 * The Chart.js config for one chart. Bar/gap ratios: at 1080 px content the week plot is about
 * 568 px for 7 bars (≈ 14 px gaps) and the trend plot about 1040 px for 30 bars (≈ 6 px gaps).
 */
function buildConfig(props: Props, colors: ChartColors, canvas: HTMLCanvasElement): BarConfig {
  const rem = remPx();
  const family = getComputedStyle(canvas).fontFamily;
  const n = props.model.heights.length;
  const isWeek = props.kind === "week";
  const pendingIndex = props.kind === "week" ? props.model.pendingIndex : null;
  const bestIndex = props.kind === "trend" ? props.model.bestIndex : null;
  const backgroundColor = props.model.heights.map((_, i) =>
    i === pendingIndex ? "transparent" : i === bestIndex ? colors.best : colors.bar,
  );
  const labels = props.kind === "week" ? props.model.labels : props.model.heights.map(() => "");
  const lastIndex = n - 1;
  const valueRow = Math.ceil(0.9375 * rem * 1.25) + VALUE_GAP;

  return {
    type: "bar",
    data: {
      labels,
      datasets: [
        {
          data: props.model.heights,
          backgroundColor,
          borderRadius: isWeek ? 8 : 5,
          borderSkipped: false,
          barPercentage: 0.83,
          categoryPercentage: 1,
        },
      ],
    },
    options: {
      animation: false,
      responsive: true,
      maintainAspectRatio: false,
      events: [],
      layout: { padding: { top: isWeek ? valueRow : 2, bottom: 0, left: 0, right: 0 } },
      scales: {
        y: { min: 0, max: 1, display: false },
        x: isWeek
          ? {
              grid: { display: false },
              border: { display: false },
              ticks: {
                padding: 6,
                color: (ctx) => (ctx.index === lastIndex ? colors.valueToday : colors.axis),
                font: (ctx) => ({
                  family,
                  size: 0.8125 * rem,
                  weight: ctx.index === lastIndex ? 600 : 400,
                }),
              },
            }
          : { display: false, grid: { display: false } },
      },
      plugins: {
        legend: { display: false },
        tooltip: { enabled: false },
        title: { display: false },
        homesteadOverlay:
          props.kind === "week"
            ? { kind: "week", model: props.model, colors }
            : { kind: "trend", model: props.model, colors },
      },
    },
    plugins: [homesteadOverlay as Plugin<"bar">],
  };
}

/**
 * A Homestead bar chart (Chart.js underneath). The canvas box has its final height from the
 * first render; the chart is drawn and recoloured in layout effects, before paint. Pass a
 * memoised `model`: a new object redraws the chart.
 */
export function HsBarChart(props: Props) {
  const { height, label, description } = props;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<Chart<"bar", number[], string> | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const [drawn, setDrawn] = useState(false);
  const scheme = useChartScheme();

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const chart = new Chart(canvas, buildConfig(propsRef.current, readChartColors(), canvas));
    chartRef.current = chart;
    setDrawn(true);
    return () => {
      chart.destroy();
      chartRef.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    const chart = chartRef.current;
    const canvas = canvasRef.current;
    if (!chart || !canvas) return;
    const next = buildConfig(propsRef.current, readChartColors(), canvas);
    chart.data = next.data;
    chart.options = next.options ?? {};
    chart.update("none");
  }, [props.kind, props.model, scheme]);

  return (
    <div className="relative min-w-0" style={{ height }}>
      <canvas ref={canvasRef} role="img" aria-label={label} className={drawn ? undefined : "invisible"} />
      <p className="sr-only">{description}</p>
    </div>
  );
}
