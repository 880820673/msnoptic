using Domain.Entities.ProductEntity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Infrastructure.Persistence.Configurations;

public class ProductProductTypeConfiguration : IEntityTypeConfiguration<ProductProductType>
{
    public void Configure(EntityTypeBuilder<ProductProductType> builder)
    {
        builder.ToTable("ProductProductType");
        builder.HasKey(x => new { x.ProductId, x.ProductTypeId });
        builder.HasOne(x => x.Product).WithMany(p => p.ProductTypeMappings)
            .HasForeignKey(x => x.ProductId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne(x => x.ProductType).WithMany()
            .HasForeignKey(x => x.ProductTypeId).OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(x => x.ProductTypeId);
    }
}
