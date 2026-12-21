using System;

namespace Application.Helpers;

/// <summary>
/// Cache buster for cached queries: bumping the version changes every cache key, so the next
/// request reads fresh data from the database instead of a stale cached response.
/// </summary>
public static class CacheVersion
{
    private static long _current = DateTime.UtcNow.Ticks;

    public static long Current => Interlocked.Read(ref _current);

    public static void Bump()
    {
        Interlocked.Exchange(ref _current, DateTime.UtcNow.Ticks);
    }
}
