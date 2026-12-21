using Application.Contracts;
using Domain.Entities.Order;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.Features.Orders.Queries.GetDeliveryMethods;

public class GetDeliveryMethodsQuery : IRequest<List<DeliveryMethod>>
{
}

public class GetDeliveryMethodsQueryHandler : IRequestHandler<GetDeliveryMethodsQuery, List<DeliveryMethod>>
{
    private readonly IUnitOWork _uow;

    public GetDeliveryMethodsQueryHandler(IUnitOWork uow)
    {
        _uow = uow;
    }

    public async Task<List<DeliveryMethod>> Handle(GetDeliveryMethodsQuery request, CancellationToken cancellationToken)
    {
        return await _uow.Repository<DeliveryMethod>()
            .Where(x => x.IsActive)
            .OrderBy(x => x.Price)
            .ThenBy(x => x.Id)
            .ToListAsync(cancellationToken);
    }
}
