using Domain.Entities.LensCatalog;
using Infrastructure.Persistence.Context;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure.Persistence.SeedData;

/// <summary>
/// Seeds the colored lens catalog from the Rainbow 2020 catalog data transcribed for the PoC
/// (20 P-Con Series models + 4 newer Fuzzy models). Runs once on startup when no lens product exists.
/// </summary>
public static class LensCatalogSeed
{
    private const string SphFull = "0.00 ~ −10.00";
    private const string SphPlano = "فقط 0.00";

    private sealed record ModelSeed(
        string Id,
        string Name,
        string ColorName,
        string ColorFamily,
        string Swatch,
        string Tones,
        decimal? Dia,
        decimal? Bc,
        string PowerRange,
        string CategorySlug,
        bool IsNew = false);

    private static readonly ModelSeed[] Models =
    {
        new("mr-mr", "Mr Mr", "خاکستری-آبی", "خاکستری", "#7f8b96", null, 15.0m, 8.6m, SphFull, "p-con"),
        new("sole-hazel-3t", "Sole Hazel 3T", "قهوه‌ای عسلی", "قهوه‌ای", "#8b7a47", "3T", 14.2m, 8.6m, SphFull, "p-con"),
        new("sole-hazel-2t", "Sole Hazel 2T", "قهوه‌ای روشن", "قهوه‌ای", "#9c8752", "2T", 14.2m, 8.6m, SphPlano, "p-con"),
        new("sandy-gray", "Sandy Gray", "خاکستری روشن", "خاکستری", "#9aa3ab", null, 14.5m, 8.6m, SphFull, "p-con"),
        new("sandy-brown", "Sandy Brown", "قهوه‌ای گرم", "قهوه‌ای", "#7d5f40", null, 14.5m, 8.6m, SphFull, "p-con"),
        new("sole-ivory-3t", "Sole Ivory 3T", "عاجی-خاکستری", "عاجی", "#a8a797", "3T", 14.2m, 8.6m, SphFull, "p-con"),
        new("sole-ivory-1t", "Sole Ivory 1T", "عاجی روشن", "عاجی", "#b4b1a5", "1T", 14.2m, 8.6m, SphFull, "p-con"),
        new("vega-gray", "Vega Gray", "خاکستری-سبز", "خاکستری", "#8b968f", null, 14.5m, 8.6m, SphFull, "p-con"),
        new("vega-blue", "Vega Blue", "آبی روشن", "آبی", "#5f88b0", null, 14.5m, 8.6m, SphFull, "p-con"),
        new("vega-brown", "Vega Brown", "قهوه‌ای", "قهوه‌ای", "#7d6147", null, 14.5m, 8.6m, SphFull, "p-con"),
        new("crystal-b", "Crystal B", "آبی-خاکستری کریستالی", "آبی", "#8fa7bd", null, 14.0m, 8.6m, SphFull, "p-con"),
        new("white-gray-3t", "White Gray 3T", "خاکستری روشن", "خاکستری", "#a8b1b6", "3T", 14.2m, 8.6m, SphPlano, "p-con"),
        new("white-gray-2t", "White Gray 2T", "خاکستری-آبی روشن", "خاکستری", "#9baab6", "2T", 14.2m, 8.6m, SphPlano, "p-con"),
        new("sole-brown-3t", "Sole Brown 3T", "قهوه‌ای", "قهوه‌ای", "#7b5c3d", "3T", 14.2m, 8.6m, SphFull, "p-con"),
        new("sole-brown-2t", "Sole Brown 2T", "قهوه‌ای تیره", "قهوه‌ای", "#70583f", "2T", 14.2m, 8.6m, SphFull, "p-con"),
        new("sole-blue-3t", "Sole Blue 3T", "آبی", "آبی", "#607fa4", "3T", 14.2m, 8.6m, SphFull, "p-con"),
        new("sole-blue-1t", "Sole Blue 1T", "آبی روشن", "آبی", "#6f90b3", "1T", 14.2m, 8.6m, SphFull, "p-con"),
        new("sole-blue-2t", "Sole Blue 2T", "آبی عمیق", "آبی", "#506e94", "2T", 14.2m, 8.6m, SphFull, "p-con"),
        new("sole-ivory-2t", "Sole Ivory 2T", "عاجی-خاکستری", "عاجی", "#aaa99c", "2T", 14.2m, 8.6m, SphPlano, "p-con"),
        new("sole-green-3t", "Sole Green 3T", "سبز-خاکستری", "سبز", "#708b81", "3T", 14.2m, 8.6m, SphFull, "p-con"),
        new("fuzzy-olive", "Olive", "زیتونی", "زیتونی", "#6f6b3f", null, null, null, null, "fuzzy", true),
        new("fuzzy-green", "Fuzzy Green", "سبز-خاکستری", "سبز", "#6f8a7f", null, null, null, null, "fuzzy", true),
        new("fuzzy-brown", "Fuzzy Brown", "قهوه‌ای روشن", "قهوه‌ای", "#8a7458", null, null, null, null, "fuzzy", true),
        new("fuzzy-gray", "Fuzzy Gray", "خاکستری-سبز", "خاکستری", "#7f8a84", null, null, null, null, "fuzzy", true)
    };

