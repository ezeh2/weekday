using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace WeekDayWebApplication.Tests;

public class WebApplicationTests : IClassFixture<WebApplicationFactory<Program>>, IDisposable
{
    private readonly HttpClient client;

    public WebApplicationTests(WebApplicationFactory<Program> factory)
    {
        client = factory.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost"),
            AllowAutoRedirect = false
        });
    }

    [Theory]
    [InlineData("/", "Enter a date")]
    [InlineData("/Home/Privacy", "Privacy Policy")]
    [InlineData("/Home/About", "Your application description page.")]
    [InlineData("/Home/Contact", "Your contact page.")]
    [InlineData("/Home/PwdHash", "theSitePassword")]
    [InlineData("/Home/Terits", "Start game")]
    [InlineData("/Home/Pacman", "Firefly")]
    [InlineData("/Home/Starinvader", "Orbit")]
    [InlineData("/Home/GrandPrix", "Choose a circuit")]
    [InlineData("/Data", "Send Data")]
    [InlineData("/Data/ShowData", "Open Data.txt")]
    public async Task PagesRender(string path, string expected)
    {
        using var response = await client.GetAsync(path, TestContext.Current.CancellationToken);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("text/html", response.Content.Headers.ContentType?.MediaType);
        Assert.Contains(expected, await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken));
    }

    [Theory]
    [InlineData("2024", "2", "29", "Thursday")]
    [InlineData("2000", "1", "1", "Saturday")]
    [InlineData("", "1", "1", "invalid")]
    public async Task CalculatorBindsAndRendersForm(string year, string month, string day, string expected)
    {
        using var form = new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["year"] = year, ["month"] = month, ["day"] = day
        });
        using var response = await client.PostAsync("/Home/Calculate", form, TestContext.Current.CancellationToken);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Contains(expected, await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken));
    }

    [Theory]
    [InlineData("/api/RandomData", 10)]
    [InlineData("/api/RandomData/3", 3)]
    public async Task RandomDataReturnsJsonArray(string path, int count)
    {
        var items = await client.GetFromJsonAsync<JsonElement[]>(path, TestContext.Current.CancellationToken);
        Assert.NotNull(items);
        Assert.Equal(count, items.Length);
        Assert.Equal("item0", items[0].GetProperty("field3").GetString());
    }

    [Theory]
    [InlineData("/Data", "/js/SaveData.js")]
    [InlineData("/Home/PwdHash", "/js/pwdhash.js")]
    [InlineData("/Home/Terits", "/js/terits.js")]
    [InlineData("/Home/Pacman", "/js/pacman.js")]
    [InlineData("/Home/Starinvader", "/js/starinvader.js")]
    [InlineData("/Home/GrandPrix", "/js/grandprix.js")]
    public async Task PageScriptsLoadAfterBundledJQuery(string path, string script)
    {
        var html = await client.GetStringAsync(path, TestContext.Current.CancellationToken);
        var jquery = html.IndexOf("/lib/jquery/dist/jquery.js", StringComparison.Ordinal);
        Assert.True(jquery >= 0);
        Assert.True(html.IndexOf(script, StringComparison.Ordinal) > jquery);
        Assert.DoesNotContain("ajax.aspnetcdn.com", html);
    }

    [Fact]
    public async Task StylesheetIsServed()
    {
        using var response = await client.GetAsync("/css/site.css", TestContext.Current.CancellationToken);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("text/css", response.Content.Headers.ContentType?.MediaType);
    }

    public void Dispose() => client.Dispose();
}
