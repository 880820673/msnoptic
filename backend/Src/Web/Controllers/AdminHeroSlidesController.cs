using System.Text.RegularExpressions;
using Domain.Entities.Cms;
using Domain.Exceptions;
using Infrastructure.Persistence.Context;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Web.Controllers;

public class AdminHeroSlideRequest
{
    public string Image { get; set; } = string.Empty;
    public string Alt { get; set; } = string.Empty;
    public string Position { get; set; } = string.Empty;
    public string TitleLight { get; set; } = string.Empty;
    public string TitleAccent { get; set; } = string.Empty;
    public string Tagline { get; set; } = string.Empty;
    public string Subtitle { get; set; } = string.Empty;
    public int SortOrder { get; set; }
    public bool IsActive { get; set; } = true;
}

public class AdminHeroReorderRequest
{
    public List<int> Ids { get; set; } = new();
}

[ApiController]
[Route("api/admin/hero-slides")]
[Authorize(Roles = "Admin")]
public class AdminHeroSlidesController : AdminApiControllerBase
{
    private static readonly Regex ImageNameRegex = new(@"^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$", RegexOptions.Compiled);
    private static readonly Regex PositionTokenRegex = new(@"^(?:(?:100|[1-9]?\d)%|left|right|center|top|bottom)$", RegexOptions.Compiled | RegexOptions.IgnoreCase);

