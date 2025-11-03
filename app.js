const api = async (path, opts={}) => {
  const token = localStorage.getItem('gh_token');
  opts.headers = opts.headers || {};
  if (token) opts.headers['Authorization'] = 'Bearer ' + token;
  const res = await fetch(path, opts);
  if (res.status === 204) return null;
  const text = await res.text();
  try{ const json = JSON.parse(text || '{}'); if (!res.ok) throw json; return json; } catch(e){
    // fallback to raw text
    if (!res.ok) throw { error: text || 'Request failed' };
    return text;
  }
}

// Upload form
const uploadForm = document.getElementById('upload-form');
uploadForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = new FormData(uploadForm);
  try{
    const res = await fetch('/api/products', { method: 'POST', body: data });
    const j = await res.json();
    document.getElementById('upload-result').textContent = j.id ? `Uploaded! Product ID: ${j.id}` : JSON.stringify(j);
    uploadForm.reset();
    showToast('Uploaded — awaiting approval', 'success');
    loadProducts();
  }catch(e){
    document.getElementById('upload-result').textContent = e.error || 'Upload failed';
    showToast(e.error || 'Upload failed', 'error');
  }
});

// Load approved products
async function loadProducts(){
  const search = document.getElementById('search').value.trim().toLowerCase();
  const products = await api('/api/products');
  const container = document.getElementById('products');
  container.innerHTML = '';
  const filtered = products.filter(p => {
    if (!search) return true;
    const text = `${p.name} ${p.description || ''}`.toLowerCase();
    return text.includes(search);
  });
  if (!filtered || filtered.length === 0) container.innerHTML = '<div class="muted">No items match your search.</div>';
  filtered.forEach(p => {
    const el = document.createElement('div'); el.className = 'product';
    el.innerHTML = `
      ${p.image ? `<img src="${p.image}"/>` : ''}
      <h3>${escapeHtml(p.name)}</h3>
      <p class="muted">${escapeHtml((p.description||'').slice(0,120))}</p>
      <div class="admin-actions">
        <button onclick="openDetails(${p.id})">Details</button>
        <button onclick="openClaim(${p.id})">Claim</button>
      </div>
    `;
    container.appendChild(el);
  });
}

function escapeHtml(s){ return (s||'').replace(/[&<>\"']/g, c=>({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":"&#39;" })[c]); }

// Admin view
const adminToggle = document.getElementById('admin-toggle');
const adminSection = document.getElementById('admin');
adminToggle.addEventListener('click', async () => {
  if (!isAuthenticated()) return showAuth();
  adminSection.classList.toggle('hidden');
  if (!adminSection.classList.contains('hidden')) loadAdmin();
});

async function loadAdmin(){
  const rows = await api('/api/admin/products');
  const list = document.getElementById('admin-list');
  list.innerHTML = '';
  rows.filter(r=>r.status==='pending').forEach(r => {
    const div = document.createElement('div'); div.className='product';
    div.innerHTML = `
      ${r.image ? `<img src="${r.image}"/>` : ''}
      <h3>${escapeHtml(r.name)} <small class="muted">(#${r.id})</small></h3>
      <p class="muted">${escapeHtml(r.description||'')}</p>
      <div class="admin-actions">
        <button onclick="approve(${r.id})">Approve</button>
      </div>
    `;
    list.appendChild(div);
  });
}

window.approve = async (id) => {
  try{
    await api(`/api/admin/products/${id}/approve`, { method: 'POST' });
    showToast('Product approved', 'success');
    await loadAdmin();
    await loadProducts();
  }catch(e){ showToast(e.error || 'Approve failed', 'error'); }
}

