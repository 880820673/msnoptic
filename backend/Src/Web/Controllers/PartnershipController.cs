using System.Text.RegularExpressions;
using Domain.Entities.Partnership;
using Domain.Exceptions;
using Infrastructure.Persistence.Context;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Web.Common;

namespace Web.Controllers;

public class PartnershipRequest
{
    public string BrandName { get; set; }
    public string ContactName { get; set; }
    public string PhoneNumber { get; set; }
    public string Email { get; set; }
    public string Website { get; set; }
    public string Instagram { get; set; }
    public string Category { get; set; }
    public string Message { get; set; }
}

[ApiController]
[Route("api/partnership")]
public class PartnershipController : ControllerBase
{
    private readonly ApplicationDbContext _db;

    public PartnershipController(ApplicationDbContext db)
    {
        _db = db;
    }

    [HttpPost]
    [AllowAnonymous]
    public async Task<IActionResult> Create([FromBody] PartnershipRequest request, CancellationToken ct)
    {
        if (request == null) throw new BadRequestEntityException("اطلاعات درخواست نامعتبر است");

        var brandName = (request.BrandName ?? string.Empty).Trim();
        var contactName = (request.ContactName ?? string.Empty).Trim();
        var phone = ContactValidation.NormalizePhone(request.PhoneNumber);
        var email = (request.Email ?? string.Empty).Trim();
        var website = (request.Website ?? string.Empty).Trim();
        var instagram = (request.Instagram ?? string.Empty).Trim();
        var category = (request.Category ?? string.Empty).Trim();
        var message = (request.Message ?? string.Empty).Trim();

        if (brandName.Length < 2 || brandName.Length > 100)
            throw new BadRequestEntityException("نام برند باید بین ۲ تا ۱۰۰ کاراکتر باشد");
        if (contactName.Length < 2 || contactName.Length > 100)
            throw new BadRequestEntityException("نام شخص رابط باید بین ۲ تا ۱۰۰ کاراکتر باشد");
        if (!Regex.IsMatch(phone, @"^0\d{9,10}$"))
            throw new BadRequestEntityException("شماره تماس معتبر وارد کنید (مثال: ۰۹۱۲۳۴۵۶۷۸۹ یا ۰۲۱۱۲۳۴۵۶۷۸)");
        if (email.Length > 120) throw new BadRequestEntityException("ایمیل حداکثر ۱۲۰ کاراکتر است");
        if (email.Length > 0 && !Regex.IsMatch(email, @"^[^@\s]+@[^@\s]+\.[^@\s]+$"))
            throw new BadRequestEntityException("فرمت ایمیل معتبر نیست");
        ValidateUrl(website, "وب‌سایت");
        ValidateUrl(instagram, "اینستاگرام");
        if (category.Length > 100) throw new BadRequestEntityException("دسته‌بندی همکاری حداکثر ۱۰۰ کاراکتر است");
        if (message.Length > 1000) throw new BadRequestEntityException("توضیحات درخواست حداکثر ۱۰۰۰ کاراکتر است");

        var brandKey = brandName.ToLower();
        var openDuplicate = await _db.BrandPartnership.AnyAsync(x =>
            x.PhoneNumber == phone &&
            x.BrandName.ToLower() == brandKey &&
            (x.Status == PartnershipStatus.New || x.Status == PartnershipStatus.InProgress), ct);
        if (openDuplicate)
            throw new BadRequestEntityException(
                "درخواست همکاری شما برای این برند قبلاً ثبت شده و در حال بررسی است");

        var entity = new BrandPartnership
        {
            BrandName = brandName,
            ContactName = contactName,
            PhoneNumber = phone,
            Email = email.Length == 0 ? null : email,
            Website = website.Length == 0 ? null : website,
            Instagram = instagram.Length == 0 ? null : instagram,
            Category = category.Length == 0 ? null : category,
            Message = message.Length == 0 ? null : message,
            Status = PartnershipStatus.New,
            Created = DateTime.Now
        };
        _db.BrandPartnership.Add(entity);
        await _db.SaveChangesAsync(ct);
        return Ok(new
        {
            id = entity.Id,
            message = "درخواست همکاری شما با موفقیت ثبت شد؛ کارشناسان ما به‌زودی با شما تماس می‌گیرند"
        });
    }

    private static void ValidateUrl(string url, string label)
    {
        if (url.Length > 300) throw new BadRequestEntityException($"لینک {label} حداکثر ۳۰۰ کاراکتر است");
        if (url.Length > 0 && !Regex.IsMatch(url, @"^https?://"))
            throw new BadRequestEntityException($"لینک {label} باید با http:// یا https:// شروع شود");
    }
}
