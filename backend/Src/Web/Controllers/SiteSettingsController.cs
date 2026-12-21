using Domain.Entities.Settings;
using Infrastructure.Persistence.Context;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Web.Controllers;

public class SiteSettingDto
{
    public string SiteName { get; set; }
    public string BrandNameFa { get; set; }
    public string Phone { get; set; }
    public string Email { get; set; }
    public string Address { get; set; }
    public string WorkingHours { get; set; }
    public string InstagramUrl { get; set; }
    public string TelegramUrl { get; set; }
    public string WhatsappUrl { get; set; }
    public string YoutubeUrl { get; set; }
    public string FooterAbout { get; set; }
    public string AnnouncementText { get; set; }
    public string NewsletterTitle { get; set; }
    public string NewsletterText { get; set; }
    public string ShippingNote { get; set; }
}

[ApiController]
[Route("api/site-settings")]
public class SiteSettingsController : ControllerBase
{
    private readonly ApplicationDbContext _db;

    public SiteSettingsController(ApplicationDbContext db)
    {
        _db = db;
    }

    [HttpGet]
    [AllowAnonymous]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        var setting = await GetOrCreateAsync(ct);
        return Ok(ToDto(setting));
    }

    internal async Task<SiteSetting> GetOrCreateAsync(CancellationToken ct)
    {
        var setting = await _db.SiteSetting.OrderBy(x => x.Id).FirstOrDefaultAsync(ct);
        if (setting != null) return setting;
        setting = SiteSetting.CreateDefault();
        _db.SiteSetting.Add(setting);
        await _db.SaveChangesAsync(ct);
        return setting;
    }

    internal static SiteSettingDto ToDto(SiteSetting s)
    {
        return new SiteSettingDto
        {
            SiteName = s.SiteName,
            BrandNameFa = s.BrandNameFa,
            Phone = s.Phone,
            Email = s.Email,
            Address = s.Address,
            WorkingHours = s.WorkingHours,
            InstagramUrl = s.InstagramUrl,
            TelegramUrl = s.TelegramUrl,
            WhatsappUrl = s.WhatsappUrl,
            YoutubeUrl = s.YoutubeUrl,
            FooterAbout = s.FooterAbout,
            AnnouncementText = s.AnnouncementText,
            NewsletterTitle = s.NewsletterTitle,
            NewsletterText = s.NewsletterText,
            ShippingNote = s.ShippingNote
        };
    }
}
