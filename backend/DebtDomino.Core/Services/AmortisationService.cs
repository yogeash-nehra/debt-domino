namespace DebtDomino.Core.Services;

public interface IAmortisationService
{
    AmortisationResult Calculate(IEnumerable<DebtInput> debts, string strategy, decimal extraMonthlyPayment);
    AmortisationResult CalculateMinimumsOnly(IEnumerable<DebtInput> debts);
    CompareResult Compare(IEnumerable<DebtInput> debts, decimal extraMonthlyPayment);
    LumpSumResult OptimizeLumpSum(IEnumerable<DebtInput> debts, decimal lumpSum, string strategy, decimal extraMonthlyPayment);
    WhatIfResult SimulateRateChange(IEnumerable<DebtInput> debts, Guid debtId, decimal newRate, string strategy, decimal extraMonthlyPayment);
    BalanceTransferResult SimulateBalanceTransfer(IEnumerable<DebtInput> debts, Guid debtId, decimal feePercent, int introMonths, decimal introRate, decimal afterRate, string strategy, decimal extraMonthlyPayment);
}

public class AmortisationService : IAmortisationService
{
    private const int MaxMonths = 600;

    public AmortisationResult Calculate(IEnumerable<DebtInput> debts, string strategy, decimal extraMonthlyPayment) =>
        CalculateCore(debts, strategy, extraMonthlyPayment, rateSchedules: null);

    public AmortisationResult CalculateMinimumsOnly(IEnumerable<DebtInput> debts) =>
        CalculateCore(debts, "avalanche", extraMonthlyPayment: 0, rateSchedules: null);

    public CompareResult Compare(IEnumerable<DebtInput> debts, decimal extraMonthlyPayment)
    {
        var list = debts.ToList();
        var minimums  = CalculateMinimumsOnly(list);
        var avalanche = Calculate(list, "avalanche", extraMonthlyPayment);
        var snowball  = Calculate(list, "snowball",  extraMonthlyPayment);

        return new CompareResult(
            ToSummary("avalanche", avalanche, minimums.TotalInterestPaid),
            ToSummary("snowball",  snowball,  minimums.TotalInterestPaid),
            ToSummary("minimums",  minimums,  minimums.TotalInterestPaid)
        );
    }

    public LumpSumResult OptimizeLumpSum(IEnumerable<DebtInput> debts, decimal lumpSum, string strategy, decimal extraMonthlyPayment)
    {
        var list     = debts.ToList();
        var baseline = Calculate(list, strategy, extraMonthlyPayment);

        var options = list
            .Select(target =>
            {
                var modified = list
                    .Select(d => d.Id == target.Id ? d with { Balance = Math.Max(0, d.Balance - lumpSum) } : d)
                    .ToList();
                var result = Calculate(modified, strategy, extraMonthlyPayment);
                return new LumpSumOption(
                    target.Id,
                    target.Name,
                    Math.Round(baseline.TotalInterestPaid - result.TotalInterestPaid, 2),
                    baseline.TotalMonths - result.TotalMonths
                );
            })
            .OrderByDescending(o => o.InterestSaved)
            .ToList();

        return new LumpSumResult(lumpSum, baseline.TotalInterestPaid, baseline.TotalMonths, options);
    }

    public WhatIfResult SimulateRateChange(IEnumerable<DebtInput> debts, Guid debtId, decimal newRate, string strategy, decimal extraMonthlyPayment)
    {
        var list   = debts.ToList();
        var before = Calculate(list, strategy, extraMonthlyPayment);
        var modified = list.Select(d => d.Id == debtId ? d with { AnnualRate = newRate } : d).ToList();
        var after  = Calculate(modified, strategy, extraMonthlyPayment);

        return new WhatIfResult(
            before.TotalInterestPaid,
            after.TotalInterestPaid,
            Math.Round(before.TotalInterestPaid - after.TotalInterestPaid, 2),
            before.TotalMonths - after.TotalMonths,
            after.DebtFreeDate
        );
    }

