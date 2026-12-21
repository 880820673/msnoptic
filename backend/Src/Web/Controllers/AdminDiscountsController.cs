using System.Text.RegularExpressions;
using Domain.Entities.Marketing;
using Domain.Exceptions;
using Infrastructure.Persistence.Context;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Web.Common;

namespace Web.Controllers;

public class AdminDiscountRequest
{
    public string Code { get; set; }
    public string Description { get; set; }
    public int Type { get; set; } = (int)DiscountType.Percentage;
    public decimal Amount { get; set; }
    public decimal MinOrderAmount { get; set; }
    public int? MaxUses { get; set; }
    public DateTime? StartsAt { get; set; }
    public DateTime? EndsAt { get; set; }
    public bool IsActive { get; set; } = true;
}

[ApiController]
[Route("api/admin/discounts")]
[Authorize(Roles = "Admin")]
public class AdminDiscountsController : AdminApiControllerBase
{
    private readonly ApplicationDbContext _db;

    public AdminDiscountsController(ApplicationDbContext db)
    {
        _db = db;
    }

    [HttpGet]
    public async Task<IActionResult> Get(string? status, string? search, CancellationToken ct = default)
    {
        var all = await _db.DiscountCode.IgnoreQueryFilters().AsNoTracking()
            .Where(x => !x.IsDelete)
            .OrderByDescending(x => x.Id)
            .ToListAsync(ct);

        var now = DateTime.Now;
        var rows = all.Select(x => new { Entity = x, State = StatusOf(x, now) }).ToList();

        var counts = new
        {
            all = rows.Count,
            active = rows.Count(x => x.State == "active"),
            inactive = rows.Count(x => x.State == "inactive"),
            expired = rows.Count(x => x.State == "expired")
        };

        IEnumerable<(DiscountCode Entity, string State)> filtered = rows.Select(x => (x.Entity, x.State));
        var wanted = (status ?? "all").Trim().ToLowerInvariant();
        if (wanted is "active" or "inactive" or "expired")
            filtered = filtered.Where(x => x.State == wanted);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            filtered = filtered.Where(x => x.Entity.Code.ToLower().Contains(s) ||
                                           (x.Entity.Description != null && x.Entity.Description.ToLower().Contains(s)));
        }

