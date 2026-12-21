namespace Web.Common;

public static class ContactValidation
{
    private const string PersianDigits = "۰۱۲۳۴۵۶۷۸۹";
    private const string ArabicDigits = "٠١٢٣٤٥٦٧٨٩";

    public static string NormalizeDigits(string value)
    {
        if (string.IsNullOrEmpty(value)) return value ?? string.Empty;
        var chars = value.ToCharArray();
        for (var i = 0; i < chars.Length; i++)
        {
            var p = PersianDigits.IndexOf(chars[i]);
            if (p >= 0)
            {
                chars[i] = (char)('0' + p);
                continue;
            }
            var a = ArabicDigits.IndexOf(chars[i]);
            if (a >= 0) chars[i] = (char)('0' + a);
        }
        return new string(chars);
    }

    /// <summary>Keeps only digits (and an optional leading +) after converting Persian/Arabic digits.</summary>
    public static string NormalizePhone(string value)
    {
        var normalized = NormalizeDigits((value ?? string.Empty).Trim());
        var digits = new string(normalized.Where(c => char.IsDigit(c) || c == '+').ToArray());
        return digits;
    }

    public static string NormalizeCode(string value)
    {
        return NormalizeDigits((value ?? string.Empty).Trim()).ToUpperInvariant();
    }
}
