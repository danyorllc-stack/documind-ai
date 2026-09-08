# Security

## Reporting

If you find a security issue in this public project, avoid publishing exploit details or credentials in a public issue. Use the contact channel listed on the project website.

## Secrets

- Never commit `.env`.
- Keep service-role, AI-provider, email, Turnstile, cron, and signing secrets server-side.
- Use `.env.example` only for variable names / safe placeholders.
- Rotate any credential that was ever committed to Git history.

## Public-repository warning

This repository demonstrates security controls but is not a security certification. Before a real deployment, review provider configuration, RLS policies, CORS/origin rules, rate limits, logging, backups, incident response, and dependency advisories.
