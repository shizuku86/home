# Monitoring and error investigation

Production is monitored in two complementary places.

## Availability

The `Production monitor` GitHub Actions workflow checks every two hours that:

- the web application responds;
- the API health endpoint returns the expected JSON;
- `sizuku86.com` returns the expected permanent redirect.

It can also be run manually from **Actions > Production monitor > Run workflow**.
The workflow stays silent when healthy. A failed run is the availability alert and
includes the failed check in its logs.

## Worker errors and logs

Workers Logs is enabled at 100% sampling for the API, web application, and redirect
Worker. In Cloudflare, open **Workers & Pages**, select the Worker, then open
**Observability**. The API emits uncaught failures as structured JSON with the
request method, path, and Cloudflare Ray ID. Logs are retained according to the
Cloudflare plan.

Do not write passwords, session cookies, passkeys, API tokens, or request bodies to
logs.
