import { DEMO_MODE } from '../../config/backend'
import { CampusLocation, getReportLocationOptions, mergeCampusLocationCoordinates } from '../../mock/locations'
import { reportTypeOptions } from '../../mock/hotspots'
import { demoSites } from '../../mock/demo-reports'
import {
  fetchCampusLocations,
  normalizePickedLocationName,
  uploadReportImage,
} from '../../services/supabase'
import { submitSmokeReport } from '../../services/smokeApi'

const { smokeWechatLogin } = require('../../utils/smokeAuth')

const defaultMapLatitude = 32.1086
const defaultMapLongitude = 118.9283
const broadLocationSpecificLocationLength = 6
const uploadImageLongestSide = 1600
const maxCompressedImageSize = 1024 * 1024
const initialLocationOptions = getReportLocationOptions()
const timePeriodOptions = ['上午', '中午', '下午', '晚上']
type LocationSource = 'search_selected' | 'current_location' | 'demo_fixture'
type ImageCompressionOption = WechatMiniprogram.CompressImageOption & {
  compressedWidth?: number
  compressedHeight?: number
}
const vagueLocationKeywords = [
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
const weakSpecificLocationValues = ['厕所', '男厕', '女厕', '楼道', '门口', '走廊', '二楼男厕']
const campusPlaceAnchors = [
  '楼',
  '馆',
  '食堂',
  '宿舍',
  '栋',
  '站',
  '门',
  '厕',
  '厕所',
  '楼道',
  '走廊',
  '连廊',
  '入口',
  '楼梯间',
  '湖',
  '座椅',
  '长椅',
  '台阶',
  '广场',
  '桥',
  '花坛',
  '路口',
  '树下',
  '围栏',
  '操场',
  '通道',
  '垃圾桶',
  '底下',
  '旁',
  '侧',
]

function filterLocations(locations: CampusLocation[], keyword: string): CampusLocation[] {
  const normalizedKeyword = keyword.trim().toLowerCase()
  const otherLocation = locations.find((item) => item.locationKey === 'other')

  if (!normalizedKeyword) {
    return locations
  }

  const matchedLocations = locations.filter((item) => {
    return (
      item.locationName.toLowerCase().includes(normalizedKeyword) ||
      item.buildingName.toLowerCase().includes(normalizedKeyword)
    )
  })

  if (otherLocation && !matchedLocations.some((item) => item.locationKey === otherLocation.locationKey)) {
    return [...matchedLocations, otherLocation]
  }

  return matchedLocations
}

function createCustomLocationKey(lat: number, lng: number): string {
  const normalizedLat = lat.toFixed(4).replace('-', 'm').replace('.', 'p')
  const normalizedLng = lng.toFixed(4).replace('-', 'm').replace('.', 'p')
  return `custom_point_${normalizedLat}_${normalizedLng}`
}

function getComparableLocationName(value: string): string {
  return value.replace(/\s+/g, '').replace(/[-－—]/g, '')
}

function isVaguePickedLocationName(value: string): boolean {
  const locationName = getComparableLocationName(value.trim())

  if (!locationName) {
    return true
  }

  return vagueLocationKeywords.some((keyword) => {
    const comparableKeyword = getComparableLocationName(keyword)
    return locationName === comparableKeyword || locationName.includes(comparableKeyword)
  })
}

function getSpecificLocationLength(value: string): number {
  return Array.from(value.trim().replace(/\s+/g, '')).length
}

function getLocationSourceLabel(source: LocationSource): string {
  if (source === 'demo_fixture') {
    return '预设示例地点'
  }

  return source === 'search_selected' ? '已勾选地图地点' : '使用当前位置'
}

function formatDateValue(date: Date): string {
  const year = date.getFullYear()
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const day = `${date.getDate()}`.padStart(2, '0')
  return `${year}-${month}-${day}`
}

function dateToIsoTimestamp(dateValue: string): string {
  return new Date(`${dateValue}T00:00:00+08:00`).toISOString()
}

function hasCompleteSpecificLocationDetail(value: string): boolean {
  const comparableValue = getComparableLocationName(value.trim())

  if (getSpecificLocationLength(value) < broadLocationSpecificLocationLength) {
    return false
  }

  if (weakSpecificLocationValues.some((item) => comparableValue === getComparableLocationName(item))) {
    return false
  }

  return campusPlaceAnchors.some((anchor) => comparableValue.includes(getComparableLocationName(anchor)))
}

function getFileSize(filePath: string): Promise<number> {
  return new Promise((resolve, reject) => {
    wx.getFileInfo({
      filePath,
      success: (result) => {
        resolve(result.size)
      },
      fail: (error) => {
        reject(new Error(error.errMsg || '读取图片大小失败'))
      },
    })
  })
}

function getImageInfo(filePath: string): Promise<WechatMiniprogram.GetImageInfoSuccessCallbackResult> {
  return new Promise((resolve, reject) => {
    wx.getImageInfo({
      src: filePath,
      success: resolve,
      fail: (error) => {
        reject(new Error(error.errMsg || '读取图片信息失败'))
      },
    })
  })
}

function getCompressedImageSize(width: number, height: number): { width: number; height: number } {
  const longestSide = Math.max(width, height)

  if (longestSide <= uploadImageLongestSide) {
    return { width, height }
  }

  const scale = uploadImageLongestSide / longestSide

  return {
    width: Math.round(width * scale),
    height: Math.round(height * scale),
  }
}

function compressImage(filePath: string, quality: number, width: number, height: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const options: ImageCompressionOption = {
      src: filePath,
      quality,
      compressedWidth: width,
      compressedHeight: height,
      success: (result) => {
        resolve(result.tempFilePath)
      },
      fail: (error) => {
        reject(new Error(error.errMsg || '图片压缩失败'))
      },
    }

    wx.compressImage(options)
  })
}

