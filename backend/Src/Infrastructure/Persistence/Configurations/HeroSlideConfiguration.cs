using Domain.Entities.Cms;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Infrastructure.Persistence.Configurations;

public class HeroSlideConfiguration : IEntityTypeConfiguration<HeroSlide>
{
    public void Configure(EntityTypeBuilder<HeroSlide> builder)
    {
        builder.ToTable("HeroSlide");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Image).IsRequired().HasMaxLength(260);
        builder.Property(x => x.Alt).IsRequired().HasMaxLength(200);
        builder.Property(x => x.Position).HasMaxLength(40);
        builder.Property(x => x.TitleLight).IsRequired().HasMaxLength(80);
        builder.Property(x => x.TitleAccent).IsRequired().HasMaxLength(80);
        builder.Property(x => x.Tagline).HasMaxLength(100);
        builder.Property(x => x.Subtitle).HasMaxLength(400);
        builder.HasIndex(x => new { x.IsActive, x.SortOrder });
    }
}
