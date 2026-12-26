import { DEMO_MODE } from '../../config/backend'
import { getHotspots, getRecentReports } from '../../mock/hotspots'
import { fetchHotspots, fetchMonitoringOverview } from '../../services/supabase'

const fallbackHotspots = getHotspots().slice(0, 3)
const fallbackReports = getRecentReports(fallbackHotspots[0] ? fallbackHotspots[0].id : '').slice(0, 3)
const homeShareTitle = '校园热力地图｜查看热点分布与问题点位'
const homeSharePath = '/pages/index/index'

Component({
  data: {
    demoMode: DEMO_MODE,
    hotspotPreview: fallbackHotspots,
    recentFeedback: fallbackReports,
    loading: false,
    errorMessage: '',
  },
  methods: {
    onShow() {
      wx.showShareMenu({
        menus: ['shareAppMessage', 'shareTimeline'],
      })
      this.refreshHome()
    },
    onShareAppMessage() {
      return {
        title: homeShareTitle,
        path: homeSharePath,
        // imageUrl can be added here later when a stable share asset is available.
      }
    },
    onShareTimeline() {
      return {
        title: homeShareTitle,
        query: '',
        // imageUrl can be added here later when a stable share asset is available.
      }
    },
    async refreshHome() {
      this.setData({ loading: true, errorMessage: '' })

      try {
        const [hotspots, overview] = await Promise.all([fetchHotspots(), fetchMonitoringOverview('7d')])

        this.setData({
          hotspotPreview: hotspots.slice(0, 3),
          recentFeedback: overview.recentReports.slice(0, 3),
          loading: false,
        })
      } catch (error) {
        this.setData({
          hotspotPreview: fallbackHotspots,
          recentFeedback: fallbackReports,
          loading: false,
          errorMessage: '数据暂时不可用，已显示本地示例内容。',
        })
      }
    },
    goMap() {
      wx.switchTab({
        url: '/pages/map/index',
      })
    },
    goReport() {
      wx.switchTab({
        url: '/pages/report/index',
      })
    },
    goProfile() {
      wx.switchTab({
        url: '/pages/profile/index',
      })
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
    openHotspot(event: WechatMiniprogram.TouchEvent) {
      const locationKey = event.currentTarget.dataset.locationKey as string

      if (!locationKey) {
        return
      }

      wx.navigateTo({
        url: `/pages/hotspot-detail/index?locationKey=${locationKey}`,
      })
    },
  },
})
