using System.Security.Claims;
using Application.Helpers;
using Domain.Entities.Identity;
using Domain.Entities.Order;
using Domain.Entities.ProductEntity;
using Domain.Enums;
using Domain.Exceptions;
using Infrastructure.Persistence.Context;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Web.Controllers;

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
    public bool IsActive { get; set; }
    public DateTime Created { get; set; }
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
    public bool IsActive { get; set; } = true;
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

        var webRoot = string.IsNullOrWhiteSpace(_environment.WebRootPath)
            ? Path.Combine(_environment.ContentRootPath, "wwwroot")
            : _environment.WebRootPath;
        var relativeFolder = (_configuration["LocationImages:ProductsImageLocation"] ?? "images/products/")
            .Trim('/').Replace('/', Path.DirectorySeparatorChar);
        var folder = Path.Combine(webRoot, relativeFolder);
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

    [HttpGet("dashboard")]
    public async Task<IActionResult> GetDashboard(CancellationToken ct)
    {
        var products = await _db.Products.CountAsync(ct);
        var activeProducts = await _db.Products.CountAsync(x => x.IsActive, ct);
        var brands = await _db.ProductBrand.CountAsync(ct);
        var types = await _db.ProductType.CountAsync(ct);
        var orders = await _db.Order.Include(x => x.DeliveryMethod).ToListAsync(ct);
        var users = await _db.User.CountAsync(ct);

        var paidOrders = orders.Where(x => x.IsFinally).ToList();
        var revenue = paidOrders.Sum(x => x.SubTotal + (x.DeliveryMethod?.Price ?? 0));

        var latestOrders = orders
            .OrderByDescending(x => x.Created)
            .Take(6)
            .Select(ToOrderDto)
            .ToList();

        var lowStockProducts = await _db.Products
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
            brands,
            types,
            orders = orders.Count,
            paidOrders = paidOrders.Count,
            revenue,
            users,
            latestOrders,
            inactiveProductList = lowStockProducts
        });
    }

    [HttpGet("products")]
    public async Task<IActionResult> GetProducts(string? search, int pageIndex = 1, int pageSize = 20,
        CancellationToken ct = default)
    {
        pageIndex = Math.Max(1, pageIndex);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var query = _db.Products.AsNoTracking()
            .Include(x => x.ProductBrand)
            .Include(x => x.ProductType)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            query = query.Where(x => x.Title.ToLower().Contains(s) || x.Summary.ToLower().Contains(s));
        }

        var total = await query.CountAsync(ct);
        var items = await query
            .OrderByDescending(x => x.Id)
            .Skip((pageIndex - 1) * pageSize)
            .Take(pageSize)
            .Select(x => new AdminProductDto
            {
                Id = x.Id,
                Title = x.Title,
                Price = x.Price,
                PictureUrl = x.PictureUrl,
                ProductTypeId = x.ProductTypeId,
                ProductBrandId = x.ProductBrandId,
                ProductType = x.ProductType.Title,
                ProductBrand = x.ProductBrand.Title,
                Description = x.Description,
                Summary = x.Summary,
                IsActive = x.IsActive,
                Created = x.Created
            })
            .ToListAsync(ct);

        items.ForEach(x => x.ImageUrl = ImageUrl(x.PictureUrl));
        return Ok(new { pageIndex, pageSize, total, items });
    }

    [HttpPost("products")]
    public async Task<IActionResult> CreateProduct([FromBody] AdminProductRequest request, CancellationToken ct)
    {
        ValidateProduct(request);
        if (!await _db.ProductType.AnyAsync(x => x.Id == request.ProductTypeId, ct))
            throw new BadRequestEntityException("دسته‌بندی انتخاب‌شده معتبر نیست");
        if (!await _db.ProductBrand.AnyAsync(x => x.Id == request.ProductBrandId, ct))
            throw new BadRequestEntityException("برند انتخاب‌شده معتبر نیست");

        var product = new Product
        {
            Title = request.Title.Trim(),
            Price = request.Price,
            PictureUrl = (request.PictureUrl ?? string.Empty).Trim(),
            ProductTypeId = request.ProductTypeId,
            ProductBrandId = request.ProductBrandId,
            Description = request.Description?.Trim(),
            Summary = request.Summary?.Trim(),
            IsActive = request.IsActive,
            Created = DateTime.Now,
            CreatedBy = CurrentUserId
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
        var product = await _db.Products.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (product == null) throw new NotFoundEntityException("محصول مورد نظر یافت نشد");
        if (!await _db.ProductType.AnyAsync(x => x.Id == request.ProductTypeId, ct))
            throw new BadRequestEntityException("دسته‌بندی انتخاب‌شده معتبر نیست");
        if (!await _db.ProductBrand.AnyAsync(x => x.Id == request.ProductBrandId, ct))
            throw new BadRequestEntityException("برند انتخاب‌شده معتبر نیست");

        product.Title = request.Title.Trim();
        product.Price = request.Price;
        product.PictureUrl = (request.PictureUrl ?? string.Empty).Trim();
        product.ProductTypeId = request.ProductTypeId;
        product.ProductBrandId = request.ProductBrandId;
        product.Description = request.Description?.Trim();
        product.Summary = request.Summary?.Trim();
        product.IsActive = request.IsActive;
        product.LastModified = DateTime.Now;
        product.LastModifiedBy = CurrentUserId;
        await _db.SaveChangesAsync(ct);
        CacheVersion.Bump();
        return Ok(new { id = product.Id });
    }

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
                productsCount = _db.Products.Count(p => p.ProductTypeId == x.Id)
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
        if (await _db.Products.AnyAsync(x => x.ProductTypeId == id, ct))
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
        return Ok(orders.Select(ToOrderDto).ToList());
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
            total = order.SubTotal + (order.DeliveryMethod?.Price ?? 0),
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
    public async Task<IActionResult> GetUsers(string? search, CancellationToken ct = default)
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
        var result = new List<object>();
        foreach (var user in users)
        {
            var roles = await _userManager.GetRolesAsync(user);
            result.Add(new
            {
                user.Id,
                user.UserName,
                user.PhoneNumber,
                user.DisplayName,
                user.Email,
                user.NationalCode,
                roles,
                ordersCount = await _db.Order.CountAsync(x => x.BuyerPhoneNumber == user.PhoneNumber, ct)
            });
        }
        return Ok(result);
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
