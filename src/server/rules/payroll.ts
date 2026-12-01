import { daysInMonth, round2 } from './dates'

export interface PayrollInput {
  netSalary: number
  year: number
  month: number
  /** Ayın kodlanmış günlerinin kodları (boş hücreler dahil edilmez) */
  codes: string[]
  besAmount: number
  hasEnforcement: boolean
  advance: number
}
export interface PayrollResult {
  dailyWage: number
  codedDays: number
  deductionDays: number
  deductionAmount: number
  holidayDays: number
  holidayExtra: number
  net: number
  enforcement: number
  payable: number
}

/** §9.2 — standart net maaş hesabı. Tek doğruluk kaynağı bu fonksiyondur. */
export function calculatePayroll(i: PayrollInput): PayrollResult {
  const base = Math.min(30, daysInMonth(i.year, i.month))
  const count = (...c: string[]) => i.codes.filter((x) => c.includes(x)).length
  const codedDays = i.codes.length
  const deductionDays = count('R', 'Ç', 'E', 'Ü', 'M') + 0.5 * count('Y') + Math.max(0, base - codedDays)
  const holidayDays = count('RÇ')
  // Yuvarlama yalnızca sonuçta yapılır; günlük ücret yuvarlanıp çarpılırsa kuruş kayması olur
  const deductionAmount = round2((deductionDays * i.netSalary) / base)
  const holidayExtra = round2((holidayDays * i.netSalary) / base)
  const net = round2(Math.max(0, i.netSalary + holidayExtra - deductionAmount - i.besAmount))
  const enforcement = i.hasEnforcement ? round2(net / 4) : 0
  const payable = round2(Math.max(0, net - enforcement - i.advance))
  return { dailyWage: round2(i.netSalary / base), codedDays, deductionDays, deductionAmount, holidayDays, holidayExtra, net, enforcement, payable }
}

export const suggestedBes = (netSalary: number) => round2(netSalary * 0.03)
