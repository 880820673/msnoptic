using Domain.Entities.Marketing;
using Infrastructure.Persistence.Context;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Web.Common;

namespace Web.Controllers;

public class DiscountValidateRequest
{
    public string Code { get; set; }
    public decimal SubTotal { get; set; }
}

[ApiController]
[Route("api/discounts")]
public class DiscountsController : ControllerBase
{
    private readonly ApplicationDbContext _db;

    public DiscountsController(ApplicationDbContext db)
    {
        _db = db;
    }

    [HttpPost("validate")]
    [AllowAnonymous]
    public async Task<IActionResult> Validate([FromBody] DiscountValidateRequest request, CancellationToken ct)
    {
        var code = ContactValidation.NormalizeCode(request?.Code);
        var subTotal = request?.SubTotal ?? 0;
        if (string.IsNullOrWhiteSpace(code))
            return Ok(new { valid = false, code = "", message = "کد تخفیف را وارد کنید" });
        if (subTotal <= 0)
            return Ok(new { valid = false, code, message = "سبد خرید شما خالی است" });

        var discount = await _db.DiscountCode.AsNoTracking().FirstOrDefaultAsync(x => x.Code == code, ct);
        var (ok, message) = Evaluate(discount, subTotal);
        if (!ok) return Ok(new { valid = false, code, message });

        var discountAmount = discount.CalculateDiscount(subTotal);
        return Ok(new
        {
            valid = true,
            code = discount.Code,
            message = $"کد تخفیف {discount.Code} اعمال شد",
            discount = discountAmount,
            type = (int)discount.Type,
            amount = discount.Amount
        });
    }

    public static (bool ok, string message) Evaluate(DiscountCode discount, decimal subTotal)
    {
        if (discount == null) return (false, "کد تخفیف وارد شده معتبر نیست");
        if (!discount.IsActive) return (false, "کد تخفیف وارد شده غیرفعال است");
        var now = DateTime.Now;
        if (discount.StartsAt.HasValue && now < discount.StartsAt.Value)
            return (false, "زمان استفاده از این کد تخفیف هنوز فرا نرسیده است");
        if (discount.EndsAt.HasValue && now > discount.EndsAt.Value)
            return (false, "مهلت استفاده از این کد تخفیف به پایان رسیده است");
        if (discount.MaxUses.HasValue && discount.UsedCount >= discount.MaxUses.Value)
            return (false, "ظرفیت استفاده از این کد تخفیف تکمیل شده است");
        if (discount.MinOrderAmount > 0 && subTotal < discount.MinOrderAmount)
            return (false, $"حداقل مبلغ سفارش برای استفاده از این کد {discount.MinOrderAmount:N0} تومان است");
        if (discount.CalculateDiscount(subTotal) <= 0)
            return (false, "این کد تخفیف برای مبلغ سبد خرید شما قابل اعمال نیست");
        return (true, string.Empty);
    }
}
