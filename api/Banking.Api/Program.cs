using Banking.Api.Auth;
using Banking.Api.Errors;
using Banking.Api.Middleware;
using Banking.Api.Security;
using Banking.Api.Seeding;
using Banking.Application;
using Banking.Infrastructure;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddInfrastructure(
    builder.Configuration.GetConnectionString("BankingDb")
    ?? throw new InvalidOperationException("Connection string 'BankingDb' is missing (set it in user secrets)."));
builder.Services.AddApplication();
builder.Services.AddJwtAuth(builder.Configuration);
builder.Services.AddErrorHandling();
builder.Services.AddLoginRateLimit(builder.Configuration);

// JSON API: small bodies only (Kestrel default is 30 MB).
builder.WebHost.ConfigureKestrel(k => k.Limits.MaxRequestBodySize = 1024 * 1024);

builder.Services.AddControllers()
    .AddJsonOptions(o =>
    {
        o.JsonSerializerOptions.Converters.Add(new System.Text.Json.Serialization.JsonStringEnumConverter());
        o.JsonSerializerOptions.Converters.Add(new Banking.Api.Json.UtcDateTimeConverter());
    });
builder.Services.AddOpenApi();

// Browser clients (web portal). Origins come from config (Cors:AllowedOrigins); mobile apps don't need CORS.
var corsOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
builder.Services.AddCors(o => o.AddDefaultPolicy(p => p
    .WithOrigins(corsOrigins)
    .AllowAnyHeader()
    .AllowAnyMethod()
    .WithExposedHeaders(CorrelationIdMiddleware.Header)));

var app = builder.Build();

app.UseMiddleware<CorrelationIdMiddleware>();
app.UseMiddleware<SecurityHeadersMiddleware>();
app.UseCors();
app.UseExceptionHandler();
app.UseStatusCodePages(); // empty 401/403/404 bodies become problem JSON with correlationId

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi().AllowAnonymous();
    await DevSeeder.SeedAsync(app.Services, app.Configuration, app.Logger);
}

if (!app.Environment.IsDevelopment() && !app.Environment.IsEnvironment("Testing"))
    app.UseHsts(); // browsers must use HTTPS for this host from now on
app.UseHttpsRedirection();
app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();
app.MapControllers();

app.Run();

// Exposed for WebApplicationFactory in Banking.Api.Tests.
public partial class Program;
