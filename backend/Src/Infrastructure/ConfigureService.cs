using Application.Contracts;
using Application.Interfaces;
using Infrastructure.Persistence;
using Infrastructure.Persistence.Context;
using Infrastructure.Security;
using Infrastructure.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using StackExchange.Redis;

namespace Infrastructure;

public static class ConfigureService
{
    public static IServiceCollection AddInfrastructureServices(this IServiceCollection services,
        IConfiguration configuration)
    {
        //connection string sql server
        services.AddDbContext<ApplicationDbContext>(option =>
        {
            option.UseSqlServer(configuration.GetConnectionString("DefaultConnection"));
        });
        //connection string redis (optional: basket falls back to memory when unavailable)
        services.AddSingleton<IConnectionMultiplexer>(opt =>
        {
            var connection = configuration.GetConnectionString("Redis");
            if (string.IsNullOrWhiteSpace(connection)) return null;
            try
            {
                var options = ConfigurationOptions.Parse(connection, true);
                options.ConnectTimeout = 1500;
                return ConnectionMultiplexer.Connect(options);
            }
            catch (RedisException)
            {
                return null;
            }
        });
        //Identity
        services.AddIdentityService(configuration);
        services.AddScoped<ITokenService, TokenService>();
        //DI
        services.AddScoped<IBasketRepository, BasketRepository>();
        services.AddScoped<IUnitOWork, UnitOWork>();
        return services;
    }
}