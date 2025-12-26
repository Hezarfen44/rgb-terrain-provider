//***********************************************************************************
// BÖLÜM: ADAPTİF PERFORMANS İZLEME VE OTOMATİK OPTİMİZASYON
// AMAÇ: Uygulamanın performansını anlık olarak izleyip, gerekirse görsel kaliteyi
// düşürerek FPS'i hedeflenen seviyede tutmak.
//***********************************************************************************
import { Viewer, Scene } from "cesium";

export class PerformanceMonitor {
  private viewer: Viewer;
  private frameCount: number;
  private lastTime: number;
  private isMonitoring: boolean;

  private readonly targetFPS: number = 30;
  private readonly lowFPSThreshold: number = 20;
  private readonly mediumFPSThreshold: number = 25;
  private readonly highFPSThreshold: number = 35;

  private readonly minResolutionScale: number = 0.4;
  private readonly maxResolutionScale: number = 0.8;
  private readonly minScreenSpaceError: number = 16;
  private readonly maxScreenSpaceError: number = 64;

  constructor(viewer: Viewer) {
    this.viewer = viewer;
    this.frameCount = 0;
    this.lastTime = performance.now();
    this.isMonitoring = false;
  }

  /**
   * Performans izlemeyi başlatır
   */
  public startMonitoring(): void {
    if (!this.isMonitoring) {
      this.isMonitoring = true;
      this.monitorPerformance();
    }
  }

  /**
   * Performans izlemeyi durdurur
   */
  public stopMonitoring(): void {
    this.isMonitoring = false;
  }

  /**
   * Ana performans izleme döngüsü
   */
  public monitorPerformance(): void {
    if (this.viewer.isDestroyed()) {
        this.stopMonitoring();
        return;
    }
    if (!this.isMonitoring) return;

    try {
      this.frameCount++;
      const currentTime = performance.now();

      if (currentTime - this.lastTime >= 1000) {
        const fps = this.frameCount;
        this.frameCount = 0;
        this.lastTime = currentTime;

        this.adjustPerformanceSettings(fps);
      }

      requestAnimationFrame(() => this.monitorPerformance());
    } catch (error) {
      console.error("Performans izleme hatası:", error);
      this.stopMonitoring();
    }
  }

  /**
   * FPS değerine göre performans ayarlarını otomatik olarak ayarlar
   */
  public adjustPerformanceSettings(fps: number): void {
    // FPS çok düştüyse (20'nin altı), en agresif optimizasyonları yap.
    if (fps < this.lowFPSThreshold) {
      this.applyAggressiveOptimizations();
      console.warn(
        `Çok düşük FPS: ${fps} - Agresif optimizasyonlar uygulandı.`
      );
    }
    // FPS düşükse (25'in altı), orta seviye optimizasyon yap.
    else if (fps < this.mediumFPSThreshold) {
      this.applyMediumOptimizations();
      console.warn(
        `Düşük FPS: ${fps} - Orta seviye optimizasyonlar uygulandı.`
      );
    }
    // FPS iyiyse (35'in üstü), kaliteyi yavaşça geri artırmayı dene.
    else if (fps > this.highFPSThreshold) {
      this.improveQuality();
    }
  }

  /**
   * Agresif performans optimizasyonları uygular
   */
  public applyAggressiveOptimizations(): void {
    // Arazi kalitesini düşür
    const currentError = this.viewer.scene.globe.maximumScreenSpaceError;
    this.viewer.scene.globe.maximumScreenSpaceError = Math.min(
      this.maxScreenSpaceError,
      currentError * 1.5
    );

    // Render çözünürlüğünü daha da düşür
    this.viewer.resolutionScale = Math.max(
      this.minResolutionScale,
      this.viewer.resolutionScale * 0.9
    );
  }

  /**
   * Orta seviye performans optimizasyonları uygular
   */
  public applyMediumOptimizations(): void {
    const currentError = this.viewer.scene.globe.maximumScreenSpaceError;
    this.viewer.scene.globe.maximumScreenSpaceError = Math.min(
      48,
      currentError * 1.2
    );

    this.viewer.resolutionScale = Math.max(
      0.5,
      this.viewer.resolutionScale * 0.95
    );
  }

  /**
   * Performans iyiyse kaliteyi yavaşça artırır
   */
  public improveQuality(): void {
    const currentError = this.viewer.scene.globe.maximumScreenSpaceError;
    this.viewer.scene.globe.maximumScreenSpaceError = Math.max(
      this.minScreenSpaceError,
      currentError * 0.98
    );

    this.viewer.resolutionScale = Math.min(
      this.maxResolutionScale,
      this.viewer.resolutionScale * 1.01
    );
  }

  /**
   * Mevcut performans ayarlarını döndürür
   */
  public getCurrentSettings(): {
    resolutionScale: number;
    maximumScreenSpaceError: number;
    tileCacheSize: number;
  } {
    return {
      resolutionScale: this.viewer.resolutionScale,
      maximumScreenSpaceError: this.viewer.scene.globe.maximumScreenSpaceError,
      tileCacheSize: this.viewer.scene.globe.tileCacheSize,
    };
  }

  /**
   * Performans ayarlarını manuel olarak sıfırlar
   */
  public resetToDefaults(): void {
    try {
      this.viewer.resolutionScale = 1.0;
      this.viewer.scene.globe.maximumScreenSpaceError = 2.0;
      console.log("Performans ayarları varsayılan değerlere sıfırlandı.");
    } catch (error) {
      console.error("Ayarları sıfırlama hatası:", error);
    }
  }
}
