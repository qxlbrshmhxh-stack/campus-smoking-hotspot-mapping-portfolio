# Simulator verification and demonstration

## Archived verification of the previous demonstration

- TypeScript 5.9.3 passed the no-emit check. The bundled declaration files are excluded from library-internal checking.
- An isolated JavaScript harness ran the compiled page logic for three map windows, all four colour classes, marker navigation, detail counts, building ranking, home view, mocked location controls, the demo submission guard and personal history. The harness intercepted business network and login calls and observed zero attempts.
- WeChat DevTools Stable 2.01.2510290 opened and compiled the release in guest mode. On-screen checks covered all three map windows, marker-to-detail navigation, the reporting form and the 7-day and all-available building rankings.
- Graduated markers rendered on the map after changing the window. Tencent street and building tiles did not load in this simulator session. Physical-device basemap and geolocation, live login, database persistence, actual image upload and backend access policies remain unverified.
- These observations describe the archived simulator version. The current documentation figure is generated from the fixture and excludes the archived captures.

## Reproduce the demo

The default configuration loads local, synthetic report data. The WeChat native map component may load a platform basemap. Use **填入示例地点** to preview the report form with a fixed example location. In the checked-in demo configuration, location and photo handlers return before calling the corresponding native APIs, and the submission guard runs before authentication or upload.

| Area | Steps in WeChat DevTools | Expected demonstration |
| --- | --- | --- |
| Map and time windows | Open 热力地图. Toggle 最近7天, 最近30天 and 全部. | Marker counts and point classes reflect the selected synthetic rows. The fixture has three, three and four groups respectively. |
| Hotspot detail | Tap a marker or open the point list and choose a location. | Group title, report counts, recent summaries and specific-place counts. |
| Report form | Open 上报 and choose 填入示例地点. Add a date and issue category, then choose 预览提交. | The preset synthetic point and form fields update. The preview action shows a demo notice. |
| Building ranking | Open the monitoring overview from the home page or profile. Change date range. | Ranking changes with the returned synthetic data. |
| Personal history | Open 我的. | Synthetic sample entries, with no WeChat code exchange. |

The figure in the README is a reproducible rendering of the bundled fixture with a schematic background. The original native pickers remain documented for separate integration work. Device permission behaviour outside demo mode and a fresh simulator run are outside the current candidate verification.
