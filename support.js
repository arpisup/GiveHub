// Support page script
const form = document.getElementById('support-form');
const result = document.getElementById('support-result');
if (form){
  form.addEventListener('submit', async (e)=>{
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form).entries());
    try{
      const res = await fetch('/api/support', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify(data) });
      const j = await res.json();
      if (!res.ok){ result.textContent = j.error || 'Failed to send'; return; }
      result.textContent = 'Thanks! Your ticket ID: ' + j.id;
      showToast('Support message sent');
      form.reset();
    }catch(err){ result.textContent = err.error || 'Error sending message'; }
  });
}
