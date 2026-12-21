using System.Linq.Expressions;
using System.Security.Claims;
using Application.Helpers;
using Domain.Entities.Identity;
using Domain.Entities.Marketing;
using Domain.Entities.Order;
using Domain.Entities.Partnership;
using Domain.Entities.ProductEntity;
using Domain.Entities.Review;
using Domain.Enums;
using Domain.Exceptions;
using Infrastructure.Persistence.Context;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Web.Controllers;

public class AdminProductGalleryDto
{
    public int Id { get; set; }
    public string Image { get; set; }
    public string ImageUrl { get; set; }
    public int SortOrder { get; set; }
}

public class AdminProductDto
{
    public int Id { get; set; }
    public string Title { get; set; }
    public decimal Price { get; set; }
    public string PictureUrl { get; set; }
    public string ImageUrl { get; set; }
    public int ProductTypeId { get; set; }
    public int ProductBrandId { get; set; }
    public string ProductType { get; set; }
    public string ProductBrand { get; set; }
    public string Description { get; set; }
    public string Summary { get; set; }
    public string Sku { get; set; }
    public bool ManageStock { get; set; }
    public int? StockQuantity { get; set; }
    public bool IsActive { get; set; }
    public bool IsDelete { get; set; }
    public DateTime Created { get; set; }
    public List<int> ProductTypeIds { get; set; } = new();
    public List<string> ProductTypeTitles { get; set; } = new();
    public List<AdminProductGalleryDto> Gallery { get; set; } = new();
}

public class AdminProductRequest
{
    public string Title { get; set; }
    public decimal Price { get; set; }
    public string PictureUrl { get; set; }
    public int ProductTypeId { get; set; }
    public int ProductBrandId { get; set; }
    public string Description { get; set; }
    public string Summary { get; set; }
    public string Sku { get; set; }
    public bool ManageStock { get; set; }
    public int? StockQuantity { get; set; }
    public bool IsActive { get; set; } = true;
    /// <summary>Optional multi-category selection; falls back to [ProductTypeId] when empty.</summary>
    public List<int>? ProductTypeIds { get; set; }
    /// <summary>Optional ordered gallery image file names (cover stays PictureUrl).</summary>
    public List<string>? GalleryImages { get; set; }
}

public class AdminProductBulkRequest
{
    public List<int> Ids { get; set; } = new();
    public string Action { get; set; }
}

public class AdminTaxonomyRequest
{
    public string Title { get; set; }
    public string Summary { get; set; }
    public string Description { get; set; }
    public bool IsActive { get; set; } = true;
}

public class AdminOrderStatusRequest
{
    public int Status { get; set; }
    public string TrackingCode { get; set; }
}

public class AdminUserRoleRequest
{
    public string Role { get; set; }
}

public class AdminUserRow
{
    public string Id { get; set; }
    public string UserName { get; set; }
    public string PhoneNumber { get; set; }
    public string DisplayName { get; set; }
    public string Email { get; set; }
    public string NationalCode { get; set; }
    public List<string> Roles { get; set; } = new();
    public int OrdersCount { get; set; }
}

[ApiController]
[Route("api/[controller]")]
[Authorize(Roles = "Admin")]
public class AdminController : ControllerBase
{
    private readonly ApplicationDbContext _db;
    private readonly UserManager<User> _userManager;
    private readonly IConfiguration _configuration;
    private readonly IWebHostEnvironment _environment;

