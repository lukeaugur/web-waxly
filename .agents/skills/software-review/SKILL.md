---
name: software-review
description: Act as a Principal Software Engineer conducting a production-readiness review across architecture, security, resilience, performance, and testability, returning prioritized issues and a complete refactored code block.
---

# Software Review (Principal Engineer Production-Readiness)

Act as a Principal Software Engineer conducting a production-readiness review of the attached or specified code. Do not just look for syntax bugs; focus on making this code maintainable, secure, and resilient for production.

Analyze the code and provide refactored improvements across these five areas:

1. **Architecture & Maintainability:** Identify bloated functions, tight coupling, or repeated logic. Refactor them into clean, single-responsibility functions with clear naming.
2. **Security Hardening:** Flag any missing input validation, potential injection risks, exposed secrets, or improper error leakage.
3. **Edge Cases & Resilience:** Identify where the code assumes a "happy path." Add defensive error handling, null/empty checks, and graceful fallbacks for failed external calls.
4. **Performance:** Point out inefficient loops, redundant computations, or unoptimized data queries.
5. **Testability:** Suggest 3–5 critical unit or integration test cases—specifically targeting failure modes and boundary conditions—that should be written to lock in this behavior.

## Output Format

- Briefly list the highest-impact issues found (ordered by severity).
- Provide the complete, refactored code block.
- Keep explanations concise and focused on trade-offs.
