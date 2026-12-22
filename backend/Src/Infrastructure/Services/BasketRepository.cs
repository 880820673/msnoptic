using System.Collections.Concurrent;
using Application.Interfaces;
using Domain.Entities.BasketEntity;
using StackExchange.Redis;
using JsonSerializer = System.Text.Json.JsonSerializer;

namespace Infrastructure.Services;

public class BasketRepository : IBasketRepository
{
    private static readonly ConcurrentDictionary<string, (CustomerBasket Basket, DateTime ExpiresAt)> Memory = new();
    private readonly IConnectionMultiplexer _redis;

    public BasketRepository(IConnectionMultiplexer redis)
    {
        _redis = redis;
    }

    private IDatabase Database => _redis is { IsConnected: true } ? _redis.GetDatabase() : null;

    public async Task<CustomerBasket> GetBasketAsync(string basketId)
    {
        var database = Database;
        if (database != null)
        {
            try
            {
                var data = await database.StringGetAsync(basketId);
                return data.IsNullOrEmpty ? null : JsonSerializer.Deserialize<CustomerBasket>(data);
            }
            catch (RedisException)
            {
                // Fall back to the in-process basket store when Redis is unreachable.
            }
        }

        if (!Memory.TryGetValue(basketId, out var entry)) return null;
        if (entry.ExpiresAt > DateTime.UtcNow) return entry.Basket;
        Memory.TryRemove(basketId, out _);
        return null;
    }

    public async Task<CustomerBasket> UpdateBasketAsync(CustomerBasket basket)
    {
        var database = Database;
        if (database != null)
        {
            try
            {
                var newValue =
                    await database.StringSetAsync(basket.Id, JsonSerializer.Serialize(basket),
                        TimeSpan.FromDays(1)); //update old data
                if (!newValue) return null;
                return await GetBasketAsync(basket.Id); //return new value
            }
            catch (RedisException)
            {
                // Fall back to the in-process basket store when Redis is unreachable.
            }
        }

        Memory[basket.Id] = (basket, DateTime.UtcNow.AddDays(1));
        return basket;
    }

    public async Task<bool> DeleteBasketAsync(string basketId)
    {
        var database = Database;
        if (database != null)
        {
            try
            {
                return await database.KeyDeleteAsync(basketId);
            }
            catch (RedisException)
            {
                // Fall back to the in-process basket store when Redis is unreachable.
            }
        }

        return Memory.TryRemove(basketId, out _);
    }
}
