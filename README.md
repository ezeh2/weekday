# Overview
Weekday is a ASP.NET core Web Application, which is hosted here: https://weekday.azurewebsites.net
It has following features:
* Weekdays of a entered date is shown
* Generating a hash from a password+hostname. This allows to generate different hashed passwords for different websites from the same base password.

## Local build and tests

Use the .NET 10 SDK. Run these commands from the repository root.

```bash
dotnet build src/WeekDayWebApplication/WeekDayWebApplication.sln -c Release
dotnet test src/WeekDayWebApplication/WeekDayWebApplication.sln -c Release --no-build
dotnet run --project src/WeekDayWebApplication/WeekDayWebApplication --no-launch-profile --urls http://127.0.0.1:5080
```

The integration tests run the application in memory and require no Azure credentials.

## Azure deployment and Docker

Terraform manages the existing Azure resources in `WebAppService1`. The web
application is deployed separately as a ZIP archive using `deploy.sh`; Azure
does not run the app from a Docker image. Docker is available for local testing
with the `Dockerfile` and the commands below. `deploy-container.sh` is not part
of the current Azure deployment workflow.

The Docker image listens on port 80. To run it locally, use

```bash
docker build -t weekday:local .
docker run --rm -p 127.0.0.1:5080:80 weekday:local
```

# Demonstration of Security Features
Following response headers are used (please see GlobalActionFilter.cs):
* X-XSS-Protection
* X-Frame-Options
* X-Content-Type-Options
* Content-Security-Policy
* Strict-Transport-Security

## Static asset caching

An Azure check on 2026-12-20 found that the app's own CSS and JavaScript
references use ASP.NET Core's `asp-append-version` tag helper. When `site.js`
was changed and deployed, its URL changed, and the page referenced the new URL.
The temporary change was then reverted and redeployed.

The local jQuery, Bootstrap, and validation assets use stable, unversioned
URLs. Their responses included `ETag` and `Last-Modified` headers but no
`Cache-Control` header. A conditional request with the current ETag returned
304; a request with the old ETag after the test deployment returned 200 with
the changed asset. The `If-Modified-Since` result was inconsistent during the
test, so content-versioned URLs are the clearer update mechanism for these
assets too.