    private static readonly Dictionary<string, string[]> AllowedImageTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        [".jpg"] = new[] { "image/jpeg", "image/jpg" },
        [".jpeg"] = new[] { "image/jpeg", "image/jpg" },
        [".png"] = new[] { "image/png" },
        [".webp"] = new[] { "image/webp" },
        [".gif"] = new[] { "image/gif" }
    };
    private const long MaxImageBytes = 5 * 1024 * 1024;

    private readonly ApplicationDbContext _db;
    private readonly IConfiguration _configuration;
    private readonly IWebHostEnvironment _environment;

    public AdminHeroSlidesController(ApplicationDbContext db, IConfiguration configuration, IWebHostEnvironment environment)
    {
        _db = db;
        _configuration = configuration;
        _environment = environment;
    }

    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        var slides = await _db.HeroSlide.AsNoTracking()
            .OrderBy(x => x.SortOrder).ThenBy(x => x.Id)
            .ToListAsync(ct);

        return Ok(new
        {
            counts = new
            {
                all = slides.Count,
                active = slides.Count(x => x.IsActive),
                inactive = slides.Count(x => !x.IsActive)
            },
            items = slides.Select(ToDto).ToList()
        });
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] AdminHeroSlideRequest request, CancellationToken ct)
    {
        var values = Validate(request);
        var maxOrder = await _db.HeroSlide.IgnoreQueryFilters()
            .Where(x => !x.IsDelete)
            .MaxAsync(x => (int?)x.SortOrder, ct) ?? 0;

        var entity = new HeroSlide
        {
            Image = values.Image,
            Alt = values.Alt,
            Position = values.Position,
            TitleLight = values.TitleLight,
            TitleAccent = values.TitleAccent,
            Tagline = values.Tagline,
            Subtitle = values.Subtitle,
            SortOrder = request.SortOrder > 0 ? request.SortOrder : maxOrder + 1,
            IsActive = request.IsActive,
            Created = DateTime.Now,
            CreatedBy = CurrentUserId
        };
        _db.HeroSlide.Add(entity);
        await _db.SaveChangesAsync(ct);
        return Ok(new { id = entity.Id });
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, [FromBody] AdminHeroSlideRequest request, CancellationToken ct)
    {
        var entity = await _db.HeroSlide.IgnoreQueryFilters()
            .FirstOrDefaultAsync(x => x.Id == id && !x.IsDelete, ct);
        if (entity == null) throw new NotFoundEntityException("اسلاید مورد نظر یافت نشد");

        var values = Validate(request);
        entity.Image = values.Image;
        entity.Alt = values.Alt;
        entity.Position = values.Position;
        entity.TitleLight = values.TitleLight;
        entity.TitleAccent = values.TitleAccent;
        entity.Tagline = values.Tagline;
        entity.Subtitle = values.Subtitle;
        entity.SortOrder = request.SortOrder;
        entity.IsActive = request.IsActive;
        entity.LastModified = DateTime.Now;
        entity.LastModifiedBy = CurrentUserId;
        await _db.SaveChangesAsync(ct);
        return Ok(new { id = entity.Id });
    }

    [HttpPost("reorder")]
    public async Task<IActionResult> Reorder([FromBody] AdminHeroReorderRequest request, CancellationToken ct)
    {
        if (request?.Ids == null || request.Ids.Count == 0 || request.Ids.Distinct().Count() != request.Ids.Count)
            throw new BadRequestEntityException("ترتیب ارسالی اسلایدها نامعتبر است");

        var slides = await _db.HeroSlide.IgnoreQueryFilters()
            .Where(x => !x.IsDelete)
            .OrderBy(x => x.SortOrder).ThenBy(x => x.Id)
            .ToListAsync(ct);

        if (request.Ids.Any(id => slides.All(x => x.Id != id)))
            throw new BadRequestEntityException("یکی از اسلایدهای انتخابی یافت نشد");

        var order = 1;
        foreach (var id in request.Ids)
        {
            var slide = slides.First(x => x.Id == id);
            slide.SortOrder = order++;
            slide.LastModified = DateTime.Now;
            slide.LastModifiedBy = CurrentUserId;
        }
        foreach (var slide in slides.Where(x => !request.Ids.Contains(x.Id)))
        {
            slide.SortOrder = order++;
            slide.LastModified = DateTime.Now;
            slide.LastModifiedBy = CurrentUserId;
        }
        await _db.SaveChangesAsync(ct);
        return Ok(new { count = slides.Count });
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        var entity = await _db.HeroSlide.IgnoreQueryFilters()
            .FirstOrDefaultAsync(x => x.Id == id && !x.IsDelete, ct);
        if (entity == null) throw new NotFoundEntityException("اسلاید مورد نظر یافت نشد");
        entity.IsDelete = true;
        entity.LastModified = DateTime.Now;
        entity.LastModifiedBy = CurrentUserId;
        await _db.SaveChangesAsync(ct);
        return Ok(new { id = entity.Id });
    }

    [HttpPost("upload-image")]
    [RequestSizeLimit(8 * 1024 * 1024)]
    [RequestFormLimits(MultipartBodyLengthLimit = 8 * 1024 * 1024)]
    public async Task<IActionResult> UploadImage(IFormFile file, CancellationToken ct)
    {
        if (file == null || file.Length == 0)
            throw new BadRequestEntityException("فایل تصویر انتخاب نشده است");
        if (file.Length > MaxImageBytes)
            throw new BadRequestEntityException("حجم تصویر نباید بیشتر از ۵ مگابایت باشد");

        var ext = Path.GetExtension(file.FileName ?? string.Empty);
        if (string.IsNullOrEmpty(ext) || !AllowedImageTypes.ContainsKey(ext))
            throw new BadRequestEntityException("فرمت تصویر باید JPG، PNG، WebP یا GIF باشد");

        await using (var stream = file.OpenReadStream())
        {
            var header = new byte[12];
            var read = await stream.ReadAsync(header.AsMemory(0, header.Length), ct);
            if (read < 4 || !HasValidImageSignature(header, ext))
                throw new BadRequestEntityException("محتوای فایل با فرمت تصویر همخوانی ندارد");
        }

        var folder = SiteImagesFolder();
        Directory.CreateDirectory(folder);
        var fileName = $"hero-{Guid.NewGuid():N}{ext.ToLowerInvariant()}";
        await using (var target = System.IO.File.Create(Path.Combine(folder, fileName)))
        {
            await file.CopyToAsync(target, ct);
        }

        return Ok(new { image = fileName, imageUrl = SiteImageUrl(_configuration, fileName) });
    }

    private static bool HasValidImageSignature(byte[] header, string ext)
    {
        return ext.ToLowerInvariant() switch
        {
            ".jpg" or ".jpeg" => header[0] == 0xFF && header[1] == 0xD8 && header[2] == 0xFF,
            ".png" => header[0] == 0x89 && header[1] == 0x50 && header[2] == 0x4E && header[3] == 0x47,
            ".gif" => header[0] == 0x47 && header[1] == 0x49 && header[2] == 0x46 && header[3] == 0x38,
            ".webp" => header[0] == 0x52 && header[1] == 0x49 && header[2] == 0x46 && header[3] == 0x46 &&
                       header[8] == 0x57 && header[9] == 0x45 && header[10] == 0x42 && header[11] == 0x50,
            _ => false
        };
    }

    private string SiteImagesFolder()
    {
        var webRoot = string.IsNullOrWhiteSpace(_environment.WebRootPath)
            ? Path.Combine(_environment.ContentRootPath, "wwwroot")
            : _environment.WebRootPath;
        var relativeFolder = (_configuration["LocationImages:SiteImageLocation"] ?? "images/site/")
            .Trim('/').Replace('/', Path.DirectorySeparatorChar);
        return Path.Combine(webRoot, relativeFolder);
    }

    public static string SiteImageUrl(IConfiguration configuration, string image)
    {
        if (string.IsNullOrWhiteSpace(image)) return null;
        if (image.StartsWith("http://") || image.StartsWith("https://")) return image;
        var backend = (configuration["BackendUrl"] ?? string.Empty).TrimEnd('/');
        var location = (configuration["LocationImages:SiteImageLocation"] ?? "images/site/").Trim('/');
        return $"{backend}/{location}/{Uri.EscapeDataString(image)}";
    }

    private static (string Image, string Alt, string Position, string TitleLight, string TitleAccent, string Tagline, string Subtitle) Validate(AdminHeroSlideRequest request)
    {
        if (request == null) throw new BadRequestEntityException("اطلاعات اسلاید نامعتبر است");

        var image = (request.Image ?? string.Empty).Trim();
        if (image.Length == 0) throw new BadRequestEntityException("نام فایل تصویر الزامی است");
        if (image.Contains("..") || !ImageNameRegex.IsMatch(image))
            throw new BadRequestEntityException("نام فایل تصویر نامعتبر است؛ فقط حروف انگلیسی، عدد، نقطه، خط تیره و زیرخط مجاز است");

        var alt = (request.Alt ?? string.Empty).Trim();
        if (alt.Length == 0) throw new BadRequestEntityException("متن جایگزین تصویر (ALT) الزامی است");
        if (alt.Length > 200) throw new BadRequestEntityException("متن جایگزین تصویر حداکثر ۲۰۰ کاراکتر است");

        var position = (request.Position ?? string.Empty).Trim();
        if (position.Length == 0) position = HeroSlideDefaults.Position;
        if (position.Length > 40) throw new BadRequestEntityException("موقعیت تصویر حداکثر ۴۰ کاراکتر است");
        var tokens = position.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        if (tokens.Length is < 1 or > 2 || tokens.Any(t => !PositionTokenRegex.IsMatch(t)))
            throw new BadRequestEntityException("موقعیت تصویر نامعتبر است؛ نمونهٔ درست: 60% 32% یا center");

        var titleLight = (request.TitleLight ?? string.Empty).Trim();
        if (titleLight.Length == 0) throw new BadRequestEntityException("عنوان خط اول الزامی است");
        if (titleLight.Length > 80) throw new BadRequestEntityException("عنوان خط اول حداکثر ۸۰ کاراکتر است");

        var titleAccent = (request.TitleAccent ?? string.Empty).Trim();
        if (titleAccent.Length == 0) throw new BadRequestEntityException("عنوان خط دوم (متن تأکیدی) الزامی است");
        if (titleAccent.Length > 80) throw new BadRequestEntityException("عنوان خط دوم حداکثر ۸۰ کاراکتر است");

        var tagline = (request.Tagline ?? string.Empty).Trim();
        if (tagline.Length > 100) throw new BadRequestEntityException("تگ‌لاین حداکثر ۱۰۰ کاراکتر است");

        var subtitle = (request.Subtitle ?? string.Empty).Trim();
        if (subtitle.Length > 400) throw new BadRequestEntityException("زیرنویس حداکثر ۴۰۰ کاراکتر است");

        if (request.SortOrder < 0 || request.SortOrder > 9999)
            throw new BadRequestEntityException("ترتیب نمایش باید بین ۰ تا ۹۹۹۹ باشد");

        return (image, alt, position, titleLight, titleAccent, tagline, subtitle);
    }

    private object ToDto(HeroSlide x)
    {
        return new
        {
            x.Id,
            x.Image,
            imageUrl = SiteImageUrl(_configuration, x.Image),
            x.Alt,
            x.Position,
            x.TitleLight,
            x.TitleAccent,
            x.Tagline,
            x.Subtitle,
            x.SortOrder,
            x.IsActive,
            x.Created,
            x.LastModified
        };
    }
}
