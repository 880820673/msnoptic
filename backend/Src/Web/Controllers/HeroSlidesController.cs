using Domain.Entities.Cms;
using Infrastructure.Persistence.Context;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Web.Controllers;

[ApiController]
[Route("api/hero-slides")]
public class HeroSlidesController : ControllerBase
{
    private readonly ApplicationDbContext _db;
    private readonly IConfiguration _configuration;

    public HeroSlidesController(ApplicationDbContext db, IConfiguration configuration)
    {
        _db = db;
        _configuration = configuration;
    }

    [HttpGet]
    [AllowAnonymous]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        var slides = await _db.HeroSlide.AsNoTracking()
            .Where(x => x.IsActive)
            .OrderBy(x => x.SortOrder).ThenBy(x => x.Id)
            .ToListAsync(ct);

        var items = slides.Select(x => new
        {
            x.Id,
            x.Image,
            imageUrl = AdminHeroSlidesController.SiteImageUrl(_configuration, x.Image),
            x.Alt,
            position = string.IsNullOrWhiteSpace(x.Position) ? HeroSlideDefaults.Position : x.Position,
            x.TitleLight,
            x.TitleAccent,
            x.Tagline,
            x.Subtitle,
            x.SortOrder
        }).ToList();

        return Ok(new { count = items.Count, items });
    }
}
