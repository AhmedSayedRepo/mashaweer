import { MAP_HOME, MAP_TILES, RIDER_SVG, color } from '@mashaweer/shared';
import { LEAFLET_CSS, LEAFLET_JS } from './leaflet.generated';

const CSS = `
html,body,#map{height:100%;margin:0}
body{-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
.leaflet-container{font-family:system-ui,sans-serif;background:#EEF2F3}
.leaflet-touch .leaflet-bar a{width:40px;height:40px;line-height:40px;font-size:22px}
.mk{position:relative;width:36px;height:44px}
.mk .disc{position:absolute;top:0;left:0;width:36px;height:36px;box-sizing:border-box;border-radius:50%;border:3px solid #fff;display:grid;place-items:center;box-shadow:0 2px 6px rgba(0,0,0,.3)}
.mk svg{width:18px;height:18px;fill:#fff}
.mk .tip{position:absolute;left:12px;top:34px;border:6px solid transparent;border-top:8px solid;border-bottom:0}
.rider{position:relative;width:64px;height:64px}
.rider::before{content:'';position:absolute;inset:0;border-radius:50%;background:rgba(10,86,119,.22);animation:pulse 2s ease-out infinite}
@keyframes pulse{0%{transform:scale(.55);opacity:.9}100%{transform:scale(1.25);opacity:0}}
.moto{position:absolute;left:16px;top:8px;width:32px;height:48px;color:${color.sign};filter:drop-shadow(0 2px 3px rgba(0,0,0,.35));transition:transform .5s ease}
.moto.at{left:-16px;top:-24px}
.pin.up{transform:translate(-50%,calc(-100% - 26px))}
.pin{position:absolute;left:0;top:0;width:max-content;transform:translate(-50%,calc(-100% - 6px));padding:3px 9px;border-radius:6px;font-size:13px;font-weight:600;line-height:20px;white-space:nowrap;color:#fff;box-shadow:0 1px 3px rgba(16,35,43,.35)}
.pin i{position:absolute;left:50%;bottom:-5px;transform:translateX(-50%);border:5px solid transparent;border-bottom:0;border-top-color:inherit}
.dot{position:absolute;left:0;top:0;width:14px;height:14px;transform:translate(-50%,-50%);border-radius:50%;border:3px solid #fff;box-shadow:0 1px 3px rgba(16,35,43,.4)}
.dot.corner{width:24px;height:24px}
@media (prefers-reduced-motion:reduce){.moto{transition:none}.rider::before{animation:none}}
`;

