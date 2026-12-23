using Domain.Entities.Base;

namespace Domain.Entities.LensCatalog;

/// <summary>Public catalog product for a colored contact lens model.</summary>
public class LensProduct : BaseAuditableEntity
{
    public int BrandId { get; set; }
    public LensBrand Brand { get; set; }
    public int CategoryId { get; set; }
    public LensCategory Category { get; set; }

    public string Name { get; set; }
    public string Slug { get; set; }
    /// <summary>Persian colour name shown to visitors (e.g. "قهوه‌ای عسلی").</summary>
    public string ColorName { get; set; }
    /// <summary>Colour family used for catalog filtering (e.g. "قهوه‌ای", "خاکستری").</summary>
    public string ColorFamily { get; set; }
    /// <summary>Representative swatch colour (#rrggbb).</summary>
    public string ColorHex { get; set; }
    public string Description { get; set; }
    /// <summary>Catalog / manufacturer model code or SKU (optional).</summary>
    public string ModelCode { get; set; }
    /// <summary>Number of printed tones, e.g. "1T", "2T", "3T".</summary>
    public string Tones { get; set; }
    public decimal? DiameterMm { get; set; }
    public decimal? BaseCurveMm { get; set; }
    /// <summary>Sphere power range as printed in the catalog (null when not stated).</summary>
    public string PowerRange { get; set; }
    public string Material { get; set; }
    public decimal? WaterContent { get; set; }
    public bool IsNew { get; set; }
    public bool IsPublished { get; set; }
    public int SortOrder { get; set; }

    public List<LensAsset> Assets { get; set; } = new();
}
