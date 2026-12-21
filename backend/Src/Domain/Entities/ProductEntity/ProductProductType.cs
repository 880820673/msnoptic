namespace Domain.Entities.ProductEntity;

/// <summary>Many-to-many link between a product and its categories (ProductType).</summary>
public class ProductProductType
{
    public int ProductId { get; set; }
    public int ProductTypeId { get; set; }
    public Product Product { get; set; }
    public ProductType ProductType { get; set; }
}
