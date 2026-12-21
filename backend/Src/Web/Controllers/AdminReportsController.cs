using System.Globalization;
using Domain.Enums;
using Infrastructure.Persistence.Context;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Web.Controllers;

[ApiController]
[Route("api/admin/reports")]
[Authorize(Roles = "Admin")]
public class AdminReportsController : AdminApiControllerBase
{
    private readonly ApplicationDbContext _db;

    private static readonly string[] PersianMonths =
    {
        "فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور",
        "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"
    };

    public AdminReportsController(ApplicationDbContext db)
    {
        _db = db;
    }

    [HttpGet("financial")]
    public async Task<IActionResult> Financial(string? range, CancellationToken ct = default)
    {
        var now = DateTime.Now;
        var wanted = (range ?? "all").Trim().ToLowerInvariant();
        DateTime? from = wanted switch
        {
            "today" => DateTime.Today,
            "7d" => DateTime.Today.AddDays(-6),
            "30d" => DateTime.Today.AddDays(-29),
            "month" => new DateTime(now.Year, now.Month, 1),
            "year" => new DateTime(now.Year, 1, 1),
            _ => null
        };

        var allOrders = await _db.Order.AsNoTracking()
            .Include(x => x.DeliveryMethod)
            .Include(x => x.OrderItems)
            .ToListAsync(ct);

        var rangeQuery = allOrders.AsEnumerable();
        if (from.HasValue) rangeQuery = rangeQuery.Where(x => x.Created >= from.Value);
        var orders = rangeQuery.OrderByDescending(x => x.Created).ToList();
        var paidOrders = orders.Where(x => x.IsFinally).ToList();

        var grossSales = paidOrders.Sum(x => x.SubTotal);
        var discountTotal = paidOrders.Sum(x => x.DiscountAmount);
        var shippingTotal = paidOrders.Sum(x => x.DeliveryMethod?.Price ?? 0);
        var netRevenue = paidOrders.Sum(x => x.GetOriginalTotal());

        var summary = new
        {
            grossSales,
            discountTotal,
            shippingTotal,
            netRevenue,
            averageOrderValue = paidOrders.Count > 0 ? Math.Round(netRevenue / paidOrders.Count, 0) : 0m,
            paidOrders = paidOrders.Count,
            totalOrders = orders.Count,
            pendingOrders = orders.Count(x => x.OrderStatus == OrderStatus.Pending && !x.IsFinally),
            itemsSold = paidOrders.Sum(x => x.OrderItems.Sum(i => i.Quantity)),
            ordersWithDiscount = paidOrders.Count(x => x.DiscountAmount > 0)
        };

        var byStatus = orders
            .GroupBy(x => x.OrderStatus)
            .OrderBy(g => (int)g.Key)
            .Select(g => new
            {
                status = (int)g.Key,
                statusName = g.Key.ToString(),
                count = g.Count(),
                revenue = g.Where(x => x.IsFinally).Sum(x => x.GetOriginalTotal())
            })
            .ToList();

        var byDelivery = orders
            .GroupBy(x => new
            {
                Id = x.DeliveryMethodId,
                Name = x.DeliveryMethod?.ShortName ?? "نامشخص"
            })
            .Select(g => new
            {
                id = g.Key.Id,
                shortName = g.Key.Name,
                count = g.Count(),
                paidOrders = g.Count(x => x.IsFinally),
                revenue = g.Where(x => x.IsFinally).Sum(x => x.GetOriginalTotal())
            })
            .OrderByDescending(x => x.revenue)
            .ThenByDescending(x => x.count)
            .ToList();

        // Last 6 months (including current), independent of the selected range.
        var calendar = new PersianCalendar();
        var monthStart = new DateTime(now.Year, now.Month, 1);
        var monthly = new List<object>();
        for (var i = 5; i >= 0; i--)
        {
            var start = monthStart.AddMonths(-i);
            var end = start.AddMonths(1);
            var monthOrders = allOrders.Where(x => x.Created >= start && x.Created < end).ToList();
            var monthPaid = monthOrders.Where(x => x.IsFinally).ToList();
            var pcYear = calendar.GetYear(start);
            var pcMonth = calendar.GetMonth(start);
            monthly.Add(new
            {
                key = start.ToString("yyyy-MM"),
                label = PersianMonths[Math.Clamp(pcMonth - 1, 0, 11)] + " " + ToPersianDigits(pcYear.ToString()),
                orders = monthOrders.Count,
                paidOrders = monthPaid.Count,
                revenue = monthPaid.Sum(x => x.GetOriginalTotal())
            });
        }

        var topProducts = paidOrders
            .SelectMany(o => o.OrderItems.Select(i => new
            {
                ProductId = i.ItemOrdered?.ProductItemId,
                Title = i.ItemOrdered?.ProductName ?? "محصول نامشخص",
                Brand = i.ItemOrdered?.ProductBrandName,
                i.Quantity,
                i.Price
            }))
            .GroupBy(x => new { x.ProductId, x.Title, x.Brand })
            .Select(g => new
            {
                productId = g.Key.ProductId,
                title = g.Key.Title,
                brandName = g.Key.Brand,
                quantity = g.Sum(x => x.Quantity),
                revenue = g.Sum(x => x.Price * x.Quantity)
            })
            .OrderByDescending(x => x.revenue)
            .ThenByDescending(x => x.quantity)
            .Take(8)
            .ToList();

        var discountUsage = paidOrders
            .Where(x => !string.IsNullOrWhiteSpace(x.DiscountCode))
            .GroupBy(x => x.DiscountCode.Trim().ToUpperInvariant())
            .Select(g => new
            {
                code = g.Key,
                orders = g.Count(),
                discountTotal = g.Sum(x => x.DiscountAmount),
                revenue = g.Sum(x => x.GetOriginalTotal())
            })
            .OrderByDescending(x => x.orders)
            .ThenByDescending(x => x.discountTotal)
            .ToList();

        var recentPaidOrders = paidOrders
            .OrderByDescending(x => x.Created)
            .Take(8)
            .Select(x => new
            {
                x.Id,
                x.BuyerPhoneNumber,
                x.Created,
                x.SubTotal,
                x.DiscountCode,
                x.DiscountAmount,
                shipping = x.DeliveryMethod?.Price ?? 0,
                total = x.GetOriginalTotal(),
                status = (int)x.OrderStatus,
                statusName = x.OrderStatus.ToString()
            })
            .ToList();

        return Ok(new
        {
            range = wanted,
            from,
            generatedAt = now,
            summary,
            byStatus,
            byDelivery,
            monthly,
            topProducts,
            discountUsage,
            recentPaidOrders
        });
    }

    private static string ToPersianDigits(string value)
    {
        const string persian = "۰۱۲۳۴۵۶۷۸۹";
        var chars = value.ToCharArray();
        for (var i = 0; i < chars.Length; i++)
        {
            if (chars[i] >= '0' && chars[i] <= '9') chars[i] = persian[chars[i] - '0'];
        }
        return new string(chars);
    }
}
