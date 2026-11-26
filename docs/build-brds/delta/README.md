# Delta HLD/LLD pack

Delta architecture and low-level design for the four build BRDs, based on a line-item review of the current code.

| Document | Markdown | Word |
|---|---|---|
| 00 Delta Index — method, status summary, sequence | [`00_Delta_Index_v1.0.md`](00_Delta_Index_v1.0.md) | [`00_Delta_Index_v1.0.docx`](00_Delta_Index_v1.0.docx) |
| 01 Dashboard Delta HLD | [`01_Dashboard_Delta_HLD_v1.0.md`](01_Dashboard_Delta_HLD_v1.0.md) | [`01_Dashboard_Delta_HLD_v1.0.docx`](01_Dashboard_Delta_HLD_v1.0.docx) |
| 01 Dashboard Delta LLD | [`01_Dashboard_Delta_LLD_v1.0.md`](01_Dashboard_Delta_LLD_v1.0.md) | [`01_Dashboard_Delta_LLD_v1.0.docx`](01_Dashboard_Delta_LLD_v1.0.docx) |
| 02 Backend Delta HLD | [`02_Backend_Delta_HLD_v1.0.md`](02_Backend_Delta_HLD_v1.0.md) | [`02_Backend_Delta_HLD_v1.0.docx`](02_Backend_Delta_HLD_v1.0.docx) |
| 02 Backend Delta LLD | [`02_Backend_Delta_LLD_v1.0.md`](02_Backend_Delta_LLD_v1.0.md) | [`02_Backend_Delta_LLD_v1.0.docx`](02_Backend_Delta_LLD_v1.0.docx) |
| 03 Android Delta HLD | [`03_Android_Delta_HLD_v1.0.md`](03_Android_Delta_HLD_v1.0.md) | [`03_Android_Delta_HLD_v1.0.docx`](03_Android_Delta_HLD_v1.0.docx) |
| 03 Android Delta LLD | [`03_Android_Delta_LLD_v1.0.md`](03_Android_Delta_LLD_v1.0.md) | [`03_Android_Delta_LLD_v1.0.docx`](03_Android_Delta_LLD_v1.0.docx) |
| 04 Website Delta HLD | [`04_Website_Delta_HLD_v1.0.md`](04_Website_Delta_HLD_v1.0.md) | [`04_Website_Delta_HLD_v1.0.docx`](04_Website_Delta_HLD_v1.0.docx) |
| 04 Website Delta LLD | [`04_Website_Delta_LLD_v1.0.md`](04_Website_Delta_LLD_v1.0.md) | [`04_Website_Delta_LLD_v1.0.docx`](04_Website_Delta_LLD_v1.0.docx) |
| 05 Production Architecture Addendum — microservices, clean architecture, modularity | [`05_Production_Architecture_Addendum_v1.0.md`](05_Production_Architecture_Addendum_v1.0.md) | [`05_Production_Architecture_Addendum_v1.0.docx`](05_Production_Architecture_Addendum_v1.0.docx) |
| 06 Production Readiness Control Book — decisions, threat model, SLOs, gates | [`06_Production_Readiness_Control_Book_v1.0.md`](06_Production_Readiness_Control_Book_v1.0.md) | [`06_Production_Readiness_Control_Book_v1.0.docx`](06_Production_Readiness_Control_Book_v1.0.docx) |

## Review result

| Surface | Line items | Implemented | Partial | Wrong | Missing | Decision |
|---|---:|---:|---:|---:|---:|---:|
| Dashboard | 30 | 8 | 10 | 2 | 9 | 1 |
| Backend | 75 | 16 | 25 | 7 | 25 | 2 |
| Android | 30 | 4 | 17 | 2 | 7 | 0 |
| Website | 14 | 0 | 0 | 0 | 13 | 1 |
| **Total** | **149** | **28** | **52** | **11** | **54** | **4** |

**No-delta rule:** implemented items are retained. Only Partial/Wrong/Missing items are designed; implemented items need regression tests and contract checks, not redesign.

## Sequence

1. Backend contracts and services.
2. Dashboard approvals/master data.
3. Android field execution.
4. Website/Catalogue (R3).

The detailed line-item registers are in the four LLDs. The delta HLDs describe the architecture change; the delta LLDs describe the file/API/schema/UI change.

Source baseline: BRD v2.2 and build BRDs 00–04 in `docs/build-brds/`. The production architecture addendum is normative for microservice, clean-architecture and modular design standards.
