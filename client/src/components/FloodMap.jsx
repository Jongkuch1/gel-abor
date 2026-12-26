import { useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, CircleMarker, Tooltip, GeoJSON, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useI18n } from '../i18n';
import { SEV, SEVERITIES } from '../lib/format';
import GEO from '../assets/jonglei-rivers-borders.json';

// South Sudan border and the Nile rivers (Natural Earth), drawn over the map tiles as in the prototype.
const BORDER = { type: 'Polygon', coordinates: GEO.ss[0] };
const RIVERS = { type: 'MultiLineString', coordinates: GEO.rivers };

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function pinIcon(label, severity, on, approx) {
  const colour = (SEV[severity] || SEV.not_given)[2];
  return L.divIcon({
    className: `lpin${on ? ' on' : ''}${approx ? ' approx' : ''}`,
    iconSize: [0, 0],
    html: `<div><span>${escapeHtml(label)}</span><svg width="26" height="32" viewBox="0 0 26 32" aria-hidden="true"><path d="M13 31s11-11 11-19A11 11 0 0 0 2 12c0 8 11 19 11 19z" fill="${colour}" stroke="#fff" stroke-width="2"/><circle cx="13" cy="12" r="4" fill="#fff"/></svg></div>`,
  });
}

function Recentre({ center, zoom }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, zoom);
  }, [map, center, zoom]);
  return null;
}

/**
 * Leaflet map with OpenStreetMap tiles. Pins are coloured by severity and labelled with the place.
 * Payams with no reports are shown as small grey circles labelled "no reports received".
 */
export default function FloodMap({ data, selectedId, onSelect, big = false, single = null }) {
  const { t } = useI18n();
  const features = useMemo(() => {
    if (single) {
      return single.lat == null
        ? []
        : [{ geometry: { coordinates: [single.lng, single.lat] }, properties: { id: single.id, severity: single.severity, place: single.place, locationSource: single.locationSource } }];
    }
    return (data && data.features) || [];
  }, [data, single]);

  const center = useMemo(() => {
    if (single && single.lat != null) return [single.lat, single.lng];
    // Same Jonglei-wide fallback the server uses when no county is in scope yet (GET /api/map).
    return (data && data.center) || [7.6, 31.6];
  }, [data, single]);
  const zoom = single ? 10 : (data && data.zoom) || 9;

  return (
    <div>
      <div className="map" style={big ? { aspectRatio: '16/10' } : undefined}>
        <MapContainer center={center} zoom={zoom} scrollWheelZoom={false} style={{ height: '100%', width: '100%' }}>
          <Recentre center={center} zoom={zoom} />
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <GeoJSON data={BORDER} style={{ color: '#94A3B8', weight: 1.2, fillOpacity: 0 }} interactive={false} />
          <GeoJSON data={RIVERS} style={{ color: '#60A5FA', weight: 3, opacity: 0.9 }} interactive={false} />
          {!single &&
            ((data && data.payams) || [])
              .filter((p) => !p.hasReports)
              .map((p) => (
                <CircleMarker key={p.name} center={[p.lat, p.lng]} radius={6} pathOptions={{ color: '#9CA3AF', fillOpacity: 0.4 }}>
                  <Tooltip>{t('map.noReports', { payam: p.name })}</Tooltip>
                </CircleMarker>
              ))}
          {features.map((f) => (
            <Marker
              key={f.properties.id}
              position={[f.geometry.coordinates[1], f.geometry.coordinates[0]]}
              icon={pinIcon(f.properties.place, f.properties.severity, selectedId === f.properties.id, f.properties.locationSource !== 'gps')}
              eventHandlers={onSelect ? { click: () => onSelect(f.properties.id) } : undefined}
              title={`${f.properties.place}, ${t(`severity.${f.properties.severity}`)}`}
              keyboard
            />
          ))}
        </MapContainer>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 14px', marginTop: 12, alignItems: 'center' }} className="small">
        {[...SEVERITIES].reverse().map((k) => (
          <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <i style={{ width: 10, height: 10, borderRadius: '50%', background: SEV[k][2] }} />
            {t(`severity.${k}`)}
          </span>
        ))}
        {features.some((f) => f.properties.locationSource !== 'gps') && <span className="muted">{t('map.approx')}</span>}
      </div>
    </div>
  );
}
