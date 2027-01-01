// Lightweight retained-DOM helpers (zero innerHTML dumps)

export function el(tag, props = null, ...children) {
  const node = document.createElement(tag);
  if (props) {
    for (const [key, val] of Object.entries(props)) {
      if (val === undefined || val === null || val === false) continue;
      if (key === 'className') {
        node.className = val;
      } else if (key === 'text') {
        node.textContent = String(val);
      } else if (key === 'dataset') {
        for (const [dk, dv] of Object.entries(val)) {
          if (dv !== undefined && dv !== null) node.dataset[dk] = String(dv);
        }
      } else if (key === 'style' && typeof val === 'object') {
        Object.assign(node.style, val);
      } else if (key.startsWith('on') && typeof val === 'function') {
        node.addEventListener(key.slice(2).toLowerCase(), val);
      } else if (key in node && key !== 'list' && key !== 'type') {
        node[key] = val;
      } else {
        node.setAttribute(key, val === true ? '' : String(val));
      }
    }
  }
  appendChildren(node, children);
  return node;
}

export function svgEl(tag, attrs = null, ...children) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  if (attrs) {
    for (const [key, val] of Object.entries(attrs)) {
      if (val === undefined || val === null) continue;
      if (key === 'text') {
        node.textContent = String(val);
      } else {
        node.setAttribute(key, String(val));
      }
    }
  }
  appendChildren(node, children);
  return node;
}

function appendChildren(parent, children) {
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    if (Array.isArray(child)) {
      appendChildren(parent, child);
    } else if (typeof child === 'string' || typeof child === 'number') {
      parent.appendChild(document.createTextNode(String(child)));
    } else {
      parent.appendChild(child);
    }
  }
}

export function setText(node, text) {
  if (!node) return;
  const str = String(text ?? '');
  if (node.textContent !== str) node.textContent = str;
}

export function setWidth(node, pct) {
  if (!node) return;
  const clamped = Math.max(0, Math.min(100, pct));
  const next = `${clamped.toFixed(2)}%`;
  if (node.style.width !== next) node.style.width = next;
}

export function setClass(node, className, on) {
  if (node) node.classList.toggle(className, !!on);
}

export function setHidden(node, hidden) {
  if (node && node.hidden !== !!hidden) node.hidden = !!hidden;
}

export function stopInputBubble(inputNode) {
  inputNode.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') {
      inputNode.blur();
    }
  });
  inputNode.addEventListener('keyup', (e) => {
    e.stopPropagation();
  });
  return inputNode;
}
