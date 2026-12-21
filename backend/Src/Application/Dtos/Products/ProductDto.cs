using Application.Common.Mapping;
using Application.Common.Mapping.Resolvers;
using Application.Dtos.Common;
using AutoMapper;
using Domain.Entities.ProductEntity;

namespace Application.Dtos.Products;

public class ProductCategoryDto
{
    public int Id { get; set; }
    public string Title { get; set; }
}

public class ProductDto : CommandDto, IMapFrom<Product>
{
    public int Id { get; set; }
    public string Title { get; set; }
    public decimal Price { get; set; }
    public string PictureUrl { get; set; }
    public int ProductTypeId { get; set; }
    public int ProductBrandId { get; set; }
    public string ProductType { get; set; } //title (primary category)
    public string ProductBrand { get; set; } //title

    /// <summary>All category ids assigned to the product, primary category first.</summary>
    public List<int> ProductTypeIds { get; set; } = new();

    /// <summary>All categories assigned to the product, primary category first.</summary>
    public List<ProductCategoryDto> ProductTypes { get; set; } = new();

    /// <summary>Additional gallery image URLs (the cover is PictureUrl).</summary>
    public List<string> Images { get; set; } = new();

    public void Mapping(Profile profile)
    {
        profile.CreateMap<Product, ProductDto>()
            .ForMember(x => x.PictureUrl,
                c => c.MapFrom<ProductImageUrlResolver>())
            .ForMember(x => x.ProductBrand,
                c => c.MapFrom(v => v.ProductBrand.Title))
            .ForMember(x => x.ProductType,
                c => c.MapFrom(v => v.ProductType.Title))
            .ForMember(x => x.Images,
                c => c.MapFrom<ProductGalleryImageUrlResolver>())
            .ForMember(x => x.ProductTypes,
                c => c.MapFrom<ProductCategoriesResolver>())
            .ForMember(x => x.ProductTypeIds,
                c => c.MapFrom<ProductCategoryIdsResolver>());
    }
}
