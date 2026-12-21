using Domain.Entities.Base;

namespace Domain.Entities.Settings;

public static class SiteSettingDefaults
{
    public const string SiteName = "MSN OPTIC";
    public const string BrandNameFa = "عینک مهندس";
    public const string Phone = "09153034355";
    public const string Email = "info@msnoptic.com";
    public const string Address = "تهران، فروشگاه عینک مهندس";
    public const string WorkingHours = "هر روز، ۱۰ صبح تا ۹ شب";
    public const string InstagramUrl = "https://instagram.com/msnoptic";
    public const string TelegramUrl = "https://t.me/msnoptic";
    public const string WhatsappUrl = "https://wa.me/989153034355";
    public const string YoutubeUrl = "https://youtube.com/@msnoptic";
    public const string FooterAbout =
        "فروشگاه تخصصی عینک؛ جایی که وضوح دید با طراحی اصیل و استایل شخصی گره می‌خورد. فریم‌های اورجینال برندهای معتبر، همراه با تست فریم مجازی روی چهره شما، ضمانت اصالت و ارسال سریع به سراسر کشور.";
    public const string AnnouncementText = "کد تخفیف MSN20 — ۲۰٪ تخفیف اولین خرید";
    public const string NewsletterTitle = "اولین نفری باشید که کالکشن‌های تازه را می‌بیند";
    public const string NewsletterText =
        "هر هفته یک ایمیل کوتاه درباره فریم‌های تازه، تخفیف‌های ویژه و راهنمای انتخاب فریم مناسب فرم صورتتان.";
    public const string ShippingNote = "ارسال سریع به سراسر کشور؛ تحویل ۱ تا ۴ روز کاری";
}

public class SiteSetting : BaseAuditableEntity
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

    public static SiteSetting CreateDefault()
    {
        var now = DateTime.Now;
        return new SiteSetting
        {
            SiteName = SiteSettingDefaults.SiteName,
            BrandNameFa = SiteSettingDefaults.BrandNameFa,
            Phone = SiteSettingDefaults.Phone,
            Email = SiteSettingDefaults.Email,
            Address = SiteSettingDefaults.Address,
            WorkingHours = SiteSettingDefaults.WorkingHours,
            InstagramUrl = SiteSettingDefaults.InstagramUrl,
            TelegramUrl = SiteSettingDefaults.TelegramUrl,
            WhatsappUrl = SiteSettingDefaults.WhatsappUrl,
            YoutubeUrl = SiteSettingDefaults.YoutubeUrl,
            FooterAbout = SiteSettingDefaults.FooterAbout,
            AnnouncementText = SiteSettingDefaults.AnnouncementText,
            NewsletterTitle = SiteSettingDefaults.NewsletterTitle,
            NewsletterText = SiteSettingDefaults.NewsletterText,
            ShippingNote = SiteSettingDefaults.ShippingNote,
            Created = now
        };
    }

    public void ApplyDefaults()
    {
        SiteName ??= SiteSettingDefaults.SiteName;
        BrandNameFa ??= SiteSettingDefaults.BrandNameFa;
        Phone ??= SiteSettingDefaults.Phone;
        Email ??= SiteSettingDefaults.Email;
        Address ??= SiteSettingDefaults.Address;
        WorkingHours ??= SiteSettingDefaults.WorkingHours;
        InstagramUrl ??= SiteSettingDefaults.InstagramUrl;
        TelegramUrl ??= SiteSettingDefaults.TelegramUrl;
        WhatsappUrl ??= SiteSettingDefaults.WhatsappUrl;
        YoutubeUrl ??= SiteSettingDefaults.YoutubeUrl;
        FooterAbout ??= SiteSettingDefaults.FooterAbout;
        AnnouncementText ??= SiteSettingDefaults.AnnouncementText;
        NewsletterTitle ??= SiteSettingDefaults.NewsletterTitle;
        NewsletterText ??= SiteSettingDefaults.NewsletterText;
        ShippingNote ??= SiteSettingDefaults.ShippingNote;
    }
}
