using Application.Contracts;
using Application.Dtos.OrderDto;
using Application.Interfaces;
using AutoMapper;
using Domain.Entities.BasketEntity;
using Domain.Entities.Marketing;
using Domain.Entities.Order;
using Domain.Enums;
using Domain.Exceptions;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using ZarinpalSandbox;
using ZarinpalSandbox.Models;

namespace Application.Features.Orders.Commands.Create;

public class CreateOrderCommand : IRequest<OrderDto>
{
    public string BasketId { get; set; }
    public int DeliveryMethodId { get; set; }
    public string BuyerPhoneNumber { get; set; }
    public PortalType PortalType { get; set; } = PortalType.Zarrinpal;
    public ShipToAddress ShipToAddress { get; set; }
    public string DiscountCode { get; set; }
}

public class CreateOrderCommandHandler : IRequestHandler<CreateOrderCommand, OrderDto>
{
    private readonly IBasketRepository _basketRepository;
    private readonly IConfiguration _configuration;
    private readonly ICurrentUserService _currentUserService;
    private readonly IMapper _mapper;
    private readonly IUnitOWork _unitOWork;

    public CreateOrderCommandHandler(IBasketRepository basketRepository, IConfiguration configuration,
        ICurrentUserService currentUserService, IMapper mapper, IUnitOWork unitOWork)
    {
        _basketRepository = basketRepository;
        _configuration = configuration;
        _currentUserService = currentUserService;
        _mapper = mapper;
        _unitOWork = unitOWork;
    }


    public async Task<OrderDto> Handle(CreateOrderCommand request, CancellationToken cancellationToken)
    {
        //1. get basket
        var basket = await _basketRepository.GetBasketAsync(request.BasketId);
        if (basket == null || basket.Items == null || basket.Items.Count == 0)
            throw new BadRequestEntityException("سبد خرید شما خالی است");
        //2. delivery method
        var deliveryMethod = await GetDeliveryMethod(request, cancellationToken);
        //3. discount code
        var subTotal = basket.CalculateOriginalPrice();
        var discount = await ResolveDiscount(request.DiscountCode, subTotal, cancellationToken);
        var discountAmount = discount?.CalculateDiscount(subTotal) ?? 0m;
        //4. connect get-way => success,link,auth
        var amount = (int)Math.Max(0m, subTotal - discountAmount + deliveryMethod.Price);
        var payment = await new Payment(amount).PaymentRequest("فاکتور فروش", _configuration["Order:CallBack"], "a.chavoshi@iskra-iran.com",
            request.BuyerPhoneNumber);
        //5. reducer => event handler
        //6. create order
        var result = await CreateOrder(request, cancellationToken, basket, deliveryMethod, payment, discount, discountAmount);
        //7. delete basket
        await _basketRepository.DeleteBasketAsync(basket.Id);
        //8. create portal
        var portal = new Portal(result.Id, result.PortalType, PaymentDataStatus.Pending, amount, null);
        await _unitOWork.Repository<Portal>().AddAsync(portal, cancellationToken);
        await _unitOWork.Save(cancellationToken);
        //9. create response,Order Dto
        var model = _mapper.Map<OrderDto>(result);
        //10. link=> 3.link
        model.Link = payment.Link;
        //11. return
        return model;
    }

    private async Task<DeliveryMethod> GetDeliveryMethod(CreateOrderCommand request,
        CancellationToken cancellationToken)
    {
        var deliveryMethod = await _unitOWork.Context.Set<DeliveryMethod>()
            .FirstOrDefaultAsync(x => x.Id == request.DeliveryMethodId, cancellationToken);
        if (deliveryMethod == null || !deliveryMethod.IsActive)
            throw new BadRequestEntityException("روش ارسال انتخاب‌شده در دسترس نیست؛ لطفاً روش دیگری را انتخاب کنید");
        return deliveryMethod;
    }

    private async Task<DiscountCode> ResolveDiscount(string rawCode, decimal subTotal,
        CancellationToken cancellationToken)
    {
        var code = (rawCode ?? string.Empty).Trim().ToUpperInvariant();
        if (string.IsNullOrWhiteSpace(code)) return null;

        var discount = await _unitOWork.Context.Set<DiscountCode>()
            .FirstOrDefaultAsync(x => x.Code == code, cancellationToken);
        if (discount == null) throw new BadRequestEntityException("کد تخفیف وارد شده معتبر نیست");
        if (!discount.IsActive) throw new BadRequestEntityException("کد تخفیف وارد شده غیرفعال است");

        var now = DateTime.Now;
        if (discount.StartsAt.HasValue && now < discount.StartsAt.Value)
            throw new BadRequestEntityException("زمان استفاده از این کد تخفیف هنوز فرا نرسیده است");
        if (discount.EndsAt.HasValue && now > discount.EndsAt.Value)
            throw new BadRequestEntityException("مهلت استفاده از این کد تخفیف به پایان رسیده است");
        if (discount.MaxUses.HasValue && discount.UsedCount >= discount.MaxUses.Value)
            throw new BadRequestEntityException("ظرفیت استفاده از این کد تخفیف تکمیل شده است");
        if (discount.MinOrderAmount > 0 && subTotal < discount.MinOrderAmount)
            throw new BadRequestEntityException(
                $"حداقل مبلغ سفارش برای استفاده از این کد تخفیف {discount.MinOrderAmount:N0} تومان است");
        if (discount.CalculateDiscount(subTotal) <= 0)
            throw new BadRequestEntityException("این کد تخفیف برای مبلغ سبد خرید شما قابل اعمال نیست");
        return discount;
    }

    private async Task<Order> CreateOrder(CreateOrderCommand request, CancellationToken cancellationToken,
        CustomerBasket basket,
        DeliveryMethod deliveryMethod, PaymentRequestResponse payment, DiscountCode discount, decimal discountAmount)
    {
        var orderItems = new List<OrderItem>();
        foreach (var item in basket.Items)
        {
            var itemOrder = new ProductItemOrdered(item.Id, item.Product, item.Brand, item.Type, item.PictureUrl);
            orderItems.Add(new OrderItem()
            {
                ItemOrdered = itemOrder,
                Price = item.Price,
                Quantity = item.Quantity
            });
        }

        var order = new Order()
        {
            BuyerPhoneNumber = request.BuyerPhoneNumber,
            ShipToAddress = request.ShipToAddress,
            DeliveryMethod = deliveryMethod,
            DeliveryMethodId = deliveryMethod.Id,
            OrderItems = orderItems,
            SubTotal = basket.CalculateOriginalPrice(), //without delivery amount,
            DiscountCode = discount?.Code,
            DiscountAmount = discountAmount,
            PortalType = request.PortalType,
            Authority = payment.Authority,
            CreatedBy = _currentUserService.UserId
        };
        var result = await _unitOWork.Repository<Order>().AddAsync(order, cancellationToken);
        if (result == null) throw new BadRequestEntityException("سفارش شما با شکست روبرو شد لطفا مجدد تلاش کنید");
        await _unitOWork.Save(cancellationToken);
        return result;
    }
}
