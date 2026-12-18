using Domain.Entities.Identity;
using Domain.Entities.Order;
using Domain.Entities.ProductEntity;
using Domain.Enums;
using Infrastructure.Persistence.Context;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Infrastructure.Persistence.SeedData;

public class GenerateFakeData
{
    public static async Task SeedDataAsync(ApplicationDbContext context, ILoggerFactory loggerFactory)
    {
        try
        {
            foreach (var roleName in Enum.GetNames<RoleType>())
            {
                if (!await context.Role.AnyAsync(x => x.Name == roleName))
                {
                    await context.Role.AddAsync(new Role
                    {
                        Id = Guid.NewGuid().ToString(),
                        Name = roleName,
                        NormalizedName = roleName.ToUpperInvariant(),
                        ConcurrencyStamp = Guid.NewGuid().ToString()
                    });
                }
            }

            await context.SaveChangesAsync();

            if (!await context.DeliveryMethod.AnyAsync())
            {
                await context.DeliveryMethod.AddRangeAsync(new List<DeliveryMethod>
                {
                    new()
                    {
                        ShortName = "پست پیشتاز",
                        Description = "تحویل درب منزل در سراسر کشور",
                        DeliveryTime = "۲ تا ۴ روز کاری",
                        Price = 50000
                    },
                    new()
                    {
                        ShortName = "پیک ویژه",
                        Description = "ارسال سریع در شهرهای بزرگ",
                        DeliveryTime = "۱ روز کاری",
                        Price = 80000
                    }
                });
                await context.SaveChangesAsync();
            }

            if (!await context.ProductBrand.AnyAsync())
            {
                var brands = ProductBrands();
                await context.ProductBrand.AddRangeAsync(brands);
                await context.SaveChangesAsync();
            }

            if (!await context.ProductType.AnyAsync())
            {
                var types = ProductTypes();
                await context.ProductType.AddRangeAsync(types);
                await context.SaveChangesAsync();
            }

            if (!await context.Products.AnyAsync())
            {
                var products = Products();
                await context.Products.AddRangeAsync(products);
                await context.SaveChangesAsync();
            }
        }
        catch (Exception e)
        {
            var logger = loggerFactory.CreateLogger<GenerateFakeData>();
            logger.LogError(e, "error in seed Data");
        }
    }

    private static List<ProductBrand> ProductBrands()
    {
        return new List<ProductBrand>
        {
            new()
            {
                Title = "ری‌بن",
                Summary = "کلاسیک‌های جاودان با اصالت آمریکایی",
                Description = "ری‌بن از سال ۱۹۳۷ تا امروز نماد فریم‌های کلاسیک و بی‌زمان است؛ ترکیبی از طراحی اصیل، متریال باکیفیت و تناسبی که برای استفاده روزمره ساخته شده است."
            },
            new()
            {
                Title = "پرسول",
                Summary = "اصالت و ظرافت ایتالیایی از ۱۹۱۷",
                Description = "پرسول با فریم‌های دست‌ساز و جزئیات دقیق ایتالیایی شناخته می‌شود؛ انتخابی شیک و ماندگار برای کسانی که به دنبال فریمی خاص هستند."
            },
            new()
            {
                Title = "دیور",
                Summary = "لوکس، جسور و متفاوت از پاریس",
                Description = "فریم‌های دیور ترکیبی از شکوه و مدرنیته هستند؛ طراحی‌های خوش‌ساخت با جزئیات ظریف که استایل شما را برجسته می‌کنند."
            },
            new()
            {
                Title = "فندی",
                Summary = "ظرافت ایتالیایی با روحی جسور",
                Description = "فندی با فرم‌های زنانه و رنگ‌های خاص، مرز میان جواهر و عینک را کم‌رنگ می‌کند؛ گزینه‌ای ایده‌آل برای استایل‌های امروزی."
            },
            new()
            {
                Title = "بولگاری",
                Summary = "شکوه رومی در قالب فریم",
                Description = "بولگاری با الهام از جواهرات رومی و ترکیب فلزات گران‌بها، فریم‌هایی لوکس و چشم‌نواز خلق می‌کند."
            },
            new()
            {
                Title = "گوچی",
                Summary = "اصالت ایتالیایی از فلورانس",
                Description = "گوچی نماد سبک و اصالت ایتالیایی است؛ فریم‌هایی با خطوط نرم، رنگ‌های گرم و جزئیات فلزی ظریف."
            },
            new()
            {
                Title = "سوارووسکی",
                Summary = "درخشش کریستالی در هر نگاه",
                Description = "سوارووسکی با دقت در جزئیات و ظرافت کریستالی، فریم‌هایی شیک و سبک برای استایل‌های ظریف ارائه می‌دهد."
            },
            new()
            {
                Title = "میلانو",
                Summary = "مینیمالیسم ایتالیایی",
                Description = "میلانو با طراحی‌های ساده، سبک و مدرن، فریم‌هایی راحت برای استفاده طولانی‌مدت می‌سازد."
            },
            new()
            {
                Title = "مانگو",
                Summary = "مدرن، رنگی و اسپانیایی",
                Description = "مانگو با رنگ‌بندی‌های جسورانه و فرم‌های امروزی، انتخابی پرانرژی برای استایل روزمره است."
            }
        };
    }

