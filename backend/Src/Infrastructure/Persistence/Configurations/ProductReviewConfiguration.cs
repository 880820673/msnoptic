using Domain.Entities.Review;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Infrastructure.Persistence.Configurations;

public class ProductReviewConfiguration : IEntityTypeConfiguration<ProductReview>
{
    public void Configure(EntityTypeBuilder<ProductReview> builder)
    {
        builder.ToTable("ProductReview");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.AuthorName).IsRequired().HasMaxLength(100);
        builder.Property(x => x.PhoneNumber).IsRequired().HasMaxLength(20);
        builder.Property(x => x.Title).HasMaxLength(120);
        builder.Property(x => x.Comment).IsRequired().HasMaxLength(1000);
        builder.Property(x => x.AdminReply).HasMaxLength(1000);
        builder.HasOne(x => x.Product).WithMany().HasForeignKey(x => x.ProductId)
            .OnDelete(DeleteBehavior.Cascade);
        builder.HasIndex(x => new { x.ProductId, x.IsApproved });
    }
}
