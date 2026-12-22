# Secure Portfolio on AWS

My personal portfolio site (cloud engineering and cybersecurity), deployed on AWS entirely as code.

**Live:** https://gianlucadecristofaro.com

> I designed this site and directed every decision: what it says, how it looks, the AWS architecture and
> the security choices. I used [Claude Code](https://claude.com/claude-code) as an assistant to write and
> deploy the code, and reviewed the changes.

## Architecture

```
visitor --HTTPS--> CloudFront --(Origin Access Control)--> private S3 bucket
GitHub Actions --(OIDC, short-lived credentials)--> deploy role --> S3 upload + cache clear
```

- **Private bucket.** All public access is blocked; only this CloudFront distribution can read it (Origin
  Access Control), and any non-HTTPS request is denied. Files are encrypted at rest and versioned.
- **Security headers** on every response, set by CloudFront: a strict Content Security Policy (no inline
  scripts or styles, no outside sources), HSTS, `X-Frame-Options: DENY`, `nosniff`, a referrer policy and
  a permissions policy. That is why the pages have no inline `<script>` or `<style>`.
- **No stored AWS keys.** GitHub Actions gets temporary credentials through OIDC. The deploy role trusts
  only one repository's `main` branch (matched by its immutable owner and repo IDs) and can only write to
  this bucket and clear this distribution's cache.
- **Infrastructure as code.** Everything above is one CloudFormation template: [`infra/site.yaml`](infra/site.yaml).
- **Custom domain.** `gianlucadecristofaro.com` uses a free, auto-renewing AWS Certificate Manager certificate
  ([`infra/certificate.yaml`](infra/certificate.yaml), us-east-1, TLS 1.2+). The domain is registered at Cloudflare, whose DNS
  points it at CloudFront (DNS only, not proxied).
- **Access logs.** CloudFront request logs (standard logging v2) go to a private, encrypted S3 bucket
  ([`infra/logging.yaml`](infra/logging.yaml), us-east-1). Only needed fields are kept (no cookies), logs
  are filed by date, and S3 deletes them after 90 days because they contain visitor IPs. An Athena table
  (partition projection, no crawler) and saved queries show top pages and scanner probes for pennies.
- **Firewall: evaluated, not deployed.** [`infra/waf.yaml`](infra/waf.yaml) is an AWS WAF web ACL (per-IP rate
  limit, scanner-probe block) that was deployed and tested, then removed: a read-only static site has
  nothing for it to protect, CloudFront's free tier and Shield Standard already cover floods, and it
  would cost more per month than the rest of the site.

A second copy runs on Azure Static Web Apps ([`infra/azure/site.bicep`](infra/azure/site.bicep)) with the same
headers from [`staticwebapp.config.json`](staticwebapp.config.json), deployed the same way through a managed
identity with OIDC. It was the interim host while the AWS account was being verified.

## Files

| File | What it is |
|---|---|
| `index.html` | All page content |
| `styles.css` | Layout, colors, light/dark themes |
| `main.js` | Email link, theme toggle, footer year, image viewer |
| `theme.js` | Applies the saved light/dark theme before the page paints |
| `game/` | Sir Alden's Quest, a canvas platformer |
| `scripts/stage-site.sh` | Copies only the public files into `_site/` for publishing |
| `infra/site.yaml` | AWS: S3, CloudFront, security headers, OIDC deploy role (CloudFormation) |
| `infra/certificate.yaml` | AWS: TLS certificate for the custom domain (CloudFormation, us-east-1) |
| `infra/logging.yaml` | AWS: CloudFront access logs to a private S3 bucket, plus an Athena table (CloudFormation, us-east-1) |
| `infra/waf.yaml` | AWS: WAF web ACL, evaluated and not deployed (CloudFormation, us-east-1) |
| `infra/azure/site.bicep` | Azure: Static Web App and OIDC deploy identity (Bicep) |
| `.github/workflows/` | Deploy on every push to `main` (AWS and Azure) |

## Run locally

```bash
python3 -m http.server 8080
```

Then open http://localhost:8080.

## About this repository

This is a public copy of the site's source, kept in sync with my private working repository, which is
where deployments run from. The workflows here are disabled. A few photos from the "Security Camera
System Deployment" project are left out of this copy; they are on the live site.
