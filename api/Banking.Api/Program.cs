using Banking.Api.Auth;
using Banking.Api.Errors;
using Banking.Api.Middleware;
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

builder.Services.AddControllers()
    .AddJsonOptions(o => o.JsonSerializerOptions.Converters.Add(new System.Text.Json.Serialization.JsonStringEnumConverter()));
builder.Services.AddOpenApi();

var app = builder.Build();

app.UseMiddleware<CorrelationIdMiddleware>();
app.UseExceptionHandler();
app.UseStatusCodePages(); // empty 401/403/404 bodies become problem JSON with correlationId

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi().AllowAnonymous();
    await DevSeeder.SeedAsync(app.Services, app.Configuration, app.Logger);
}

app.UseHttpsRedirection();
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();

app.Run();
