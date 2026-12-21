using Domain.Entities.Base;

namespace Domain.Entities.ProductEntity;

/// <summary>An additional gallery image for a product; the cover stays on Product.PictureUrl.</summary>
public class ProductImage : BaseEntity
{
    public int ProductId { get; set; }
    public string Image { get; set; }
    public int SortOrder { get; set; }
    public Product Product { get; set; }
}
