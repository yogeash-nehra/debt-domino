import api from './api'
import type { ScenarioDebt, CompareResult, LumpSumResult, WhatIfResult, BalanceTransferResult } from '../types'

export const scenarioService = {
  compare(debts: ScenarioDebt[], extraMonthlyPayment: number): Promise<CompareResult> {
    return api.post<CompareResult>('/scenarios/compare', { debts, extraMonthlyPayment })
      .then(r => r.data)
  },

  lumpSum(debts: ScenarioDebt[], lumpSum: number, strategy: string, extraMonthlyPayment: number): Promise<LumpSumResult> {
    return api.post<LumpSumResult>('/scenarios/lump-sum', { debts, lumpSum, strategy, extraMonthlyPayment })
      .then(r => r.data)
  },

  rateChange(debts: ScenarioDebt[], debtId: string, newRate: number, strategy: string, extraMonthlyPayment: number): Promise<WhatIfResult> {
    return api.post<WhatIfResult>('/scenarios/rate-change', { debts, debtId, newRate, strategy, extraMonthlyPayment })
      .then(r => r.data)
  },

  balanceTransfer(
    debts: ScenarioDebt[],
    debtId: string,
    feePercent: number,
    introMonths: number,
    introRate: number,
    afterRate: number,
    strategy: string,
    extraMonthlyPayment: number
  ): Promise<BalanceTransferResult> {
    return api.post<BalanceTransferResult>('/scenarios/balance-transfer', {
      debts, debtId, feePercent, introMonths, introRate, afterRate, strategy, extraMonthlyPayment,
    }).then(r => r.data)
  },
}
