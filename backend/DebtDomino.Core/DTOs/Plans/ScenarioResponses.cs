namespace DebtDomino.Core.DTOs.Plans;

public record StrategySummaryResponse(
    string Strategy,
    int Months,
    DateTime DebtFreeDate,
    decimal TotalInterest,
    decimal InterestSavedVsMinimums
);

public record CompareResponse(
    StrategySummaryResponse Avalanche,
    StrategySummaryResponse Snowball,
    StrategySummaryResponse MinimumsOnly
);

public record LumpSumOptionResponse(
    string DebtId,
    string DebtName,
    decimal InterestSaved,
    int MonthsSaved
);

public record LumpSumResponse(
    decimal LumpSum,
    decimal BaselineTotalInterest,
    int BaselineMonths,
    IEnumerable<LumpSumOptionResponse> Options
);

public record WhatIfResponse(
    decimal BeforeTotalInterest,
    decimal AfterTotalInterest,
    decimal InterestSaved,
    int MonthsSaved,
    DateTime NewDebtFreeDate
);

public record BalanceTransferResponse(
    decimal TransferFee,
    decimal NewBalance,
    decimal BeforeTotalInterest,
    decimal AfterTotalInterest,
    decimal NetSaving,
    bool WorthIt,
    int MonthsSaved,
    DateTime NewDebtFreeDate
);
