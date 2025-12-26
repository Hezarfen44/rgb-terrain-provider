import {
  ScreenSpaceEventHandler,
  ScreenSpaceEventType,
  defined,
  Cartographic,
  Math as CesiumMath,
  Viewer,
} from "cesium";
import { DEMTerrainProvider } from "./DemTerrainProvider";

/**
 * Tüm olay yöneticilerini ayarlar
 */
export function setupEventHandlers(viewer: Viewer) {
  setupClickHandler(viewer);
  setupMouseMoveHandler(viewer);
  setupCleanupHandler(viewer);
}

export function setupClickHandler(viewer: Viewer) {
  viewer.screenSpaceEventHandler.setInputAction(function (
    click: ScreenSpaceEventHandler.PositionedEvent
  ) {
    const pickedPosition = viewer.scene.pickPosition(click.position);
    console.log(pickedPosition);
  },
  ScreenSpaceEventType.LEFT_CLICK);
}

/**
 * Fare hareket ettikçe imlecin altındaki noktanın bilgilerini bir üst uygulamaya (WPF) gönderir.
 */
export function setupMouseMoveHandler(viewer: Viewer) {
  const handler = new ScreenSpaceEventHandler(viewer.scene.canvas);
  handler.setInputAction(function (
    movement: ScreenSpaceEventHandler.MotionEvent
  ) {
     if (viewer.isDestroyed()) {
      return;
    }
    const pickRay = viewer.camera.getPickRay(movement.endPosition);
    if (pickRay) {
      const pickPosition = viewer.scene.globe.pick(pickRay, viewer.scene);

      if (defined(pickPosition)) {
        const cartographic = Cartographic.fromCartesian(pickPosition);
        if ((window as any).chrome?.webview) {
          (window as any).chrome?.webview.postMessage({
            type: "mouseMove",
            lat: CesiumMath.toDegrees(cartographic.latitude),
            lon: CesiumMath.toDegrees(cartographic.longitude),
            height: cartographic.height,
          });
        }
      }
    }
  },
  ScreenSpaceEventType.MOUSE_MOVE);
}

/**
 * Sayfa kapatılırken kaynakları temizle.
 */
export function setupCleanupHandler(viewer: Viewer) {
  window.addEventListener("beforeunload", () => {
    if (viewer.isDestroyed()) {
      return;
    }
    const terrain = viewer.terrainProvider;
    if (terrain instanceof DEMTerrainProvider) {
      terrain.destroy();
    }
  });
}
