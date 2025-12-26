import {
  GeographicTilingScheme,
  Event,
  TerrainProvider,
  Math as CesiumMath,
  HeightmapTerrainData,
  TileAvailability,
  TerrainData,
  Request,
  Viewer,
  Credit,
  Rectangle,
} from "cesium";

interface DEMTerrainProviderOptions {
  url: string;
  layerName: string;
  tileSize?: number;
  maximumLevel?: number;
  minimumLevel?: number;
  format?: string;
  noDataValue?: number;
  minHeight?: number;
  maxHeight?: number;
  scale?: number;
  offset?: number;
}

interface TileRequest {
  x: number;
  y: number;
  level: number;
  resolve: (value: any) => void;
  reject: (error: Error) => void;
  priority: number;
  timestamp: number;
}

interface CanvasPoolObject {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  inUse: boolean;
  temporary?: boolean;
}

export class DEMTerrainProvider implements TerrainProvider {
  private _availability: TileAvailability;
  private _isCameraMoving = false;

  private readonly url: string;
  private readonly layerName: string;
  private readonly tileSize: number;
  public maximumLevel: number;
  private readonly minimumLevel: number;
  private readonly format: string;
  private readonly noDataValue: number;
  private readonly minHeight: number;
  private readonly maxHeight: number;
  private readonly scale: number;
  private readonly offset: number;

  // Cesium required properties
  private _ready: boolean = false;
  private _tilingScheme: GeographicTilingScheme;
  private _levelZeroMaximumGeometricError: number;
  private _errorEvent: Event;
  private requestQueue: TileRequest[] = [];
  private isProcessingQueue = false;

  // Performance variables
  private readonly targetFps: number = 30;
  private readonly maxConcurrentRequests: number = 4;
  private currentRequests: number = 0;

  // Resource pools
  private readonly maxPoolSize: number = 3;
  private canvasPool: CanvasPoolObject[] = [];
  private readonly tileCache: Map<string, any>;
  private readonly maxCacheSize: number = 150;

  // Worker pool properties
  private readonly maxWorkers: number;
  private workerPool: Worker[] = [];
  private availableWorkers: Worker[] = [];

  constructor(viewer: Viewer, options: DEMTerrainProviderOptions) {
    if (!options.url || !options.layerName) {
      throw new Error("URL ve layerName parametreleri zorunludur");
    }

    this.url = options.url;
    this.layerName = options.layerName;
    this.tileSize = options.tileSize || 65;
    this.maximumLevel = options.maximumLevel || 12;
    this.minimumLevel = options.minimumLevel || 0;
    this.format = options.format || "image/png";
    this.noDataValue = options.noDataValue || -9999;
    this.minHeight = options.minHeight || -1000;
    this.maxHeight = options.maxHeight || 9000;

    // Kritik: Bu değerler veri kaynağınıza göre ayarlanmalı
    this.scale = options.scale !== undefined ? options.scale : 0.1;
    this.offset = options.offset !== undefined ? options.offset : -10000;

    // Resource pools initialization
    this.maxWorkers = Math.min(3, navigator.hardwareConcurrency || 2);
    this.tileCache = new Map();

    try {
      this.initializeCanvasPool();
      this.initializeWorkerPool();

      // Cesium için gerekli başlangıç değerleri
      this._ready = true;
      this._tilingScheme = new GeographicTilingScheme();
      this._levelZeroMaximumGeometricError =
        TerrainProvider.getEstimatedLevelZeroGeometricErrorForAHeightmap(
          this._tilingScheme.ellipsoid,
          this.tileSize,
          this._tilingScheme.getNumberOfXTilesAtLevel(0)
        );
      this._errorEvent = new Event();

      console.log("DEM Terrain Provider başarıyla başlatıldı");
    } catch (error) {
      console.error("DEM Terrain Provider initialization failed:", error);
      throw new Error("Initialization failed");
    }

    // Kamera hareket olayları
    if (viewer && !viewer.isDestroyed()) {
      viewer.camera.moveStart.addEventListener(() => {
        this._isCameraMoving = true;
      });

      viewer.camera.moveEnd.addEventListener(() => {
        this._isCameraMoving = false;
      });
    }
  }

