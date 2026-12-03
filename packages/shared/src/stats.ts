export function dailyTarget(breeds: { count: number; averageProduction: number }[]): number {
  return breeds.reduce((sum, b) => sum + b.count * b.averageProduction, 0);
}

export function percentOfTarget(avgPerDay: number, target: number): number | null {
  if (!(target > 0)) return null;
  return Math.round((avgPerDay / target) * 100);
}
