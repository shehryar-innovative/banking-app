using Banking.Application.Admin;
using Banking.Application.Auth;
using Microsoft.Extensions.DependencyInjection;

namespace Banking.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        services.AddScoped<AuthService>();
        services.AddScoped<BankAdminService>();
        services.AddScoped<UserAdminService>();
        services.AddScoped<ActivityService>();
        services.AddScoped<Customer.CustomerService>();
        services.AddScoped<Customer.TransferService>();
        services.AddScoped<BankPortal.BankPortalService>();
        return services;
    }
}
