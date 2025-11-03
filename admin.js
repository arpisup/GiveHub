// Admin page script
attachAuthUI();

async function requireAuth(){ if (!isAuthenticated()) { showToast('Please sign in'); return false; } return true; }

async function loadAdmin(){
  if (!await requireAuth()) return;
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

  // recent products for tracking
  const recent = document.getElementById('admin-recent');
  if (recent){
    recent.innerHTML = '';
    rows.slice(0,12).forEach(r => {
      const div = document.createElement('div'); div.className='product';
      div.innerHTML = `
        ${r.image ? `<img src="${r.image}"/>` : ''}
        <h3>${escapeHtml(r.name)} <small class="muted">(#${r.id})</small></h3>
        <p class="muted">${escapeHtml((r.description||'').slice(0,80))}</p>
        <p class="muted"><strong>Status:</strong> ${escapeHtml(r.status)} ${r.area?` • <strong>Area:</strong> ${escapeHtml(r.area)}`:''}</p>
      `;
      recent.appendChild(div);
    });
  }

  // support tickets
  try{
    const tickets = await api('/api/admin/support');
    let container = document.getElementById('support-list');
    if (!container){
      const sec = document.createElement('section'); sec.className='card';
      sec.innerHTML = '<h2>Support tickets</h2><div id="support-list" class="grid"></div>';
      document.querySelector('main.container').appendChild(sec);
      container = sec.querySelector('#support-list');
    }
    container.innerHTML = '';
    tickets.forEach(t => {
      const d = document.createElement('div'); d.className='product';
      d.innerHTML = `
        <h3>${escapeHtml(t.subject)} <small class="muted">(#${t.id})</small></h3>
        <p class="muted"><strong>From:</strong> ${escapeHtml(t.name)} &lt;${escapeHtml(t.email)}&gt;</p>
        <p>${escapeHtml((t.message||'').slice(0,220))}</p>
        <p class="muted"><strong>Status:</strong> ${escapeHtml(t.status)}</p>
        <div class="admin-actions">
          ${t.status==='resolved' ? '<span class="muted">Resolved</span>' : `<button onclick="resolveTicket(${t.id})">Mark resolved</button>`}
        </div>
      `;
      container.appendChild(d);
    });
  }catch(e){ /* ignore */ }
}

window.approve = async (id) => {
  try{
    await api(`/api/admin/products/${id}/approve`, { method: 'POST' });
    showToast('Product approved');
    loadAdmin();
  }catch(e){ showToast(e.error || 'Approve failed'); }
}

loadAdmin();

// Tracking form
document.getElementById('trk-submit').addEventListener('click', async ()=>{
  if (!await requireAuth()) return;
  const id = document.getElementById('trk-id').value.trim();
  const status = document.getElementById('trk-status').value.trim();
  const area = document.getElementById('trk-area').value.trim();
  const note = document.getElementById('trk-note').value.trim();
  if (!id) { showToast('Enter Product ID'); return; }
  try{
    await api(`/api/admin/products/${id}/track`, { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ status, area, note })});
    showToast('Tracking updated');
    loadAdmin();
  }catch(e){ showToast(e.error || 'Update failed'); }
});

window.resolveTicket = async (id) => {
  try{
    await api(`/api/admin/support/${id}/resolve`, { method:'POST' });
    showToast('Ticket resolved');
    loadAdmin();
  }catch(e){ showToast(e.error || 'Failed to resolve'); }
}
