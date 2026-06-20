import { useState } from 'react'
import { scenarioService } from '../services/scenarioService'
import type { ScenarioDebt, LumpSumResult, WhatIfResult, BalanceTransferResult } from '../types'
import { Zap, TrendingDown, ArrowLeftRight, ChevronDown, ChevronUp } from 'lucide-react'

interface Props {
  debts: ScenarioDebt[]
  strategy: string
  extraMonthlyPayment: number
}

function fmt(n: number) {
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 }).format(n)
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
}

function SavingBadge({ saved, months }: { saved: number; months: number }) {
  if (saved <= 0 && months <= 0) return <span className="text-xs text-slate-400">No saving</span>
  return (
    <div className="flex flex-wrap gap-2">
      {saved > 0 && <span className="text-xs bg-green-100 text-green-700 font-semibold px-2 py-1 rounded-full">{fmt(saved)} saved</span>}
      {months > 0 && <span className="text-xs bg-blue-100 text-blue-700 font-semibold px-2 py-1 rounded-full">{months} months sooner</span>}
    </div>
  )
}

// ─── Lump Sum Optimizer ───────────────────────────────────────────────────────

function LumpSumScenario({ debts, strategy, extraMonthlyPayment }: Props) {
  const [amount, setAmount]   = useState(500)
  const [result, setResult]   = useState<LumpSumResult | null>(null)
  const [loading, setLoading] = useState(false)

  async function run() {
    setLoading(true)
    try {
      setResult(await scenarioService.lumpSum(debts, amount, strategy, extraMonthlyPayment))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-3 items-end">
        <div className="flex-1">
          <label className="text-xs text-slate-500 mb-1 block">Windfall amount</label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">£</span>
            <input
              type="number" min={0} step={50} value={amount}
              onChange={e => setAmount(Number(e.target.value))}
              className="w-full pl-7 pr-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
            />
          </div>
        </div>
        <button
          onClick={run} disabled={loading || !debts.length}
          className="px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 disabled:opacity-50"
        >
          {loading ? 'Running…' : 'Optimise'}
        </button>
      </div>

      {result && (
        <div className="space-y-2">
          <p className="text-xs text-slate-500">Ranked by interest saved — put your {fmt(result.lumpSum)} here:</p>
          {result.options.map((opt, i) => (
            <div key={opt.debtId} className={`flex items-center gap-3 p-3 rounded-xl border ${i === 0 ? 'border-indigo-300 bg-indigo-50' : 'border-slate-200 bg-white'}`}>
              <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${i === 0 ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-600'}`}>{i + 1}</span>
              <span className="flex-1 text-sm font-medium text-slate-800">{opt.debtName}</span>
              <SavingBadge saved={opt.interestSaved} months={opt.monthsSaved} />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── Rate Reduction ───────────────────────────────────────────────────────────

function RateChangeScenario({ debts, strategy, extraMonthlyPayment }: Props) {
  const [debtId, setDebtId]   = useState(debts[0]?.id ?? '')
  const selectedDebt          = debts.find(d => d.id === debtId)
  const [newRate, setNewRate] = useState(selectedDebt?.annualRate ?? 10)
  const [result, setResult]   = useState<WhatIfResult | null>(null)
  const [loading, setLoading] = useState(false)

  async function run() {
    setLoading(true)
    try {
      setResult(await scenarioService.rateChange(debts, debtId, newRate, strategy, extraMonthlyPayment))
    } finally {
      setLoading(false)
    }
  }

  function handleDebtChange(id: string) {
    setDebtId(id)
    const d = debts.find(x => x.id === id)
    if (d) setNewRate(Math.max(0, d.annualRate - 5))
    setResult(null)
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-xs text-slate-500 mb-1 block">Debt</label>
          <select
            value={debtId} onChange={e => handleDebtChange(e.target.value)}
            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
          >
            {debts.map(d => (
              <option key={d.id} value={d.id}>{d.name} ({d.annualRate}%)</option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-xs text-slate-500 mb-1 block">New rate (%)</label>
          <input
            type="number" min={0} max={100} step={0.1} value={newRate}
            onChange={e => { setNewRate(Number(e.target.value)); setResult(null) }}
            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
          />
        </div>
      </div>

      {selectedDebt && (
        <p className="text-xs text-slate-400">
          Current rate: <span className="font-medium text-slate-600">{selectedDebt.annualRate}%</span>
          {newRate < selectedDebt.annualRate
            ? <> → dropping to <span className="font-medium text-green-600">{newRate}%</span></>
            : <> → changing to <span className="font-medium text-amber-600">{newRate}%</span></>}
        </p>
      )}

      <button
        onClick={run} disabled={loading || !debtId}
        className="w-full py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 disabled:opacity-50"
      >
        {loading ? 'Running…' : 'Calculate saving'}
      </button>

      {result && (
        <div className={`rounded-xl border p-4 space-y-3 ${result.interestSaved > 0 ? 'border-green-200 bg-green-50' : 'border-slate-200 bg-slate-50'}`}>
          <div className="flex justify-between text-sm">
            <span className="text-slate-500">Interest before</span>
            <span className="font-medium text-red-600">{fmt(result.beforeTotalInterest)}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-slate-500">Interest after</span>
            <span className="font-medium text-slate-800">{fmt(result.afterTotalInterest)}</span>
          </div>
          <div className="border-t border-slate-200 pt-3">
            <SavingBadge saved={result.interestSaved} months={result.monthsSaved} />
            {result.interestSaved > 0 && (
              <p className="text-xs text-slate-500 mt-1">Debt-free {fmtDate(result.newDebtFreeDate)}</p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Balance Transfer ─────────────────────────────────────────────────────────

function BalanceTransferScenario({ debts, strategy, extraMonthlyPayment }: Props) {
  const [debtId, setDebtId]         = useState(debts[0]?.id ?? '')
  const [feePercent, setFeePercent] = useState(3)
  const [introMonths, setIntroMonths] = useState(18)
  const [introRate, setIntroRate]   = useState(0)
  const [afterRate, setAfterRate]   = useState(19.9)
  const [result, setResult]         = useState<BalanceTransferResult | null>(null)
  const [loading, setLoading]       = useState(false)

  async function run() {
    setLoading(true)
    try {
      setResult(await scenarioService.balanceTransfer(
        debts, debtId, feePercent, introMonths, introRate, afterRate, strategy, extraMonthlyPayment
      ))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <label className="text-xs text-slate-500 mb-1 block">Debt to transfer</label>
        <select
          value={debtId} onChange={e => { setDebtId(e.target.value); setResult(null) }}
          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
        >
          {debts.map(d => (
            <option key={d.id} value={d.id}>{d.name} — {fmt(d.balance)} at {d.annualRate}%</option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-xs text-slate-500 mb-1 block">Transfer fee (%)</label>
          <input type="number" min={0} max={10} step={0.5} value={feePercent}
            onChange={e => { setFeePercent(Number(e.target.value)); setResult(null) }}
            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
        </div>
        <div>
          <label className="text-xs text-slate-500 mb-1 block">Intro period (months)</label>
          <input type="number" min={1} max={36} step={1} value={introMonths}
            onChange={e => { setIntroMonths(Number(e.target.value)); setResult(null) }}
            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
        </div>
        <div>
          <label className="text-xs text-slate-500 mb-1 block">Intro rate (%)</label>
          <input type="number" min={0} max={50} step={0.1} value={introRate}
            onChange={e => { setIntroRate(Number(e.target.value)); setResult(null) }}
            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
        </div>
        <div>
          <label className="text-xs text-slate-500 mb-1 block">Rate after intro (%)</label>
          <input type="number" min={0} max={100} step={0.1} value={afterRate}
            onChange={e => { setAfterRate(Number(e.target.value)); setResult(null) }}
            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
        </div>
      </div>

      <button
        onClick={run} disabled={loading || !debtId}
        className="w-full py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 disabled:opacity-50"
      >
        {loading ? 'Running…' : 'Is this deal worth it?'}
      </button>

      {result && (
        <div className={`rounded-xl border-2 p-4 space-y-3 ${result.worthIt ? 'border-green-300 bg-green-50' : 'border-red-200 bg-red-50'}`}>
          <div className="flex items-center gap-2">
            <span className={`text-lg font-bold ${result.worthIt ? 'text-green-700' : 'text-red-600'}`}>
              {result.worthIt ? '✓ Worth it' : '✗ Not worth it'}
            </span>
          </div>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">Transfer fee</span>
              <span className="font-medium text-slate-800">{fmt(result.transferFee)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Interest before</span>
              <span className="font-medium text-red-600">{fmt(result.beforeTotalInterest)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Interest after transfer</span>
              <span className="font-medium text-slate-800">{fmt(result.afterTotalInterest)}</span>
            </div>
            <div className="border-t border-slate-200 pt-2 flex justify-between">
              <span className="font-semibold text-slate-700">Net saving (after fee)</span>
              <span className={`font-bold ${result.netSaving > 0 ? 'text-green-700' : 'text-red-600'}`}>{fmt(result.netSaving)}</span>
            </div>
          </div>
          <SavingBadge saved={result.netSaving} months={result.monthsSaved} />
        </div>
      )}
    </div>
  )
}

// ─── Main panel ───────────────────────────────────────────────────────────────

const SCENARIOS = [
  { id: 'lump', label: 'Windfall optimiser', icon: Zap, desc: 'Got a bonus or gift? Find out exactly which debt to hit first.' },
  { id: 'rate', label: 'Rate negotiation', icon: TrendingDown, desc: 'What if you called your bank and got a lower rate?' },
  { id: 'bt',   label: 'Balance transfer', icon: ArrowLeftRight, desc: 'Is that 0% deal actually worth the transfer fee?' },
] as const

type ScenarioId = typeof SCENARIOS[number]['id']

export function ScenarioPanel(props: Props) {
  const [open, setOpen] = useState<ScenarioId | null>('lump')

  if (!props.debts.length) {
    return (
      <div className="text-center py-12 text-slate-400">
        <p>Add debts first to run scenarios.</p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {SCENARIOS.map(({ id, label, icon: Icon, desc }) => (
        <div key={id} className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <button
            onClick={() => setOpen(open === id ? null : id)}
            className="w-full flex items-center gap-3 p-4 text-left hover:bg-slate-50 transition-colors"
          >
            <div className="w-8 h-8 bg-indigo-100 rounded-lg flex items-center justify-center shrink-0">
              <Icon size={16} className="text-indigo-600" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-semibold text-slate-900">{label}</p>
              <p className="text-xs text-slate-500">{desc}</p>
            </div>
            {open === id ? <ChevronUp size={16} className="text-slate-400 shrink-0" /> : <ChevronDown size={16} className="text-slate-400 shrink-0" />}
          </button>

          {open === id && (
            <div className="px-4 pb-4 border-t border-slate-100">
              <div className="pt-4">
                {id === 'lump' && <LumpSumScenario {...props} />}
                {id === 'rate' && <RateChangeScenario {...props} />}
                {id === 'bt'   && <BalanceTransferScenario {...props} />}
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
