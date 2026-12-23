namespace Web.Controllers;

public class AdminLensBrandRequest
{
    public string Name { get; set; } = string.Empty;
    public string Slug { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public bool IsActive { get; set; } = true;
}

public class AdminLensCategoryRequest
{
    public string Name { get; set; } = string.Empty;
    public string Slug { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public int? ParentId { get; set; }
    public bool IsActive { get; set; } = true;
    public int SortOrder { get; set; }
}

public class AdminLensProductRequest
{
    public int BrandId { get; set; }
    public int CategoryId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Slug { get; set; } = string.Empty;
    public string ColorName { get; set; } = string.Empty;
    public string ColorFamily { get; set; } = string.Empty;
    public string ColorHex { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string ModelCode { get; set; } = string.Empty;
    public string Tones { get; set; } = string.Empty;
    public decimal? DiameterMm { get; set; }
    public decimal? BaseCurveMm { get; set; }
    public string PowerRange { get; set; } = string.Empty;
    public string Material { get; set; } = string.Empty;
    public decimal? WaterContent { get; set; }
    public bool IsNew { get; set; }
    public bool IsPublished { get; set; }
    public int SortOrder { get; set; }
}

public class AdminLensPublishRequest
{
    public bool IsPublished { get; set; }
}
