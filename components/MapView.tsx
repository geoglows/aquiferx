
import React, { useEffect, useRef, useMemo, useState, forwardRef, useImperativeHandle } from 'react';
import L from 'leaflet';
import { Search } from 'lucide-react';
import { Region, Aquifer, Well, Measurement, MapDisplay } from '../types';
import { isPointInGeoJSON } from '../utils/geo';
import { useRasterFrame } from '../contexts/RasterFrameContext';

// Esri's Calcite "basemap" glyph, the same one the RFS map button carries.
// Inlined rather than pulling in @esri/calcite-ui-icons for a single path.
const BasemapIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M23 13H13v10h10zm-9 9v-5h5v2h-2v1h2v2zm8 0h-2v-5h2zm0-6h-8v-2h8zM11 1H1v10h10zm-.519 7.085-.1-.008c-.133-.01-.252-.039-.381-.056V10H5.956c.019.067.043.13.058.2H4.981c-.023-.071-.062-.131-.089-.2H2V7.266l-.108-.046-.093-.035-.166-1.129.367.138V2h2.053a7 7 0 0 1-.094-.422l-.016-.1.989-.155.015.1c.007.04.042.254.126.577H10v5.014c.152.024.299.054.46.067l.1.008zm-.021-1.004.1.008-.079.996-.1-.008c-.133-.01-.252-.039-.381-.056C5.759 7.455 4.385 3.332 4.053 2a7 7 0 0 1-.094-.422l-.016-.1.989-.155.015.1c.007.04.042.254.126.577C5.42 3.328 6.603 6.488 10 7.014c.152.024.299.054.46.067M5.956 10c.019.067.043.13.058.2H4.981c-.023-.071-.062-.131-.089-.2A5.65 5.65 0 0 0 2 7.266l-.108-.046-.093-.035-.166-1.129.611.229c.14.052 2.995 1.168 3.712 3.715M23 9V1H13v10h10zm-1-7v6h-4V7h2V5h1V2zm-3 3v1h-5V4h3v1zm1-3v2h-2V2zm-6 0h3v1h-3zm0 8V7h3v2h5v1zM1 23h10V13H1zm1-1v-1.614A4.1 4.1 0 0 0 3.313 20a2.44 2.44 0 0 0 .6-1.413c.125-1.22.36-1.595 1.65-1.586a1.98 1.98 0 0 1 1.8 1.003c1.01.879 1.552 1.282 2.292 1.048a3 3 0 0 1 .345-.08V22zm8-8v3.937a9 9 0 0 0-.646.161c-.501.159-.765-.247-1.528-.99a2.74 2.74 0 0 0-2.224-1.066 2.54 2.54 0 0 0-2.39 1.045c-.306.453.01 1.248-.5 2.038a1.2 1.2 0 0 1-.712.192V14z" />
  </svg>
);

/** Well marker fill by how many measurements of the current data type a well has. App's legend uses the same values. */
export const WELL_COUNT_COLORS = { none: '#ef4444', one: '#6b7280', many: '#0000ff' };
/** With a model open (decision 111a): how the model filled each well, in the chart's colours */
export const MODEL_WELL_COLORS = { 'mc-lnn': '#3b82f6', simple: '#ef4444', none: '#9ca3af' };
const MODEL_WELL_LABELS = { 'mc-lnn': 'Filled by MC+LNN', simple: 'PCHIP and held readings only', none: 'Not in the model' };
export type ModelWellStatus = Map<string, 'mc-lnn' | 'simple'>;

const BASEMAPS = {
  'Topographic (Esri)': {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
    thumbnail: 'https://www.arcgis.com/sharing/rest/content/items/67372ff42cd145319639a99152b15bc3/info/thumbnail/ago_downloaded.png'
  },
  'Imagery (Esri)': {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
    thumbnail: 'https://www.arcgis.com/sharing/rest/content/items/10df2279f9684e4a9f6a7f08febac2a9/info/thumbnail/ago_downloaded.png'
  },
  'Streets (Esri)': {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
    thumbnail: 'https://www.arcgis.com/sharing/rest/content/items/3b93337983e9436f8db950e38a8629af/info/thumbnail/ago_downloaded.png'
  },
  'Light Gray (Esri)': {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
    thumbnail: 'https://www.arcgis.com/sharing/rest/content/items/8b3d38c0819547faa83f7b7aca80bd76/info/thumbnail/ago_downloaded.png'
  },
  'Dark Gray (Esri)': {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
    thumbnail: 'https://www.arcgis.com/sharing/rest/content/items/358ec1e175ea41c3bf5c68f0da11ae2b/info/thumbnail/ago_downloaded.png'
  },
  'Terrain (Esri)': {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Terrain_Base/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
    thumbnail: 'https://www.arcgis.com/sharing/rest/content/items/c61ad8ab017d49e1a82f580ee1298571/info/thumbnail/ago_downloaded.png'
  },
  // Offered but not the default: OpenStreetMap's tile servers are volunteer-run, and their
  // usage policy discourages apps from relying on them for heavy traffic
  'OpenStreetMap': {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    thumbnail: 'https://www.arcgis.com/sharing/rest/content/items/b834a68d7a484c5fb473d4ba90571f26/info/thumbnail/ago_downloaded.png'
  }
};

interface MapViewProps {
  regions: Region[];
  aquifers: Aquifer[];
  wells: Well[];
  measurements: Measurement[];
  selectedRegion: Region | null;
  selectedAquifer: Aquifer | null;
  selectedWells: Well[];
  selectedDataType?: string;
  wellColors?: Map<string, string> | null;
  aquiferColors?: Map<string, string> | null;
  /** The open model's wells and how each was filled; wells missing from it are not in the model. Null with no model open. */
  modelWellStatus?: ModelWellStatus | null;
  // Eligible-well time ranges for the active raster (null when the
  // Active Wells toggle is off). The per-frame active set is derived
  // here from the playback-frame context.
  wellTimeRanges?: Map<string, [number, number]> | null;
  onRegionClick: (r: Region) => void;
  onAquiferClick: (a: Aquifer) => void;
  onWellClick: (w: Well, shiftKey: boolean) => void;
  onWellBoxSelect: (wells: Well[]) => void;
  display: MapDisplay;
  onDisplayChange: (patch: Partial<MapDisplay>) => void;
  onDateFilterChange?: (filter: { minYear: number; maxYear: number } | null) => void;
}

