using Banking.Application.Abstractions;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;

namespace Banking.Api.Auth;

public static class Roles
{
    public const string User = nameof(Domain.Enums.UserRole.User);
    public const string Bank = nameof(Domain.Enums.UserRole.Bank);
    public const string Admin = nameof(Domain.Enums.UserRole.Admin);
}

public static class AuthSetup
{
    public static IServiceCollection AddJwtAuth(this IServiceCollection services, IConfiguration config)
    {
        var jwt = config.GetSection(JwtOptions.Section).Get<JwtOptions>() ?? new();
        if (string.IsNullOrWhiteSpace(jwt.Key) || Convert.FromBase64String(jwt.Key).Length < 32)
            throw new InvalidOperationException("Jwt:Key is missing or shorter than 256 bits (set it in user secrets).");

        services.Configure<JwtOptions>(config.GetSection(JwtOptions.Section));
        services.AddSingleton<ITokenService, JwtTokenService>();

        services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
            .AddJwtBearer(o =>
            {
                o.MapInboundClaims = false;
                o.TokenValidationParameters = new TokenValidationParameters
                {
                    ValidIssuer = jwt.Issuer,
                    ValidAudience = jwt.Audience,
                    IssuerSigningKey = jwt.SigningKey(),
                    ValidateIssuerSigningKey = true,
                    ClockSkew = TimeSpan.FromMinutes(1),
                    RoleClaimType = "role",
                    NameClaimType = "name",
                };
                // A deactivated user (or staff of a deactivated bank) loses access at once, not when the token expires.
                o.Events = new JwtBearerEvents
                {
                    OnTokenValidated = async ctx =>
                    {
                        var db = ctx.HttpContext.RequestServices.GetRequiredService<IAppDbContext>();
                        var stillActive = int.TryParse(ctx.Principal?.FindFirst("sub")?.Value, out var id)
                            && await db.Users.AnyAsync(u => u.Id == id && u.IsActive && (u.Bank == null || u.Bank.IsActive));
                        if (!stillActive) ctx.Fail("User is inactive.");
                    },
                };
            });

        services.AddHttpContextAccessor();
        services.AddScoped<ICurrentUser, CurrentUser>();

        // Secure by default: every endpoint needs a valid token unless marked [AllowAnonymous].
        services.AddAuthorizationBuilder()
            .SetFallbackPolicy(new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());

        return services;
    }
}
