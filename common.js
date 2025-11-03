// Common utilities for all pages
const api = async (path, opts={}) => {
  const token = localStorage.getItem('gh_token');
  opts.headers = opts.headers || {};
  if (token) opts.headers['Authorization'] = 'Bearer ' + token;
  const res = await fetch(path, opts);
  if (res.status === 204) return null;
  const text = await res.text();
  try{ const json = JSON.parse(text || '{}'); if (!res.ok) throw json; return json; } catch(e){ if (!res.ok) throw { error: text || 'Request failed' }; return text; }
};

function escapeHtml(s){ return (s||'').replace(/[&<>\"']/g, c=>({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":"&#39;" })[c]); }
function debounce(fn, wait){ let t; return (...a)=>{ clearTimeout(t); t=setTimeout(()=>fn(...a), wait); }; }

// Toasts & modal
function showModal(html){
  let bd = document.createElement('div'); bd.className='modal-backdrop';
  bd.innerHTML = `<div class="modal">${html}<div style="text-align:right;margin-top:12px"><button id="modal-close">Close</button></div></div>`;
  document.body.appendChild(bd);
  bd.querySelector('#modal-close').addEventListener('click', ()=> bd.remove());
}
function showToast(msg){ const c=document.querySelector('.toast-container')||(()=>{const el=document.createElement('div');el.className='toast-container';document.body.appendChild(el);return el;})(); const t=document.createElement('div');t.className='toast';t.textContent=msg;c.appendChild(t); setTimeout(()=>{ t.style.transition='opacity .4s'; t.style.opacity=0; setTimeout(()=>t.remove(),420); }, 3500); }

// Auth helpers
function isAuthenticated(){ return !!localStorage.getItem('gh_token'); }
function attachAuthUI(){
  const loginBtn = document.getElementById('login-btn');
  const logoutBtn = document.getElementById('logout-btn');
  const authMsg = document.getElementById('auth-msg');
  const modal = document.getElementById('login-modal');
  const closeBtn = document.getElementById('auth-close');
  const welcome = document.getElementById('welcome');
  function refresh(){
    const token = localStorage.getItem('gh_token');
    if (welcome) welcome.textContent = token ? 'Signed in' : 'Not signed in';
    if (loginBtn) loginBtn.classList.toggle('hidden', !!token);
    if (logoutBtn) logoutBtn.classList.toggle('hidden', !token);
  }
  if (loginBtn) loginBtn.addEventListener('click', ()=> modal && modal.classList.remove('hidden'));
  if (logoutBtn) logoutBtn.addEventListener('click', ()=> { localStorage.removeItem('gh_token'); refresh(); });
  if (closeBtn) closeBtn.addEventListener('click', ()=> modal && modal.classList.add('hidden'));
  const doLogin = document.getElementById('do-login');
  const doRegister = document.getElementById('do-register');
  if (doLogin) doLogin.addEventListener('click', async ()=>{
    const f = document.getElementById('auth-form');
    const data = { username: f.username.value.trim(), password: f.password.value };
    const res = await fetch('/api/auth/login', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify(data) });
    const j = await res.json();
    if (!res.ok){ if (authMsg) authMsg.textContent = j.error || 'Login failed'; return; }
    localStorage.setItem('gh_token', j.token); if (authMsg) authMsg.textContent = 'Signed in'; modal && modal.classList.add('hidden'); refresh();
  });
  if (doRegister) doRegister.addEventListener('click', async ()=>{
    const f = document.getElementById('auth-form');
    const data = { username: f.username.value.trim(), password: f.password.value };
    const res = await fetch('/api/auth/register', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify(data) });
    const j = await res.json();
    if (!res.ok){ if (authMsg) authMsg.textContent = j.error || 'Register failed'; return; }
    if (authMsg) authMsg.textContent = 'Registered. Please sign in.';
  });
  refresh();
}

// Tracking flow builder
function formatDate(iso){ try { const d=new Date(iso); return d.toLocaleString(); } catch(e){ return iso||''; } }
function buildTrackingFlow(data){
  const history = Array.isArray(data) ? data : (data && data.tracking_history) || [];
  const steps = [...history].sort((a,b)=> (a.t||'').localeCompare(b.t||''));
  if (!steps.length) return '<div class="muted">No tracking updates yet.</div>';
  let html = '<div class="flow">';
  for (const s of steps){
    const title = escapeHtml(s.status || 'Update');
    const meta = [s.t?formatDate(s.t):'', s.area?('Area: '+escapeHtml(s.area)):''].filter(Boolean).join(' • ');
    const note = escapeHtml(s.note || '');
    html += `<div class="flow-step"><div class="dot"></div><div class="title">${title}</div><div class="meta">${meta}</div>${note?`<div class="note">${note}</div>`:''}</div>`;
  }
  html += '</div>';
  return html;
}

window.api = api; window.escapeHtml = escapeHtml; window.showToast = showToast; window.showModal = showModal; window.debounce = debounce; window.isAuthenticated = isAuthenticated; window.attachAuthUI = attachAuthUI; window.buildTrackingFlow = buildTrackingFlow;
