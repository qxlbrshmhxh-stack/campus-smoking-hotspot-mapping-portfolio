/**
 * Fictional locations placed for illustration against the campus basemap.
 * All report fields, locations and counts are synthetic.
 */
export const demoSites = [
  { locationKey: 'demo-a', name: '示例楼 A', lat: 32.1092, lng: 118.9271, ages: [32, 4, 1] },
  { locationKey: 'demo-b', name: '示例楼 B', lat: 32.1077, lng: 118.9285, ages: [18, 5, 2] },
  { locationKey: 'demo-c', name: '示例楼 C', lat: 32.1088, lng: 118.9301, ages: [10, 4, 0] },
  { locationKey: 'demo-d', name: '示例楼 D', lat: 32.1069, lng: 118.9265, ages: [0, 0, 7] },
]

export function getDemoReports(since?: string) {
  const dayMs = 24 * 60 * 60 * 1000
  const now = Date.now()
  const cutoff = since ? Date.parse(since) : -Infinity
  const ageInDays = [2, 16, 46]

  return demoSites.flatMap((site) => site.ages.flatMap((count, period) =>
    Array.from({ length: count }, (_, index) => {
      const date = new Date(now - ageInDays[period] * dayMs - index * 60_000).toISOString()
      return {
        id: 'synthetic-' + site.locationKey + '-' + period + '-' + index,
        location_key: site.locationKey,
        location_name: site.name,
        building_name: site.name,
        area_type: '演示建筑',
        specific_location: site.name + ' · 模拟入口',
        report_type: 'public_area_smoking',
        time_period: '下午',
        is_indoor: false,
        note: '合成演示记录',
        lat: site.lat,
        lng: site.lng,
        reported_at: date,
        created_at: date,
        status: 'active',
      }
    }),
  )).filter((report) => Date.parse(report.reported_at) >= cutoff)
    .sort((left, right) => right.reported_at.localeCompare(left.reported_at))
}

export function getDemoHeatmapReports(days?: number) {
  const since = days ? new Date(Date.now() - days * 86_400_000).toISOString() : undefined
  return getDemoReports(since)
}