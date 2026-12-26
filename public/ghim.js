// Ghim và vòng tròn dùng chung cho bản đồ Google và bản đồ miễn phí.

export function pin({ name, label, photo, icon, className = '' }) {
  const node = document.createElement('div');
  node.className = `ghim ${className}`;
  let circle;
  if (photo) {
    circle = document.createElement('img');
    circle.src = `/anh/${photo}`;
    circle.alt = '';
  } else {
    circle = document.createElement('span');
    if (icon) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.innerHTML = icon; // Biểu tượng cố định trong lib/views.js.
      circle.append(svg);
    }
  }
  circle.className = 'ghim-tron';
  const text = document.createElement('span');
  text.className = 'ghim-chu';
  text.textContent = name;
  const distance = document.createElement('b');
  distance.textContent = label ?? '';
  distance.hidden = !label;
  text.append(distance);
  node.append(circle, text);
  return {
    node,
    setName(value) { text.firstChild.data = value; },
    setDistance(value, nearest) {
      distance.textContent = value ?? '';
      distance.hidden = !value;
      node.classList.toggle('ghim-gan', Boolean(nearest));
    },
  };
}

// Điểm trên vòng tròn quanh vị trí gần đúng. Vị trí đúng có `radius` bằng 0.
export function ring({ lat, lng, radius }) {
  const north = radius / 111320;
  const east = north / Math.cos(lat * Math.PI / 180);
  return Array.from({ length: 49 }, (_, i) => {
    const angle = (i / 48) * 2 * Math.PI;
    return { lat: lat + north * Math.sin(angle), lng: lng + east * Math.cos(angle) };
  });
}
