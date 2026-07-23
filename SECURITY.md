# Security Policy

## Reporting a vulnerability

Please **do not** open a public issue for security problems. Use GitHub's
[private vulnerability reporting](https://docs.github.com/en/code-security/security-advisories/guidance-on-reporting-and-writing-information-about-vulnerabilities/privately-reporting-a-security-vulnerability)
on this repository. You will get an acknowledgement within 72 hours.

## Scope notes

- The v0.1 API supports a single static API key (`API_KEY` env). Full multi-user
  auth with RBAC is on the roadmap — do not expose the API publicly without it.
- Feedback text is treated as untrusted input end-to-end and is never executed
  or used as LLM instructions.
- No secrets belong in the repository; all configuration flows through
  environment variables (see `.env.example`).
