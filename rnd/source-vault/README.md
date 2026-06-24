# Source Vault — the SignalScroll's library plan

Curated, **source-backed**, legally-clean knowledge for the SignalCode doctrine. This is the
*plan + index*; actual files are added only when legally clear. Layout:

```
source-vault/
  open-standards/    # mirror-able official PDFs + open standards
    nasa/  nist/  dod/  owasp/  google-sre/
    observability/{prometheus,grafana,opentelemetry}/  platform/istio/
  open-textbooks/    # CC / freely-readable books (OSTEP, SICP, AOSA, 12-factor, networks)
  paid-books/        # NOTES ONLY — metadata + TOC + doctrine notes + legal link + citation
  research/          # dossiers of surveys/benchmarks/method/security papers (verified IDs only)
```

## Legal handling (hard rule)
- **Open / official / public-domain** → may be downloaded/mirrored here.
- **Copyrighted books** → **NO PDFs.** One markdown note per title:
  `title, authors, publisher, date, isbn, official_page, legal_preview, toc_status,
  workspace_relevance, citation_recommended` + 10–20 doctrine notes + cross-links to open
  substitutes. Keeps the vault legal + shareable.

## Open-standards harvest (high-confidence, ingestible)
NASA Systems Engineering Handbook · NIST SP 800-218 (SSDF) · NIST SP 800-160 v1r1
(trustworthy secure systems) · NIST SP 800-53 r5 (controls) · DoD DevSecOps Fundamentals
v2.5 + Reference Design v1.0 + Playbook v2.0 · OWASP ASVS 5.0 + CI/CD Cheat Sheet + LLM
Prompt-Injection Prevention + Secure-Coding-with-AI + AI-Agent Security · Google SRE / SRE
Workbook / Building Secure & Reliable Systems · Prometheus + Grafana + OpenTelemetry + Istio
docs · OSTEP · SICP · Architecture of Open Source Applications · The Twelve-Factor App ·
Computer Networks: A Systems Approach.

## paid-books (notes-only) — first to write
vibe-coding · beyond-vibe-coding · ai-assisted-programming · designing-data-intensive-
applications-2e · ai-powered-developer · software-testing-with-generative-ai · learn-ai-
assisted-python-2e · generative-ai-for-software-development · coding-with-ai-for-dummies
(verify Wiley metadata first).

## research dossiers — index when VERIFIED
LLM-SE surveys · execution-grounded verification (CodeHalu, Self-Debug, AgentForge) ·
multi-agent coding (AgentMesh) · prompt engineering/governance · hallucination mitigation ·
AI in testing/QA · agent-security & prompt-injection · benchmark caveats (SWE-bench family).
**⚠ Verify each arXiv ID is real before adding** — the source packet contained several
future-dated/implausible IDs. Witness before canon.

## Status
Plan recorded; **nothing downloaded yet** (legal review + scope). When the pack wants a
specific open PDF mirrored, pull it deliberately into the right `open-standards/` subdir.