  credit: Credit = new Credit("DEM Terrain Provider");

  // Canvas havuz yönetimi
  public initializeCanvasPool() {
    for (let i = 0; i < this.maxPoolSize; i++) {
      const canvas = document.createElement("canvas");
      canvas.width = this.tileSize;
      canvas.height = this.tileSize;
      const context = canvas.getContext("2d", {
        willReadFrequently: true,
        alpha: false,
      });
      if (!context) {
        throw new Error("Failed to get 2D context from canvas.");
      }
      this.canvasPool.push({ canvas, context, inUse: false });
    }
  }

  public getAvailableCanvas(): CanvasPoolObject {
    let canvasObj = this.canvasPool.find((obj) => !obj.inUse);
    if (!canvasObj) {
      const canvas = document.createElement("canvas");
      canvas.width = this.tileSize;
      canvas.height = this.tileSize;
      const context = canvas.getContext("2d", {
        willReadFrequently: true,
        alpha: false,
      });
      if (!context) {
        throw new Error("Failed to get 2D context from canvas.");
      }
      canvasObj = { canvas, context, inUse: true, temporary: true };
    } else {
      canvasObj.inUse = true;
    }
    return canvasObj;
  }

  public releaseCanvas(canvasObj: CanvasPoolObject) {
    if (canvasObj.temporary) return;
    canvasObj.inUse = false;
    canvasObj.context.clearRect(0, 0, this.tileSize, this.tileSize);
  }

  // Worker havuz yönetimi
  public initializeWorkerPool() {
    this.workerPool = [];
    this.availableWorkers = [];

    for (let i = 0; i < this.maxWorkers; i++) {
      try {
        const worker = new Worker("/dem-worker.js", { type: "module" });

        worker.onerror = (error) => {
          console.warn(`Worker ${i} hatası:`, error);
        };

        this.workerPool.push(worker);
        this.availableWorkers.push(worker);
      } catch (error) {
        console.warn(`Worker ${i} oluşturulamadı:`, error);
      }
    }

    console.log(
      `${this.availableWorkers.length}/${this.maxWorkers} worker başlatıldı`
    );

    if (this.availableWorkers.length === 0) {
      console.warn("Hiç worker başlatılamadı, ana thread kullanılacak");
    }
  }

  public getAvailableWorker(): Worker | undefined {
    return this.availableWorkers.pop();
  }

  public releaseWorker(worker: Worker) {
    if (!this.availableWorkers.includes(worker)) {
      this.availableWorkers.push(worker);
    }
    this.processQueue();
  }

  // Cache yönetimi
  public getCachedTile(x: number, y: number, level: number) {
    const key = `${x}-${y}-${level}`;
    return this.tileCache.get(key);
  }

  public setCachedTile(x: number, y: number, level: number, data: any) {
    const key = `${x}-${y}-${level}`;
    if (this.tileCache.size >= this.maxCacheSize) {
      const firstKey = this.tileCache.keys().next().value;
      this.tileCache.delete(firstKey);
    }
    this.tileCache.set(key, data);
  }

  // Cesium required getters
  get tilingScheme() {
    return this._tilingScheme;
  }

  get ready() {
    return this._ready;
  }

  get hasWaterMask() {
    return false;
  }

  get hasVertexNormals() {
    return false;
  }

  get availability(): TileAvailability {
    return this._availability;
  }

  get errorEvent() {
    return this._errorEvent;
  }

  public getLevelMaximumGeometricError(level: number) {
    return this._levelZeroMaximumGeometricError / (1 << level);
  }

  public getTileDataAvailable(x: number, y: number, level: number) {
    // Maksimum seviyeyi kontrol et
    return level <= this.maximumLevel;
  }

  public loadTileDataAvailability(x: number, y: number, level: number) {
    return undefined;
  }

