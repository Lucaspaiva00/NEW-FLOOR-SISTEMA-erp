const faixas: [number, number][] = [
  [800, 1.46], [500, 1.47], [300, 1.48], [200, 1.49],
  [100, 1.52], [90, 1.54], [80, 1.58], [70, 1.64], [60, 1.69],
  [50, 1.74], [40, 1.79], [30, 1.84], [20, 2.2], [10, 2.22],
  [5, 2.5], [3, 2.7],
];

export function markupQap(custo: number) {
  if (custo >= 1000) return 1.44;
  return faixas.find(([limite]) => custo > limite)?.[1] ?? 3;
}
