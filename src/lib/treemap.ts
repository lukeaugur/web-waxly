export interface TreemapItemInput {
  id: string;
  label: string;
  sublabel?: string;
  valueCents: number;
  changePercent: number | null;
  cardId?: string;
  href?: string;
}

export interface TreemapRect {
  id: string;
  label: string;
  sublabel?: string;
  valueCents: number;
  sharePercent: number;
  changePercent: number | null;
  cardId?: string;
  href?: string;
  x: number; // 0..100 (%)
  y: number; // 0..100 (%)
  width: number; // 0..100 (%)
  height: number; // 0..100 (%)
}

/**
 * Computes a clean binary-partition treemap layout in percentage coordinates (0..100).
 * Keeps tiles balanced in aspect ratio with zero external dependencies.
 */
export function computeTreemapLayout(items: TreemapItemInput[]): TreemapRect[] {
  const positive = items
    .filter((item) => item.valueCents > 0)
    .sort((a, b) => b.valueCents - a.valueCents);

  const total = positive.reduce((sum, item) => sum + item.valueCents, 0);
  if (total <= 0) return [];

  const rects: TreemapRect[] = [];

  function partition(
    slice: TreemapItemInput[],
    sliceTotal: number,
    x: number,
    y: number,
    w: number,
    h: number
  ) {
    if (slice.length === 0 || sliceTotal <= 0) return;
    if (slice.length === 1) {
      const item = slice[0];
      rects.push({
        ...item,
        sharePercent: Number(((item.valueCents / total) * 100).toFixed(1)),
        x,
        y,
        width: w,
        height: h,
      });
      return;
    }

    // Split slice into two balanced halves by value
    const halfTarget = sliceTotal / 2;
    let running = 0;
    let splitIdx = 1;
    for (let i = 0; i < slice.length - 1; i++) {
      running += slice[i].valueCents;
      splitIdx = i + 1;
      if (running >= halfTarget) break;
    }

    const left = slice.slice(0, splitIdx);
    const right = slice.slice(splitIdx);
    const leftTotal = left.reduce((sum, i) => sum + i.valueCents, 0);
    const rightTotal = sliceTotal - leftTotal;
    const ratio = leftTotal / sliceTotal;

    if (w >= h) {
      const leftW = w * ratio;
      partition(left, leftTotal, x, y, leftW, h);
      partition(right, rightTotal, x + leftW, y, w - leftW, h);
    } else {
      const topH = h * ratio;
      partition(left, leftTotal, x, y, w, topH);
      partition(right, rightTotal, x, y + topH, w, h - topH);
    }
  }

  partition(positive, total, 0, 0, 100, 100);
  return rects;
}

export function getTreemapTileClasses(changePercent: number | null): string {
  if (changePercent === null) {
    return "border-border bg-muted/40 text-foreground hover:bg-muted/60";
  }
  if (changePercent >= 10) {
    return "border-emerald-500/40 bg-emerald-500/20 text-emerald-950 hover:bg-emerald-500/30 dark:text-emerald-100";
  }
  if (changePercent > 0.5) {
    return "border-emerald-500/30 bg-emerald-500/12 text-emerald-900 hover:bg-emerald-500/20 dark:text-emerald-200";
  }
  if (changePercent <= -10) {
    return "border-rose-500/40 bg-rose-500/20 text-rose-950 hover:bg-rose-500/30 dark:text-rose-100";
  }
  if (changePercent < -0.5) {
    return "border-rose-500/30 bg-rose-500/12 text-rose-900 hover:bg-rose-500/20 dark:text-rose-200";
  }
  return "border-border bg-card text-foreground hover:bg-muted/60";
}
