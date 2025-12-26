//***********************************************************************************
// BÖLÜM: CESIUM VIEWER OLUŞTURMA VE GENEL PERFORMANS AYARLARI
//***********************************************************************************

/**
 * Cesium viewer'ı oluşturur ve temel performans ayarlarını yapar
 */

import {
  Viewer,
  EllipsoidTerrainProvider,
  Color,
  RequestScheduler,
} from "cesium";

export function createCesiumViewer(): Viewer {
  const viewer = new Viewer("cesiumContainer", {
    // --- GÖRSEL ARAYÜZ AYARLARI ---
    scene3DOnly: true, // Sadece 3D modunda çalışır.
    baseLayerPicker: true, // Altlık harita seçme menüsü kapalı (Çevrimdışı için Gerekli).
    animation: false, // Animasyon widget'ı kapalı.
    timeline: false, // Zaman çizgisi widget'ı kapalı.
    geocoder: false, // Arama kutusu kapalı.
    homeButton: true, // Ana görünüm butonu açık.
    sceneModePicker: false, // 2D/3D mod seçimi kapalı.
    navigationHelpButton: false, // Yardım butonu kapalı.
    shadows: false, // Gölgeler kapalı (performans).

    // --- TEMEL RENDER AYARLARI (PERFORMANS ODAKLI) ---
    contextOptions: {
      webgl: {
        alpha: false, // Arka plan saydamlığı kapalı.
        stencil: false,
        depth: true,
        antialias: true, // Kenar yumuşatma açık.
        preserveDrawingBuffer: true,
      },
      allowTextureFilterAnisotropic: true, // Doku filtreleme açık.
    },

    // --- BAŞLANGIÇ KATMANLARI (ÇEVRİMDIŞI UYUMLU) ---
    terrainProvider: new EllipsoidTerrainProvider(), // Başlangıçta düz arazi (elipsoid).
    imageryProvider: false,
  });

  // Temel harita katmanı YÜKLENMEZ. Bu satır en önemlisi.

  viewer.imageryLayers.removeAll();
  return viewer;
}

/**
 * Cesium sahne performans optimizasyonlarını uygular
 */
export function applyCesiumOptimizations(viewer: Viewer): void {
  // BÖLÜM: CESIUM SAHNE PERFORMANS OPTİMİZASYONLARI (AGRESİF)

  viewer.resolutionScale = 1; // Render çözünürlüğü.
  viewer.scene.globe.maximumScreenSpaceError = 2; // Daha düşük kaliteli arazi tile'ları yükle. (Varsayılan: 2.0)
  viewer.scene.postProcessStages.fxaa.enabled = true; // Kenar yumuşatma efekti.
  // viewer.scene.orderIndependentTranslucency = true; ------>>>>> bakılacak

  // --- BELLEK VE YÜKLEME OPTİMİZASYONLARI ---
  viewer.scene.globe.tileCacheSize = 200; // Cesium'un kendi tile önbelleğini küçült (RAM tasarrufu).
  viewer.scene.globe.preloadSiblings = true; // Görünen tile'ların komşularını önceden yükleme.
  viewer.scene.globe.preloadAncestors = true; // Görünen tile'ların üst seviyelerini önceden yükleme.
  // viewer.scene.globe.skipLevelOfDetail = false;  ------>>>>> bakılacak       // Hızlı hareketlerde detay seviyelerini atla.
  viewer.scene.globe.baseColor = Color.BLACK; // Tile'lar yüklenirken siyah arka plan göster.

  // --- IŞIKLANDIRMA VE ATMOSFER EFEKTLERİNİ ---
  viewer.scene.globe.enableLighting = true; // Küre aydınlatması açık.
  viewer.scene.fog.enabled = true; // Sis efekti açık.
  viewer.scene.skyAtmosphere.show = true; // Atmosfer efekti açık.
  viewer.scene.sun.show = true; // Güneş'i göster.
  viewer.scene.moon.show = false; // Ay'ı gizle.

  // --- AĞ (NETWORK) OPTİMİZASYONLARI ---
  RequestScheduler.maximumRequestsPerServer = 16; // Sunucu başına maksimum istek sayısını ayarla.
  RequestScheduler.maximumRequests = 24; // Toplam maksimum istek sayısını ayarla.

  // FPS sayacını ekranda göster (debug için).
  viewer.scene.debugShowFramesPerSecond = true;
}
