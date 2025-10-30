// common utils
function fmt(v){ return Number(v).toLocaleString('vi-VN') + '₫'; }
async function api(path, method='GET', body=null){
  const opt = { method, headers:{} };
  if(body){ opt.headers['Content-Type']='application/json'; opt.body = JSON.stringify(body); }
  const res = await fetch(path, opt);
  return res;
}

// load featured and categories on index
async function loadHome(){
  // featured
  const f = await (await fetch('/api/products?featured=1')).json();
  const fg = document.getElementById('featured-grid');
  if(fg){
    fg.innerHTML = '';
    f.forEach(p=> fg.appendChild(makeCard(p)));
  }
  // categories (simple filtering)
  const all = await (await fetch('/api/products')).json();
  const clothes = all.filter(x=> x.category && x.category.includes('Quần Áo'));
  const bags = all.filter(x=> x.category && x.category.includes('Túi'));
  const acc = all.filter(x=> x.category && x.category.includes('Phụ Kiện'));
  const setById = [['cat-clothes',clothes],['cat-bags',bags],['cat-accessories',acc]];
  setById.forEach(([id,arr])=>{
    const el = document.getElementById(id);
    if(!el) return;
    el.innerHTML = '';
    arr.forEach(p=> el.appendChild(makeCard(p)));
  });
}

function makeCard(p){
  const div = document.createElement('div');
  div.className = 'product-card';
  if(p.price_old && p.price_old>0){
    const sale = Math.round((1 - (p.price/p.price_old)) * 100);
    if(sale>0) div.innerHTML += `<div class="badge">-${sale}%</div>`;
  }
  div.innerHTML += `<img src="images/${p.img}" alt="${p.name}">
    <h3>${p.name}</h3>
    <div><span class="price">${fmt(p.price)}</span>${p.price_old?'<span class="price-old">'+fmt(p.price_old)+'</span>':''}</div>
    <button class="btn add-to-cart">Thêm vào giỏ</button>`;
  // add event
  div.querySelector('.add-to-cart').addEventListener('click', ()=>{
    addToCart({id:p.id, name:p.name, price:p.price, img:p.img});
  });
  return div;
}

// ---------- cart (localStorage) ----------
function getCart(){ return JSON.parse(localStorage.getItem('mcart')||'[]'); }
function saveCart(c){ localStorage.setItem('mcart', JSON.stringify(c)); updateCartUI(); }
function addToCart(item){
  const c = getCart();
  const ex = c.find(x=> x.id === item.id);
  if(ex) ex.qty++;
  else c.push({...item, qty:1});
  saveCart(c);
  alert('Đã thêm vào giỏ hàng');
}
function updateCartUI(){
  const list = document.getElementById('cart-items');
  if(!list) return;
  const c = getCart();
  list.innerHTML = '';
  let total = 0;
  c.forEach(it=>{
    total += it.price * it.qty;
    const row = document.createElement('div');
    row.className = 'cart-item';
    row.innerHTML = `<img src="images/${it.img}" alt=""><div style="flex:1">
      <div><strong>${it.name}</strong></div>
      <div>${fmt(it.price)} x <input type="number" min="1" value="${it.qty}" style="width:60px" data-id="${it.id}"></div>
    </div>
    <div><button class="btn remove" data-id="${it.id}">Xóa</button></div>`;
    list.appendChild(row);
  });
  document.getElementById('cart-total').innerText = 'Tổng: ' + fmt(total);
  // attach events
  list.querySelectorAll('input[type=number]').forEach(inp=>{
    inp.addEventListener('change', (e)=>{
      const id = Number(e.target.dataset.id);
      const v = Number(e.target.value);
      const c = getCart();
      const it = c.find(x=> x.id === id);
      if(it){ it.qty = v; saveCart(c); }
    });
  });
  list.querySelectorAll('.remove').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      const id = Number(btn.dataset.id);
      let c = getCart();
      c = c.filter(x=> x.id !== id);
      saveCart(c);
    });
  });
}
function clearCart(){ localStorage.removeItem('mcart'); updateCartUI(); }