    private static List<ProductType> ProductTypes()
    {
        return new List<ProductType>
        {
            new()
            {
                Title = "عینک طبی زنانه",
                Summary = "فریم‌های ظریف و شیک برای استفاده روزمره",
                Description = "فریم‌های طبی زنانه با طراحی ظریف و متریال سبک؛ آماده نصب عدسی نسخه‌دار طبی و مناسب استفاده طولانی‌مدت."
            },
            new()
            {
                Title = "عینک طبی مردانه",
                Summary = "کلاسیک و مدرن، سبک و مقاوم",
                Description = "فریم‌های طبی مردانه با تناسب دقیق و طراحی ماندگار؛ ترکیبی از راحتی و استایل برای هر روز."
            },
            new()
            {
                Title = "عینک کامپیوتر",
                Summary = "محافظت از چشم در برابر نور آبی نمایشگرها",
                Description = "فریم‌های سبک و مدرن با امکان نصب عدسی فیلتر نور آبی؛ مناسب کار طولانی با کامپیوتر، لپ‌تاپ و موبایل."
            },
            new()
            {
                Title = "عینک آفتابی زنانه",
                Summary = "فریم‌های آفتابی شیک و خاص برای روزهای آفتابی",
                Description = "عینک‌های آفتابی زنانه با فریم‌های گربه‌ای، گرد و بزرگ؛ محافظت کامل در برابر نور خورشید با استایلی روزمره و مجلسی."
            },
            new()
            {
                Title = "عینک آفتابی مردانه",
                Summary = "اویاتور و کلاسیک؛ محافظت کامل در برابر نور خورشید",
                Description = "عینک‌های آفتابی مردانه با فریم‌های خلبانی، مربعی و کلاسیک؛ لنزهای ضدنور خورشید مناسب رانندگی، سفر و استفاده روزمره."
            }
        };
    }

