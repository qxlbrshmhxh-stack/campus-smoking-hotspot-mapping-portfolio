import { demoSites, getDemoReports } from './demo-reports'
import { CampusLocation, getCampusLocationByKey } from './locations'

export type SeverityLevel = '高' | '中' | '低'

export interface HotspotSummary {
  id: string
  locationKey: string
  locationName: string
  buildingName: string
  areaType: string
  area: string
  displayTitle?: string
  displaySubtitle?: string
  severity: SeverityLevel
  severityClass: 'high' | 'medium' | 'low'
  totalCount: number
  sevenDayCount: number
  lastReportedAt: string
  description: string
  lat?: number
  lng?: number
}

export interface RecentReport {
  id: string
  hotspotId: string
  locationKey: string
  locationName: string
  buildingName: string
  areaType: string
  time: string
  timePeriod?: string
  type: string
  specificLocation: string
  summary: string
  indoor: boolean
  note: string
  photoUrl?: string
  pickedLat?: number
  pickedLng?: number
  status: '已记录'
}

export interface SubmitReportInput {
  locationKey: string
  locationName: string
  buildingName: string
  areaType: string
  lat?: number
  lng?: number
  specificLocation?: string
  pickedLat?: number
  pickedLng?: number
  type: string
  time: string
  timePeriod?: string
  indoor: boolean
  note: string
  photoUrl?: string
}

const initialHotspots: HotspotSummary[] = demoSites.map((site) => {
  const totalCount = site.ages.reduce((sum, count) => sum + count, 0)
  return {
    id: site.locationKey,
    locationKey: site.locationKey,
    locationName: site.name,
    buildingName: site.name,
    areaType: '演示建筑',
    area: '演示建筑',
    ...getSeverity(totalCount),
    totalCount,
    sevenDayCount: site.ages[0],
    lastReportedAt: '合成演示',
    description: '合成示例，不代表真实上报。',
    lat: site.lat,
    lng: site.lng,
  }
})

const initialRecentReports: RecentReport[] = getDemoReports().filter((report) => (
  report.id.endsWith('-0-0') || report.id.endsWith('-2-0')
)).map((report) => ({
  id: report.id,
  hotspotId: report.location_key,
  locationKey: report.location_key,
  locationName: report.location_name,
  buildingName: report.building_name,
  areaType: report.area_type,
  time: '合成演示',
  type: '有人吸烟',
  specificLocation: report.specific_location,
  indoor: false,
  summary: report.note,
  note: report.note,
  status: '已记录',
}))
export const reportTypeOptions = ['有人吸烟', '烟味很重', '地上有烟头', '其他']

let hotspotState = initialHotspots.map((item) => ({ ...item }))
let reportState = Object.values(initialRecentReports).flat().map((item) => ({ ...item }))
let reportCounter = reportState.length + 1

function cloneHotspot(hotspot: HotspotSummary): HotspotSummary {
  return { ...hotspot }
}

function cloneReport(report: RecentReport): RecentReport {
  return { ...report }
}

function createHotspotId(locationKey: string): string {
  const base = locationKey.trim() || `hotspot-${Date.now()}`
  const exists = hotspotState.some((item) => item.id === base)
  return exists ? `${base}-${Date.now()}` : base
}

function normalizeLocation(input: SubmitReportInput): CampusLocation {
  const presetLocation = getCampusLocationByKey(input.locationKey)

  if (presetLocation) {
    return presetLocation
  }

  return {
    locationKey: input.locationKey,
    locationName: input.locationName,
    buildingName: input.buildingName,
    areaType: input.areaType,
    lat: input.lat,
    lng: input.lng,
  }
}

function getSeverity(totalCount: number): Pick<HotspotSummary, 'severity' | 'severityClass'> {
  if (totalCount >= 20) {
    return { severity: '高', severityClass: 'high' }
  }

  if (totalCount >= 10) {
    return { severity: '中', severityClass: 'medium' }
  }

  return { severity: '低', severityClass: 'low' }
}

function buildSummary(input: SubmitReportInput): string {
  const summaryParts: string[] = []

  if (input.indoor) {
    summaryParts.push(`室内/半封闭区域出现${input.type}情况。`)
  }

  if (input.note.trim()) {
    summaryParts.push(input.note.trim())
  }

  if (summaryParts.length > 0) {
    return summaryParts.join(' ')
  }

  return `公共区域出现${input.type}情况。`
}

export function getHotspots(): HotspotSummary[] {
  return hotspotState.map(cloneHotspot)
}

export function getHotspotById(id: string): HotspotSummary | undefined {
  const hotspot = hotspotState.find((item) => item.id === id)
  return hotspot ? cloneHotspot(hotspot) : undefined
}

export function getRecentReports(hotspotId: string): RecentReport[] {
  return reportState
    .filter((item) => item.hotspotId === hotspotId)
    .slice()
    .reverse()
    .map(cloneReport)
}

export function getMyReports(): RecentReport[] {
  return reportState.slice().reverse().map(cloneReport)
}

export function submitLocalReport(input: SubmitReportInput): RecentReport {
  const location = normalizeLocation(input)
  const locationKey = location.locationKey.trim()
  const locationName = location.locationName.trim()
  const buildingName = location.buildingName.trim()
  const areaType = location.areaType.trim()
  const type = input.type.trim()
  const time = input.time.trim()
  const note = input.note.trim()
  const specificLocation = input.specificLocation ? input.specificLocation.trim() : ''
  let hotspot = hotspotState.find((item) => item.locationKey === locationKey)

  if (hotspot) {
    hotspot.totalCount += 1
    hotspot.sevenDayCount += 1
    hotspot.lastReportedAt = time
    hotspot.description = note || hotspot.description

    const severity = getSeverity(hotspot.totalCount)
    hotspot.severity = severity.severity
    hotspot.severityClass = severity.severityClass
  } else {
    const severity = getSeverity(1)
    hotspot = {
      id: createHotspotId(locationKey),
      locationKey,
      locationName,
      buildingName,
      areaType,
      area: `${buildingName} · ${areaType}`,
      severity: severity.severity,
      severityClass: severity.severityClass,
      totalCount: 1,
      sevenDayCount: 1,
      lastReportedAt: time,
      description: note || '这是一个由本地模拟上报创建的新热点。',
      lat: location.lat,
      lng: location.lng,
    }
    hotspotState = [hotspot, ...hotspotState]
  }

  const report: RecentReport = {
    id: `local-${reportCounter}`,
    hotspotId: hotspot.id,
    locationKey,
    locationName,
    buildingName,
    areaType,
    time,
    timePeriod: input.timePeriod,
    type,
    specificLocation,
    summary: buildSummary({
      locationKey,
      locationName,
      buildingName,
      areaType,
      type,
      time,
      indoor: input.indoor,
      note,
    }),
    indoor: input.indoor,
    note,
    photoUrl: input.photoUrl,
    pickedLat: input.pickedLat,
    pickedLng: input.pickedLng,
    status: '已记录',
  }
  reportCounter += 1
  reportState = [...reportState, report]

  return cloneReport(report)
}