// Runs inside the page. Plain old JavaScript: nothing compiles it.
const SCRIPT = `
(function () {
  var ICON = {
    shop: 'M5.06 3C4.63 3 4.22 3.14 3.84 3.42C3.46 3.7 3.24 4.06 3.14 4.5L2.11 8.91C1.86 10 2.06 10.92 2.69 11.73C2.81 11.85 2.93 11.97 3.04 12.07C3.63 12.64 4.28 13 5.22 13C6.16 13 6.91 12.59 7.47 12.05C8.1 12.67 8.86 13 9.8 13C10.64 13 11.44 12.63 12 12.07C12.68 12.7 13.45 13 14.3 13C15.17 13 15.91 12.67 16.54 12.05C17.11 12.62 17.86 13 18.81 13C19.76 13 20.43 12.65 21 12.06C21.09 11.97 21.18 11.87 21.28 11.77C21.94 10.95 22.14 10 21.89 8.91L20.86 4.5C20.73 4.06 20.5 3.7 20.13 3.42C19.77 3.14 19.38 3 18.94 3M3 14.03V19C3 20.11 3.89 21 5 21C9.67 21 14.33 21 19 21C20.1 21 21 20.11 21 19V14.05C20.45 14.63 19.75 14.96 19 15C18 15.03 17.25 14.74 16.54 14.05C15.94 14.65 15.14 15 14.3 15C13.4 15 12.6 14.64 12 14.07C11.43 14.64 10.65 15 9.78 15C8.87 15 8.07 14.65 7.47 14.05C6.89 14.64 6.1 15 5.23 15C4.33 15 3.66 14.65 3 14.03Z',
    customer: 'M10,20V14H14V20H19V12H22L12,3L2,12H5V20H10Z'
  };
  var native = window.ReactNativeWebView;
  function tell(m) {
    m = JSON.stringify(m);
    if (native) native.postMessage(m); else parent.postMessage(m, '*');
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }

  var map = L.map('map', { zoomControl: false }).setView([HOME.lat, HOME.lng], 14);
  map.attributionControl.setPrefix(false);
  // The app's own buttons are at the top.
  var zoom = L.control.zoom({ position: 'bottomleft' }).addTo(map);
  L.tileLayer(TILES.url, TILES.options).addTo(map);
  var lines = L.layerGroup().addTo(map), marks = {}, fitKey = null, started = false, grown = false;

  function icon(m) {
    if (m.kind === 'name' || m.kind === 'dot') {
      var c = esc(m.color);
      return { className: '', iconSize: [0, 0], html: m.kind === 'dot'
        ? '<div class="dot' + (m.draggable ? ' corner' : '') + '" style="background:' + c + '"></div>'
        : (m.moto ? '<div class="moto at" style="color:' + c + (m.faded ? ';opacity:.6' : '') + '">' + MOTO + '</div>' : '')
          + '<div class="pin' + (m.moto ? ' up' : '') + '" dir="auto" style="background:' + c + ';border-top-color:' + c + (m.faded ? ';opacity:.6' : '') + '">' + esc(m.text) + '<i></i></div>' };
    }
    if (m.kind === 'rider') return { className: '', iconSize: [64, 64], iconAnchor: [32, 32], html: '<div class="rider"><div class="moto">' + MOTO + '</div></div>' };
    var svg = '<svg viewBox="0 0 24 24"><path d="' + ICON[m.kind] + '"/></svg>';
    var bg = m.kind === 'shop' ? COLORS.shop : COLORS.customer;
    return { className: '', iconSize: [36, 44], iconAnchor: [18, 42], html: '<div class="mk"><div class="disc" style="background:' + bg + '">' + svg + '</div><div class="tip" style="border-top-color:' + bg + '"></div></div>' };
  }

  // The courier glides to each new position over about the time since the last one, instead of jumping.
  function glide(k, to) {
    var from = k.marker.getLatLng(), now = Date.now(), gap = now - k.at;
    if (from.lat === to.lat && from.lng === to.lng) return;
    k.at = now;
    cancelAnimationFrame(k.frame);
    var ms = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : Math.min(12000, Math.max(1200, gap * 0.9));
    (function step() {
      var p = ms ? Math.min(1, (Date.now() - now) / ms) : 1;
      k.marker.setLatLng([from.lat + (to.lat - from.lat) * p, from.lng + (to.lng - from.lng) * p]);
      if (p < 1) k.frame = requestAnimationFrame(step);
    })();
  }

  // A straight line that reaches from one end to the other, once.
  function grow(line, a, b) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var t0 = Date.now();
    (function step() {
      var p = Math.min(1, (Date.now() - t0) / 600);
      line.setLatLngs([[a.lat, a.lng], [a.lat + (b.lat - a.lat) * p, a.lng + (b.lng - a.lng) * p]]);
      if (p < 1) requestAnimationFrame(step);
    })();
  }

  function put(m) {
    var look = JSON.stringify(icon(m)), k = marks[m.id];
    if (k && k.draggable !== !!m.draggable) { k.marker.remove(); k = null; }
    if (!k) {
      k = marks[m.id] = { look: look, draggable: !!m.draggable, at: Date.now(), marker: L.marker([m.lat, m.lng], {
        icon: L.divIcon(icon(m)), draggable: !!m.draggable, autoPan: true, keyboard: false,
        zIndexOffset: m.kind === 'rider' || m.above ? 1000 : 0 }).addTo(map) };
      k.marker.on('click', function () { tell({ type: 'mark', id: m.id }); });
      k.marker.on('dragend', function () { var p = k.marker.getLatLng(); tell({ type: 'moved', id: m.id, lat: p.lat, lng: p.lng }); });
    } else {
      if (k.look !== look) { k.look = look; k.marker.setIcon(L.divIcon(icon(m))); }
      if (m.kind === 'rider') { if (!k.to || k.to.lat !== m.lat || k.to.lng !== m.lng) glide(k, m); }
      else k.marker.setLatLng([m.lat, m.lng]);
    }
    k.to = { lat: m.lat, lng: m.lng };
    // Turned on the element itself: a new icon on every turn would make the motorcycle jump.
    var el = k.marker.getElement(), moto = el && el.querySelector('.moto');
    if (moto) moto.style.transform = 'rotate(' + (m.deg || 0) + 'deg)';
  }

  function fit() {
    var pts = Object.keys(marks).map(function (id) { return [marks[id].to.lat, marks[id].to.lng]; });
    if (pts.length === 1) map.setView(pts[0], 17);
    else if (pts.length) map.fitBounds(pts, { paddingTopLeft: [50, 60], paddingBottomRight: [80, 36], maxZoom: 17 });
  }

  var DO = {
    start: function (c) { started = true; map.setView([c.view.lat, c.view.lng], c.view.zoom, { animate: false }); },
    go: function (c) { map.setView([c.view.lat, c.view.lng], c.view.zoom, { animate: !!c.animate }); },
    fit: fit,
    still: function () { zoom.remove(); },
    draw: function (c) {
      var keep = {};
      c.marks.forEach(function (m) { keep[m.id] = 1; put(m); });
      Object.keys(marks).forEach(function (id) {
        if (!keep[id]) { cancelAnimationFrame(marks[id].frame); marks[id].marker.remove(); delete marks[id]; }
      });
      lines.clearLayers();
      c.lines.forEach(function (l) {
        var drawn = L.polyline(l.points.map(function (p) { return [p.lat, p.lng]; }), { color: l.color, weight: l.weight || 3, opacity: .85, dashArray: l.dashed ? '6 6' : null, interactive: false }).addTo(lines);
        if (l.grow && !grown && l.points.length === 2) { grown = true; grow(drawn, l.points[0], l.points[1]); }
      });
      // Everything is framed when what is on the map changes, not on every step of the courier.
      if (fitKey !== c.fitKey && !(fitKey === null && started)) fit();
      fitKey = c.fitKey;
    }
  };
  window.mapDo = function (c) { DO[c.type](c); };
  if (!native) addEventListener('message', function (e) { if (e.source === parent) window.mapDo(JSON.parse(e.data)); });

  map.on('click', function (e) { tell({ type: 'press', lat: e.latlng.lat, lng: e.latlng.lng }); });
  map.on('moveend', function () { var c = map.getCenter(); tell({ type: 'view', lat: c.lat, lng: c.lng, zoom: map.getZoom() }); });
  new ResizeObserver(function () { map.invalidateSize({ animate: false }); }).observe(document.getElementById('map'));
  tell({ type: 'ready' });
})();
`;

export const MARK_COLOR = { shop: color.sign, customer: '#C0392B', rider: color.sign } as const;

const json = (v: unknown) => JSON.stringify(v).replaceAll('<', '\\u003c');

/** The whole map as one page with nothing to fetch but the street pictures. */
export const MAP_PAGE = `<!doctype html><html lang="ar"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><style>${LEAFLET_CSS}${CSS}</style></head><body><div id="map"></div><script>${LEAFLET_JS}</script><script>var TILES=${json(MAP_TILES)},HOME=${json(MAP_HOME)},COLORS=${json(MARK_COLOR)},MOTO=${json(RIDER_SVG)};${SCRIPT}</script></body></html>`;
