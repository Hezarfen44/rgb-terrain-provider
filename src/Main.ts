import {
  Viewer,
  WebMapServiceImageryProvider,
  EllipsoidTerrainProvider,
} from "cesium";
import { DEMTerrainProvider } from "./DemTerrainProvider";
import { applyCesiumOptimizations, createCesiumViewer } from "./CesiumConfig";
import { setupEventHandlers } from "./EventHandlers";
import { PerformanceMonitor } from "./PerformanceMonitor";
import "./style.css";

// Global değişkenler
let viewer: Viewer | undefined;
let performanceMonitor: PerformanceMonitor | undefined;

// ======= YAPILIANDIRMA AYARLARI =======
const CONFIG = {
  geoserver: {
    url: "http://localhost:8085/geoserver/wms",
    demLayerName: "",
    satelliteLayerName: "ne:world",
  },
  terrain: {
    minHeight: -1000,
    maxHeight: 4000,
    maxLevel: 12, // Azaltıldı (performans için)
    exaggeration: 1, // Arttırıldı (görünürlük için)
    tileSize: 64, // Küçültüldü (performans için)
    scale: 0.1,
    offset: -10000,
  },
  performance: {
    enableTerrain: true, // DEM terrain'i etkinleştir
    enableImagery: true, // Uydu görüntülerini etkinleştir
    loadDelay: 2000, // Yükleme gecikmesi (ms)
    maxConcurrentRequests: 2, // Eş zamanlı istek sayısı
    cacheSize: 100, // Cache boyutu
  },
};

// Extend Window interface
declare global {
  interface Window {
    viewer?: Viewer;
  }
}

/**
 * DEM Terrain Provider'ı yükler
 */
async function loadDEMTerrain() {
  if (!viewer || !CONFIG.performance.enableTerrain) {
    console.log("DEM Terrain yükleme atlandı");
    return;
  }

  try {
    console.log("🏔️ DEM Terrain yükleniyor...");

    // Önce eski terrain provider'ı temizle
    const oldTerrain = viewer.terrainProvider;
    if (oldTerrain instanceof DEMTerrainProvider) {
      oldTerrain.destroy();
    }

    const demProvider = new DEMTerrainProvider(viewer, {
      url: CONFIG.geoserver.url,
      layerName: CONFIG.geoserver.demLayerName,
      tileSize: CONFIG.terrain.tileSize,
      maximumLevel: CONFIG.terrain.maxLevel,
      minHeight: CONFIG.terrain.minHeight,
      maxHeight: CONFIG.terrain.maxHeight,
      scale: CONFIG.terrain.scale,
      offset: CONFIG.terrain.offset,
    });

    viewer.terrainProvider = demProvider;
    viewer.scene.globe.terrainExaggeration = CONFIG.terrain.exaggeration;

    // Terrain yükleme için ekstra ayarlar
    viewer.scene.globe.maximumScreenSpaceError = 4; // Daha düşük kalite, daha iyi performans
    viewer.scene.globe.tileCacheSize = CONFIG.performance.cacheSize;

    console.log("✅ DEM Terrain başarıyla yüklendi");
  } catch (error) {
    console.error("❌ DEM Terrain yükleme hatası:", error);

    // Fallback: Ellipsoid terrain kullan
    viewer.terrainProvider = new EllipsoidTerrainProvider();
    console.log("🔄 Fallback terrain yüklendi");
  }
}

/**
 * Uydu görüntülerini yükler
 */
async function loadSatelliteImagery() {
  if (!viewer || !CONFIG.performance.enableImagery) {
    console.log("Uydu görüntüleri yükleme atlandı");
    return;
  }

  try {
    console.log("🛰️ Uydu görüntüleri yükleniyor...");

    // Mevcut imagery katmanlarını temizle
    viewer.imageryLayers.removeAll();

    const imageryProvider = new WebMapServiceImageryProvider({
      url: CONFIG.geoserver.url,
      layers: CONFIG.geoserver.satelliteLayerName,
      parameters: {
        SERVICE: "WMS",
        VERSION: "1.1.1",
        REQUEST: "GetMap",
        STYLES: "",
        FORMAT: "image/png",
        TRANSPARENT: false,
        BGCOLOR: "0x000000",
      },
      // Hata yönetimi için ek ayarlar
      getFeatureInfoParameters: {},
      enablePickFeatures: false,
    });

    const layer = viewer.imageryLayers.addImageryProvider(imageryProvider);

    // Imagery layer ayarları
    layer.alpha = 0.8; // Biraz şeffaf
    layer.brightness = 1.1; // Biraz parlak
    layer.contrast = 1.2; // Biraz kontrastlı

    console.log("✅ Uydu görüntüleri başarıyla yüklendi");
  } catch (error) {
    console.error("❌ Uydu görüntü yükleme hatası:", error);
  }
}

/**
 * Hem DEM terrain hem de uydu görüntülerini yükler
 */
