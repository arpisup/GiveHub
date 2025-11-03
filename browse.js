// Browse page script
const searchInput = document.getElementById('search');
const productsEl = document.getElementById('products');

let currentCategory = '';
async function loadProducts(){
  const products = await api('/api/products' + (currentCategory?`?category=${encodeURIComponent(currentCategory)}`:''));
  render(products);
}

function render(items){
  productsEl.innerHTML = '';
  if (!items || !items.length){ productsEl.innerHTML = '<div class="muted">No items available yet.</div>'; return; }
  items.forEach(p => {
    const el = document.createElement('div'); el.className='product';
    el.innerHTML = `
      ${p.image ? `<img src="${p.image}" alt="${escapeHtml(p.name)}"/>` : ''}
      <h3>${escapeHtml(p.name)}</h3>
      <p class="muted">${escapeHtml((p.description||'').slice(0,120))}</p>
      <div class="admin-actions">
        <button onclick="openDetails(${p.id})">Details</button>
        <button onclick="openClaim(${p.id})">Claim</button>
      </div>
    `;
    productsEl.appendChild(el);
  });
}

function filterByQuery(q){
  q = (q||'').toLowerCase();
  api('/api/products' + (currentCategory?`?category=${encodeURIComponent(currentCategory)}`:''))
  .then(items => {
    const filtered = items.filter(p => (`${p.name} ${p.description||''}`).toLowerCase().includes(q));
    render(filtered);
  });
}

if (searchInput){
  searchInput.addEventListener('input', debounce(()=> filterByQuery(searchInput.value), 200));
}

document.querySelectorAll('.filters .btn').forEach(btn => {
  btn.addEventListener('click', ()=> {
    currentCategory = btn.getAttribute('data-cat')||'';
    filterByQuery(searchInput?searchInput.value:'');
  });
});

// detail / claim / track
window.openDetails = async (id) => {
  try{
    const p = await api(`/api/products/${id}`);
    const html = `
      <div class="grid">
        <div>${p.image?`<img src="${p.image}"/>`:''}</div>
        <div>
          <h3>${escapeHtml(p.name)}</h3>
          <p class="muted">${escapeHtml(p.description||'')}</p>
          <p><strong>Status:</strong> ${escapeHtml(p.status)}</p>
          <p><strong>Area:</strong> ${escapeHtml(p.area||'N/A')}</p>
          <div class="admin-actions"><button onclick="openTrack(${p.id})">Track</button><button onclick="openClaim(${p.id})">Claim</button></div>
        </div>
      </div>`;
    showModal(html);
  }catch(e){ showToast('Unable to load details'); }
}

window.openClaim = async (id) => {
  const claimant = prompt('Your name or org claiming this item');
  if (!claimant) return;
  const area = prompt('Area / city where this will go');
  if (!area) return;
  await fetch(`/api/products/${id}/claim`, { method: 'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ claimant, area }) });
  showToast('Claim recorded. Thank you.');
  loadProducts();
}

window.openTrack = async (id) => {
  try{
    const data = await api(`/api/products/${id}/track`);
    const header = `<div class="flow-summary"><h3>${escapeHtml(data.name)} <small class="muted">${data.tracking_code?`#${escapeHtml(data.tracking_code)}`:''}</small></h3><p class="muted">Status: ${escapeHtml(data.status)}${data.area?` • Area: ${escapeHtml(data.area)}`:''}</p></div>`;
    showModal(header + buildTrackingFlow(data));
  }catch(e){ showToast('Not found'); }
}

loadProducts();