    private static readonly Dictionary<string, string[]> AllowedImageTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        [".jpg"] = new[] { "image/jpeg", "image/jpg" },
        [".jpeg"] = new[] { "image/jpeg", "image/jpg" },
        [".png"] = new[] { "image/png" },
        [".webp"] = new[] { "image/webp" },
        [".gif"] = new[] { "image/gif" }
    };

    private const long MaxImageBytes = 5 * 1024 * 1024;

    public AdminController(ApplicationDbContext db, UserManager<User> userManager, IConfiguration configuration,
        IWebHostEnvironment environment)
    {
        _db = db;
        _userManager = userManager;
        _configuration = configuration;
        _environment = environment;
    }

    private string CurrentUserId =>
        User.FindFirst(ClaimTypes.NameIdentifier)?.Value ?? User.FindFirst("nameid")?.Value ?? string.Empty;

    private string ImageUrl(string pictureUrl)
    {
        if (string.IsNullOrWhiteSpace(pictureUrl)) return null;
        if (pictureUrl.StartsWith("http://") || pictureUrl.StartsWith("https://")) return pictureUrl;
        return _configuration["BackendUrl"] + _configuration["LocationImages:ProductsImageLocation"] + pictureUrl;
    }

    [HttpPost("upload-image")]
    [RequestSizeLimit(8 * 1024 * 1024)]
    [RequestFormLimits(MultipartBodyLengthLimit = 8 * 1024 * 1024)]
    public async Task<IActionResult> UploadProductImage(IFormFile file, CancellationToken ct)
    {
        if (file == null || file.Length == 0)
            throw new BadRequestEntityException("فایل تصویر انتخاب نشده است");
        if (file.Length > MaxImageBytes)
            throw new BadRequestEntityException("حجم تصویر نباید بیشتر از ۵ مگابایت باشد");

        var ext = Path.GetExtension(file.FileName ?? string.Empty);
        if (string.IsNullOrEmpty(ext) || !AllowedImageTypes.TryGetValue(ext, out var allowedTypes))
            throw new BadRequestEntityException("فرمت تصویر باید JPG، PNG، WebP یا GIF باشد");

        await using (var stream = file.OpenReadStream())
        {
            var header = new byte[12];
            var read = await stream.ReadAsync(header.AsMemory(0, header.Length), ct);
            if (read < 4 || !HasValidImageSignature(header, ext))
                throw new BadRequestEntityException("محتوای فایل با فرمت تصویر انتخاب‌شده هم‌خوانی ندارد");
        }

        var folder = ProductsImageFolder();
        Directory.CreateDirectory(folder);

        var fileName = $"product-{Guid.NewGuid():N}{ext.ToLowerInvariant()}";
        var fullPath = Path.Combine(folder, fileName);
        await using (var target = System.IO.File.Create(fullPath))
        {
            await file.CopyToAsync(target, ct);
        }

        return Ok(new { pictureUrl = fileName, imageUrl = ImageUrl(fileName) });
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

    private string ProductsImageFolder()
    {
        var webRoot = string.IsNullOrWhiteSpace(_environment.WebRootPath)
            ? Path.Combine(_environment.ContentRootPath, "wwwroot")
            : _environment.WebRootPath;
        var relativeFolder = (_configuration["LocationImages:ProductsImageLocation"] ?? "images/products/")
            .Trim('/').Replace('/', Path.DirectorySeparatorChar);
        return Path.Combine(webRoot, relativeFolder);
    }

    /// <summary>Only images uploaded from the admin panel (product-*) are ever removed from disk.</summary>
    private void TryDeleteUploadedImage(string pictureUrl)
    {
        if (string.IsNullOrWhiteSpace(pictureUrl)) return;
        var fileName = Path.GetFileName(pictureUrl.Trim());
        if (string.IsNullOrWhiteSpace(fileName) || !fileName.StartsWith("product-", StringComparison.OrdinalIgnoreCase))
            return;
        try
        {
            var fullPath = Path.Combine(ProductsImageFolder(), fileName);
            if (System.IO.File.Exists(fullPath)) System.IO.File.Delete(fullPath);
        }
        catch
        {
            // Deleting the file is best-effort; the product row is the source of truth.
        }
    }

    [HttpGet("dashboard")]
    public async Task<IActionResult> GetDashboard(CancellationToken ct)
    {
        var products = await _db.Products.CountAsync(ct);
        var activeProducts = await _db.Products.CountAsync(x => x.IsActive, ct);
        var trashedProducts = await _db.Products.IgnoreQueryFilters().CountAsync(x => x.IsDelete, ct);
        var outOfStock = await _db.Products.CountAsync(x => x.ManageStock && (x.StockQuantity ?? 0) <= 0, ct);
        var brands = await _db.ProductBrand.CountAsync(ct);
        var types = await _db.ProductType.CountAsync(ct);
        var orders = await _db.Order.Include(x => x.DeliveryMethod).Include(x => x.OrderItems).ToListAsync(ct);
        var users = await _db.User.CountAsync(ct);

        var paidOrders = orders.Where(x => x.IsFinally).ToList();
        var revenue = paidOrders.Sum(x => x.GetOriginalTotal());
        var pendingReviews = await _db.ProductReview.CountAsync(x => !x.IsApproved, ct);
        var reviews = await _db.ProductReview.CountAsync(ct);
        var newPartnerships = await _db.BrandPartnership.CountAsync(x => x.Status == PartnershipStatus.New, ct);
        var partnerships = await _db.BrandPartnership.CountAsync(ct);
        var activeDiscounts = await _db.DiscountCode.CountAsync(x => x.IsActive, ct);
        var activeDeliveryMethods = await _db.DeliveryMethod.CountAsync(x => x.IsActive, ct);

        var latestOrders = orders
            .OrderByDescending(x => x.Created)
            .Take(6)
            .Select(ToOrderDto)
            .ToList();

        var pendingOrders = orders.Count(x => x.OrderStatus == OrderStatus.Pending);

        var inactiveProductList = await _db.Products
            .Where(x => !x.IsActive)
            .OrderByDescending(x => x.Id)
            .Take(5)
            .Select(x => new { x.Id, x.Title })
            .ToListAsync(ct);

        return Ok(new
        {
            products,
            activeProducts,
            inactiveProducts = products - activeProducts,
            trashedProducts,
            outOfStock,
            brands,
            types,
            orders = orders.Count,
            paidOrders = paidOrders.Count,
            pendingOrders,
            revenue,
            users,
            pendingReviews,
            reviews,
            newPartnerships,
            partnerships,
            activeDiscounts,
            activeDeliveryMethods,
            latestOrders,
            inactiveProductList
        });
    }

    [HttpGet("products")]
    public async Task<IActionResult> GetProducts(string? search, string? status, int? brandId, int? typeId,
        string? sort, string? direction, int pageIndex = 1, int pageSize = 20, CancellationToken ct = default)
    {
        pageIndex = Math.Max(1, pageIndex);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var all = _db.Products.IgnoreQueryFilters().AsNoTracking();
        var counts = new
        {
            all = await all.CountAsync(x => !x.IsDelete, ct),
            active = await all.CountAsync(x => !x.IsDelete && x.IsActive, ct),
            inactive = await all.CountAsync(x => !x.IsDelete && !x.IsActive, ct),
            trash = await all.CountAsync(x => x.IsDelete, ct)
        };

        var query = all.Include(x => x.ProductBrand).Include(x => x.ProductType)
            .Include(x => x.ProductTypeMappings).ThenInclude(m => m.ProductType)
            .Include(x => x.ProductImages)
            .AsQueryable();

        query = (status ?? "all").ToLowerInvariant() switch
        {
            "active" => query.Where(x => !x.IsDelete && x.IsActive),
            "inactive" => query.Where(x => !x.IsDelete && !x.IsActive),
            "trash" => query.Where(x => x.IsDelete),
            _ => query.Where(x => !x.IsDelete)
        };

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            query = query.Where(x => x.Title.ToLower().Contains(s) ||
                                     (x.Summary != null && x.Summary.ToLower().Contains(s)) ||
                                     (x.Sku != null && x.Sku.ToLower().Contains(s)));
        }

        if (brandId is > 0) query = query.Where(x => x.ProductBrandId == brandId.Value);
        if (typeId is > 0)
            query = query.Where(x => x.ProductTypeId == typeId.Value ||
                                     x.ProductTypeMappings.Any(m => m.ProductTypeId == typeId.Value));

        var desc = string.Equals(direction, "desc", StringComparison.OrdinalIgnoreCase);
        query = (sort ?? "date").ToLowerInvariant() switch
        {
            "title" => desc ? query.OrderByDescending(x => x.Title) : query.OrderBy(x => x.Title),
            "price" => desc ? query.OrderByDescending(x => x.Price) : query.OrderBy(x => x.Price),
            "stock" => desc
                ? query.OrderByDescending(x => x.ManageStock ? (x.StockQuantity ?? 0) : int.MaxValue)
                : query.OrderBy(x => x.ManageStock ? (x.StockQuantity ?? 0) : int.MaxValue),
            _ => desc ? query.OrderByDescending(x => x.Id) : query.OrderBy(x => x.Id)
        };

        var total = await query.CountAsync(ct);
        var entities = await query
            .Skip((pageIndex - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        var items = entities.Select(ToAdminProductDto).ToList();
        return Ok(new { pageIndex, pageSize, total, counts, items });
    }

    [HttpGet("products/{id:int}")]
    public async Task<IActionResult> GetProduct(int id, CancellationToken ct)
    {
        var product = await _db.Products.IgnoreQueryFilters().AsNoTracking()
            .Include(x => x.ProductBrand)
            .Include(x => x.ProductType)
            .Include(x => x.ProductTypeMappings).ThenInclude(m => m.ProductType)
            .Include(x => x.ProductImages)
            .FirstOrDefaultAsync(x => x.Id == id, ct);
        if (product == null) throw new NotFoundEntityException("محصول مورد نظر یافت نشد");

        return Ok(ToAdminProductDto(product));
    }

    private AdminProductDto ToAdminProductDto(Product product)
    {
        var mappings = product.ProductTypeMappings ?? new List<ProductProductType>();
        var ordered = mappings
            .OrderBy(m => m.ProductTypeId == product.ProductTypeId ? 0 : 1)
            .ThenBy(m => m.ProductTypeId)
            .ToList();
        var typeIds = ordered.Count > 0
            ? ordered.Select(m => m.ProductTypeId).ToList()
            : new List<int> { product.ProductTypeId };
        var typeTitles = ordered.Count > 0
            ? ordered.Select(m => m.ProductType?.Title).Where(t => !string.IsNullOrWhiteSpace(t)).ToList()
            : new List<string> { product.ProductType?.Title };
        var gallery = (product.ProductImages ?? new List<ProductImage>())
            .Where(g => g != null && !string.IsNullOrWhiteSpace(g.Image))
            .OrderBy(g => g.SortOrder).ThenBy(g => g.Id)
            .Select(g => new AdminProductGalleryDto
            {
                Id = g.Id,
                Image = g.Image,
                ImageUrl = ImageUrl(g.Image),
                SortOrder = g.SortOrder
            })
            .ToList();

        return new AdminProductDto
        {
            Id = product.Id,
            Title = product.Title,
            Price = product.Price,
            PictureUrl = product.PictureUrl,
            ImageUrl = ImageUrl(product.PictureUrl),
            ProductTypeId = product.ProductTypeId,
            ProductBrandId = product.ProductBrandId,
            ProductType = product.ProductType?.Title,
            ProductBrand = product.ProductBrand?.Title,
            Description = product.Description,
            Summary = product.Summary,
            Sku = product.Sku,
            ManageStock = product.ManageStock,
            StockQuantity = product.StockQuantity,
            IsActive = product.IsActive,
            IsDelete = product.IsDelete,
            Created = product.Created,
            ProductTypeIds = typeIds,
            ProductTypeTitles = typeTitles,
            Gallery = gallery
        };
    }

    [HttpPost("products")]
    public async Task<IActionResult> CreateProduct([FromBody] AdminProductRequest request, CancellationToken ct)
    {
        ValidateProduct(request);
        var typeIds = NormalizeTypeIds(request);
        var gallery = NormalizeGallery(request);
        await ValidateProductLookups(request, typeIds, ct);

        var product = new Product
        {
            Title = request.Title.Trim(),
            Price = request.Price,
            PictureUrl = (request.PictureUrl ?? string.Empty).Trim(),
            ProductTypeId = typeIds[0],
            ProductBrandId = request.ProductBrandId,
            Description = request.Description?.Trim(),
            Summary = request.Summary?.Trim(),
            Sku = NormalizeSku(request.Sku),
            ManageStock = request.ManageStock,
            StockQuantity = request.ManageStock ? Math.Max(0, request.StockQuantity ?? 0) : null,
            IsActive = request.IsActive,
            Created = DateTime.Now,
            CreatedBy = CurrentUserId,
            ProductTypeMappings = typeIds.Select(tid => new ProductProductType { ProductTypeId = tid }).ToList(),
            ProductImages = gallery.Select((img, idx) => new ProductImage { Image = img, SortOrder = idx + 1 }).ToList()
        };
        _db.Products.Add(product);
        await _db.SaveChangesAsync(ct);
        CacheVersion.Bump();
        return Ok(new { id = product.Id });
    }

    [HttpPut("products/{id:int}")]
    public async Task<IActionResult> UpdateProduct(int id, [FromBody] AdminProductRequest request, CancellationToken ct)
    {
        ValidateProduct(request);
        var typeIds = NormalizeTypeIds(request);
        var gallery = NormalizeGallery(request);
        var product = await _db.Products.IgnoreQueryFilters()
            .Include(x => x.ProductTypeMappings)
            .Include(x => x.ProductImages)
            .FirstOrDefaultAsync(x => x.Id == id, ct);
        if (product == null) throw new NotFoundEntityException("محصول مورد نظر یافت نشد");
        if (product.IsDelete)
            throw new BadRequestEntityException("این محصول در سطل زباله است؛ ابتدا آن را بازیابی کنید");
        await ValidateProductLookups(request, typeIds, ct);

        product.Title = request.Title.Trim();
        product.Price = request.Price;
        product.PictureUrl = (request.PictureUrl ?? string.Empty).Trim();
        product.ProductTypeId = typeIds[0];
        product.ProductBrandId = request.ProductBrandId;
        product.Description = request.Description?.Trim();
        product.Summary = request.Summary?.Trim();
        product.Sku = NormalizeSku(request.Sku);
        product.ManageStock = request.ManageStock;
        product.StockQuantity = request.ManageStock ? Math.Max(0, request.StockQuantity ?? 0) : null;
        product.IsActive = request.IsActive;

        var removedMappings = product.ProductTypeMappings
            .Where(m => !typeIds.Contains(m.ProductTypeId)).ToList();
        foreach (var map in removedMappings) product.ProductTypeMappings.Remove(map);
        foreach (var tid in typeIds.Where(tid => product.ProductTypeMappings.All(m => m.ProductTypeId != tid)))
            product.ProductTypeMappings.Add(new ProductProductType { ProductId = product.Id, ProductTypeId = tid });

        product.ProductImages.Clear();
        for (var i = 0; i < gallery.Count; i++)
            product.ProductImages.Add(new ProductImage { ProductId = product.Id, Image = gallery[i], SortOrder = i + 1 });

        product.LastModified = DateTime.Now;
        product.LastModifiedBy = CurrentUserId;
        await _db.SaveChangesAsync(ct);
        CacheVersion.Bump();
        return Ok(new { id = product.Id });
    }

    /// <summary>Moves the product to the trash (soft delete).</summary>
    [HttpDelete("products/{id:int}")]
    public async Task<IActionResult> DeleteProduct(int id, CancellationToken ct)
    {
        var product = await _db.Products.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (product == null) throw new NotFoundEntityException("محصول مورد نظر یافت نشد");
        product.IsDelete = true;
        product.LastModified = DateTime.Now;
        product.LastModifiedBy = CurrentUserId;
        await _db.SaveChangesAsync(ct);
        CacheVersion.Bump();
        return Ok(new { id });
    }

    [HttpPost("products/{id:int}/restore")]
    public async Task<IActionResult> RestoreProduct(int id, CancellationToken ct)
    {
        var product = await _db.Products.IgnoreQueryFilters().FirstOrDefaultAsync(x => x.Id == id, ct);
        if (product == null) throw new NotFoundEntityException("محصول مورد نظر یافت نشد");
        product.IsDelete = false;
        product.LastModified = DateTime.Now;
        product.LastModifiedBy = CurrentUserId;
        await _db.SaveChangesAsync(ct);
        CacheVersion.Bump();
        return Ok(new { id });
    }

    /// <summary>Permanently removes a trashed product (and its uploaded image).</summary>
    [HttpDelete("products/{id:int}/permanent")]
    public async Task<IActionResult> DeleteProductPermanently(int id, CancellationToken ct)
    {
        var product = await _db.Products.IgnoreQueryFilters()
            .Include(x => x.ProductImages)
            .FirstOrDefaultAsync(x => x.Id == id, ct);
        if (product == null) throw new NotFoundEntityException("محصول مورد نظر یافت نشد");
        if (!product.IsDelete)
            throw new BadRequestEntityException("برای حذف همیشگی، ابتدا محصول را به سطل زباله منتقل کنید");

        var pictures = new List<string> { product.PictureUrl };
        pictures.AddRange(product.ProductImages.Select(x => x.Image));
        _db.Products.Remove(product);
        await _db.SaveChangesAsync(ct);
        pictures.ForEach(TryDeleteUploadedImage);
        CacheVersion.Bump();
        return Ok(new { id });
    }

    [HttpPost("products/bulk")]
    public async Task<IActionResult> BulkProducts([FromBody] AdminProductBulkRequest request, CancellationToken ct)
    {
        var action = (request?.Action ?? string.Empty).Trim().ToLowerInvariant();
        var ids = (request?.Ids ?? new List<int>()).Where(x => x > 0).Distinct().ToList();
        if (ids.Count == 0) throw new BadRequestEntityException("هیچ محصولی انتخاب نشده است");
        if (ids.Count > 200) throw new BadRequestEntityException("حداکثر ۲۰۰ محصول را می‌توان همزمان تغییر داد");

        var allowed = new[] { "trash", "restore", "delete", "activate", "deactivate" };
        if (!allowed.Contains(action)) throw new BadRequestEntityException("عملیات گروهی نامعتبر است");

        var products = await _db.Products.IgnoreQueryFilters()
            .Include(x => x.ProductImages)
            .Where(x => ids.Contains(x.Id)).ToListAsync(ct);
        if (products.Count == 0) throw new NotFoundEntityException("محصولی برای این عملیات یافت نشد");

        var affected = 0;
        var pictures = new List<string>();
        foreach (var product in products)
        {
            switch (action)
            {
                case "trash" when !product.IsDelete:
                    product.IsDelete = true;
                    affected++;
                    break;
                case "restore" when product.IsDelete:
                    product.IsDelete = false;
                    affected++;
                    break;
                case "activate" when !product.IsDelete && !product.IsActive:
                    product.IsActive = true;
                    affected++;
                    break;
                case "deactivate" when !product.IsDelete && product.IsActive:
                    product.IsActive = false;
                    affected++;
                    break;
                case "delete" when product.IsDelete:
                    _db.Products.Remove(product);
                    pictures.Add(product.PictureUrl);
                    pictures.AddRange(product.ProductImages.Select(x => x.Image));
                    affected++;
                    break;
            }

            if (action != "delete")
            {
                product.LastModified = DateTime.Now;
                product.LastModifiedBy = CurrentUserId;
            }
        }

        await _db.SaveChangesAsync(ct);
        if (pictures.Count > 0) pictures.ForEach(TryDeleteUploadedImage);
        CacheVersion.Bump();
        return Ok(new { affected, action });
    }

    private async Task ValidateProductLookups(AdminProductRequest request, List<int> typeIds, CancellationToken ct)
    {
        var matchedTypes = await _db.ProductType.CountAsync(x => typeIds.Contains(x.Id), ct);
        if (matchedTypes != typeIds.Count)
            throw new BadRequestEntityException("دسته‌بندی انتخاب‌شده معتبر نیست");
        if (!await _db.ProductBrand.AnyAsync(x => x.Id == request.ProductBrandId, ct))
            throw new BadRequestEntityException("برند انتخاب‌شده معتبر نیست");
    }

    /// <summary>Resolves the ordered category list (primary first) from the optional multi-category request.</summary>
    private static List<int> NormalizeTypeIds(AdminProductRequest request)
    {
        if (request.ProductTypeId <= 0)
            throw new BadRequestEntityException("دسته‌بندی انتخاب‌شده معتبر نیست");
        var typeIds = (request.ProductTypeIds ?? new List<int>()).Where(x => x > 0).Distinct().ToList();
        // The primary category always leads the list, regardless of the order sent by the client.
        typeIds.Remove(request.ProductTypeId);
        typeIds.Insert(0, request.ProductTypeId);
        if (typeIds.Count > 10)
            throw new BadRequestEntityException("حداکثر ۱۰ دسته‌بندی را می‌توان برای یک محصول انتخاب کرد");
        return typeIds;
    }

    /// <summary>Validates and cleans the optional gallery image list (cover image excluded, duplicates removed).</summary>
    private static List<string> NormalizeGallery(AdminProductRequest request)
    {
        var cover = (request.PictureUrl ?? string.Empty).Trim();
        var result = new List<string>();
        foreach (var raw in request.GalleryImages ?? new List<string>())
        {
            var image = (raw ?? string.Empty).Trim();
            if (image.Length == 0) continue;
            if (image.Length > 100)
                throw new BadRequestEntityException("نام فایل تصویر گالری حداکثر ۱۰۰ کاراکتر است");
            if (image.Contains("..") || image.Contains("/") || image.Contains("\\"))
                throw new BadRequestEntityException("نام فایل تصویر گالری نامعتبر است");
            if (image == cover) continue;
            if (!result.Contains(image)) result.Add(image);
        }
        if (result.Count > 10)
            throw new BadRequestEntityException("حداکثر ۱۰ تصویر می‌توانید در گالری محصول قرار دهید");
        return result;
    }

    private static string NormalizeSku(string sku)
    {
        var value = sku?.Trim();
        return string.IsNullOrWhiteSpace(value) ? null : value;
    }

    private static void ValidateProduct(AdminProductRequest request)
    {
        if (request == null || string.IsNullOrWhiteSpace(request.Title))
            throw new BadRequestEntityException("عنوان محصول الزامی است");
        if (request.Title.Trim().Length > 100)
            throw new BadRequestEntityException("عنوان محصول حداکثر ۱۰۰ کاراکتر است");
        if (request.Price <= 0)
            throw new BadRequestEntityException("قیمت محصول باید بزرگ‌تر از صفر باشد");
        if ((request.Summary?.Length ?? 0) > 100)
            throw new BadRequestEntityException("خلاصه محصول حداکثر ۱۰۰ کاراکتر است");
        if ((request.Description?.Length ?? 0) > 500)
            throw new BadRequestEntityException("توضیحات محصول حداکثر ۵۰۰ کاراکتر است");
        if ((request.PictureUrl?.Length ?? 0) > 100)
            throw new BadRequestEntityException("نام فایل تصویر حداکثر ۱۰۰ کاراکتر است");
        if ((request.Sku?.Trim().Length ?? 0) > 50)
            throw new BadRequestEntityException("کد کالا (SKU) حداکثر ۵۰ کاراکتر است");
        if (request.ManageStock && request.StockQuantity is < 0)
            throw new BadRequestEntityException("موجودی نمی‌تواند منفی باشد");
        if (request.ManageStock && request.StockQuantity is > 1_000_000)
            throw new BadRequestEntityException("موجودی وارد شده معتبر نیست");
    }

    [HttpGet("brands")]
    public async Task<IActionResult> GetBrands(CancellationToken ct)
    {
        var items = await _db.ProductBrand.AsNoTracking()
            .OrderBy(x => x.Title)
            .Select(x => new
            {
                x.Id,
                x.Title,
                x.Summary,
                x.Description,
                x.IsActive,
                productsCount = _db.Products.Count(p => p.ProductBrandId == x.Id)
            })
            .ToListAsync(ct);
        return Ok(items);
    }

    [HttpPost("brands")]
    public async Task<IActionResult> CreateBrand([FromBody] AdminTaxonomyRequest request, CancellationToken ct)
    {
        await ValidateTaxonomy(request, null, true, ct);
        var brand = new ProductBrand
        {
            Title = request.Title.Trim(),
            Summary = request.Summary?.Trim(),
            Description = request.Description?.Trim(),
            IsActive = request.IsActive,
            Created = DateTime.Now,
            CreatedBy = CurrentUserId
        };
        _db.ProductBrand.Add(brand);
        await _db.SaveChangesAsync(ct);
        CacheVersion.Bump();
        return Ok(new { id = brand.Id });
    }

    [HttpPut("brands/{id:int}")]
    public async Task<IActionResult> UpdateBrand(int id, [FromBody] AdminTaxonomyRequest request, CancellationToken ct)
    {
        var brand = await _db.ProductBrand.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (brand == null) throw new NotFoundEntityException("برند مورد نظر یافت نشد");
        await ValidateTaxonomy(request, id, true, ct);
        brand.Title = request.Title.Trim();
        brand.Summary = request.Summary?.Trim();
        brand.Description = request.Description?.Trim();
        brand.IsActive = request.IsActive;
        brand.LastModified = DateTime.Now;
        brand.LastModifiedBy = CurrentUserId;
        await _db.SaveChangesAsync(ct);
        CacheVersion.Bump();
        return Ok(new { id = brand.Id });
    }

    [HttpDelete("brands/{id:int}")]
    public async Task<IActionResult> DeleteBrand(int id, CancellationToken ct)
    {
        var brand = await _db.ProductBrand.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (brand == null) throw new NotFoundEntityException("برند مورد نظر یافت نشد");
        if (await _db.Products.AnyAsync(x => x.ProductBrandId == id, ct))
            throw new BadRequestEntityException("ابتدا محصولات این برند را حذف یا به برند دیگری منتقل کنید");
        brand.IsDelete = true;
        brand.LastModified = DateTime.Now;
        brand.LastModifiedBy = CurrentUserId;
        await _db.SaveChangesAsync(ct);
        CacheVersion.Bump();
        return Ok(new { id });
    }

    [HttpGet("types")]
    public async Task<IActionResult> GetTypes(CancellationToken ct)
    {
        var items = await _db.ProductType.AsNoTracking()
            .OrderBy(x => x.Title)
            .Select(x => new
            {
                x.Id,
                x.Title,
                x.Summary,
                x.Description,
                x.IsActive,
                productsCount = _db.Products.Count(p => p.ProductTypeId == x.Id ||
                                                        p.ProductTypeMappings.Any(m => m.ProductTypeId == x.Id))
            })
            .ToListAsync(ct);
        return Ok(items);
    }

    [HttpPost("types")]
    public async Task<IActionResult> CreateType([FromBody] AdminTaxonomyRequest request, CancellationToken ct)
    {
        await ValidateTaxonomy(request, null, false, ct);
        var type = new ProductType
        {
            Title = request.Title.Trim(),
            Summary = request.Summary?.Trim(),
            Description = request.Description?.Trim(),
            IsActive = request.IsActive,
            Created = DateTime.Now,
            CreatedBy = CurrentUserId
        };
        _db.ProductType.Add(type);
        await _db.SaveChangesAsync(ct);
        CacheVersion.Bump();
        return Ok(new { id = type.Id });
    }

    [HttpPut("types/{id:int}")]
    public async Task<IActionResult> UpdateType(int id, [FromBody] AdminTaxonomyRequest request, CancellationToken ct)
    {
        var type = await _db.ProductType.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (type == null) throw new NotFoundEntityException("دسته‌بندی مورد نظر یافت نشد");
        await ValidateTaxonomy(request, id, false, ct);
        type.Title = request.Title.Trim();
        type.Summary = request.Summary?.Trim();
        type.Description = request.Description?.Trim();
        type.IsActive = request.IsActive;
        type.LastModified = DateTime.Now;
        type.LastModifiedBy = CurrentUserId;
        await _db.SaveChangesAsync(ct);
        CacheVersion.Bump();
        return Ok(new { id = type.Id });
    }

    [HttpDelete("types/{id:int}")]
    public async Task<IActionResult> DeleteType(int id, CancellationToken ct)
    {
        var type = await _db.ProductType.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (type == null) throw new NotFoundEntityException("دسته‌بندی مورد نظر یافت نشد");
        if (await _db.Products.AnyAsync(x => x.ProductTypeId == id ||
                                             x.ProductTypeMappings.Any(m => m.ProductTypeId == id), ct))
            throw new BadRequestEntityException("ابتدا محصولات این دسته‌بندی را حذف یا به دسته‌بندی دیگری منتقل کنید");
        type.IsDelete = true;
        type.LastModified = DateTime.Now;
        type.LastModifiedBy = CurrentUserId;
        await _db.SaveChangesAsync(ct);
        CacheVersion.Bump();
        return Ok(new { id });
    }

    private async Task ValidateTaxonomy(AdminTaxonomyRequest request, int? id, bool isBrand, CancellationToken ct)
    {
        if (request == null || string.IsNullOrWhiteSpace(request.Title))
            throw new BadRequestEntityException(isBrand ? "عنوان برند الزامی است" : "عنوان دسته‌بندی الزامی است");
        if (request.Title.Trim().Length > 100)
            throw new BadRequestEntityException("عنوان حداکثر ۱۰۰ کاراکتر است");
        if ((request.Summary?.Length ?? 0) > 100)
            throw new BadRequestEntityException("خلاصه حداکثر ۱۰۰ کاراکتر است");
        if ((request.Description?.Length ?? 0) > 500)
            throw new BadRequestEntityException("توضیحات حداکثر ۵۰۰ کاراکتر است");
        var title = request.Title.Trim();
        var duplicate = isBrand
            ? await _db.ProductBrand.AnyAsync(x => x.Title == title && (!id.HasValue || x.Id != id.Value), ct)
            : await _db.ProductType.AnyAsync(x => x.Title == title && (!id.HasValue || x.Id != id.Value), ct);
        if (duplicate) throw new BadRequestEntityException("موردی با این عنوان قبلاً ثبت شده است");
    }

    [HttpGet("orders")]
    public async Task<IActionResult> GetOrders(int? status, string? search, CancellationToken ct = default)
    {
        var grouped = await _db.Order.AsNoTracking()
            .GroupBy(x => (int)x.OrderStatus)
            .Select(g => new { status = g.Key, count = g.Count() })
            .ToListAsync(ct);
        var all = grouped.Sum(x => x.count);
        var counts = new Dictionary<string, int> { ["all"] = all };
        foreach (var item in grouped) counts[item.status.ToString()] = item.count;

        var query = _db.Order.AsNoTracking()
            .Include(x => x.DeliveryMethod)
            .Include(x => x.OrderItems)
            .AsQueryable();
        if (status.HasValue) query = query.Where(x => (int)x.OrderStatus == status.Value);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            query = query.Where(x => x.BuyerPhoneNumber.Contains(s) ||
                                     (x.TrackingCode != null && x.TrackingCode.ToLower().Contains(s)));
        }
        var orders = await query.OrderByDescending(x => x.Created).ToListAsync(ct);
        return Ok(new { counts, items = orders.Select(ToOrderDto).ToList() });
    }

    [HttpGet("orders/{id:int}")]
    public async Task<IActionResult> GetOrder(int id, CancellationToken ct)
    {
        var order = await _db.Order.AsNoTracking()
            .Include(x => x.DeliveryMethod)
            .Include(x => x.OrderItems)
            .FirstOrDefaultAsync(x => x.Id == id, ct);
        if (order == null) throw new NotFoundEntityException("سفارش مورد نظر یافت نشد");
        return Ok(ToOrderDto(order));
    }

    [HttpPut("orders/{id:int}/status")]
    public async Task<IActionResult> UpdateOrderStatus(int id, [FromBody] AdminOrderStatusRequest request,
        CancellationToken ct)
    {
        var order = await _db.Order.Include(x => x.DeliveryMethod).Include(x => x.OrderItems)
            .FirstOrDefaultAsync(x => x.Id == id, ct);
        if (order == null) throw new NotFoundEntityException("سفارش مورد نظر یافت نشد");
        if (!Enum.IsDefined(typeof(OrderStatus), request.Status))
            throw new BadRequestEntityException("وضعیت سفارش معتبر نیست");
        if ((request.TrackingCode?.Trim().Length ?? 0) > 100)
            throw new BadRequestEntityException("کد رهگیری حداکثر ۱۰۰ کاراکتر است");
        order.OrderStatus = (OrderStatus)request.Status;
        if (request.TrackingCode != null) order.TrackingCode = request.TrackingCode.Trim();
        order.LastModified = DateTime.Now;
        order.LastModifiedBy = CurrentUserId;
        await _db.SaveChangesAsync(ct);
        return Ok(ToOrderDto(order));
    }

    private static object ToOrderDto(Order order)
    {
        return new
        {
            order.Id,
            order.BuyerPhoneNumber,
            order.SubTotal,
            order.TrackingCode,
            order.IsFinally,
            order.Created,
            order.PortalType,
            order.Authority,
            status = (int)order.OrderStatus,
            statusName = order.OrderStatus.ToString(),
            total = order.GetOriginalTotal(),
            discountCode = order.DiscountCode,
            discountAmount = order.DiscountAmount,
            deliveryMethod = order.DeliveryMethod == null
                ? null
                : new
                {
                    order.DeliveryMethod.Id,
                    order.DeliveryMethod.ShortName,
                    order.DeliveryMethod.DeliveryTime,
                    order.DeliveryMethod.Description,
                    order.DeliveryMethod.Price
                },
            shipToAddress = order.ShipToAddress,
            orderItems = order.OrderItems.Select(i => new
            {
                i.Id,
                i.Quantity,
                i.Price,
                productItemId = i.ItemOrdered?.ProductItemId,
                productName = i.ItemOrdered?.ProductName,
                productBrandName = i.ItemOrdered?.ProductBrandName,
                productTypeName = i.ItemOrdered?.ProductTypeName,
                pictureUrl = i.ItemOrdered?.PictureUrl
            })
        };
    }

    [HttpGet("users")]
    public async Task<IActionResult> GetUsers(string? search, string? role, CancellationToken ct = default)
    {
        var query = _userManager.Users.AsNoTracking().AsQueryable();
        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            query = query.Where(x => x.PhoneNumber.Contains(s) ||
                                     (x.DisplayName != null && x.DisplayName.ToLower().Contains(s)) ||
                                     (x.UserName != null && x.UserName.ToLower().Contains(s)));
        }
        var users = await query.OrderBy(x => x.UserName).ToListAsync(ct);
        var rows = new List<AdminUserRow>();
        foreach (var user in users)
        {
            var roles = await _userManager.GetRolesAsync(user);
            rows.Add(new AdminUserRow
            {
                Id = user.Id,
                UserName = user.UserName,
                PhoneNumber = user.PhoneNumber,
                DisplayName = user.DisplayName,
                Email = user.Email,
                NationalCode = user.NationalCode,
                Roles = roles.ToList(),
                OrdersCount = await _db.Order.CountAsync(x => x.BuyerPhoneNumber == user.PhoneNumber, ct)
            });
        }

        var adminRole = RoleType.Admin.ToString();
        var adminCount = rows.Count(x => x.Roles.Contains(adminRole));
        var counts = new
        {
            all = rows.Count,
            admin = adminCount,
            user = rows.Count - adminCount
        };

        var wanted = (role ?? string.Empty).Trim().ToLowerInvariant();
        var items = wanted switch
        {
            "admin" => rows.Where(x => x.Roles.Contains(adminRole)),
            "user" => rows.Where(x => !x.Roles.Contains(adminRole)),
            _ => rows
        };

        return Ok(new { counts, items = items.ToList() });
    }

    [HttpPut("users/{id}/role")]
    public async Task<IActionResult> UpdateUserRole(string id, [FromBody] AdminUserRoleRequest request,
        CancellationToken ct)
    {
        var user = await _userManager.FindByIdAsync(id);
        if (user == null) throw new NotFoundEntityException("کاربر مورد نظر یافت نشد");
        var role = request?.Role == RoleType.Admin.ToString()
            ? RoleType.Admin.ToString()
            : RoleType.User.ToString();
        if (role == RoleType.User.ToString() && id == CurrentUserId)
            throw new BadRequestEntityException("نمی‌توانید نقش مدیر را از حساب خودتان بردارید");

        var currentRoles = await _userManager.GetRolesAsync(user);
        if (currentRoles.Any()) await _userManager.RemoveFromRolesAsync(user, currentRoles);
        var addResult = await _userManager.AddToRoleAsync(user, role);
        if (!addResult.Succeeded)
            throw new BadRequestEntityException(addResult.Errors.FirstOrDefault()?.Description ?? "تغییر نقش ناموفق بود");
        return Ok(new { id, roles = new[] { role } });
    }
}