async function loadBothLayers() {
  console.log("🌍 Tüm katmanlar yükleniyor...");

  try {
    // Sırayla yükle (paralel değil, daha kararlı)
    if (CONFIG.performance.enableTerrain) {
      await loadDEMTerrain();
      // Terrain yüklendikten sonra biraz bekle
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }

    if (CONFIG.performance.enableImagery) {
      await loadSatelliteImagery();
    }

    console.log("✅ Tüm katmanlar başarıyla yüklendi");

    // Yükleme sonrası optimizasyonlar
    if (viewer) {
      // Görünümü optimize et
      viewer.scene.globe.enableLighting = true;
      viewer.scene.fog.enabled = true;
      viewer.scene.fog.density = 0.0001;

      // Performans ayarları
      viewer.scene.requestRenderMode = false; // Sürekli render
      viewer.resolutionScale = 1; // Performans için çözünürlük düşür
    }
  } catch (error) {
    console.error("❌ Katman yükleme hatası:", error);
  }
}

/**
 * Viewer'ı yapılandırır ve performans ayarlarını uygular
 */
function configureViewer(viewer: Viewer) {
  // Performans optimizasyonları
  applyCesiumOptimizations(viewer);

  // Ek performans ayarları
  viewer.scene.globe.maximumScreenSpaceError = 3;
  viewer.scene.globe.tileCacheSize = CONFIG.performance.cacheSize;
  viewer.scene.globe.loadingDescendantLimit = 10;
  viewer.scene.globe.preloadAncestors = false;
  viewer.scene.globe.preloadSiblings = true;

  // Görsel iyileştirmeler
  viewer.scene.postProcessStages.fxaa.enabled = true;
  viewer.scene.globe.enableLighting = true;
  viewer.scene.fog.enabled = true;
  viewer.scene.skyAtmosphere.show = true;

  // Debug ayarları
  viewer.scene.debugShowFramesPerSecond = true;

  console.log("⚙️ Viewer yapılandırması tamamlandı");
}

/**
 * Hata yönetimi ve fallback mekanizmaları
 */
function setupErrorHandling() {
  // Global hata yakalayıcı
  window.addEventListener("error", (event) => {
    console.error("Global hata:", event.error);
  });

  // Promise rejection yakalayıcı
  window.addEventListener("unhandledrejection", (event) => {
    console.error("Yakalanmamış Promise hatası:", event.reason);
  });
}

/**
 * Uygulamayı başlatır ve otomatik olarak katmanları yükler
 */
async function initializeApp() {
  try {
    console.log("🚀 Cesium uygulaması başlatılıyor...");

    // Hata yönetimini kur
    setupErrorHandling();

    // Cesium viewer'ı oluştur
    viewer = createCesiumViewer();

    // Global erişim için window'a ekle
    window.viewer = viewer;

    // Viewer'ı yapılandır
    configureViewer(viewer);

    // Olay yöneticilerini ayarla
    setupEventHandlers(viewer);

    // Performans izleyiciyi başlat
    performanceMonitor = new PerformanceMonitor(viewer);
    performanceMonitor.startMonitoring();

    console.log("✅ Cesium uygulaması başarıyla başlatıldı");
    console.log(
      "⏳ Katmanlar yüklenecek...",
      CONFIG.performance.loadDelay,
      "ms sonra"
    );

    // Belirlenen gecikme sonrası katmanları otomatik yükle
    setTimeout(async () => {
      await loadBothLayers();
    }, CONFIG.performance.loadDelay);
  } catch (error) {
    console.error("❌ Uygulama başlatma hatası:", error);

    // Kritik hata durumunda sayfayı yenile
    setTimeout(() => {
      console.log("🔄 Kritik hata nedeniyle sayfa yeniden yükleniyor...");
      window.location.reload();
    }, 5000);
  }
}

/**
 * Uygulamayı temizler
 */
function cleanupApp() {
  try {
    console.log("🧹 Uygulama kaynakları temizleniyor...");

    if (performanceMonitor) {
      performanceMonitor.stopMonitoring();
    }

    if (viewer) {
      const terrain = viewer.terrainProvider;
      if (terrain instanceof DEMTerrainProvider) {
        terrain.destroy();
      }
      viewer.destroy();
    }

    console.log("✅ Uygulama kaynakları temizlendi");
  } catch (error) {
    console.error("❌ Temizleme hatası:", error);
  }
}

// DOM yüklendiğinde uygulamayı başlat
document.addEventListener("DOMContentLoaded", initializeApp);

// Sayfa kapatılırken temizlik yap
window.addEventListener("beforeunload", cleanupApp);

// Debug için global fonksiyonlar (geliştirme aşamasında kullanın)
if (typeof window !== "undefined") {
  (window as any).debugReloadTerrain = loadDEMTerrain;
  (window as any).debugReloadImagery = loadSatelliteImagery;
  (window as any).debugReloadAll = loadBothLayers;
}
