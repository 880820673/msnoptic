using Domain.Entities.Base;

namespace Domain.Entities.Partnership;

public enum PartnershipStatus
{
    New = 1,
    InProgress = 2,
    Approved = 3,
    Rejected = 4
}

public class BrandPartnership : BaseAuditableEntity
{
    public string BrandName { get; set; }
    public string ContactName { get; set; }
    public string PhoneNumber { get; set; }
    public string Email { get; set; }
    public string Website { get; set; }
    public string Instagram { get; set; }
    public string Category { get; set; }
    public string Message { get; set; }
    public PartnershipStatus Status { get; set; } = PartnershipStatus.New;
    public string AdminNote { get; set; }
}
