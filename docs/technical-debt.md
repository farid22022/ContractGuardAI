# Technical Debt Register

## v1.0.0 Accepted Debt

| Area | Debt | Reason | Follow-up |
| --- | --- | --- | --- |
| GitHub live auth | Mock mode is used for repeatable local E2E tests. | Reliable university demo without external credentials. | Add a live GitHub App staging environment. |
| AI evaluation | Dataset exists, but live model scores must be filled on target hardware. | Local Ollama performance varies by machine. | Run model matrix and record measured results. |
| Scanner | Dynamic endpoint/property access can be unknown. | Static analysis cannot safely resolve all runtime values. | Add optional runtime trace import or stronger client conventions. |
| Reports | JSON and Markdown exports are implemented; PDF is not. | Markdown is enough for final submission and version control. | Add PDF rendering later. |
| Frontend tests | Web tests are focused on auth forms. | API E2E covers the full workflow. | Add Playwright browser E2E for the demo script. |
| Deployment | Self-hosting guide exists; automatic hosted deployment is not included. | v1.0.0 avoids unsafe automatic production changes. | Add staging deployment automation later. |
