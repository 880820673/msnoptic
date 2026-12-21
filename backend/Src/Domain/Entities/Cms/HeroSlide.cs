using Domain.Entities.Base;

namespace Domain.Entities.Cms;

public static class HeroSlideDefaults
{
    public const string TitleLight = "نگاهت را";
    public const string TitleAccent = "قاب بگیر";
    public const string Subtitle = "فریم‌های اورجینال برندهای لوکس؛ انتخاب دقیق، ضمانت اصالت و تست مجازی روی چهرهٔ تو.";
    public const string Position = "50% 30%";

    public static readonly (string Image, string Alt, string Position, string Tagline)[] Slides =
    {
        ("cat-special.png", "مدل با عینک آفتابی بزرگ از کالکشن عینک مهندس", "60% 32%", "The Statement Edit"),
        ("hero-amber.jpg", "مدل با عینک آفتابی کهربایی در نور طلایی غروب", "57% 30%", "Golden Hour"),
        ("cat-nature.png", "مدل با فریم خلبانی از کالکشن عینک مهندس", "60% 22%", "The Aviator Edit"),
        ("hero-man.jpg", "آقای با عینک طبی طلایی از کالکشن عینک مهندس", "56% 20%", "The Tailor Edit")
    };
}

public class HeroSlide : BaseAuditableEntity
{
    /// <summary>File name inside the site images folder (wwwroot/images/site).</summary>
    public string Image { get; set; }
    public string Alt { get; set; }
    /// <summary>CSS object-position value, e.g. "60% 32%".</summary>
    public string Position { get; set; }
    public string TitleLight { get; set; }
    public string TitleAccent { get; set; }
    public string Tagline { get; set; }
    public string Subtitle { get; set; }
    public int SortOrder { get; set; }
    public bool IsActive { get; set; } = true;

    public static List<HeroSlide> CreateDefaults()
    {
        var now = DateTime.Now;
        var list = new List<HeroSlide>();
        for (var i = 0; i < HeroSlideDefaults.Slides.Length; i++)
        {
            var s = HeroSlideDefaults.Slides[i];
            list.Add(new HeroSlide
            {
                Image = s.Image,
                Alt = s.Alt,
                Position = s.Position,
                TitleLight = HeroSlideDefaults.TitleLight,
                TitleAccent = HeroSlideDefaults.TitleAccent,
                Tagline = s.Tagline,
                Subtitle = HeroSlideDefaults.Subtitle,
                SortOrder = i + 1,
                IsActive = true,
                Created = now
            });
        }
        return list;
    }
}
