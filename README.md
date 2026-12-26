# Campus Smoking Hotspot Mapping: A Participatory Spatial Reporting System

> **Synthetic portfolio demo.** All displayed report events, example locations and counts are invented. The map is centred on the real Xianlin campus. Report counts do not measure smoking intensity, incidence or exposure. The demo does not request device location, log in, or send reports.

## Project Overview

This undergraduate Innovation and Entrepreneurship Training Programme team project explores smoking-related reports in public spaces at the Xianlin campus of Nanjing University of Finance and Economics. I developed the native WeChat Mini Program for the team project to collect place-based reports, compare time windows and inform follow-up observation. This portfolio includes the client source, research documentation and a demonstration with synthetic data.

## Research Background and Motivation

Second-hand smoke exposure can vary across building entrances, pedestrian routes and semi-enclosed spaces. A questionnaire captures what respondents recall about exposure and campus rules. Map-based reporting adds a way to capture where and when a specific issue was observed. Together these sources can help prioritise fieldwork and inform campus environmental management.

The midterm materials record **27 valid questionnaires** from a small, non-probability sample. Teaching-building entrances (14 of 27) and campus roads (13 of 27) were frequently selected on a multiple-response item about exposure settings. These counts come from a saved aggregate summary. The original respondent-level export and total number of submissions remain unverified.

## Research Questions

1. Do reported smoking-related issues recur at particular campus locations or types of public space?
2. How can a participatory map collect useful coordinates, place descriptions and time information with a short reporting flow?
3. How do mapped counts and the order of frequently reported locations change across 7-day, 30-day and all-available windows?
4. How can building-level counts guide site checks while accounting for positioning error, duplicate reports, reporting bias and privacy?

## Data Collection and Reporting

The report form accepts a named map selection or current location. Current location uses the WeChat GCJ-02 option and requires a more specific place description. The form records an occurrence date, optional approximate time period, issue category, indoor or semi-enclosed status, notes and an optional photo. Categories cover observed smoking, strong smoke odour, cigarette butts and other issues. These categories have different relationships to observed smoking behaviour.

The original submission path exchanges a WeChat login code for an application token. It compresses a selected image and attempts a separate Supabase Storage upload before posting the report. The form can continue without the photo if the upload fails. The portfolio demo previews the form and uses synthetic history without accepting submissions.

## Spatial Data Model

| Entity | Client-observed fields and role |
| --- | --- |
| Campus location | Location key, place and building labels, area type, latitude and longitude |
| Report | Location key, coordinates and optional picked point, occurrence date, approximate time period, issue type, enclosure flag, description, optional photo reference, status and creation time |
| Hotspot summary | Group key, display title, representative point, report counts and most recent report date |

The home screen reads the Supabase hotspot summary. The main map builds its own summaries from rows returned by the application API. The fields above reflect the client contract. The original SQL file is a table and seed draft. [See the data contract and evidence notes.](docs/evidence.md)

## Methodology and Spatial Visualisation

1. **Choose a window.** The map and detail pages send `days=7`, `days=30`, or omit the parameter to request all available rows. The client excludes `hidden` and `removed` rows and computes recency counters within the returned data. A detail opened from the 7-day view can therefore show a subset count under its 30-day label. Overview uses its own `reported_at` lower bound and retrieves up to 300 rows.
2. **Group and locate reports.** The map uses a normalised display place label where available, then a location key, then coordinates rounded to five decimal places, with a record identifier as a final fallback. The latest suitable report supplies the point. Groups without usable coordinates remain in the list.
3. **Assign count classes.** Green indicates fewer than 10 reports, yellow 10–19, orange 20–29 and red 30 or more. These are graduated colour point symbols derived from report counts. No kernel density surface or statistical hotspot test is computed.
4. **Rank locations.** The overview groups eligible building entries by location key and counts specific-place entries separately. This is a table-based grouping of the rows returned by Supabase. It uses no building polygons or point-in-polygon join.

~~~mermaid
flowchart LR
  R["Spatial reporting"] --> S["Backend data storage"]
  S --> T["Temporal filtering"]
  T --> M["Graduated colour point mapping"]
  T --> B["Building and specific-place counts"]
  M --> I["Sites to consider for campus follow-up"]
  B --> I
~~~

## System Architecture

The WeChat Mini Program uses TypeScript for page and service logic, WXML for templates, Sass for styling and the native `<map>` component for the basemap and markers. It uses `wx.request` for both network paths below.

