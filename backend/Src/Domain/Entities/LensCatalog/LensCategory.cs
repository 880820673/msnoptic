using Domain.Entities.Base;

namespace Domain.Entities.LensCatalog;

/// <summary>Colored contact lens category / series (e.g. P-Con Series, Fuzzy).</summary>
public class LensCategory : BaseAuditableEntity
{
    public string Name { get; set; }
    public string Slug { get; set; }
    public string Description { get; set; }
    /// <summary>Optional parent category for sub-categories.</summary>
    public int? ParentId { get; set; }
    public bool IsActive { get; set; } = true;
    public int SortOrder { get; set; }
}
