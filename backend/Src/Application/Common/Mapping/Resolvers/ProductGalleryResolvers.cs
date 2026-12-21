using Application.Dtos.Products;
using AutoMapper;
using Domain.Entities.ProductEntity;
using Microsoft.Extensions.Configuration;

namespace Application.Common.Mapping.Resolvers;

public class ProductGalleryImageUrlResolver : IValueResolver<Product, ProductDto, List<string>>
{
    private readonly IConfiguration _configuration;

    public ProductGalleryImageUrlResolver(IConfiguration configuration)
    {
        _configuration = configuration;
    }

    public List<string> Resolve(Product source, ProductDto destination, List<string> destMember, ResolutionContext context)
    {
        var baseUrl = _configuration["BackendUrl"] + _configuration["LocationImages:ProductsImageLocation"];
        var cover = (source.PictureUrl ?? string.Empty).Trim();
        return (source.ProductImages ?? new List<ProductImage>())
            .Where(x => x != null && !string.IsNullOrWhiteSpace(x.Image))
            .OrderBy(x => x.SortOrder).ThenBy(x => x.Id)
            .Select(x => x.Image.Trim())
            .Where(x => x != cover)
            .Distinct()
            .Select(x => x.StartsWith("http://") || x.StartsWith("https://") ? x : baseUrl + x)
            .ToList();
    }
}

public class ProductCategoriesResolver : IValueResolver<Product, ProductDto, List<ProductCategoryDto>>
{
    public List<ProductCategoryDto> Resolve(Product source, ProductDto destination, List<ProductCategoryDto> destMember, ResolutionContext context)
    {
        var mappings = source.ProductTypeMappings ?? new List<ProductProductType>();
        if (mappings.Count == 0)
        {
            return new List<ProductCategoryDto>
            {
                new() { Id = source.ProductTypeId, Title = source.ProductType?.Title ?? string.Empty }
            };
        }
        return mappings
            .OrderBy(m => m.ProductTypeId == source.ProductTypeId ? 0 : 1).ThenBy(m => m.ProductTypeId)
            .Select(m => new ProductCategoryDto { Id = m.ProductTypeId, Title = m.ProductType?.Title ?? string.Empty })
            .ToList();
    }
}

public class ProductCategoryIdsResolver : IValueResolver<Product, ProductDto, List<int>>
{
    public List<int> Resolve(Product source, ProductDto destination, List<int> destMember, ResolutionContext context)
    {
        var mappings = source.ProductTypeMappings ?? new List<ProductProductType>();
        if (mappings.Count == 0) return new List<int> { source.ProductTypeId };
        return mappings
            .OrderBy(m => m.ProductTypeId == source.ProductTypeId ? 0 : 1).ThenBy(m => m.ProductTypeId)
            .Select(m => m.ProductTypeId)
            .ToList();
    }
}