    private static IEnumerable<Product> Products()
    {
        return new List<Product>
        {
            new()
            {
                Title = "فریم عینک سوارووسکی مدل گرد شفاف",
                Summary = "فریم گرد دودی شفاف با ظرافت کریستالی؛ سبک، شیک و هماهنگ با هر استایل.",
                Description = "فریم عینک سوارووسکی با فرم گرد و بدنه شفاف دودی، ظاهری آرام و لوکس به چهره می‌دهد. جنس استات سبک و پدهای بینی قابل تنظیم، راحتی استفاده طولانی‌مدت را تضمین می‌کنند. این فریم آماده نصب عدسی طبی نسخه‌دار شماست. کد محصول: TZK2605.Or5",
                PictureUrl = "swarovski.jpg",
                Price = 5800000,
                ProductBrandId = 7,
                ProductTypeId = 1
            },
            new()
            {
                Title = "فریم عینک گوچی مدل رزگلد مربعی",
                Summary = "فریم مربعی با خطوط نرم و روکش رزگلد؛ شکوهی از جنس ظرافت.",
                Description = "فریم گوچی با فرم مربعی کشیده و رنگ رزگلد، چهره را شیک‌تر و کشیده‌تر نشان می‌دهد. جزئیات فلزی ظریف و پل باریک، این فریم را به انتخابی خاص برای مهمانی‌ها و استفاده روزمره تبدیل می‌کند. کد محصول: TZF8065.Or5",
                PictureUrl = "gucci.jpg",
                Price = 5800000,
                ProductBrandId = 6,
                ProductTypeId = 1
            },
            new()
            {
                Title = "فریم عینک ری‌بن مدل کلاب‌مستر",
                Summary = "ترکیب کلاسیک مشکی و طلایی با فرم خمیده؛ نماد استایل بی‌زمان.",
                Description = "کلاب‌مستر ری‌بن با بالای مشکی، پل فلزی طلایی و فرم خمیده، یکی از محبوب‌ترین فریم‌های تاریخ است. تناسب دقیق و بدنه مقاوم آن، گزینه‌ای عالی برای استفاده روزمره و محیط کار است. کد محصول: TMF4170.Or5",
                PictureUrl = "rayban-clubmaster.jpg",
                Price = 4250000,
                ProductBrandId = 1,
                ProductTypeId = 2
            },
            new()
            {
                Title = "فریم عینک میلانو مدل خلبانی برنزی",
                Summary = "فریم خلبانی با پل دوبل برنزی و بدنه مشکی؛ مدرن و مردانه.",
                Description = "میلانو با فرم خلبانی و پل دوبل برنزی، ظاهری مدرن و پرانرژی به چهره می‌دهد. بدنه سبک و مقاوم آن برای استفاده طولانی‌مدت مناسب است و با فرم صورت‌های گرد و بیضی هماهنگی خوبی دارد. کد محصول: TMF0408.Or5",
                PictureUrl = "milano.jpg",
                Price = 3950000,
                ProductBrandId = 8,
                ProductTypeId = 2
            },
            new()
            {
                Title = "فریم عینک دیور مدل بال‌پروانه مشکی",
                Summary = "فریم گربه‌ای براق مشکی با گوشه‌های کشیده؛ جسور و زنانه.",
                Description = "فریم دیور با فرم بال‌پروانه و رنگ مشکی براق، ظاهری جسورانه و در عین حال ظریف می‌سازد. گوشه‌های کشیده، چهره را جوان‌تر و شیک‌تر نشان می‌دهند و عدسی‌های بزرگ دید وسیعی ایجاد می‌کنند. کد محصول: TZK937.Or5",
                PictureUrl = "dior-butterfly.jpg",
                Price = 5800000,
                ProductBrandId = 3,
                ProductTypeId = 1
            },
            new()
            {
                Title = "فریم عینک مانگو مدل گرادیان سبز-آبی",
                Summary = "فریم نرم‌گوشه با گرادیان سبز به آبی؛ پرانرژی و امروزی.",
                Description = "فریم مانگو با رنگ‌بندی گرادیان سبز به آبی و فرم نرم، انتخابی متفاوت و پرانرژی برای استایل روزمره است. بدنه سبک آن برای استفاده طولانی‌مدت و کار با نمایشگر بسیار راحت است. کد محصول: TZK2076.Or5",
                PictureUrl = "mango.jpg",
                Price = 3650000,
                ProductBrandId = 9,
                ProductTypeId = 3
            },
            new()
            {
                Title = "فریم عینک پرسول مدل گرد مشکی",
                Summary = "فریم گرد کلاسیک مشکی با پل ظریف؛ دست‌ساز و ماندگار.",
                Description = "پرسول با فرم گرد و رنگ مشکی، حس نوستالژی و اصالت را به استایل شما می‌آورد. فریم دست‌ساز ایتالیایی با متریال باکیفیت و تناسب دقیق، انتخابی ماندگار برای سال‌های طولانی است. کد محصول: TZK2314.Or5",
                PictureUrl = "persol.jpg",
                Price = 4450000,
                ProductBrandId = 2,
                ProductTypeId = 2
            },
            new()
            {
                Title = "فریم عینک فندی مدل گربه‌ای دودی",
                Summary = "فریم گربه‌ای شفاف دودی با خطوط نرم؛ ظریف و خاص.",
                Description = "فندی با فرم گربه‌ای و رنگ دودی شفاف، ظاهری ظریف و خاص به چهره می‌دهد. پل باریک و بدنه سبک آن برای استفاده روزمره بسیار راحت است و با هر نوع عدسی طبی سازگار است. کد محصول: TZK8040.Or5",
                PictureUrl = "fendi-cateye.jpg",
                Price = 5200000,
                ProductBrandId = 4,
                ProductTypeId = 1
            },
            new()
            {
                Title = "فریم عینک بولگاری مدل گربه‌ای طلایی-آبی",
                Summary = "فریم گربه‌ای با حاشیه آبی و جزئیات طلایی؛ شکوهی رومی.",
                Description = "بولگاری با الهام از جواهرات رومی، حاشیه آبی را با جزئیات طلایی ترکیب کرده است. این فریم لوکس و چشم‌نواز، استایل شما را در هر جمعی برجسته می‌کند. کد محصول: TZF1450.Or5",
                PictureUrl = "bvlgari.jpg",
                Price = 5800000,
                ProductBrandId = 5,
                ProductTypeId = 1
            },
            new()
            {
                Title = "فریم عینک فندی مدل گرد صورتی",
                Summary = "فریم گرد شفاف صورتی با ظرافت دخترانه؛ شیرین و شیک.",
                Description = "فندی با فرم گرد و رنگ صورتی شفاف، ظاهری شاد و ظریف به چهره می‌دهد. بدنه سبک و پدهای بینی قابل تنظیم، راحتی استفاده روزمره را تضمین می‌کنند. کد محصول: TZK1020.Or5",
                PictureUrl = "fendi-round.jpg",
                Price = 4900000,
                ProductBrandId = 4,
                ProductTypeId = 1
            },
            new()
            {
                Title = "فریم عینک ری‌بن مدل مربعی دودی",
                Summary = "فریم مربعی دودی شفاف با فرم نرم؛ مدرن و همه‌کاره.",
                Description = "ری‌بن با فرم مربعی نرم و رنگ دودی شفاف، فریمی همه‌کاره برای محیط کار و استفاده روزمره ساخته است. بدنه مقاوم و سبک آن برای استفاده طولانی‌مدت و کار با نمایشگر مناسب است. کد محصول: TZK8055.Or5",
                PictureUrl = "rayban-square.jpg",
                Price = 4150000,
                ProductBrandId = 1,
                ProductTypeId = 3
            },
            new()
            {
                Title = "فریم عینک دیور مدل مربعی بزرگ مشکی",
                Summary = "فریم اورسایز مشکی با جزئیات رزگلد؛ مدرن و چشمگیر.",
                Description = "دیور با فریم بزرگ مربعی و رنگ مشکی براق، ظاهری مدرن و چشمگیر می‌سازد. جزئیات رزگلد روی دسته‌ها و بدنه سبک، این فریم را به انتخابی شیک برای استایل‌های امروزی تبدیل می‌کند. کد محصول: TZK1233.Or5",
                PictureUrl = "dior-oversized.jpg",
                Price = 5800000,
                ProductBrandId = 3,
                ProductTypeId = 1
            }
        };
    }
}
