using Domain.Entities.LensCatalog;
using Domain.Exceptions;
using Infrastructure.Persistence.Context;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Web.Services;

namespace Web.Controllers;

/// <summary>
/// Public, read-only colored lens catalog. Only published products of active brands/categories are returned.
/// </summary>
[ApiController]
[Route("api/lens-catalog")]
public class LensCatalogController : ControllerBase
{
    private readonly ApplicationDbContext _db;
    private readonly IConfiguration _configuration;

    public LensCatalogController(ApplicationDbContext db, IConfiguration configuration)
    {
        _db = db;
        _configuration = configuration;
    }

    [HttpGet("models")]
    [AllowAnonymous]
    public async Task<IActionResult> GetModels(
        [FromQuery] string? brand,
        [FromQuery] string? category,
        [FromQuery] string? colorFamily,
        [FromQuery] string? search,
        CancellationToken ct)
    {
        var products = await PublicProductsQuery()
            .OrderBy(x => x.SortOrder).ThenBy(x => x.Id)
            .ToListAsync(ct);

        var all = products.Select(ToModelDto).ToList();

        var brandFilter = (brand ?? string.Empty).Trim();
        var categoryFilter = (category ?? string.Empty).Trim();
        var colorFilter = (colorFamily ?? string.Empty).Trim();
        var searchFilter = (search ?? string.Empty).Trim();

        IEnumerable<LensProduct> filtered = products;

        if (brandFilter.Length > 0)
        {
            if (int.TryParse(brandFilter, out var brandId))
                filtered = filtered.Where(x => x.BrandId == brandId);
            else
                filtered = filtered.Where(x => string.Equals(x.Brand.Slug, brandFilter, StringComparison.OrdinalIgnoreCase)
                                               || string.Equals(x.Brand.Name, brandFilter, StringComparison.OrdinalIgnoreCase));
        }

        if (categoryFilter.Length > 0)
        {
            if (int.TryParse(categoryFilter, out var categoryId))
                filtered = filtered.Where(x => x.CategoryId == categoryId);
            else
                filtered = filtered.Where(x => string.Equals(x.Category.Slug, categoryFilter, StringComparison.OrdinalIgnoreCase)
                                               || string.Equals(x.Category.Name, categoryFilter, StringComparison.OrdinalIgnoreCase));
        }

        if (colorFilter.Length > 0)
            filtered = filtered.Where(x => string.Equals(x.ColorFamily, colorFilter, StringComparison.OrdinalIgnoreCase));

        if (searchFilter.Length > 0)
        {
            filtered = filtered.Where(x =>
                Contains(x.Name, searchFilter) ||
                Contains(x.Slug, searchFilter) ||
                Contains(x.ColorName, searchFilter) ||
                Contains(x.Description, searchFilter) ||
                Contains(x.ModelCode, searchFilter) ||
                Contains(x.Brand.Name, searchFilter) ||
                Contains(x.Category.Name, searchFilter));
        }

        var items = filtered.Select(ToModelDto).ToList();

        var filters = new
        {
            brands = products
                .GroupBy(x => x.BrandId)
                .Select(g => g.First().Brand)
                .OrderBy(b => b.Name)
                .Select(b => new
                {
                    b.Id,
                    b.Name,
                    b.Slug,
                    count = products.Count(p => p.BrandId == b.Id)
                })
                .ToList(),
            categories = products
                .GroupBy(x => x.CategoryId)
                .Select(g => g.First().Category)
                .OrderBy(c => c.SortOrder).ThenBy(c => c.Name)
                .Select(c => new
                {
                    c.Id,
                    c.Name,
                    c.Slug,
                    count = products.Count(p => p.CategoryId == c.Id)
                })
                .ToList(),
            colorFamilies = products
                .Where(p => !string.IsNullOrWhiteSpace(p.ColorFamily))
                .GroupBy(p => p.ColorFamily)
                .OrderBy(g => g.Key)
                .Select(g => new { name = g.Key, count = g.Count() })
                .ToList()
        };

        return Ok(new
        {
            filters,
            count = items.Count,
            total = all.Count,
            items
        });
    }

