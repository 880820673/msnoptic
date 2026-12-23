using System.Security.Claims;
using Domain.Entities.LensCatalog;
using Domain.Exceptions;
using Infrastructure.Persistence.Context;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Web.Services;

namespace Web.Controllers;

[ApiController]
[Route("api/admin/lens-catalog")]
[Authorize(Roles = "Admin")]
public class AdminLensCatalogController : AdminApiControllerBase
{
    private static readonly Dictionary<string, string[]> AllowedImageTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        [".jpg"] = new[] { "image/jpeg" },
        [".jpeg"] = new[] { "image/jpeg" },
        [".png"] = new[] { "image/png" },
        [".webp"] = new[] { "image/webp" }
    };
    private const long MaxAssetBytes = 5 * 1024 * 1024;

    private readonly ApplicationDbContext _db;
    private readonly IConfiguration _configuration;
    private readonly IWebHostEnvironment _environment;

    public AdminLensCatalogController(ApplicationDbContext db, IConfiguration configuration, IWebHostEnvironment environment)
    {
        _db = db;
        _configuration = configuration;
        _environment = environment;
    }

    // ---------------------------------------------------------------- summary

    [HttpGet("summary")]
    public async Task<IActionResult> GetSummary(CancellationToken ct)
    {
        var products = await _db.LensProduct.AsNoTracking().Select(x => new { x.IsPublished, x.IsNew }).ToListAsync(ct);
        var brands = await _db.LensBrand.AsNoTracking().Select(x => x.IsActive).ToListAsync(ct);
        var categories = await _db.LensCategory.AsNoTracking().Select(x => x.IsActive).ToListAsync(ct);
        var assets = await _db.LensAsset.AsNoTracking().Select(x => x.IsCurrent).ToListAsync(ct);
        var recentAudit = await _db.LensAuditLog.AsNoTracking()
            .OrderByDescending(x => x.CreatedAt).ThenByDescending(x => x.Id).Take(8).ToListAsync(ct);

        return Ok(new
        {
            products = new
            {
                all = products.Count,
                published = products.Count(x => x.IsPublished),
                draft = products.Count(x => !x.IsPublished),
                newItems = products.Count(x => x.IsNew)
            },
            brands = new { all = brands.Count, active = brands.Count(x => x) },
            categories = new { all = categories.Count, active = categories.Count(x => x) },
            assets = new { all = assets.Count, current = assets.Count(x => x) },
            recentAudit = recentAudit.Select(ToAuditDto).ToList()
        });
    }

    // ---------------------------------------------------------------- products

    [HttpGet("products")]
    public async Task<IActionResult> GetProducts(
        [FromQuery] string? search,
        [FromQuery] int? brandId,
        [FromQuery] int? categoryId,
        [FromQuery] string? status,
        CancellationToken ct)
    {
        var flags = await _db.LensProduct.AsNoTracking().Select(x => x.IsPublished).ToListAsync(ct);
        var counts = new
        {
            all = flags.Count,
            published = flags.Count(x => x),
            draft = flags.Count(x => !x)
        };

        var query = _db.LensProduct.AsNoTracking()
            .Include(x => x.Brand)
            .Include(x => x.Category)
            .Include(x => x.Assets)
            .AsQueryable();

        var statusKey = (status ?? "all").Trim().ToLowerInvariant();
        if (statusKey == "published") query = query.Where(x => x.IsPublished);
        else if (statusKey == "draft") query = query.Where(x => !x.IsPublished);
        if (brandId.HasValue) query = query.Where(x => x.BrandId == brandId.Value);
        if (categoryId.HasValue) query = query.Where(x => x.CategoryId == categoryId.Value);
        var term = (search ?? string.Empty).Trim();
        if (term.Length > 0)
        {
            query = query.Where(x =>
                x.Name.Contains(term) || x.Slug.Contains(term) || x.ColorName.Contains(term) ||
                x.ModelCode.Contains(term) || x.Brand.Name.Contains(term) || x.Category.Name.Contains(term));
        }

        var products = await query.OrderBy(x => x.SortOrder).ThenBy(x => x.Id).ToListAsync(ct);

        var brands = await _db.LensBrand.AsNoTracking().OrderBy(x => x.Name).ToListAsync(ct);
        var categories = await _db.LensCategory.AsNoTracking().OrderBy(x => x.SortOrder).ThenBy(x => x.Name).ToListAsync(ct);

        return Ok(new
        {
            filters = new
            {
                brands = brands.Select(b => new { b.Id, b.Name, b.Slug, b.IsActive }).ToList(),
                categories = categories.Select(c => new { c.Id, c.Name, c.Slug, c.IsActive }).ToList()
            },
            counts,
            count = products.Count,
            items = products.Select(ToAdminProductDto).ToList()
        });
    }

    [HttpGet("products/{id:int}")]
    public async Task<IActionResult> GetProduct(int id, CancellationToken ct)
    {
        var product = await ProductQuery().FirstOrDefaultAsync(x => x.Id == id, ct);
        if (product == null) throw new NotFoundEntityException("محصول لنز مورد نظر یافت نشد");
        return Ok(ToAdminProductDto(product));
    }

    [HttpPost("products")]
    public async Task<IActionResult> CreateProduct([FromBody] AdminLensProductRequest request, CancellationToken ct)
    {
        var values = ValidateProduct(request);
        await EnsureBrandAndCategoryAsync(values.BrandId, values.CategoryId, ct);
        await EnsureUniqueProductSlugAsync(values.Slug, null, ct);

        var entity = new LensProduct
        {
            BrandId = values.BrandId,
            CategoryId = values.CategoryId,
            Name = values.Name,
            Slug = values.Slug,
            ColorName = values.ColorName,
            ColorFamily = values.ColorFamily,
            ColorHex = values.ColorHex,
            Description = values.Description,
            ModelCode = values.ModelCode,
            Tones = values.Tones,
            DiameterMm = values.DiameterMm,
            BaseCurveMm = values.BaseCurveMm,
            PowerRange = values.PowerRange,
            Material = values.Material,
            WaterContent = values.WaterContent,
            IsNew = values.IsNew,
            IsPublished = values.IsPublished,
            SortOrder = values.SortOrder,
            Created = DateTime.Now,
            CreatedBy = CurrentUserId
        };
        _db.LensProduct.Add(entity);
        await _db.SaveChangesAsync(ct);

        AddAudit("create", "product", entity.Id, $"ایجاد محصول «{entity.Name}» (slug: {entity.Slug})، وضعیت: {(entity.IsPublished ? "منتشرشده" : "پیش‌نویس")}");
        await _db.SaveChangesAsync(ct);
        return Ok(new { id = entity.Id });
    }

    [HttpPut("products/{id:int}")]
    public async Task<IActionResult> UpdateProduct(int id, [FromBody] AdminLensProductRequest request, CancellationToken ct)
    {
        var entity = await _db.LensProduct.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (entity == null) throw new NotFoundEntityException("محصول لنز مورد نظر یافت نشد");

        var values = ValidateProduct(request);
        await EnsureBrandAndCategoryAsync(values.BrandId, values.CategoryId, ct);
        await EnsureUniqueProductSlugAsync(values.Slug, id, ct);

        entity.BrandId = values.BrandId;
        entity.CategoryId = values.CategoryId;
        entity.Name = values.Name;
        entity.Slug = values.Slug;
        entity.ColorName = values.ColorName;
        entity.ColorFamily = values.ColorFamily;
        entity.ColorHex = values.ColorHex;
        entity.Description = values.Description;
        entity.ModelCode = values.ModelCode;
        entity.Tones = values.Tones;
        entity.DiameterMm = values.DiameterMm;
        entity.BaseCurveMm = values.BaseCurveMm;
        entity.PowerRange = values.PowerRange;
        entity.Material = values.Material;
        entity.WaterContent = values.WaterContent;
        entity.IsNew = values.IsNew;
        entity.IsPublished = values.IsPublished;
        entity.SortOrder = values.SortOrder;
        entity.LastModified = DateTime.Now;
        entity.LastModifiedBy = CurrentUserId;

        AddAudit("update", "product", entity.Id, $"ویرایش محصول «{entity.Name}» (slug: {entity.Slug})");
        await _db.SaveChangesAsync(ct);
        return Ok(new { id = entity.Id });
    }

    [HttpPut("products/{id:int}/publish")]
    public async Task<IActionResult> PublishProduct(int id, [FromBody] AdminLensPublishRequest request, CancellationToken ct)
    {
        var entity = await _db.LensProduct.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (entity == null) throw new NotFoundEntityException("محصول لنز مورد نظر یافت نشد");
        var publish = request?.IsPublished ?? false;
        if (entity.IsPublished != publish)
        {
            entity.IsPublished = publish;
            entity.LastModified = DateTime.Now;
            entity.LastModifiedBy = CurrentUserId;
            AddAudit(publish ? "publish" : "unpublish", "product", entity.Id,
                $"{(publish ? "انتشار" : "لغو انتشار")} محصول «{entity.Name}»");
            await _db.SaveChangesAsync(ct);
        }
        return Ok(new { id = entity.Id, isPublished = entity.IsPublished });
    }

    [HttpDelete("products/{id:int}")]
    public async Task<IActionResult> DeleteProduct(int id, CancellationToken ct)
    {
        var entity = await _db.LensProduct.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (entity == null) throw new NotFoundEntityException("محصول لنز مورد نظر یافت نشد");
        entity.IsDelete = true;
        entity.LastModified = DateTime.Now;
        entity.LastModifiedBy = CurrentUserId;
        AddAudit("delete", "product", entity.Id, $"حذف محصول «{entity.Name}» (slug: {entity.Slug})");
        await _db.SaveChangesAsync(ct);
        return Ok(new { id = entity.Id });
    }

    // ---------------------------------------------------------------- brands

    [HttpGet("brands")]
    public async Task<IActionResult> GetBrands(CancellationToken ct)
    {
        var brands = await _db.LensBrand.AsNoTracking().OrderBy(x => x.Name).ToListAsync(ct);
        var counts = await _db.LensProduct.AsNoTracking()
            .GroupBy(x => x.BrandId)
            .Select(g => new { g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.Key, x => x.Count, ct);
        var items = brands.Select(b => new
        {
            b.Id,
            b.Name,
            b.Slug,
            b.Description,
            b.IsActive,
            productCount = counts.GetValueOrDefault(b.Id),
            b.Created,
            b.LastModified
        }).ToList();
        return Ok(new { count = items.Count, items });
    }

    [HttpPost("brands")]
    public async Task<IActionResult> CreateBrand([FromBody] AdminLensBrandRequest request, CancellationToken ct)
    {
        var values = ValidateBrand(request);
        await EnsureUniqueBrandSlugAsync(values.Slug, null, ct);
        var entity = new LensBrand
        {
            Name = values.Name,
            Slug = values.Slug,
            Description = values.Description,
            IsActive = values.IsActive,
            Created = DateTime.Now,
            CreatedBy = CurrentUserId
        };
        _db.LensBrand.Add(entity);
        await _db.SaveChangesAsync(ct);
        AddAudit("create", "brand", entity.Id, $"ایجاد برند «{entity.Name}» (slug: {entity.Slug})");
        await _db.SaveChangesAsync(ct);
        return Ok(new { id = entity.Id });
    }

    [HttpPut("brands/{id:int}")]
    public async Task<IActionResult> UpdateBrand(int id, [FromBody] AdminLensBrandRequest request, CancellationToken ct)
    {
        var entity = await _db.LensBrand.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (entity == null) throw new NotFoundEntityException("برند مورد نظر یافت نشد");
        var values = ValidateBrand(request);
        await EnsureUniqueBrandSlugAsync(values.Slug, id, ct);
        entity.Name = values.Name;
        entity.Slug = values.Slug;
        entity.Description = values.Description;
        entity.IsActive = values.IsActive;
        entity.LastModified = DateTime.Now;
        entity.LastModifiedBy = CurrentUserId;
        AddAudit("update", "brand", entity.Id, $"ویرایش برند «{entity.Name}» (slug: {entity.Slug})");
        await _db.SaveChangesAsync(ct);
        return Ok(new { id = entity.Id });
    }

    [HttpDelete("brands/{id:int}")]
    public async Task<IActionResult> DeleteBrand(int id, CancellationToken ct)
    {
        var entity = await _db.LensBrand.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (entity == null) throw new NotFoundEntityException("برند مورد نظر یافت نشد");
        var productCount = await _db.LensProduct.CountAsync(x => x.BrandId == id, ct);
        if (productCount > 0)
            throw new BadRequestEntityException($"این برند به {productCount} محصول متصل است؛ ابتدا محصولات را ویرایش یا حذف کنید");
        entity.IsDelete = true;
        entity.LastModified = DateTime.Now;
        entity.LastModifiedBy = CurrentUserId;
        AddAudit("delete", "brand", entity.Id, $"حذف برند «{entity.Name}» (slug: {entity.Slug})");
        await _db.SaveChangesAsync(ct);
        return Ok(new { id = entity.Id });
    }

    // ---------------------------------------------------------------- categories

    [HttpGet("categories")]
    public async Task<IActionResult> GetCategories(CancellationToken ct)
    {
        var categories = await _db.LensCategory.AsNoTracking().OrderBy(x => x.SortOrder).ThenBy(x => x.Name).ToListAsync(ct);
        var counts = await _db.LensProduct.AsNoTracking()
            .GroupBy(x => x.CategoryId)
            .Select(g => new { g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.Key, x => x.Count, ct);
        var items = categories.Select(c => new
        {
            c.Id,
            c.Name,
            c.Slug,
            c.Description,
            c.ParentId,
            c.IsActive,
            c.SortOrder,
            productCount = counts.GetValueOrDefault(c.Id),
            c.Created,
            c.LastModified
        }).ToList();
        return Ok(new { count = items.Count, items });
    }

    [HttpPost("categories")]
    public async Task<IActionResult> CreateCategory([FromBody] AdminLensCategoryRequest request, CancellationToken ct)
    {
        var values = ValidateCategory(request);
        await EnsureCategoryParentAsync(values.ParentId, null, ct);
        await EnsureUniqueCategorySlugAsync(values.Slug, null, ct);
        var entity = new LensCategory
        {
            Name = values.Name,
            Slug = values.Slug,
            Description = values.Description,
            ParentId = values.ParentId,
            IsActive = values.IsActive,
            SortOrder = values.SortOrder,
            Created = DateTime.Now,
            CreatedBy = CurrentUserId
        };
        _db.LensCategory.Add(entity);
        await _db.SaveChangesAsync(ct);
        AddAudit("create", "category", entity.Id, $"ایجاد دسته‌بندی «{entity.Name}» (slug: {entity.Slug})");
        await _db.SaveChangesAsync(ct);
        return Ok(new { id = entity.Id });
    }

    [HttpPut("categories/{id:int}")]
    public async Task<IActionResult> UpdateCategory(int id, [FromBody] AdminLensCategoryRequest request, CancellationToken ct)
    {
        var entity = await _db.LensCategory.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (entity == null) throw new NotFoundEntityException("دسته‌بندی مورد نظر یافت نشد");
        var values = ValidateCategory(request);
        await EnsureCategoryParentAsync(values.ParentId, id, ct);
        await EnsureUniqueCategorySlugAsync(values.Slug, id, ct);
        entity.Name = values.Name;
        entity.Slug = values.Slug;
        entity.Description = values.Description;
        entity.ParentId = values.ParentId;
        entity.IsActive = values.IsActive;
        entity.SortOrder = values.SortOrder;
        entity.LastModified = DateTime.Now;
        entity.LastModifiedBy = CurrentUserId;
        AddAudit("update", "category", entity.Id, $"ویرایش دسته‌بندی «{entity.Name}» (slug: {entity.Slug})");
        await _db.SaveChangesAsync(ct);
        return Ok(new { id = entity.Id });
    }

    [HttpDelete("categories/{id:int}")]
    public async Task<IActionResult> DeleteCategory(int id, CancellationToken ct)
    {
        var entity = await _db.LensCategory.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (entity == null) throw new NotFoundEntityException("دسته‌بندی مورد نظر یافت نشد");
        var productCount = await _db.LensProduct.CountAsync(x => x.CategoryId == id, ct);
        if (productCount > 0)
            throw new BadRequestEntityException($"این دسته‌بندی به {productCount} محصول متصل است؛ ابتدا محصولات را ویرایش یا حذف کنید");
        var childCount = await _db.LensCategory.CountAsync(x => x.ParentId == id, ct);
        if (childCount > 0)
            throw new BadRequestEntityException("این دسته‌بندی زیرمجموعه دارد؛ ابتدا زیرمجموعه‌ها را جابه‌جا یا حذف کنید");
        entity.IsDelete = true;
        entity.LastModified = DateTime.Now;
        entity.LastModifiedBy = CurrentUserId;
        AddAudit("delete", "category", entity.Id, $"حذف دسته‌بندی «{entity.Name}» (slug: {entity.Slug})");
        await _db.SaveChangesAsync(ct);
        return Ok(new { id = entity.Id });
    }

    // ---------------------------------------------------------------- assets

    [HttpPost("products/{id:int}/assets")]
    [RequestSizeLimit(8 * 1024 * 1024)]
    [RequestFormLimits(MultipartBodyLengthLimit = 8 * 1024 * 1024)]
    public async Task<IActionResult> UploadAsset(
        int id,
        [FromForm] string? assetType,
        [FromForm] IFormFile? file,
        [FromForm] string? metadata,
        CancellationToken ct)
    {
        var product = await _db.LensProduct.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (product == null) throw new NotFoundEntityException("محصول لنز مورد نظر یافت نشد");

        var type = (assetType ?? string.Empty).Trim().ToLowerInvariant();
        if (!LensAssetTypes.IsValid(type))
            throw new BadRequestEntityException("نوع دارایی نامعتبر است؛ یکی از texture، mask، reference یا image را انتخاب کنید");

        if (file == null || file.Length == 0)
            throw new BadRequestEntityException("فایل تصویر انتخاب نشده است");
        if (file.Length > MaxAssetBytes)
            throw new BadRequestEntityException("حجم تصویر نباید بیشتر از ۵ مگابایت باشد");

        var ext = Path.GetExtension(file.FileName ?? string.Empty);
        if (string.IsNullOrEmpty(ext) || !AllowedImageTypes.ContainsKey(ext))
            throw new BadRequestEntityException("فرمت تصویر باید JPG، PNG یا WebP باشد");

        await using (var stream = file.OpenReadStream())
        {
            var header = new byte[12];
            var read = await stream.ReadAsync(header.AsMemory(0, header.Length), ct);
            if (read < 4 || !LensCatalogShared.HasValidImageSignature(header, ext))
                throw new BadRequestEntityException("محتوای فایل با فرمت تصویر انتخاب‌شده هم‌خوانی ندارد");
        }

        var folder = LensCatalogShared.LensImagesFolder(_environment, _configuration);
        Directory.CreateDirectory(folder);
        var storageKey = $"lens-{Guid.NewGuid():N}{ext.ToLowerInvariant()}";
        var fullPath = Path.Combine(folder, storageKey);
        await using (var target = System.IO.File.Create(fullPath))
        {
            await file.CopyToAsync(target, ct);
        }

        try
        {
            var maxVersion = await _db.LensAsset.IgnoreQueryFilters()
                .Where(x => x.ProductId == id && x.AssetType == type)
                .MaxAsync(x => (int?)x.Version, ct) ?? 0;

            var now = DateTime.Now;
            var currentAssets = await _db.LensAsset
                .Where(x => x.ProductId == id && x.AssetType == type && x.IsCurrent)
                .ToListAsync(ct);
            foreach (var previous in currentAssets)
            {
                previous.IsCurrent = false;
                previous.LastModified = now;
                previous.LastModifiedBy = CurrentUserId;
            }

            var asset = new LensAsset
            {
                ProductId = id,
                AssetType = type,
                StorageKey = storageKey,
                Version = maxVersion + 1,
                IsCurrent = true,
                ContentType = LensCatalogShared.ExtensionToContentType(ext),
                SizeBytes = file.Length,
                OriginalFileName = LensCatalogShared.NormalizeOriginalFileName(file.FileName),
                Metadata = NullIfEmpty(metadata),
                Created = now,
                CreatedBy = CurrentUserId
            };
            _db.LensAsset.Add(asset);
            await _db.SaveChangesAsync(ct);

            AddAudit("upload-asset", "asset", asset.Id,
                $"بارگذاری {type} نسخه {asset.Version} برای «{product.Name}» ({asset.OriginalFileName})");
            await _db.SaveChangesAsync(ct);

            return Ok(ToAssetDto(asset));
        }
        catch
        {
            TryDeleteLensFile(storageKey);
            throw;
        }
    }

    [HttpPut("assets/{id:int}/activate")]
    public async Task<IActionResult> ActivateAsset(int id, CancellationToken ct)
    {
        var asset = await _db.LensAsset.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (asset == null) throw new NotFoundEntityException("دارایی مورد نظر یافت نشد");

        var product = await _db.LensProduct.AsNoTracking().FirstOrDefaultAsync(x => x.Id == asset.ProductId, ct);
        var now = DateTime.Now;
        if (!asset.IsCurrent)
        {
            var currentSiblings = await _db.LensAsset
                .Where(x => x.ProductId == asset.ProductId && x.AssetType == asset.AssetType && x.IsCurrent && x.Id != asset.Id)
                .ToListAsync(ct);
            foreach (var sibling in currentSiblings)
            {
                sibling.IsCurrent = false;
                sibling.LastModified = now;
                sibling.LastModifiedBy = CurrentUserId;
            }
            asset.IsCurrent = true;
            asset.LastModified = now;
            asset.LastModifiedBy = CurrentUserId;

            AddAudit("activate-asset", "asset", asset.Id,
                $"فعال‌سازی {asset.AssetType} نسخه {asset.Version} برای «{product?.Name}»");
            await _db.SaveChangesAsync(ct);
        }
        return Ok(ToAssetDto(asset));
    }

    [HttpDelete("assets/{id:int}")]
    public async Task<IActionResult> DeleteAsset(int id, CancellationToken ct)
    {
        var asset = await _db.LensAsset.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (asset == null) throw new NotFoundEntityException("دارایی مورد نظر یافت نشد");

        var product = await _db.LensProduct.AsNoTracking().FirstOrDefaultAsync(x => x.Id == asset.ProductId, ct);
        var now = DateTime.Now;
        var wasCurrent = asset.IsCurrent;
        asset.IsDelete = true;
        asset.IsCurrent = false;
        asset.LastModified = now;
        asset.LastModifiedBy = CurrentUserId;

        LensAsset promoted = null;
        if (wasCurrent)
        {
            promoted = await _db.LensAsset
                .Where(x => x.ProductId == asset.ProductId && x.AssetType == asset.AssetType && x.Id != asset.Id)
                .OrderByDescending(x => x.Version)
                .FirstOrDefaultAsync(ct);
            if (promoted != null)
            {
                promoted.IsCurrent = true;
                promoted.LastModified = now;
                promoted.LastModifiedBy = CurrentUserId;
            }
        }

        var detail = $"حذف {asset.AssetType} نسخه {asset.Version} برای «{product?.Name}»";
        if (promoted != null) detail += $"؛ نسخه {promoted.Version} به‌عنوان فعلی فعال شد";
        AddAudit("delete-asset", "asset", asset.Id, detail);
        await _db.SaveChangesAsync(ct);

        var storageKey = asset.StorageKey;
        var stillReferenced = await _db.LensAsset.IgnoreQueryFilters()
            .AnyAsync(x => x.Id != asset.Id && !x.IsDelete && x.StorageKey == storageKey, ct);
        if (!stillReferenced) TryDeleteLensFile(storageKey);

        return Ok(new
        {
            id = asset.Id,
            promotedAssetId = promoted?.Id,
            promotedVersion = promoted?.Version
        });
    }

    // ---------------------------------------------------------------- audit log

    [HttpGet("audit-log")]
    public async Task<IActionResult> GetAuditLog(
        [FromQuery] int? limit,
        [FromQuery] string? entityType,
        [FromQuery] string? search,
        CancellationToken ct)
    {
        var take = Math.Clamp(limit ?? 100, 1, 300);
        var query = _db.LensAuditLog.AsNoTracking().AsQueryable();

        var typeFilter = (entityType ?? string.Empty).Trim();
        if (typeFilter.Length > 0 && !string.Equals(typeFilter, "all", StringComparison.OrdinalIgnoreCase))
            query = query.Where(x => x.EntityType == typeFilter);

        var term = (search ?? string.Empty).Trim();
        if (term.Length > 0)
        {
            query = query.Where(x =>
                x.Details.Contains(term) || x.Action.Contains(term) ||
                x.AdminUserName.Contains(term) || x.EntityType.Contains(term));
        }

        var total = await query.CountAsync(ct);
        var items = await query.OrderByDescending(x => x.CreatedAt).ThenByDescending(x => x.Id).Take(take).ToListAsync(ct);
        return Ok(new { total, count = items.Count, items = items.Select(ToAuditDto).ToList() });
    }

    // ---------------------------------------------------------------- helpers

    private IQueryable<LensProduct> ProductQuery()
    {
        return _db.LensProduct.AsNoTracking()
            .Include(x => x.Brand)
            .Include(x => x.Category)
            .Include(x => x.Assets);
    }

    private object ToAdminProductDto(LensProduct p)
    {
        var assets = (p.Assets ?? new List<LensAsset>())
            .OrderBy(a => a.AssetType).ThenByDescending(a => a.Version).ThenByDescending(a => a.Id)
            .ToList();
        var current = assets.Where(a => a.IsCurrent).ToList();

        string CurrentUrl(string type) =>
            LensCatalogShared.LensImageUrl(_configuration, current.FirstOrDefault(a => a.AssetType == type)?.StorageKey);

        return new
        {
            p.Id,
            p.BrandId,
            p.CategoryId,
            brand = p.Brand == null ? null : new { p.Brand.Id, p.Brand.Name, p.Brand.Slug, p.Brand.IsActive },
            category = p.Category == null ? null : new { p.Category.Id, p.Category.Name, p.Category.Slug, p.Category.IsActive },
            p.Name,
            p.Slug,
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
            p.IsPublished,
            p.SortOrder,
            textureUrl = CurrentUrl(LensAssetTypes.Texture),
            maskUrl = CurrentUrl(LensAssetTypes.Mask),
            referenceUrl = CurrentUrl(LensAssetTypes.Reference),
            imageUrl = CurrentUrl(LensAssetTypes.Image),
            assets = assets.Select(ToAssetDto).ToList(),
            p.Created,
            p.LastModified
        };
    }

    private object ToAssetDto(LensAsset a)
    {
        return new
        {
            a.Id,
            a.ProductId,
            a.AssetType,
            a.StorageKey,
            url = LensCatalogShared.LensImageUrl(_configuration, a.StorageKey),
            a.Version,
            a.IsCurrent,
            a.ContentType,
            a.SizeBytes,
            a.OriginalFileName,
            a.Metadata,
            a.Created,
            a.LastModified
        };
    }

    private static object ToAuditDto(LensAuditLog x)
    {
        return new
        {
            x.Id,
            x.AdminUserId,
            x.AdminUserName,
            x.Action,
            x.EntityType,
            x.EntityId,
            x.Details,
            x.CreatedAt
        };
    }

    private string AdminName()
    {
        var name = User.FindFirst(ClaimTypes.GivenName)?.Value
                   ?? User.FindFirst("given_name")?.Value
                   ?? User.FindFirst("PhoneNumber")?.Value
                   ?? User.FindFirst(ClaimTypes.Name)?.Value;
        return string.IsNullOrWhiteSpace(name) ? CurrentUserId : name.Trim();
    }

    private void AddAudit(string action, string entityType, int? entityId, string details)
    {
        _db.LensAuditLog.Add(new LensAuditLog
        {
            AdminUserId = CurrentUserId,
            AdminUserName = LensCatalogShared.Truncate(AdminName(), 200),
            Action = action,
            EntityType = entityType,
            EntityId = entityId,
            Details = LensCatalogShared.Truncate(details, 500),
            CreatedAt = DateTime.Now
        });
    }

    private void TryDeleteLensFile(string storageKey)
    {
        if (string.IsNullOrWhiteSpace(storageKey)) return;
        var fileName = Path.GetFileName(storageKey.Trim());
        // Only admin-uploaded files (lens-*) are ever removed; seeded textures stay on disk.
        if (!fileName.StartsWith("lens-", StringComparison.OrdinalIgnoreCase)) return;
        try
        {
            var path = Path.Combine(LensCatalogShared.LensImagesFolder(_environment, _configuration), fileName);
            if (System.IO.File.Exists(path)) System.IO.File.Delete(path);
        }
        catch
        {
            // Best-effort cleanup; the asset row is already removed.
        }
    }

    private static string NullIfEmpty(string value)
    {
        var trimmed = (value ?? string.Empty).Trim();
        return trimmed.Length == 0 ? null : trimmed;
    }

    private async Task EnsureBrandAndCategoryAsync(int brandId, int categoryId, CancellationToken ct)
    {
        if (!await _db.LensBrand.AnyAsync(x => x.Id == brandId, ct))
            throw new BadRequestEntityException("برند انتخاب‌شده یافت نشد");
        if (!await _db.LensCategory.AnyAsync(x => x.Id == categoryId, ct))
            throw new BadRequestEntityException("دسته‌بندی انتخاب‌شده یافت نشد");
    }

    private async Task EnsureUniqueProductSlugAsync(string slug, int? excludeId, CancellationToken ct)
    {
        var exists = await _db.LensProduct.IgnoreQueryFilters()
            .AnyAsync(x => !x.IsDelete && x.Slug == slug && (!excludeId.HasValue || x.Id != excludeId.Value), ct);
        if (exists) throw new BadRequestEntityException($"نامک «{slug}» قبلاً برای محصول دیگری استفاده شده است");
    }

    private async Task EnsureUniqueBrandSlugAsync(string slug, int? excludeId, CancellationToken ct)
    {
        var exists = await _db.LensBrand.IgnoreQueryFilters()
            .AnyAsync(x => !x.IsDelete && x.Slug == slug && (!excludeId.HasValue || x.Id != excludeId.Value), ct);
        if (exists) throw new BadRequestEntityException($"نامک «{slug}» قبلاً برای برند دیگری استفاده شده است");
    }

    private async Task EnsureUniqueCategorySlugAsync(string slug, int? excludeId, CancellationToken ct)
    {
        var exists = await _db.LensCategory.IgnoreQueryFilters()
            .AnyAsync(x => !x.IsDelete && x.Slug == slug && (!excludeId.HasValue || x.Id != excludeId.Value), ct);
        if (exists) throw new BadRequestEntityException($"نامک «{slug}» قبلاً برای دسته‌بندی دیگری استفاده شده است");
    }

    private async Task EnsureCategoryParentAsync(int? parentId, int? selfId, CancellationToken ct)
    {
        if (!parentId.HasValue) return;
        if (selfId.HasValue && parentId.Value == selfId.Value)
            throw new BadRequestEntityException("دسته‌بندی نمی‌تواند والد خودش باشد");
        if (!await _db.LensCategory.AnyAsync(x => x.Id == parentId.Value, ct))
            throw new BadRequestEntityException("دسته‌بندی والد انتخاب‌شده یافت نشد");
    }

    private static string ResolveSlug(string rawSlug, string name, int maxLength, string label)
    {
        var slug = (rawSlug ?? string.Empty).Trim().ToLowerInvariant();
        if (slug.Length == 0) slug = LensCatalogShared.Slugify(name);
        if (slug.Length == 0 || slug.Length > maxLength || !LensCatalogShared.SlugRegex.IsMatch(slug))
            throw new BadRequestEntityException(
                $"نامک (slug) {label} نامعتبر است؛ فقط حروف انگلیسی کوچک، عدد و خط تیره (حداکثر {maxLength} کاراکتر)");
        return slug;
    }

    private static (string Name, string Slug, string Description, bool IsActive) ValidateBrand(AdminLensBrandRequest request)
    {
        if (request == null) throw new BadRequestEntityException("اطلاعات برند نامعتبر است");
        var name = (request.Name ?? string.Empty).Trim();
        if (name.Length == 0) throw new BadRequestEntityException("نام برند الزامی است");
        if (name.Length > 100) throw new BadRequestEntityException("نام برند حداکثر ۱۰۰ کاراکتر است");
        var slug = ResolveSlug(request.Slug, name, 60, "برند");
        var description = (request.Description ?? string.Empty).Trim();
        if (description.Length > 500) throw new BadRequestEntityException("توضیحات برند حداکثر ۵۰۰ کاراکتر است");
        return (name, slug, description, request.IsActive);
    }

    private static (string Name, string Slug, string Description, int? ParentId, bool IsActive, int SortOrder) ValidateCategory(
        AdminLensCategoryRequest request)
    {
        if (request == null) throw new BadRequestEntityException("اطلاعات دسته‌بندی نامعتبر است");
        var name = (request.Name ?? string.Empty).Trim();
        if (name.Length == 0) throw new BadRequestEntityException("نام دسته‌بندی الزامی است");
        if (name.Length > 100) throw new BadRequestEntityException("نام دسته‌بندی حداکثر ۱۰۰ کاراکتر است");
        var slug = ResolveSlug(request.Slug, name, 60, "دسته‌بندی");
        var description = (request.Description ?? string.Empty).Trim();
        if (description.Length > 500) throw new BadRequestEntityException("توضیحات دسته‌بندی حداکثر ۵۰۰ کاراکتر است");
        if (request.ParentId.HasValue && request.ParentId.Value <= 0)
            throw new BadRequestEntityException("دسته‌بندی والد نامعتبر است");
        if (request.SortOrder < 0 || request.SortOrder > 9999)
            throw new BadRequestEntityException("ترتیب نمایش باید بین ۰ تا ۹۹۹۹ باشد");
        return (name, slug, description, request.ParentId, request.IsActive, request.SortOrder);
    }

    private static ProductValues ValidateProduct(AdminLensProductRequest request)
    {
        if (request == null) throw new BadRequestEntityException("اطلاعات محصول نامعتبر است");

        var name = (request.Name ?? string.Empty).Trim();
        if (name.Length == 0) throw new BadRequestEntityException("نام محصول الزامی است");
        if (name.Length > 120) throw new BadRequestEntityException("نام محصول حداکثر ۱۲۰ کاراکتر است");

        var slug = ResolveSlug(request.Slug, name, 80, "محصول");

        if (request.BrandId <= 0) throw new BadRequestEntityException("انتخاب برند الزامی است");
        if (request.CategoryId <= 0) throw new BadRequestEntityException("انتخاب دسته‌بندی الزامی است");

        var colorName = (request.ColorName ?? string.Empty).Trim();
        if (colorName.Length == 0) throw new BadRequestEntityException("نام رنگ الزامی است");
        if (colorName.Length > 80) throw new BadRequestEntityException("نام رنگ حداکثر ۸۰ کاراکتر است");

        var colorFamily = (request.ColorFamily ?? string.Empty).Trim();
        if (colorFamily.Length > 60) throw new BadRequestEntityException("خانوادهٔ رنگ حداکثر ۶۰ کاراکتر است");

        var colorHex = (request.ColorHex ?? string.Empty).Trim().ToLowerInvariant();
        if (!LensCatalogShared.ColorHexRegex.IsMatch(colorHex))
            throw new BadRequestEntityException("کد رنگ باید به شکل #rrggbb باشد؛ نمونه: #8b7a47");

        var description = (request.Description ?? string.Empty).Trim();
        if (description.Length > 1000) throw new BadRequestEntityException("توضیحات محصول حداکثر ۱۰۰۰ کاراکتر است");

        var modelCode = NullIfEmpty(request.ModelCode);
        if (modelCode != null && modelCode.Length > 60)
            throw new BadRequestEntityException("کد/شناسهٔ مدل حداکثر ۶۰ کاراکتر است");

        var tones = NullIfEmpty(request.Tones)?.ToUpperInvariant();
        if (tones != null && !LensCatalogShared.TonesRegex.IsMatch(tones))
            throw new BadRequestEntityException("تعداد تن باید به شکل 1T، 2T یا 3T باشد");

        if (request.DiameterMm.HasValue && (request.DiameterMm.Value < 5m || request.DiameterMm.Value > 25m))
            throw new BadRequestEntityException("قطر لنز (DIA) باید بین ۵ تا ۲۵ میلی‌متر باشد");
        if (request.BaseCurveMm.HasValue && (request.BaseCurveMm.Value < 5m || request.BaseCurveMm.Value > 15m))
            throw new BadRequestEntityException("خمیدگی پایه (BC) باید بین ۵ تا ۱۵ میلی‌متر باشد");
        if (request.WaterContent.HasValue && (request.WaterContent.Value < 0m || request.WaterContent.Value > 100m))
            throw new BadRequestEntityException("درصد آب باید بین ۰ تا ۱۰۰ باشد");

        var powerRange = NullIfEmpty(request.PowerRange);
        if (powerRange != null && powerRange.Length > 100)
            throw new BadRequestEntityException("بازهٔ توان حداکثر ۱۰۰ کاراکتر است");

        var material = NullIfEmpty(request.Material);
        if (material != null && material.Length > 60)
            throw new BadRequestEntityException("جنس ماده حداکثر ۶۰ کاراکتر است");

        if (request.SortOrder < 0 || request.SortOrder > 9999)
            throw new BadRequestEntityException("ترتیب نمایش باید بین ۰ تا ۹۹۹۹ باشد");

        return new ProductValues
        {
            Name = name,
            Slug = slug,
            BrandId = request.BrandId,
            CategoryId = request.CategoryId,
            ColorName = colorName,
            ColorFamily = colorFamily.Length == 0 ? null : colorFamily,
            ColorHex = colorHex,
            Description = description.Length == 0 ? null : description,
            ModelCode = modelCode,
            Tones = tones,
            DiameterMm = request.DiameterMm,
            BaseCurveMm = request.BaseCurveMm,
            PowerRange = powerRange,
            Material = material,
            WaterContent = request.WaterContent,
            IsNew = request.IsNew,
            IsPublished = request.IsPublished,
            SortOrder = request.SortOrder
        };
    }

    private sealed class ProductValues
    {
        public string Name { get; init; } = string.Empty;
        public string Slug { get; init; } = string.Empty;
        public int BrandId { get; init; }
        public int CategoryId { get; init; }
        public string ColorName { get; init; } = string.Empty;
        public string ColorFamily { get; init; } = string.Empty;
        public string ColorHex { get; init; } = string.Empty;
        public string Description { get; init; } = string.Empty;
        public string ModelCode { get; init; } = string.Empty;
        public string Tones { get; init; } = string.Empty;
        public decimal? DiameterMm { get; init; }
        public decimal? BaseCurveMm { get; init; }
        public string PowerRange { get; init; } = string.Empty;
        public string Material { get; init; } = string.Empty;
        public decimal? WaterContent { get; init; }
        public bool IsNew { get; init; }
        public bool IsPublished { get; init; }
        public int SortOrder { get; init; }
    }
}
