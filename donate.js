// Donate page script
attachAuthUI();

const uploadForm = document.getElementById('upload-form');
const uploadResult = document.getElementById('upload-result');
const imageInput = document.querySelector('input[name="image"]');

if (imageInput){
  imageInput.addEventListener('change', (e)=>{
    const f = e.target.files[0];
    if (!f) return;
    const url = URL.createObjectURL(f);
    uploadResult.innerHTML = `<img src="${url}" style="max-width:220px;border-radius:8px;margin-top:8px"/>`;
  });
}

if (uploadForm){
  uploadForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = new FormData(uploadForm);
    try{
      const res = await fetch('/api/products', { method: 'POST', body: data });
      const j = await res.json();
      if (j.id){
        showToast('Uploaded — pending approval');
        uploadResult.innerHTML = `Uploaded! Product ID: ${j.id}`;
        uploadForm.reset();
      } else {
        uploadResult.textContent = JSON.stringify(j);
      }
    }catch(err){
      uploadResult.textContent = err.error || 'Upload failed';
      showToast(err.error || 'Upload failed');
    }
  });
}
