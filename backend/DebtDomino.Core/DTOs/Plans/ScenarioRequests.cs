namespace DebtDomino.Core.DTOs.Plans;

public record ScenarioDebtInput(
    string Id,
    string Name,
    decimal Balance,
    decimal AnnualRate,
    decimal MinimumPayment,
    int SortOrder = 0
);

public record CompareRequest(
    decimal ExtraMonthlyPayment,
    IEnumerable<ScenarioDebtInput> Debts
);

public record LumpSumRequest(
    decimal LumpSum,
    string Strategy,
    decimal ExtraMonthlyPayment,
    IEnumerable<ScenarioDebtInput> Debts
);

public record RateChangeRequest(
    string DebtId,
    decimal NewRate,
    string Strategy,
    decimal ExtraMonthlyPayment,
    IEnumerable<ScenarioDebtInput> Debts
);

public record BalanceTransferRequest(
    string DebtId,
    decimal FeePercent,
    int IntroMonths,
    decimal IntroRate,
    decimal AfterRate,
    string Strategy,
    decimal ExtraMonthlyPayment,
    IEnumerable<ScenarioDebtInput> Debts
);
