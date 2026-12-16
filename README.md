# عینک مهندس | MSN OPTIC

فروشگاه آنلاین عینک با ظاهر ادیتوریال روشن (الهام‌گرفته از قالب‌های Fleuris / MotionSites)، انیمیشن‌های اسکرولی، نمایش سه‌بعدی فریم و تست فریم مجازی روی چهره.

## ساختار مخزن

```
msnoptic/
├── backend/    # ASP.NET Core 7 Web API (Clean Architecture + CQRS + EF Core + Redis)
└── frontend/   # Angular 22 (رابط کاربری فارسی RTL)
```

## امکانات

- صفحه اصلی ادیتوریال با هیروی تمام‌صفحه (پخش خودکار ۴ اسلاید)، تیکر متحرک، کالکشن‌ها، منتخب محصولات، استودیوی سه‌بعدی، تست مجازی، درباره‌ما، برندها و نظرات
- ریویل اسکرولی، پارالاکس، شمارنده‌های فارسی، نوار پیشرفت اسکرول، انیمیشن ورود صفحات و میکرواینتراکشن دکمه‌ها (با احترام به `prefers-reduced-motion`)
- فروشگاه با فیلتر دسته‌بندی/برند/جستجو و صفحه‌بندی
- صفحه محصول با نمای عکس/سه‌بعدی، افزودن به سبد و خرید سریع
- تست فریم مجازی: آپلود عکس یا دوربین، انتخاب فریم و عدسی، تنظیم اندازه/چرخش، ذخیره عکس و افزودن به سبد
- سبد خرید، ثبت سفارش چندمرحله‌ای، پرداخت آنلاین (زرین‌پال)، حساب کاربری، سفارش‌ها، اعلان‌ها و تغییر رمز
- فونت فارسی **وزیر (Vazir v18)** با وزن‌های Thin/Light/Regular/Medium/Bold در `frontend/src/assets/fonts/vazir`
- کد تخفیف نمونه: `MSN20`

## اجرای پروژه

### پیش‌نیازها

- .NET 7 SDK
- Node.js 20+ و Angular CLI (یا استفاده از `npx ng`)
- SQL Server (پایگاه‌داده `Edu_Store`) و Redis روی `localhost:6379`

### ۱) بک‌اند (پورت 9001)

```bash
cd backend
dotnet restore Store.sln
dotnet run --project Src/Web
```

- آدرس API: `http://localhost:9001`
- Swagger: `http://localhost:9001/swagger`
- رشتهٔ اتصال دیتابیس و Redis در `backend/Src/Web/appsettings.json` قابل تنظیم است.
- داده‌های نمونه (محصولات، برندها، دسته‌ها) هنگام اجرا seed می‌شوند.

### ۲) فرانت‌اند (پورت 4201)

```bash
cd frontend
npm install
npx ng serve --port 4201 --ssl=false
```

- آدرس سایت: `http://localhost:4201`
- آدرس بک‌اند در `frontend/src/environments/environment.ts` (`http://localhost:9001/api`) تنظیم شده است.

### بیلد پروداکشن فرانت‌اند

```bash
cd frontend
npx ng build --configuration production
```

خروجی در `frontend/dist/edu-store-client/browser` ساخته می‌شود.

## نکات امنیتی

فایل `backend/Src/Web/appsettings.json` شامل رشتهٔ اتصال محلی و کلید JWT توسعه است؛ برای استقرار واقعی آن‌ها را از طریق متغیرهای محیطی یا User Secrets جایگزین کنید.
