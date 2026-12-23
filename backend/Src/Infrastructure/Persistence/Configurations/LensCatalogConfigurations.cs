using Domain.Entities.LensCatalog;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Infrastructure.Persistence.Configurations;

public class LensBrandConfiguration : IEntityTypeConfiguration<LensBrand>
{
    public void Configure(EntityTypeBuilder<LensBrand> builder)
    {
        builder.ToTable("LensBrand");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Name).IsRequired().HasMaxLength(100);
        builder.Property(x => x.Slug).IsRequired().HasMaxLength(60);
        builder.Property(x => x.Description).HasMaxLength(500);
        builder.HasIndex(x => x.Slug);
    }
}

public class LensCategoryConfiguration : IEntityTypeConfiguration<LensCategory>
{
    public void Configure(EntityTypeBuilder<LensCategory> builder)
    {
        builder.ToTable("LensCategory");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Name).IsRequired().HasMaxLength(100);
        builder.Property(x => x.Slug).IsRequired().HasMaxLength(60);
        builder.Property(x => x.Description).HasMaxLength(500);
        builder.HasIndex(x => x.Slug);
    }
}

public class LensProductConfiguration : IEntityTypeConfiguration<LensProduct>
{
    public void Configure(EntityTypeBuilder<LensProduct> builder)
    {
        builder.ToTable("LensProduct");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Name).IsRequired().HasMaxLength(120);
        builder.Property(x => x.Slug).IsRequired().HasMaxLength(80);
        builder.Property(x => x.ColorName).IsRequired().HasMaxLength(80);
        builder.Property(x => x.ColorFamily).HasMaxLength(60);
        builder.Property(x => x.ColorHex).IsRequired().HasMaxLength(9);
        builder.Property(x => x.Description).HasMaxLength(1000);
        builder.Property(x => x.ModelCode).HasMaxLength(60);
        builder.Property(x => x.Tones).HasMaxLength(10);
        builder.Property(x => x.DiameterMm).HasColumnType("decimal(5,2)");
        builder.Property(x => x.BaseCurveMm).HasColumnType("decimal(5,2)");
        builder.Property(x => x.PowerRange).HasMaxLength(100);
        builder.Property(x => x.Material).HasMaxLength(60);
        builder.Property(x => x.WaterContent).HasColumnType("decimal(5,2)");

        builder.HasOne(x => x.Brand).WithMany().HasForeignKey(x => x.BrandId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(x => x.Category).WithMany().HasForeignKey(x => x.CategoryId).OnDelete(DeleteBehavior.Restrict);
        builder.HasMany(x => x.Assets).WithOne().HasForeignKey(x => x.ProductId).OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(x => x.Slug);
        builder.HasIndex(x => new { x.IsPublished, x.SortOrder });
        builder.HasIndex(x => x.BrandId);
        builder.HasIndex(x => x.CategoryId);
    }
}

public class LensAssetConfiguration : IEntityTypeConfiguration<LensAsset>
{
    public void Configure(EntityTypeBuilder<LensAsset> builder)
    {
        builder.ToTable("LensAsset");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.AssetType).IsRequired().HasMaxLength(20);
        builder.Property(x => x.StorageKey).IsRequired().HasMaxLength(260);
        builder.Property(x => x.ContentType).HasMaxLength(80);
        builder.Property(x => x.OriginalFileName).HasMaxLength(200);
        builder.Property(x => x.Metadata).HasMaxLength(500);
        builder.HasIndex(x => new { x.ProductId, x.AssetType, x.IsCurrent });
    }
}

public class LensAuditLogConfiguration : IEntityTypeConfiguration<LensAuditLog>
{
    public void Configure(EntityTypeBuilder<LensAuditLog> builder)
    {
        builder.ToTable("LensAuditLog");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.AdminUserId).HasMaxLength(450);
        builder.Property(x => x.AdminUserName).HasMaxLength(200);
        builder.Property(x => x.Action).IsRequired().HasMaxLength(60);
        builder.Property(x => x.EntityType).IsRequired().HasMaxLength(40);
        builder.Property(x => x.Details).HasMaxLength(500);
        builder.HasIndex(x => x.CreatedAt);
    }
}