// checkout
document.addEventListener('DOMContentLoaded', ()=> {
  // wireup search toggles
  document.getElementById('menu-toggle')?.addEventListener('click', ()=>{
    const nav = document.getElementById('nav-links');
    nav.style.display = nav.style.display==='flex' ? 'none' : 'flex';
  });
  document.getElementById('menu-toggle-2')?.addEventListener('click', ()=>{
    const nav = document.getElementById('nav-links-2');
    nav.style.display = nav.style.display==='flex' ? 'none' : 'flex';
  });

  // home load
  if(document.getElementById('featured-grid')) loadHome();
  if(document.getElementById('products-all')) loadAllProducts();

  // cart page UI
  updateCartUI();

  // checkout submit
  const chk = document.getElementById('checkout-form');
  if(chk){
    const summary = document.getElementById('checkout-summary');
    const c = getCart();
    let total = 0;
    summary.innerHTML = '<h3>Đơn hàng</h3>';
    c.forEach(i=> { total += i.price*i.qty; summary.innerHTML += `<div>${i.name} x ${i.qty} — ${fmt(i.price*i.qty)}</div>`; });
    summary.innerHTML += `<h4>Tổng: ${fmt(total)}</h4>`;
    chk.addEventListener('submit', async (e)=>{
      e.preventDefault();
      const form = new FormData(chk);
      const body = {
        customer: form.get('customer'),
        phone: form.get('phone'),
        address: form.get('address'),
        items: c,
        total
      };
      const res = await api('/api/orders','POST', body);
      const data = await res.json();
      if(res.ok){ alert('Đặt hàng thành công!'); clearCart(); window.location.href='index.html'; }
      else alert(data.msg || 'Lỗi đặt hàng');
    });
  }

  // contact
  const cform = document.getElementById('contact-form');
  if(cform) cform.addEventListener('submit', (e)=>{ e.preventDefault(); alert('Cảm ơn bạn đã liên hệ!'); cform.reset(); });

  // admin product form
  const addForm = document.getElementById('add-product-form');
  if(addForm){
    addForm.addEventListener('submit', async (e)=>{
      e.preventDefault();
      const f = new FormData(addForm);
      const body = {
        name: f.get('name'),
        price: Number(f.get('price')),
        price_old: Number(f.get('price_old')||0),
        img: f.get('img'),
        category: f.get('category'),
        is_featured: f.get('is_featured') ? 1 : 0
      };
      const r = await api('/api/products','POST', body);
      const data = await r.json();
      if(r.ok) { alert(data.msg); addForm.reset(); loadAdminData(); }
      else alert(data.msg || 'Lỗi');
    });
  }

  // admin load functions
  if(document.getElementById('admin-products-list')) loadAdminData();
});

// load all products for shop page
async function loadAllProducts(){
  const arr = await (await fetch('/api/products')).json();
  const container = document.getElementById('products-all');
  container.innerHTML = '';
  arr.forEach(p=> container.appendChild(makeCard(p)));
}

// admin loader
async function loadAdminData(){
  // products
  const products = await (await fetch('/api/products')).json();
  const el = document.getElementById('admin-products-list');
  el.innerHTML = '';
  products.forEach(p=>{
    const d = document.createElement('div');
    d.style.borderBottom = '1px solid #eee';
    d.style.padding = '8px 0';
    d.innerHTML = `${p.id} - <strong>${p.name}</strong> — ${fmt(p.price)} (${p.category})`;
    el.appendChild(d);
  });
  // orders
  const ords = await (await fetch('/api/orders')).json();
  const ol = document.getElementById('admin-orders-list');
  ol.innerHTML = '';
  ords.forEach(o=>{
    const d = document.createElement('div');
    d.style.borderBottom='1px solid #eee';
    d.style.padding='8px 0';
    d.innerHTML = `Đơn #${o.id} — ${o.customer} — ${fmt(o.total)} — ${o.status} <div>Items: ${o.items}</div>`;
    ol.appendChild(d);
  });
}