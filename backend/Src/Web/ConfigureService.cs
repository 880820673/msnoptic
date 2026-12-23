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
using Microsoft.AspNetCore.ResponseCompression;
using Microsoft.AspNetCore.StaticFiles;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using System.IO.Compression;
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
        builder.Services.AddResponseCompression(options =>
        {
            options.EnableForHttps = true;
            options.Providers.Add<BrotliCompressionProvider>();
            options.Providers.Add<GzipCompressionProvider>();
            options.MimeTypes = ResponseCompressionDefaults.MimeTypes.Concat(new[]
            {
                "application/wasm",
                "application/octet-stream",
                "application/protobuf",
                "model/gltf-binary"
            });
        });
        builder.Services.Configure<BrotliCompressionProviderOptions>(options => options.Level = CompressionLevel.Fastest);
        builder.Services.Configure<GzipCompressionProviderOptions>(options => options.Level = CompressionLevel.Fastest);
        return builder.Services;
    }

    public static async Task<IApplicationBuilder> AddWebAppService(this WebApplication app)
    {
        app.UseMiddleware<MiddlewareExceptionHandler>();
        app.UseResponseCompression();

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
            await LensCatalogSeed.EnsureLensCatalogAsync(context);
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

        // Serve ACME HTTP-01 challenges (extensionless token files) as plain text.
        var webRoot = app.Environment.WebRootPath ?? Path.Combine(app.Environment.ContentRootPath, "wwwroot");
        var acmeRoot = Path.Combine(webRoot, ".well-known");
        Directory.CreateDirectory(acmeRoot);
        app.UseStaticFiles(new StaticFileOptions
        {
            FileProvider = new PhysicalFileProvider(acmeRoot),
            RequestPath = "/.well-known",
            ServeUnknownFileTypes = true,
            DefaultContentType = "text/plain"
        });

        //access to wwwroot
        var contentTypes = new FileExtensionContentTypeProvider();
        contentTypes.Mappings[".binarypb"] = "application/octet-stream";
        contentTypes.Mappings[".data"] = "application/octet-stream";
        contentTypes.Mappings[".tflite"] = "application/octet-stream";
        contentTypes.Mappings[".pb"] = "application/octet-stream";
        contentTypes.Mappings[".task"] = "application/octet-stream";
        contentTypes.Mappings[".wasm"] = "application/wasm";
        app.UseStaticFiles(new StaticFileOptions
        {
            ContentTypeProvider = contentTypes,
            OnPrepareResponse = ctx =>
            {
                var path = ctx.Context.Request.Path.Value ?? string.Empty;
                if (path.StartsWith("/assets/", StringComparison.OrdinalIgnoreCase))
                    ctx.Context.Response.Headers["Cache-Control"] = "public,max-age=2592000";
                else if (path.StartsWith("/images/", StringComparison.OrdinalIgnoreCase) ||
                         path.StartsWith("/media/", StringComparison.OrdinalIgnoreCase))
                    ctx.Context.Response.Headers["Cache-Control"] = "public,max-age=604800";
                else if (path.Contains("/main-") || path.Contains("/chunk-") ||
                         path.Contains("/polyfills-") || path.Contains("/styles-"))
                    ctx.Context.Response.Headers["Cache-Control"] = "public,max-age=31536000,immutable";
            }
        });

        app.UseRouting();
        //CORS
        app.UseCors("CorsPolicy");
        app.UseAuthentication();
        app.UseAuthorization();

        app.MapControllers();
        // A combined deployment includes the Angular build in wwwroot.
        if (app.Environment.WebRootFileProvider.GetFileInfo("index.html").Exists)
        {
            app.MapFallback("api/{*path}", () => Results.NotFound());
            app.MapFallbackToFile("index.html");
        }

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