// Claim modal (simple prompt)
window.openClaim = async (id) => {
  const claimant = prompt('Your name or org claiming this item');
  if (!claimant) return;
  const area = prompt('Area / city where this will go');
  if (!area) return;
  await fetch(`/api/products/${id}/claim`, { method: 'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ claimant, area }) });
  alert('Claim recorded. Thank you.');
  loadProducts();
}

// Tracking
const trackSection = document.getElementById('tracking');
const trackBtn = document.getElementById('track-btn');
trackBtn.addEventListener('click', async () => {
  const id = document.getElementById('track-id').value.trim();
  if (!id) return alert('Enter product id');
  openTrack(id);
});

window.openTrack = async (id) => {
  const out = document.getElementById('track-output');
  if (out) out.textContent = 'Loading...';
  try{
    const data = await api(`/api/products/${id}/track`);
    if (out){
      const header = `<div class=\"flow-summary\"><h3>${escapeHtml(data.name)} <small class=\"muted\">${data.tracking_code?`#${escapeHtml(data.tracking_code)}`:''}</small></h3><p class=\"muted\">Status: ${escapeHtml(data.status)}${data.area?` • Area: ${escapeHtml(data.area)}`:''}</p></div>`;
      out.innerHTML = header + buildTrackingFlow(data);
      trackSection.classList.remove('hidden');
    } else {
      const header = `<div class=\"flow-summary\"><h3>${escapeHtml(data.name)}</h3><p class=\"muted\">Status: ${escapeHtml(data.status)}${data.area?` • Area: ${escapeHtml(data.area)}`:''}</p></div>`;
      showModal(header + buildTrackingFlow(data));
    }
  }catch(e){ if (out) out.textContent = 'Not found'; }
}

// product details modal
window.openDetails = async (id) => {
  try{
    const p = await api(`/api/products/${id}`);
    const html = `
      <div class="grid">
        <div><img src="${p.image||''}" alt="${escapeHtml(p.name)}"/></div>
        <div>
          <h3>${escapeHtml(p.name)}</h3>
          <p class="muted">${escapeHtml(p.description||'')}</p>
          <p><strong>Status:</strong> ${escapeHtml(p.status)}</p>
          <p><strong>Area:</strong> ${escapeHtml(p.area||'N/A')}</p>
          <p><strong>Tracking:</strong></p>
          ${buildTrackingFlow(p)}
          <div style="margin-top:12px"><button onclick="openClaim(${p.id})">Claim this item</button></div>
        </div>
      </div>
    `;
    showModal(html);
  }catch(e){ showToast('Could not load details', 'error'); }
}

// Initial load
loadProducts();

document.getElementById('search').addEventListener('input', debounce(loadProducts, 200));

/* Image preview for upload */
const imageInput = document.querySelector('input[name="image"]');
const uploadResult = document.getElementById('upload-result');
if (imageInput){
  imageInput.addEventListener('change', (e)=>{
    const f = e.target.files[0];
    if (!f) return;
    const url = URL.createObjectURL(f);
    uploadResult.innerHTML = `<img src="${url}" style="max-width:180px;border-radius:8px;margin-top:8px"/>`;
  });
}

/* Modal & Toast utilities */
function showModal(html){
  let bd = document.createElement('div'); bd.className='modal-backdrop';
  bd.innerHTML = `<div class="modal">${html}<div style="text-align:right;margin-top:12px"><button id="modal-close">Close</button></div></div>`;
  document.body.appendChild(bd);
  bd.querySelector('#modal-close').addEventListener('click', ()=> bd.remove());
}

function showToast(msg, kind='info'){
  const c = document.querySelector('.toast-container') || (()=>{ const el=document.createElement('div'); el.className='toast-container'; document.body.appendChild(el); return el; })();
  const t = document.createElement('div'); t.className='toast'; t.textContent = msg;
  c.appendChild(t);
  setTimeout(()=>{ t.style.transition='opacity .4s'; t.style.opacity=0; setTimeout(()=>t.remove(),420); }, 3500);
}

function debounce(fn, wait){
  let t; return (...args)=>{ clearTimeout(t); t=setTimeout(()=>fn(...args), wait); };
}

// --- Auth UI ---
function isAuthenticated(){ return !!localStorage.getItem('gh_token'); }

const loginBtn = document.getElementById('login-btn');
const logoutBtn = document.getElementById('logout-btn');
const authBarWelcome = document.getElementById('welcome');
const loginModal = document.getElementById('login-modal');
const authClose = document.getElementById('auth-close');

function refreshAuthUI(){
  const token = localStorage.getItem('gh_token');
  if (token){
    authBarWelcome.textContent = 'Signed in';
    loginBtn.classList.add('hidden');
    logoutBtn.classList.remove('hidden');
  } else {
    authBarWelcome.textContent = 'Not signed in';
    loginBtn.classList.remove('hidden');
    logoutBtn.classList.add('hidden');
  }
}

loginBtn.addEventListener('click', () => showAuth());
logoutBtn.addEventListener('click', () => { localStorage.removeItem('gh_token'); refreshAuthUI(); });
authClose.addEventListener('click', () => loginModal.classList.add('hidden'));

function showAuth(){ loginModal.classList.remove('hidden'); }

document.getElementById('do-login').addEventListener('click', async () => {
  const f = document.querySelector('#auth-form');
  const data = { username: f.username.value.trim(), password: f.password.value };
  try{
    const res = await fetch('/api/auth/login', { method: 'POST', headers:{'content-type':'application/json'}, body: JSON.stringify(data) });
    const j = await res.json();
    if (!res.ok) { document.getElementById('auth-msg').textContent = j.error || 'Login failed'; return; }
    localStorage.setItem('gh_token', j.token);
    document.getElementById('auth-msg').textContent = 'Signed in';
    loginModal.classList.add('hidden');
    refreshAuthUI();
  }catch(e){ document.getElementById('auth-msg').textContent = e.error || 'Login error'; }
});

document.getElementById('do-register').addEventListener('click', async () => {
  const f = document.querySelector('#auth-form');
  const data = { username: f.username.value.trim(), password: f.password.value };
  try{
    const res = await fetch('/api/auth/register', { method: 'POST', headers:{'content-type':'application/json'}, body: JSON.stringify(data) });
    const j = await res.json();
    if (!res.ok) { document.getElementById('auth-msg').textContent = j.error || 'Register failed'; return; }
    document.getElementById('auth-msg').textContent = 'Registered. Please sign in.';
  }catch(e){ document.getElementById('auth-msg').textContent = e.error || 'Register error'; }
});

refreshAuthUI();