        var items = filtered.Select(x => ToDto(x.Entity, x.State)).ToList();
        return Ok(new { counts, items });
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] AdminDiscountRequest request, CancellationToken ct)
    {
        var normalized = Validate(request, out var values);
        var code = normalized.Item1;
        var description = normalized.Item2;

        if (await _db.DiscountCode.IgnoreQueryFilters().AnyAsync(x => !x.IsDelete && x.Code == code, ct))
            throw new BadRequestEntityException("کد تخفیف تکراری است؛ کد دیگری انتخاب کنید");

        var entity = new DiscountCode
        {
            Code = code,
            Description = description,
            Type = values.Type,
            Amount = values.Amount,
            MinOrderAmount = values.MinOrderAmount,
            MaxUses = values.MaxUses,
            StartsAt = values.StartsAt,
            EndsAt = values.EndsAt,
            IsActive = request.IsActive,
            UsedCount = 0,
            Created = DateTime.Now,
            CreatedBy = CurrentUserId
        };
        _db.DiscountCode.Add(entity);
        await _db.SaveChangesAsync(ct);
        return Ok(new { id = entity.Id });
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, [FromBody] AdminDiscountRequest request, CancellationToken ct)
    {
        var entity = await _db.DiscountCode.IgnoreQueryFilters()
            .FirstOrDefaultAsync(x => x.Id == id && !x.IsDelete, ct);
        if (entity == null) throw new NotFoundEntityException("کد تخفیف مورد نظر یافت نشد");

        var normalized = Validate(request, out var values);
        var code = normalized.Item1;
        var description = normalized.Item2;

        if (await _db.DiscountCode.IgnoreQueryFilters()
                .AnyAsync(x => !x.IsDelete && x.Code == code && x.Id != id, ct))
            throw new BadRequestEntityException("کد تخفیف تکراری است؛ کد دیگری انتخاب کنید");
        if (values.MaxUses.HasValue && values.MaxUses.Value < entity.UsedCount)
            throw new BadRequestEntityException(
                $"این کد تاکنون {entity.UsedCount} بار استفاده شده؛ سقف استفاده نمی‌تواند کمتر از این مقدار باشد");

        entity.Code = code;
        entity.Description = description;
        entity.Type = values.Type;
        entity.Amount = values.Amount;
        entity.MinOrderAmount = values.MinOrderAmount;
        entity.MaxUses = values.MaxUses;
        entity.StartsAt = values.StartsAt;
        entity.EndsAt = values.EndsAt;
        entity.IsActive = request.IsActive;
        entity.LastModified = DateTime.Now;
        entity.LastModifiedBy = CurrentUserId;
        await _db.SaveChangesAsync(ct);
        return Ok(new { id = entity.Id });
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        var entity = await _db.DiscountCode.IgnoreQueryFilters()
            .FirstOrDefaultAsync(x => x.Id == id && !x.IsDelete, ct);
        if (entity == null) throw new NotFoundEntityException("کد تخفیف مورد نظر یافت نشد");
        entity.IsDelete = true;
        entity.LastModified = DateTime.Now;
        entity.LastModifiedBy = CurrentUserId;
        await _db.SaveChangesAsync(ct);
        return Ok(new { id = entity.Id });
    }

    public static string StatusOf(DiscountCode code, DateTime now)
    {
        if (code.EndsAt.HasValue && code.EndsAt.Value < now) return "expired";
        if (code.MaxUses.HasValue && code.UsedCount >= code.MaxUses.Value) return "expired";
        if (!code.IsActive) return "inactive";
        return "active";
    }

    private static (string Code, string Description) Validate(AdminDiscountRequest request,
        out (DiscountType Type, decimal Amount, decimal MinOrderAmount, int? MaxUses, DateTime? StartsAt, DateTime? EndsAt) values)
    {
        if (request == null) throw new BadRequestEntityException("اطلاعات کد تخفیف نامعتبر است");

        var code = ContactValidation.NormalizeCode(request.Code);
        if (!Regex.IsMatch(code, @"^[A-Z0-9_-]{3,30}$"))
            throw new BadRequestEntityException(
                "کد تخفیف باید ۳ تا ۳۰ کاراکتر و فقط شامل حروف انگلیسی، اعداد، خط تیره و زیرخط باشد");
        var description = (request.Description ?? string.Empty).Trim();
        if (description.Length > 300) throw new BadRequestEntityException("توضیحات حداکثر ۳۰۰ کاراکتر است");

        if (request.Type != (int)DiscountType.Percentage && request.Type != (int)DiscountType.FixedAmount)
            throw new BadRequestEntityException("نوع تخفیف معتبر نیست");
        var type = (DiscountType)request.Type;

        if (request.Amount <= 0) throw new BadRequestEntityException("مقدار تخفیف باید بیشتر از صفر باشد");
        if (type == DiscountType.Percentage && request.Amount > 100)
            throw new BadRequestEntityException("درصد تخفیف نمی‌تواند بیشتر از ۱۰۰ باشد");
        if (type == DiscountType.FixedAmount && request.Amount > 1_000_000_000m)
            throw new BadRequestEntityException("مبلغ تخفیف حداکثر ۱٬۰۰۰٬۰۰۰٬۰۰۰ تومان است");

        if (request.MinOrderAmount < 0) throw new BadRequestEntityException("حداقل مبلغ سفارش نمی‌تواند منفی باشد");
        if (request.MinOrderAmount > 1_000_000_000m)
            throw new BadRequestEntityException("حداقل مبلغ سفارش حداکثر ۱٬۰۰۰٬۰۰۰٬۰۰۰ تومان است");

        if (request.MaxUses.HasValue && (request.MaxUses.Value < 1 || request.MaxUses.Value > 1_000_000))
            throw new BadRequestEntityException("سقف استفاده باید بین ۱ تا ۱٬۰۰۰٬۰۰۰ باشد");
        if (request.StartsAt.HasValue && request.EndsAt.HasValue && request.EndsAt.Value <= request.StartsAt.Value)
            throw new BadRequestEntityException("تاریخ پایان باید بعد از تاریخ شروع باشد");

        values = (type, request.Amount, request.MinOrderAmount, request.MaxUses, request.StartsAt, request.EndsAt);
        return (code, description);
    }

    private static object ToDto(DiscountCode c, string state)
    {
        return new
        {
            c.Id,
            c.Code,
            c.Description,
            type = (int)c.Type,
            typeName = c.Type == DiscountType.Percentage ? "درصدی" : "مبلغ ثابت",
            c.Amount,
            c.MinOrderAmount,
            c.MaxUses,
            c.UsedCount,
            remainingUses = c.MaxUses.HasValue ? Math.Max(0, c.MaxUses.Value - c.UsedCount) : (int?)null,
            c.StartsAt,
            c.EndsAt,
            c.IsActive,
            state,
            c.Created,
            c.LastModified
        };
    }
}