    public static async Task EnsureLensCatalogAsync(ApplicationDbContext context)
    {
        if (await context.LensProduct.IgnoreQueryFilters().AnyAsync())
        {
            await EnsureSeedCoverImagesAsync(context);
            return;
        }

        var now = DateTime.Now;

        var brand = new LensBrand
        {
            Name = "Rainbow",
            Slug = "rainbow",
            Description = "لنزهای رنگی Rainbow — سازنده: EOS Co., Ltd (کره جنوبی) · کاتالوگ 2020",
            IsActive = true,
            Created = now
        };

        var pcon = new LensCategory
        {
            Name = "P-Con Series",
            Slug = "p-con",
            Description = "سری P-Con کاتالوگ Rainbow 2020",
            IsActive = true,
            SortOrder = 1,
            Created = now
        };
        var fuzzy = new LensCategory
        {
            Name = "Fuzzy",
            Slug = "fuzzy",
            Description = "مدل‌های جدید سری Fuzzy کاتالوگ Rainbow",
            IsActive = true,
            SortOrder = 2,
            Created = now
        };

        context.LensBrand.Add(brand);
        context.LensCategory.AddRange(pcon, fuzzy);
        await context.SaveChangesAsync();

        var categories = new Dictionary<string, LensCategory>
        {
            ["p-con"] = pcon,
            ["fuzzy"] = fuzzy
        };

        var sortOrder = 1;
        foreach (var model in Models)
        {
            var category = categories[model.CategorySlug];
            var seriesLabel = model.CategorySlug == "fuzzy" ? "سری Fuzzy" : "سری P-Con";
            var product = new LensProduct
            {
                BrandId = brand.Id,
                CategoryId = category.Id,
                Name = model.Name,
                Slug = model.Id,
                ColorName = model.ColorName,
                ColorFamily = model.ColorFamily,
                ColorHex = model.Swatch,
                Description =
                    $"لنز رنگی Rainbow مدل {model.Name} با رنگ {model.ColorName}؛ از {seriesLabel} کاتالوگ Rainbow 2020 " +
                    "(سازنده: EOS، کره جنوبی). رنگ و طرح این محصول برای شبیه‌سازی مجاورت بصری روی عکس شما استفاده می‌شود.",
                ModelCode = null,
                Tones = model.Tones,
                DiameterMm = model.Dia,
                BaseCurveMm = model.Bc,
                PowerRange = model.PowerRange,
                Material = "2-HEMA",
                WaterContent = 38m,
                IsNew = model.IsNew,
                IsPublished = true,
                SortOrder = sortOrder++,
                Created = now
            };
            context.LensProduct.Add(product);
            await context.SaveChangesAsync();

            var storageKey = $"seed-{model.Id}.png";
            context.LensAsset.Add(new LensAsset
            {
                ProductId = product.Id,
                AssetType = LensAssetTypes.Texture,
                StorageKey = storageKey,
                Version = 1,
                IsCurrent = true,
                ContentType = "image/png",
                SizeBytes = SeedAssetSize(storageKey),
                OriginalFileName = $"{model.Id}.png",
                Metadata = "{\"source\":\"procedural-poc\",\"note\":\"بافت رویه‌ای فاز نمونه اولیه (PoC)\"}",
                Created = now
            });
            AddSeedCoverImageIfPresent(context, product, now);
        }

        await context.SaveChangesAsync();
    }

    private static void AddSeedCoverImageIfPresent(ApplicationDbContext context, LensProduct product, DateTime now)
    {
        var storageKey = SeedCoverStorageKey(product.Slug);
        if (!SeedAssetExists(storageKey)) return;
        context.LensAsset.Add(new LensAsset
        {
            ProductId = product.Id,
            AssetType = LensAssetTypes.Image,
            StorageKey = storageKey,
            Version = 1,
            IsCurrent = true,
            ContentType = "image/jpeg",
            SizeBytes = SeedAssetSize(storageKey),
            OriginalFileName = $"{product.Slug}-eye.jpg",
            Metadata = "{\"source\":\"seed-cover\",\"note\":\"نمای نمایشی لنز روی چشم\"}",
            Created = now
        });
    }

    private static async Task EnsureSeedCoverImagesAsync(ApplicationDbContext context)
    {
        var slugs = Models.Select(m => m.Id).ToList();
        var products = await context.LensProduct.IgnoreQueryFilters()
            .Where(p => slugs.Contains(p.Slug))
            .ToListAsync();
        if (products.Count == 0) return;

        var productIds = products.Select(p => p.Id).ToList();
        var withImageAsset = (await context.LensAsset.IgnoreQueryFilters()
                .Where(a => productIds.Contains(a.ProductId) && a.AssetType == LensAssetTypes.Image)
                .Select(a => a.ProductId)
                .ToListAsync())
            .ToHashSet();

        var now = DateTime.Now;
        var added = false;
        foreach (var product in products)
        {
            if (withImageAsset.Contains(product.Id)) continue;
            var storageKey = SeedCoverStorageKey(product.Slug);
            if (!SeedAssetExists(storageKey)) continue;
            AddSeedCoverImageIfPresent(context, product, now);
            added = true;
        }
        if (added) await context.SaveChangesAsync();
    }

    private static string SeedCoverStorageKey(string slug) => $"seed-eye-{slug}.jpg";

    private static bool SeedAssetExists(string storageKey) =>
        File.Exists(Path.Combine(AppContext.BaseDirectory, "wwwroot", "images", "lenses", storageKey));

    private static long SeedAssetSize(string storageKey)
    {
        try
        {
            var path = Path.Combine(AppContext.BaseDirectory, "wwwroot", "images", "lenses", storageKey);
            return File.Exists(path) ? new FileInfo(path).Length : 0;
        }
        catch
        {
            return 0;
        }
    }
}
