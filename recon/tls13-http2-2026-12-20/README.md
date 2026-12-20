# Weekday TLS 1.3 and HTTP/2 verification

Date: 2026-12-20

Target: `https://weekday.azurewebsites.net/`

## Change applied

The Terraform configuration in `terraform/WebAppService1/main.tf` sets the
Windows Web App `site_config.minimum_tls_version` to `1.3` and
`site_config.http2_enabled` to `true`. Terraform apply was run with:

```sh
terraform apply -no-color -input=false -auto-approve
```

The apply used the reviewed configuration change from the preceding plan. The
post-apply Terraform verification command was:

```sh
terraform plan -no-color -input=false
```

Relevant output:

```text
No changes. Your infrastructure matches the configuration.
Terraform has compared your real infrastructure against your configuration
and found no differences, so no changes are needed.
```

## Live protocol checks

Commands run:

```sh
curl -sS -o /dev/null -w 'HTTP %{http_code}\nHTTP version %{http_version}\n' --http2 https://weekday.azurewebsites.net/
curl --http2 -sS -o /dev/null -w 'status=%{http_code} http_version=%{http_version}\n' https://weekday.azurewebsites.net/js/site.js
for path in / /Home/Index /Home/About /Home/Contact /Home/Privacy /Home/PwdHash /Home/Terits /Home/Pacman /Home/Starinvader /Home/GrandPrix /Data /Data/ShowData; do curl --http2 -sS -o /dev/null -w "$path status=%{http_code} http_version=%{http_version}\n" "https://weekday.azurewebsites.net$path"; done
for path in /js/site.js /js/terits.js /js/pacman.js /js/starinvader.js /js/grandprix.js /lib/jquery/dist/jquery.js /lib/bootstrap/dist/js/bootstrap.bundle.min.js /lib/bootstrap/dist/css/bootstrap.css /lib/jquery-validation/dist/jquery.validate.min.js /lib/jquery-validation-unobtrusive/jquery.validate.unobtrusive.min.js; do curl --http2 -sS -o /dev/null -w "$path status=%{http_code} http_version=%{http_version}\n" "https://weekday.azurewebsites.net$path"; done
openssl s_client -connect weekday.azurewebsites.net:443 -servername weekday.azurewebsites.net -tls1_3 -brief </dev/null 2>&1
```

Relevant outputs:

```text
HTTP 200
HTTP version 2
status=200 http_version=2
```

All app page routes checked:

```text
/ status=200 http_version=2
/Home/Index status=200 http_version=2
/Home/About status=200 http_version=2
/Home/Contact status=200 http_version=2
/Home/Privacy status=200 http_version=2
/Home/PwdHash status=200 http_version=2
/Home/Terits status=200 http_version=2
/Home/Pacman status=200 http_version=2
/Home/Starinvader status=200 http_version=2
/Home/GrandPrix status=200 http_version=2
/Data status=200 http_version=2
/Data/ShowData status=200 http_version=2
```

JavaScript and CSS asset checks:

```text
/js/site.js status=200 http_version=2
/js/terits.js status=200 http_version=2
/js/pacman.js status=200 http_version=2
/js/starinvader.js status=200 http_version=2
/js/grandprix.js status=200 http_version=2
/lib/jquery/dist/jquery.js status=200 http_version=2
/lib/bootstrap/dist/js/bootstrap.bundle.min.js status=200 http_version=2
/lib/bootstrap/dist/css/bootstrap.css status=200 http_version=2
/lib/jquery-validation/dist/jquery.validate.min.js status=200 http_version=2
/lib/jquery-validation-unobtrusive/jquery.validate.unobtrusive.min.js status=200 http_version=2
```

```text
CONNECTION ESTABLISHED
Protocol version: TLSv1.3
Ciphersuite: TLS_AES_256_GCM_SHA384
Peer certificate: C = US, ST = WA, L = Redmond, O = Microsoft Corporation, CN = *.azurewebsites.net
Verification: OK
DONE
```

## Conclusion

All listed app page routes and checked JavaScript/CSS asset URLs returned
HTTP 200 over negotiated HTTP/2. A separate TLS 1.3-only
handshake succeeded with cipher suite `TLS_AES_256_GCM_SHA384`; certificate
verification succeeded. Terraform's post-apply plan reported no drift.

These checks establish the protocol negotiated for this request and that a
TLS 1.3 handshake succeeds. They do not enumerate every protocol/cipher the
endpoint might accept.