    public BalanceTransferResult SimulateBalanceTransfer(
        IEnumerable<DebtInput> debts, Guid debtId,
        decimal feePercent, int introMonths, decimal introRate, decimal afterRate,
        string strategy, decimal extraMonthlyPayment)
    {
        var list   = debts.ToList();
        var before = Calculate(list, strategy, extraMonthlyPayment);

        var target   = list.First(d => d.Id == debtId);
        var fee      = Math.Round(target.Balance * feePercent / 100m, 2);
        var newBal   = target.Balance + fee;

        var modified = list.Select(d => d.Id == debtId ? d with { Balance = newBal } : d).ToList();

        var schedules = new Dictionary<Guid, Func<int, decimal>>
        {
            [debtId] = month => month <= introMonths ? introRate : afterRate
        };

        var after    = CalculateCore(modified, strategy, extraMonthlyPayment, schedules);
        var netSaving = Math.Round(before.TotalInterestPaid - after.TotalInterestPaid, 2);

        return new BalanceTransferResult(
            fee, newBal,
            before.TotalInterestPaid, after.TotalInterestPaid,
            netSaving, netSaving > 0,
            before.TotalMonths - after.TotalMonths,
            after.DebtFreeDate
        );
    }

    // ─── Core engine ─────────────────────────────────────────────────────────

    private AmortisationResult CalculateCore(
        IEnumerable<DebtInput> debts,
        string strategy,
        decimal extraMonthlyPayment,
        Dictionary<Guid, Func<int, decimal>>? rateSchedules)
    {
        var debtList = debts.ToList();
        if (!debtList.Any()) return AmortisationResult.Empty();

        var working = OrderByStrategy(debtList, strategy)
            .Select(d => new WorkingDebt(d, rateSchedules?.GetValueOrDefault(d.Id)))
            .ToList();

        var rollingExtra = extraMonthlyPayment;
        var month = 0;

        while (working.Any(d => d.Balance > 0) && month < MaxMonths)
        {
            month++;
            var priority = working.FirstOrDefault(d => d.Balance > 0);

            foreach (var debt in working.Where(d => d.Balance > 0))
            {
                var annualRate     = debt.RateAtMonth(month);
                var monthlyRate    = annualRate / 100m / 12m;
                var interestCharge = Math.Round(debt.Balance * monthlyRate, 2, MidpointRounding.AwayFromZero);

                var payment = debt == priority
                    ? debt.MinimumPayment + rollingExtra
                    : debt.MinimumPayment;

                payment = Math.Min(payment, debt.Balance + interestCharge);

                var principal  = Math.Max(0, payment - interestCharge);
                debt.Balance   = Math.Max(0, Math.Round(debt.Balance - principal, 2));
                debt.TotalInterest += interestCharge;
                debt.TotalPaid     += payment;
                debt.MonthlyPoints.Add(new MonthPoint(month, debt.Balance));

                if (debt.Balance == 0 && debt.PayoffMonth == 0)
                {
                    debt.PayoffMonth  = month;
                    rollingExtra     += debt.MinimumPayment;
                }
            }
        }

        return BuildResult(working, month);
    }

    private static IOrderedEnumerable<DebtInput> OrderByStrategy(IEnumerable<DebtInput> debts, string strategy) =>
        strategy switch
        {
            "snowball" => debts.OrderBy(d => d.Balance).ThenByDescending(d => d.AnnualRate),
            "custom"   => debts.OrderBy(d => d.SortOrder).ThenByDescending(d => d.AnnualRate),
            _          => debts.OrderByDescending(d => d.AnnualRate).ThenBy(d => d.Balance),
        };

    private static AmortisationResult BuildResult(List<WorkingDebt> working, int totalMonths)
    {
        var results = working.Select(w => new DebtResult(
            w.Id, w.Name, w.PayoffMonth,
            Math.Round(w.TotalInterest, 2),
            Math.Round(w.TotalPaid, 2),
            w.MonthlyPoints.AsReadOnly()
        )).ToList();

        return new AmortisationResult(
            TotalMonths:       totalMonths,
            DebtFreeDate:      DateTime.UtcNow.Date.AddMonths(totalMonths),
            TotalInterestPaid: results.Sum(d => d.TotalInterest),
            TotalPaid:         results.Sum(d => d.TotalPaid),
            DebtResults:       results
        );
    }

