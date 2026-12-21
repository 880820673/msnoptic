using Domain.Entities.Settings;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Infrastructure.Persistence.Configurations;

public class SiteSettingConfiguration : IEntityTypeConfiguration<SiteSetting>
{
    public void Configure(EntityTypeBuilder<SiteSetting> builder)
    {
        builder.ToTable("SiteSetting");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.SiteName).IsRequired().HasMaxLength(100);
        builder.Property(x => x.BrandNameFa).IsRequired().HasMaxLength(100);
        builder.Property(x => x.Phone).HasMaxLength(30);
        builder.Property(x => x.Email).HasMaxLength(120);
        builder.Property(x => x.Address).HasMaxLength(300);
        builder.Property(x => x.WorkingHours).HasMaxLength(120);
        builder.Property(x => x.InstagramUrl).HasMaxLength(300);
        builder.Property(x => x.TelegramUrl).HasMaxLength(300);
        builder.Property(x => x.WhatsappUrl).HasMaxLength(300);
        builder.Property(x => x.YoutubeUrl).HasMaxLength(300);
        builder.Property(x => x.FooterAbout).HasMaxLength(600);
        builder.Property(x => x.AnnouncementText).HasMaxLength(200);
        builder.Property(x => x.NewsletterTitle).HasMaxLength(120);
        builder.Property(x => x.NewsletterText).HasMaxLength(500);
        builder.Property(x => x.ShippingNote).HasMaxLength(300);
    }
}
