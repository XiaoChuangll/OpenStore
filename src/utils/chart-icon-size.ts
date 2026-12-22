export interface ChartDataZoomState {
  start?: number;
  end?: number;
  startValue?: number | string;
  endValue?: number | string;
}

export interface ChartIconSizeOptions {
  chartWidth: number;
  totalCount: number;
  visibleCount?: number;
  minSize?: number;
  maxSize?: number;
  gap?: number;
  horizontalPadding?: number;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export const getVisibleCategoryCount = (
  zoom: ChartDataZoomState | null | undefined,
  totalCount: number
): number => {
  const total = Math.max(0, Math.floor(totalCount));
  if (!total) return 0;

  const startValue = Number(zoom?.startValue);
  const endValue = Number(zoom?.endValue);
  if (
    zoom?.startValue !== undefined &&
    zoom?.endValue !== undefined &&
    Number.isFinite(startValue) &&
    Number.isFinite(endValue)
  ) {
    const start = clamp(Math.floor(startValue), 0, total - 1);
    const end = clamp(Math.ceil(endValue), start, total - 1);
    return end - start + 1;
  }

  const start = clamp(Number.isFinite(Number(zoom?.start)) ? Number(zoom?.start) : 0, 0, 100);
  const end = clamp(
    Number.isFinite(Number(zoom?.end)) ? Number(zoom?.end) : 100,
    start,
    100
  );
  return Math.max(1, Math.ceil((total * (end - start)) / 100));
};

export const getChartIconSize = ({
  chartWidth,
  totalCount,
  visibleCount,
  minSize = 6,
  maxSize = 30,
  gap = 4,
  horizontalPadding,
}: ChartIconSizeOptions): number => {
  const max = Math.max(1, maxSize);
  const min = Math.min(max, Math.max(1, minSize));
  if (!Number.isFinite(chartWidth) || chartWidth <= 0) return max;

  const total = Math.max(0, Math.floor(totalCount));
  const requestedVisible = Math.max(1, Math.floor(visibleCount ?? total ?? 1));
  const visible = total > 0 ? Math.min(total, requestedVisible) : requestedVisible;
  const padding =
    horizontalPadding ?? Math.min(96, Math.max(48, chartWidth * 0.18));
  const usableWidth = Math.max(0, chartWidth - padding);
  const size = Math.floor(usableWidth / visible - gap);
  return clamp(size, min, max);
};

export const getChartIconOffset = (size: number): [number, number] => [
  0,
  -Math.round(size / 2 + 4)
];
