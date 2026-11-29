# Contributing to EnglishMaterials

Thank you for your interest in contributing to **EnglishMaterials**! Whether you are fixing a bug, improving documentation, adding tests, or building new learning features, your help is welcome.

## Ways to Contribute

- **Report bugs** or **propose features** using our [Issue Templates](https://github.com/thanhdotien278/EnglishMaterials/issues/new/choose).
- **Join discussions** for questions, architecture ideas, or deployment feedback on [GitHub Discussions](https://github.com/thanhdotien278/EnglishMaterials/discussions).
- **Pick up starter tasks** labeled [`good first issue`](https://github.com/thanhdotien278/EnglishMaterials/labels/good%20first%20issue) or [`help wanted`](https://github.com/thanhdotien278/EnglishMaterials/labels/help%20wanted).

## Local Development Setup

1. Fork the repository and clone your fork:

   ```bash
   git clone https://github.com/<your-username>/EnglishMaterials.git
   cd EnglishMaterials
   npm install
   ```

2. Create a local environment file and start PostgreSQL 16 via Docker Compose:

   ```bash
   cp .env.example .env
   docker compose up -d
   npm run db:migrate
   npm run db:seed
   ```

3. Run the development server:

   ```bash
   npm run dev
   ```

## Pull Request Workflow

1. Create a focused branch from `main` (for example, `feat/demo-seed` or `fix/i18n-key-parity`).
2. Keep changes minimal, well-scoped, and aligned with existing TypeScript and Drizzle ORM patterns.
3. Follow [Conventional Commits](https://www.conventionalcommits.org/) for commit messages (`feat:`, `fix:`, `docs:`, `test:`, `chore:`).
4. Add or update automated Vitest tests for any new behavior or bug fix.
5. Run all verification checks locally before opening your PR:

   ```bash
   npx tsc --noEmit
   npx vitest run --reporter=verbose
   npm run build
   ```

6. Open a Pull Request targeting `main` and complete the PR template checklist.

## Security & Privacy Rules

- Never commit `.env` files, API keys, OAuth secrets, or real student/institutional data.
- Keep all authorization checks, RBAC enforcement, and secret handling strictly on the server.
- Do not add hardcoded passwords or client-side bypasses.
- Report security vulnerabilities privately as described in [SECURITY.md](SECURITY.md).

## Code of Conduct

All contributors are expected to follow our [Code of Conduct](CODE_OF_CONDUCT.md).
