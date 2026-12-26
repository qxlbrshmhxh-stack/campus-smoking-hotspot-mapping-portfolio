import { DEMO_MODE } from '../../config/backend'
import { getMyReports } from '../../mock/hotspots'
import { RecentReport } from '../../mock/hotspots'

const { smokeWechatLogin, getSmokeToken, SMOKE_API_BASE } = require('../../utils/smokeAuth')

const profileShareTitle = '校园热力地图｜查看个人记录与汇总'
const profileSharePath = '/pages/profile/index'

function readReports(body: Record<string, unknown>): Record<string, unknown>[] {
  if (Array.isArray(body.data)) {
    return body.data as Record<string, unknown>[]
  }

  if (body.data && typeof body.data === 'object') {
    const nested = body.data as Record<string, unknown>

    if (Array.isArray(nested.list)) {
      return nested.list as Record<string, unknown>[]
    }

    if (Array.isArray(nested.items)) {
      return nested.items as Record<string, unknown>[]
    }

    if (Array.isArray(nested.records)) {
      return nested.records as Record<string, unknown>[]
    }
  }

  if (Array.isArray(body.list)) {
    return body.list as Record<string, unknown>[]
  }

  if (Array.isArray(body.items)) {
    return body.items as Record<string, unknown>[]
  }

  if (Array.isArray(body.records)) {
    return body.records as Record<string, unknown>[]
  }

  return []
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

function formatTime(value: string): string {
  if (!value) {
    return '暂无'
  }

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return value
  }

  const month = date.getMonth() + 1
  const day = date.getDate()
  const hour = `${date.getHours()}`.padStart(2, '0')
  const minute = `${date.getMinutes()}`.padStart(2, '0')

  if (
    date.getHours() === 0 &&
    date.getMinutes() === 0 &&
    date.getSeconds() === 0 &&
    date.getMilliseconds() === 0
  ) {
    return `${month}月${day}日`
  }

  return `${month}月${day}日 ${hour}:${minute}`
}

function mapReport(item: Record<string, unknown>): RecentReport {
  const locationName = readString(item.locationName, item.location_name, item.name)
  const specificLocation = readString(item.specificLocation, item.specific_location)
  const reportType = readString(item.type, item.report_type, item.reportType) || '其他'
  const reportedAt = readString(item.time, item.reported_at, item.reportedAt, item.created_at, item.createdAt)
  const note = readString(item.note, item.remark)

  return {
    id: readString(item.id, item.report_id, item.reportId) || `${locationName}-${Date.now()}`,
    hotspotId: readString(item.locationKey, item.location_key, item.id),
    locationKey: readString(item.locationKey, item.location_key, item.id),
    locationName: locationName || '未命名地点',
    buildingName: readString(item.buildingName, item.building_name, locationName),
    areaType: readString(item.areaType, item.area_type),
    time: formatTime(reportedAt),
    timePeriod: readString(item.timePeriod, item.time_period),
    type: reportType,
    specificLocation,
    summary: readString(item.summary) || note || `${reportType}线索已记录`,
    indoor: Boolean(item.indoor || item.is_indoor || item.isIndoor),
    note,
    photoUrl: readString(item.photoUrl, item.photo_url),
    pickedLat: undefined,
    pickedLng: undefined,
    status: '已记录',
  }
}

Component({
  data: {
    demoMode: DEMO_MODE,
    reports: [] as RecentReport[],
    myReports: [] as Record<string, unknown>[],
    loadingReports: false,
    reportErrorMessage: '',
  },
  methods: {
    onShow() {
      wx.showShareMenu({
        menus: ['shareAppMessage', 'shareTimeline'],
      })
      this.initProfilePage()
    },
    onShareAppMessage() {
      return {
        title: profileShareTitle,
        path: profileSharePath,
      }
    },
    onShareTimeline() {
      return {
        title: profileShareTitle,
        query: '',
      }
    },
    async initProfilePage() {
      if (DEMO_MODE) {
        this.setData({ reports: getMyReports().slice(0, 2) })
        return
      }

      try {
        await smokeWechatLogin(true)
        await this.loadReports()
      } catch (error) {
        const message = error instanceof Error ? error.message : '微信登录失败，请稍后重试'
        this.setData({
          reports: [],
          myReports: [],
          loadingReports: false,
          reportErrorMessage: message,
        })
      }
    },
    async loadReports() {
      this.setData({
        loadingReports: true,
        reportErrorMessage: '',
      })

      const token = getSmokeToken()

      if (!token) {
        this.setData({
          reports: [],
          myReports: [],
          loadingReports: false,
          reportErrorMessage: '未获取到登录凭证，请稍后重试',
        })
        return
      }

      try {
        const body = await new Promise<Record<string, unknown>>((resolve, reject) => {
          wx.request({
            url: `${SMOKE_API_BASE}/smoke/my-reports`,
            method: 'GET',
            header: {
              Authorization: `Bearer ${token}`,
            },
            success: (res) => {
              if (res.statusCode >= 200 && res.statusCode < 300) {
                resolve((res.data || {}) as Record<string, unknown>)
                return
              }

              reject(new Error(((res.data as Record<string, unknown>) || {}).message as string || '我的点位记录加载失败'))
            },
            fail: (err) => {
              reject(err)
            },
          })
        })

        const rawReports = readReports(body)
        this.setData({
          myReports: Array.isArray(body.data) ? body.data : [],
          reports: rawReports.map(mapReport),
          loadingReports: false,
        })
      } catch (err) {
        const message = err instanceof Error ? err.message : '我的点位记录加载失败，请稍后重试'
        this.setData({
          reports: [],
          myReports: [],
          loadingReports: false,
          reportErrorMessage: message,
        })
      }
    },
    openOverview() {
      wx.navigateTo({
        url: '/pages/overview/index',
      })
    },
    openSummary() {
      wx.navigateTo({
        url: '/pages/summary/index',
      })
    },
    openUsageGuide() {
      wx.navigateTo({
        url: '/pages/usage-guide/index',
      })
    },
    openRulesGuide() {
      wx.navigateTo({
        url: '/pages/rules-guide/index',
      })
    },
    openPrivacyGuide() {
      wx.navigateTo({
        url: '/pages/privacy-guide/index',
      })
    },
  },
})
