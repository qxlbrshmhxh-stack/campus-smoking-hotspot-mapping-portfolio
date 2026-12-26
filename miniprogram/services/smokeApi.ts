import { HotspotSummary, RecentReport, SubmitReportInput } from '../mock/hotspots'

const { SMOKE_API_BASE, getSmokeToken, clearSmokeLogin, smokeWechatLogin } = require('../utils/smokeAuth')

type HttpMethod = 'GET' | 'POST'

interface RequestOptions {
  method?: HttpMethod
  data?: Record<string, unknown>
  auth?: boolean
}

export interface SmokeReportInput extends SubmitReportInput {
  reportedAt?: string
}

function getErrorMessage(payload: unknown, fallback = '请求失败'): string {
  if (!payload || typeof payload !== 'object') {
    return fallback
  }

  const body = payload as Record<string, unknown>
  return (body.message as string) || (body.error as string) || fallback
}

function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  return new Promise((resolve, reject) => {
    const header: Record<string, string> = {
      'Content-Type': 'application/json',
    }

    if (options.auth) {
      const token = getSmokeToken()

      if (!token) {
        reject(new Error('请先完成微信登录'))
        return
      }

      header.Authorization = `Bearer ${token}`
    }

    wx.request({
      url: `${SMOKE_API_BASE}${path}`,
      method: (options.method || 'GET') as WechatMiniprogram.RequestOption['method'],
      data: options.data,
      header,
      success: (res) => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(res.data as T)
          return
        }

        if (res.statusCode === 401) {
          clearSmokeLogin()
        }

        const payload = res.data as Record<string, unknown>
        reject(new Error((payload && ((payload.message as string) || (payload.error as string))) || '请求失败'))
      },
      fail: (error) => {
        reject(new Error(error.errMsg || '网络请求失败'))
      },
    })
  })
}

function normalizeCoordinate(value: unknown): number | undefined {
  if (typeof value === 'number') {
    return Number.isNaN(value) ? undefined : value
  }

  if (typeof value === 'string') {
    const trimmed = value.trim()
    const parsed = Number(trimmed)

    return trimmed && !Number.isNaN(parsed) ? parsed : undefined
  }

  return undefined
}

function readString(...values: unknown[]): string {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) {
      return value.trim()
    }
  }

  for (const value of values) {
    if (typeof value === 'number' && !Number.isNaN(value)) {
      return String(value)
    }
  }

  return ''
}

function readNumber(...values: unknown[]): number | undefined {
  for (const value of values) {
    const normalized = normalizeCoordinate(value)

    if (typeof normalized === 'number') {
      return normalized
    }
  }

  return undefined
}

function readArrayPayload(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) {
    return payload as Record<string, unknown>[]
  }

  if (!payload || typeof payload !== 'object') {
    return []
  }

  const container = payload as Record<string, unknown>
  const keys = ['data', 'list', 'items', 'rows', 'reports', 'hotspots', 'records']

  for (const key of keys) {
    if (Array.isArray(container[key])) {
      return container[key] as Record<string, unknown>[]
    }
  }

  for (const key of keys) {
    const next = container[key]
    if (next && typeof next === 'object') {
      const nested = readArrayPayload(next)

      if (nested.length > 0) {
        return nested
      }
    }
  }

  return []
}

function normalizePickedLocationName(value?: string): string {
  const normalized = (value || '')
    .trim()
    .replace(/^南京财经大学仙林校区[-－—\s]*/g, '')
    .replace(/^南京财经大学[-－—\s]*/g, '')
    .replace(/校园区域/g, '')
    .replace(/附近/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^[-－—\s]+|[-－—\s]+$/g, '')
    .trim()

  return normalized || '地图选点'
}

function getComparableLocationName(value?: string): string {
  return (value || '').trim().replace(/\s+/g, '').replace(/[-－—]/g, '')
}

const genericLocationNames = [
  '江苏省南京市',
  '南京市',
  '栖霞区',
  '仙林街道',
  '南京财经大学仙林校区',
  '校园区域',
  '附近',
  '地图选点',
  '当前位置',
]

function isGenericLocationName(value?: string): boolean {
  const rawName = getComparableLocationName(value)

  if (!rawName) {
    return true
  }

  return genericLocationNames.some((name) => {
    const genericName = getComparableLocationName(name)
    const canMatchInsideName = name === '附近' || name === '校园区域'

    return rawName === genericName || (canMatchInsideName && rawName.includes(genericName))
  })
}

function getDisplayLocationMetadata(value?: string): string {
  const rawName = (value || '').trim()

  if (!rawName || isGenericLocationName(rawName)) {
    return '校园区域'
  }

  return normalizePickedLocationName(rawName)
}

function getDisplayLocationTitle(locationName?: string, specificLocation?: string, fallback = '校园区域'): string {
  const trimmedSpecificLocation = (specificLocation || '').trim()

  if (isGenericLocationName(locationName)) {
    return trimmedSpecificLocation || fallback
  }

  return normalizePickedLocationName(locationName) || fallback
}