export interface MapViewHandle {
  getMap(): L.Map | null;
}

// A region or aquifer with an empty or missing outline has infinite or NaN
// bounds, and one that is a single point has no extent; Leaflet throws when
// fitting the view to either.
const hasArea = (b: [number, number, number, number]) =>
  b.every(Number.isFinite) && (b[2] > b[0] || b[3] > b[1]);

const MapView = forwardRef<MapViewHandle, MapViewProps>(({
  regions,
  aquifers,
  wells,
  measurements,
  selectedRegion,
  selectedAquifer,
  selectedWells,
  selectedDataType = 'wte',
  wellColors,
  aquiferColors,
  modelWellStatus,
  wellTimeRanges,
  onRegionClick,
  onAquiferClick,
  onWellClick,
  onWellBoxSelect,
  display,
  onDisplayChange,
  onDateFilterChange
}, ref) => {
  // Per-frame active wells: frame date tested against precomputed ranges.
  // Reading the frame from context here (instead of receiving the active
  // set from App) keeps the 500ms playback tick from re-rendering App.
  const rasterFrame = useRasterFrame();
  const rasterActiveWellIds = useMemo<Set<string> | null>(() => {
    if (!wellTimeRanges || !rasterFrame) return null;
    const active = new Set<string>();
    for (const [wellId, [minT, maxT]] of wellTimeRanges) {
      if (rasterFrame.dateTs >= minT && rasterFrame.dateTs <= maxT) active.add(wellId);
    }
    return active;
  }, [wellTimeRanges, rasterFrame]);

  // Per-well stats for the active data type (keyed by
  // regionId:aquiferId:wellId), computed in ONE pass — counts, the default
  // filter year, and the date filter all derive from this instead of each
  // re-scanning the full measurements array (the date filter did so on
  // every year keystroke)
  const wellStats = useMemo(() => {
    const stats = new Map<string, { count: number; minTs: number; maxTs: number }>();
    for (const m of measurements) {
      if (m.dataType !== selectedDataType) continue;
      const key = `${m.regionId}:${m.aquiferId}:${m.wellId}`;
      const ts = new Date(m.date).getTime();
      const s = stats.get(key);
      if (s) {
        s.count++;
        if (!isNaN(ts)) {
          if (ts < s.minTs) s.minTs = ts;
          if (ts > s.maxTs) s.maxTs = ts;
        }
      } else {
        stats.set(key, {
          count: 1,
          minTs: isNaN(ts) ? Infinity : ts,
          maxTs: isNaN(ts) ? -Infinity : ts,
        });
      }
    }
    return stats;
  }, [measurements, selectedDataType]);

  const wellMeasurementCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const [key, s] of wellStats) counts.set(key, s.count);
    return counts;
  }, [wellStats]);

  const mapRef = useRef<L.Map | null>(null);

  useImperativeHandle(ref, () => ({
    getMap: () => mapRef.current,
  }), []);
  const basemapLayerRef = useRef<L.TileLayer | null>(null);
  const regionLayerRef = useRef<L.FeatureGroup | null>(null);
  const aquiferLayerRef = useRef<L.FeatureGroup | null>(null);
  const wellLayerRef = useRef<L.FeatureGroup | null>(null);
  const wellLabelLayerRef = useRef<L.FeatureGroup | null>(null);
  const aquiferLabelLayerRef = useRef<L.FeatureGroup | null>(null);

  const visibleWellsRef = useRef<Well[]>([]);
  const prevSelectedAquiferIdRef = useRef<string | null>(null);
  const prevSelectedRegionIdRef = useRef<string | null>(null);

  // What the map was last framed on (all regions, a region or an aquifer), kept
  // as a function so it can refit for the map's current size, and whether the
  // user has moved the map since. The chart panel opening shrinks the map;
  // refitting then keeps the framed area in view without undoing a zoom the
  // user made.
  const frameRef = useRef<((animate: boolean) => void) | null>(null);
  const userMovedRef = useRef(false);
  const programmaticMoveRef = useRef(false);
  const programmaticTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const frameView = (fit: (animate: boolean) => void, animate: boolean) => {
    frameRef.current = fit;
    userMovedRef.current = false;
    programmaticMoveRef.current = true;
    // moveend clears the flag; the timer covers a fit that does not move the map at all
    clearTimeout(programmaticTimerRef.current);
    programmaticTimerRef.current = setTimeout(() => { programmaticMoveRef.current = false; }, animate ? 2500 : 300);
    fit(animate);
  };
  const wellJustClickedRef = useRef(false);
  const mouseDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const aquifersRef = useRef(aquifers);
  aquifersRef.current = aquifers;
  const regionsRef = useRef(regions);
  regionsRef.current = regions;
  const selectedRegionRef = useRef(selectedRegion);
  selectedRegionRef.current = selectedRegion;
  const selectedAquiferRef = useRef(selectedAquifer);
  selectedAquiferRef.current = selectedAquifer;
  const onWellBoxSelectRef = useRef(onWellBoxSelect);
  onWellBoxSelectRef.current = onWellBoxSelect;
  const onRegionClickRef = useRef(onRegionClick);
  onRegionClickRef.current = onRegionClick;
  const onAquiferClickRef = useRef(onAquiferClick);
  onAquiferClickRef.current = onAquiferClick;

  const [currentBasemap, setCurrentBasemap] = useState<keyof typeof BASEMAPS>('Topographic (Esri)');
  const [isBasemapMenuOpen, setIsBasemapMenuOpen] = useState(false);
  const basemapRef = useRef<HTMLDivElement>(null);

  // Dismiss the basemap menu the way RFS's does: a click anywhere outside it,
  // or Escape. Bound only while the menu is open, so a closed picker costs the
  // map nothing on every click.
  useEffect(() => {
    if (!isBasemapMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!basemapRef.current?.contains(e.target as Node)) setIsBasemapMenuOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsBasemapMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isBasemapMenuOpen]);
  const {
    minObs, showAquiferNames, showAquiferIds, showWellIds, showWellNames, showWells,
    filterDates: filterDatesEnabled, filterMinYear, filterMaxYear, labelFontSize,
  } = display;
  // "Applied" values only update when input reaches 4 digits — avoids flicker mid-edit
  const [appliedMinYear, setAppliedMinYear] = useState<number | null>(null);
  const [appliedMaxYear, setAppliedMaxYear] = useState<number | null>(null);
  const filterDatesInitialized = useRef(false);

  // Compute default date filter bounds from per-well stats
  const defaultFilterMinYear = useMemo(() => {
    let earliest = Infinity;
    for (const [, s] of wellStats) {
      if (s.minTs < earliest) earliest = s.minTs;
    }
    return isFinite(earliest) ? new Date(earliest).getFullYear() : new Date().getFullYear();
  }, [wellStats]);

  // Update applied values only when input is a valid 4-digit year
  useEffect(() => {
    if (filterMinYear.length === 4) {
      const y = parseInt(filterMinYear);
      if (!isNaN(y)) setAppliedMinYear(y);
    }
  }, [filterMinYear]);
  useEffect(() => {
    if (filterMaxYear.length === 4) {
      const y = parseInt(filterMaxYear);
      if (!isNaN(y)) setAppliedMaxYear(y);
    }
  }, [filterMaxYear]);

  // Initialize date filter inputs with defaults when first enabled
  useEffect(() => {
    if (filterDatesEnabled && !filterDatesInitialized.current) {
      filterDatesInitialized.current = true;
      const patch: Partial<MapDisplay> = {};
      if (!filterMinYear) {
        patch.filterMinYear = String(defaultFilterMinYear);
        setAppliedMinYear(defaultFilterMinYear);
      }
      if (!filterMaxYear) {
        const curYear = new Date().getFullYear();
        patch.filterMaxYear = String(curYear);
        setAppliedMaxYear(curYear);
      }
      if (Object.keys(patch).length) onDisplayChange(patch);
    }
    if (!filterDatesEnabled) {
      filterDatesInitialized.current = false;
    }
  }, [filterDatesEnabled]);

  // Wells that pass the date filter: at least one measurement of this data type inside the years. A well measured
  // before and after them but not during them is left out.
  const dateFilterPassingWells = useMemo(() => {
    if (!filterDatesEnabled || (appliedMinYear == null && appliedMaxYear == null)) return null;
    const filterMin = appliedMinYear != null ? new Date(appliedMinYear, 0, 1).getTime() : -Infinity;
    const filterMax = appliedMaxYear != null ? new Date(appliedMaxYear, 11, 31, 23, 59, 59, 999).getTime() : Infinity;
    const passing = new Set<string>();
    for (const m of measurements) {
      if (m.dataType !== selectedDataType) continue;
      const ts = new Date(m.date).getTime();
      if (ts >= filterMin && ts <= filterMax) passing.add(`${m.regionId}:${m.aquiferId}:${m.wellId}`);
    }
    return passing;
  }, [measurements, selectedDataType, filterDatesEnabled, appliedMinYear, appliedMaxYear]);

  // Notify parent of date filter changes
  useEffect(() => {
    if (filterDatesEnabled && (appliedMinYear != null || appliedMaxYear != null)) {
      onDateFilterChange?.({
        minYear: appliedMinYear ?? 1,
        maxYear: appliedMaxYear ?? 9999,
      });
    } else {
      onDateFilterChange?.(null);
    }
  }, [filterDatesEnabled, appliedMinYear, appliedMaxYear, onDateFilterChange]);

  // Toggle well layer visibility on the map
  useEffect(() => {
    if (!mapRef.current) return;
    if (showWells) {
      if (wellLayerRef.current && !mapRef.current.hasLayer(wellLayerRef.current)) {
        wellLayerRef.current.addTo(mapRef.current);
      }
      if (wellLabelLayerRef.current && !mapRef.current.hasLayer(wellLabelLayerRef.current)) {
        wellLabelLayerRef.current.addTo(mapRef.current);
      }
    } else {
      if (wellLayerRef.current && mapRef.current.hasLayer(wellLayerRef.current)) {
        wellLayerRef.current.removeFrom(mapRef.current);
      }
      if (wellLabelLayerRef.current && mapRef.current.hasLayer(wellLabelLayerRef.current)) {
        wellLabelLayerRef.current.removeFrom(mapRef.current);
      }
    }
  }, [showWells]);

  // Box-drag selection state
  // Well search state
  const [wellSearchQuery, setWellSearchQuery] = useState('');
  const [wellSearchFocused, setWellSearchFocused] = useState(false);
  const [wellSearchHighlight, setWellSearchHighlight] = useState(-1);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchDropdownRef = useRef<HTMLDivElement>(null);

  const wellSearchMatches = useMemo(() => {
    if (!wellSearchQuery.trim() || !selectedAquifer) return [];
    const q = wellSearchQuery.toLowerCase();
    return visibleWellsRef.current
      .filter(w => w.name.toLowerCase().includes(q) || w.id.toLowerCase().includes(q))
      .slice(0, 8);
  }, [wellSearchQuery, selectedAquifer, wells, minObs, dateFilterPassingWells]);

  const flashWellRef = useRef<L.Marker | null>(null);

  const selectSearchedWell = (well: Well) => {
    onWellClick(well, false);
    const map = mapRef.current;
    if (map) {
      // Remove any previous flash marker
      if (flashWellRef.current) {
        flashWellRef.current.remove();
        flashWellRef.current = null;
      }

      // Delay flyTo so layout settles after chart panel appears
      requestAnimationFrame(() => {
        map.invalidateSize();
        map.flyTo([well.lat, well.lng], Math.max(map.getZoom(), 14), { duration: 1 });

        // Add a pulsing ring after the fly animation settles
        setTimeout(() => {
          if (!mapRef.current) return;
          const flash = L.marker([well.lat, well.lng], {
            interactive: false,
            icon: L.divIcon({
              className: '',
              html: `<div class="well-search-pulse"></div>`,
              iconSize: [0, 0],
              iconAnchor: [0, 0],
            }),
          }).addTo(mapRef.current);
          flashWellRef.current = flash;
          setTimeout(() => { flash.remove(); flashWellRef.current = null; }, 1200);
        }, 1100);
      });
    }
    setWellSearchQuery('');
    setWellSearchFocused(false);
    setWellSearchHighlight(-1);
    searchInputRef.current?.blur();
  };

  // Clear search when aquifer changes
  useEffect(() => {
    setWellSearchQuery('');
    setWellSearchHighlight(-1);
  }, [selectedAquifer]);

  const [shiftHeld, setShiftHeld] = useState(false);
  const [boxDrag, setBoxDrag] = useState<{ startX: number; startY: number; curX: number; curY: number } | null>(null);

  useEffect(() => {
    if (!mapRef.current) {
      mapRef.current = L.map('map-container', { boxZoom: false, zoomSnap: 0.25, zoomDelta: 0.5 }).setView([39, -98], 4);

      // Any move the app did not start (drag, wheel, zoom buttons, search) means the
      // user has their own view, which a later refit must not undo
      mapRef.current.on('movestart', () => { if (!programmaticMoveRef.current) userMovedRef.current = true; });
      mapRef.current.on('moveend', () => { programmaticMoveRef.current = false; });

      // Frame button under + and -: back to the open aquifer, region, or all regions
      const FrameControl = L.Control.extend({
        onAdd() {
          const bar = L.DomUtil.create('div', 'leaflet-bar leaflet-control');
          const a = L.DomUtil.create('a', '', bar);
          a.href = '#';
          a.title = 'Zoom to fit what is open';
          a.setAttribute('role', 'button');
          a.setAttribute('aria-label', 'Zoom to fit');
          a.style.display = 'flex';
          a.style.alignItems = 'center';
          a.style.justifyContent = 'center';
          a.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/></svg>';
          L.DomEvent.disableClickPropagation(bar);
          L.DomEvent.on(a, 'click', e => {
            L.DomEvent.preventDefault(e);
            if (frameRef.current) frameView(frameRef.current, true);
          });
          return bar;
        },
      });
      new FrameControl({ position: 'topleft' }).addTo(mapRef.current);

      const basemap = BASEMAPS[currentBasemap];
      basemapLayerRef.current = L.tileLayer(basemap.url, {
        attribution: basemap.attribution
      }).addTo(mapRef.current);

      regionLayerRef.current = L.featureGroup().addTo(mapRef.current);
      aquiferLayerRef.current = L.featureGroup().addTo(mapRef.current);
      aquiferLabelLayerRef.current = L.featureGroup().addTo(mapRef.current);
      wellLayerRef.current = L.featureGroup().addTo(mapRef.current);
      wellLabelLayerRef.current = L.featureGroup().addTo(mapRef.current);

      // Track mousedown position to distinguish clicks from drags/pans
      const map = mapRef.current;
      map.getContainer().addEventListener('mousedown', (evt: MouseEvent) => {
        mouseDownPosRef.current = { x: evt.clientX, y: evt.clientY };
      });

      // Single native DOM click handler for all map background clicks.
      // Well markers stop native propagation, so this only fires for non-well clicks.
      map.getContainer().addEventListener('click', (evt: MouseEvent) => {
        if (wellJustClickedRef.current) return;
        // Ignore drag/pan gestures — only handle clicks where mouse barely moved
        const down = mouseDownPosRef.current;
        if (down) {
          const dx = evt.clientX - down.x;
          const dy = evt.clientY - down.y;
          if (dx * dx + dy * dy > 25) return; // >5px movement = drag
        }
        const latlng = map.mouseEventToLatLng(evt);
        const { lat, lng } = latlng;
        const curRegion = selectedRegionRef.current;
        const curAquifer = selectedAquiferRef.current;

        if (curAquifer && curRegion) {
          // Aquifer is selected — determine what was clicked
          let clickedAquifer: Aquifer | null = null;
          for (const a of aquifersRef.current) {
            if (isPointInGeoJSON(lat, lng, a.geojson)) { clickedAquifer = a; break; }
          }
          if (clickedAquifer) {
            if (clickedAquifer.id !== curAquifer.id) {
              onAquiferClickRef.current(clickedAquifer);
            } else {
              // Same aquifer — just clear wells
              onWellBoxSelectRef.current([]);
            }
          } else if (isPointInGeoJSON(lat, lng, curRegion.geojson)) {
            // Inside region but outside all aquifers → deselect aquifer
            onRegionClickRef.current(curRegion);
          } else {
            // Check other regions
            let clickedRegion: Region | null = null;
            for (const r of regionsRef.current) {
              if (r.id !== curRegion.id && isPointInGeoJSON(lat, lng, r.geojson)) { clickedRegion = r; break; }
            }
            if (clickedRegion) onRegionClickRef.current(clickedRegion);
            else onWellBoxSelectRef.current([]);
          }
        } else if (curRegion) {
          // Region selected, no aquifer — check for aquifer or other region click
          let clickedAquifer: Aquifer | null = null;
          for (const a of aquifersRef.current) {
            if (isPointInGeoJSON(lat, lng, a.geojson)) { clickedAquifer = a; break; }
          }
          if (clickedAquifer) {
            onAquiferClickRef.current(clickedAquifer);
          } else if (isPointInGeoJSON(lat, lng, curRegion.geojson)) {
            // Inside the open region but outside its aquifers: stay, even where another region overlaps
            onWellBoxSelectRef.current([]);
          } else {
            let clickedRegion: Region | null = null;
            for (const r of regionsRef.current) {
              if (r.id !== curRegion.id && isPointInGeoJSON(lat, lng, r.geojson)) { clickedRegion = r; break; }
            }
            if (clickedRegion) onRegionClickRef.current(clickedRegion);
            else onWellBoxSelectRef.current([]);
          }
        } else {
          // No region selected — check for region click
          let clickedRegion: Region | null = null;
          for (const r of regionsRef.current) {
            if (isPointInGeoJSON(lat, lng, r.geojson)) { clickedRegion = r; break; }
          }
          if (clickedRegion) onRegionClickRef.current(clickedRegion);
          else onWellBoxSelectRef.current([]);
        }
      });
    }
  }, []);

  // Leaflet loads tiles only for the size it last measured, and the container
  // changes size without a window resize: the layout settling after load, the
  // chart panel opening and closing, the split being dragged. Without this a
  // part of the map stays blank grey.
  // Debounced, so a refit never lands in the middle of a fly animation (which
  // leaves the final view's tiles unrequested), only after the size settles.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        map.invalidateSize({ pan: false });
        // Keep the framed area in view, unless the user has moved the map since
        if (frameRef.current && !userMovedRef.current) frameView(frameRef.current, false);
      }, 200);
    });
    observer.observe(map.getContainer());
    return () => { clearTimeout(timer); observer.disconnect(); };
  }, []);

  // Handle basemap changes
  const changeBasemap = (name: keyof typeof BASEMAPS) => {
    if (!mapRef.current) return;

    if (basemapLayerRef.current) {
      mapRef.current.removeLayer(basemapLayerRef.current);
    }

    const basemap = BASEMAPS[name];
    basemapLayerRef.current = L.tileLayer(basemap.url, {
      attribution: basemap.attribution
    }).addTo(mapRef.current);

    // Move basemap to back so other layers stay on top
    basemapLayerRef.current.bringToBack();

    setCurrentBasemap(name);
  };

  // Update Region Layer
  useEffect(() => {
    if (!regionLayerRef.current || !mapRef.current) return;
    regionLayerRef.current.clearLayers();

    regions.forEach(r => {
      const isSelected = selectedRegion?.id === r.id;
      const layer = L.geoJSON(r.geojson, {
        interactive: false,
        style: {
          color: isSelected ? '#2563eb' : '#94a3b8',
          weight: isSelected ? 3 : 1,
          fillOpacity: isSelected ? 0.05 : 0.1,
          fillColor: '#2563eb'
        },
      });
      regionLayerRef.current?.addLayer(layer);
    });

    const bounded = regions.filter(r => hasArea(r.bounds));
    if (!selectedRegion && bounded.length > 0) {
      const allBounds = L.latLngBounds(
        bounded.map(r => [
          L.latLng(r.bounds[0], r.bounds[1]),
          L.latLng(r.bounds[2], r.bounds[3])
        ]).flat()
      );
      if (allBounds.isValid()) {
        const map = mapRef.current;
        frameView(animate => {
          const zoom = Math.max(map.getBoundsZoom(allBounds, false, L.point(20, 20)), 2.5);
          map.setView(allBounds.getCenter(), zoom, { animate });
        }, false);
      }
    }
  }, [regions, selectedRegion]);

  // Build aquifer polygon layers — geometry only changes with the
  // region's aquifer list. Selection/trend styling is applied via
  // setStyle in the effect below: rebuilding L.geoJSON layers on every
  // selection froze the UI for seconds on regions with detailed
  // boundaries (Arizona: 54 basins, ~225k vertices).
  const aquiferLayerMapRef = useRef<Map<string, L.GeoJSON>>(new Map());

  useEffect(() => {
    if (!aquiferLayerRef.current || !mapRef.current) return;
    aquiferLayerRef.current.clearLayers();
    aquiferLayerMapRef.current.clear();
    if (!selectedRegion) return;

    aquifers.forEach(a => {
      const layer = L.geoJSON(a.geojson, { interactive: false });
      aquiferLayerMapRef.current.set(a.id, layer);
      aquiferLayerRef.current!.addLayer(layer);
    });
  }, [aquifers, selectedRegion]);

  // Restyle on selection / trend-color change (cheap — no geometry rebuild)
  useEffect(() => {
    aquiferLayerMapRef.current.forEach((layer, id) => {
      const isSelected = selectedAquifer?.id === id;
      const trendColor = aquiferColors?.get(id);
      layer.setStyle({
        color: isSelected ? '#6366f1' : trendColor ? '#000000' : '#475569',
        weight: isSelected ? 5 : trendColor ? 3 : 2,
        fillOpacity: isSelected ? 0 : trendColor ? 0.45 : 0.15,
        fillColor: trendColor || '#64748b'
      });
    });
  }, [aquifers, selectedRegion, selectedAquifer, aquiferColors]);

  // Fly to the region when it changes or its aquifer is deselected
  // (split out of the layer-build effect so selection changes don't
  // rebuild geometry)
  useEffect(() => {
    if (!mapRef.current) return;
    if (selectedRegion) {
      const regionChanged = selectedRegion.id !== prevSelectedRegionIdRef.current;
      const aquiferDeselected = !selectedAquifer && prevSelectedAquiferIdRef.current !== null;
      if ((regionChanged || aquiferDeselected) && !selectedAquifer && hasArea(selectedRegion.bounds)) {
        const rBounds = L.latLngBounds(
          [selectedRegion.bounds[0], selectedRegion.bounds[1]],
          [selectedRegion.bounds[2], selectedRegion.bounds[3]]
        );
        const map = mapRef.current;
        frameView(animate => animate
          ? map.flyToBounds(rBounds, { padding: [20, 20], duration: 1.5 })
          : map.fitBounds(rBounds, { padding: [20, 20], animate: false }), true);
      }
      prevSelectedRegionIdRef.current = selectedRegion.id;
    } else {
      prevSelectedRegionIdRef.current = null;
    }
  }, [selectedRegion, selectedAquifer]);

  // Aquifer name labels (separate from polygons so font size changes don't rebuild polygons)
  useEffect(() => {
    aquiferLabelLayerRef.current?.clearLayers();
    if ((!showAquiferNames && !showAquiferIds) || !selectedRegion) return;

    aquifers.forEach(a => {
      if (selectedAquifer?.id === a.id) return;
      const [lat, lng] = a.labelPoint;
      const aFontSize = Math.round(labelFontSize * 1.2);
      const labelText = showAquiferNames && showAquiferIds
        ? `${a.name} (${a.id})`
        : showAquiferNames ? a.name : a.id;
      const label = L.marker([lat, lng], {
        icon: L.divIcon({
          className: '',
          html: `<div style="white-space:nowrap;font-size:${aFontSize}px;color:#fff;text-shadow:0 0 3px #000,0 0 6px #000;pointer-events:none;font-weight:600;text-align:center">${labelText}</div>`,
          iconSize: [400, 20],
          iconAnchor: [200, 10],
        }),
        interactive: false,
      });
      aquiferLabelLayerRef.current?.addLayer(label);
    });
  }, [aquifers, selectedRegion, selectedAquifer, showAquiferNames, showAquiferIds, labelFontSize]);

  // Build well markers — only when wells/aquifer/filter changes, NOT on selection change
  const wellMarkerMapRef = useRef<Map<string, L.CircleMarker>>(new Map());

  // Wells drawn on top of each other (nested wells): a click on them opens a
  // list to pick from, at the click's position in the map
  const [wellPicker, setWellPicker] = useState<{ x: number; y: number; wells: Well[] } | null>(null);
  const OVERLAP_PX = 8;
  const wellsUnderPoint = (pt: L.Point): Well[] => {
    const map = mapRef.current;
    if (!map) return [];
    return visibleWellsRef.current.filter(o => map.latLngToContainerPoint(L.latLng(o.lat, o.lng)).distanceTo(pt) <= OVERLAP_PX);
  };
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !wellPicker) return;
    const close = () => setWellPicker(null);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    map.on('movestart zoomstart click', close);
    document.addEventListener('keydown', onKey);
    return () => { map.off('movestart zoomstart click', close); document.removeEventListener('keydown', onKey); };
  }, [wellPicker]);
  useEffect(() => { setWellPicker(null); }, [wells, selectedAquifer]);

  useEffect(() => {
    if (!wellLayerRef.current || !mapRef.current) return;
    wellLayerRef.current.clearLayers();
    wellMarkerMapRef.current.clear();

    const visible: Well[] = [];
    if (selectedAquifer) {
      wells.forEach(w => {
        const wellKey = `${w.regionId}:${w.aquiferId}:${w.id}`;
        const measurementCount = wellMeasurementCounts.get(wellKey) || 0;
        if (measurementCount < minObs) return;
        if (dateFilterPassingWells && !dateFilterPassingWells.has(wellKey)) return;
        visible.push(w);
        const trendColor = wellColors?.get(w.id);
        const modelKey = modelWellStatus ? modelWellStatus.get(w.id) ?? 'none' : null;
        const defaultColor = modelKey ? MODEL_WELL_COLORS[modelKey]
          : measurementCount === 0 ? WELL_COUNT_COLORS.none
          : measurementCount === 1 ? WELL_COUNT_COLORS.one
          : WELL_COUNT_COLORS.many;
        const marker = L.circleMarker([w.lat, w.lng], {
          radius: 6,
          fillColor: trendColor || defaultColor,
          color: trendColor ? '#000000' : '#ffffff',
          weight: 1,
          opacity: 1,
          fillOpacity: 0.9
        });
        const unit = selectedRegion?.lengthUnit ? ` ${selectedRegion.lengthUnit}` : '';
        // Content is a function, so the count of wells drawn under this one
        // is taken when the popup opens, at the zoom of the moment
        marker.bindTooltip(() => {
          const map = mapRef.current;
          const others = map ? wellsUnderPoint(map.latLngToContainerPoint(L.latLng(w.lat, w.lng))).length - 1 : 0;
          return `Well: ${w.name}<br/>ID: ${w.id}${w.gse ? `<br/>GSE: ${w.gse}${unit}` : ''}${w.depth != null ? `<br/>Well depth: ${w.depth}${unit}` : ''}<br/>Observations: ${measurementCount}`
            + (modelKey ? `<br/>${MODEL_WELL_LABELS[modelKey]}` : '')
            + (others > 0 ? `<br/><i>${others} more well${others === 1 ? '' : 's'} here; click to choose</i>` : '');
        }, { direction: 'top' });
        marker.on('click', (e) => {
          // Stop the native DOM event from reaching the map container
          const ne = (e as any).originalEvent;
          if (ne) ne.stopPropagation();
          // Backup flag in case native stopPropagation doesn't prevent the container listener
          wellJustClickedRef.current = true;
          setTimeout(() => { wellJustClickedRef.current = false; }, 50);
          const shiftKey = ne?.shiftKey ?? false;
          const under = shiftKey ? [] : wellsUnderPoint((e as L.LeafletMouseEvent).containerPoint);
          if (under.length > 1) {
            const pt = (e as L.LeafletMouseEvent).containerPoint;
            marker.closeTooltip();
            setWellPicker({ x: pt.x, y: pt.y, wells: under });
            return;
          }
          setWellPicker(null);
          onWellClick(w, shiftKey);
        });
        wellLayerRef.current?.addLayer(marker);
        wellMarkerMapRef.current.set(w.id, marker);
      });

      const aquiferChanged = selectedAquifer.id !== prevSelectedAquiferIdRef.current;
      if (aquiferChanged && hasArea(selectedAquifer.bounds)) {
        const aBounds = L.latLngBounds(
          [selectedAquifer.bounds[0], selectedAquifer.bounds[1]],
          [selectedAquifer.bounds[2], selectedAquifer.bounds[3]]
        );
        const map = mapRef.current;
        frameView(animate => animate
          ? map.flyToBounds(aBounds, { padding: [20, 20], duration: 1 })
          : map.fitBounds(aBounds, { padding: [20, 20], animate: false }), true);
      }
      prevSelectedAquiferIdRef.current = selectedAquifer.id;
    } else {
      prevSelectedAquiferIdRef.current = null;
    }
    visibleWellsRef.current = visible;
  }, [wells, selectedAquifer, wellMeasurementCounts, minObs, dateFilterPassingWells, wellColors, modelWellStatus, selectedRegion?.lengthUnit]);

  // Update marker styles when selection or raster active wells change — no clearing/recreation
  useEffect(() => {
    const selectedIds = new Set(selectedWells.map(w => w.id));
    const wellKeyMap = new Map(wells.map(w => [w.id, `${w.regionId}:${w.aquiferId}:${w.id}`]));
    wellMarkerMapRef.current.forEach((marker, wellId) => {
      const isSelected = selectedIds.has(wellId);
      const hasTrend = wellColors?.has(wellId);
      // Raster mode: green = active contributor, dark gray = not contributing
      const rasterFill = rasterActiveWellIds
        ? (rasterActiveWellIds.has(wellId) ? '#22c55e' : '#4b5563')
        : null;
      const measurementCount = wellMeasurementCounts.get(wellKeyMap.get(wellId) || '') || 0;
      const defaultFill = modelWellStatus ? MODEL_WELL_COLORS[modelWellStatus.get(wellId) ?? 'none']
        : measurementCount === 0 ? WELL_COUNT_COLORS.none
        : measurementCount === 1 ? WELL_COUNT_COLORS.one
        : WELL_COUNT_COLORS.many;
      marker.setStyle({
        radius: isSelected ? 8 : 6,
        fillColor: hasTrend ? wellColors!.get(wellId)! : rasterFill || defaultFill,
        color: isSelected ? '#f59e0b' : hasTrend ? '#000000' : '#ffffff',
        weight: isSelected ? 2 : 1,
      });
    });
  }, [selectedWells, wells, wellColors, rasterActiveWellIds, wellMeasurementCounts, modelWellStatus]);

  // Well labels
  useEffect(() => {
    wellLabelLayerRef.current?.clearLayers();
    if (!showWellIds && !showWellNames) return;
    if (!selectedAquifer) return;

    const wellById = new Map<string, Well>(wells.map(w => [w.id, w]));
    wellMarkerMapRef.current.forEach((marker, wellId) => {
      const well = wellById.get(wellId);
      if (!well) return;

      let text = '';
      if (showWellIds && showWellNames) {
        text = `${well.name} (${well.id})`;
      } else if (showWellNames) {
        text = well.name;
      } else {
        text = well.id;
      }

      const label = L.marker([well.lat, well.lng], {
        icon: L.divIcon({
          className: '',
          html: `<div style="white-space:nowrap;font-size:${labelFontSize}px;color:#1e293b;text-shadow:0 0 2px #fff,0 0 4px #fff;pointer-events:none;font-weight:500;margin-left:8px;margin-top:-${labelFontSize + 5}px">${text}</div>`,
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        }),
        interactive: false,
      });
      wellLabelLayerRef.current?.addLayer(label);
    });
  }, [showWellIds, showWellNames, selectedAquifer, wells, minObs, dateFilterPassingWells, wellMeasurementCounts, labelFontSize]);

  // Track shift key for box-drag overlay
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Shift') setShiftHeld(true); };
    const onKeyUp = (e: KeyboardEvent) => { if (e.key === 'Shift') setShiftHeld(false); };
    const onBlur = () => setShiftHeld(false);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  // Overlay pointer handlers for box-drag selection
  const handleOverlayPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const container = mapRef.current?.getContainer();
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setBoxDrag({ startX: x, startY: y, curX: x, curY: y });
  };

  const handleOverlayPointerMove = (e: React.PointerEvent) => {
    if (!boxDrag) return;
    const container = mapRef.current?.getContainer();
    if (!container) return;
    const rect = container.getBoundingClientRect();
    setBoxDrag(prev => prev ? { ...prev, curX: e.clientX - rect.left, curY: e.clientY - rect.top } : null);
  };

  const handleOverlayPointerUp = (e: React.PointerEvent) => {
    if (!boxDrag) return;
    const map = mapRef.current;
    if (!map) { setBoxDrag(null); return; }

    const container = map.getContainer();
    const rect = container.getBoundingClientRect();
    const endX = e.clientX - rect.left;
    const endY = e.clientY - rect.top;

    const dx = Math.abs(endX - boxDrag.startX);
    const dy = Math.abs(endY - boxDrag.startY);

    if (dx > 5 || dy > 5) {
      // It was a drag — box select
      const minPx = L.point(Math.min(boxDrag.startX, endX), Math.min(boxDrag.startY, endY));
      const maxPx = L.point(Math.max(boxDrag.startX, endX), Math.max(boxDrag.startY, endY));
      const sw = map.containerPointToLatLng(L.point(minPx.x, maxPx.y));
      const ne = map.containerPointToLatLng(L.point(maxPx.x, minPx.y));
      const selBounds = L.latLngBounds(sw, ne);
      const matched = visibleWellsRef.current.filter(w =>
        selBounds.contains(L.latLng(w.lat, w.lng))
      );
      if (matched.length > 0) {
        onWellBoxSelect(matched);
      }
    } else {
      // It was a click — find nearest well and toggle it
      let nearest: Well | null = null;
      let nearestDist = Infinity;
      for (const w of visibleWellsRef.current) {
        const wellPx = map.latLngToContainerPoint(L.latLng(w.lat, w.lng));
        const dist = Math.sqrt((wellPx.x - endX) ** 2 + (wellPx.y - endY) ** 2);
        if (dist < 20 && dist < nearestDist) {
          nearest = w;
          nearestDist = dist;
        }
      }
      if (nearest) {
        onWellClick(nearest, true);
      }
    }

    setBoxDrag(null);
  };

  // Show overlay when shift is held (or mid-drag even if shift released)
  const showOverlay = (shiftHeld || boxDrag) && selectedAquifer;

  return (
    <div className="relative w-full h-full">
      <div id="map-container" className="w-full h-full" />

      {/* Shift-drag overlay for box selection */}
      {showOverlay && (
        <div
          className="absolute inset-0 z-[500] cursor-crosshair"
          onPointerDown={handleOverlayPointerDown}
          onPointerMove={handleOverlayPointerMove}
          onPointerUp={handleOverlayPointerUp}
        >
          {boxDrag && (
            <div
              style={{
                position: 'absolute',
                left: Math.min(boxDrag.startX, boxDrag.curX),
                top: Math.min(boxDrag.startY, boxDrag.curY),
                width: Math.abs(boxDrag.curX - boxDrag.startX),
                height: Math.abs(boxDrag.curY - boxDrag.startY),
                border: '2px dashed #3b82f6',
                backgroundColor: 'rgba(59, 130, 246, 0.15)',
                pointerEvents: 'none',
              }}
            />
          )}
        </div>
      )}

      {/* Wells drawn on top of each other: pick one, or all of them */}
      {wellPicker && (() => {
        const size = mapRef.current?.getSize();
        const W = 280;
        const left = size && wellPicker.x + 12 + W > size.x ? Math.max(4, wellPicker.x - 12 - W) : wellPicker.x + 12;
        const top = size ? Math.max(4, Math.min(wellPicker.y - 12, size.y - 60 - wellPicker.wells.length * 44)) : wellPicker.y;
        const unit = selectedRegion?.lengthUnit || '';
        const sorted = [...wellPicker.wells].sort((a, b) =>
          (a.depth ?? Infinity) - (b.depth ?? Infinity) || a.name.localeCompare(b.name));
        return (
          <div className="absolute z-[1000] bg-white border border-slate-200 rounded-lg shadow-lg text-xs overflow-hidden"
            style={{ left, top, width: W }} onClick={e => e.stopPropagation()}>
            <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-200 text-slate-500 flex items-center justify-between">
              <span>{wellPicker.wells.length} wells here</span>
              <button onClick={() => { onWellBoxSelect(sorted); setWellPicker(null); }}
                className="font-medium text-blue-700 hover:text-blue-900 hover:underline">Select all</button>
            </div>
            <ul className="max-h-72 overflow-y-auto">
              {sorted.map(w => {
                const n = wellMeasurementCounts.get(`${w.regionId}:${w.aquiferId}:${w.id}`) || 0;
                return (
                  <li key={w.id}>
                    <button onClick={() => { onWellClick(w, false); setWellPicker(null); }}
                      className="w-full text-left px-3 py-1.5 hover:bg-slate-100 border-b border-slate-100 last:border-0">
                      <div className="truncate">
                        <span className="font-medium text-slate-800">{w.name || w.id}</span>
                        {w.name && w.name !== w.id && <span className="ml-1.5 font-mono text-[10px] text-slate-400">{w.id}</span>}
                      </div>
                      <div className="text-slate-500 truncate">
                        {w.depth != null ? `${w.depth.toLocaleString()} ${unit} deep · ` : ''}{n.toLocaleString()} observation{n === 1 ? '' : 's'}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })()}

      {/* Well Search */}
      {selectedAquifer && (
        // z-[100]: its matches open over the wells legend (z-[90] in App), which is drawn later
        <div className="absolute top-3 left-14 z-[100]" style={{ width: '260px' }}>
          <div className="relative">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-faint)] pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              placeholder="Search wells..."
              value={wellSearchQuery}
              onChange={(e) => { setWellSearchQuery(e.target.value); setWellSearchHighlight(-1); }}
              onFocus={() => setWellSearchFocused(true)}
              onBlur={() => { setTimeout(() => setWellSearchFocused(false), 150); }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setWellSearchQuery('');
                  setWellSearchFocused(false);
                  searchInputRef.current?.blur();
                } else if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setWellSearchHighlight(prev => Math.min(prev + 1, wellSearchMatches.length - 1));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setWellSearchHighlight(prev => Math.max(prev - 1, 0));
                } else if (e.key === 'Enter' && wellSearchMatches.length > 0) {
                  e.preventDefault();
                  const idx = wellSearchHighlight >= 0 ? wellSearchHighlight : 0;
                  selectSearchedWell(wellSearchMatches[idx]);
                }
              }}
              className="rfs-field w-full pl-8 pr-3 py-1.5 text-sm shadow-md"
            />
          </div>
          {wellSearchFocused && wellSearchQuery.trim() && (
            <div ref={searchDropdownRef} className="rfs-card rfs-scroll mt-1 overflow-hidden max-h-64 overflow-y-auto">
              {wellSearchMatches.length === 0 ? (
                <div className="px-3 py-2 text-xs text-[var(--text-faint)]">No matching wells</div>
              ) : (
                wellSearchMatches.map((w, i) => (
                  <button
                    key={w.id}
                    onMouseDown={(e) => { e.preventDefault(); selectSearchedWell(w); }}
                    className={`w-full text-left px-3 py-1.5 text-sm flex flex-col hover:bg-[var(--surface2)] ${
                      i === wellSearchHighlight ? 'bg-[var(--surface2)]' : ''
                    }`}
                  >
                    <span className="font-medium text-[var(--text)] truncate">{w.name}</span>
                    <span className="text-xs text-[var(--text-faint)] truncate">ID: {w.id}</span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Basemap picker, built like the RFS one: the button stays put and its
          menu opens to the left, rather than the button being replaced by a
          thumbnail gallery.

          z-[110] clears the raster legend at z-[95]. The two are placed to
          stack vertically (top-3 against top-14), but an open menu grows down
          into the legend's space, and at z-[90] it opened underneath it. */}
      <div className="absolute top-3 right-3 z-[110]" ref={basemapRef}>
        <div className="relative">
          <button
            onClick={() => setIsBasemapMenuOpen(o => !o)}
            className="rfs-btn map"
            data-tip="Basemap"
            aria-label="Basemap"
            aria-haspopup="true"
            aria-expanded={isBasemapMenuOpen}
          >
            <BasemapIcon />
          </button>

          {isBasemapMenuOpen && (
            <div className="rfs-menu rfs-menu-map" role="menu">
              {Object.keys(BASEMAPS).map(name => (
                <button
                  key={name}
                  role="menuitemradio"
                  aria-checked={currentBasemap === name}
                  onClick={() => {
                    changeBasemap(name as keyof typeof BASEMAPS);
                    setIsBasemapMenuOpen(false);
                  }}
                  className={`rfs-opt ${currentBasemap === name ? 'active' : ''}`}
                >
                  {name}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

export default MapView;
