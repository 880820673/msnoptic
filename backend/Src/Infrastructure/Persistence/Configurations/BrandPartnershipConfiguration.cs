using Domain.Entities.Partnership;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Infrastructure.Persistence.Configurations;

public class BrandPartnershipConfiguration : IEntityTypeConfiguration<BrandPartnership>
{
    public void Configure(EntityTypeBuilder<BrandPartnership> builder)
    {
        builder.ToTable("BrandPartnership");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.BrandName).IsRequired().HasMaxLength(100);
        builder.Property(x => x.ContactName).IsRequired().HasMaxLength(100);
        builder.Property(x => x.PhoneNumber).IsRequired().HasMaxLength(20);
        builder.Property(x => x.Email).HasMaxLength(120);
        builder.Property(x => x.Website).HasMaxLength(300);
        builder.Property(x => x.Instagram).HasMaxLength(300);
        builder.Property(x => x.Category).HasMaxLength(100);
        builder.Property(x => x.Message).HasMaxLength(1000);
        builder.Property(x => x.AdminNote).HasMaxLength(1000);
        builder.Property(x => x.Status).HasConversion<int>().HasDefaultValue(PartnershipStatus.New);
    }
}
