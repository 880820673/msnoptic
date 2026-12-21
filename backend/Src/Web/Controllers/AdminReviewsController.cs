using Domain.Entities.Review;
using Domain.Exceptions;
using Infrastructure.Persistence.Context;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Web.Controllers;

public class AdminReviewUpdateRequest
{
    public string AdminReply { get; set; }
    public bool? IsApproved { get; set; }
}

[ApiController]
[Route("api/admin/reviews")]
[Authorize(Roles = "Admin")]
public class AdminReviewsController : AdminApiControllerBase
{
    private readonly ApplicationDbContext _db;

    public AdminReviewsController(ApplicationDbContext db)
    {
        _db = db;
    }

    [HttpGet]
    public async Task<IActionResult> Get(string? status, string? search, int? productId, int? rating,
        CancellationToken ct = default)
    {
        var all = _db.ProductReview.IgnoreQueryFilters().AsNoTracking().Where(x => !x.IsDelete);

        var counts = new
        {
            all = await all.CountAsync(ct),
            pending = await all.CountAsync(x => !x.IsApproved, ct),
            approved = await all.CountAsync(x => x.IsApproved, ct)
        };

        var query = all.Include(x => x.Product).AsQueryable();
        query = (status ?? "all").Trim().ToLowerInvariant() switch
        {
            "pending" => query.Where(x => !x.IsApproved),
            "approved" => query.Where(x => x.IsApproved),
            _ => query
        };

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            query = query.Where(x => x.AuthorName.ToLower().Contains(s) ||
                                     x.PhoneNumber.Contains(s) ||
                                     (x.Title != null && x.Title.ToLower().Contains(s)) ||
                                     x.Comment.ToLower().Contains(s) ||
                                     (x.Product != null && x.Product.Title.ToLower().Contains(s)));
        }
        if (productId.HasValue && productId.Value > 0) query = query.Where(x => x.ProductId == productId.Value);
        if (rating.HasValue && rating.Value > 0) query = query.Where(x => x.Rating == rating.Value);

        var reviews = await query
            .OrderBy(x => x.IsApproved)
            .ThenByDescending(x => x.Created)
            .ThenByDescending(x => x.Id)
            .ToListAsync(ct);

        return Ok(new { counts, items = reviews.Select(ToDto).ToList() });
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, [FromBody] AdminReviewUpdateRequest request, CancellationToken ct)
    {
        var review = await _db.ProductReview.IgnoreQueryFilters().Include(x => x.Product)
            .FirstOrDefaultAsync(x => x.Id == id && !x.IsDelete, ct);
        if (review == null) throw new NotFoundEntityException("دیدگاه مورد نظر یافت نشد");

        if (request?.AdminReply != null)
        {
            var reply = request.AdminReply.Trim();
            if (reply.Length > 1000)
                throw new BadRequestEntityException("پاسخ مدیریت حداکثر ۱۰۰۰ کاراکتر است");
            review.AdminReply = reply.Length == 0 ? null : reply;
        }
        if (request?.IsApproved.HasValue == true) review.IsApproved = request.IsApproved.Value;
        review.LastModified = DateTime.Now;
        review.LastModifiedBy = CurrentUserId;
        await _db.SaveChangesAsync(ct);
        return Ok(ToDto(review));
    }

    [HttpPut("{id:int}/approve")]
    public async Task<IActionResult> Approve(int id, CancellationToken ct)
    {
        return await SetApproved(id, true, ct);
    }

    [HttpPut("{id:int}/unapprove")]
    public async Task<IActionResult> Unapprove(int id, CancellationToken ct)
    {
        return await SetApproved(id, false, ct);
    }

    private async Task<IActionResult> SetApproved(int id, bool approved, CancellationToken ct)
    {
        var review = await _db.ProductReview.IgnoreQueryFilters().Include(x => x.Product)
            .FirstOrDefaultAsync(x => x.Id == id && !x.IsDelete, ct);
        if (review == null) throw new NotFoundEntityException("دیدگاه مورد نظر یافت نشد");
        review.IsApproved = approved;
        review.LastModified = DateTime.Now;
        review.LastModifiedBy = CurrentUserId;
        await _db.SaveChangesAsync(ct);
        return Ok(ToDto(review));
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        var review = await _db.ProductReview.IgnoreQueryFilters()
            .FirstOrDefaultAsync(x => x.Id == id && !x.IsDelete, ct);
        if (review == null) throw new NotFoundEntityException("دیدگاه مورد نظر یافت نشد");
        review.IsDelete = true;
        review.LastModified = DateTime.Now;
        review.LastModifiedBy = CurrentUserId;
        await _db.SaveChangesAsync(ct);
        return Ok(new { id = review.Id });
    }

    private static object ToDto(ProductReview review)
    {
        return new
        {
            review.Id,
            review.ProductId,
            productTitle = review.Product?.Title,
            review.AuthorName,
            review.PhoneNumber,
            review.Rating,
            review.Title,
            review.Comment,
            review.IsApproved,
            review.AdminReply,
            review.Created,
            review.LastModified
        };
    }
}
