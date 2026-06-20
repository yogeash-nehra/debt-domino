import { useEffect, useState } from 'react'
import { LineChart, Line, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer } from 'recharts'
import { scenarioService } from '../services/scenarioService'
import type { CompareResult, ScenarioDebt } from '../types'

interface Props {
  debts: ScenarioDebt[]
  extraMonthlyPayment: number
}

function fmt(n: number) {
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 }).format(n)
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
}

const COLORS = { avalanche: '#6366f1', snowball: '#8b5cf6', minimums: '#e2e8f0' }
const LABELS = { avalanche: 'Avalanche', snowball: 'Snowball', minimums: 'Minimums only' }

export function StrategyCompare({ debts, extraMonthlyPayment }: Props) {
  const [result, setResult] = useState<CompareResult | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!debts.length) return
    setLoading(true)
    scenarioService.compare(debts, extraMonthlyPayment)
      .then(setResult)
      .finally(() => setLoading(false))
  }, [debts, extraMonthlyPayment])

  if (loading) return (
    <div className="flex justify-center p-12">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
    </div>
  )

  if (!result) return null

  const { avalanche, snowball, minimumsOnly } = result
  const bestMonths  = Math.min(avalanche.months, snowball.months)
  const worstMonths = minimumsOnly.months

  // Build chart data: total balance over time for each strategy (approximated from months)
  const strategies = [
    { key: 'avalanche' as const, data: result.avalanche },
    { key: 'snowball'  as const, data: result.snowball  },
    { key: 'minimums'  as const, data: result.minimumsOnly },
  ]

  // Synthetic balance-over-time: linear decay (good enough for compare view)
  const totalDebt = debts.reduce((s, d) => s + d.balance, 0)
  const chartData = Array.from({ length: worstMonths + 1 }, (_, m) =>
    Object.fromEntries([
      ['month', m],
      ...strategies.map(({ key, data }) => [
        key,
        m >= data.months ? 0 : Math.max(0, Math.round(totalDebt * (1 - m / data.months))),
      ]),
    ])
  )

  const winner = avalanche.totalInterest <= snowball.totalInterest ? avalanche : snowball
  const loser  = winner === avalanche ? snowball : avalanche
  const saving  = Math.round(loser.totalInterest - winner.totalInterest)
  const monthsDiff = Math.abs(avalanche.months - snowball.months)

  return (
    <div className="space-y-6">
      {/* Winner callout */}
      {saving > 0 && (
        <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-4">
          <p className="text-sm font-medium text-indigo-800">
            {LABELS[winner.strategy as keyof typeof LABELS]} wins —{' '}
            saves <span className="font-bold">{fmt(saving)}</span> more interest than {LABELS[loser.strategy as keyof typeof LABELS]}
            {monthsDiff > 0 && <> and pays off <span className="font-bold">{monthsDiff} months sooner</span></>}.
          </p>
        </div>
      )}

      {/* Strategy cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {strategies.map(({ key, data }) => (
          <div key={key} className={`rounded-xl border-2 p-4 ${key === winner.strategy ? 'border-indigo-400 bg-indigo-50' : 'border-slate-200 bg-white'}`}>
            <div className="flex items-center gap-2 mb-3">
              <div className="w-3 h-3 rounded-full" style={{ background: COLORS[key] }} />
              <span className="font-semibold text-sm text-slate-800">{LABELS[key]}</span>
              {key === winner.strategy && <span className="ml-auto text-xs bg-indigo-600 text-white px-2 py-0.5 rounded-full">Best</span>}
            </div>
            <p className="text-2xl font-bold text-slate-900">{data.months}mo</p>
            <p className="text-xs text-slate-500 mb-2">{fmtDate(data.debtFreeDate)}</p>
            <div className="text-sm space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">Total interest</span>
                <span className="font-medium text-red-600">{fmt(data.totalInterest)}</span>
              </div>
              {data.interestSavedVsMinimums > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-500">vs minimums</span>
                  <span className="font-medium text-green-600">-{fmt(data.interestSavedVsMinimums)}</span>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Chart */}
      <div className="bg-white rounded-xl border border-slate-200 p-4">
        <p className="text-sm font-medium text-slate-700 mb-4">Total balance over time</p>
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={chartData} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
            <XAxis dataKey="month" tick={{ fontSize: 11 }} tickFormatter={v => `${v}mo`} interval={Math.floor(worstMonths / 6)} />
            <YAxis tick={{ fontSize: 11 }} tickFormatter={v => `£${(v / 1000).toFixed(0)}k`} width={48} />
            <Tooltip formatter={(v: number) => fmt(v)} labelFormatter={l => `Month ${l}`} />
            <Legend formatter={k => LABELS[k as keyof typeof LABELS]} />
            {strategies.map(({ key }) => (
              <Line key={key} type="monotone" dataKey={key} stroke={COLORS[key]}
                strokeWidth={key === 'minimums' ? 1 : 2}
                strokeDasharray={key === 'minimums' ? '4 4' : undefined}
                dot={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Minimums warning */}
      {minimumsOnly.months > bestMonths + 12 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-800">
          <span className="font-semibold">Minimums-only warning:</span> paying only minimums takes{' '}
          <span className="font-bold">{minimumsOnly.months - bestMonths} extra months</span> and costs{' '}
          <span className="font-bold">{fmt(minimumsOnly.totalInterest - (winner === avalanche ? avalanche : snowball).totalInterest)}</span> more in interest.
        </div>
      )}
    </div>
  )
}
