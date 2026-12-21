using Domain.Entities.Base;
using Domain.Entities.ProductEntity;

namespace Domain.Entities.Review;

public class ProductReview : BaseAuditableEntity
{
    public int ProductId { get; set; }
    public string AuthorName { get; set; }
    public string PhoneNumber { get; set; }
    public int Rating { get; set; }
    public string Title { get; set; }
    public string Comment { get; set; }
    public bool IsApproved { get; set; } = false;
    public string AdminReply { get; set; }

    public Product Product { get; set; }
}
