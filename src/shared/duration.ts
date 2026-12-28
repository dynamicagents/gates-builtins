const UNITS = [
  ["day", 24 * 60 * 60],
  ["hour", 60 * 60],
  ["minute", 60]
] as const;

/**
 * Seconds as a person says them, in the largest unit that holds them exactly:
 * `1 hour`, `90 minutes`, `45 seconds`.
 */
export function duration(seconds: number): string {
  const [unit, size] = UNITS.find(([, size]) => seconds % size === 0) ?? [
    "second",
    1
  ];
  const count = seconds / size;
  return `${count} ${unit}${count === 1 ? "" : "s"}`;
}
