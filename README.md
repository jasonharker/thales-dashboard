# thales-dashboard

The public dashboard for THALES, a homelab private cloud: infrastructure, Kubernetes and topology pages, and a guestbook. Astro, server-rendered on Node, with MariaDB behind the guestbook.

## Run

```sh
npm ci
npm run dev                 # http://localhost:4321
npm run build && npm run smoke
```

| Variable | Default | |
|---|---|---|
| `DB_HOST` | `mariadb` | Guestbook database |
| `DB_NAME` | `lemp_db` | |
| `DB_USER` | `lemp_user` | |
| `DB_PASS` | | |
| `TURNSTILE_SITEKEY` | | Cloudflare Turnstile; the widget is omitted when empty |
| `TURNSTILE_SECRET` | | Verification is skipped when empty |

Without a database the pages still render, and the guestbook shows no messages.

## CI

`Jenkinsfile`: leak scan over the full history (`.gitleaks.toml`), `astro check`, build, smoke test, then a Kaniko image build gated by Trivy. On `main` the image is pushed and the deployment manifest in the GitOps repo is bumped, so a merge to `main` deploys.
