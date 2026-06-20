using DebtDomino.Core.DTOs.Plans;
using DebtDomino.Core.Models;
using DebtDomino.Core.Services;

namespace DebtDomino.API.Endpoints;

public static class ScenarioEndpoints
{
    public static void MapScenarioEndpoints(this WebApplication app)
    {
        var group = app.MapGroup("/api/scenarios").WithTags("Scenarios");

        group.MapPost("/compare",           Compare);
        group.MapPost("/lump-sum",          LumpSum);
        group.MapPost("/rate-change",       RateChange);
        group.MapPost("/balance-transfer",  BalanceTransfer);
    }

    private static IResult Compare(CompareRequest req, IAmortisationService svc)
    {
        var inputs = ToInputs(req.Debts);
        var result = svc.Compare(inputs, req.ExtraMonthlyPayment);

        return Results.Ok(new CompareResponse(
            ToSummary(result.Avalanche),
            ToSummary(result.Snowball),
            ToSummary(result.MinimumsOnly)
        ));
    }

    private static IResult LumpSum(LumpSumRequest req, IAmortisationService svc)
    {
        if (!PayoffStrategies.All.Contains(req.Strategy))
            return Results.BadRequest(new { message = "Invalid strategy" });

        var inputs = ToInputs(req.Debts);
        var result = svc.OptimizeLumpSum(inputs, req.LumpSum, req.Strategy, req.ExtraMonthlyPayment);

        return Results.Ok(new LumpSumResponse(
            result.LumpSum,
            result.BaselineTotalInterest,
            result.BaselineMonths,
            result.Options.Select(o => new LumpSumOptionResponse(
                o.DebtId.ToString(), o.DebtName, o.InterestSaved, o.MonthsSaved))
        ));
    }

    private static IResult RateChange(RateChangeRequest req, IAmortisationService svc)
    {
        if (!PayoffStrategies.All.Contains(req.Strategy))
            return Results.BadRequest(new { message = "Invalid strategy" });

        if (!Guid.TryParse(req.DebtId, out var debtId))
            return Results.BadRequest(new { message = "Invalid debt ID" });

        var inputs = ToInputs(req.Debts);
        var result = svc.SimulateRateChange(inputs, debtId, req.NewRate, req.Strategy, req.ExtraMonthlyPayment);

        return Results.Ok(new WhatIfResponse(
            result.BeforeTotalInterest, result.AfterTotalInterest,
            result.InterestSaved, result.MonthsSaved, result.NewDebtFreeDate
        ));
    }

    private static IResult BalanceTransfer(BalanceTransferRequest req, IAmortisationService svc)
    {
        if (!PayoffStrategies.All.Contains(req.Strategy))
            return Results.BadRequest(new { message = "Invalid strategy" });

        if (!Guid.TryParse(req.DebtId, out var debtId))
            return Results.BadRequest(new { message = "Invalid debt ID" });

        var inputs = ToInputs(req.Debts);
        var result = svc.SimulateBalanceTransfer(
            inputs, debtId,
            req.FeePercent, req.IntroMonths, req.IntroRate, req.AfterRate,
            req.Strategy, req.ExtraMonthlyPayment);

        return Results.Ok(new BalanceTransferResponse(
            result.TransferFee, result.NewBalance,
            result.BeforeTotalInterest, result.AfterTotalInterest,
            result.NetSaving, result.WorthIt,
            result.MonthsSaved, result.NewDebtFreeDate
        ));
    }

    private static IEnumerable<DebtInput> ToInputs(IEnumerable<ScenarioDebtInput> debts) =>
        debts.Select(d => new DebtInput(
            Guid.TryParse(d.Id, out var g) ? g : Guid.NewGuid(),
            d.Name, d.Balance, d.AnnualRate, d.MinimumPayment, d.SortOrder
        ));

    private static StrategySummaryResponse ToSummary(StrategySummary s) =>
        new(s.Strategy, s.Months, s.DebtFreeDate, s.TotalInterest, s.InterestSavedVsMinimums);
}
