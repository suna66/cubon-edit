# Design principles
- Specifications define required behavior; design defines how it will be implemented. Do not silently change requirements.
- Inspect existing code when relevant. If code and design disagree, report both with evidence and ask the user which should be authoritative.
- Avoid unnecessary abstractions and excessive document splitting. Prioritize contracts, responsibilities, boundaries, and failure behavior.
- Create ADRs only for consequential technology or architecture decisions, including alternatives, rationale, tradeoffs, and design IDs.
- Do not expand into dedicated CI/CD, monitoring, deployment, or security design unless explicitly requested.
