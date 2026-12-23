using Domain.Entities.Base;

namespace Domain.Entities.LensCatalog;

/// <summary>Colored contact lens brand (e.g. Rainbow).</summary>
public class LensBrand : BaseAuditableEntity
{
    public string Name { get; set; }
    public string Slug { get; set; }
    public string Description { get; set; }
    public bool IsActive { get; set; } = true;
}
