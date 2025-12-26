//***********************************************************************************
// BÖLÜM: KULLANICI ARAYÜZÜ FONKSİYONLARI
// AMAÇ: HTML'deki butonlara basıldığında çalışacak fonksiyonlar.
//***********************************************************************************

/**
 * Kullanıcının girdiği bilgilere göre DEM arazi katmanını yükler.
 */

import {
  Viewer,
  EllipsoidTerrainProvider,
  WebMapServiceImageryProvider,
  Cartesian3,
} from "cesium";
import { DEMTerrainProvider } from "./DemTerrainProvider";

const viewer = window.viewer as Viewer;

export async function loadDEMTerrain() {
  // Eski terrain provider'ı hafızadan temizle.
  const terrain = viewer.terrainProvider;
  if (terrain instanceof DEMTerrainProvider) {
    (terrain as DEMTerrainProvider).destroy();
  }

  const terrainProvider = new DEMTerrainProvider(viewer, {
    url: (document.getElementById("geoserverUrl") as HTMLInputElement).value,
    layerName: (document.getElementById("layerName") as HTMLInputElement).value,
    maximumLevel: parseInt(
      (document.getElementById("maxLevel") as HTMLInputElement).value
    ),
  });

  // viewer.scene.globe.terrainExaggeration = parseFloat(  // terrainExaggeration yapmıyoruz!!!
  //   (document.getElementById("exaggeration") as HTMLInputElement).value
  // );
  console.log("DEM arazi katmanı başarıyla yüklendi.");
}

/**
 * Kullanıcının girdiği bilgilere göre uydu görüntüsü altlığını yükler.
 */
export function loadSatelliteImagery() {
  viewer.imageryLayers.removeAll(); // Mevcut tüm altlıkları kaldır.
  const wmsImageryProvider = new WebMapServiceImageryProvider({
    url: (document.getElementById("geoserverUrl") as HTMLInputElement).value,
    layers: (document.getElementById("satelliteLayerName") as HTMLInputElement)
      .value,
    parameters: { format: "image/png", transparent: "false", srs: "EPSG:4326" },
  });
  viewer.imageryLayers.addImageryProvider(wmsImageryProvider);
  console.log("Uydu görüntüsü başarıyla yüklendi.");
}

/**
 * Arazi katmanını sıfırlar (düz arazi)
 */
export function resetTerrain() {
  if (viewer.terrainProvider instanceof DEMTerrainProvider) {
    (viewer.terrainProvider as DEMTerrainProvider).destroy();
  }
  viewer.terrainProvider = new EllipsoidTerrainProvider();
  console.log("Arazi katmanı sıfırlandı.");
}

/**
 * Hem DEM arazi hem de uydu görüntüsünü birlikte yükler
 */
export async function loadBoth() {
  try {
    await loadDEMTerrain();
    loadSatelliteImagery();
    console.log("Hem arazi hem de uydu görüntüsü yüklendi.");
  } catch (error) {
    console.error("Yükleme hatası:", error);
  }
}

/**
 * Görünümü belirli bir konuma odaklar
 */
export function flyToLocation(longitude, latitude, height = 10000) {
  viewer.camera.flyTo({
    destination: Cartesian3.fromDegrees(longitude, latitude, height),
    duration: 2.0,
  });
}

/**
 * Performans ayarlarını günceller
 */
export function updatePerformanceSettings() {
  const maxLevel =
    parseInt((document.getElementById("maxLevel") as HTMLInputElement).value) ||
    12;
  const exaggeration =
    parseFloat(
      (document.getElementById("exaggeration") as HTMLInputElement).value
    ) || 1.0;

  if (viewer.terrainProvider instanceof DEMTerrainProvider) {
    (viewer.terrainProvider as DEMTerrainProvider).maximumLevel = maxLevel;
  }
  // viewer.scene.globe.terrainExaggeration = exaggeration;
  console.log(
    `Performans ayarları güncellendi: MaxLevel=${maxLevel}, Exaggeration=${exaggeration}`
  );
}
