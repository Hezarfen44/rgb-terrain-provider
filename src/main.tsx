import { Viewer } from "cesium";
import { DEMTerrainProvider } from "./DemTerrainProvider";
import { applyCesiumOptimizations, createCesiumViewer } from "./CesiumConfig";
import { setupEventHandlers } from "./EventHandlers";
import { PerformanceMonitor } from "./PerformanceMonitor";
import "./style.css";

// Global değişkenler
let viewer: Viewer | undefined;
let performanceMonitor: PerformanceMonitor | undefined;

// Extend Window interface to include 'viewer'
declare global {
  interface Window {
    viewer?: Viewer;
    loadSatelliteImagery?: () => void;
    loadDEMTerrain?: () => void;
    resetTerrain?: () => void;
    loadBoth?: () => void;
  }
}

/**
 * Uygulamayı başlatır
 */
function initializeApp() {
  try {
    // Cesium viewer'ı oluştur
    viewer = createCesiumViewer();
    // Global erişim için window'a ekle
    window.viewer = viewer;

    // Performans optimizasyonlarını uygula
    applyCesiumOptimizations(viewer);

    // Olay yöneticilerini ayarla
    setupEventHandlers(viewer);

    // Performans izleyiciyi başlat
    performanceMonitor = new PerformanceMonitor(viewer);
    performanceMonitor.startMonitoring();

    console.log("Cesium uygulaması başarıyla başlatıldı.");
  } catch (error) {
    console.error("Uygulama başlatma hatası:", error);
  }
}

/**
 * Uygulamayı temizler
 */
function cleanupApp() {
  if (viewer) {
    const terrain = viewer.terrainProvider;
    if (terrain instanceof DEMTerrainProvider) {
      (terrain as DEMTerrainProvider).destroy();
    }
    viewer.destroy();
  }
}

// DOM yüklendiğinde uygulamayı başlat
document.addEventListener("DOMContentLoaded", initializeApp);

// Sayfa kapatılırken temizlik yap
window.addEventListener("beforeunload", cleanupApp);
