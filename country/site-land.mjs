const svgNS = 'http://www.w3.org/2000/svg';
const degreesToRadians = Math.PI / 180;
const webMercatorRadius = 6378137;
const authalicRadius = 6371007.18;

export function siteLandFor(features, site) {
  return features.find(({properties}) =>
    (properties.siteId && properties.siteId === site.site_id) ||
    (properties.siteKey && properties.siteKey === site.physical_site_stable_key)
  );
}

export function campusHectares(geometry) {
  return geometry.coordinates.reduce((total, rings) => {
    return total + rings.reduce((area, ring, ringIndex) => {
      let sum = 0;
      for (let index = 1; index < ring.length; index++) {
        const [lon1, lat1] = ring[index - 1];
        const [lon2, lat2] = ring[index];
        const delta = ((lon2 - lon1 + 540) % 360 - 180) * degreesToRadians;
        sum += delta * (Math.sin(lat1 * degreesToRadians) + Math.sin(lat2 * degreesToRadians));
      }
      const hectares = Math.abs(sum) * authalicRadius ** 2 / 20000;
      return area + (ringIndex === 0 ? hectares : -hectares);
    }, 0);
  }, 0);
}

function element(parent, tag, attributes) {
  const node = parent.ownerDocument.createElementNS(svgNS, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  parent.append(node);
  return node;
}

export function drawCampusOutline(parent, geometry, project) {
  const path = geometry.coordinates.flatMap(polygon => polygon.map(ring =>
    ring.map((point, index) => (index ? 'L' : 'M') + project(...point).join(',')).join(' ') + 'Z'
  )).join(' ');
  return element(parent, 'path', {d: path, class: 'campus-outline', 'fill-rule': 'evenodd'});
}

export function campusPreview(parent, feature) {
  const {geometry, properties} = feature;
  const project = (lon, lat) => [
    webMercatorRadius * lon * degreesToRadians,
    webMercatorRadius * Math.asinh(Math.tan(lat * degreesToRadians))
  ];
  const points = geometry.coordinates.flat(2).map(point => project(...point));
  const [xs, ys] = [0, 1].map(axis => points.map(point => point[axis]));
  const padding = 100;
  const left = Math.min(...xs) - padding;
  const top = Math.max(...ys) + padding;
  const width = Math.max(...xs) - left + padding;
  const height = top - Math.min(...ys) + padding;
  const resolution = 600 / width;
  const pixelsHigh = Math.ceil(height * resolution);
  const imageHeight = pixelsHigh / resolution;
  const bbox = [left, top - imageHeight, left + width, top];
  const params = new URLSearchParams({
    bbox: bbox.join(','), bboxSR: '3857', imageSR: '3857',
    size: '600,' + pixelsHigh, format: 'jpg', f: 'image'
  });
  const svg = element(parent, 'svg', {
    viewBox: '0 0 600 ' + pixelsHigh,
    role: 'img',
    'aria-label': 'Measured outline of ' + properties.name,
    class: 'campus-preview'
  });
  element(svg, 'image', {
    width: 600, height: pixelsHigh,
    href: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?' + params
  });
  drawCampusOutline(svg, geometry, (lon, lat) => {
    const [x, y] = project(lon, lat);
    return [(x - left) * resolution, (top - y) * resolution];
  });
}
