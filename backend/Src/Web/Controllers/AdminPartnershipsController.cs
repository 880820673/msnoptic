using Domain.Entities.Partnership;
using Domain.Exceptions;
using Infrastructure.Persistence.Context;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Web.Controllers;

public class AdminPartnershipUpdateRequest
{
    public int? Status { get; set; }
    public string AdminNote { get; set; }
}

[ApiController]
[Route("api/admin/partnerships")]
[Authorize(Roles = "Admin")]
public class AdminPartnershipsController : AdminApiControllerBase
{
    private readonly ApplicationDbContext _db;

    public AdminPartnershipsController(ApplicationDbContext db)
    {
        _db = db;
    }

    [HttpGet]
    public async Task<IActionResult> Get(string? status, string? search, CancellationToken ct = default)
    {
        var all = await _db.BrandPartnership.AsNoTracking()
            .OrderByDescending(x => x.Created)
            .ThenByDescending(x => x.Id)
            .ToListAsync(ct);

        var counts = new
        {
            all = all.Count,
            @new = all.Count(x => x.Status == PartnershipStatus.New),
            inprogress = all.Count(x => x.Status == PartnershipStatus.InProgress),
            approved = all.Count(x => x.Status == PartnershipStatus.Approved),
            rejected = all.Count(x => x.Status == PartnershipStatus.Rejected)
        };

        IEnumerable<BrandPartnership> items = all;
        var wanted = (status ?? "all").Trim().ToLowerInvariant();
        items = wanted switch
        {
            "new" => items.Where(x => x.Status == PartnershipStatus.New),
            "inprogress" => items.Where(x => x.Status == PartnershipStatus.InProgress),
            "approved" => items.Where(x => x.Status == PartnershipStatus.Approved),
            "rejected" => items.Where(x => x.Status == PartnershipStatus.Rejected),
            _ => items
        };

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            items = items.Where(x => x.BrandName.ToLower().Contains(s) ||
                                     x.ContactName.ToLower().Contains(s) ||
                                     x.PhoneNumber.Contains(s) ||
                                     (x.Email != null && x.Email.ToLower().Contains(s)) ||
                                     (x.Category != null && x.Category.ToLower().Contains(s)) ||
                                     (x.Message != null && x.Message.ToLower().Contains(s)));
        }

        return Ok(new { counts, items = items.Select(ToDto).ToList() });
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, [FromBody] AdminPartnershipUpdateRequest request, CancellationToken ct)
    {
        var entity = await _db.BrandPartnership.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (entity == null) throw new NotFoundEntityException("درخواست همکاری مورد نظر یافت نشد");
        if (request == null) throw new BadRequestEntityException("اطلاعات درخواست نامعتبر است");

        if (request.Status.HasValue)
        {
            if (!Enum.IsDefined(typeof(PartnershipStatus), request.Status.Value))
                throw new BadRequestEntityException("وضعیت درخواست معتبر نیست");
            entity.Status = (PartnershipStatus)request.Status.Value;
        }
        if (request.AdminNote != null)
        {
            var note = request.AdminNote.Trim();
            if (note.Length > 1000) throw new BadRequestEntityException("یادداشت مدیر حداکثر ۱۰۰۰ کاراکتر است");
            entity.AdminNote = note.Length == 0 ? null : note;
        }
        entity.LastModified = DateTime.Now;
        entity.LastModifiedBy = CurrentUserId;
        await _db.SaveChangesAsync(ct);
        return Ok(ToDto(entity));
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        var entity = await _db.BrandPartnership.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (entity == null) throw new NotFoundEntityException("درخواست همکاری مورد نظر یافت نشد");
        entity.IsDelete = true;
        entity.LastModified = DateTime.Now;
        entity.LastModifiedBy = CurrentUserId;
        await _db.SaveChangesAsync(ct);
        return Ok(new { id = entity.Id });
    }

    private static object ToDto(BrandPartnership x)
    {
        return new
        {
            x.Id,
            x.BrandName,
            x.ContactName,
            x.PhoneNumber,
            x.Email,
            x.Website,
            x.Instagram,
            x.Category,
            x.Message,
            status = (int)x.Status,
            statusName = x.Status.ToString(),
            x.AdminNote,
            x.Created,
            x.LastModified
        };
    }
}