    [HttpGet("models/{idOrSlug}")]
    [AllowAnonymous]
    public async Task<IActionResult> GetModel(string idOrSlug, CancellationToken ct)
    {
        var key = (idOrSlug ?? string.Empty).Trim();
        if (key.Length == 0) throw new NotFoundEntityException("مدل لنز مورد نظر یافت نشد");

        LensProduct product;
        if (int.TryParse(key, out var id))
        {
            product = await PublicProductsQuery().FirstOrDefaultAsync(x => x.Id == id, ct);
        }
        else
        {
            var slug = key.ToLowerInvariant();
            product = await PublicProductsQuery().FirstOrDefaultAsync(x => x.Slug == slug, ct);
        }

        if (product == null) throw new NotFoundEntityException("مدل لنز مورد نظر یافت نشد");
        return Ok(ToModelDto(product));
    }

    [HttpGet("brands")]
    [AllowAnonymous]
    public async Task<IActionResult> GetBrands(CancellationToken ct)
    {
        var products = await PublicProductsQuery().ToListAsync(ct);
        var items = products
            .GroupBy(x => x.BrandId)
            .Select(g => g.First().Brand)
            .OrderBy(b => b.Name)
            .Select(b => new
            {
                b.Id,
                b.Name,
                b.Slug,
                b.Description,
                count = products.Count(p => p.BrandId == b.Id)
            })
            .ToList();
        return Ok(new { count = items.Count, items });
    }

    [HttpGet("categories")]
    [AllowAnonymous]
    public async Task<IActionResult> GetCategories(CancellationToken ct)
    {
        var products = await PublicProductsQuery().ToListAsync(ct);
        var items = products
            .GroupBy(x => x.CategoryId)
            .Select(g => g.First().Category)
            .OrderBy(c => c.SortOrder).ThenBy(c => c.Name)
            .Select(c => new
            {
                c.Id,
                c.Name,
                c.Slug,
                c.Description,
                c.ParentId,
                c.SortOrder,
                count = products.Count(p => p.CategoryId == c.Id)
            })
            .ToList();
        return Ok(new { count = items.Count, items });
    }

    private IQueryable<LensProduct> PublicProductsQuery()
    {
        return _db.LensProduct.AsNoTracking()
            .Include(x => x.Brand)
            .Include(x => x.Category)
            .Include(x => x.Assets)
            .Where(x => x.IsPublished && x.Brand.IsActive && x.Category.IsActive);
    }

    private static bool Contains(string source, string term) =>
        !string.IsNullOrEmpty(source) && source.Contains(term, StringComparison.OrdinalIgnoreCase);

    private object ToModelDto(LensProduct p)
    {
        var currentAssets = (p.Assets ?? new List<LensAsset>())
            .Where(a => a.IsCurrent)
            .OrderBy(a => a.AssetType).ThenByDescending(a => a.Version)
            .ToList();

        string CurrentUrl(string type) =>
            LensCatalogShared.LensImageUrl(_configuration, currentAssets.FirstOrDefault(a => a.AssetType == type)?.StorageKey);

        return new
        {
            p.Id,
            p.Slug,
            p.Name,
            brand = new { p.Brand.Id, p.Brand.Name, p.Brand.Slug },
            category = new { p.Category.Id, p.Category.Name, p.Category.Slug },
            p.ColorName,
            p.ColorFamily,
            p.ColorHex,
            p.Description,
            p.ModelCode,
            p.Tones,
            p.DiameterMm,
            p.BaseCurveMm,
            p.PowerRange,
            p.Material,
            p.WaterContent,
            p.IsNew,
            textureUrl = CurrentUrl(LensAssetTypes.Texture),
            maskUrl = CurrentUrl(LensAssetTypes.Mask),
            referenceUrl = CurrentUrl(LensAssetTypes.Reference),
            imageUrl = CurrentUrl(LensAssetTypes.Image),
            assets = currentAssets.Select(a => new
            {
                a.Id,
                a.AssetType,
                a.Version,
                url = LensCatalogShared.LensImageUrl(_configuration, a.StorageKey),
                a.IsCurrent,
                a.ContentType,
                a.SizeBytes,
                a.OriginalFileName,
                a.Metadata
            }).ToList(),
            p.Created,
            p.LastModified
        };
    }
}
