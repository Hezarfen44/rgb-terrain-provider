// dem-worker.js - Zoom tutarlılığı için optimize edilmiş versiyon

// Worker başlatıldığını bildir
console.log("DEM Worker başlatıldı - Zoom tutarlı versiyon");

self.onmessage = function (event) {
  try {
    const { imageData, tileSize, scale, offset, minHeight, maxHeight } =
      event.data;

    // Parametreleri kontrol et
    if (!imageData || !imageData.data) {
      throw new Error("ImageData is invalid");
    }

    if (!tileSize || tileSize <= 0) {
      throw new Error("TileSize is invalid");
    }

    // ImageData'dan pixel verilerini al
    const pixels = imageData.data;
    const length = tileSize * tileSize;

    // Float32Array ile yükseklik buffer'ı oluştur
    const heightBuffer = new Float32Array(length);

    // Her pixel için yükseklik hesapla
    for (let i = 0; i < length; i++) {
      const pixelIndex = i * 4; // RGBA formatı: her pixel 4 byte

      // Array bounds kontrolü
      if (pixelIndex + 2 >= pixels.length) {
        heightBuffer[i] = 0;
        continue;
      }

      // RGB değerlerini al
      const r = pixels[pixelIndex]; // Red channel
      const g = pixels[pixelIndex + 1]; // Green channel
      const b = pixels[pixelIndex + 2]; // Blue channel

      // RGB'yi tek bir sayıya çevir (24-bit encoding)
      // Bu formül RGB değerini yükseklik değerine dönüştürür
      const encodedValue = (r << 16) | (g << 8) | b;

      // Özel değer kontrolü
      // 16777215 = beyaz piksel (RGB: 255,255,255) = NoData
      // 0 = siyah piksel = NoData
      if (encodedValue === 16777215 || encodedValue === 0) {
        heightBuffer[i] = 0;
        continue;
      }

      // Encoded değeri gerçek yükseklik değerine çevir
      let height = encodedValue * scale + offset;

      // Mantıksız değerleri filtrele
      if (height < minHeight || height > maxHeight) {
        height = 0;
      }

      heightBuffer[i] = height;
    }

    // Sonucu gönder (Transferable Objects KULLANMA - compatibility için)
    self.postMessage({
      heightBuffer: heightBuffer,
      success: true,
    });
  } catch (error) {
    console.error("Worker processing error:", error);
    self.postMessage({
      success: false,
      error: error.message || "Unknown worker error",
    });
  }
};

// Worker global hata yönetimi
self.onerror = function (error) {
  console.error("Worker global error:", error);
  self.postMessage({
    success: false,
    error: "Worker global error: " + (error.message || error),
  });
};

// Unhandled promise rejection
self.addEventListener("unhandledrejection", function (event) {
  console.error("Worker unhandled rejection:", event.reason);
  self.postMessage({
    success: false,
    error: "Worker unhandled rejection: " + event.reason,
  });
});