async function preparePhotoForUpload(filePath: string): Promise<string> {
  const imageInfo = await getImageInfo(filePath)
  const compressedSize = getCompressedImageSize(imageInfo.width, imageInfo.height)
  const qualities = [78, 70, 62]
  let smallestPath = filePath
  let smallestSize = await getFileSize(filePath)

  for (const quality of qualities) {
    const compressedPath = await compressImage(filePath, quality, compressedSize.width, compressedSize.height)
    const fileSize = await getFileSize(compressedPath)

    if (fileSize < smallestSize) {
      smallestPath = compressedPath
      smallestSize = fileSize
    }

    if (fileSize <= maxCompressedImageSize) {
      return compressedPath
    }
  }

  if (smallestSize <= maxCompressedImageSize) {
    return smallestPath
  }

  throw new Error('图片压缩后仍超过 1MB，请选择较小图片或截图后重试')
}

Component({
  data: {
    demoMode: DEMO_MODE,
    locations: initialLocationOptions,
    filteredLocations: initialLocationOptions,
    locationSearchValue: '',
    locationKey: '',
    locationName: '',
    buildingName: '',
    areaType: '',
    locationSource: '' as LocationSource | '',
    locationSourceLabel: '',
    isOtherLocation: false,
    buildingLat: defaultMapLatitude,
    buildingLng: defaultMapLongitude,
    specificLocationValue: '',
    requiresSpecificLocationDetail: false,
    pickedLat: undefined as number | undefined,
    pickedLng: undefined as number | undefined,
    hasPickedPoint: false,
    reportTypes: reportTypeOptions,
    reportTypeIndex: 0,
    reportDateValue: formatDateValue(new Date()),
    todayDateValue: formatDateValue(new Date()),
    timePeriods: timePeriodOptions,
    timePeriodIndex: 0,
    timePeriodValue: '',
    indoorValue: true,
    noteValue: '',
    photoPath: '',
    loadingLocations: false,
    submitting: false,
    errorMessage: '',
  },
  methods: {
    onShow() {
      // Location-first flow uses wx.chooseLocation instead of preloading building options.
    },
    async loadLocations() {
      this.setData({ loadingLocations: true, errorMessage: '' })

      try {
        const locations = mergeCampusLocationCoordinates(await fetchCampusLocations())
        this.setData({
          locations,
          filteredLocations: filterLocations(locations, this.data.locationSearchValue),
          loadingLocations: false,
        })
      } catch (error) {
        const locations = getReportLocationOptions()
        this.setData({
          locations,
          filteredLocations: filterLocations(locations, this.data.locationSearchValue),
          loadingLocations: false,
          errorMessage: '建筑列表加载失败，已使用本地示例建筑。',
        })
      }
    },
    onLocationSearchInput(event: WechatMiniprogram.Input) {
      const locationSearchValue = event.detail.value

      this.setData({
        locationSearchValue,
        filteredLocations: filterLocations(this.data.locations, locationSearchValue),
      })
    },
    selectLocation(event: WechatMiniprogram.TouchEvent) {
      const locationKey = event.currentTarget.dataset.locationKey as string
      const location = this.data.locations.find((item) => item.locationKey === locationKey)

      if (!location) {
        return
      }

      this.setData({
        locationKey: location.locationKey,
        locationName: location.locationName,
        buildingName: location.buildingName,
        areaType: location.areaType,
        isOtherLocation: location.locationKey === 'other',
        requiresSpecificLocationDetail: false,
        buildingLat: location.lat || defaultMapLatitude,
        buildingLng: location.lng || defaultMapLongitude,
        pickedLat: undefined,
        pickedLng: undefined,
        hasPickedPoint: false,
      })
    },
    applyPickedLocation(
      name: string,
      address: string,
      latitude: number,
      longitude: number,
      locationSource: LocationSource,
    ) {
      const locationName = normalizePickedLocationName(name || address)

      this.setData({
        locationKey: createCustomLocationKey(latitude, longitude),
        locationName,
        buildingName: locationName,
        areaType: locationSource === 'demo_fixture' ? '演示地点' : '地图选点',
        locationSource,
        locationSourceLabel: getLocationSourceLabel(locationSource),
        isOtherLocation: false,
        requiresSpecificLocationDetail: locationSource === 'current_location',
        buildingLat: latitude,
        buildingLng: longitude,
        pickedLat: latitude,
        pickedLng: longitude,
        hasPickedPoint: true,
      })
    },
    chooseMapLocation() {
      if (DEMO_MODE) {
        const site = demoSites[0]
        this.applyPickedLocation(site.name, '', site.lat, site.lng, 'demo_fixture')
        return
      }

      const initialLatitude = this.data.hasPickedPoint ? this.data.buildingLat : defaultMapLatitude
      const initialLongitude = this.data.hasPickedPoint ? this.data.buildingLng : defaultMapLongitude

      wx.chooseLocation({
        latitude: initialLatitude,
        longitude: initialLongitude,
        success: (result) => {
          if (typeof result.latitude !== 'number' || typeof result.longitude !== 'number') {
            wx.showToast({
              title: '请选择有效位置',
              icon: 'none',
            })
            return
          }

          const resolvedName = normalizePickedLocationName(result.name || '')

          if (!resolvedName || isVaguePickedLocationName(resolvedName)) {
            wx.showToast({
              title: '请在地图中选择可识别的具体地点',
              icon: 'none',
              duration: 2600,
            })
            return
          }

          this.applyPickedLocation(result.name, result.address, result.latitude, result.longitude, 'search_selected')
        },
        fail: (error) => {
          if (error.errMsg && error.errMsg.includes('cancel')) {
            return
          }

          wx.showToast({
            title: '位置选择失败，请重试',
            icon: 'none',
          })
        },
      })
    },
    useCurrentLocation() {
      if (DEMO_MODE) {
        return
      }

      wx.getLocation({
        type: 'gcj02',
        success: (result) => {
          this.applyPickedLocation('', '校园区域', result.latitude, result.longitude, 'current_location')
        },
        fail: () => {
          wx.showToast({
            title: '无法获取当前位置',
            icon: 'none',
          })
        },
      })
    },
    clearPickedLocation() {
      this.setData({
        locationKey: '',
        locationName: '',
        buildingName: '',
        areaType: '',
        locationSource: '',
        locationSourceLabel: '',
        pickedLat: undefined,
        pickedLng: undefined,
        hasPickedPoint: false,
        requiresSpecificLocationDetail: false,
        buildingLat: defaultMapLatitude,
        buildingLng: defaultMapLongitude,
      })
    },
    onSpecificLocationInput(event: WechatMiniprogram.Input) {
      this.setData({
        specificLocationValue: event.detail.value,
      })
    },
    onReportTypeChange(event: WechatMiniprogram.PickerChange) {
      this.setData({
        reportTypeIndex: Number(event.detail.value),
      })
    },
    onReportDateChange(event: WechatMiniprogram.PickerChange) {
      this.setData({
        reportDateValue: String(event.detail.value),
      })
    },
    onTimePeriodChange(event: WechatMiniprogram.PickerChange) {
      const timePeriodIndex = Number(event.detail.value)
      this.setData({
        timePeriodIndex,
        timePeriodValue: this.data.timePeriods[timePeriodIndex] || '',
      })
    },
    onIndoorChange(event: WechatMiniprogram.SwitchChange) {
      this.setData({
        indoorValue: event.detail.value,
      })
    },
    onNoteInput(event: WechatMiniprogram.Input) {
      this.setData({
        noteValue: event.detail.value,
      })
    },
    choosePhoto() {
      if (DEMO_MODE) {
        return
      }

      wx.chooseImage({
        count: 1,
        sizeType: ['compressed'],
        sourceType: ['album', 'camera'],
        success: (result) => {
          const photoPath = result.tempFilePaths[0] || ''

          if (photoPath) {
            this.setData({ photoPath })
          }
        },
      })
    },
    clearPhoto() {
      this.setData({ photoPath: '' })
    },
    parseReportedAt() {
      return dateToIsoTimestamp(this.data.reportDateValue)
    },
    async onSubmit() {
      if (DEMO_MODE) {
        wx.showToast({ title: '演示模式不会提交上报', icon: 'none' })
        return
      }

      if (this.data.submitting) {
        return
      }

      const locationKey = this.data.locationKey.trim()
      const reportDate = this.data.reportDateValue.trim()

      if (!locationKey) {
        wx.showToast({
          title: '请先选择建筑/区域',
          icon: 'none',
        })
        return
      }

      const specificLocation = this.data.specificLocationValue.trim()
      const pickedLat = this.data.pickedLat
      const pickedLng = this.data.pickedLng
      const requiresSpecificLocationDetail =
        this.data.requiresSpecificLocationDetail || isVaguePickedLocationName(this.data.locationName)

      if (requiresSpecificLocationDetail && !specificLocation) {
        wx.showToast({
          title: '当前定位结果较为宽泛，请填写更完整的具体位置',
          icon: 'none',
        })
        return
      }

      if (requiresSpecificLocationDetail && !hasCompleteSpecificLocationDetail(specificLocation)) {
        wx.showToast({
          title: '请填写包含建筑或场所的完整具体位置',
          icon: 'none',
        })
        return
      }

      if (this.data.isOtherLocation && !specificLocation) {
        wx.showToast({
          title: '选择其他时请填写具体位置',
          icon: 'none',
        })
        return
      }

      if (
        this.data.isOtherLocation &&
        (!this.data.hasPickedPoint ||
          typeof pickedLat !== 'number' ||
          typeof pickedLng !== 'number')
      ) {
        wx.showToast({
          title: '选择其他时请在地图上选点',
          icon: 'none',
        })
        return
      }

      if (!reportDate) {
        wx.showToast({
          title: '请选择发生日期',
          icon: 'none',
        })
        return
      }

      if (!this.data.reportTypes[this.data.reportTypeIndex]) {
        wx.showToast({
          title: '请选择问题类型',
          icon: 'none',
        })
        return
      }

      const submitLocationKey =
        this.data.isOtherLocation && typeof pickedLat === 'number' && typeof pickedLng === 'number'
          ? createCustomLocationKey(pickedLat, pickedLng)
          : locationKey
      const submitLat = this.data.isOtherLocation && typeof pickedLat === 'number' ? pickedLat : this.data.buildingLat
      const submitLng = this.data.isOtherLocation && typeof pickedLng === 'number' ? pickedLng : this.data.buildingLng

      const reportPayload = {
        locationKey: submitLocationKey,
        locationName: this.data.isOtherLocation ? '其他' : this.data.locationName,
        buildingName: this.data.isOtherLocation ? '其他' : this.data.buildingName,
        areaType: this.data.areaType,
        lat: submitLat,
        lng: submitLng,
        specificLocation,
        pickedLat,
        pickedLng,
        type: this.data.reportTypes[this.data.reportTypeIndex],
        time: this.data.timePeriodValue || reportDate,
        timePeriod: this.data.timePeriodValue,
        indoor: this.data.indoorValue,
        note: this.data.noteValue,
      }

      this.setData({ submitting: true, errorMessage: '' })

      try {
        await smokeWechatLogin()
        let photoUrl: string | undefined

        if (this.data.photoPath) {
          try {
            const compressedPhotoPath = await preparePhotoForUpload(this.data.photoPath)
            photoUrl = compressedPhotoPath ? await uploadReportImage(compressedPhotoPath, 'jpg') : undefined
          } catch (uploadError) {
            console.error('[upload] image upload failed', uploadError)
            wx.showToast({
              title: '图片上传失败，可先无图提交',
              icon: 'none',
              duration: 2500,
            })
          }
        }

        await submitSmokeReport({
          ...reportPayload,
          photoUrl,
          reportedAt: this.parseReportedAt(),
        })
      } catch (error) {
        const message = error instanceof Error ? error.message : '提交失败，请稍后再试'
        this.setData({
          submitting: false,
          errorMessage: message,
        })
        wx.showToast({
          title: message,
          icon: 'none',
          duration: 3000,
        })
        return
      }

      this.setData({
        locationKey: '',
        locationName: '',
        buildingName: '',
        areaType: '',
        locationSource: '',
        locationSourceLabel: '',
        isOtherLocation: false,
        requiresSpecificLocationDetail: false,
        locationSearchValue: '',
        filteredLocations: this.data.locations,
        buildingLat: defaultMapLatitude,
        buildingLng: defaultMapLongitude,
        specificLocationValue: '',
        pickedLat: undefined,
        pickedLng: undefined,
        hasPickedPoint: false,
        reportTypeIndex: 0,
        reportDateValue: formatDateValue(new Date()),
        todayDateValue: formatDateValue(new Date()),
        timePeriodIndex: 0,
        timePeriodValue: '',
        indoorValue: true,
        noteValue: '',
        photoPath: '',
        submitting: false,
      })

      wx.showToast({
        title: '上报成功，正在返回地图',
        icon: 'success',
        duration: 1200,
      })

      setTimeout(() => {
        wx.switchTab({
          url: '/pages/map/index',
        })
      }, 900)
    },
  },
})