  // WMS URL oluşturma - DÜZELTİLMİŞ
  public buildWMSUrl(x: number, y: number, level: number): string {
    const rectangle = this._tilingScheme.tileXYToRectangle(x, y, level);

    // Koordinat dönüşümünde precision kullan
    const west = parseFloat(CesiumMath.toDegrees(rectangle.west).toFixed(8));
    const south = parseFloat(CesiumMath.toDegrees(rectangle.south).toFixed(8));
    const east = parseFloat(CesiumMath.toDegrees(rectangle.east).toFixed(8));
    const north = parseFloat(CesiumMath.toDegrees(rectangle.north).toFixed(8));

    // BBOX sıralamasına dikkat et: west,south,east,north
    return (
      `${this.url}?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&` +
      `LAYERS=${this.layerName}&STYLES=&FORMAT=${this.format}&` +
      `TRANSPARENT=false&WIDTH=${this.tileSize}&HEIGHT=${this.tileSize}&` +
      `CRS=EPSG:4326&BBOX=${south},${west},${north},${east}`
    );
  }

  // Resim yükleme
  public async fetchImage(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.crossOrigin = "anonymous";

      const timeout = setTimeout(() => {
        reject(new Error("Resim yükleme zaman aşımına uğradı"));
      }, 15000);

      image.onload = () => {
        clearTimeout(timeout);
        resolve(image);
      };

      image.onerror = () => {
        clearTimeout(timeout);
        reject(new Error("Resim yüklenemedi"));
      };

      image.src = url;
    });
  }

  // RGB to Height conversion - Main thread'de çalışacak (fallback)
  public processImageDataToHeights(imageData: ImageData): Float32Array {
    const { data, width, height } = imageData;
    const heightBuffer = new Float32Array(width * height);

    for (let i = 0; i < width * height; i++) {
      const pixelIndex = i * 4;
      const r = data[pixelIndex];
      const g = data[pixelIndex + 1];
      const b = data[pixelIndex + 2];

      // RGB değerini yükseklik değerine çevir
      const encodedValue = (r << 16) | (g << 8) | b;

      // Özel değer kontrolü (beyaz piksel = NoData)
      if (encodedValue === 16777215 || encodedValue === 0) {
        heightBuffer[i] = 0;
      } else {
        let height = encodedValue * this.scale + this.offset;

        // Mantıklı sınırlar içinde kontrol et
        if (height < this.minHeight || height > this.maxHeight) {
          height = 0;
        }

        heightBuffer[i] = height;
      }
    }

    return heightBuffer;
  }

  // Worker ile işleme
  public async processWithWorker(imageData: ImageData): Promise<Float32Array> {
    const worker = this.getAvailableWorker();
    if (!worker) {
      return this.processImageDataToHeights(imageData);
    }

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.releaseWorker(worker);
        reject(new Error("Worker işlemi zaman aşımına uğradı"));
      }, 10000);

      worker.onmessage = (event) => {
        clearTimeout(timeout);
        this.releaseWorker(worker);
        if (event.data.success) {
          resolve(event.data.heightBuffer);
        } else {
          reject(new Error("Worker işleme hatası: " + event.data.error));
        }
      };

      worker.onerror = (error) => {
        clearTimeout(timeout);
        this.releaseWorker(worker);
        reject(error);
      };

      // Worker'a veri gönder - transferable objects kullanma
      worker.postMessage({
        imageData: {
          data: imageData.data,
          width: imageData.width,
          height: imageData.height,
        },
        tileSize: this.tileSize,
        scale: this.scale,
        offset: this.offset,
        minHeight: this.minHeight,
        maxHeight: this.maxHeight,
      });
    });
  }

  // Tile işleme
  public async processTileGeometry(x: number, y: number, level: number) {
    const cached = this.getCachedTile(x, y, level);
    if (cached) return cached;

    const wmsUrl = this.buildWMSUrl(x, y, level);

    try {
      const image = await this.fetchImage(wmsUrl);
      const canvasObj = this.getAvailableCanvas();
      const { canvas, context } = canvasObj;

      try {
        // Resmi canvas'a çiz
        context.clearRect(0, 0, this.tileSize, this.tileSize);
        context.drawImage(image, 0, 0, this.tileSize, this.tileSize);
        const imageData = context.getImageData(
          0,
          0,
          this.tileSize,
          this.tileSize
        );

        // Worker ile işle
        const heightBuffer = await this.processWithWorker(imageData);

        // HeightmapTerrainData oluştur
        const terrainData = new HeightmapTerrainData({
          buffer: heightBuffer,
          width: this.tileSize,
          height: this.tileSize,
          childTileMask: 0,
          waterMask: undefined,
        });

        this.setCachedTile(x, y, level, terrainData);
        return terrainData;
      } finally {
        this.releaseCanvas(canvasObj);
      }
    } catch (error) {
      console.warn(`Tile yüklenemedi (${x}, ${y}, ${level}):`, error.message);

      // Fallback: düz terrain döndür
      const flatBuffer = new Float32Array(this.tileSize * this.tileSize).fill(
        0
      );
      const fallbackTerrain = new HeightmapTerrainData({
        buffer: flatBuffer,
        width: this.tileSize,
        height: this.tileSize,
        childTileMask: 0,
      });

      return fallbackTerrain;
    }
  }

  // Queue yönetimi
  public async processQueue() {
    if (this.isProcessingQueue || this.requestQueue.length === 0) return;

    this.isProcessingQueue = true;
    while (
      this.requestQueue.length > 0 &&
      this.currentRequests < this.maxConcurrentRequests
    ) {
      const request = this.requestQueue.shift();
      if (request) {
        this.processRequest(request);
      }
    }
    this.isProcessingQueue = false;
  }

  public async processRequest(requestData: TileRequest) {
    const { x, y, level, resolve, reject } = requestData;
    try {
      this.currentRequests++;
      const result = await this.processTileGeometry(x, y, level);
      resolve(result);
    } catch (error) {
      reject(error);
    } finally {
      this.currentRequests--;
      this.processQueue();
    }
  }

  // Ana request metodu
  public async requestTileGeometry(
    x: number,
    y: number,
    level: number,
    request?: Request | undefined
  ): Promise<TerrainData> {
    // Cache kontrolü
    const cached = this.getCachedTile(x, y, level);
    if (cached) {
      return Promise.resolve(cached);
    }

    // Kamera hareket halindeyken yüksek detaylı istekleri atla
    if (this._isCameraMoving && level > 8) {
      return Promise.reject(
        new Error("High-detail tile request skipped while moving.")
      );
    }

    return new Promise<TerrainData>((resolve, reject) => {
      const priority = this.calculatePriority(x, y, level);
      const currentTime = Date.now();

      this.requestQueue.push({
        x,
        y,
        level,
        resolve,
        reject,
        priority,
        timestamp: currentTime,
      });

      // Kuyruğu önceliğe göre sırala
      this.requestQueue.sort((a, b) => b.priority - a.priority);

      // Eski istekleri temizle
      this.cleanupOldRequests(currentTime);

      // Kuyruğu işle
      this.processQueue();
    });
  }

  public calculatePriority(x: number, y: number, level: number) {
    const cameraHeight = (window as any).viewer
      ? (window as any).viewer.camera.positionCartographic.height
      : 100000;

    let priority = 100 - level;
    if (cameraHeight < 5000) priority += 50;
    else if (cameraHeight > 50000) priority -= 30;
    return priority;
  }

  private cleanupOldRequests(currentTime: number): void {
    const OLD_REQUEST_THRESHOLD = 5000; // 5 saniye
    try {
      const oldRequests = this.requestQueue.filter(
        (req) => currentTime - req.timestamp > OLD_REQUEST_THRESHOLD
      );

      oldRequests.forEach((req) => {
        try {
          req.reject(new Error("Request timeout"));
        } catch (e) {
          console.warn("Request cleanup failed:", e);
        }
      });

      this.requestQueue = this.requestQueue.filter(
        (req) => currentTime - req.timestamp <= OLD_REQUEST_THRESHOLD
      );
    } catch (error) {
      console.error("Request cleanup error:", error);
    }
  }

  public destroy() {
    // Worker'ları temizle
    this.workerPool.forEach((worker) => {
      try {
        worker.terminate();
      } catch (e) {
        console.warn("Worker terminate hatası:", e);
      }
    });
    this.workerPool = [];
    this.availableWorkers = [];

    // Diğer kaynakları temizle
    this.tileCache.clear();
    this.requestQueue = [];
    this.canvasPool = [];
    console.log("DEM Terrain Provider destroyed");
  }
}
