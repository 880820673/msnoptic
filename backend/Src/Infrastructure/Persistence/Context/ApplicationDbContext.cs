using Domain.Entities.Identity;
using Domain.Entities.LensCatalog;
using Domain.Entities.Marketing;
using Domain.Entities.Cms;
using Domain.Entities.Order;
using Domain.Entities.Partnership;
using Domain.Entities.ProductEntity;
using Domain.Entities.Review;
using Domain.Entities.Settings;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using System.Reflection;

namespace Infrastructure.Persistence.Context;

public class ApplicationDbContext : IdentityDbContext<User, Role, string, IdentityUserClaim<string>,
    UserRole, IdentityUserLogin<string>, IdentityRoleClaim<string>, IdentityUserToken<string>>
{
    public ApplicationDbContext(DbContextOptions<ApplicationDbContext> options) : base(options)
    {
    }

    //for product
    public DbSet<Product> Products => Set<Product>();
    public DbSet<ProductType> ProductType => Set<ProductType>();
    public DbSet<ProductBrand> ProductBrand => Set<ProductBrand>();
    public DbSet<ProductImage> ProductImage => Set<ProductImage>();
    public DbSet<ProductProductType> ProductProductType => Set<ProductProductType>();

    //for identity
    public DbSet<User> User => Set<User>();
    public DbSet<Role> Role => Set<Role>();
    public DbSet<UserRole> UserRole => Set<UserRole>();

    public DbSet<Address> Address => Set<Address>();

    //order
    public DbSet<Order> Order => Set<Order>();
    public DbSet<OrderItem> OrderItem => Set<OrderItem>();
    public DbSet<DeliveryMethod> DeliveryMethod => Set<DeliveryMethod>();

    //reviews, marketing, partnerships, settings
    public DbSet<ProductReview> ProductReview => Set<ProductReview>();
    public DbSet<DiscountCode> DiscountCode => Set<DiscountCode>();
    public DbSet<BrandPartnership> BrandPartnership => Set<BrandPartnership>();
    public DbSet<SiteSetting> SiteSetting => Set<SiteSetting>();
    public DbSet<HeroSlide> HeroSlide => Set<HeroSlide>();

    //colored lens catalog
    public DbSet<LensBrand> LensBrand => Set<LensBrand>();
    public DbSet<LensCategory> LensCategory => Set<LensCategory>();
    public DbSet<LensProduct> LensProduct => Set<LensProduct>();
    public DbSet<LensAsset> LensAsset => Set<LensAsset>();
    public DbSet<LensAuditLog> LensAuditLog => Set<LensAuditLog>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);
        modelBuilder.ApplyConfigurationsFromAssembly(Assembly.GetExecutingAssembly());
        //if is deleted equal true continue
        modelBuilder.Entity<Product>().HasQueryFilter(x => x.IsDelete == false);
        modelBuilder.Entity<ProductBrand>().HasQueryFilter(x => x.IsDelete == false);
        modelBuilder.Entity<ProductType>().HasQueryFilter(x => x.IsDelete == false);
        modelBuilder.Entity<Address>().HasQueryFilter(x => x.IsDelete == false);
        modelBuilder.Entity<Order>().HasQueryFilter(x => x.IsDelete == false);
        modelBuilder.Entity<DeliveryMethod>().HasQueryFilter(x => x.IsDelete == false);
        modelBuilder.Entity<OrderItem>().HasQueryFilter(x => x.IsDelete == false);
        modelBuilder.Entity<ProductReview>().HasQueryFilter(x => x.IsDelete == false);
        modelBuilder.Entity<DiscountCode>().HasQueryFilter(x => x.IsDelete == false);
        modelBuilder.Entity<BrandPartnership>().HasQueryFilter(x => x.IsDelete == false);
        modelBuilder.Entity<SiteSetting>().HasQueryFilter(x => x.IsDelete == false);
        modelBuilder.Entity<HeroSlide>().HasQueryFilter(x => x.IsDelete == false);
        modelBuilder.Entity<LensBrand>().HasQueryFilter(x => x.IsDelete == false);
        modelBuilder.Entity<LensCategory>().HasQueryFilter(x => x.IsDelete == false);
        modelBuilder.Entity<LensProduct>().HasQueryFilter(x => x.IsDelete == false);
        modelBuilder.Entity<LensAsset>().HasQueryFilter(x => x.IsDelete == false);
    }
}
