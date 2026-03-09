import React, { useEffect, useRef, useState } from 'react';
import * as Cesium from 'cesium';
import 'cesium/Build/Cesium/Widgets/widgets.css';
import { geocode } from './services/geocoding';
import { 
  MapPin, Navigation, Play, Pause, Loader2, Globe, Languages, 
  Layers, ChevronLeft, ChevronRight, Plane, Car, Footprints, X, SlidersHorizontal 
} from 'lucide-react';

const TIANDITU_TK = '97f9870fb795ba80ef201d6edae71d73';

const getTiandituProvider = (layer: string) => {
  return new Cesium.UrlTemplateImageryProvider({
    url: `https://t{s}.tianditu.gov.cn/DataServer?T=${layer}_w&x={x}&y={y}&l={z}&tk=${TIANDITU_TK}`,
    subdomains: ['0', '1', '2', '3', '4', '5', '6', '7'],
    maximumLevel: 18,
  });
};

const getVehicleSvg = (mode: string) => {
  const fill = '%2306b6d4'; // Cyan 500
  const stroke = 'white';
  let path = '';
  if (mode === 'flight') {
    path = `<path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/>`;
  } else if (mode === 'drive') {
    path = `<path d="M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z"/>`;
  } else {
    path = `<path d="M12 2c1.1 0 2 .9 2 2s-.9 2-2 2-2-.9-2-2 .9-2 2-2zm9 7h-6v13h-2v-6h-2v6H9V9H3V7h18v2z"/>`;
  }
  return `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="${fill}" stroke="${stroke}" stroke-width="1">${path}</svg>`;
};

const dict = {
  en: {
    title: '3D Travel Path',
    origin: 'Origin',
    originPlaceholder: 'e.g., New York',
    destination: 'Destination',
    destPlaceholder: 'e.g., London',
    generate: 'Generate Path',
    generating: 'Generating...',
    mapStyle: 'Map Style',
    cesiumDefault: 'Cesium',
    tdtSat: 'TDT Sat',
    tdtMap: 'TDT Map',
    travelMode: 'Travel Mode',
    flight: 'Flight',
    drive: 'Drive',
    walk: 'Walk',
    errorLoc: 'Please enter both start and end locations.',
    errorGeo: 'Could not find coordinates for one or both locations.',
    showTimeline: 'Show Timeline',
  },
  zh: {
    title: '3D 旅行轨迹',
    origin: '出发地',
    originPlaceholder: '例如：北京',
    destination: '目的地',
    destPlaceholder: '例如：巴黎',
    generate: '生成轨迹',
    generating: '生成中...',
    mapStyle: '地图样式',
    cesiumDefault: '默认卫星图',
    tdtSat: '天地图卫星图',
    tdtMap: '天地图矢量图',
    travelMode: '出行方式',
    flight: '飞行',
    drive: '驾车',
    walk: '步行',
    errorLoc: '请输入出发地和目的地。',
    errorGeo: '无法获取一个或多个地点的坐标，请检查拼写。',
    showTimeline: '显示时间轴',
  }
};

