using Domain.Entities.Base;

namespace Domain.Entities.Marketing;

public enum DiscountType
{
    Percentage = 1,
    FixedAmount = 2
}

public class DiscountCode : BaseAuditableEntity
{
    public string Code { get; set; }
    public string Description { get; set; }
    public DiscountType Type { get; set; } = DiscountType.Percentage;
    public decimal Amount { get; set; }
    public decimal MinOrderAmount { get; set; }
    public int? MaxUses { get; set; }
    public int UsedCount { get; set; }
    public DateTime? StartsAt { get; set; }
    public DateTime? EndsAt { get; set; }
    public bool IsActive { get; set; } = true;

    /// <summary>Discount amount (Toman) for the given basket subtotal; never exceeds the subtotal.</summary>
    public decimal CalculateDiscount(decimal subtotal)
    {
        if (subtotal <= 0) return 0;
        var raw = Type == DiscountType.Percentage ? subtotal * Amount / 100m : Amount;
        var discount = Math.Round(raw, 0, MidpointRounding.AwayFromZero);
        if (discount < 0) discount = 0;
        if (discount > subtotal) discount = subtotal;
        return discount;
    }
}