    private static StrategySummary ToSummary(string strategy, AmortisationResult r, decimal minimumsInterest) =>
        new(strategy, r.TotalMonths, r.DebtFreeDate, r.TotalInterestPaid,
            Math.Round(minimumsInterest - r.TotalInterestPaid, 2));
}

// ─── Scenario result types ────────────────────────────────────────────────────

public record StrategySummary(
    string Strategy,
    int Months,
    DateTime DebtFreeDate,
    decimal TotalInterest,
    decimal InterestSavedVsMinimums
);

public record CompareResult(
    StrategySummary Avalanche,
    StrategySummary Snowball,
    StrategySummary MinimumsOnly
);

public record LumpSumOption(Guid DebtId, string DebtName, decimal InterestSaved, int MonthsSaved);

public record LumpSumResult(
    decimal LumpSum,
    decimal BaselineTotalInterest,
    int BaselineMonths,
    IReadOnlyList<LumpSumOption> Options
);

public record WhatIfResult(
    decimal BeforeTotalInterest,
    decimal AfterTotalInterest,
    decimal InterestSaved,
    int MonthsSaved,
    DateTime NewDebtFreeDate
);

public record BalanceTransferResult(
    decimal TransferFee,
    decimal NewBalance,
    decimal BeforeTotalInterest,
    decimal AfterTotalInterest,
    decimal NetSaving,
    bool WorthIt,
    int MonthsSaved,
    DateTime NewDebtFreeDate
);

// ─── Amortisation result types ────────────────────────────────────────────────

public sealed class AmortisationResult
{
    public int TotalMonths { get; init; }
    public DateTime DebtFreeDate { get; init; }
    public decimal TotalInterestPaid { get; init; }
    public decimal TotalPaid { get; init; }
    public decimal InterestSaved { get; set; }
    public IReadOnlyList<DebtResult> DebtResults { get; init; } = [];

    public AmortisationResult() { }

    public AmortisationResult(int TotalMonths, DateTime DebtFreeDate, decimal TotalInterestPaid,
        decimal TotalPaid, IReadOnlyList<DebtResult> DebtResults)
    {
        this.TotalMonths       = TotalMonths;
        this.DebtFreeDate      = DebtFreeDate;
        this.TotalInterestPaid = TotalInterestPaid;
        this.TotalPaid         = TotalPaid;
        this.DebtResults       = DebtResults;
    }

    public static AmortisationResult Empty() => new()
    {
        TotalMonths = 0, DebtFreeDate = DateTime.UtcNow, TotalInterestPaid = 0, TotalPaid = 0
    };
}

public record DebtResult(
    Guid Id, string Name, int PayoffMonth,
    decimal TotalInterest, decimal TotalPaid,
    IReadOnlyList<MonthPoint> MonthlyPoints
);

public record MonthPoint(int Month, decimal Balance);

public record DebtInput(
    Guid Id, string Name, decimal Balance,
    decimal AnnualRate, decimal MinimumPayment, int SortOrder = 0
);

// ─── Internal working state ───────────────────────────────────────────────────

internal sealed class WorkingDebt
{
    public Guid Id { get; }
    public string Name { get; }
    public decimal Balance { get; set; }
    public decimal AnnualRate { get; }
    public decimal MinimumPayment { get; }
    public int SortOrder { get; }
    public decimal TotalInterest { get; set; }
    public decimal TotalPaid { get; set; }
    public int PayoffMonth { get; set; }
    public List<MonthPoint> MonthlyPoints { get; } = [];

    private readonly Func<int, decimal>? _rateSchedule;
    public decimal RateAtMonth(int month) => _rateSchedule?.Invoke(month) ?? AnnualRate;

    public WorkingDebt(DebtInput d, Func<int, decimal>? rateSchedule = null)
    {
        Id            = d.Id;
        Name          = d.Name;
        Balance       = d.Balance;
        AnnualRate    = d.AnnualRate;
        MinimumPayment = d.MinimumPayment;
        SortOrder     = d.SortOrder;
        _rateSchedule = rateSchedule;
        MonthlyPoints.Add(new MonthPoint(0, d.Balance));
    }
}