export default function App() {
  const viewerRef = useRef<HTMLDivElement>(null);
  const viewerInstance = useRef<Cesium.Viewer | null>(null);
  const defaultLayerRef = useRef<Cesium.ImageryLayer | null>(null);
  
  // Timeline Refs
  const timelineTrackRef = useRef<HTMLDivElement>(null);
  const timelineFillRef = useRef<HTMLDivElement>(null);
  const timelineHandleRef = useRef<HTMLDivElement>(null);
  const tickListenerRef = useRef<Cesium.Event.RemoveCallback | null>(null);
  
  const [lang, setLang] = useState<'en' | 'zh'>('zh');
  const [mapStyle, setMapStyle] = useState<'cesium' | 'tdt-sat' | 'tdt-map'>('tdt-sat');
  const [travelMode, setTravelMode] = useState<'flight' | 'drive' | 'walk'>('flight');
  const [startLocation, setStartLocation] = useState('');
  const [endLocation, setEndLocation] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState('');
  const [isPanelOpen, setIsPanelOpen] = useState(true);

  // Playback State
  const [hasPath, setHasPath] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [routeInfo, setRouteInfo] = useState({ start: '', end: '' });
  const [isTimelineVisible, setIsTimelineVisible] = useState(true);

  const t = dict[lang];

  useEffect(() => {
    if (!viewerRef.current) return;

    const viewer = new Cesium.Viewer(viewerRef.current, {
      terrain: Cesium.Terrain.fromWorldTerrain(),
      animation: false,
      timeline: false,
      baseLayerPicker: false,
      geocoder: false,
      homeButton: false,
      infoBox: false,
      sceneModePicker: false,
      selectionIndicator: false,
      navigationHelpButton: false,
      navigationInstructionsInitiallyVisible: false,
      fullscreenButton: false,
      vrButton: false,
      shouldAnimate: true,
    });

    viewer.cesiumWidget.screenSpaceEventHandler.removeInputAction(Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK);
    
    viewer.camera.setView({
      destination: Cesium.Cartesian3.fromDegrees(105.0, 35.0, 10000000.0)
    });

    viewerInstance.current = viewer;
    defaultLayerRef.current = viewer.imageryLayers.get(0);

    return () => {
      if (tickListenerRef.current) {
        tickListenerRef.current();
      }
      viewer.destroy();
      viewerInstance.current = null;
    };
  }, []);

  useEffect(() => {
    const viewer = viewerInstance.current;
    if (!viewer) return;

    while (viewer.imageryLayers.length > 1) {
      viewer.imageryLayers.remove(viewer.imageryLayers.get(1));
    }

    if (mapStyle === 'cesium') {
      if (defaultLayerRef.current) defaultLayerRef.current.show = true;
    } else {
      if (defaultLayerRef.current) defaultLayerRef.current.show = false;
      if (mapStyle === 'tdt-sat') {
        viewer.imageryLayers.addImageryProvider(getTiandituProvider('img'));
        viewer.imageryLayers.addImageryProvider(getTiandituProvider('cia'));
      } else if (mapStyle === 'tdt-map') {
        viewer.imageryLayers.addImageryProvider(getTiandituProvider('vec'));
        viewer.imageryLayers.addImageryProvider(getTiandituProvider('cva'));
      }
    }
  }, [mapStyle]);

  const createPin = (color: string) => `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="${color.replace('#', '%23')}" stroke="white" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3" fill="white"/></svg>`;

  const handleGeneratePath = async () => {
    if (!startLocation || !endLocation) {
      setError(t.errorLoc);
      return;
    }

    setError('');
    setIsGenerating(true);

    try {
      const startCoords = await geocode(startLocation, lang);
      const endCoords = await geocode(endLocation, lang);

      if (!startCoords || !endCoords) {
        setError(t.errorGeo);
        setIsGenerating(false);
        return;
      }

      const viewer = viewerInstance.current;
      if (!viewer) return;

      viewer.entities.removeAll();
      if (tickListenerRef.current) {
        tickListenerRef.current();
        tickListenerRef.current = null;
      }

      const startCartographic = Cesium.Cartographic.fromDegrees(startCoords.lon, startCoords.lat);
      const endCartographic = Cesium.Cartographic.fromDegrees(endCoords.lon, endCoords.lat);

      const startName = startCoords.displayName.split(',')[0];
      const endName = endCoords.displayName.split(',')[0];

      viewer.entities.add({
        position: Cesium.Cartesian3.fromDegrees(startCoords.lon, startCoords.lat),
        billboard: {
          image: createPin('#10b981'),
          verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
          scale: 0.8,
        },
        label: {
          text: startName,
          font: 'bold 14pt "Inter", sans-serif',
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          fillColor: Cesium.Color.WHITE,
          outlineColor: Cesium.Color.BLACK,
          outlineWidth: 4,
          verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
          pixelOffset: new Cesium.Cartesian2(0, -40),
        }
      });

      viewer.entities.add({
        position: Cesium.Cartesian3.fromDegrees(endCoords.lon, endCoords.lat),
        billboard: {
          image: createPin('#ef4444'),
          verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
          scale: 0.8,
        },
        label: {
          text: endName,
          font: 'bold 14pt "Inter", sans-serif',
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          fillColor: Cesium.Color.WHITE,
          outlineColor: Cesium.Color.BLACK,
          outlineWidth: 4,
          verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
          pixelOffset: new Cesium.Cartesian2(0, -40),
        }
      });

      const geodesic = new Cesium.EllipsoidGeodesic(startCartographic, endCartographic);
      const distance = geodesic.surfaceDistance;
      
      const pathPositions: Cesium.Cartesian3[] = [];
      const numPoints = 200;
      
      // Adjust arc height based on travel mode
      const isGround = travelMode !== 'flight';
      const arcHeight = isGround ? distance * 0.02 : distance * 0.15; 

      for (let i = 0; i <= numPoints; i++) {
        const fraction = i / numPoints;
        const cartographic = geodesic.interpolateUsingFraction(fraction);
        const height = Math.sin(fraction * Math.PI) * arcHeight;
        pathPositions.push(
          Cesium.Cartesian3.fromRadians(cartographic.longitude, cartographic.latitude, height)
        );
      }

      viewer.entities.add({
        polyline: {
          positions: pathPositions,
          width: 2,
          material: new Cesium.PolylineDashMaterialProperty({
            color: Cesium.Color.WHITE.withAlpha(0.3),
            dashLength: 15.0,
          }),
        },
      });

      const startTime = Cesium.JulianDate.fromDate(new Date());
      
      // Adjust duration based on travel mode
      const baseDuration = Math.max(8, Math.min(40, distance / 80000)); 
      const duration = travelMode === 'walk' ? baseDuration * 2 : travelMode === 'drive' ? baseDuration * 1.5 : baseDuration;
      
      const stopTime = Cesium.JulianDate.addSeconds(startTime, duration, new Cesium.JulianDate());

      viewer.clock.startTime = startTime.clone();
      viewer.clock.stopTime = stopTime.clone();
      viewer.clock.currentTime = startTime.clone();
      viewer.clock.clockRange = Cesium.ClockRange.CLAMPED; 
      viewer.clock.multiplier = 1;
      viewer.clock.shouldAnimate = true;

      const positionProperty = new Cesium.SampledPositionProperty();
      const groundPositionProperty = new Cesium.SampledPositionProperty();
      
      for (let i = 0; i <= numPoints; i++) {
        const fraction = i / numPoints;
        const time = Cesium.JulianDate.addSeconds(startTime, fraction * duration, new Cesium.JulianDate());
        positionProperty.addSample(time, pathPositions[i]);
        
        const cartographic = geodesic.interpolateUsingFraction(fraction);
        groundPositionProperty.addSample(time, Cesium.Cartesian3.fromRadians(cartographic.longitude, cartographic.latitude, 0));
      }

      viewer.entities.add({
        availability: new Cesium.TimeIntervalCollection([
          new Cesium.TimeInterval({ start: startTime, stop: stopTime }),
        ]),
        position: groundPositionProperty,
        ellipse: {
          semiMinorAxis: distance * 0.05,
          semiMajorAxis: distance * 0.05,
          material: Cesium.Color.fromCssColorString('#06b6d4').withAlpha(0.15),
          outline: true,
          outlineColor: Cesium.Color.fromCssColorString('#06b6d4').withAlpha(0.6),
          outlineWidth: 2,
        }
      });

      // Dynamic camera distance based on total distance
      const viewDistance = Math.max(200000, distance * 0.4);

      const movingEntity = viewer.entities.add({
        availability: new Cesium.TimeIntervalCollection([
          new Cesium.TimeInterval({ start: startTime, stop: stopTime }),
        ]),
        position: positionProperty,
        viewFrom: new Cesium.Cartesian3(-viewDistance, -viewDistance, viewDistance * 0.8),
        billboard: {
          image: getVehicleSvg(travelMode),
          verticalOrigin: Cesium.VerticalOrigin.CENTER,
          scale: 0.8,
        },
        path: {
          resolution: 1,
          material: new Cesium.PolylineGlowMaterialProperty({
            glowPower: 0.2,
            taperPower: 0.5,
            color: Cesium.Color.fromCssColorString('#06b6d4'),
          }),
          width: 8,
          leadTime: 0,
          trailTime: duration * 0.4,
        },
      });

      viewer.trackedEntity = movingEntity;

      // Update UI State
      setHasPath(true);
      setIsPlaying(true);
      setRouteInfo({ start: startName, end: endName });

      // Sync custom timeline
      tickListenerRef.current = viewer.clock.onTick.addEventListener((clock) => {
        const total = Cesium.JulianDate.secondsDifference(stopTime, startTime);
        const current = Cesium.JulianDate.secondsDifference(clock.currentTime, startTime);
        const ratio = Math.max(0, Math.min(1, current / total));
        
        if (timelineFillRef.current) timelineFillRef.current.style.width = `${ratio * 100}%`;
        if (timelineHandleRef.current) timelineHandleRef.current.style.left = `${ratio * 100}%`;

        // Auto pause at the end
        if (ratio >= 1 && clock.shouldAnimate) {
          clock.shouldAnimate = false;
          setIsPlaying(false);
        }
      });

    } catch (err) {
      console.error(err);
      setError(t.errorGeo);
    } finally {
      setIsGenerating(false);
    }
  };

  const togglePlay = () => {
    if (!viewerInstance.current) return;
    const clock = viewerInstance.current.clock;
    
    // If at the end, restart from beginning
    const total = Cesium.JulianDate.secondsDifference(clock.stopTime, clock.startTime);
    const current = Cesium.JulianDate.secondsDifference(clock.currentTime, clock.startTime);
    if (current >= total) {
      clock.currentTime = clock.startTime.clone();
    }
    
    clock.shouldAnimate = !clock.shouldAnimate;
    setIsPlaying(clock.shouldAnimate);
  };

  const handleTimelineClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!viewerInstance.current || !timelineTrackRef.current) return;
    
    const rect = timelineTrackRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
    const ratio = x / rect.width;

    const clock = viewerInstance.current.clock;
    const total = Cesium.JulianDate.secondsDifference(clock.stopTime, clock.startTime);
    const newTime = Cesium.JulianDate.addSeconds(clock.startTime, total * ratio, new Cesium.JulianDate());
    
    clock.currentTime = newTime;
    
    // Auto-play when seeking if paused
    if (!isPlaying) {
      clock.shouldAnimate = true;
      setIsPlaying(true);
    }
  };

  return (
    <div className="relative w-full h-screen overflow-hidden bg-black font-sans">
      <div ref={viewerRef} className="absolute inset-0" />

      {/* Top Right Controls */}
      <div className="absolute top-6 right-6 flex gap-3 z-10">
        <button
          onClick={() => setLang(lang === 'en' ? 'zh' : 'en')}
          className="bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/20 rounded-full px-4 py-2 text-white text-sm font-medium flex items-center gap-2 transition-all shadow-lg cursor-pointer"
        >
          <Languages className="w-4 h-4" />
          {lang === 'en' ? '中文' : 'EN'}
        </button>
      </div>

      {/* Left Control Panel */}
      <div 
        className={`absolute top-6 left-6 w-80 bg-black/40 backdrop-blur-xl border border-white/10 rounded-3xl p-6 shadow-2xl z-10 text-white transition-transform duration-500 ease-in-out ${
          isPanelOpen ? 'translate-x-0' : '-translate-x-[calc(100%+24px)]'
        }`}
      >
        <h1 className="text-2xl font-bold mb-6 flex items-center gap-3 text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-blue-500">
          <Globe className="w-7 h-7 text-cyan-400" />
          {t.title}
        </h1>

        <div className="space-y-5">
          {/* Map Style Selector */}
          <div>
            <label className="block text-xs font-semibold text-white/50 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" />
              {t.mapStyle}
            </label>
            <div className="grid grid-cols-3 gap-2 bg-black/30 p-1 rounded-xl border border-white/5">
              {(['tdt-sat', 'tdt-map', 'cesium'] as const).map((style) => (
                <button
                  key={style}
                  onClick={() => setMapStyle(style)}
                  className={`py-2 text-xs font-medium rounded-lg transition-all cursor-pointer ${
                    mapStyle === style 
                      ? 'bg-white/20 text-white shadow-sm' 
                      : 'text-white/50 hover:text-white/80 hover:bg-white/5'
                  }`}
                >
                  {style === 'cesium' ? t.cesiumDefault : style === 'tdt-sat' ? t.tdtSat : t.tdtMap}
                </button>
              ))}
            </div>
          </div>

          <div className="h-px w-full bg-gradient-to-r from-transparent via-white/10 to-transparent my-2" />

          {/* Travel Mode Selector */}
          <div>
            <label className="block text-xs font-semibold text-white/50 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Navigation className="w-3.5 h-3.5" />
              {t.travelMode}
            </label>
            <div className="grid grid-cols-3 gap-2 bg-black/30 p-1 rounded-xl border border-white/5">
              {(['flight', 'drive', 'walk'] as const).map((mode) => (
                <button
                  key={mode}
                  onClick={() => setTravelMode(mode)}
                  className={`py-2 text-xs font-medium rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    travelMode === mode 
                      ? 'bg-white/20 text-white shadow-sm' 
                      : 'text-white/50 hover:text-white/80 hover:bg-white/5'
                  }`}
                >
                  {mode === 'flight' ? <Plane className="w-3.5 h-3.5"/> : mode === 'drive' ? <Car className="w-3.5 h-3.5"/> : <Footprints className="w-3.5 h-3.5"/>}
                  {mode === 'flight' ? t.flight : mode === 'drive' ? t.drive : t.walk}
                </button>
              ))}
            </div>
          </div>

          <div className="h-px w-full bg-gradient-to-r from-transparent via-white/10 to-transparent my-2" />

          <div>
            <label className="block text-xs font-semibold text-white/50 uppercase tracking-wider mb-2">
              {t.origin}
            </label>
            <div className="relative group">
              <div className="absolute left-3 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]" />
              <input
                type="text"
                value={startLocation}
                onChange={(e) => setStartLocation(e.target.value)}
                placeholder={t.originPlaceholder}
                className="w-full bg-white/5 border border-white/10 rounded-xl py-3 pl-9 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:bg-white/10 transition-all placeholder:text-white/20"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-white/50 uppercase tracking-wider mb-2">
              {t.destination}
            </label>
            <div className="relative group">
              <div className="absolute left-3 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.6)]" />
              <input
                type="text"
                value={endLocation}
                onChange={(e) => setEndLocation(e.target.value)}
                placeholder={t.destPlaceholder}
                className="w-full bg-white/5 border border-white/10 rounded-xl py-3 pl-9 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-red-500/50 focus:bg-white/10 transition-all placeholder:text-white/20"
              />
            </div>
          </div>

          {error && (
            <div className="text-red-300 text-xs bg-red-500/10 border border-red-500/20 rounded-xl p-3 flex items-start gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-red-400 mt-1 shrink-0" />
              {error}
            </div>
          )}

          <button
            onClick={handleGeneratePath}
            disabled={isGenerating}
            className="w-full mt-2 bg-gradient-to-r from-cyan-500 to-blue-500 hover:from-cyan-400 hover:to-blue-400 text-white font-semibold rounded-xl py-3.5 flex items-center justify-center gap-2 transition-all shadow-[0_0_20px_rgba(6,182,212,0.3)] hover:shadow-[0_0_25px_rgba(6,182,212,0.5)] disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:shadow-[0_0_20px_rgba(6,182,212,0.3)] cursor-pointer"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                {t.generating}
              </>
            ) : (
              <>
                <Navigation className="w-5 h-5" />
                {t.generate}
              </>
            )}
          </button>
        </div>
      </div>

      {/* Panel Toggle Button */}
      <button
        onClick={() => setIsPanelOpen(!isPanelOpen)}
        className={`absolute top-12 z-10 bg-black/40 backdrop-blur-xl border border-white/10 p-2.5 rounded-xl text-white hover:bg-white/20 transition-all duration-500 ease-in-out shadow-lg cursor-pointer ${
          isPanelOpen ? 'left-[360px]' : 'left-6'
        }`}
        title={isPanelOpen ? 'Hide Panel' : 'Show Panel'}
      >
        {isPanelOpen ? <ChevronLeft className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
      </button>

      {/* Stylized Floating Timeline */}
      <div 
        className={`absolute bottom-8 left-1/2 -translate-x-1/2 w-[500px] max-w-[90vw] bg-black/50 backdrop-blur-xl border border-white/10 rounded-2xl p-4 flex flex-col gap-3 shadow-[0_10px_40px_rgba(0,0,0,0.5)] z-20 transition-all duration-700 ease-out ${
          hasPath && isTimelineVisible ? 'translate-y-0 opacity-100' : 'translate-y-10 opacity-0 pointer-events-none'
        }`}
      >
        <button 
          onClick={() => setIsTimelineVisible(false)}
          className="absolute top-3 right-3 text-white/50 hover:text-white transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex justify-between items-center text-xs font-semibold text-white/70 px-1 uppercase tracking-wider pr-6">
          <span className="text-emerald-400">{routeInfo.start}</span>
          <span className="text-red-400">{routeInfo.end}</span>
        </div>
        
        <div className="flex items-center gap-4">
          <button 
            onClick={togglePlay} 
            className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-all cursor-pointer shrink-0"
          >
            {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-1" />}
          </button>
          
          <div 
            ref={timelineTrackRef}
            onClick={handleTimelineClick}
            className="relative flex-1 h-3 bg-white/10 rounded-full cursor-pointer group"
          >
            {/* Fill */}
            <div 
              ref={timelineFillRef}
              className="absolute top-0 left-0 h-full bg-gradient-to-r from-cyan-400 to-blue-500 rounded-full shadow-[0_0_15px_rgba(6,182,212,0.6)] pointer-events-none"
              style={{ width: '0%' }}
            />
            {/* Handle */}
            <div 
              ref={timelineHandleRef}
              className="absolute top-1/2 -translate-y-1/2 -ml-2.5 w-5 h-5 bg-white rounded-full shadow-[0_0_10px_rgba(255,255,255,0.8)] opacity-0 scale-50 group-hover:opacity-100 group-hover:scale-100 transition-all duration-200 pointer-events-none"
              style={{ left: '0%' }}
            />
          </div>
        </div>
      </div>

      {/* Show Timeline Button */}
      <button
        onClick={() => setIsTimelineVisible(true)}
        className={`absolute bottom-8 left-1/2 -translate-x-1/2 bg-black/50 backdrop-blur-xl border border-white/10 rounded-full px-5 py-2.5 text-white text-sm font-medium flex items-center gap-2 transition-all duration-500 ease-in-out shadow-[0_10px_40px_rgba(0,0,0,0.5)] z-20 cursor-pointer hover:bg-white/20 ${
          hasPath && !isTimelineVisible ? 'translate-y-0 opacity-100' : 'translate-y-10 opacity-0 pointer-events-none'
        }`}
      >
        <SlidersHorizontal className="w-4 h-4" />
        {t.showTimeline}
      </button>

    </div>
  );
}
