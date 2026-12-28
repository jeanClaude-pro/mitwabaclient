# Client CI/CD

This repository is the React/Vite client. The Express/MongoDB API is a separate Git repository called `server` in the development workspace. Both production branches are `main`. Validate and deploy a backwards-compatible API change before a client release that depends on it.

## GitHub setup

1. Open **Settings → Environments → New environment** in the client repository and create `production`. Under deployment branches, select **Selected branches and tags** and add the `main` branch.
2. In that environment, add secret `NETLIFY_AUTH_TOKEN` and variables `NETLIFY_SITE_ID` (the project ID) and `NETLIFY_SITE_URL` (the canonical HTTPS origin, without a trailing slash). Use a Netlify token from an account with access to the project. Keep credentials out of Git and build variables.
3. Under **Settings → Rules → Rulesets**, target `main` and block force pushes and deletion. If you adopt a PR-only policy, require the observed GitHub Actions checks named **Client validation** and **Client security**. Requiring checks on every update can block direct pushes; choose that policy only if desired. No workflow path filters cause required PR checks to hang. Enable native secret scanning and push protection where your plan supports them. For eligible repositories, configure GitHub's dependency review and default CodeQL setup in repository settings.

Environment secrets and branch restrictions require an eligible GitHub plan. Repository secrets and variables with the workflow's explicit `main` guard can support plans without environment secrets, but do not provide the environment's separate access controls. Restrict who can change workflows and push to `main`.

## Netlify setup

1. Use the existing Netlify project. Its Git repository, if linked, is the client repository. Set base directory to the repository root, build command to `npm run build`, and publish directory to `dist`. Node 26 is selected by `.nvmrc` and `netlify.toml`.
2. Open **Project configuration → Developer settings → Continuous deployment → Build settings** and select **Stopped builds**. Keep publishing enabled so GitHub's direct uploads can publish. An existing deploy lock can prevent publication. See [Netlify's build controls](https://docs.netlify.com/build/configure-builds/stop-or-activate-builds/).
3. In `netlify.toml`, confirm that the proxy destination is `https://<render-host>/api/:splat` and the CSP `connect-src` contains that same HTTPS origin. Set Render's `CORS_ORIGINS` to the exact frontend origin. Remove any obsolete `VITE_API_URL` from your configuration. The production build uses relative `/api/v1` URLs and accepts no frontend deployment secret. For local development, `client/.env` can override `API_PROXY`.

## What runs

- Branch pushes, PRs targeting `main` or `develop`, and manual runs validate the project. Weekly runs audit dependencies only. Validation installs from the lockfile, lints, type-checks, runs Vitest, builds the PWA, verifies required files, and packages the output. The ZIP contains compiled assets, a commit marker, and deploy rules derived from the same `netlify.toml`; artifacts expire after seven days.
- The separate security job rejects tracked private environment files and checks for common credential patterns. It audits production and the full dependency tree. High and critical findings block deployment. Dependabot proposes weekly npm and Actions updates, grouping minor and patch releases. Review the PR and CI results before merging.
- A successful push or manual run on `main` queues the production job. The job checks the current branch tip, uploads the exact validated ZIP using the [Netlify Deploy API](https://docs.netlify.com/api-and-cli-guides/api-guides/get-started-with-api/), polls its status, then verifies the published commit, CSP, manifest and proxied `/api/v1/settings/public`. The public checks are read-only.

Full-tree audit findings at implementation time were moderate and confined to `vite-plugin-pwa → workbox-build → glob/minimatch`. See [glob traversal after cancellation](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4), [minimatch globparts amplification](https://github.com/advisories/GHSA-g3hv-75wg-m249) and [minimatch escaping](https://github.com/advisories/GHSA-c859-jr93-m5j4). The build matches project-defined asset globs in an isolated job with no deploy credentials. Upgrade through a compatible Workbox/PWA release and rerun the build and PWA tests. The npm force-fix recommendation downgrades the PWA plugin across a major version. The normal high-severity gate remains active.

## Local validation and first release

```sh
npm ci
npm run lint
npm run typecheck
npm test
npm audit --omit=dev --audit-level=high
npm audit --audit-level=high
npm run build
python3 scripts/package-site.py "$(git rev-parse HEAD)" /tmp/mitwaba-client.zip
```

On Windows PowerShell, use `npm.cmd` if script execution blocks `npm.ps1`, and use `python` plus an absolute temporary ZIP path. The ZIP script requires Python 3.11 or later.

Check a feature-branch run first. After the Render API is ready and provider settings are in place, run **Client CI/CD → Run workflow → main** or push a new `main` commit. Check the validation and security jobs, the artifact and Netlify deploy ID, and open `/release.json` and `/api/v1/settings/public` on the production site. Compare the release JSON with the Actions commit SHA.

For a failure, inspect the named Actions step and the deploy ID in Netlify. Rerun failed jobs while the artifact is retained. If it expired, run a fresh workflow on the current `main`; deployment skips stale commits. For rollback, use Netlify's Deploys list to publish a previously verified deploy and confirm that its API contract still works with the live server. Restore or revert the corresponding Git change before the next normal deployment.