~~~mermaid
flowchart LR
  P["Native WeChat Mini Program"]
  P --> W["WeChat map, location and photo APIs"]
  P --> A["Application REST API"]
  A --- H["WeChat code exchange, report submission, map rows and personal history"]
  P --> R["Supabase REST"]
  R --- O["Campus locations, hotspot summaries and monitoring overview"]
  P --> S["Supabase Storage"]
  S --- F["Optional report images"]
~~~

The application server and production database policies are outside this checkout. The default demo uses local fixtures in place of backend requests.

## Implemented Features

| Feature | Evidence |
| --- | --- |
| Xianlin campus map and three window controls | Native map configuration, API range selection and point rendering |
| Event location reporting | Native current-location and map-picker handlers, form and submission validation |
| Optional photo | Image selection, compression and Supabase Storage upload code |
| Hotspot details | Group counts, latest date, specific-place counts and report summaries |
| Identity-free public-facing views | Map and detail templates omit reporter account fields. Detailed geography and text can still identify someone |
| Building ranking and monitoring summary | Counts produced by the overview client from queried records |
| Personal reporting history | Token-authenticated endpoint and history view; synthetic entries in demo mode |

## Results and Demonstration

The midterm deliverables comprise an exploratory questionnaire summary, a map-reporting prototype, preliminary classification of historical report locations and a proposed observation protocol. Historical hotspot totals have unresolved differences in coverage and counting rules. Those figures were excluded from the demo and are unsuitable as estimates of campus incidence or policy effectiveness.

![Four synthetic points and their 7-day, 30-day and all-available report counts](docs/images/synthetic-report-windows.png)

The figure plots the bundled demo fixture on a blank, schematic field and uses the same four report-count classes as the all-available map. It contains no basemap or simulator interface. In the Mini Program, select a time window, open a point for detail, or use the report form to fill a preset example location. See the [verification log](docs/verification.md) for the archived simulator checks.

## Installation and Usage

1. Import this directory in **WeChat DevTools** as a Mini Program project. The checked-in project configuration uses `touristappid` and enables TypeScript and Sass. Use the DevTools test or guest option when available.
2. Compile and open **热力地图** (Hotspot Map), **上报** (Report) or **我的** (My Reports). From the home page, open the monitoring overview to inspect the building ranking.
3. Keep `DEMO_MODE` enabled for portfolio review. The form fills a preset synthetic location and does not call `wx.chooseLocation`, `wx.getLocation`, or the photo picker. It does not request location permission or send reports. The native map component may still fetch platform basemap tiles, so the basemap appearance depends on the simulator, account and network.

For a separate integration build, the original native location entry points are user-initiated. Map selection opens WeChat's location picker. Current location requests device coordinates through WeChat in GCJ-02. Review the [WeChat privacy guidance](https://developers.weixin.qq.com/miniprogram/dev/framework/user-privacy/miniprogram-intro.html) and disclose the purpose before requesting permission. The [configuration template](miniprogram/config/backend.ts) uses placeholders. Integration work requires a separate test deployment and synthetic data.

## Personal Contribution and AI-assisted Development

I served as the student project lead, as recorded in the midterm check-in, and was solely responsible for developing the Mini Program. I used AI-assisted tools during implementation. The undergraduate research project was collaborative, including the exploratory questionnaire work, fieldwork planning and midterm analysis. The authorship statement applies to the Mini Program development and leaves the research outputs credited to the team. The [evidence notes](docs/evidence.md) identify third-party components and explain the basis of these attributions.

## Limitations and Future Research

- **Coverage and reporting bias.** The opt-in survey and reporting channel offer exploratory evidence. Footfall, observation effort and willingness to report can all influence counts. A stratified programme of repeat observations could supply denominators and help separate reporting activity from exposure.
- **Spatial and temporal accuracy.** Indoor positioning, coordinate reference mismatches and inconsistent place labels can split or merge groups. Future work could validate the coordinate reference system, link locations to stable building identifiers and test alternative spatial and temporal deduplication tolerances.
- **Privacy.** Precise coordinates, photos, free text and time information can reveal identities even when names are omitted. Future release policies could use building-level aggregation, minimum-count suppression and separate access controls for identifiable records.
- **Spatial analysis.** With sufficient validated data, future work could compare matched time windows, evaluate rates per unit of observation effort, test sensitivity to map scale and explore density estimation or formal spatial clustering. Those analyses and any on-site evaluation of management interventions remain future work.
