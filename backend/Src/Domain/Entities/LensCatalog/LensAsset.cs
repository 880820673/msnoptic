using Domain.Entities.Base;

namespace Domain.Entities.LensCatalog;

public static class LensAssetTypes
{
    public const string Texture = "texture";
    public const string Mask = "mask";
    public const string Reference = "reference";
    public const string Image = "image";

    public static readonly string[] All = { Texture, Mask, Reference, Image };

    public static bool IsValid(string value) =>
        !string.IsNullOrWhiteSpace(value) && All.Contains(value.Trim().ToLowerInvariant());
}

/// <summary>Versioned visual asset (texture, mask, reference photo, product image) of a lens product.</summary>
public class LensAsset : BaseAuditableEntity
{
    public int ProductId { get; set; }
    /// <summary>texture | mask | reference | image</summary>
    public string AssetType { get; set; }
    /// <summary>File name inside the lens images folder (wwwroot/images/lenses).</summary>
    public string StorageKey { get; set; }
    public int Version { get; set; }
    /// <summary>Exactly one asset per product + asset type is current.</summary>
    public bool IsCurrent { get; set; }
    public string ContentType { get; set; }
    public long SizeBytes { get; set; }
    public string OriginalFileName { get; set; }
    public string Metadata { get; set; }
}
