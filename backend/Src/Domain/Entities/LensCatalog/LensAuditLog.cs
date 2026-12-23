using Domain.Entities.Base;

namespace Domain.Entities.LensCatalog;

/// <summary>Audit trail of administrative changes in the lens catalog.</summary>
public class LensAuditLog : BaseEntity
{
    public string AdminUserId { get; set; }
    public string AdminUserName { get; set; }
    public string Action { get; set; }
    public string EntityType { get; set; }
    public int? EntityId { get; set; }
    public string Details { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.Now;
}
