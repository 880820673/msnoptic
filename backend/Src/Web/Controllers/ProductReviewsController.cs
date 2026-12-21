using Domain.Entities.Review;
using Domain.Exceptions;
using Infrastructure.Persistence.Context;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Web.Common;

namespace Web.Controllers;

public class ProductReviewRequest
{
    public string AuthorName { get; set; }
    public string PhoneNumber { get; set; }
    public int Rating { get; set; }
    public string Title { get; set; }
    public string Comment { get; set; }
}

[ApiController]
[Route("api/products/{productId:int}/reviews")]
public class ProductReviewsController : ControllerBase
{
    private readonly ApplicationDbContext _db;

    public ProductReviewsController(ApplicationDbContext db)
    {
        _db = db;
    }

    [HttpGet]
    [AllowAnonymous]
    public async Task<IActionResult> Get(int productId, CancellationToken ct)
    {
        if (!await _db.Products.AnyAsync(x => x.Id == productId, ct))
            throw new NotFoundEntityException("محصول مورد نظر یافت نشد");

        var items = await _db.ProductReview.AsNoTracking()
            .Where(x => x.ProductId == productId && x.IsApproved)
            .OrderByDescending(x => x.Created)
            .ThenByDescending(x => x.Id)
            .Select(x => new
            {
                x.Id,
                x.AuthorName,
                x.Rating,
                x.Title,
                x.Comment,
                x.AdminReply,
                x.Created
            })
            .ToListAsync(ct);

        var count = items.Count;
        var average = count > 0 ? Math.Round(items.Average(x => x.Rating), 1) : 0;
        return Ok(new { average, count, items });
    }

    [HttpPost]
    [AllowAnonymous]
    public async Task<IActionResult> Create(int productId, [FromBody] ProductReviewRequest request,
        CancellationToken ct)
    {
        if (!await _db.Products.AnyAsync(x => x.Id == productId, ct))
            throw new NotFoundEntityException("محصول مورد نظر یافت نشد");

        var authorName = (request?.AuthorName ?? string.Empty).Trim();
        var phone = ContactValidation.NormalizePhone(request?.PhoneNumber);
        var title = (request?.Title ?? string.Empty).Trim();
        var comment = (request?.Comment ?? string.Empty).Trim();

        if (authorName.Length < 2 || authorName.Length > 100)
            throw new BadRequestEntityException("نام و نام خانوادگی باید بین ۲ تا ۱۰۰ کاراکتر باشد");
        if (!System.Text.RegularExpressions.Regex.IsMatch(phone, @"^09\d{9}$"))
            throw new BadRequestEntityException("شماره موبایل معتبر وارد کنید (مثال: ۰۹۱۲۳۴۵۶۷۸۹)");
        if (request.Rating < 1 || request.Rating > 5)
            throw new BadRequestEntityException("امتیاز باید بین ۱ تا ۵ ستاره باشد");
        if (title.Length > 120)
            throw new BadRequestEntityException("عنوان دیدگاه حداکثر ۱۲۰ کاراکتر است");
        if (comment.Length < 5 || comment.Length > 1000)
            throw new BadRequestEntityException("متن دیدگاه باید بین ۵ تا ۱۰۰۰ کاراکتر باشد");

        var duplicate = await _db.ProductReview.AnyAsync(
            x => x.ProductId == productId && x.PhoneNumber == phone, ct);
        if (duplicate)
            throw new BadRequestEntityException("شما قبلاً برای این محصول دیدگاه ثبت کرده‌اید");

        var review = new ProductReview
        {
            ProductId = productId,
            AuthorName = authorName,
            PhoneNumber = phone,
            Rating = request.Rating,
            Title = title,
            Comment = comment,
            IsApproved = false,
            Created = DateTime.Now
        };
        _db.ProductReview.Add(review);
        await _db.SaveChangesAsync(ct);
        return Ok(new
        {
            id = review.Id,
            message = "دیدگاه شما ثبت شد و پس از تأیید مدیر در صفحهٔ محصول نمایش داده می‌شود"
        });
    }
}
