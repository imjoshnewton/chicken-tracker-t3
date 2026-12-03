export function dailyTarget(breeds: { count: number; averageProduction: number }[]): number {
  return breeds.reduce((sum, b) => sum + b.count * b.averageProduction, 0);
}

export function percentOfTarget(avgPerDay: number, target: number): number | null {
  if (!(target > 0)) return null;
  return Math.round((avgPerDay / target) * 100);
}

export function averagePerDay(total: number, days: number): number {
  return days > 0 ? total / days : 0;
}

export function perDozen(spent: number, eggs: number): number | null {
  if (!(eggs > 0)) return null;
  return spent / (eggs / 12);
}

export function layRate(avgPerDay: number, birds: number): number | null {
  if (!(birds > 0)) return null;
  return Math.round((avgPerDay / birds) * 100);
}

export function flockBirds(breeds: { count: number }[]): number {
  return breeds.reduce((sum, b) => sum + b.count, 0);
}
