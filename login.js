document.getElementById('login-form-page')?.addEventListener('submit', async function(e){
  e.preventDefault();
  const username = this.username.value;
  const password = this.password.value;
  const res = await fetch('/api/login', {
    method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({username,password})
  });
  const data = await res.json();
  if(res.ok){
    if(data.role === 'admin') window.location.href = 'admin.html';
    else window.location.href = 'index.html';
  } else alert(data.msg);
});