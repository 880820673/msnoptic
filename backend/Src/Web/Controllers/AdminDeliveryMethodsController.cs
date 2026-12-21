using Domain.Entities.Order;
using Domain.Exceptions;
using Infrastructure.Persistence.Context;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Web.Controllers;

public class AdminDeliveryMethodRequest
{
    public string ShortName { get; set; }
    public string DeliveryTime { get; set; }
    public string Description { get; set; }
    public decimal Price { get; set; }
    public bool IsActive { get; set; } = true;
}

[ApiController]
[Route("api/admin/delivery-methods")]
[Authorize(Roles = "Admin")]
public class AdminDeliveryMethodsController : AdminApiControllerBase
{
    private readonly ApplicationDbContext _db;

    public AdminDeliveryMethodsController(ApplicationDbContext db)
    {
        _db = db;
    }

    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken ct = default)
    {
        var methods = await _db.DeliveryMethod.AsNoTracking()
            .OrderBy(x => x.Price)
            .ThenBy(x => x.Id)
            .ToListAsync(ct);
        var ids = methods.Select(x => x.Id).ToList();
        var counts = await _db.Order.IgnoreQueryFilters().AsNoTracking()
            .Where(x => x.DeliveryMethodId != null && ids.Contains(x.DeliveryMethodId.Value))
            .GroupBy(x => x.DeliveryMethodId!.Value)
            .Select(g => new { id = g.Key, count = g.Count() })
            .ToDictionaryAsync(x => x.id, x => x.count, ct);

        var items = methods.Select(x => ToDto(x, counts.TryGetValue(x.Id, out var count) ? count : 0)).ToList();
        return Ok(new { items });
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] AdminDeliveryMethodRequest request, CancellationToken ct)
    {
        var values = Validate(request);
        if (await _db.DeliveryMethod.AnyAsync(x => x.ShortName == values.ShortName, ct))
            throw new BadRequestEntityException("روشی با این نام قبلاً ثبت شده است");

        var method = new DeliveryMethod
        {
            ShortName = values.ShortName,
            DeliveryTime = values.DeliveryTime,
            Description = values.Description,
            Price = values.Price,
            IsActive = request.IsActive
        };
        _db.DeliveryMethod.Add(method);
        await _db.SaveChangesAsync(ct);
        return Ok(new { id = method.Id });
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, [FromBody] AdminDeliveryMethodRequest request, CancellationToken ct)
    {
        var method = await _db.DeliveryMethod.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (method == null) throw new NotFoundEntityException("روش ارسال مورد نظر یافت نشد");

        var values = Validate(request);
        if (await _db.DeliveryMethod.AnyAsync(x => x.ShortName == values.ShortName && x.Id != id, ct))
            throw new BadRequestEntityException("روشی با این نام قبلاً ثبت شده است");

        method.ShortName = values.ShortName;
        method.DeliveryTime = values.DeliveryTime;
        method.Description = values.Description;
        method.Price = values.Price;
        method.IsActive = request.IsActive;
        await _db.SaveChangesAsync(ct);
        return Ok(new { id = method.Id });
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        var method = await _db.DeliveryMethod.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (method == null) throw new NotFoundEntityException("روش ارسال مورد نظر یافت نشد");

        var used = await _db.Order.IgnoreQueryFilters().AnyAsync(x => x.DeliveryMethodId == id, ct);
        if (used)
            throw new BadRequestEntityException(
                "این روش ارسال در سفارش‌های ثبت‌شده استفاده شده و قابل حذف نیست؛ می‌توانید آن را غیرفعال کنید");

        method.IsDelete = true;
        await _db.SaveChangesAsync(ct);
        return Ok(new { id = method.Id });
    }

    private static (string ShortName, string DeliveryTime, string Description, decimal Price) Validate(
        AdminDeliveryMethodRequest request)
    {
        if (request == null) throw new BadRequestEntityException("اطلاعات روش ارسال نامعتبر است");
        var shortName = (request.ShortName ?? string.Empty).Trim();
        var deliveryTime = (request.DeliveryTime ?? string.Empty).Trim();
        var description = (request.Description ?? string.Empty).Trim();
        if (shortName.Length == 0) throw new BadRequestEntityException("نام روش ارسال الزامی است");
        if (shortName.Length > 80) throw new BadRequestEntityException("نام روش ارسال حداکثر ۸۰ کاراکتر است");
        if (deliveryTime.Length == 0) throw new BadRequestEntityException("زمان ارسال الزامی است");
        if (deliveryTime.Length > 80) throw new BadRequestEntityException("زمان ارسال حداکثر ۸۰ کاراکتر است");
        if (description.Length > 500) throw new BadRequestEntityException("توضیحات حداکثر ۵۰۰ کاراکتر است");
        if (request.Price < 0) throw new BadRequestEntityException("هزینه ارسال نمی‌تواند منفی باشد");
        if (request.Price > 100_000_000m) throw new BadRequestEntityException("هزینه ارسال حداکثر ۱۰۰٬۰۰۰٬۰۰۰ تومان است");
        return (shortName, deliveryTime, description, request.Price);
    }

    private static object ToDto(DeliveryMethod x, int ordersCount)
    {
        return new
        {
            x.Id,
            x.ShortName,
            x.DeliveryTime,
            x.Description,
            x.Price,
            x.IsActive,
            ordersCount
        };
    }
}
