using Application.Contracts;
using Domain.Entities.Cms;
using Domain.Entities.Identity;
using Domain.Entities.Marketing;
using Domain.Entities.Settings;
using Domain.Enums;
using Domain.Exceptions;
using Infrastructure.Persistence.Context;
using Infrastructure.Persistence.SeedData;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Web.Extensions;
using Web.Middleware;
using Web.Services;

namespace Web;

public static class ConfigureService
{
    public static IServiceCollection AddWebConfigureServices(this WebApplicationBuilder builder,
        IConfiguration configuration)
    {
        // Add services to the container.
        builder.Services.AddControllers();
        //ApiBehaviorOptions(builder);
        // Learn more about configuring Swagger/OpenAPI at https://aka.ms/aspnetcore/swashbuckle
        builder.Services.AddEndpointsApiExplorer();
        builder.Services.AddSwaggerDocumentation();
        //CORS Policy
        builder.Services.AddCors(opt =>
        {
            opt.AddPolicy("CorsPolicy",
                policy =>
                {
                    var origins = new[] { configuration["CorsAddress:AddressHttp"], configuration["CorsAddress:AddressHttps"] }
                        .Where(x => !string.IsNullOrWhiteSpace(x))
                        .SelectMany(x => x!.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
                        .ToArray();
                    policy.AllowAnyHeader().AllowAnyMethod().WithOrigins(origins);
                });
        });
        //IHttpContext Accessor
        builder.Services.AddSingleton<ICurrentUserService, CurrentUserUserService>();
        builder.Services.AddHttpContextAccessor();
        //cache memory
        builder.Services.AddDistributedMemoryCache();
        return builder.Services;
    }

    public static async Task<IApplicationBuilder> AddWebAppService(this WebApplication app)
    {
        app.UseMiddleware<MiddlewareExceptionHandler>();

        //create scope
        var scope = app.Services.CreateScope();
        var services = scope.ServiceProvider;
        //get service
        var loggerFactory = services.GetRequiredService<ILoggerFactory>();
        var context = services.GetRequiredService<ApplicationDbContext>();
        //auto migrations
        try
        {
            await context.Database.MigrateAsync();
            await GenerateFakeData.SeedDataAsync(context, loggerFactory);
            await EnsureAdminUserAsync(services);
            await EnsureSiteDefaultsAsync(context);
        }
        catch (Exception e)
        {
            var logger = loggerFactory.CreateLogger<Program>();
            logger.LogError(e, "error exception for migrations");
        }

        // Configure the HTTP request pipeline.
        if (app.Environment.IsDevelopment())
        {
            app.UseSwaggerDocumentation();
        }

        //access to wwwroot
        app.UseStaticFiles();

        app.UseRouting();
        //CORS
        app.UseCors("CorsPolicy");
        app.UseAuthentication();
        app.UseAuthorization();

        app.MapControllers();

        await app.RunAsync();
        return app;
    }

    private static async Task EnsureSiteDefaultsAsync(ApplicationDbContext context)
    {
        // Single-row site settings (contact/social/footer texts) with store defaults.
        if (!await context.SiteSetting.IgnoreQueryFilters().AnyAsync())
            context.SiteSetting.Add(SiteSetting.CreateDefault());

        // Default advertised discount code so the storefront banner code works out of the box.
        if (!await context.DiscountCode.IgnoreQueryFilters().AnyAsync())
        {
            context.DiscountCode.Add(new DiscountCode
            {
                Code = "MSN20",
                Description = "۲۰٪ تخفیف اولین خرید — کد تبلیغاتی فروشگاه",
                Type = DiscountType.Percentage,
                Amount = 20,
                MinOrderAmount = 0,
                IsActive = true,
                Created = DateTime.Now
            });
        }

        // Default hero slideshow matching the storefront's editorial hero design.
        if (!await context.HeroSlide.IgnoreQueryFilters().AnyAsync())
            context.HeroSlide.AddRange(HeroSlide.CreateDefaults());

        await context.SaveChangesAsync();
    }

    private static async Task EnsureAdminUserAsync(IServiceProvider services)
    {
        // Default site manager account so the store admin panel is reachable out of the box.
        const string adminPhone = "09153034355";
        const string adminPassword = "Admin@MSN20";

        var userManager = services.GetRequiredService<UserManager<User>>();
        var roleManager = services.GetRequiredService<RoleManager<Role>>();
        var adminRole = RoleType.Admin.ToString();
        if (!await roleManager.RoleExistsAsync(adminRole))
            await roleManager.CreateAsync(new Role { Id = Guid.NewGuid().ToString(), Name = adminRole, NormalizedName = adminRole.ToUpperInvariant() });

        var admin = await userManager.Users.FirstOrDefaultAsync(x => x.PhoneNumber == adminPhone);
        if (admin == null)
        {
            admin = new User
            {
                UserName = adminPhone,
                PhoneNumber = adminPhone,
                PhoneNumberConfirmed = true,
                DisplayName = "مدیر سایت"
            };
            var created = await userManager.CreateAsync(admin, adminPassword);
            if (!created.Succeeded) return;
        }
        if (!await userManager.IsInRoleAsync(admin, adminRole))
            await userManager.AddToRoleAsync(admin, adminRole);
    }

    private static void ApiBehaviorOptions(WebApplicationBuilder builder)
    {
        //TODO check this
        builder.Services.Configure<ApiBehaviorOptions>(options =>
        {
            options.InvalidModelStateResponseFactory = actionContext =>
            {
                var errors = actionContext.ModelState
                    .Where(e => e.Value != null && e.Value.Errors.Count > 0)
                    .SelectMany(v => v.Value!.Errors)
                    .Select(c => c.ErrorMessage).ToList();

                return new BadRequestObjectResult(new ApiToReturn(400, errors));
            };
        });
    }
}
