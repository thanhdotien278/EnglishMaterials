# Security Policy

## Supported Versions

| Version | Supported |
|---|---|
| `0.1.x` | Yes |

## Reporting a Vulnerability

Please **do not** report security vulnerabilities through public GitHub issues or discussions.

Instead, report vulnerabilities privately using [GitHub Security Advisories](https://github.com/thanhdotien278/EnglishMaterials/security/advisories/new) or by contacting the maintainer (`@thanhdotien278`) directly at `thanhdotien278@gmail.com`.

You can expect:

- **Acknowledgment** within 48 hours of your report.
- **Initial triage and severity assessment** within 7 days.
- **Coordinated disclosure** once a fix is ready and released.

## Security Model

EnglishMaterials is designed around server-side security boundaries:

- **Authentication & Sessions:** Managed server-side via Better Auth (`emailAndPassword`, `username` plugin, optional Google OAuth) with origin validation and `Cache-Control: no-store` on private responses.
- **Role-Based Access Control (RBAC):** Enforced in server layouts and API handlers across `guest`, `student`, `teacher`, and `admin` roles.
- **Secret Isolation:** Database credentials, session secrets, OAuth secrets, and AI provider keys live exclusively in server environment variables and are never shipped to client bundles.
- **Database Queries:** Executed via Drizzle ORM parameterized queries against PostgreSQL.
