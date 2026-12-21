using Domain.Entities.Base;
using Domain.Entities.Identity;

namespace Domain.Entities.ProductEntity;

public class Product : BaseAuditableEntity, ICommands
{
    public string Title { get; set; }
    public decimal Price { get; set; }

    public string PictureUrl { get; set; }

    //
    public int ProductTypeId { get; set; }

    public int ProductBrandId { get; set; }

    //
    public string Description { get; set; }
    public bool IsActive { get; set; } = true;
    public string Summary { get; set; }
    public string Sku { get; set; }
    public bool ManageStock { get; set; }
    public int? StockQuantity { get; set; }

    public ProductType ProductType { get; set; }
    public ProductBrand ProductBrand { get; set; }
    public User User { get; set; }

    /// <summary>Additional gallery images (the cover image remains PictureUrl).</summary>
    public List<ProductImage> ProductImages { get; set; } = new();

    /// <summary>All categories assigned to this product (includes the primary ProductTypeId).</summary>
    public List<ProductProductType> ProductTypeMappings { get; set; } = new();
}
