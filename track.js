// Track page script
const btn = document.getElementById('track-btn');
const output = document.getElementById('track-output');
btn.addEventListener('click', async ()=>{
  const id = document.getElementById('track-id').value.trim();
  if (!id) { showToast('Enter product id'); return; }
  output.innerHTML = '<div class="muted">Loading...</div>';
  try{
    const data = await api(`/api/products/${id}/track`);
    const header = `<div class="flow-summary"><h3>${escapeHtml(data.name)} <small class="muted">${data.tracking_code?`#${escapeHtml(data.tracking_code)}`:''}</small></h3><p class="muted">Status: ${escapeHtml(data.status)}${data.area?` • Area: ${escapeHtml(data.area)}`:''}</p></div>`;
    output.innerHTML = header + buildTrackingFlow(data);
  }catch(e){ output.textContent = 'Not found'; }
});
