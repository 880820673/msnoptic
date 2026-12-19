using Application.Contracts;
using Domain.Entities.ProductEntity;
using MediatR;

namespace Application.Features.Products.Queries.GetPriceRange;

public class PriceRangeDto
{
    public decimal MinPrice { get; set; }
    public decimal MaxPrice { get; set; }
}

public class GetPriceRangeQuery : IRequest<PriceRangeDto>
{
}

public class GetPriceRangeQueryHandler : IRequestHandler<GetPriceRangeQuery, PriceRangeDto>
{
    private readonly IUnitOWork _uow;

    public GetPriceRangeQueryHandler(IUnitOWork uow)
    {
        _uow = uow;
    }

    public async Task<PriceRangeDto> Handle(GetPriceRangeQuery request, CancellationToken cancellationToken)
    {
        var products = await _uow.Repository<Product>().ToListAsync(cancellationToken);
        if (products == null || products.Count == 0)
            return new PriceRangeDto { MinPrice = 0, MaxPrice = 0 };

        return new PriceRangeDto
        {
            MinPrice = products.Min(x => x.Price),
            MaxPrice = products.Max(x => x.Price)
        };
    }
}
