using Domain.Entities.Settings;
using Domain.Exceptions;
using Infrastructure.Persistence.Context;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Web.Common;

namespace Web.Controllers;

[ApiController]
[Route("api/admin/settings")]
[Authorize(Roles = "Admin")]
public class AdminSettingsController : AdminApiControllerBase
{
    private readonly ApplicationDbContext _db;

    public AdminSettingsController(ApplicationDbContext db)
    {
        _db = db;
    }

    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        var setting = await _db.SiteSetting.OrderBy(x => x.Id).FirstOrDefaultAsync(ct);
        if (setting == null)
        {
            setting = SiteSetting.CreateDefault();
            _db.SiteSetting.Add(setting);
            await _db.SaveChangesAsync(ct);
        }
        setting.ApplyDefaults();
        return Ok(SiteSettingsController.ToDto(setting));
    }

    [HttpPut]
    public async Task<IActionResult> Update([FromBody] SiteSettingDto request, CancellationToken ct)
    {
        if (request == null) throw new BadRequestEntityException("اطلاعات تنظیمات نامعتبر است");

        var siteName = (request.SiteName ?? string.Empty).Trim();
        var brandNameFa = (request.BrandNameFa ?? string.Empty).Trim();
        var phone = ContactValidation.NormalizePhone(request.Phone);
        var email = (request.Email ?? string.Empty).Trim();
        var address = (request.Address ?? string.Empty).Trim();
        var workingHours = (request.WorkingHours ?? string.Empty).Trim();
        var instagram = (request.InstagramUrl ?? string.Empty).Trim();
        var telegram = (request.TelegramUrl ?? string.Empty).Trim();
        var whatsapp = (request.WhatsappUrl ?? string.Empty).Trim();
        var youtube = (request.YoutubeUrl ?? string.Empty).Trim();
        var footerAbout = (request.FooterAbout ?? string.Empty).Trim();
        var announcement = (request.AnnouncementText ?? string.Empty).Trim();
        var newsletterTitle = (request.NewsletterTitle ?? string.Empty).Trim();
        var newsletterText = (request.NewsletterText ?? string.Empty).Trim();
        var shippingNote = (request.ShippingNote ?? string.Empty).Trim();

        if (siteName.Length == 0) throw new BadRequestEntityException("نام سایت الزامی است");
        if (siteName.Length > 100) throw new BadRequestEntityException("نام سایت حداکثر ۱۰۰ کاراکتر است");
        if (brandNameFa.Length == 0) throw new BadRequestEntityException("نام فارسی برند الزامی است");
        if (brandNameFa.Length > 100) throw new BadRequestEntityException("نام فارسی برند حداکثر ۱۰۰ کاراکتر است");
        if (!System.Text.RegularExpressions.Regex.IsMatch(phone, @"^0\d{9,10}$"))
            throw new BadRequestEntityException("شماره تماس معتبر وارد کنید (مثال: ۰۹۱۵۳۰۳۴۳۵۵ یا ۰۲۱۱۲۳۴۵۶۷۸)");
        if (email.Length > 120) throw new BadRequestEntityException("ایمیل حداکثر ۱۲۰ کاراکتر است");
        if (email.Length > 0 && !System.Text.RegularExpressions.Regex.IsMatch(email, @"^[^@\s]+@[^@\s]+\.[^@\s]+$"))
            throw new BadRequestEntityException("فرمت ایمیل معتبر نیست");
        if (address.Length > 300) throw new BadRequestEntityException("نشانی حداکثر ۳۰۰ کاراکتر است");
        if (workingHours.Length > 120) throw new BadRequestEntityException("ساعات کاری حداکثر ۱۲۰ کاراکتر است");
        ValidateUrl(instagram, "اینستاگرام");
        ValidateUrl(telegram, "تلگرام");
        ValidateUrl(whatsapp, "واتساپ");
        ValidateUrl(youtube, "یوتیوب");
        if (footerAbout.Length > 600) throw new BadRequestEntityException("معرفی کوتاه فوتر حداکثر ۶۰۰ کاراکتر است");
        if (announcement.Length > 200) throw new BadRequestEntityException("متن اعلان بالای سایت حداکثر ۲۰۰ کاراکتر است");
        if (newsletterTitle.Length > 120) throw new BadRequestEntityException("عنوان خبرنامه حداکثر 120 کاراکتر است");
        if (newsletterText.Length > 500) throw new BadRequestEntityException("متن خبرنامه حداکثر ۵۰۰ کاراکتر است");
        if (shippingNote.Length > 300) throw new BadRequestEntityException("یادداشت ارسال حداکثر ۳۰۰ کاراکتر است");

        var setting = await _db.SiteSetting.OrderBy(x => x.Id).FirstOrDefaultAsync(ct);
        if (setting == null)
        {
            setting = SiteSetting.CreateDefault();
            setting.Created = DateTime.Now;
            setting.CreatedBy = CurrentUserId;
            _db.SiteSetting.Add(setting);
        }

        setting.SiteName = siteName;
        setting.BrandNameFa = brandNameFa;
        setting.Phone = phone;
        setting.Email = email;
        setting.Address = address;
        setting.WorkingHours = workingHours;
        setting.InstagramUrl = instagram;
        setting.TelegramUrl = telegram;
        setting.WhatsappUrl = whatsapp;
        setting.YoutubeUrl = youtube;
        setting.FooterAbout = footerAbout;
        setting.AnnouncementText = announcement;
        setting.NewsletterTitle = newsletterTitle;
        setting.NewsletterText = newsletterText;
        setting.ShippingNote = shippingNote;
        setting.LastModified = DateTime.Now;
        setting.LastModifiedBy = CurrentUserId;
        await _db.SaveChangesAsync(ct);
        return Ok(SiteSettingsController.ToDto(setting));
    }

    private static void ValidateUrl(string url, string label)
    {
        if (url.Length > 300) throw new BadRequestEntityException($"لینک {label} حداکثر ۳۰۰ کاراکتر است");
        if (url.Length > 0 && !System.Text.RegularExpressions.Regex.IsMatch(url, @"^https?://"))
            throw new BadRequestEntityException($"لینک {label} باید با http:// یا https:// شروع شود");
    }
}
