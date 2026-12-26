# Data contract and evidence notes

## Source evidence

| Material reviewed locally | What it supports |
| --- | --- |
| Original PRD | Phase-one UI skeleton, mock-first scope and planned reporting fields. Excluding live auth, map and backend applied to that initial phase. |
| Mini Program source | Native map and location, application API integration, optional Storage upload, client-side reporting and map or overview logic. |
| Original database draft | Proposed `campus_locations`, `smoke_reports` and `smoke_hotspots` tables. It contains placeholder coordinates and sample INSERT values. Production schema, policies, triggers and migrations require separate verification. |
| University midterm check-in and expanded midterm report | Research context, recorded student leadership, exploratory questionnaire summary, preliminary historical location classification and a proposal for repeated field observations. The materials record 27 valid responses; the full submission total and raw responses remain unverified. |
| Survey and Mini Program evidence packet | Evidence of the questionnaire instrument, historical aggregate notes and a supplied runtime image of the original map. The historical image includes incident map context and was withheld. Its count cannot be equated to unique incidents or combined with earlier figures. |

## Client integration contract

- Application API: `POST /auth/wechat-login` exchanges a WeChat code for a token. `POST /smoke/reports` and `GET /smoke/my-reports` use that token. `GET /smoke/heatmap` supplies map/detail data and accepts an optional `days` parameter. The server implementation, authentication rules and window enforcement are outside this checkout.
- Supabase: client REST access references `campus_locations`, `smoke_reports` and `smoke_hotspots`. The overview requests up to 300 report rows and ranks them by location key or by key and specific place. Historical naming and grouping may affect rankings.
- Storage: the original upload path writes to the `smoke-report-images` bucket and constructs a public-style object URL. Actual object visibility and access policies were unverified. Isolated integration testing requires a reviewed policy, synthetic attachments and a separate test project.
- Rendering: the public-facing templates leave out identity fields. Free text and report geography may still reveal identifying details. Data read through the client API may be more detailed than the rendered view.

## Contribution and asset attribution

- **Mini Program development.** The author confirms that they were solely responsible for developing the Mini Program. The midterm check-in identifies them as the student lead. AI-assisted development supported the implementation. The available records do not attribute each AI-assisted edit.
- **Team research.** The Innovation and Entrepreneurship Training Programme research, including the exploratory questionnaire, fieldwork planning and midterm analysis, is credited to the team. This portfolio reproduces no individual responses.
- **Third-party components.** The WeChat platform and native map component are Tencent technologies. Existing copyright and permission notices in the checked-in WeChat type declarations are retained. No Tencent basemap, simulator capture, developer account interface or native UI screenshot is included in the illustrated results.
- **Portfolio illustrations.** The four 64 × 64 marker PNGs were created for this candidate by drawing simple circles and rings on a transparent field. The documentation figure uses those marker classes and the bundled synthetic fixture. It uses no copied artwork, map tiles or platform screenshots.

The raw questionnaire, internal documents, contact QR code, original incident screenshot, real credentials and production environment identifiers are outside the portfolio.