function formatDateTime(value?: string): string {
  if (!value) {
    return '暂无'
  }

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return value
  }

  const month = date.getMonth() + 1
  const day = date.getDate()

  if (
    date.getHours() === 0 &&
    date.getMinutes() === 0 &&
    date.getSeconds() === 0 &&
    date.getMilliseconds() === 0
  ) {
    return `${month}月${day}日`
  }

  const hour = `${date.getHours()}`.padStart(2, '0')
  const minute = `${date.getMinutes()}`.padStart(2, '0')
  return `${month}月${day}日 ${hour}:${minute}`
}

function formatReportTime(value?: string, timePeriod?: string): string {
  const dateText = formatDateTime(value)
  const period = (timePeriod || '').trim()

  if (!period || dateText === '暂无') {
    return dateText
  }

  return `${dateText} · ${period}`
}

const reportTypeValueByLabel: Record<string, string> = {
  有人吸烟: 'public_area_smoking',
  烟味很重: 'indoor_smoke_smell',
  地上有烟头: 'other',
  其他: 'other',
}

const reportTypeLabelByValue: Record<string, string> = {
  smoking_in_restroom: '厕所吸烟',
  smoking_in_hallway: '楼梯间/走廊吸烟',
  indoor_smoke_smell: '烟味很重',
  public_area_smoking: '有人吸烟',
  other: '其他',
}

function buildReportSummary(row: Record<string, unknown>, reportTypeLabel: string): string {
  const note = typeof row.note === 'string' ? row.note.trim() : ''
  const isIndoor = Boolean(row.is_indoor || row.isIndoor || row.indoor)
  const summaryParts: string[] = []

  if (isIndoor) {
    summaryParts.push(`室内/半封闭区域出现${reportTypeLabel}情况。`)
  }

  if (note) {
    summaryParts.push(note)
  }

  if (summaryParts.length > 0) {
    return summaryParts.join(' ')
  }

  return `公共区域出现${reportTypeLabel}情况。`
}

function toSeverityClass(level: string, totalCount: number): 'high' | 'medium' | 'low' {
  const normalized = level.toLowerCase()

  if (normalized === 'high' || level === '高' || totalCount >= 20) {
    return 'high'
  }

  if (normalized === 'medium' || level === '中' || totalCount >= 10) {
    return 'medium'
  }

  return 'low'
}

function toSeverityLabel(level: string, totalCount: number): '高' | '中' | '低' {
  const severityClass = toSeverityClass(level, totalCount)

  if (severityClass === 'high') {
    return '高'
  }

  if (severityClass === 'medium') {
    return '中'
  }

  return '低'
}

function mapHeatmapHotspot(row: Record<string, unknown>): HotspotSummary {
  const totalCount = readNumber(row.report_count_total, row.totalCount, row.count, row.report_count) || 0
  const sevenDayCount = readNumber(row.report_count_7d, row.sevenDayCount, row.count7d, row.recent_count) || 0
  const thirtyDayCount = readNumber(row.report_count_30d, row.thirtyDayCount, row.count30d) || totalCount
  const locationName = readString(row.location_name, row.locationName, row.name, row.title, row.building_name, row.buildingName)
  const buildingName = readString(row.building_name, row.buildingName, row.location_name, row.locationName, row.name)
  const specificLocation = readString(row.specific_location, row.specificLocation)
  const areaType = readString(row.area_type, row.areaType, row.category, row.typeLabel)
  const severityLevel = readString(row.severity_level, row.severity, row.level)
  const lat = readNumber(row.lat, row.latitude, row.picked_lat, row.pickedLat)
  const lng = readNumber(row.lng, row.longitude, row.picked_lng, row.pickedLng)
  const displayTitle = getDisplayLocationTitle(locationName, specificLocation, buildingName || '校园区域')
  const displaySubtitle = specificLocation && displayTitle !== specificLocation
    ? specificLocation
    : areaType || getDisplayLocationMetadata(locationName)

  return {
    id: readString(row.id, row.location_key, row.locationKey, row.key) || `${locationName}-${Date.now()}`,
    locationKey: readString(row.location_key, row.locationKey, row.key, row.id) || locationName,
    locationName: normalizePickedLocationName(locationName),
    buildingName: buildingName || normalizePickedLocationName(locationName),
    areaType,
    area: areaType ? `${buildingName || normalizePickedLocationName(locationName)} · ${areaType}` : getDisplayLocationMetadata(locationName),
    displayTitle,
    displaySubtitle,
    severity: toSeverityLabel(severityLevel, totalCount),
    severityClass: toSeverityClass(severityLevel, totalCount),
    totalCount,
    sevenDayCount,
    lastReportedAt: formatDateTime(readString(row.last_reported_at, row.lastReportedAt, row.reported_at, row.updated_at, row.updatedAt)),
    description: readString(row.description, row.summary) || `近30天上报 ${thirtyDayCount} 次。`,
    lat,
    lng,
  }
}

