using System.Text;
using System.Text.RegularExpressions;

namespace Web.Services;

public static class LensCatalogShared
{
    public static readonly Regex SlugRegex = new(@"^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$", RegexOptions.Compiled);
    public static readonly Regex ColorHexRegex = new(@"^#[0-9a-f]{6}$", RegexOptions.Compiled);
    public static readonly Regex TonesRegex = new(@"^[1-9]T$", RegexOptions.Compiled);
    private static readonly Regex NonSlugChars = new(@"[^a-z0-9]+", RegexOptions.Compiled);

    /// <summary>Normalises a free-form value to a URL-safe lowercase slug (may return an empty string).</summary>
    public static string Slugify(string value)
    {
        var raw = (value ?? string.Empty).Trim().ToLowerInvariant();
        var slug = NonSlugChars.Replace(raw, "-").Trim('-');
        if (slug.Length > 80) slug = slug[..80].Trim('-');
        return slug;
    }

    public static string LensImageUrl(IConfiguration configuration, string storageKey)
    {
        if (string.IsNullOrWhiteSpace(storageKey)) return null;
        if (storageKey.StartsWith("http://", StringComparison.OrdinalIgnoreCase) ||
            storageKey.StartsWith("https://", StringComparison.OrdinalIgnoreCase)) return storageKey;
        var backend = (configuration["BackendUrl"] ?? string.Empty).TrimEnd('/');
        var location = (configuration["LocationImages:LensImageLocation"] ?? "images/lenses/").Trim('/');
        return $"{backend}/{location}/{Uri.EscapeDataString(storageKey)}";
    }

    public static string LensImagesFolder(IWebHostEnvironment environment, IConfiguration configuration)
    {
        var webRoot = string.IsNullOrWhiteSpace(environment.WebRootPath)
            ? Path.Combine(environment.ContentRootPath, "wwwroot")
            : environment.WebRootPath;
        var relativeFolder = (configuration["LocationImages:LensImageLocation"] ?? "images/lenses/")
            .Trim('/').Replace('/', Path.DirectorySeparatorChar);
        return Path.Combine(webRoot, relativeFolder);
    }

    public static string ExtensionToContentType(string ext) => (ext ?? string.Empty).ToLowerInvariant() switch
    {
        ".jpg" or ".jpeg" => "image/jpeg",
        ".png" => "image/png",
        ".webp" => "image/webp",
        _ => "application/octet-stream"
    };

    public static bool HasValidImageSignature(byte[] header, string ext)
    {
        if (header == null || header.Length < 4) return false;
        return (ext ?? string.Empty).ToLowerInvariant() switch
        {
            ".jpg" or ".jpeg" => header[0] == 0xFF && header[1] == 0xD8 && header[2] == 0xFF,
            ".png" => header[0] == 0x89 && header[1] == 0x50 && header[2] == 0x4E && header[3] == 0x47,
            ".webp" => header.Length >= 12 &&
                       header[0] == 0x52 && header[1] == 0x49 && header[2] == 0x46 && header[3] == 0x46 &&
                       header[8] == 0x57 && header[9] == 0x45 && header[10] == 0x42 && header[11] == 0x50,
            _ => false
        };
    }

    public static string Truncate(string value, int maxLength)
    {
        if (string.IsNullOrEmpty(value)) return value;
        return value.Length <= maxLength ? value : value[..maxLength];
    }

    public static string NormalizeOriginalFileName(string fileName)
    {
        var name = Path.GetFileName(fileName ?? string.Empty).Trim();
        if (name.Length == 0) return "file";
        // Keep only safe printable ASCII identifiers in stored metadata.
        var sb = new StringBuilder();
        foreach (var ch in name)
        {
            if (ch >= 32 && ch < 127) sb.Append(ch);
        }
        var safe = sb.ToString();
        return safe.Length == 0 ? "file" : Truncate(safe, 200);
    }
}
