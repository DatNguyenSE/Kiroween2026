/**
 * Flash estimate for the 3-flashes-per-second rule (Requirement 5.7, 29.12).
 * Input is the mean luma (0 to 255) of each frame. A "large change" is a jump of
 * at least `minDelta` between consecutive frames (about 10% of the range, the
 * order of magnitude used by photosensitivity guidance). A flash is a pair of
 * opposite large changes, so the estimate is half the number of large changes
 * in the busiest one-second window.
 */
export function maxFlashesPerSecond(lumaPerFrame: number[], fps: number, minDelta = 25): number {
  if (lumaPerFrame.length < 2 || fps <= 0) return 0;
  const events: number[] = [];
  for (let i = 1; i < lumaPerFrame.length; i += 1) {
    if (Math.abs(lumaPerFrame[i] - lumaPerFrame[i - 1]) >= minDelta) events.push(i);
  }
  let worst = 0;
  let start = 0;
  for (let end = 0; end < events.length; end += 1) {
    while (events[end] - events[start] >= fps) start += 1;
    worst = Math.max(worst, end - start + 1);
  }
  return worst / 2;
}

/** Parse `signalstats,metadata=print` output into a list of per-frame mean luma. */
export function parseLuma(output: string): number[] {
  const values: number[] = [];
  for (const m of output.matchAll(/lavfi\.signal_stats\.YAVG=([\d.]+)/g)) values.push(Number(m[1]));
  return values;
}
