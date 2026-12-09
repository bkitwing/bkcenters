'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { Center } from '@/lib/types';
import { useGoogleMaps } from '@/lib/useGoogleMaps';
import { hasValidCoordinates } from '@/lib/geocoding';
import { formatCenterUrl } from '@/lib/urlUtils';
import { calculateCenterDistance, formatDistance } from '@/lib/distanceUtils';
import { logger } from '@/lib/logger';
import { CenterLocatorAnalytics } from './GoogleAnalytics';

// Component types of the lazily required @react-google-maps/api (type-only)
type GoogleMapsApi = typeof import('@react-google-maps/api');
// Marker also gets animation={null} to stop a bounce; the library documents null
// for this ("Passing in null will cause any animation to stop") but types it as undefined
type MarkerComponent = React.ComponentType<
  Omit<import('@react-google-maps/api').MarkerProps, 'animation'> & { animation?: google.maps.Animation | null }
>;
// The map instance carries the last zoom level for the zoom in/out event
type MapWithPreviousZoom = google.maps.Map & { previousZoom: number };

// Dark mode map styles for Google Maps
const darkMapStyles: google.maps.MapTypeStyle[] = [
  { elementType: 'geometry', stylers: [{ color: '#2D2A26' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#1A1815' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#A09890' }] },
  { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: '#C0BCB4' }] },
  { featureType: 'poi', elementType: 'labels.text.fill', stylers: [{ color: '#A09890' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#3D3835' }] },
  { featureType: 'poi.park', elementType: 'labels.text.fill', stylers: [{ color: '#6B6560' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#3D3835' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#504840' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#504840' }] },
  { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#6B6050' }] },
  { featureType: 'road.highway', elementType: 'labels.text.fill', stylers: [{ color: '#C0BCB4' }] },
  { featureType: 'transit', elementType: 'geometry', stylers: [{ color: '#2D2A26' }] },
  { featureType: 'transit.station', elementType: 'labels.text.fill', stylers: [{ color: '#A09890' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#1A1815' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#6B6050' }] },
];

interface CenterMapProps {
  centers: Center[];
  initialLat?: number;
  initialLng?: number;
  initialZoom?: number;
  height?: string;
  onCenterSelect?: (center: Center) => void;
  isDistrictView?: boolean;
  autoZoom?: boolean;
  highlightCenter?: boolean;
  defaultZoom?: number;
  showInfoWindowOnLoad?: boolean;
  selectedCenter?: Center | null;
  userLocation?: { lat: number; lng: number; };
  /** Tooltip for the user-location marker (default "Your Location") */
  userLocationLabel?: string;
  /** Label each center pin with its 1-based position, matching a numbered list */
  numbered?: boolean;
  /** branch_code of the list card under the pointer — its pin is enlarged */
  hoveredCenterCode?: string | null;
  /** Scroll the page to the matching `center-card-*` element on marker click (default true) */
  scrollToCardOnSelect?: boolean;
  /**
   * When set, auto-zoom runs only when this key changes (e.g. a new search),
   * not every time more centers are appended; bounds include userLocation.
   */
  fitKey?: string;
  /** Fit bounds to only the first N centers (the closest ones) */
  fitCount?: number;
  gestureHandling?: 'cooperative' | 'greedy' | 'auto';
  /**
   * Pixels of the map covered by overlays (e.g. cards on mobile). Used when
   * fitting bounds and when bringing a selected pin into the visible part.
   */
  mapPadding?: MapPadding;
  /** Phone layout: zoom buttons mid-right (clear of bottom cards), no Street View / fullscreen */
  compactControls?: boolean;
  /** Lowest zoom allowed (default 5; a whole-country map on a phone needs less) */
  minZoom?: number;
}

export type MapPadding = { top: number; right: number; bottom: number; left: number };

const DEFAULT_PADDING: MapPadding = { top: 50, right: 50, bottom: 50, left: 50 };

/** Is `pos` inside the part of the map not covered by `padding`? */
function isInVisibleArea(map: google.maps.Map, pos: google.maps.LatLng, padding: MapPadding): boolean {
  const bounds = map.getBounds();
  const div = map.getDiv();
  if (!bounds || !div.clientWidth || !div.clientHeight) return false;
  const ne = bounds.getNorthEast();
  const sw = bounds.getSouthWest();
  const latPerPx = (ne.lat() - sw.lat()) / div.clientHeight;
  const lngPerPx = (ne.lng() - sw.lng()) / div.clientWidth;
  return (
    pos.lat() <= ne.lat() - padding.top * latPerPx &&
    pos.lat() >= sw.lat() + padding.bottom * latPerPx &&
    pos.lng() >= sw.lng() + padding.left * lngPerPx &&
    pos.lng() <= ne.lng() - padding.right * lngPerPx
  );
}

/** Pan (smoothly, without changing zoom) so `pos` sits in the middle of the visible area */
function panIntoVisibleArea(map: google.maps.Map, pos: google.maps.LatLng, padding: MapPadding) {
  const bounds = map.getBounds();
  const div = map.getDiv();
  if (!bounds || !div.clientWidth || !div.clientHeight) {
    map.panTo(pos);
    return;
  }
  const latPerPx = (bounds.getNorthEast().lat() - bounds.getSouthWest().lat()) / div.clientHeight;
  const lngPerPx = (bounds.getNorthEast().lng() - bounds.getSouthWest().lng()) / div.clientWidth;
  map.panTo({
    lat: pos.lat() + ((padding.top - padding.bottom) / 2) * latPerPx,
    lng: pos.lng() - ((padding.left - padding.right) / 2) * lngPerPx,
  });
}

const PIN_PATH = 'M 0,0 C -2,-20 -10,-22 -10,-30 A 10,10 0 1,1 10,-30 C 10,-22 2,-20 0,0 z';

const CenterMap: React.FC<CenterMapProps> = ({
  centers,
  initialLat,
  initialLng,
  initialZoom,
  height = '500px',
  onCenterSelect,
  isDistrictView = false,
  autoZoom = false,
  highlightCenter = false,
  defaultZoom = 5,
  showInfoWindowOnLoad = false,
  selectedCenter: externalSelectedCenter = null,
  userLocation,
  userLocationLabel,
  numbered = false,
  hoveredCenterCode = null,
  scrollToCardOnSelect = true,
  fitKey,
  fitCount,
  gestureHandling,
  mapPadding,
  compactControls = false,
  minZoom = 5,
}) => {
  const [selectedCenter, setSelectedCenter] = useState<Center | null>(null);
  const [centerPosition, setCenterPosition] = useState<{lat: number, lng: number} | null>(null);
  const [mapRef, setMapRef] = useState<google.maps.Map | null>(null);
  const [markersReady, setMarkersReady] = useState(false);
  const [isDark, setIsDark] = useState(false);

  // Watch for theme changes via MutationObserver on <html> classList
  useEffect(() => {
    const html = document.documentElement;
    setIsDark(html.classList.contains('dark'));

    const observer = new MutationObserver(() => {
      const dark = html.classList.contains('dark');
      setIsDark(dark);
    });
    observer.observe(html, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  // Update map styles when theme changes
  useEffect(() => {
    if (mapRef) {
      mapRef.setOptions({ styles: isDark ? darkMapStyles : [] });
    }
  }, [isDark, mapRef]);
  
  // Create a reference to store all markers for later access
  const [markers, setMarkers] = useState<Map<string, google.maps.Marker>>(new Map());
  
  // Use our custom Google Maps hook
  const { isLoaded, loadError, hasValidKey } = useGoogleMaps();
  const [GoogleMap, setGoogleMap] = useState<GoogleMapsApi['GoogleMap'] | null>(null);
  const [Marker, setMarker] = useState<MarkerComponent | null>(null);
  const [InfoWindow, setInfoWindow] = useState<GoogleMapsApi['InfoWindow'] | null>(null);
  
  // Distance measurement state
  const [distanceMeasurementMode, setDistanceMeasurementMode] = useState<boolean>(false);
  const [startPoint, setStartPoint] = useState<Center | null>(null);
  const [endPoint, setEndPoint] = useState<Center | null>(null);
  const [measuredDistance, setMeasuredDistance] = useState<number | null>(null);
  const distanceLineRef = useRef<google.maps.Polyline | null>(null);

  // Use external selectedCenter if provided
  useEffect(() => {
    if (externalSelectedCenter) {
      setSelectedCenter(externalSelectedCenter);
    }
  }, [externalSelectedCenter]);

  // Lazy load the Google Maps components only when API is ready
  useEffect(() => {
    if (isLoaded && !loadError) {
      try {
        const { GoogleMap, Marker, InfoWindow } = require('@react-google-maps/api');
        setGoogleMap(() => GoogleMap);
        setMarker(() => Marker);
        setInfoWindow(() => InfoWindow);
        
        // Set a timeout to ensure markers are ready after components are loaded
        const timeout = setTimeout(() => {
          setMarkersReady(true);
        }, 100);
        
        return () => clearTimeout(timeout);
      } catch (error) {
        logger.error('Error loading Google Maps components:', error);
      }
    }
  }, [isLoaded, loadError]);

  // Determine map center position
  useEffect(() => {
    try {
      if (initialLat && initialLng) {
        setCenterPosition({ lat: initialLat, lng: initialLng });
        logger.trace('Setting center from initialLat/initialLng:', initialLat, initialLng);
      } else if (centers.length > 0 && centers[0]?.coords && Array.isArray(centers[0].coords) && centers[0].coords.length === 2) {
        const lat = parseFloat(centers[0].coords[0]);
        const lng = parseFloat(centers[0].coords[1]);
        if (!isNaN(lat) && !isNaN(lng)) {
          setCenterPosition({ lat, lng });
          logger.trace('Setting center from first center coords:', lat, lng);
        } else {
          logger.warn('Invalid coordinates in first center:', centers[0].coords);
          setCenterPosition({ lat: 20.5937, lng: 78.9629 }); // Default to center of India
        }
      } else {
        // Default to center of India if no position available
        logger.debug('No valid coordinates found, using default center of India');
        setCenterPosition({ lat: 20.5937, lng: 78.9629 });
      }
    } catch (error) {
      logger.error('Error setting center position:', error);
      setCenterPosition({ lat: 20.5937, lng: 78.9629 }); // Default to center of India
    }
  }, [centers, initialLat, initialLng]);

  // Helper function to get valid coordinates for a center
  const getValidCoordinates = useCallback((center: Center): [string, string] | null => {
    // Use original coordinates if valid - no need for fallback geocoding anymore
    if (hasValidCoordinates(center)) {
      return center.coords as [string, string];
    }
    
    return null;
  }, []);

  // Auto-zoom to fit all markers
  const fitBounds = useCallback(() => {
    if (!mapRef || !centers.length || !google?.maps) return;

    const bounds = new google.maps.LatLngBounds();
    let hasValidCoords = false;
    let validCenterCount = 0;

    // Keyed fits (nearby search) frame the searched point plus the closest centers
    if (fitKey !== undefined && userLocation) {
      bounds.extend(userLocation);
    }

    (fitCount ? centers.slice(0, fitCount) : centers).forEach(center => {
      // Get coordinates using our helper function
      const coords = getValidCoordinates(center);
      
      if (coords) {
        try {
          const lat = parseFloat(coords[0]);
          const lng = parseFloat(coords[1]);
          if (!isNaN(lat) && !isNaN(lng)) {
            bounds.extend({ lat, lng });
            hasValidCoords = true;
            validCenterCount++;
          }
        } catch (e) {
          logger.error('Error adding point to bounds:', e);
        }
      }
    });

    if (hasValidCoords) {
      // Add padding to the bounds
      mapRef.fitBounds(bounds, mapPadding ?? DEFAULT_PADDING);
      
      // Add a slight delay before adjusting zoom
      setTimeout(() => {
        // Get the current zoom level
        const currentZoom = mapRef.getZoom() || defaultZoom;
        
        // For single marker
        if (validCenterCount === 1) {
          mapRef.setZoom(16);
        }
        // For state view (when markers are state summaries)
        else if (centers.some(c => c.is_state_summary)) {
          const targetZoom = Math.min(currentZoom, 5);
          mapRef.setZoom(targetZoom);
        }
        // For district or nearby centers view
        else {
          const targetZoom = Math.min(currentZoom, validCenterCount <= 3 ? 14 : 13);
          mapRef.setZoom(targetZoom);
        }
      }, 100);
    }
  }, [mapRef, centers, defaultZoom, getValidCoordinates, fitKey, fitCount, userLocation, mapPadding]);

  // Apply auto-zoom when map and centers are available.
  // With fitKey, only refit when the key changes (appending results keeps the view).
  const lastFitKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (autoZoom && mapRef && centers.length > 0 && markersReady) {
      if (fitKey !== undefined && lastFitKeyRef.current === fitKey) return;
      // Add a slight delay to allow markers to fully render
      const timeout = setTimeout(() => {
        fitBounds();
        if (fitKey !== undefined) lastFitKeyRef.current = fitKey;
      }, 200);

      return () => clearTimeout(timeout);
    }
  }, [autoZoom, mapRef, centers, fitBounds, markersReady, fitKey]);

  // Recover from container size changes (e.g. window resize, orientation change,
  // or being revealed after a show/hide toggle). Without this, a map that was
  // first laid out at zero/small size renders blank gray tiles when shown.
  useEffect(() => {
    if (!mapRef || !google?.maps) return;

    const handleResize = () => {
      const currentCenter = mapRef.getCenter();
      google.maps.event.trigger(mapRef, 'resize');
      // Keyed fits keep the user's pan/zoom (mobile URL-bar resizes fire constantly)
      if (autoZoom && centers.length > 0 && fitKey === undefined) {
        fitBounds();
      } else if (currentCenter) {
        mapRef.setCenter(currentCenter);
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [mapRef, autoZoom, centers, fitBounds, fitKey]);

  // Auto-select center if we're in highlight mode and showInfoWindowOnLoad is true
  useEffect(() => {
    if (highlightCenter && centers.length === 1 && !selectedCenter && showInfoWindowOnLoad && markersReady) {
      // Add a slight delay to ensure the map is fully loaded
      const timeout = setTimeout(() => {
        setSelectedCenter(centers[0]);
      }, 300);
      
      return () => clearTimeout(timeout);
    }
  }, [highlightCenter, centers, selectedCenter, showInfoWindowOnLoad, markersReady]);

  // Apply zoom level from initialZoom prop if provided
  useEffect(() => {
    if (mapRef && initialZoom && !autoZoom) {
      mapRef.setZoom(initialZoom);
    }
  }, [mapRef, initialZoom, autoZoom]);

  // Handle marker click to select a center
  const handleMarkerClick = (center: Center) => {
    // For distance measurement mode
    if (distanceMeasurementMode) {
      // If start point is not set, set it as start point
      if (!startPoint) {
        setStartPoint(center);
        CenterLocatorAnalytics.mapInteraction('distance_start_point', center.name);
        return;
      }
      
      // If end point is not set, set it as end point and calculate distance
      if (!endPoint) {
        setEndPoint(center);
        // Calculate and display the distance
        const distance = calculateCenterDistance(startPoint, center);
        setMeasuredDistance(distance);
        
        // Track distance measurement
        CenterLocatorAnalytics.mapInteraction('distance_measured', `${formatDistance(distance)} between ${startPoint.name} and ${center.name}`);
        
        // Draw a line between the two points if we have coordinates
        if (mapRef && window.google?.maps && startPoint.coords && center.coords) {
          // Remove existing line if any
          if (distanceLineRef.current) {
            distanceLineRef.current.setMap(null);
          }
          
          const startCoords = getValidCoordinates(startPoint);
          const endCoords = getValidCoordinates(center);
          
          if (startCoords && endCoords) {
            const startLat = parseFloat(startCoords[0]);
            const startLng = parseFloat(startCoords[1]);
            const endLat = parseFloat(endCoords[0]);
            const endLng = parseFloat(endCoords[1]);
            
            if (!isNaN(startLat) && !isNaN(startLng) && !isNaN(endLat) && !isNaN(endLng)) {
              // Create a polyline between the two points
              const line = new google.maps.Polyline({
                path: [
                  { lat: startLat, lng: startLng },
                  { lat: endLat, lng: endLng }
                ],
                geodesic: true,
                strokeColor: '#FF0000',
                strokeOpacity: 0.8,
                strokeWeight: 2,
                map: mapRef
              });
              
              distanceLineRef.current = line;
            }
          }
        }
        return;
      }
      
      // If both start and end points are set, reset and start with new start point
      setStartPoint(center);
      setEndPoint(null);
      setMeasuredDistance(null);
      
      // Remove existing line
      if (distanceLineRef.current) {
        distanceLineRef.current.setMap(null);
        distanceLineRef.current = null;
      }
      
      return;
    }
    
    // Regular center selection behavior (when not measuring)
    setSelectedCenter(center);
    
    // Track map marker click
    CenterLocatorAnalytics.mapInteraction('marker_click', center.name);
    
    // Find and highlight the corresponding card
    const centerElement = scrollToCardOnSelect
      ? document.getElementById(`center-card-${center.branch_code}`)
      : null;
    if (centerElement) {
      // First, check if the Nearby Centers section is collapsed and expand it
      const nearbyCentersButton = document.querySelector('[aria-controls="nearby-centers-content"]') as HTMLButtonElement;
      const nearbyCentersContent = document.getElementById('nearby-centers-content');
      
      if (nearbyCentersButton && nearbyCentersContent) {
        const isExpanded = nearbyCentersButton.getAttribute('aria-expanded') === 'true';
        
        if (!isExpanded) {
          // Expand the section first
          nearbyCentersButton.click();
          
          // Wait for the expansion animation to complete before highlighting
          setTimeout(() => {
            highlightCenterCard(centerElement);
          }, 350); // Wait for the 300ms transition + buffer
        } else {
          // Section is already expanded, highlight immediately
          highlightCenterCard(centerElement);
        }
      } else {
        // Fallback if section elements not found
        highlightCenterCard(centerElement);
      }
    }
    
    // Helper function to highlight the center card
    function highlightCenterCard(element: HTMLElement) {
      // First remove highlight from any previously highlighted cards
      document.querySelectorAll('.highlight-card').forEach(el => {
        el.classList.remove('highlight-card');
      });

      // Add a small delay to ensure the scroll completes before highlighting
      setTimeout(() => {
        // Scroll into view with smooth behavior
        element.scrollIntoView({ 
          behavior: 'smooth', 
          block: 'center'
        });
        
        // Add highlight class and ensure it's visible
        element.classList.add('highlight-card');
        
        // Remove highlight after animation
        setTimeout(() => {
          element.classList.remove('highlight-card');
        }, 1500);
      }, 100);
    }
    
    if (onCenterSelect) {
      onCenterSelect(center);
    }
  };
  
  // Toggle distance measurement mode
  const toggleDistanceMeasurementMode = () => {
    // Toggle the mode
    setDistanceMeasurementMode(!distanceMeasurementMode);
    
    // Track distance measurement mode toggle
    CenterLocatorAnalytics.mapInteraction(distanceMeasurementMode ? 'distance_mode_off' : 'distance_mode_on');
    
    // Reset measurement state when toggling off
    if (distanceMeasurementMode) {
      resetDistanceMeasurement();
    }
  };
  
  // Reset distance measurement state
  const resetDistanceMeasurement = () => {
    setStartPoint(null);
    setEndPoint(null);
    setMeasuredDistance(null);
    
    // Remove the line from the map
    if (distanceLineRef.current) {
      distanceLineRef.current.setMap(null);
      distanceLineRef.current = null;
    }
  };
  
  // Highlight a marker when its corresponding center is selected and center the map on it
  useEffect(() => {
    if (!mapRef || !selectedCenter) return;
    
    // Find the marker for the selected center
    const marker = markers.get(selectedCenter.branch_code);

    // Numbered result pins / district bubbles: the active marker is already
    // enlarged, so no bounce and no forced zoom — just glide it into view if it's
    // hidden (e.g. behind cards)
    if ((numbered || isDistrictView) && marker) {
      const pos = marker.getPosition();
      if (pos && !isInVisibleArea(mapRef, pos, mapPadding ?? DEFAULT_PADDING)) {
        panIntoVisibleArea(mapRef, pos, mapPadding ?? DEFAULT_PADDING);
      }
      return;
    }

    if (marker) {
      // Apply bounce animation to the marker
      marker.setAnimation(google.maps.Animation.BOUNCE);
      
      // Center the map on the selected marker with a slight zoom-in effect
      if (selectedCenter.coords && selectedCenter.coords.length === 2) {
        const [lat, lng] = selectedCenter.coords.map(parseFloat);
        if (!isNaN(lat) && !isNaN(lng)) {
          // Smoothly pan to the marker
          mapRef.panTo({ lat, lng });
          
          // Zoom in slightly if we're zoomed out too far
          const currentZoom = mapRef.getZoom() || defaultZoom;
          if (currentZoom < 13) {
            mapRef.setZoom(13);
          }
        }
      }
      
      // Stop animation after 1.5 seconds
      setTimeout(() => {
        if (marker) {
          marker.setAnimation(null);
        }
      }, 1500);
    }
  }, [selectedCenter, markers, mapRef, defaultZoom, numbered, isDistrictView, mapPadding]);

  // Register each marker when created
  const registerMarker = useCallback((branchCode: string, marker: google.maps.Marker) => {
    setMarkers(prev => {
      const newMarkers = new Map(prev);
      newMarkers.set(branchCode, marker);
      return newMarkers;
    });
  }, []);

  const onMapLoad = (map: google.maps.Map) => {
    setMapRef(map);
    
    // Add zoom change listener for analytics
    map.addListener('zoom_changed', () => {
      const zoom = map.getZoom();
      if (zoom) {
        CenterLocatorAnalytics.mapInteraction(zoom > (map as MapWithPreviousZoom).previousZoom ? 'zoom_in' : 'zoom_out');
        (map as MapWithPreviousZoom).previousZoom = zoom;
      }
    });
    
    // Add drag listener for analytics
    map.addListener('dragend', () => {
      CenterLocatorAnalytics.mapInteraction('pan');
    });

    
    // Force redraw after map loads
    setTimeout(() => {
      const center = map.getCenter();
      if (center) {
        google.maps.event.trigger(map, 'resize');
        map.setCenter(center);
      }
    }, 100);
  };

  // Customize marker icons for district view or highlighted center
  const getMarkerIcon = (center: Center) => {
    // Numbered result pins (nearby search) — the label sits in the pin head
    if (numbered && !distanceMeasurementMode && !center.is_state_summary && !center.is_district_summary) {
      const isActive =
        selectedCenter?.branch_code === center.branch_code ||
        hoveredCenterCode === center.branch_code;
      return {
        path: PIN_PATH,
        fillColor: isActive ? '#6B4F0E' : '#B8860B',
        fillOpacity: 1,
        strokeColor: '#FFFFFF',
        strokeWeight: 2,
        scale: isActive ? 1.35 : 1.1,
        labelOrigin: new google.maps.Point(0, -30),
      };
    }


    // For distance measurement mode
    if (distanceMeasurementMode) {
      if (startPoint?.branch_code === center.branch_code) {
        return {
          path: 'M 0,0 C -2,-20 -10,-22 -10,-30 A 10,10 0 1,1 10,-30 C 10,-22 2,-20 0,0 z',
          fillColor: '#FF0000', // Red for start point
          fillOpacity: 1,
          strokeColor: '#FFFFFF',
          strokeWeight: 2.5,
          scale: 1.3
        };
      }
      
      if (endPoint?.branch_code === center.branch_code) {
        return {
          path: 'M 0,0 C -2,-20 -10,-22 -10,-30 A 10,10 0 1,1 10,-30 C 10,-22 2,-20 0,0 z',
          fillColor: '#00FF00', // Green for end point
          fillOpacity: 1,
          strokeColor: '#FFFFFF',
          strokeWeight: 2.5,
          scale: 1.3
        };
      }
    }
    
    // District bubbles (count of centers); the selected or hovered one grows and darkens
    if (isDistrictView) {
      const count = center.district_total || 0;
      const isActive =
        selectedCenter?.branch_code === center.branch_code ||
        hoveredCenterCode === center.branch_code;
      const opacity = count <= 5 ? 0.6 : 0.6 + Math.min(count / 50, 0.4);
      return {
        path: google.maps.SymbolPath.CIRCLE,
        fillColor: isActive ? '#6B4F0E' : '#8B6914', // Dark golden for better contrast
        fillOpacity: isActive ? 1 : opacity,
        scale: isActive ? 19 : 15,
        strokeColor: '#FFFFFF',
        strokeWeight: isActive ? 3 : 2,
        labelOrigin: new google.maps.Point(0, 0)
      };
    }

    // For selected center (given higher priority)
    if (selectedCenter?.branch_code === center.branch_code) {
      return {
        path: 'M 0,0 C -2,-20 -10,-22 -10,-30 A 10,10 0 1,1 10,-30 C 10,-22 2,-20 0,0 z',
        fillColor: '#B8860B', // Primary golden
        fillOpacity: 1,
        strokeColor: '#FFFFFF',
        strokeWeight: 2.5,
        scale: 1.3
      };
    }
    
    // Add labels for state summary markers on homepage
    if (center.is_state_summary) {
      return {
        path: google.maps.SymbolPath.CIRCLE,
        fillColor: '#8B6914', // Dark golden for better contrast
        fillOpacity: 0.85,
        scale: 15,
        strokeColor: '#FFFFFF',
        strokeWeight: 2,
        labelOrigin: new google.maps.Point(0, 0)
      };
    }
    
    // For highlighted centers (individual center view)
    if (highlightCenter && center.is_highlighted) {
      return {
        path: 'M 0,0 C -2,-20 -10,-22 -10,-30 A 10,10 0 1,1 10,-30 C 10,-22 2,-20 0,0 z',
        fillColor: '#B8860B', // Primary golden
        fillOpacity: 1,
        strokeColor: '#FFFFFF',
        strokeWeight: 2,
        scale: 1.2
      };
    }

    // For nearby centers
    if (center.is_nearby) {
      return {
        path: 'M 0,0 C -2,-20 -10,-22 -10,-30 A 10,10 0 1,1 10,-30 C 10,-22 2,-20 0,0 z',
        fillColor: '#4CAF50', // Green color for nearby centers
        fillOpacity: 0.9,
        strokeColor: '#FFFFFF',
        strokeWeight: 2,
        scale: 0.9
      };
    }

    // Default marker
    return {
      path: 'M 0,0 C -2,-20 -10,-22 -10,-30 A 10,10 0 1,1 10,-30 C 10,-22 2,-20 0,0 z',
      fillColor: center.is_district_summary ? '#8B6914' : '#B8860B', // Dark gold for districts, primary golden for centers
      fillOpacity: 0.9,
      strokeColor: '#FFFFFF',
      strokeWeight: 2,
      scale: center.is_district_summary ? 1 : 0.8
    };
  };

  // Custom label for district markers
  const getMarkerLabel = (center: Center, index: number) => {
    if (numbered && !center.is_state_summary && !center.is_district_summary) {
      return {
        text: String(index + 1),
        color: 'white',
        fontSize: index >= 99 ? '9px' : '11px',
        fontWeight: 'bold'
      };
    }

    if (isDistrictView) {
      return {
        text: `${center.district_total || ''}`,
        color: 'white',
        fontSize: '11px',
        fontWeight: 'bold'
      };
    }
    
    // Add labels for state summary markers on homepage
    if (center.is_state_summary) {
      return {
        text: `${center.district_total || ''}`,
        color: 'white',
        fontSize: '11px',
        fontWeight: 'bold'
      };
    }
    
    return undefined;
  };

  // Add a formatAddress helper function before the return statement
  const formatAddress = (center: Center) => {
    if (!center.address) return 'Address not available';
    
    const { line1, line2, line3, city, pincode } = center.address;
    const addressParts = [];
    
    if (line1) addressParts.push(line1);
    if (line2) addressParts.push(line2);
    if (line3) addressParts.push(line3);
    if (city) addressParts.push(city);
    if (pincode) addressParts.push(pincode);
    
    return addressParts.length > 0 ? addressParts.join(', ') : 'Address not available';
  };

  // Helper function to calculate InfoWindow offset based on center type
  const getInfoWindowOffset = useCallback((center: Center): google.maps.Size => {
    if (center.is_state_summary || center.is_district_summary) {
      // Larger offset for summary markers which are bigger
      return new google.maps.Size(0, -35);
    }
    
    // Standard offset for regular markers
    return new google.maps.Size(0, -25);
  }, []);

  const containerStyle = {
    width: '100%',
    height: '100%',
    borderRadius: '0.5rem'
  };

  return (
    <div style={{ height }}>
      {isLoaded && centerPosition && GoogleMap && Marker && InfoWindow ? (
        <div className="relative h-full">
          {/* Distance measurement controls */}
          <div className="absolute top-2 right-2 z-10 bg-white dark:bg-neutral-800 rounded-lg shadow-md p-2">
            <button 
              onClick={toggleDistanceMeasurementMode}
              className={`flex items-center justify-center w-8 h-8 rounded-full ${distanceMeasurementMode ? 'bg-spirit-purple-700 text-white' : 'bg-white dark:bg-neutral-700 text-neutral-700 dark:text-neutral-200 border border-neutral-300 dark:border-neutral-600'}`}
              title={distanceMeasurementMode ? 'Exit Measure Mode' : 'Measure Distance'}
            >
              {distanceMeasurementMode ? (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                </svg>
              ) : (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M12.586 4.586a2 2 0 112.828 2.828l-3 3a2 2 0 01-2.828 0 1 1 0 00-1.414 1.414 4 4 0 005.656 0l3-3a4 4 0 00-5.656-5.656l-1.5 1.5a1 1 0 101.414 1.414l1.5-1.5zm-5 5a2 2 0 012.828 0 1 1 0 101.414-1.414 4 4 0 00-5.656 0l-3 3a4 4 0 105.656 5.656l1.5-1.5a1 1 0 10-1.414-1.414l-1.5 1.5a2 2 0 11-2.828-2.828l3-3z" clipRule="evenodd" />
                </svg>
              )}
            </button>
            
            {distanceMeasurementMode && (
              <div className="mt-2 w-48">
                {!startPoint && (
                  <p className="text-sm text-neutral-700 dark:text-neutral-300">Click on any center</p>
                )}
                {startPoint && !endPoint && (
                  <p className="text-sm text-neutral-700 dark:text-neutral-300">Click on another center</p>
                )}
                {startPoint && endPoint && measuredDistance !== null && (
                  <div className="p-2 bg-neutral-100 dark:bg-neutral-700 rounded text-sm">
                    <p className="font-bold">Distance:</p>
                    <p>{formatDistance(measuredDistance)}</p>
                    <p className="text-xs mt-1">From: {startPoint.name}</p>
                    <p className="text-xs">To: {endPoint.name}</p>
                    <button 
                      onClick={resetDistanceMeasurement}
                      className="mt-2 px-2 py-1 bg-neutral-200 dark:bg-neutral-600 text-neutral-700 dark:text-neutral-200 rounded text-xs"
                    >
                      Reset
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
          
          <GoogleMap
            mapContainerStyle={containerStyle}
            center={centerPosition}
            zoom={initialLat && initialLng ? 14 : defaultZoom}
            options={{
              fullscreenControl: !compactControls,
              mapTypeControl: true,
              streetViewControl: !compactControls,
              zoomControl: true,
              ...(compactControls
                ? { zoomControlOptions: { position: google.maps.ControlPosition.RIGHT_CENTER } }
                : {}),
              maxZoom: 18,
              minZoom,
              styles: isDark ? darkMapStyles : [],
              ...(gestureHandling ? { gestureHandling } : {}),
            }}
            onLoad={onMapLoad}
          >
            {markersReady && centers.map((center, index) => {
              // Get coordinates (either original or geocoded)
              const coords = getValidCoordinates(center);
              
              // Skip centers without valid coordinates
              if (!coords) return null;
              
              const [lat, lng] = coords.map(parseFloat);
              if (isNaN(lat) || isNaN(lng)) return null;
              
              const isSelected = selectedCenter?.branch_code === center.branch_code;
              const isHovered = hoveredCenterCode === center.branch_code;

              return (
                <Marker
                  key={center.branch_code}
                  position={{ lat, lng }}
                  onClick={() => handleMarkerClick(center)}
                  icon={getMarkerIcon(center)}
                  label={getMarkerLabel(center, index)}
                  title={numbered ? `${index + 1}. ${center.name}` : center.name}
                  animation={isSelected && !numbered && !isDistrictView ? google.maps.Animation.BOUNCE : null}
                  onLoad={(marker: google.maps.Marker) => registerMarker(center.branch_code, marker)}
                  zIndex={
                    isSelected ? 1000 : isHovered ? 999 : numbered ? centers.length - index : undefined
                  }
                >
                  {/* InfoWindow disabled as per requirements */}
                </Marker>
              );
            })}

            {/* Add user location marker */}
            {userLocation && markersReady && (
              <Marker
                position={userLocation}
                icon={{
                  path: google.maps.SymbolPath.CIRCLE,
                  fillColor: '#4285F4', // Google Maps blue color
                  fillOpacity: 1,
                  strokeColor: '#FFFFFF',
                  strokeWeight: 2,
                  scale: 8
                }}
                title={userLocationLabel || "Your Location"}
                zIndex={2000} // Higher than other markers
              />
            )}
          </GoogleMap>
        </div>
      ) : (
        <div className="h-full w-full flex items-center justify-center bg-gray-100 dark:bg-neutral-800">
          {loadError ? (
            <div className="text-center p-4">
              <p className="text-red-500 font-medium">Error loading Google Maps</p>
              <p className="text-sm text-gray-600 dark:text-neutral-400 mt-2">Failed to load Google Maps</p>
            </div>
          ) : !hasValidKey ? (
            <div className="text-center p-4">
              <p className="text-yellow-600 font-medium">Google Maps API key not configured</p>
              <p className="text-sm text-gray-600 dark:text-neutral-400 mt-2">Please add your API key in .env.local file</p>
            </div>
          ) : (
            <div className="animate-pulse flex flex-col items-center">
              <div className="h-12 w-12 bg-blue-200 rounded-full mb-2"></div>
              <p className="text-gray-500 dark:text-neutral-400">Loading map...</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default CenterMap;