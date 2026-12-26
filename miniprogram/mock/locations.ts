import { demoSites } from './demo-reports'

export interface CampusLocation {
  id?: string | number
  locationKey: string
  locationName: string
  buildingName: string
  areaType: string
  lat?: number
  lng?: number
}

export const campusLocations: CampusLocation[] = demoSites.map((site) => ({
  locationKey: site.locationKey,
  locationName: site.name,
  buildingName: site.name,
  areaType: '演示建筑',
  lat: site.lat,
  lng: site.lng,
}))

export const otherCampusLocation: CampusLocation = {
  locationKey: 'other',
  locationName: '其他',
  buildingName: '其他',
  areaType: '其他',
  lat: 32,
  lng: 118,
}

export function getReportLocationOptions(): CampusLocation[] {
  return [...campusLocations, otherCampusLocation]
}

export function getCampusLocationByKey(locationKey: string): CampusLocation | undefined {
  if (locationKey === otherCampusLocation.locationKey) {
    return otherCampusLocation
  }

  return campusLocations.find((item) => item.locationKey === locationKey)
}

export function mergeCampusLocationCoordinates(remoteLocations: CampusLocation[]): CampusLocation[] {
  const merged = campusLocations.map((localLocation) => {
    const remoteLocation = remoteLocations.find((item) => {
      return (
        item.locationKey === localLocation.locationKey ||
        item.locationName === localLocation.locationName ||
        item.buildingName === localLocation.buildingName
      )
    })

    return {
      ...localLocation,
      lat: remoteLocation && typeof remoteLocation.lat !== 'undefined' ? remoteLocation.lat : localLocation.lat,
      lng: remoteLocation && typeof remoteLocation.lng !== 'undefined' ? remoteLocation.lng : localLocation.lng,
    }
  })

  return [...merged, otherCampusLocation]
}