function mapReport(row: Record<string, unknown>): RecentReport {
  const locationName = readString(row.location_name, row.locationName, row.name, row.building_name, row.buildingName)
  const buildingName = readString(row.building_name, row.buildingName, locationName)
  const specificLocation = readString(row.specific_location, row.specificLocation)
  const reportTypeValue = readString(row.report_type, row.reportType, row.type)
  const reportTypeLabel = reportTypeLabelByValue[reportTypeValue] || reportTypeValue || '其他'

  return {
    id: readString(row.id, row.report_id, row.reportId) || `${readString(row.location_key, row.locationKey)}-${Date.now()}`,
    hotspotId: readString(row.location_key, row.locationKey, row.id) || '',
    locationKey: readString(row.location_key, row.locationKey, row.id) || '',
    locationName: getDisplayLocationTitle(locationName, specificLocation),
    buildingName: getDisplayLocationMetadata(buildingName || locationName),
    areaType: readString(row.area_type, row.areaType),
    time: formatReportTime(readString(row.reported_at, row.reportedAt, row.created_at, row.createdAt), readString(row.time_period, row.timePeriod)),
    timePeriod: readString(row.time_period, row.timePeriod),
    type: reportTypeLabel,
    specificLocation,
    summary: buildReportSummary(row, reportTypeLabel),
    indoor: Boolean(row.is_indoor || row.isIndoor || row.indoor),
    note: readString(row.note, row.remark),
    photoUrl: readString(row.photo_url, row.photoUrl),
    pickedLat: readNumber(row.picked_lat, row.pickedLat, row.lat, row.latitude),
    pickedLng: readNumber(row.picked_lng, row.pickedLng, row.lng, row.longitude),
    status: '已记录',
  }
}

export async function fetchSmokeHeatmap(days?: number): Promise<HotspotSummary[]> {
  const path = typeof days === 'number' ? `/smoke/heatmap?days=${days}` : '/smoke/heatmap'
  const response = await request<unknown>(path)
  return readArrayPayload(response).map(mapHeatmapHotspot)
}

export async function fetchMySmokeReports(): Promise<RecentReport[]> {
  const response = await request<unknown>('/smoke/my-reports', {
    auth: true,
  })
  return readArrayPayload(response).map(mapReport).reverse()
}

export async function submitSmokeReport(input: SmokeReportInput): Promise<RecentReport> {
  await smokeWechatLogin()

  const payload = {
    location_key: input.locationKey.trim(),
    location_name: input.locationName.trim(),
    building_name: input.buildingName.trim(),
    area_type: input.areaType.trim(),
    report_type: reportTypeValueByLabel[input.type.trim()] || 'other',
    specific_location: input.specificLocation ? input.specificLocation.trim() : '',
    is_indoor: input.indoor,
    note: input.note.trim(),
    reported_at: input.reportedAt || '',
    time_period: input.timePeriod ? input.timePeriod.trim() : '',
    picked_lat: typeof input.pickedLat === 'number' ? input.pickedLat : undefined,
    picked_lng: typeof input.pickedLng === 'number' ? input.pickedLng : undefined,
    lat: typeof input.lat === 'number' ? input.lat : undefined,
    lng: typeof input.lng === 'number' ? input.lng : undefined,
    photo_url: input.photoUrl ? input.photoUrl.trim() : '',
  }

  const submitOnce = () =>
    new Promise<unknown>((resolve, reject) => {
      const token = getSmokeToken()

      if (!token) {
        reject(new Error('请先完成微信登录'))
        return
      }

      wx.request({
        url: `${SMOKE_API_BASE}/smoke/reports`,
        method: 'POST',
        data: payload,
        header: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getSmokeToken()}`,
        },
        success: (res) => {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve(res.data)
            return
          }

          if (res.statusCode === 401) {
            reject(new Error('__SMOKE_401__'))
            return
          }

          reject(new Error(getErrorMessage(res.data, '提交失败')))
        },
        fail: (error) => {
          reject(new Error(error.errMsg || '网络请求失败'))
        },
      })
    })

  let response: unknown

  try {
    response = await submitOnce()
  } catch (error) {
    if (error instanceof Error && error.message === '__SMOKE_401__') {
      clearSmokeLogin()

      try {
        await smokeWechatLogin(true)
        response = await submitOnce()
      } catch (retryError) {
        if (retryError instanceof Error && retryError.message === '__SMOKE_401__') {
          throw new Error('登录已失效，请重新进入页面')
        }

        throw retryError
      }
    } else {
      throw error
    }
  }

  const rows = readArrayPayload(response)

  if (rows.length > 0) {
    return mapReport(rows[0])
  }

  const responseObject = response && typeof response === 'object' ? response as Record<string, unknown> : {}
  const reportObject = responseObject.data && typeof responseObject.data === 'object'
    ? responseObject.data as Record<string, unknown>
    : responseObject

  return mapReport({
    ...payload,
    ...reportObject,
  })
}
