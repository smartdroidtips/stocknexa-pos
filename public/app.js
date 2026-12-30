const loginView = document.querySelector('#loginView');
const dashboardView = document.querySelector('#dashboardView');
const loginForm = document.querySelector('#loginForm');
const loginError = document.querySelector('#loginError');

function updateDashboardClock() {
  const now = new Date();
  const node = document.querySelector('#dashboardDate');
  if (node) node.textContent = new Intl.DateTimeFormat('en-PK', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(now);
}
setInterval(updateDashboardClock, 1000);

function showDashboard(user) {
  loginView.classList.add('hidden');
  dashboardView.classList.remove('hidden');
  document.querySelector('#userName').textContent = user.fullName.split(' ')[0];
  document.querySelector('#userInitial').textContent = user.fullName[0].toUpperCase();
  updateDashboardClock();
  refreshDashboard();
}

async function refreshDashboard() {
  const from = document.querySelector('#fromDate')?.value || new Date().toISOString().slice(0, 10);
  const to = document.querySelector('#toDate')?.value || from;
  try {
    const response = await fetch(`/api/dashboard?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`, { cache: 'no-store' });
    const data = await response.json();
    if (!response.ok) return;
    const stats = data.stats || {};
    const amount = (value) => Number(value || 0).toLocaleString('en-PK', { maximumFractionDigits: 2 });
    const values = {
      dashboardVisitedCustomers: stats.visitedCustomers,
      dashboardPurchase: stats.purchaseTotal,
      dashboardPurchaseReturn: stats.purchaseReturnTotal,
      dashboardSale: stats.saleTotal,
      dashboardSaleReturn: stats.saleReturnTotal,
      dashboardCustomerBalance: stats.customerBalance,
      dashboardCollection: stats.collectionTotal,
      dashboardSupplierBalance: stats.supplierBalance,
      dashboardSupplierPaid: stats.supplierPaidTotal,
      dashboardExpenses: stats.expenseTotal
    };
    Object.entries(values).forEach(([id, value]) => {
      const node = document.getElementById(id);
      if (node) node.textContent = amount(value);
    });
    const recentRows = document.querySelector('#dashboardRecentRows');
    if (recentRows) {
      const invoices = data.recentInvoices || [];
      recentRows.innerHTML = invoices.length ? invoices.map((item) => `<tr><td>${escapeHtml(item.entry_type)}</td><td>${escapeHtml(item.entry_date)}</td><td>${escapeHtml(item.invoice_no)}</td><td>PKR ${amount(item.total_amount)}</td></tr>`).join('') : '<tr><td colspan="4" class="empty-cell">No invoices for this period</td></tr>';
    }
    const topRows = document.querySelector('#dashboardTopProductRows');
    if (topRows) {
      const products = data.topProducts || [];
      topRows.innerHTML = products.length ? products.map((item, index) => `<tr><td>${index + 1}</td><td>${escapeHtml(item.product_name)}</td><td>${amount(item.quantity)}</td><td>PKR ${amount(item.amount)}</td></tr>`).join('') : '<tr><td colspan="4" class="empty-cell">No sales for this period</td></tr>';
    }
  } catch {}
}

async function checkSession() {
  const response = await fetch('/api/auth/me');
  if (response.ok) { showDashboard((await response.json()).user); return restoreCurrentPage(); }
  // Login is intentionally disabled during initial local setup.
  showDashboard({ fullName: 'Admin', username: 'admin', role: 'Admin' });
  restoreCurrentPage();
}

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  loginError.textContent = '';
  const button = loginForm.querySelector('button');
  button.disabled = true;
  button.textContent = 'Signing in…';
  const form = new FormData(loginForm);
  try {
    const response = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(form)) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message);
    showDashboard(data.user);
  } catch (error) {
    loginError.textContent = error.message || 'Could not sign in.';
  } finally {
    button.disabled = false;
    button.innerHTML = 'Login to POS <span>→</span>';
  }
});

document.querySelector('#logoutButton').addEventListener('click', async () => {
  await fetch('/api/auth/logout', { method: 'POST' });
  dashboardView.classList.add('hidden');
  loginView.classList.remove('hidden');
  loginForm.password.value = '';
});

let activeModuleId = 0;
const mainNav = document.querySelector('#mainNav');
const sidebarMenuGroups = [...mainNav.querySelectorAll('.menu-group')];

function closeSidebarMenus(except = null) {
  sidebarMenuGroups.forEach((group) => {
    if (group !== except && group.open) group.open = false;
  });
}

function syncSidebarMenu(link) {
  const group = link.closest('.menu-group');
  if (group) {
    closeSidebarMenus(group);
    group.open = true;
    return;
  }
  closeSidebarMenus();
}

function openMenu(link) {
    syncSidebarMenu(link);
    document.querySelectorAll('.menu-link').forEach((item) => item.classList.remove('active'));
    link.classList.add('active');
    document.querySelector('#pageLabel').textContent = link.dataset.page.toUpperCase();
    document.querySelector('#pageTitle').textContent = link.dataset.page;
    if (link.dataset.page === 'Main Dashboard') { showModule(null); refreshDashboard(); return; }
    if (link.dataset.page === 'Product Category') return showProductCategories();
    if (link.dataset.page === 'Maker') return showMakers();
    if (link.dataset.page === 'Products List') return showProducts();
    if (link.dataset.page === 'Suppliers List') return showContacts('supplier');
    if (link.dataset.page === 'Customers List') return showContacts('customer');
    if (link.dataset.page === 'Sale') return showSaleV4();
    if (link.dataset.page === 'Sale Return') return showSaleReturnModule();
    if (link.dataset.page === 'Purchase') return showPurchaseV3();
    if (link.dataset.page === 'Purchase History') return showPurchaseHistory();
    if (link.dataset.page === 'Supplier Purchase History') return showSupplierPurchaseHistory();
    if (link.dataset.page === 'Supplier Paid') return showSupplierPaid();
    if (link.dataset.page === 'Banks') return showBanks();
    if (link.dataset.page === 'Bank Balance') return showBankBalances();
    if (link.dataset.page === 'Bank Balance Transfer') return showBankTransfers();
    if (window.showRemainingModule && window.showRemainingModule(link.dataset.page)) return;
    showModule(`<div class="module-empty"><h2>${link.dataset.page}</h2><p>This module will be connected next after Product Category, Maker and Products List.</p></div>`);
}
sidebarMenuGroups.forEach((group) => {
  group.addEventListener('toggle', () => {
    if (group.open) closeSidebarMenus(group);
  });
});
document.querySelectorAll('[data-quick-page]').forEach((button)=>button.addEventListener('click',()=>{const link=document.querySelector(`.menu-link[data-page="${button.dataset.quickPage}"]`);if(link)link.click();else if(button.dataset.quickPage==='Quotation'){const saleLink=document.querySelector('.menu-link[data-page="Sale"]');saleLink?.click();setTimeout(()=>document.querySelector('[data-sale-tool="quotation"]')?.click(),100);}}));
document.querySelectorAll('.menu-link').forEach((link) => {
  link.addEventListener('click', (event) => {
    event.preventDefault();
    const href = link.getAttribute('href');
    if (location.hash === href) openMenu(link);
    else location.hash = href;
  });
});

function restoreCurrentPage() {
  const link = document.querySelector(`.menu-link[href="${location.hash || '#dashboard'}"]`) || document.querySelector('.menu-link[href="#dashboard"]');
  openMenu(link);
}

function showModule(html) {
  const moduleId = ++activeModuleId;
  document.querySelectorAll('#dashboardFilter,.dashboard-shortcuts,.pos-stat-grid,.dashboard-tables').forEach((element) => element.classList.toggle('hidden', Boolean(html)));
  document.querySelector('.page-heading').classList.toggle('module-mode', Boolean(html));
  const view = document.querySelector('#moduleView');
  view.classList.toggle('hidden', !html);
  view.innerHTML = html || '';
  return moduleId;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character]);
}

function upsertLiveRow(rows, id, html) {
  const existing = rows.querySelector(`tr[data-row-id="${id}"]`);
  if (existing) existing.outerHTML = html;
  else {
    if (rows.querySelector('td[colspan]')) rows.innerHTML = '';
    rows.insertAdjacentHTML('beforeend', html);
  }
  [...rows.rows].forEach((row, index) => { row.cells[0].textContent = index + 1; });
}

async function showProductCategories() {
  showModule(`<div class="module-card"><div class="module-card-head"><h2>Product Category</h2><p>Add categories before creating products.</p></div><form id="categoryForm" class="entry-form"><label>Category Name<input name="name" required autofocus placeholder="e.g. LCD, Battery, Crown"></label><label>Description<input name="description" placeholder="Optional"></label><button>Add Category</button><p id="categoryMessage" class="form-error"></p></form><div class="data-table"><table><thead><tr><th>Sr.</th><th>Category Name</th><th>Description</th><th>Action</th></tr></thead><tbody id="categoryRows"><tr><td colspan="4">Loading…</td></tr></tbody></table></div></div>`);
  const load = async () => {
    const response = await fetch(`/api/product-categories?_=${Date.now()}`, { cache: 'no-store' });
    const { items } = await response.json();
    document.querySelector('#categoryRows').innerHTML = items.length ? items.map((item, index) => `<tr data-row-id="${item.id}"><td>${index + 1}</td><td>${escapeHtml(item.name)}</td><td>${escapeHtml(item.description || '—')}</td><td><button class="table-action edit-category" data-id="${item.id}" data-name="${encodeURIComponent(item.name)}" data-description="${encodeURIComponent(item.description || '')}">Edit</button><button class="table-action delete-category" data-id="${item.id}">Delete</button></td></tr>`).join('') : '<tr><td colspan="4">No product category added yet.</td></tr>';
  };
  await load();
  document.querySelector('#categoryForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const message = document.querySelector('#categoryMessage');
    const response = await fetch('/api/product-categories', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))) });
    const data = await response.json();
    const existingItem = response.status === 409 && data.item;
    if (!response.ok && !existingItem) { message.textContent = data.message; return; }
    const rows = document.querySelector('#categoryRows');
    const item = data.item;
    upsertLiveRow(rows, item.id, `<tr data-row-id="${item.id}"><td></td><td>${escapeHtml(item.name)}</td><td>${escapeHtml(item.description || '—')}</td><td><button class="table-action edit-category" data-id="${item.id}" data-name="${encodeURIComponent(item.name)}" data-description="${encodeURIComponent(item.description || '')}">Edit</button><button class="table-action delete-category" data-id="${item.id}">Delete</button></td></tr>`);
    event.currentTarget.reset();
    message.textContent = existingItem ? 'This category already exists. Its row is shown below.' : 'Category added successfully.';
  });
  document.querySelector('#categoryRows').addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-id]');
    if (!button) return;
    const id = button.dataset.id;
    if (button.classList.contains('delete-category')) {
      if (!window.confirm('Delete this product category?')) return;
      const response = await fetch(`/api/product-categories/${id}`, { method: 'DELETE' });
      if (!response.ok) { alert((await response.json()).message); return; }
      await load();
      return;
    }
    const oldName = decodeURIComponent(button.dataset.name);
    const oldDescription = decodeURIComponent(button.dataset.description);
    const name = window.prompt('Category name', oldName);
    if (name === null) return;
    const description = window.prompt('Description', oldDescription);
    if (description === null) return;
    const response = await fetch(`/api/product-categories/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, description }) });
    if (!response.ok) { alert((await response.json()).message); return; }
    await load();
  });
}

async function showMakers() {
  showModule(`<div class="module-card"><div class="module-card-head"><h2>Maker</h2><p>Add mobile brands or makers before creating products.</p></div><form id="makerForm" class="entry-form"><label>Maker Name<input name="name" required autofocus placeholder="e.g. Infinix, Samsung, Xiaomi"></label><label>Description<input name="description" placeholder="Optional"></label><button>Add Maker</button><p id="makerMessage" class="form-error"></p></form><div class="data-table"><table><thead><tr><th>Sr.</th><th>Maker Name</th><th>Description</th><th>Action</th></tr></thead><tbody id="makerRows"><tr><td colspan="4">Loading…</td></tr></tbody></table></div></div>`);
  const load = async () => {
    const response = await fetch(`/api/makers?_=${Date.now()}`, { cache: 'no-store' }); const { items } = await response.json();
    document.querySelector('#makerRows').innerHTML = items.length ? items.map((item, index) => `<tr data-row-id="${item.id}"><td>${index + 1}</td><td>${escapeHtml(item.name)}</td><td>${escapeHtml(item.description || '—')}</td><td><button class="table-action edit-maker" data-id="${item.id}" data-name="${encodeURIComponent(item.name)}" data-description="${encodeURIComponent(item.description || '')}">Edit</button><button class="table-action delete-category" data-id="${item.id}">Delete</button></td></tr>`).join('') : '<tr><td colspan="4">No maker added yet.</td></tr>';
  };
  await load();
  document.querySelector('#makerForm').addEventListener('submit', async (event) => { event.preventDefault(); const response = await fetch('/api/makers', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))) }); const data = await response.json(); const message = document.querySelector('#makerMessage'); const existingItem = response.status === 409 && data.item; if (!response.ok && !existingItem) { message.textContent = data.message; return; } const rows = document.querySelector('#makerRows'); const item = data.item; upsertLiveRow(rows, item.id, `<tr data-row-id="${item.id}"><td></td><td>${escapeHtml(item.name)}</td><td>${escapeHtml(item.description || '—')}</td><td><button class="table-action edit-maker" data-id="${item.id}" data-name="${encodeURIComponent(item.name)}" data-description="${encodeURIComponent(item.description || '')}">Edit</button><button class="table-action delete-category" data-id="${item.id}">Delete</button></td></tr>`); event.currentTarget.reset(); message.textContent = existingItem ? 'This maker already exists. Its row is shown below.' : 'Maker added successfully.'; });
  document.querySelector('#makerRows').addEventListener('click', async (event) => { const button = event.target.closest('button[data-id]'); if (!button) return; const id = button.dataset.id; if (button.classList.contains('delete-category')) { if (!window.confirm('Delete this maker?')) return; const response = await fetch(`/api/makers/${id}`, { method: 'DELETE' }); if (!response.ok) { alert((await response.json()).message); return; } await load(); return; } const name = window.prompt('Maker name', decodeURIComponent(button.dataset.name)); if (name === null) return; const description = window.prompt('Description', decodeURIComponent(button.dataset.description)); if (description === null) return; const response = await fetch(`/api/makers/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, description }) }); if (!response.ok) { alert((await response.json()).message); return; } await load(); });
}

async function showProducts() {
  showModule(`<div class="module-card"><div class="module-card-head"><h2>Products List</h2><p>Category and maker are required. Deactivated products are hidden from new sale and purchase entries.</p></div><form id="productForm" class="product-form"><label>Product Name<input name="name" required autofocus placeholder="e.g. X6831 LCD Crown"></label><label>Category<select name="categoryId" id="productCategory" required></select></label><label>Maker<select name="makerId" id="productMaker" required></select></label><label>Purchase Rate<input name="purchasePrice" type="number" min="0" step="0.01" placeholder="Optional"></label><label>Sale Rate<input name="salePrice" type="number" min="0" step="0.01" placeholder="Optional"></label><label>Opening Qty.<input name="quantity" type="number" min="0" step="1" value="0" required></label><button>Add Product</button><p id="productMessage" class="form-error"></p></form><div class="product-list-toolbar"><label for="productListSearch">Search products</label><input id="productListSearch" type="search" placeholder="Search name, category or maker…" autocomplete="off"><span id="productListCount"></span></div><div class="data-table"><table><thead><tr><th>Sr.</th><th>Product Name</th><th>Category</th><th>Maker</th><th>Pur. Rate</th><th>Sale Rate</th><th>Qty.</th><th>Status</th><th>Action</th></tr></thead><tbody id="productRows"><tr><td colspan="9">Loading…</td></tr></tbody></table></div><nav id="productPagination" class="product-pagination" aria-label="Product list pages"></nav></div>`);
  const [cr,mr]=await Promise.all([fetch('/api/product-categories?_='+Date.now(),{cache:'no-store'}),fetch('/api/makers?_='+Date.now(),{cache:'no-store'})]);
  const categories=(await cr.json()).items||[],makers=(await mr.json()).items||[];
  productCategory.innerHTML=`<option value="">Select category</option>${categories.map(x=>`<option value="${x.id}">${escapeHtml(x.name)}</option>`).join('')}`;
  productMaker.innerHTML=`<option value="">Select maker</option>${makers.map(x=>`<option value="${x.id}">${escapeHtml(x.name)}</option>`).join('')}`;
  const PAGE_SIZE=50;let allProducts=[],currentPage=1;
  const row=(x,i)=>`<tr data-row-id="${x.id}"><td>${(currentPage-1)*PAGE_SIZE+i+1}</td><td>${escapeHtml(x.name)}</td><td>${escapeHtml(x.category_name||'—')}</td><td>${escapeHtml(x.maker_name||'—')}</td><td>${Number(x.purchase_price||0).toFixed(2)}</td><td>${Number(x.sale_price||0).toFixed(2)}</td><td>${x.quantity}</td><td>${x.is_active?'Active':'Inactive'}</td><td><button class="table-action edit-product" data-id="${x.id}">Edit</button> <button class="table-action toggle-product" data-id="${x.id}">${x.is_active?'Deactivate':'Activate'}</button></td></tr>`;
  const render=(highlightId=null)=>{
    const q=productListSearch.value.trim().toLowerCase();
    const filtered=allProducts.filter(x=>`${x.name||''} ${x.category_name||''} ${x.maker_name||''}`.toLowerCase().includes(q));
    const pages=Math.max(1,Math.ceil(filtered.length/PAGE_SIZE));currentPage=Math.min(Math.max(1,currentPage),pages);
    if(highlightId){const index=filtered.findIndex(x=>x.id===Number(highlightId));if(index>=0)currentPage=Math.floor(index/PAGE_SIZE)+1;}
    const shown=filtered.slice((currentPage-1)*PAGE_SIZE,currentPage*PAGE_SIZE);
    productRows.innerHTML=shown.length?shown.map(row).join(''):'<tr><td colspan="9">No matching products found.</td></tr>';
    productListCount.textContent=`${filtered.length} products · Page ${currentPage} of ${pages} · Showing ${shown.length}`;
    productPagination.innerHTML=pages>1?`<button type="button" data-page="prev" ${currentPage===1?'disabled':''}>Previous</button>${Array.from({length:pages},(_,i)=>i+1).filter(n=>n===1||n===pages||Math.abs(n-currentPage)<=2).map((n,i,a)=>`${i&&n-a[i-1]>1?'<span class="product-page-ellipsis">…</span>':''}<button type="button" data-page="${n}" class="${n===currentPage?'active':''}" aria-current="${n===currentPage?'page':'false'}">${n}</button>`).join('')}<button type="button" data-page="next" ${currentPage===pages?'disabled':''}>Next 50</button>`:'';
    if(highlightId){const added=productRows.querySelector(`tr[data-row-id="${Number(highlightId)}"]`);if(added){added.classList.add('product-row-just-added');added.scrollIntoView({block:'nearest',behavior:'smooth'});}}
  };
  const load=async(highlightId=null)=>{try{const response=await fetch(`/api/products?_=${Date.now()}`,{cache:'no-store'});if(!response.ok)throw new Error('Could not load products');const data=await response.json();allProducts=(data.items||[]).sort((a,b)=>Number(b.id)-Number(a.id));render(highlightId);}catch(error){productRows.innerHTML='<tr><td colspan="9">Could not refresh products. Please try again.</td></tr>';}};
  await load();
  productListSearch.addEventListener('input',()=>{currentPage=1;render();});
  productPagination.addEventListener('click',e=>{const b=e.target.closest('button[data-page]');if(!b||b.disabled)return;const pages=Math.max(1,Math.ceil(allProducts.filter(x=>`${x.name||''} ${x.category_name||''} ${x.maker_name||''}`.toLowerCase().includes(productListSearch.value.trim().toLowerCase())).length/PAGE_SIZE));if(b.dataset.page==='prev')currentPage=Math.max(1,currentPage-1);else if(b.dataset.page==='next')currentPage=Math.min(pages,currentPage+1);else currentPage=Number(b.dataset.page);render();});
  productForm.addEventListener('submit',async e=>{e.preventDefault();const submit=e.currentTarget.querySelector('button[type="submit"],button:not([type])');if(submit)submit.disabled=true;try{const r=await fetch('/api/products',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(e.currentTarget)))}),d=await r.json();productMessage.textContent=d.message||(r.ok?'Product saved.':'Could not save product.');if(r.ok){const addedId=d.item&&d.item.id;e.currentTarget.reset();e.currentTarget.elements.quantity.value=0;productListSearch.value='';currentPage=1;await load(addedId);productMessage.textContent='Product added and list refreshed.';}}catch{productMessage.textContent='Could not save product. Check connection and try again.';}finally{if(submit)submit.disabled=false;}});
  productRows.addEventListener('click',async e=>{const b=e.target.closest('button[data-id]');if(!b)return;try{const {items=[]}=await(await fetch(`/api/products?_=${Date.now()}`,{cache:'no-store'})).json(),x=items.find(v=>v.id===Number(b.dataset.id));if(!x)return;if(b.classList.contains('toggle-product')){const r=await fetch(`/api/products/${x.id}/status`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({isActive:x.is_active?0:1})}),d=await r.json();if(!r.ok)alert(d.message);await load(x.id);return;}if(b.classList.contains('edit-product')){const name=prompt('Product name:',x.name);if(name===null)return;const purchasePrice=prompt('Purchase rate:',x.purchase_price);if(purchasePrice===null)return;const salePrice=prompt('Sale rate:',x.sale_price);if(salePrice===null)return;const quantity=prompt('Quantity:',x.quantity);if(quantity===null)return;const r=await fetch(`/api/products/${x.id}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,categoryId:x.category_id,makerId:x.maker_id,purchasePrice,salePrice,quantity})}),d=await r.json();if(!r.ok)alert(d.message);await load(x.id);}}catch{alert('Could not update product. Please try again.');}});
}

async function showContacts(type) {
  const isSupplier=type==='supplier',label=isSupplier?'Supplier':'Customer',endpoint=isSupplier?'suppliers':'customers';
  showModule(`<div class="module-card contact-module-card"><div class="module-card-head"><div><h2>${label}s List</h2><p>${isSupplier?'Manage suppliers and view their purchase history.':'Manage customer records and reference details.'}</p></div><button type="button" id="showContactForm" class="contact-add-new">Add New ${label}</button></div><form id="contactForm" class="contact-entry-form ${isSupplier?'supplier-entry-form':'customer-entry-form'}" hidden><div class="contact-form-heading"><h3 id="contactFormHeading">Add ${label}</h3><button type="button" id="cancelContactForm" class="table-action">Cancel</button></div><label class="contact-shop-name-field">${isSupplier?'Supplier Name':'Shop Name'}<input name="name" required placeholder="Enter ${isSupplier?'supplier':'shop'} name"></label><label>Contact Person<input name="contactPerson" placeholder="Contact person name"></label><label>Phone<input name="phone" placeholder="Contact phone number"></label><label>Reference Person<input name="referencePerson" placeholder="Reference person name"></label><label>Reference Phone<input name="referencePhone" placeholder="Reference phone"></label><label class="contact-address-field">Address<input name="address" placeholder="Address"></label><button class="contact-submit" id="contactSubmit">Add ${label}</button><p id="contactMessage" class="form-error"></p></form><div class="contact-search-row"><label for="contactSearch">Search ${label}</label><input id="contactSearch" placeholder="Type name or phone to search…" autocomplete="off"><span id="contactSearchCount" class="contact-search-count"></span></div><div class="data-table contact-table-wrap"><table class="contact-table"><thead><tr><th>Sr.</th><th>${isSupplier?'Supplier Name':'Shop Name'}</th><th>Contact Person</th><th>Phone</th><th>Reference Person</th><th>Reference Phone</th><th>Address</th>${isSupplier?'<th>Balance (PKR)</th>':''}<th>Status</th><th>Action</th></tr></thead><tbody id="contactRows"><tr><td colspan="${isSupplier?10:9}">Loading…</td></tr></tbody></table></div><div id="supplierHistoryPane"></div></div>`);
  let allItems=[],editingId=null;
  const form=document.querySelector('#contactForm'),message=document.querySelector('#contactMessage'),submit=document.querySelector('#contactSubmit');
  const row=(x,i)=>`<tr data-row-id="${x.id}"><td>${i+1}</td><td>${isSupplier?`<button class="contact-name-link supplier-history-link" data-id="${x.id}">${escapeHtml(x.name)}</button>`:escapeHtml(x.name)}</td><td>${escapeHtml(x.contact_person||'—')}</td><td>${escapeHtml(x.phone||'—')}</td><td>${escapeHtml(x.reference_person||'—')}</td><td>${escapeHtml(x.reference_phone||'—')}</td><td>${escapeHtml(x.address||'—')}</td>${isSupplier?`<td>${Number(x.balance||0).toLocaleString('en-PK',{minimumFractionDigits:2,maximumFractionDigits:2})}</td>`:''}<td><span class="contact-status ${x.is_active?'is-active':'is-inactive'}">${x.is_active?'Active':'Inactive'}</span></td><td class="contact-actions"><button class="table-action edit-contact" data-id="${x.id}">Edit</button> <button class="table-action toggle-contact" data-id="${x.id}">${x.is_active?'Deactivate':'Activate'}</button></td></tr>`;
  const render=()=>{const q=contactSearch.value.trim().toLowerCase(),items=allItems.filter(x=>`${x.name} ${x.contact_person||''} ${x.phone||''} ${x.reference_person||''} ${x.reference_phone||''} ${x.address||''}`.toLowerCase().includes(q));contactRows.innerHTML=items.length?items.map(row).join(''):`<tr><td colspan="${isSupplier?10:9}" class="contact-empty">No matching ${label.toLowerCase()}.</td></tr>`;contactSearchCount.textContent=`${items.length} ${items.length===1?label.toLowerCase():'records'}`;};
  const load=async()=>{const response=await fetch(`/api/${endpoint}?_=${Date.now()}`,{cache:'no-store'});const data=await response.json();allItems=data.items||[];render();};
  const openForm=(item=null)=>{editingId=item?item.id:null;form.reset();message.textContent='';message.classList.remove('success-message');document.querySelector('#contactFormHeading').textContent=`${item?'Edit':'Add'} ${label}`;submit.textContent=`${item?'Update':'Add'} ${label}`;for(const key of ['name','contactPerson','phone','referencePerson','referencePhone','address']){const field=form.elements.namedItem(key);if(field)field.value=item?(item[key==='contactPerson'?'contact_person':key==='referencePerson'?'reference_person':key==='referencePhone'?'reference_phone':key]||''):'';}form.hidden=false;document.querySelector('#showContactForm').hidden=true;form.scrollIntoView({behavior:'smooth',block:'start'});form.elements.name.focus();};
  const closeForm=()=>{form.reset();form.hidden=true;editingId=null;document.querySelector('#showContactForm').hidden=false;message.textContent='';};
  await load();contactSearch.addEventListener('input',render);
  document.querySelector('#showContactForm').addEventListener('click',()=>openForm());document.querySelector('#cancelContactForm').addEventListener('click',closeForm);
  form.addEventListener('submit',async e=>{e.preventDefault();const r=await fetch(editingId?`/api/${endpoint}/${editingId}`:`/api/${endpoint}`,{method:editingId?'PUT':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(form)))}),d=await r.json();message.textContent=d.message||'';message.classList.toggle('success-message',r.ok);if(r.ok){closeForm();await load();}});
  contactRows.addEventListener('click',async e=>{const b=e.target.closest('button[data-id]');if(!b)return;const x=allItems.find(v=>v.id===Number(b.dataset.id));if(!x)return;if(b.classList.contains('supplier-history-link')){window.pendingSupplierHistoryId=x.id;const historyLink=document.querySelector('.menu-link[data-page="Supplier Purchase History"]');if(historyLink)location.hash=historyLink.getAttribute('href');return;}if(b.classList.contains('toggle-contact')){const r=await fetch(`/api/${endpoint}/${x.id}/status`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({isActive:x.is_active?0:1})}),d=await r.json();if(!r.ok)alert(d.message);await load();return;}if(b.classList.contains('edit-contact'))openForm(x);});
}

async function showSupplierPurchaseHistory(){const pendingId=window.pendingSupplierHistoryId||null;window.pendingSupplierHistoryId=null;showModule(`<div class="module-card"><div class="module-card-head"><h2>Supplier Purchase History</h2><p>Search suppliers instantly and select one to view their purchase invoices and balance.</p></div><label class="supplier-history-search">Search Supplier<input id="supplierHistorySearch" placeholder="Type name or phone to search…" autocomplete="off"></label><div id="supplierSearchResults" class="supplier-search-results data-table"></div><div id="supplierHistoryDetails" class="supplier-history-details"></div></div>`);let timer=null;const input=document.querySelector('#supplierHistorySearch');const supplierSearchResults=document.querySelector('#supplierSearchResults');const supplierHistoryDetails=document.querySelector('#supplierHistoryDetails');if(pendingId){input.value='';setTimeout(()=>{const b=document.createElement('button');b.className='choose-supplier';b.dataset.id=pendingId;showPendingSupplier(b);},0);}async function showPendingSupplier(b){const d=await(await fetch(`/api/suppliers/${b.dataset.id}/purchase-history`)).json();if(!d.supplier)return;input.value=d.supplier.name;supplierHistoryDetails.innerHTML=`<h3>${escapeHtml(d.supplier.name)}</h3><p>Total purchased: PKR ${Number(d.totalPurchased).toFixed(2)} | Paid: PKR ${Number(d.totalPaid).toFixed(2)} | Balance: PKR ${Number(d.balance).toFixed(2)}</p><div class="data-table"><table><thead><tr><th>Invoice</th><th>Date</th><th>Total (PKR)</th><th>Status</th></tr></thead><tbody>${d.items.length?d.items.map(x=>`<tr><td>${escapeHtml(x.invoice_no)}</td><td>${escapeHtml(x.invoice_date||'')}</td><td>${Number(x.total_amount).toFixed(2)}</td><td>${escapeHtml(x.status||'')}</td></tr>`).join(''):'<tr><td colspan="4">No purchases found.</td></tr>'}</tbody></table></div>`;}input.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(async()=>{const q=input.value.trim();if(!q){supplierSearchResults.innerHTML='';return;}const {items}=await(await fetch(`/api/suppliers/search?q=${encodeURIComponent(q)}`)).json();supplierSearchResults.innerHTML=items.length?`<table><thead><tr><th>Supplier</th><th>Phone</th><th>Action</th></tr></thead><tbody>${items.map(x=>`<tr><td>${escapeHtml(x.name)}</td><td>${escapeHtml(x.phone||'')}</td><td><button class="table-action choose-supplier" data-id="${x.id}">View History</button></td></tr>`).join('')}</tbody></table>`:'No supplier found.';},180);});supplierSearchResults.addEventListener('click',async e=>{const b=e.target.closest('.choose-supplier');if(!b)return;const d=await(await fetch(`/api/suppliers/${b.dataset.id}/purchase-history`)).json();supplierHistoryDetails.innerHTML=`<h3>${escapeHtml(d.supplier.name)}</h3><p>Total purchased: PKR ${Number(d.totalPurchased).toFixed(2)} | Paid: PKR ${Number(d.totalPaid).toFixed(2)} | Balance: PKR ${Number(d.balance).toFixed(2)}</p><div class="data-table"><table><thead><tr><th>Invoice</th><th>Date</th><th>Total (PKR)</th><th>Status</th></tr></thead><tbody>${d.items.length?d.items.map(x=>`<tr><td>${escapeHtml(x.invoice_no)}</td><td>${escapeHtml(x.invoice_date||'')}</td><td>${Number(x.total_amount).toFixed(2)}</td><td>${escapeHtml(x.status||'')}</td></tr>`).join(''):'<tr><td colspan="4">No purchases found.</td></tr>'}</tbody></table></div>`;});}

async function showPurchase() {
  showModule(`<div class="module-card purchase-card"><div class="module-card-head"><div><h2>Purchase Invoice</h2><p>Purchase cost, currency conversion and freight are included in stock's average cost.</p></div><b class="invoice-badge">Invoice: Auto</b></div><section class="purchase-meta"><label>Supplier<select id="purchaseSupplier"></select></label><label>Date<input id="purchaseDate" type="date"></label><label>Purchase Currency<select id="purchaseCurrency"><option value="PKR">PKR — Pakistani Rupee</option><option value="USD">USD — US Dollar</option><option value="CNY">CNY — Chinese Yuan</option><option value="AED">AED — UAE Dirham</option></select></label><label>1 Currency = PKR<input id="purchaseExchangeRate" type="number" min="0.0001" step="0.0001" value="1"></label><label>Freight Currency<select id="freightCurrency"><option value="PKR">PKR — Pakistani Rupee</option><option value="USD">USD — US Dollar</option><option value="CNY">CNY — Chinese Yuan</option><option value="AED">AED — UAE Dirham</option></select></label><label>1 Freight Currency = PKR<input id="freightExchangeRate" type="number" min="0.0001" step="0.0001" value="1"></label><label>Freight Amount<input id="freightAmount" type="number" min="0" step="0.01" value="0"></label></section><div class="purchase-top"><label>Product<select id="lineProduct"></select></label><label>Quantity<input id="lineQty" type="number" min="1" value="1"></label><label>Purchase Rate <small id="purchaseRateHint">(PKR)</small><input id="linePurchaseRate" type="number" min="0.01" step="0.01"></label><label>Sale Rate (PKR)<input id="lineSaleRate" type="number" min="0" step="0.01"></label><button id="addPurchaseLine">Add Product</button></div><p id="purchaseMessage" class="form-error"></p><div class="data-table"><table><thead><tr><th>Sr.</th><th>Product</th><th>Qty.</th><th>Rate</th><th>Sale Rate</th><th>Goods Total</th><th></th></tr></thead><tbody id="purchaseRows"><tr><td colspan="7">Add a product to start purchase.</td></tr></tbody></table></div><div class="purchase-footer"><div class="purchase-totals"><span>Goods: <b id="purchaseGoodsTotal">0.00</b> <i id="goodsCurrencyLabel">PKR</i></span><span>Freight: PKR <b id="purchaseFreightTotal">0.00</b></span><strong>Landed Total: PKR <b id="purchaseTotal">0.00</b></strong></div><button id="savePurchase">Save Purchase</button></div></div>`);
  const response = await fetch('/api/purchase-form-data', { cache: 'no-store' }); const data = await response.json(); const products = data.products; let lines = [];
  document.querySelector('#purchaseSupplier').innerHTML = `<option value="">Cash Purchase / No Supplier</option>${data.suppliers.map((item) => `<option value="${item.id}">${item.name}</option>`).join('')}`;
  document.querySelector('#lineProduct').innerHTML = `<option value="">Select product</option>${products.map((item) => `<option value="${item.id}">${item.name} (Stock: ${item.quantity})</option>`).join('')}`;
  document.querySelector('#purchaseDate').value = new Date().toISOString().slice(0, 10);
  const message = document.querySelector('#purchaseMessage');
  const render = () => { const currency=document.querySelector('#purchaseCurrency').value;const rate=Number(document.querySelector('#purchaseExchangeRate').value)||0;const freight=(Number(document.querySelector('#freightAmount').value)||0)*(Number(document.querySelector('#freightExchangeRate').value)||0);const goods=lines.reduce((sum,line)=>sum+line.quantity*line.purchaseRate,0); document.querySelector('#purchaseRows').innerHTML = lines.length ? lines.map((line,index)=>`<tr><td>${index+1}</td><td>${line.name}</td><td><input class="purchase-inline" data-index="${index}" data-field="quantity" type="number" min="1" value="${line.quantity}"></td><td><input class="purchase-inline" data-index="${index}" data-field="purchaseRate" type="number" min="0.01" step="0.01" value="${line.purchaseRate}"> ${currency}</td><td><input class="purchase-inline" data-index="${index}" data-field="saleRate" type="number" min="0" step="0.01" value="${line.saleRate}"></td><td>${(line.quantity*line.purchaseRate).toFixed(2)} ${currency}</td><td><button class="table-action delete-category" data-index="${index}">Remove</button></td></tr>`).join('') : '<tr><td colspan="7">Add a product to start purchase.</td></tr>'; document.querySelector('#purchaseGoodsTotal').textContent=goods.toFixed(2);document.querySelector('#goodsCurrencyLabel').textContent=currency;document.querySelector('#purchaseFreightTotal').textContent=freight.toFixed(2);document.querySelector('#purchaseTotal').textContent=(goods*rate+freight).toFixed(2); };
  const syncCurrency = () => { const code=document.querySelector('#purchaseCurrency').value;document.querySelector('#purchaseRateHint').textContent=`(${code})`;render(); };
  document.querySelector('#purchaseCurrency').addEventListener('change',syncCurrency);
  ['#purchaseExchangeRate','#freightCurrency','#freightExchangeRate','#freightAmount'].forEach((selector)=>document.querySelector(selector).addEventListener('input',render));
  document.querySelector('#lineProduct').addEventListener('change', (event)=>{const product=products.find(item=>item.id===Number(event.target.value));if(!product)return;document.querySelector('#linePurchaseRate').value=product.purchase_price||'';document.querySelector('#lineSaleRate').value=product.sale_price||'';});
  document.querySelector('#addPurchaseLine').addEventListener('click', ()=>{const product=products.find(item=>item.id===Number(document.querySelector('#lineProduct').value));const quantity=Number(document.querySelector('#lineQty').value),purchaseRate=Number(document.querySelector('#linePurchaseRate').value),saleRate=Number(document.querySelector('#lineSaleRate').value||0);if(!product||!Number.isInteger(quantity)||quantity<=0||!Number.isFinite(purchaseRate)||purchaseRate<=0){message.textContent='Select product, quantity and purchase rate above zero.';return;}const existing=lines.find(line=>line.productId===product.id);if(existing){existing.quantity+=quantity;existing.purchaseRate=purchaseRate;existing.saleRate=saleRate||existing.saleRate;}else lines.push({productId:product.id,name:product.name,quantity,purchaseRate,saleRate});message.textContent='';document.querySelector('#lineQty').value=1;render();});
  document.querySelector('#purchaseRows').addEventListener('click',(event)=>{const button=event.target.closest('button[data-index]');if(!button)return;lines.splice(Number(button.dataset.index),1);render();});
  document.querySelector('#purchaseRows').addEventListener('change',(event)=>{const input=event.target.closest('input.purchase-inline');if(!input)return;const line=lines[Number(input.dataset.index)];const value=Number(input.value);if(!line||!Number.isFinite(value)||(input.dataset.field==='quantity'&&(!Number.isInteger(value)||value<1))||(input.dataset.field==='purchaseRate'&&value<=0)||value<0){message.textContent='Enter valid quantity and rates.';render();return;}line[input.dataset.field]=value;message.textContent='';render();});
  document.querySelector('#savePurchase').addEventListener('click',async()=>{if(!lines.length){message.textContent='Add at least one product.';return;}const response=await fetch('/api/purchases',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({supplierId:document.querySelector('#purchaseSupplier').value||null,invoiceDate:document.querySelector('#purchaseDate').value,currencyCode:document.querySelector('#purchaseCurrency').value,exchangeRate:document.querySelector('#purchaseExchangeRate').value,freightCurrency:document.querySelector('#freightCurrency').value,freightExchangeRate:document.querySelector('#freightExchangeRate').value,freightAmount:document.querySelector('#freightAmount').value,lines})});const result=await response.json();if(!response.ok){message.textContent=result.message;return;}message.textContent=`${result.message} Invoice: ${result.invoiceNo}`;lines=[];document.querySelector('#freightAmount').value=0;render();});
}

async function showPurchaseHistory() {
  showModule(`<div class="module-card"><div class="module-card-head"><h2>Purchase History</h2><p>Unmoved purchases stay out of stock until you click Move Stock.</p></div><p id="historyMessage" class="form-error"></p><div class="data-table"><table><thead><tr><th>Invoice #</th><th>Date</th><th>Supplier</th><th>Total (PKR)</th><th>Status</th><th>Action</th></tr></thead><tbody id="purchaseHistoryRows"><tr><td colspan="6">Loading…</td></tr></tbody></table></div></div>`);
  const load=async()=>{const {items}=await (await fetch('/api/purchases',{cache:'no-store'})).json();document.querySelector('#purchaseHistoryRows').innerHTML=items.length?items.map(item=>`<tr><td>${item.invoice_no}</td><td>${item.invoice_date}</td><td>${escapeHtml(item.supplier_name)}</td><td>${Number(item.total_amount).toFixed(2)}</td><td>${item.status}</td><td>${item.status==='Unmoved'?`<button class="table-action edit-purchase" data-id="${item.id}">Edit</button> <button class="table-action move-purchase" data-id="${item.id}">Move Stock</button>`:'Moved'}</td></tr>`).join(''):'<tr><td colspan="6">No purchase invoice yet.</td></tr>';};await load();document.querySelector('#purchaseHistoryRows').addEventListener('click',async(event)=>{const b=event.target.closest('button[data-id]');if(!b)return;if(b.classList.contains('edit-purchase'))return showPurchaseV2(Number(b.dataset.id));if(!window.confirm('Move this purchase to stock?'))return;const response=await fetch(`/api/purchases/${b.dataset.id}/move`,{method:'POST'}),data=await response.json();document.querySelector('#historyMessage').textContent=data.message;if(response.ok)await load();});
}

async function showPurchaseV2(editId=null) {
  showModule(`<div class="module-card purchase-card"><div class="module-card-head"><div><h2 id="purchaseHeading">Purchase Invoice</h2><p>Save first as Unmoved; stock changes only after Move Stock.</p></div><b id="purchaseInvoice" class="invoice-badge">Invoice: Auto</b></div><div class="purchase-meta"><label>Supplier<select id="purchaseSupplier"></select></label><label>Date<input id="purchaseDate" type="date"></label><label>Currency<select id="purchaseCurrency"><option>PKR</option><option>USD</option><option>CNY</option><option>AED</option></select></label><label>1 Currency = PKR<input id="purchaseExchangeRate" type="number" min="0.0001" step="0.0001" value="1"></label><label>Freight Amount<input id="freightAmount" type="number" min="0" step="0.01" value="0"></label><label>Freight Currency<select id="freightCurrency"><option>PKR</option><option>USD</option><option>CNY</option><option>AED</option></select></label><label>1 Freight Currency = PKR<input id="freightExchangeRate" type="number" min="0.0001" step="0.0001" value="1"></label></div><div class="purchase-top"><label>Product<select id="lineProduct"></select></label><label>Qty.<input id="lineQty" type="number" min="1" value="1"></label><label>Purchase Rate<input id="linePurchaseRate" type="number" min="0.01" step="0.01"></label><label>Sale Rate (PKR)<input id="lineSaleRate" type="number" min="0" step="0.01"></label><button id="addPurchaseLine">Add Product</button></div><p id="purchaseMessage" class="form-error"></p><div class="data-table"><table><thead><tr><th>Product</th><th>Qty.</th><th>Purchase Rate</th><th>Sale Rate</th><th>Total</th><th></th></tr></thead><tbody id="purchaseRows"></tbody></table></div><div class="purchase-footer"><strong>Goods: <span id="purchaseGoods">0.00</span> | Freight PKR: <span id="purchaseFreight">0.00</span> | Landed PKR: <span id="purchaseTotal">0.00</span></strong><button id="savePurchase">Save Unmoved Purchase</button></div></div>`);
  const data=await (await fetch('/api/purchase-form-data',{cache:'no-store'})).json(),products=data.products;let lines=[];
  purchaseSupplier.innerHTML=`<option value="">Cash Purchase / No Supplier</option>${data.suppliers.map(x=>`<option value="${x.id}">${escapeHtml(x.name)}</option>`).join('')}`;lineProduct.innerHTML=`<option value="">Select product</option>${products.map(x=>`<option value="${x.id}">${escapeHtml(x.name)} (Stock: ${x.quantity})</option>`).join('')}`;purchaseDate.value=new Date().toISOString().slice(0,10);
  const render=()=>{const currency=purchaseCurrency.value,goods=lines.reduce((n,x)=>n+x.quantity*x.purchaseRate,0),freight=(Number(freightAmount.value)||0)*(Number(freightExchangeRate.value)||0);purchaseRows.innerHTML=lines.length?lines.map((x,i)=>`<tr><td>${escapeHtml(x.name)}</td><td><input class="purchase-inline" data-i="${i}" data-f="quantity" type="number" min="1" value="${x.quantity}"></td><td><input class="purchase-inline" data-i="${i}" data-f="purchaseRate" type="number" min="0.01" value="${x.purchaseRate}"> ${currency}</td><td><input class="purchase-inline" data-i="${i}" data-f="saleRate" type="number" min="0" value="${x.saleRate}"></td><td>${(x.quantity*x.purchaseRate).toFixed(2)} ${currency}</td><td><button class="table-action delete-category" data-remove="${i}">Remove</button></td></tr>`).join(''):'<tr><td colspan="6">Add a product to start purchase.</td></tr>';purchaseGoods.textContent=`${goods.toFixed(2)} ${currency}`;purchaseFreight.textContent=freight.toFixed(2);purchaseTotal.textContent=(goods*(Number(purchaseExchangeRate.value)||0)+freight).toFixed(2);};
  const payload=()=>({supplierId:purchaseSupplier.value||null,invoiceDate:purchaseDate.value,currencyCode:purchaseCurrency.value,exchangeRate:purchaseExchangeRate.value,freightAmount:freightAmount.value,freightCurrency:freightCurrency.value,freightExchangeRate:freightExchangeRate.value,lines});
  lineProduct.addEventListener('change',()=>{const p=products.find(x=>x.id===Number(lineProduct.value));if(p){linePurchaseRate.value=p.purchase_price||'';lineSaleRate.value=p.sale_price||'';}});addPurchaseLine.addEventListener('click',()=>{const p=products.find(x=>x.id===Number(lineProduct.value)),q=Number(lineQty.value),r=Number(linePurchaseRate.value),s=Number(lineSaleRate.value||0);if(!p||!Number.isInteger(q)||q<1||!Number.isFinite(r)||r<=0){purchaseMessage.textContent='Select product, quantity and purchase rate above zero.';return;}const old=lines.find(x=>x.productId===p.id);if(old){old.quantity+=q;old.purchaseRate=r;old.saleRate=s||old.saleRate}else lines.push({productId:p.id,name:p.name,quantity:q,purchaseRate:r,saleRate:s});lineQty.value=1;purchaseMessage.textContent='';render();});purchaseRows.addEventListener('click',e=>{const b=e.target.closest('button[data-remove]');if(b){lines.splice(Number(b.dataset.remove),1);render();}});purchaseRows.addEventListener('change',e=>{const input=e.target.closest('input.purchase-inline');if(!input)return;const x=lines[Number(input.dataset.i)],v=Number(input.value);if(x&&Number.isFinite(v)&&v>=0){x[input.dataset.f]=v;render();}});[purchaseCurrency,purchaseExchangeRate,freightAmount,freightExchangeRate].forEach(x=>x.addEventListener('input',render));
  if(editId){const existing=await (await fetch(`/api/purchases/${editId}`)).json();if(existing.message){purchaseMessage.textContent=existing.message;return;}const i=existing.invoice;purchaseHeading.textContent='Edit Unmoved Purchase';purchaseInvoice.textContent=`Invoice: ${i.invoice_no}`;purchaseSupplier.value=i.supplier_id||'';purchaseDate.value=i.invoice_date;purchaseCurrency.value=i.currency_code;purchaseExchangeRate.value=i.exchange_rate;freightAmount.value=i.freight_amount;freightCurrency.value=i.freight_currency;freightExchangeRate.value=i.freight_pkr/(i.freight_amount||1);lines=existing.lines;savePurchase.textContent='Update Unmoved Purchase';}render();savePurchase.addEventListener('click',async()=>{if(!lines.length){purchaseMessage.textContent='Add at least one product.';return;}const response=await fetch(editId?`/api/purchases/${editId}`:'/api/purchases',{method:editId?'PUT':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload())}),result=await response.json();purchaseMessage.textContent=result.message;if(response.ok&&!editId){lines=[];render();}});
}

async function showSupplierPaid() {
  showModule(`
    <div class="module-card remaining-module-card">
      <div class="module-card-head"><div><h2>Supplier Paid</h2><p>Record cash or bank payment made to a supplier.</p></div></div>
      <form id="supplierPaymentForm" class="module-entry-form module-supplier-paid-form">
        <label>Supplier<select name="supplierId" id="paidSupplier" required></select></label>
        <label>Date<input name="paymentDate" id="paidDate" type="date" required></label>
        <label>Payment<select name="paymentType" id="paidPaymentType"><option>Cash</option><option>Bank</option></select></label>
        <label id="paidBankWrap" class="hidden">Bank<select name="bankId" id="paidBank"></select></label>
        <label>Amount (PKR)<input name="amount" type="number" min="0.01" step="0.01" required></label>
        <label class="module-wide">Note<input name="note" placeholder="Optional"></label>
        <button>Save Payment</button><p id="paidMessage" class="form-error"></p>
      </form>
      <div class="data-table module-data-table"><table><thead><tr><th>Date</th><th>Supplier</th><th>Payment</th><th>Bank</th><th>Amount</th><th>Note</th></tr></thead><tbody id="paidRows"></tbody></table></div>
    </div>
  `);
  const root = document.querySelector('#moduleView');
  const form = root.querySelector('#supplierPaymentForm');
  const supplier = root.querySelector('#paidSupplier');
  const paymentType = root.querySelector('#paidPaymentType');
  const bankWrap = root.querySelector('#paidBankWrap');
  const bank = root.querySelector('#paidBank');
  const rows = root.querySelector('#paidRows');
  const message = root.querySelector('#paidMessage');
  const toggleBank = () => bankWrap.classList.toggle('hidden', paymentType.value !== 'Bank');
  const load = async () => {
    const [purchaseResponse, bankResponse, paymentResponse] = await Promise.all([
      fetch('/api/purchase-form-data', { cache: 'no-store' }), fetch('/api/banks', { cache: 'no-store' }), fetch('/api/supplier-payments', { cache: 'no-store' })
    ]);
    const purchaseData = await purchaseResponse.json();
    const bankData = await bankResponse.json();
    const paymentData = await paymentResponse.json();
    supplier.innerHTML = `<option value="">Select supplier</option>${(purchaseData.suppliers || []).map((item) => `<option value="${item.id}">${escapeHtml(item.name)}</option>`).join('')}`;
    bank.innerHTML = `<option value="">Select bank account</option>${(bankData.items || []).map((item) => `<option value="${item.id}">${escapeHtml(item.name)}</option>`).join('')}`;
    const items = paymentData.items || [];
    rows.innerHTML = items.length
      ? items.map((item) => `<tr><td>${item.payment_date}</td><td>${escapeHtml(item.supplier_name)}</td><td>${escapeHtml(item.payment_type)}</td><td>${escapeHtml(item.bank_name || '—')}</td><td><b>PKR ${Number(item.amount).toFixed(2)}</b></td><td>${escapeHtml(item.note || '—')}</td></tr>`).join('')
      : '<tr><td colspan="6">No supplier payment yet.</td></tr>';
  };
  root.querySelector('#paidDate').value = new Date().toISOString().slice(0, 10);
  paymentType.addEventListener('change', toggleBank);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(form));
    if (payload.paymentType !== 'Bank') payload.bankId = null;
    const response = await fetch('/api/supplier-payments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const data = await response.json();
    message.textContent = data.message || (response.ok ? 'Supplier payment saved.' : 'Supplier payment could not be saved.');
    if (response.ok) {
      form.reset();
      root.querySelector('#paidDate').value = new Date().toISOString().slice(0, 10);
      paymentType.value = 'Cash';
      toggleBank();
      await load();
    }
  });
  await load();
  toggleBank();
}

async function showSale(){showModule(`<div class="module-card"><div class="module-card-head"><h2>Sale Invoice</h2><p>Saved sales reduce available stock immediately.</p></div><div class="purchase-top"><label>Customer<select id="saleCustomer"></select></label><label>Date<input id="saleDate" type="date"></label><label>Product<select id="saleProduct"></select></label><label>Qty.<input id="saleQty" type="number" min="1" value="1"></label><label>Sale Rate<input id="saleRate" type="number" min="0.01"></label><button id="addSaleLine">Add Product</button></div><p id="saleMessage" class="form-error"></p><div class="data-table"><table><thead><tr><th>Product</th><th>Qty.</th><th>Rate</th><th>Total</th><th></th></tr></thead><tbody id="saleRows"></tbody></table></div><div class="purchase-footer"><strong>Grand Total: PKR <span id="saleTotal">0.00</span></strong><button id="saveSale">Save Sale</button></div></div>`);const data=await (await fetch('/api/sale-form-data')).json(),products=data.products;let lines=[];saleCustomer.innerHTML=`<option value="">Cash Customer</option>${data.customers.map(x=>`<option value="${x.id}">${escapeHtml(x.name)}</option>`).join('')}`;saleProduct.innerHTML=`<option value="">Select product</option>${products.map(x=>`<option value="${x.id}">${escapeHtml(x.name)} (Stock: ${x.quantity})</option>`).join('')}`;saleDate.value=new Date().toISOString().slice(0,10);const render=()=>{saleRows.innerHTML=lines.length?lines.map((x,i)=>`<tr><td>${escapeHtml(x.name)}</td><td>${x.quantity}</td><td>${x.saleRate.toFixed(2)}</td><td>${(x.quantity*x.saleRate).toFixed(2)}</td><td><button class="table-action delete-category" data-i="${i}">Remove</button></td></tr>`).join(''):'<tr><td colspan="5">Add product to start sale.</td></tr>';saleTotal.textContent=lines.reduce((n,x)=>n+x.quantity*x.saleRate,0).toFixed(2);};saleProduct.addEventListener('change',()=>{const p=products.find(x=>x.id===Number(saleProduct.value));if(p)saleRate.value=p.sale_price||'';});addSaleLine.addEventListener('click',()=>{const p=products.find(x=>x.id===Number(saleProduct.value)),q=Number(saleQty.value),r=Number(saleRate.value);if(!p||!Number.isInteger(q)||q<1||r<=0){saleMessage.textContent='Select product, quantity and rate above zero.';return;}const old=lines.find(x=>x.productId===p.id);if(old)old.quantity+=q;else lines.push({productId:p.id,name:p.name,quantity:q,saleRate:r});render();});saleRows.addEventListener('click',e=>{const b=e.target.closest('button[data-i]');if(b){lines.splice(Number(b.dataset.i),1);render();}});saveSale.addEventListener('click',async()=>{const r=await fetch('/api/sales',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({customerId:saleCustomer.value||null,invoiceDate:saleDate.value,lines})}),d=await r.json();saleMessage.textContent=d.message;if(r.ok){lines=[];render();}});render();}

async function showSaleV2(){
  showModule(`<div class="module-card"><div class="module-card-head"><h2>Sale Invoice</h2><p>Only products with available stock appear here. Edit any row directly before saving.</p></div><div class="purchase-top"><label>Customer<select id="saleCustomer"></select></label><label>Date<input id="saleDate" type="date"></label><label>Product<select id="saleProduct"></select></label><label>Qty.<input id="saleQty" type="number" min="1" value="1"></label><label>Sale Rate<input id="saleRate" type="number" min="0.01"></label><button id="addSaleLine">Add Product</button></div><p id="saleMessage" class="form-error"></p><div class="data-table"><table><thead><tr><th>Product</th><th>Available</th><th>Qty.</th><th>Rate</th><th>Total</th><th></th></tr></thead><tbody id="saleRows"></tbody></table></div><div class="purchase-footer"><strong>Grand Total: PKR <span id="saleTotal">0.00</span></strong><button id="saveSale">Save Sale</button></div></div>`);
  const data=await (await fetch('/api/sale-form-data',{cache:'no-store'})).json(),products=data.products;let lines=[];
  const productOptions=(selected='')=>`<option value="">Select product</option>${products.map(p=>`<option value="${p.id}" ${Number(selected)===p.id?'selected':''}>${escapeHtml(p.name)} (Stock: ${p.quantity})</option>`).join('')}`;
  saleCustomer.innerHTML=`<option value="">Cash Customer</option>${data.customers.map(x=>`<option value="${x.id}">${escapeHtml(x.name)}</option>`).join('')}`;saleProduct.innerHTML=productOptions();saleDate.value=new Date().toISOString().slice(0,10);
  const render=()=>{saleRows.innerHTML=lines.length?lines.map((line,index)=>{const p=products.find(x=>x.id===line.productId);return `<tr><td><select class="sale-inline" data-index="${index}" data-field="productId">${productOptions(line.productId)}</select></td><td>${p?p.quantity:'—'}</td><td><input class="sale-inline" data-index="${index}" data-field="quantity" type="number" min="1" value="${line.quantity}"></td><td><input class="sale-inline" data-index="${index}" data-field="saleRate" type="number" min="0.01" step="0.01" value="${line.saleRate}"></td><td>${(line.quantity*line.saleRate).toFixed(2)}</td><td><button class="table-action delete-category" data-remove="${index}">Remove</button></td></tr>`}).join(''):'<tr><td colspan="6">Add a product to start sale.</td></tr>';saleTotal.textContent=lines.reduce((sum,line)=>sum+line.quantity*line.saleRate,0).toFixed(2);};
  saleProduct.addEventListener('change',()=>{const p=products.find(x=>x.id===Number(saleProduct.value));if(p)saleRate.value=p.sale_price||'';});addSaleLine.addEventListener('click',()=>{const p=products.find(x=>x.id===Number(saleProduct.value)),q=Number(saleQty.value),r=Number(saleRate.value);if(!p||!Number.isInteger(q)||q<1||!Number.isFinite(r)||r<=0){saleMessage.textContent='Select in-stock product, quantity and rate above zero.';return;}const old=lines.find(x=>x.productId===p.id);if(old)old.quantity+=q;else lines.push({productId:p.id,quantity:q,saleRate:r});saleQty.value=1;saleMessage.textContent='';render();});
  saleRows.addEventListener('click',e=>{const b=e.target.closest('button[data-remove]');if(b){lines.splice(Number(b.dataset.remove),1);render();}});saleRows.addEventListener('change',e=>{const input=e.target.closest('.sale-inline');if(!input)return;const line=lines[Number(input.dataset.index)],field=input.dataset.field;if(!line)return;if(field==='productId'){const p=products.find(x=>x.id===Number(input.value));if(!p){render();return;}line.productId=p.id;line.saleRate=p.sale_price||line.saleRate;}else{const value=Number(input.value);if(!Number.isFinite(value)||(field==='quantity'&&(!Number.isInteger(value)||value<1))||(field==='saleRate'&&value<=0)){saleMessage.textContent='Enter valid quantity and rate.';render();return;}line[field]=value;}render();});
  saveSale.addEventListener('click',async()=>{if(!lines.length){saleMessage.textContent='Add at least one in-stock product.';return;}const response=await fetch('/api/sales',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({customerId:saleCustomer.value||null,invoiceDate:saleDate.value,lines})}),result=await response.json();saleMessage.textContent=result.message;if(response.ok){lines=[];render();}});render();
}

function attachAjaxProductSearch(input, results, inStock, onPick, afterPick) {
  let timer;
  let requestNumber = 0;
  let matchingItems = [];
  let activeIndex = -1;

  const clearResults = () => {
    activeIndex = -1;
    results.innerHTML = '';
  };
  const updateActiveResult = () => {
    const buttons = results.querySelectorAll('button[data-product-index]');
    buttons.forEach((button, index) => {
      const active = index === activeIndex;
      button.classList.toggle('is-keyboard-active', active);
      button.setAttribute('aria-selected', String(active));
    });
    const activeButton = buttons[activeIndex];
    if (activeButton) activeButton.scrollIntoView({ block: 'nearest' });
  };
  const chooseProduct = (product) => {
    if (!product) return false;
    onPick(product);
    clearResults();
    if (typeof afterPick === 'function') afterPick(product);
    return true;
  };

  async function search(query) {
    const requestId = ++requestNumber;
    try {
      const response = await fetch(`/api/products/search?q=${encodeURIComponent(query)}&inStock=${inStock ? '1' : '0'}`, { cache: 'no-store' });
      const data = await response.json();
      if (requestId !== requestNumber) return;
      matchingItems = response.ok ? (data.items || []) : [];
      activeIndex = -1;
      results.innerHTML = matchingItems.length
        ? matchingItems.map((product, index) => `<button type="button" class="ajax-result product-result" data-product-index="${index}" aria-selected="false"><b>${escapeHtml(product.name)}</b><small>Category: ${escapeHtml(product.category_name || 'Uncategorized')} <span>•</span> Stock: ${product.quantity} <span>•</span> Purchase: PKR ${Number(product.purchase_price || 0).toFixed(2)} <span>•</span> Sale: PKR ${Number(product.sale_price || 0).toFixed(2)}</small></button>`).join('')
        : '<div class="ajax-empty">No matching in-stock product found.</div>';
    } catch {
      if (requestId === requestNumber) {
        matchingItems = [];
        clearResults();
        results.innerHTML = '<div class="ajax-empty">Product search is unavailable right now.</div>';
      }
    }
  }

  input.addEventListener('input', () => {
    clearTimeout(timer);
    const query = input.value.trim();
    requestNumber += 1;
    matchingItems = [];
    clearResults();
    if (!query) return;
    timer = setTimeout(() => search(query), 180);
  });
  input.addEventListener('blur', () => window.setTimeout(() => { clearResults(); }, 140));
  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' && matchingItems.length) {
      event.preventDefault();
      activeIndex = activeIndex < matchingItems.length - 1 ? activeIndex + 1 : 0;
      updateActiveResult();
      return;
    }
    if (event.key === 'ArrowUp' && matchingItems.length) {
      event.preventDefault();
      activeIndex = activeIndex > 0 ? activeIndex - 1 : matchingItems.length - 1;
      updateActiveResult();
      return;
    }
    if (event.key === 'Enter' && matchingItems.length) {
      event.preventDefault();
      chooseProduct(matchingItems[activeIndex < 0 ? 0 : activeIndex]);
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      clearResults();
    }
  });
  results.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-product-index]');
    const product = button ? matchingItems[Number(button.dataset.productIndex)] : null;
    chooseProduct(product);
  });
}

function focusInvoiceField(element, selectValue = false) {
  if (!element) return;
  element.focus();
  if (selectValue && typeof element.select === 'function') {
    try { element.select(); } catch {}
  }
}

function moveInvoiceFieldOnEnter(input, nextField, selectNext = false) {
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    focusInvoiceField(nextField, selectNext);
  });
}

function attachAjaxCustomerSearch(input, results, onPick) {
  let timer;
  let requestNumber = 0;
  let matchingItems = new Map();

  async function search(query) {
    const requestId = ++requestNumber;
    try {
      const response = await fetch(`/api/customers/search?q=${encodeURIComponent(query)}`, { cache: 'no-store' });
      const data = await response.json();
      if (requestId !== requestNumber) return;
      const items = response.ok ? (data.items || []) : [];
      matchingItems = new Map(items.map((item) => [Number(item.id), item]));
      results.innerHTML = items.length
        ? items.map((customer) => {
          const isWalkIn = String(customer.name || '').trim().toLowerCase().replace('-', ' ') === 'walk in customer';
          const detail = isWalkIn ? 'Walk-in counter customer' : (customer.phone ? `Phone: ${escapeHtml(customer.phone)}` : 'Select this customer');
          return `<button type="button" class="ajax-result customer-result" data-customer-id="${customer.id}"><b>${escapeHtml(customer.name)}</b><small>${detail}</small></button>`;
        }).join('')
        : '<div class="ajax-empty">No matching customer found.</div>';
    } catch {
      if (requestId === requestNumber) results.innerHTML = '<div class="ajax-empty">Customer search is unavailable right now.</div>';
    }
  }

  input.addEventListener('input', () => {
    onPick(null);
    clearTimeout(timer);
    const query = input.value.trim();
    timer = setTimeout(() => search(query), query ? 180 : 0);
  });
  input.addEventListener('focus', () => {
    if (!input.value.trim()) search('');
  });
  input.addEventListener('blur', () => window.setTimeout(() => { results.innerHTML = ''; }, 140));
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') results.innerHTML = '';
  });
  results.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-customer-id]');
    const customer = button ? matchingItems.get(Number(button.dataset.customerId)) : null;
    if (!customer) return;
    onPick(customer);
    results.innerHTML = '';
  });
}

function attachAjaxSupplierSearch(input, results, onPick) {
  let timer;
  let requestNumber = 0;
  let matchingItems = new Map();

  async function search(query) {
    const requestId = ++requestNumber;
    try {
      const response = await fetch('/api/suppliers/search?q=' + encodeURIComponent(query), { cache: 'no-store' });
      const data = await response.json();
      if (requestId !== requestNumber) return;
      const items = response.ok ? (data.items || []) : [];
      matchingItems = new Map(items.map((item) => [Number(item.id), item]));
      results.innerHTML = items.length
        ? items.map((supplier) => '<button type="button" class="ajax-result supplier-result" data-supplier-id="' + supplier.id + '"><b>' + escapeHtml(supplier.name) + '</b><small>' + (supplier.phone ? 'Phone: ' + escapeHtml(supplier.phone) : 'Select this supplier') + '</small></button>').join('')
        : '<div class="ajax-empty">No matching supplier found.</div>';
    } catch {
      if (requestId === requestNumber) results.innerHTML = '<div class="ajax-empty">Supplier search is unavailable right now.</div>';
    }
  }

  input.addEventListener('input', () => {
    onPick(null);
    clearTimeout(timer);
    const query = input.value.trim();
    if (!query) {
      requestNumber += 1;
      matchingItems.clear();
      results.innerHTML = '';
      return;
    }
    timer = setTimeout(() => search(query), 180);
  });
  input.addEventListener('blur', () => window.setTimeout(() => { results.innerHTML = ''; }, 140));
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') results.innerHTML = '';
  });
  results.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-supplier-id]');
    const supplier = button ? matchingItems.get(Number(button.dataset.supplierId)) : null;
    if (!supplier) return;
    onPick(supplier);
    results.innerHTML = '';
  });
}


async function showPurchaseV3() {
  showModule(`
    <div class="module-card purchase-card purchase-v4">
      <div class="module-card-head purchase-card-head">
        <div>
          <h2>Purchase Invoice</h2>
          <p>Supplier select karein, product search karein, phir purchase save karein.</p>
        </div>
        <div class="purchase-head-actions">
          <label class="profit-average-field">Profit Average (%)
            <input id="purchaseProfitPercent" type="number" min="0" step="0.01">
          </label>
          <button type="button" id="togglePurchaseDetails" class="purchase-details-toggle" aria-expanded="true">Hide Details</button>
        </div>
      </div>
      <div class="purchase-config-summary" aria-live="polite">
        <span id="purchaseSupplierSummary">Supplier: Select supplier</span>
        <span id="purchaseDateSummary">Date: —</span>
      </div>
      <section id="purchaseDetails" class="purchase-meta purchase-details">
        <label class="ajax-field purchase-supplier-field">Supplier <i class="field-required">*</i>
          <input id="purchaseSupplierSearch" autocomplete="off" placeholder="Search and select supplier">
          <input id="purchaseSupplier" type="hidden">
          <div id="purchaseSupplierResults" class="ajax-results"></div>
        </label>
        <label>Date
          <input id="purchaseDate" type="date">
        </label>
        <label>Currency
          <select id="purchaseCurrency"><option>PKR</option><option>USD</option><option>CNY</option><option>AED</option></select>
        </label>
        <label>1 Currency = PKR
          <input id="purchaseExchangeRate" type="number" value="1" min="0.0001" step="0.0001">
        </label>
        <label>Freight Amount
          <input id="freightAmount" type="number" value="0" min="0" step="0.01">
        </label>
        <label>Freight Currency
          <select id="freightCurrency"><option>PKR</option><option>USD</option><option>CNY</option><option>AED</option></select>
        </label>
        <label>1 Freight Currency = PKR
          <input id="freightExchangeRate" type="number" value="1" min="0.0001" step="0.0001">
        </label>
      </section>
      <section class="purchase-top purchase-line-entry">
        <label class="ajax-field purchase-product-field">Product Search
          <input id="purchaseProductSearch" autocomplete="off" placeholder="Type product name">
          <div id="purchaseProductResults" class="ajax-results"></div>
        </label>
        <label>Qty.
          <input id="lineQty" type="number" min="1" value="1">
        </label>
        <label>Purchase Rate
          <input id="linePurchaseRate" type="number" min="0.01" step="0.01">
        </label>
        <label>Sale Rate
          <input id="lineSaleRate" type="number" min="0.01" step="0.01">
        </label>
        <button type="button" id="addPurchaseLine">Add Product</button>
      </section>
      <p id="purchaseMessage" class="form-error" role="alert"></p>
      <div class="data-table purchase-items-table">
        <table>
          <thead><tr><th>Product</th><th>Qty.</th><th>Purchase Rate</th><th>Sale Rate</th><th>Total</th><th></th></tr></thead>
          <tbody id="purchaseRows"></tbody>
        </table>
      </div>
      <div class="purchase-footer purchase-save-footer">
        <strong>Goods: <span id="purchaseGoods">0.00</span> | Freight PKR: <span id="purchaseFreight">0.00</span> | Landed PKR: <span id="purchaseTotal">0.00</span></strong>
        <div class="purchase-save-actions">
          <button type="button" id="savePurchase">Save Unmoved Purchase</button>
          <button type="button" id="savePurchaseMoved" class="save-purchase-moved">Save Purchase &amp; Move Stock</button>
        </div>
      </div>
    </div>
  `);

  const byId = (id) => document.getElementById(id);
  const purchaseSupplier = byId('purchaseSupplier');
  const purchaseSupplierSearch = byId('purchaseSupplierSearch');
  const purchaseSupplierResults = byId('purchaseSupplierResults');
  const purchaseSupplierSummary = byId('purchaseSupplierSummary');
  const purchaseDateSummary = byId('purchaseDateSummary');
  const purchaseDetails = byId('purchaseDetails');
  const togglePurchaseDetails = byId('togglePurchaseDetails');
  const purchaseDate = byId('purchaseDate');
  const purchaseCurrency = byId('purchaseCurrency');
  const purchaseExchangeRate = byId('purchaseExchangeRate');
  const freightAmount = byId('freightAmount');
  const freightCurrency = byId('freightCurrency');
  const freightExchangeRate = byId('freightExchangeRate');
  const purchaseProductSearch = byId('purchaseProductSearch');
  const purchaseProductResults = byId('purchaseProductResults');
  const lineQty = byId('lineQty');
  const linePurchaseRate = byId('linePurchaseRate');
  const lineSaleRate = byId('lineSaleRate');
  const purchaseProfitPercent = byId('purchaseProfitPercent');
  const purchaseRows = byId('purchaseRows');
  const purchaseGoods = byId('purchaseGoods');
  const purchaseFreight = byId('purchaseFreight');
  const purchaseTotal = byId('purchaseTotal');
  const purchaseMessage = byId('purchaseMessage');
  const savePurchase = byId('savePurchase');
  const savePurchaseMoved = byId('savePurchaseMoved');

  purchaseDate.value = new Date().toISOString().slice(0, 10);
  let savedProfit = Number.NaN;
  let storedProfit = null;
  let saleRoundingStep = 100;
  try {
    storedProfit = window.localStorage.getItem('de-mobiles-purchase-profit-average');
    savedProfit = Number(storedProfit);
  } catch {}
  try {
    const settingsResponse = await fetch('/api/settings', { cache: 'no-store' });
    const settingsData = settingsResponse.ok ? await settingsResponse.json() : {};
    const settings = settingsData.settings || {};
    if (storedProfit === null) savedProfit = Number(settings.default_profit_percent);
    const configuredStep = Number(settings.sale_rounding_step);
    if (Number.isFinite(configuredStep) && configuredStep > 0) saleRoundingStep = configuredStep;
  } catch {}
  purchaseProfitPercent.value = Number.isFinite(savedProfit) && savedProfit >= 0 ? savedProfit : 0;

  let chosenProduct = null;
  let selectedSupplier = null;
  let lines = [];

  const formatDate = (value) => {
    const parts = String(value || '').split('-');
    return parts.length === 3 ? parts[2] + '/' + parts[1] + '/' + parts[0] : '—';
  };
  const setDetailsVisible = (visible) => {
    purchaseDetails.classList.toggle('hidden', !visible);
    togglePurchaseDetails.textContent = visible ? 'Hide Details' : 'Show Details';
    togglePurchaseDetails.setAttribute('aria-expanded', String(visible));
  };
  const updateSummary = () => {
    purchaseSupplierSummary.textContent = 'Supplier: ' + (selectedSupplier ? selectedSupplier.name : 'Select supplier');
    purchaseDateSummary.textContent = 'Date: ' + formatDate(purchaseDate.value);
  };
  const roundedSaleRate = (purchaseRate) => {
    const rate = Number(purchaseRate);
    const profit = Number(purchaseProfitPercent.value);
    if (!Number.isFinite(rate) || rate <= 0 || !Number.isFinite(profit) || profit < 0) return 0;
    return Math.round((rate * (1 + profit / 100)) / saleRoundingStep) * saleRoundingStep;
  };
  const suggestSaleRate = () => {
    const suggested = roundedSaleRate(linePurchaseRate.value);
    lineSaleRate.value = suggested > 0 ? String(suggested) : '';
  };
  const render = () => {
    const goods = lines.reduce((sum, line) => sum + line.quantity * line.purchaseRate, 0);
    const freight = (Number(freightAmount.value) || 0) * (Number(freightExchangeRate.value) || 0);
    purchaseRows.innerHTML = lines.length
      ? lines.map((line, index) => `<tr><td>${escapeHtml(line.name)}${line.category_name ? `<small class="purchase-line-category">${escapeHtml(line.category_name)}</small>` : ''}</td><td><input class="purchase-inline" aria-label="Quantity" data-line-index="${index}" data-line-field="quantity" type="number" min="1" step="1" value="${line.quantity}"></td><td><input class="purchase-inline" aria-label="Purchase rate" data-line-index="${index}" data-line-field="purchaseRate" type="number" min="0.01" step="0.01" value="${line.purchaseRate}"></td><td><input class="purchase-inline" aria-label="Sale rate" data-line-index="${index}" data-line-field="saleRate" type="number" min="0" step="0.01" value="${line.saleRate}"></td><td>${(line.quantity * line.purchaseRate).toFixed(2)} ${purchaseCurrency.value}</td><td><button type="button" class="table-action delete-category" data-remove="${index}">Remove</button></td></tr>`).join('')
      : '<tr><td colspan="6">Search and add a product to start purchase.</td></tr>';
    purchaseGoods.textContent = goods.toFixed(2) + ' ' + purchaseCurrency.value;
    purchaseFreight.textContent = freight.toFixed(2);
    purchaseTotal.textContent = (goods * (Number(purchaseExchangeRate.value) || 0) + freight).toFixed(2);
  };

  attachAjaxSupplierSearch(purchaseSupplierSearch, purchaseSupplierResults, (supplier) => {
    if (!supplier) {
      selectedSupplier = null;
      purchaseSupplier.value = '';
      updateSummary();
      return;
    }
    selectedSupplier = supplier;
    purchaseSupplier.value = String(supplier.id);
    purchaseSupplierSearch.value = supplier.name;
    updateSummary();
  });
  attachAjaxProductSearch(purchaseProductSearch, purchaseProductResults, false, (product) => {
    chosenProduct = product;
    purchaseProductSearch.value = product.name;
    linePurchaseRate.value = Number(product.purchase_price) > 0 ? String(product.purchase_price) : '';
    suggestSaleRate();
  }, () => focusInvoiceField(lineQty, true));

  purchaseProductSearch.addEventListener('input', () => { chosenProduct = null; });
  purchaseDate.addEventListener('input', updateSummary);
  togglePurchaseDetails.addEventListener('click', () => {
    setDetailsVisible(purchaseDetails.classList.contains('hidden'));
  });
  linePurchaseRate.addEventListener('input', suggestSaleRate);
  purchaseProfitPercent.addEventListener('input', () => {
    const profit = Number(purchaseProfitPercent.value);
    try {
      window.localStorage.setItem('de-mobiles-purchase-profit-average', String(Number.isFinite(profit) && profit >= 0 ? profit : 0));
    } catch {}
    suggestSaleRate();
    lines.forEach((line) => { line.saleRate = roundedSaleRate(line.purchaseRate); });
    render();
  });

  const addPurchaseProduct = () => {
    const quantity = Number(lineQty.value);
    const purchaseRate = Number(linePurchaseRate.value);
    const saleRate = Number(lineSaleRate.value);
    if (!chosenProduct || !Number.isInteger(quantity) || quantity < 1 || !Number.isFinite(purchaseRate) || purchaseRate <= 0 || !Number.isFinite(saleRate) || saleRate <= 0) {
      purchaseMessage.textContent = 'Search product, then enter quantity, purchase rate and sale rate.';
      return false;
    }
    const existing = lines.find((line) => line.productId === chosenProduct.id);
    if (existing) {
      existing.quantity += quantity;
      existing.purchaseRate = purchaseRate;
      existing.saleRate = saleRate;
    } else {
      lines.push({ productId: chosenProduct.id, name: chosenProduct.name, category_name: chosenProduct.category_name || '', quantity, purchaseRate, saleRate });
    }
    chosenProduct = null;
    purchaseProductSearch.value = '';
    lineQty.value = '1';
    linePurchaseRate.value = '';
    lineSaleRate.value = '';
    purchaseMessage.textContent = '';
    render();
    focusInvoiceField(purchaseProductSearch);
    return true;
  };
  byId('addPurchaseLine').addEventListener('click', addPurchaseProduct);
  moveInvoiceFieldOnEnter(lineQty, linePurchaseRate, true);
  moveInvoiceFieldOnEnter(linePurchaseRate, lineSaleRate, true);
  moveInvoiceFieldOnEnter(lineSaleRate, byId('addPurchaseLine'));

  purchaseRows.addEventListener('click', (event) => {
    const button = event.target.closest('[data-remove]');
    if (!button) return;
    lines.splice(Number(button.dataset.remove), 1);
    render();
  });
  purchaseRows.addEventListener('change', (event) => {
    const input = event.target.closest('input[data-line-index][data-line-field]');
    if (!input) return;
    const line = lines[Number(input.dataset.lineIndex)];
    const field = input.dataset.lineField;
    const value = Number(input.value);
    const valid = line && Number.isFinite(value) && (field === 'quantity' ? Number.isInteger(value) && value >= 1 : field === 'purchaseRate' ? value > 0 : value >= 0);
    if (!valid) {
      purchaseMessage.textContent = field === 'quantity' ? 'Quantity must be a whole number greater than zero.' : 'Enter a valid rate.';
      render();
      return;
    }
    line[field] = value;
    purchaseMessage.textContent = '';
    render();
  });
  [purchaseCurrency, purchaseExchangeRate, freightAmount, freightCurrency, freightExchangeRate].forEach((input) => input.addEventListener('input', render));

  const save = async (moveStock) => {
    if (!purchaseSupplier.value) {
      purchaseMessage.textContent = 'Supplier select karna zaroori hai.';
      setDetailsVisible(true);
      purchaseSupplierSearch.focus();
      return;
    }
    if (!lines.length) {
      purchaseMessage.textContent = 'Save se pehle kam az kam aik product add karein.';
      return;
    }
    savePurchase.disabled = true;
    savePurchaseMoved.disabled = true;
    try {
      const response = await fetch('/api/purchases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supplierId: purchaseSupplier.value,
          invoiceDate: purchaseDate.value,
          currencyCode: purchaseCurrency.value,
          exchangeRate: purchaseExchangeRate.value,
          freightAmount: freightAmount.value,
          freightCurrency: freightCurrency.value,
          freightExchangeRate: freightExchangeRate.value,
          moveStock,
          lines
        })
      });
      const result = await response.json();
      purchaseMessage.textContent = result.message + (response.ok && result.invoiceNo ? ' Invoice: ' + result.invoiceNo : '');
      if (!response.ok) return;
      lines = [];
      chosenProduct = null;
      purchaseProductSearch.value = '';
      lineQty.value = '1';
      linePurchaseRate.value = '';
      lineSaleRate.value = '';
      freightAmount.value = '0';
      render();
    } catch {
      purchaseMessage.textContent = 'Purchase save nahi ho saka. Dobara koshish karein.';
    } finally {
      savePurchase.disabled = false;
      savePurchaseMoved.disabled = false;
    }
  };

  savePurchase.addEventListener('click', () => save(false));
  savePurchaseMoved.addEventListener('click', () => save(true));
  updateSummary();
  render();
}

async function showSaleV3(){showModule(`<div class="module-card sale-card"><div class="sale-toolbar"><b>Sale Invoice</b><span><button data-sale-tool="hold">Hold Invoices</button><button data-sale-tool="recent">Recent Invoices</button><button data-sale-tool="search">Search</button></span></div><div id="saleToolPanel" class="sale-tool-panel hidden"></div><div class="sale-head"><label class="ajax-field">Product (Alt+P)<input id="saleProductSearch" autocomplete="off" placeholder="Type product name"><div id="saleProductResults" class="ajax-results"></div></label><label>Customer<select id="saleCustomer"></select></label><label>Quantity<input id="saleQty" type="number" min="1" value="1"></label><label>Sale Rate<input id="saleRate" type="number" min="0.01"></label><button id="addSaleLine">Add Product</button></div><p id="saleMessage" class="form-error"></p><div class="data-table"><table><thead><tr><th>Sr.</th><th>Product</th><th>In Stock</th><th>Sale Price</th><th>Quantity</th><th>Total</th><th></th></tr></thead><tbody id="saleRows"></tbody></table></div><div class="sale-bottom"><div>Total Quantity: <b id="saleQtyTotal">0</b></div><div>Total Amount: PKR <b id="saleTotal">0.00</b></div><button id="saveSale">Pay & Save</button><button id="holdSale">Hold</button><button id="resetSale" class="danger">Reset</button></div></div>`);const data=await (await fetch('/api/sale-form-data')).json();saleCustomer.innerHTML=`<option value="">Walk-in Customer</option>${data.customers.map(c=>`<option value="${c.id}">${escapeHtml(c.name)}</option>`).join('')}`;let chosen=null,lines=[];const render=()=>{saleRows.innerHTML=lines.length?lines.map((x,i)=>`<tr><td>${i+1}</td><td>${escapeHtml(x.name)}</td><td>${x.stock}</td><td><input class="sale-edit" data-i="${i}" data-f="saleRate" type="number" min="0.01" value="${x.saleRate}"></td><td><input class="sale-edit" data-i="${i}" data-f="quantity" type="number" min="1" value="${x.quantity}"></td><td>${(x.quantity*x.saleRate).toFixed(2)}</td><td><button class="table-action delete-category" data-remove="${i}">Remove</button></td></tr>`).join(''):'<tr><td colspan="7">Search an in-stock product to begin sale.</td></tr>';saleQtyTotal.textContent=lines.reduce((n,x)=>n+x.quantity,0);saleTotal.textContent=lines.reduce((n,x)=>n+x.quantity*x.saleRate,0).toFixed(2);};attachAjaxProductSearch(saleProductSearch,saleProductResults,true,p=>{chosen=p;saleProductSearch.value=p.name;saleRate.value=p.sale_price||'';});addSaleLine.addEventListener('click',()=>{const q=Number(saleQty.value),r=Number(saleRate.value);if(!chosen||!Number.isInteger(q)||q<1||r<=0){saleMessage.textContent='Search an in-stock product, then enter quantity and rate.';return;}const old=lines.find(x=>x.productId===chosen.id);if(old)old.quantity+=q;else lines.push({productId:chosen.id,name:chosen.name,stock:chosen.quantity,quantity:q,saleRate:r});chosen=null;saleProductSearch.value='';saleQty.value=1;render();});saleRows.addEventListener('input',e=>{const input=e.target.closest('.sale-edit');if(!input)return;const x=lines[Number(input.dataset.i)],v=Number(input.value);if(x&&Number.isFinite(v)&&v>0){x[input.dataset.f]=v;render();}});saleRows.addEventListener('click',e=>{const b=e.target.closest('[data-remove]');if(b){lines.splice(Number(b.dataset.remove),1);render();}});async function save(){const r=await fetch('/api/sales',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({customerId:saleCustomer.value||null,invoiceDate:new Date().toISOString().slice(0,10),lines})}),d=await r.json();saleMessage.textContent=d.message;if(r.ok){lines=[];render();}}saveSale.addEventListener('click',save);resetSale.addEventListener('click',()=>{lines=[];render();});holdSale.addEventListener('click',()=>{saleMessage.textContent='Hold feature layout is ready; saved hold invoices will be added next.';});document.querySelector('.sale-toolbar').addEventListener('click',async e=>{const b=e.target.closest('[data-sale-tool]');if(!b)return;if(b.dataset.saleTool==='recent'){const {items}=await (await fetch('/api/sales')).json();saleToolPanel.classList.remove('hidden');saleToolPanel.innerHTML=items.length?`<b>Recent Invoices</b><div class="data-table"><table><thead><tr><th>Invoice</th><th>Date</th><th>Customer</th><th>Total</th></tr></thead><tbody>${items.map(x=>`<tr><td>${x.invoice_no}</td><td>${x.invoice_date}</td><td>${escapeHtml(x.customer_name)}</td><td>${Number(x.total_amount).toFixed(2)}</td></tr>`).join('')}</tbody></table></div>`:'No recent invoice.';}else saleMessage.textContent=`${b.textContent} option is ready in the toolbar.`;});render();}

function bankMoney(value) {
  return Number(value || 0).toFixed(2);
}

async function fetchBankData() {
  const [banksResponse, balancesResponse] = await Promise.all([
    fetch('/api/banks', { cache: 'no-store' }),
    fetch('/api/bank-balances', { cache: 'no-store' })
  ]);
  const banksData = banksResponse.ok ? await banksResponse.json() : { items: [] };
  const balancesData = balancesResponse.ok ? await balancesResponse.json() : { items: [] };
  return { banks: banksData.items || [], balances: balancesData.items || [] };
}

async function showBanks() {
  showModule(`
    <div class="module-card bank-module-card">
      <div class="module-card-head"><div><h2>Add Banks</h2><p>Add bank accounts used to receive sale payments and transfer balances.</p></div></div>
      <form id="bankForm" class="bank-page-form">
        <input name="bankId" type="hidden" value=""><label>Bank Name<input name="name" required autofocus placeholder="e.g. HBL"></label>
        <label>Account Title<input name="accountTitle" placeholder="Optional"></label>
        <label>Account Number<input name="accountNumber" placeholder="Optional"></label>
        <label>Opening Balance (PKR)<input name="openingBalance" type="number" min="0" step="0.01" value="0"></label>
        <button id="bankSaveButton">Add Bank</button><button type="button" id="cancelBankEdit" class="hidden">Cancel Edit</button>
        <p id="bankMessage" class="form-error"></p>
      </form>
      <div class="data-table"><table><thead><tr><th><button type="button" class="bank-sort" data-bank-sort="name">Bank ↕</button></th><th><button type="button" class="bank-sort" data-bank-sort="account_title">Account Title ↕</button></th><th><button type="button" class="bank-sort" data-bank-sort="account_number">Account Number ↕</button></th><th><button type="button" class="bank-sort" data-bank-sort="opening_balance">Opening ↕</button></th><th><button type="button" class="bank-sort" data-bank-sort="balance">Current Balance ↕</button></th><th><button type="button" class="bank-sort" data-bank-sort="is_active">Status ↕</button></th><th>Action</th></tr></thead><tbody id="bankRows"><tr><td colspan="7">Loading…</td></tr></tbody></table></div>
    </div>
  `);
  const form = document.querySelector('#bankForm');
  const rows = document.querySelector('#bankRows');
  const message = document.querySelector('#bankMessage');
  const saveButton = document.querySelector('#bankSaveButton');
  const cancelButton = document.querySelector('#cancelBankEdit');
  let bankSortKey = 'name';
  let bankSortDirection = 1;
  async function load() {
    const [allBanksResponse, balancesResponse] = await Promise.all([fetch('/api/banks?includeInactive=1', { cache: 'no-store' }), fetch('/api/bank-balances', { cache: 'no-store' })]);
    const allBanksData = allBanksResponse.ok ? await allBanksResponse.json() : { items: [] };
    const balancesData = balancesResponse.ok ? await balancesResponse.json() : { items: [] };
    const banks = allBanksData.items || [];
    const balances = balancesData.items || [];
    const balancesById = new Map(balances.map((bank) => [Number(bank.id), bank]));
    const sortableBanks = banks.map((bank) => ({ ...bank, _balance: Number((balancesById.get(Number(bank.id)) || {}).balance || 0) }));
    sortableBanks.sort((a, b) => {
      let av = a[bankSortKey], bv = b[bankSortKey];
      if (bankSortKey === 'balance') { av = a._balance; bv = b._balance; }
      if (bankSortKey === 'opening_balance') { av = Number(av || 0); bv = Number(bv || 0); }
      if (bankSortKey === 'is_active') { av = Number(av || 0); bv = Number(bv || 0); }
      if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * bankSortDirection;
      return String(av || '').localeCompare(String(bv || ''), undefined, { numeric: true, sensitivity: 'base' }) * bankSortDirection;
    });
    rows.innerHTML = sortableBanks.length
      ? sortableBanks.map((bank) => `<tr><td>${escapeHtml(bank.name)}</td><td>${escapeHtml(bank.account_title || '—')}</td><td>${escapeHtml(bank.account_number || '—')}</td><td>PKR ${bankMoney(bank.opening_balance)}</td><td><b>PKR ${bankMoney(bank._balance)}</b></td><td>${Number(bank.is_active) === 1 ? 'Active' : 'Inactive'}</td><td><button type="button" class="table-action" data-edit-bank="${bank.id}">Edit</button> <button type="button" class="table-action" data-toggle-bank="${bank.id}" data-active="${Number(bank.is_active) === 1 ? '1' : '0'}">${Number(bank.is_active) === 1 ? 'Deactivate' : 'Activate'}</button> <button type="button" class="table-action delete-category" data-delete-bank="${bank.id}">Delete</button></td></tr>`).join('')
      : '<tr><td colspan="7">No bank account added yet.</td></tr>';
  }
  rows.closest('table').querySelector('thead').addEventListener('click', (event) => {
    const sortButton = event.target.closest('[data-bank-sort]');
    if (!sortButton) return;
    const key = sortButton.dataset.bankSort;
    if (bankSortKey === key) bankSortDirection *= -1; else { bankSortKey = key; bankSortDirection = 1; }
    rows.closest('table').querySelectorAll('[data-bank-sort]').forEach((button) => { button.textContent = button.textContent.replace(/[↑↓↕]/g, '').trim() + (button.dataset.bankSort === bankSortKey ? (bankSortDirection === 1 ? ' ↑' : ' ↓') : ' ↕'); });
    load();
  });
  await load();
  function resetBankForm() {
    form.reset(); form.elements.namedItem('bankId').value = ''; form.elements.namedItem('openingBalance').value = 0;
    saveButton.textContent = 'Add Bank'; cancelButton.classList.add('hidden');
  }
  cancelButton.addEventListener('click', resetBankForm);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const bankId = form.elements.namedItem('bankId').value;
    const payload = { name: form.elements.namedItem('name').value, accountTitle: form.elements.namedItem('accountTitle').value, accountNumber: form.elements.namedItem('accountNumber').value, openingBalance: form.elements.namedItem('openingBalance').value };
    const response = await fetch(bankId ? `/api/banks/${bankId}` : '/api/banks', {
      method: bankId ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
    });
    const data = await response.json();
    message.textContent = data.message || (response.ok ? 'Saved.' : 'Bank could not be saved.');
    if (response.ok) { resetBankForm(); await load(); }
  });
  rows.addEventListener('click', async (event) => {
    const edit = event.target.closest('[data-edit-bank]');
    if (edit) {
      const response = await fetch('/api/banks?includeInactive=1', { cache: 'no-store' });
      const data = await response.json();
      const bank = (data.items || []).find((item) => Number(item.id) === Number(edit.dataset.editBank));
      if (!bank) return;
      form.elements.namedItem('bankId').value = bank.id; form.elements.namedItem('name').value = bank.name;
      form.elements.namedItem('accountTitle').value = bank.account_title || ''; form.elements.namedItem('accountNumber').value = bank.account_number || '';
      form.elements.namedItem('openingBalance').value = bank.opening_balance || 0; saveButton.textContent = 'Save Changes';
      cancelButton.classList.remove('hidden'); form.scrollIntoView({ behavior: 'smooth', block: 'start' }); return;
    }
    const toggle = event.target.closest('[data-toggle-bank]');
    if (toggle) {
      const active = toggle.dataset.active === '1';
      if (!window.confirm(active ? 'Deactivate this bank account? It will no longer appear in payment forms.' : 'Activate this bank account again?')) return;
      const response = await fetch(`/api/banks/${toggle.dataset.toggleBank}/status`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ isActive: !active }) });
      const data = await response.json(); message.textContent = data.message || 'Bank status could not be changed.';
      if (response.ok) await load(); return;
    }
    const button = event.target.closest('[data-delete-bank]');
    if (!button || !window.confirm('Delete this unused bank account?')) return;
    const response = await fetch(`/api/banks/${button.dataset.deleteBank}`, { method: 'DELETE' });
    if (!response.ok) { message.textContent = (await response.json()).message || 'Bank could not be deleted.'; return; }
    message.textContent = 'Bank deleted.'; await load();
  });
}

async function showBankBalances() {
  showModule(`
    <div class="module-card bank-module-card">
      <div class="module-card-head"><div><h2>Bank Balance</h2><p>Live balances include sale receipts, expenses, assets, owner drawings, supplier payments and transfers.</p></div><button type="button" id="refreshBankBalances">Refresh</button></div>
      <div class="bank-balance-note">Bank sale payments increase the selected bank. Expenses, shop assets, owner drawings, supplier payments and transfers out reduce it.</div>
      <div class="data-table"><table><thead><tr><th><button type="button" class="bank-sort" data-balance-sort="name">Bank ↕</button></th><th><button type="button" class="bank-sort" data-balance-sort="opening_balance">Opening ↕</button></th><th><button type="button" class="bank-sort" data-balance-sort="sale_received">Sale Received ↕</button></th><th><button type="button" class="bank-sort" data-balance-sort="expense_paid">Expense ↕</button></th><th><button type="button" class="bank-sort" data-balance-sort="asset_paid">Shop Asset ↕</button></th><th><button type="button" class="bank-sort" data-balance-sort="drawings_paid">Owner Drawing ↕</button></th><th><button type="button" class="bank-sort" data-balance-sort="supplier_paid">Supplier Paid ↕</button></th><th><button type="button" class="bank-sort" data-balance-sort="transfer_in">Transfer In ↕</button></th><th><button type="button" class="bank-sort" data-balance-sort="transfer_out">Transfer Out ↕</button></th><th><button type="button" class="bank-sort" data-balance-sort="balance">Current Balance ↕</button></th></tr></thead><tbody id="bankBalanceRows"><tr><td colspan="10">Loading…</td></tr></tbody></table></div>
    </div>
  `);
  const rows = document.querySelector('#bankBalanceRows');
  let bankItems = [];
  let balanceSortKey = 'name';
  let balanceSortDirection = 1;
  function renderBankBalances() {
    const sorted = [...bankItems].sort((a, b) => {
      const av = a[balanceSortKey];
      const bv = b[balanceSortKey];
      const cmp = balanceSortKey === 'name'
        ? String(av || '').localeCompare(String(bv || ''), undefined, { numeric: true, sensitivity: 'base' })
        : (Number(av || 0) - Number(bv || 0));
      return cmp * balanceSortDirection;
    });
    rows.innerHTML = sorted.length
      ? sorted.map((bank) => `<tr><td><b>${escapeHtml(bank.name)}</b><small class="bank-account-detail">${escapeHtml(bank.account_number || bank.account_title || '')}</small></td><td>PKR ${bankMoney(bank.opening_balance)}</td><td class="bank-credit">PKR ${bankMoney(bank.sale_received)}</td><td class="bank-debit">PKR ${bankMoney(bank.expense_paid)}</td><td class="bank-debit">PKR ${bankMoney(bank.asset_paid)}</td><td class="bank-debit">PKR ${bankMoney(bank.drawings_paid)}</td><td class="bank-debit">PKR ${bankMoney(bank.supplier_paid)}</td><td class="bank-credit">PKR ${bankMoney(bank.transfer_in)}</td><td class="bank-debit">PKR ${bankMoney(bank.transfer_out)}</td><td><b>PKR ${bankMoney(bank.balance)}</b></td></tr>`).join('')
      : '<tr><td colspan="10">No bank account added yet.</td></tr>';
  }
  async function load() {
    const response = await fetch('/api/bank-balances', { cache: 'no-store' });
    const data = await response.json();
    bankItems = data.items || [];
    renderBankBalances();
  }
  document.querySelectorAll('[data-balance-sort]').forEach((button) => {
    button.addEventListener('click', () => {
      const key = button.dataset.balanceSort;
      if (balanceSortKey === key) balanceSortDirection *= -1;
      else { balanceSortKey = key; balanceSortDirection = 1; }
      document.querySelectorAll('[data-balance-sort]').forEach((head) => {
        head.textContent = `${head.textContent.replace(/ [↑↓↕]$/, '')} ${head.dataset.balanceSort === balanceSortKey ? (balanceSortDirection === 1 ? '↑' : '↓') : '↕'}`;
      });
      renderBankBalances();
    });
  });
  document.querySelector('#refreshBankBalances').addEventListener('click', load);
  await load();
}

async function showBankTransfers() {
  showModule(`
    <div class="module-card bank-module-card">
      <div class="module-card-head"><div><h2>Bank Balance Transfer</h2><p>Move available balance from one bank account to another.</p></div></div>
      <form id="bankTransferForm" class="bank-transfer-form">
        <label>From Bank<select name="fromBankId" id="transferFromBank" required></select></label>
        <label>To Bank<select name="toBankId" id="transferToBank" required></select></label>
        <label>Date<input name="transferDate" id="transferDate" type="date" required></label>
        <label>Amount (PKR)<input name="amount" type="number" min="0.01" step="0.01" required></label>
        <label class="bank-transfer-note">Note<input name="note" placeholder="Optional"></label>
        <button>Transfer Balance</button>
        <p id="bankTransferMessage" class="form-error"></p>
      </form>
      <div class="data-table"><table><thead><tr><th><button type="button" class="table-sort-btn" data-transfer-sort="transfer_no">Transfer No. ↕</button></th><th><button type="button" class="table-sort-btn" data-transfer-sort="transfer_date">Date ↕</button></th><th><button type="button" class="table-sort-btn" data-transfer-sort="from_bank_name">From Bank ↕</button></th><th><button type="button" class="table-sort-btn" data-transfer-sort="to_bank_name">To Bank ↕</button></th><th><button type="button" class="table-sort-btn" data-transfer-sort="amount">Amount ↕</button></th><th><button type="button" class="table-sort-btn" data-transfer-sort="note">Note ↕</button></th></tr></thead><tbody id="bankTransferRows"><tr><td colspan="6">Loading…</td></tr></tbody></table></div>
    </div>
  `);
  const form = document.querySelector('#bankTransferForm');
  const from = document.querySelector('#transferFromBank');
  const to = document.querySelector('#transferToBank');
  const rows = document.querySelector('#bankTransferRows');
  const message = document.querySelector('#bankTransferMessage');
  let transferItems = [];
  let transferSortKey = 'transfer_date';
  let transferSortDirection = -1;
  function renderTransfers() {
    const sorted = [...transferItems].sort((a, b) => {
      const av = a[transferSortKey] ?? '';
      const bv = b[transferSortKey] ?? '';
      if (transferSortKey === 'amount') return (Number(av) - Number(bv)) * transferSortDirection;
      return String(av).localeCompare(String(bv), undefined, { numeric: true, sensitivity: 'base' }) * transferSortDirection;
    });
    document.querySelectorAll('[data-transfer-sort]').forEach((button) => {
      const key = button.dataset.transferSort;
      const label = button.textContent.replace(/ [↑↓↕]$/, '');
      button.textContent = `${label} ${key === transferSortKey ? (transferSortDirection === 1 ? '↑' : '↓') : '↕'}`;
    });
    rows.innerHTML = sorted.length
      ? sorted.map((transfer) => `<tr><td>${escapeHtml(transfer.transfer_no)}</td><td>${escapeHtml(transfer.transfer_date)}</td><td>${escapeHtml(transfer.from_bank_name)}</td><td>${escapeHtml(transfer.to_bank_name)}</td><td><b>PKR ${bankMoney(transfer.amount)}</b></td><td>${escapeHtml(transfer.note || '—')}</td></tr>`).join('')
      : '<tr><td colspan="6">No bank balance transfer yet.</td></tr>';
  }
  document.querySelectorAll('[data-transfer-sort]').forEach((button) => {
    button.addEventListener('click', () => {
      const key = button.dataset.transferSort;
      if (transferSortKey === key) transferSortDirection *= -1;
      else { transferSortKey = key; transferSortDirection = 1; }
      renderTransfers();
    });
  });
  document.querySelector('#transferDate').value = new Date().toISOString().slice(0, 10);
  async function load() {
    const [bankData, transferResponse] = await Promise.all([fetchBankData(), fetch('/api/bank-transfers', { cache: 'no-store' })]);
    const balanceById = new Map(bankData.balances.map((bank) => [Number(bank.id), bank]));
    const oldFrom = from.value;
    const oldTo = to.value;
    const options = `<option value="">Select bank account</option>${bankData.banks.map((bank) => {
      const balance = balanceById.get(Number(bank.id));
      return `<option value="${bank.id}">${escapeHtml(bank.name)} — PKR ${bankMoney(balance?.balance)}</option>`;
    }).join('')}`;
    from.innerHTML = options;
    to.innerHTML = options;
    from.value = oldFrom;
    to.value = oldTo;
    transferItems = transferResponse.ok ? (await transferResponse.json()).items || [] : [];
    renderTransfers();
  }
  await load();
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const response = await fetch('/api/bank-transfers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(new FormData(form)))
    });
    const data = await response.json();
    message.textContent = data.message || (response.ok ? 'Bank balance transferred.' : 'Bank balance could not be transferred.');
    if (response.ok) {
      form.reset();
      document.querySelector('#transferDate').value = new Date().toISOString().slice(0, 10);
      await load();
    }
  });
}

async function showSaleV4() {
  showModule(`
    <div class="module-card sale-card">
      <div class="sale-toolbar">
        <div class="sale-title"><b id="saleDocumentTitle">Sale Invoice</b><small id="saleInvoiceState">New sale</small></div>
        <span class="sale-toolbar-actions">
          <button type="button" data-sale-tool="hold">Hold Invoices</button>
          <button type="button" data-sale-tool="recent">Recent Invoices</button>
          <button type="button" data-sale-tool="quotation">Quotation</button>
          <button type="button" data-sale-tool="quotation-history">Quotation History</button>
          <button type="button" data-sale-tool="search">Search</button>
        </span>
      </div>
      <div id="saleToolPanel" class="sale-tool-panel hidden"></div>
      <div class="sale-head">
        <label class="ajax-field sale-product-field">Product Search
          <input id="saleProductSearch" autocomplete="off" placeholder="Type product name">
          <div id="saleProductResults" class="ajax-results"></div>
        </label>
        <label class="ajax-field sale-customer-field">Customer
          <input id="saleCustomerSearch" autocomplete="off" placeholder="Search customer or select Walk-in Customer">
          <div id="saleCustomerResults" class="ajax-results"></div>
          <input id="saleCustomer" type="hidden">
        </label>
        <label>Quantity<input id="saleQty" type="number" min="1" step="1" value="1"></label>
        <label>Sale Rate<input id="saleRate" type="number" min="0.01" step="0.01"></label>
        <button type="button" id="addSaleLine">Add Product</button>
      </div>
      <p id="saleMessage" class="form-error"></p>
      <div class="data-table sale-items-table">
        <table>
          <thead><tr><th>Sr.</th><th>Product</th><th>In Stock</th><th>Sale Price</th><th>Quantity</th><th>Total</th><th></th></tr></thead>
          <tbody id="saleRows"></tbody>
        </table>
      </div>
      <div class="sale-payment-strip">
        <section class="sale-totals-grid">
          <div><span>Total Qty.</span><b id="saleQtyTotal">0</b></div>
          <div><span>Sub Total</span><b>PKR <i id="saleSubtotal">0.00</i></b></div>
          <div><span>Discount</span><b>PKR <i id="saleDiscountTotal">0.00</i></b></div>
          <div class="net-total"><span>Net Total</span><b>PKR <i id="saleTotal">0.00</i></b></div>
          <div><span>Received</span><b>PKR <i id="saleReceivedTotal">0.00</i></b></div>
          <div class="balance-total"><span>Balance</span><b>PKR <i id="saleBalance">0.00</i></b></div>
        </section>
        <section class="sale-payment-fields">
          <label>Discount (PKR)<input id="saleDiscount" type="number" min="0" step="0.01" value="0"></label>
          <label>Cash Received (PKR)<input id="saleCashReceived" type="number" min="0" step="0.01" value="0"></label>
          <label>Bank Received (PKR)<input id="saleBankReceived" type="number" min="0" step="0.01" value="0"></label>
          <label>Bank Account<select id="saleBank"></select></label>
        </section>
        <section class="sale-actions">
          <button type="button" id="cashSale" class="cash-sale">Cash Sale</button>
          <button type="button" id="creditSale" class="credit-sale">Credit Sale</button>
          <button type="button" id="saveQuotation" class="save-quotation hidden">Save Quotation</button>
          <button type="button" id="holdSale" class="hold-sale">Hold Invoice</button>
          <button type="button" id="resetSale" class="danger">Reset</button>
        </section>
      </div>
    </div>
  `);

  const root = document.querySelector('#moduleView');
  const saleToolbar = root.querySelector('.sale-toolbar');
  const saleToolPanel = root.querySelector('#saleToolPanel');
  const saleProductSearch = root.querySelector('#saleProductSearch');
  const saleProductResults = root.querySelector('#saleProductResults');
  const saleCustomerSearch = root.querySelector('#saleCustomerSearch');
  const saleCustomerResults = root.querySelector('#saleCustomerResults');
  const saleCustomer = root.querySelector('#saleCustomer');
  const saleQty = root.querySelector('#saleQty');
  const saleRate = root.querySelector('#saleRate');
  const addSaleLine = root.querySelector('#addSaleLine');
  const saleRows = root.querySelector('#saleRows');
  const saleMessage = root.querySelector('#saleMessage');
  const saleDiscount = root.querySelector('#saleDiscount');
  const saleCashReceived = root.querySelector('#saleCashReceived');
  const saleBankReceived = root.querySelector('#saleBankReceived');
  const saleBank = root.querySelector('#saleBank');
  const cashSaleButton = root.querySelector('#cashSale');
  const creditSaleButton = root.querySelector('#creditSale');
  const saveQuotationButton = root.querySelector('#saveQuotation');
  const holdSaleButton = root.querySelector('#holdSale');
  const resetSaleButton = root.querySelector('#resetSale');
  const saleDocumentTitle = root.querySelector('#saleDocumentTitle');
  const saleInvoiceState = root.querySelector('#saleInvoiceState');
  const saleCard = root.querySelector('.sale-card');

  const dataResponse = await fetch('/api/sale-form-data', { cache: 'no-store' });
  if (!dataResponse.ok) {
    saleMessage.textContent = 'Sale form could not be loaded.';
    return;
  }
  const formData = await dataResponse.json();
  let banks = formData.banks || [];
  let chosen = null;
  let lines = [];
  let holdId = null;
  let holdNo = '';
  let quotationId = null;
  let quotationNo = '';
  let quotationMode = false;
  const canEditSales = String(formData.user?.role || '').trim().toLowerCase() === 'admin';
  let editingSaleId = null;
  let editingInvoiceNo = '';
  const saleDraftKey = 'de-mobiles-sale-invoice-draft-v7';
  let draftTimer = null;

  const todayDate = () => new Date().toISOString().slice(0, 10);
  const money = (value) => Number(value || 0).toFixed(2);
  const inputAmount = (input) => {
    const value = Number(input.value);
    return Number.isFinite(value) ? value : 0;
  };

  function setSelectedCustomer(customerId = '', displayName = '') {
    const id = customerId ? String(customerId) : '';
    const cachedCustomer = (formData.customers || []).find((customer) => String(customer.id) === id);
    saleCustomer.value = id;
    saleCustomerSearch.value = id ? (displayName || cachedCustomer?.name || '') : '';
    saleCustomerResults.innerHTML = '';
    scheduleSaleDraft();
  }

  function setBankOptions(selected = '') {
    const emptyLabel = banks.length ? 'Select bank account' : 'Add a bank from Settings first';
    saleBank.innerHTML = `<option value="">${emptyLabel}</option>${banks.map((bank) => `<option value="${bank.id}">${escapeHtml(bank.name)}${bank.account_number ? ` — ${escapeHtml(bank.account_number)}` : ''}</option>`).join('')}`;
    saleBank.value = String(selected || '');
  }

  async function reloadBanks(selected = saleBank.value) {
    const response = await fetch('/api/banks', { cache: 'no-store' });
    if (!response.ok) return;
    banks = (await response.json()).items || [];
    setBankOptions(selected);
  }

  function totals() {
    const gross = lines.reduce((sum, line) => sum + line.quantity * line.saleRate, 0);
    const discount = inputAmount(saleDiscount);
    const net = gross - discount;
    const cash = inputAmount(saleCashReceived);
    const bank = inputAmount(saleBankReceived);
    const received = cash + bank;
    return { gross, discount, net, cash, bank, received, balance: net - received };
  }

  function isWalkInSelected() {
    const customer = (formData.customers || []).find((item) => String(item.id) === String(saleCustomer.value));
    const name = customer?.name || saleCustomerSearch.value || '';
    return String(name).trim().toLowerCase().replace(/-/g, ' ').replace(/\s+/g, ' ') === 'walk in customer';
  }

  function render() {
    const summary = totals();
    saleRows.innerHTML = lines.length
      ? lines.map((line, index) => `<tr>
          <td>${index + 1}</td>
          <td>${escapeHtml(line.name)}</td>
          <td>${Number.isFinite(Number(line.stock)) ? line.stock : '—'}</td>
          <td><input class="sale-edit" data-i="${index}" data-f="saleRate" type="number" min="0.01" step="0.01" value="${line.saleRate}"></td>
          <td><input class="sale-edit" data-i="${index}" data-f="quantity" type="number" min="1" step="1" value="${line.quantity}"></td>
          <td>${money(line.quantity * line.saleRate)}</td>
          <td><button type="button" class="table-action delete-category" data-remove="${index}">Remove</button></td>
        </tr>`).join('')
      : '<tr><td colspan="7">Search an in-stock product to begin sale.</td></tr>';
    root.querySelector('#saleQtyTotal').textContent = lines.reduce((sum, line) => sum + line.quantity, 0);
    root.querySelector('#saleSubtotal').textContent = money(summary.gross);
    root.querySelector('#saleDiscountTotal').textContent = money(summary.discount);
    root.querySelector('#saleTotal').textContent = money(summary.net);
    root.querySelector('#saleReceivedTotal').textContent = money(summary.received);
    root.querySelector('#saleBalance').textContent = money(summary.balance);
    saleDocumentTitle.textContent = quotationMode ? 'Quotation' : 'Sale Invoice';
    saleInvoiceState.textContent = editingInvoiceNo
      ? `Editing ${editingInvoiceNo}`
      : (holdNo
        ? `Editing ${holdNo}`
        : (quotationMode
          ? (quotationNo ? `Editing quotation ${quotationNo}` : 'New quotation')
          : (quotationNo ? `Move quotation ${quotationNo} to invoice` : 'New sale')));
    const walkIn = isWalkInSelected();
    cashSaleButton.textContent = editingSaleId ? 'Update Cash Sale' : 'Cash Sale';
    creditSaleButton.textContent = editingSaleId ? 'Update Credit Sale' : 'Credit Sale';
    cashSaleButton.classList.toggle('hidden', quotationMode);
    creditSaleButton.classList.toggle('hidden', quotationMode);
    creditSaleButton.disabled = Boolean(quotationMode || walkIn);
    creditSaleButton.title = walkIn ? 'Walk-in Customer can only use Cash Sale.' : '';
    saveQuotationButton.classList.toggle('hidden', !quotationMode);
    saveQuotationButton.textContent = quotationId ? 'Update Quotation' : 'Save Quotation';
    holdSaleButton.classList.toggle('hidden', quotationMode);
    resetSaleButton.classList.toggle('hidden', quotationMode);
    holdSaleButton.disabled = Boolean(editingSaleId || quotationMode || quotationId);
    saleCard.classList.toggle('quotation-mode', quotationMode);
  }

  function currentPayload() {
    return {
      customerId: saleCustomer.value || null,
      invoiceDate: todayDate(),
      discountAmount: saleDiscount.value,
      cashReceived: saleCashReceived.value,
      bankReceived: saleBankReceived.value,
      bankId: saleBank.value || null,
      lines: lines.map((line) => ({ productId: line.productId, quantity: line.quantity, saleRate: line.saleRate }))
    };
  }

  function clearSaleDraft() {
    try { window.localStorage.removeItem(saleDraftKey); } catch {}
  }

  function persistSaleDraft() {
    if (quotationMode || editingSaleId || holdId || !lines.length) {
      if (!lines.length) clearSaleDraft();
      return;
    }
    try {
      window.localStorage.setItem(saleDraftKey, JSON.stringify({
        savedAt: Date.now(),
        customerId: saleCustomer.value || '',
        customerName: saleCustomerSearch.value || '',
        discountAmount: saleDiscount.value,
        cashReceived: saleCashReceived.value,
        bankReceived: saleBankReceived.value,
        bankId: saleBank.value || '',
        lines: lines.map((line) => ({ productId: line.productId, name: line.name, stock: line.stock, quantity: line.quantity, saleRate: line.saleRate }))
      }));
    } catch {}
  }

  function scheduleSaleDraft() {
    window.clearTimeout(draftTimer);
    draftTimer = window.setTimeout(persistSaleDraft, 220);
  }

  function restoreSaleDraft() {
    try {
      const draft = JSON.parse(window.localStorage.getItem(saleDraftKey) || 'null');
      if (!draft || Date.now() - Number(draft.savedAt || 0) > 7 * 24 * 60 * 60 * 1000 || !Array.isArray(draft.lines) || !draft.lines.length) return;
      const restoredLines = draft.lines.map((line) => ({
        productId: Number(line.productId), name: String(line.name || 'Product'), stock: Number(line.stock), quantity: Number(line.quantity), saleRate: Number(line.saleRate)
      })).filter((line) => Number.isInteger(line.productId) && Number.isInteger(line.quantity) && line.quantity > 0 && Number.isFinite(line.saleRate) && line.saleRate > 0);
      if (!restoredLines.length) return;
      lines = restoredLines;
      setSelectedCustomer(draft.customerId, draft.customerName);
      saleDiscount.value = Number.isFinite(Number(draft.discountAmount)) ? draft.discountAmount : 0;
      saleCashReceived.value = Number.isFinite(Number(draft.cashReceived)) ? draft.cashReceived : 0;
      saleBankReceived.value = Number.isFinite(Number(draft.bankReceived)) ? draft.bankReceived : 0;
      saleBank.value = String(draft.bankId || '');
      saleMessage.textContent = 'Auto-saved sale invoice restored.';
    } catch {}
  }

  function validationMessage() {
    const summary = totals();
    if (!lines.length) return 'Add at least one in-stock product.';
    if (!saleCustomer.value) {
      saleCustomerSearch.focus();
      return 'Search and select a customer. Choose Walk-in Customer for a counter sale.';
    }
    if (summary.discount < 0 || summary.discount > summary.gross) return 'Discount must be between zero and the sub total.';
    if (summary.cash < 0 || summary.bank < 0) return 'Received amounts cannot be negative.';
    if (summary.received > summary.net + 0.000001) return 'Cash and bank received cannot be greater than the net total.';
    if (summary.bank > 0 && !saleBank.value) return 'Select the bank where the bank payment was received.';
    return '';
  }

  function startNewSale(message = '') {
    clearSaleDraft();
    chosen = null;
    lines = [];
    holdId = null;
    holdNo = '';
    quotationId = null;
    quotationNo = '';
    quotationMode = false;
    editingSaleId = null;
    editingInvoiceNo = '';
    saleProductSearch.value = '';
    saleProductResults.innerHTML = '';
    setSelectedCustomer();
    saleQty.value = 1;
    saleRate.value = '';
    saleDiscount.value = 0;
    saleCashReceived.value = 0;
    saleBankReceived.value = 0;
    saleBank.value = '';
    saleMessage.textContent = message;
    render();
  }

  function showPanel(html, { hideSaleForm = false } = {}) {
    saleCard.classList.toggle('quotation-history-active', hideSaleForm);
    saleToolPanel.classList.remove('hidden');
    saleToolPanel.innerHTML = html;
  }

  function closePanel() {
    saleCard.classList.remove('quotation-history-active');
    saleToolPanel.classList.add('hidden');
    saleToolPanel.innerHTML = '';
    saleToolPanel.onclick = null;
  }

  async function beginSaleEdit(id) {
    if (!canEditSales) {
      saleMessage.textContent = 'Only an Admin can edit a saved sale invoice.';
      return;
    }
    const response = await fetch(`/api/sales/${id}`, { cache: 'no-store' });
    const data = await response.json();
    if (!response.ok) {
      saleMessage.textContent = data.message || 'Sale invoice could not be loaded.';
      return;
    }
    if (data.lines.some((line) => Number(line.returned_quantity || 0) > 0)) {
      saleMessage.textContent = 'A sale with a return cannot be edited. Create a correction sale instead.';
      return;
    }
    if (lines.length && !window.confirm('Replace the current sale form with this saved invoice?')) return;
    clearSaleDraft();
    editingSaleId = Number(data.invoice.id);
    editingInvoiceNo = data.invoice.invoice_no;
    holdId = null;
    holdNo = '';
    quotationId = null;
    quotationNo = '';
    quotationMode = false;
    chosen = null;
    lines = data.lines.map((line) => ({
      productId: line.productId,
      name: line.name || 'Deleted product',
      stock: Number(line.stock || 0) + Number(line.quantity || 0),
      quantity: Number(line.quantity),
      saleRate: Number(line.saleRate)
    }));
    saleProductSearch.value = '';
    saleProductResults.innerHTML = '';
    setSelectedCustomer(data.invoice.customer_id, data.invoice.customer_name);
    saleDiscount.value = Number(data.invoice.discount_amount || 0);
    saleCashReceived.value = Number(data.invoice.cash_received || 0);
    saleBankReceived.value = Number(data.invoice.bank_received || 0);
    saleBank.value = String(data.invoice.bank_id || '');
    closePanel();
    saleMessage.textContent = `${editingInvoiceNo} loaded. Update Sale will safely reconcile stock.`;
    render();
  }

  async function deleteSaleInvoice(id) {
    if (!canEditSales) {
      saleMessage.textContent = 'Only an Admin can delete a saved sale invoice.';
      return false;
    }
    if (!window.confirm('Delete this sale invoice? Its stock will be restored. Invoices with sale returns cannot be deleted.')) return false;
    const response = await fetch(`/api/sales/${id}`, { method: 'DELETE' });
    const data = await response.json();
    if (!response.ok) {
      saleMessage.textContent = data.message || 'Sale invoice could not be deleted.';
      return false;
    }
    if (editingSaleId === Number(id)) startNewSale(data.message);
    else saleMessage.textContent = data.message;
    return true;
  }

  async function showInvoiceDetails(id) {
    const response = await fetch(`/api/sales/${id}`, { cache: 'no-store' });
    const data = await response.json();
    if (!response.ok) {
      showPanel(`<p class="form-error">${escapeHtml(data.message || 'Sale invoice could not be loaded.')}</p>`);
      return;
    }
    const { invoice, payments } = data;
    const grossAmount = Number(invoice.gross_amount || invoice.total_amount);
    const paymentRows = payments.length
      ? payments.map((payment) => `<tr><td>${escapeHtml(payment.payment_type)}</td><td>${escapeHtml(payment.bank_name || '—')}</td><td>PKR ${money(payment.amount)}</td><td>${escapeHtml(payment.payment_date)}</td></tr>`).join('')
      : '<tr><td colspan="4">No payment received on this invoice.</td></tr>';
    const hasReturns = data.lines.some((line) => Number(line.returned_quantity || 0) > 0);
    const editAction = canEditSales
      ? `<button type="button" data-panel-action="edit" data-sale-id="${invoice.id}" ${hasReturns ? 'disabled title="A returned sale cannot be edited"' : ''}>Edit</button>`
      : '';
    const deleteAction = canEditSales
      ? `<button type="button" class="delete-category" data-panel-action="delete" data-sale-id="${invoice.id}" ${hasReturns ? 'disabled title="A returned sale cannot be deleted"' : ''}>Delete</button>`
      : '';
    showPanel(`
      <div class="sale-panel-heading"><div><b>${escapeHtml(invoice.invoice_no)}</b><small>${escapeHtml(invoice.customer_name)} · ${escapeHtml(invoice.invoice_date)}</small></div><div class="sale-panel-actions"><a class="sale-link-action preview-link" href="/api/sales/${invoice.id}/preview" target="_blank" rel="noopener">Preview</a><a class="sale-link-action" href="/api/sales/${invoice.id}/excel" target="_blank" rel="noopener">Excel</a>${editAction}${deleteAction}<button type="button" data-panel-action="recent">Back to Recent</button><button type="button" data-panel-action="return" data-sale-id="${invoice.id}">Sale Return</button></div></div>
      <div class="sale-detail-summary">
        <span>Sub Total <b>PKR ${money(grossAmount)}</b></span>
        <span>Discount <b>PKR ${money(invoice.discount_amount)}</b></span>
        <span>Net Total <b>PKR ${money(invoice.total_amount)}</b></span>
        <span>Balance <b>PKR ${money(invoice.balance_amount)}</b></span>
      </div>
      <div class="data-table"><table><thead><tr><th>Product</th><th>Sold</th><th>Returned</th><th>Rate</th><th>Total</th></tr></thead><tbody>
        ${data.lines.map((line) => `<tr><td>${escapeHtml(line.name || 'Deleted product')}</td><td>${line.quantity}</td><td>${line.returned_quantity}</td><td>${money(line.saleRate)}</td><td>${money(line.lineTotal)}</td></tr>`).join('')}
      </tbody></table></div>
      <div class="data-table sale-payment-history"><table><thead><tr><th>Payment</th><th>Bank</th><th>Amount</th><th>Date</th></tr></thead><tbody>${paymentRows}</tbody></table></div>
    `);
    saleToolPanel.onclick = async (event) => {
      const button = event.target.closest('button[data-panel-action]');
      if (!button) return;
      if (button.dataset.panelAction === 'recent') showRecentInvoices();
      if (button.dataset.panelAction === 'return') showSaleReturnInvoice(Number(button.dataset.saleId));
      if (button.dataset.panelAction === 'edit') beginSaleEdit(Number(button.dataset.saleId));
      if (button.dataset.panelAction === 'delete' && !button.disabled && await deleteSaleInvoice(Number(button.dataset.saleId))) showRecentInvoices();
    };
  }

  async function showRecentInvoices() {
    const response = await fetch('/api/sales', { cache: 'no-store' });
    const data = await response.json();
    const items = data.items || [];
    showPanel(items.length
      ? `<div class="sale-panel-heading"><div><b>Recent Invoices</b><small>Latest saved sale invoices</small></div></div>
        <div class="data-table"><table><thead><tr><th>Invoice</th><th>Date</th><th>Customer</th><th>Discount</th><th>Net Total</th><th>Balance</th><th></th></tr></thead><tbody>
          ${items.map((item) => {
            const editAction = canEditSales
              ? `<button type="button" class="table-action" data-edit-sale="${item.id}" ${Number(item.has_returns) ? 'disabled title="A returned sale cannot be edited"' : ''}>Edit</button>`
              : '';
            const deleteAction = canEditSales
              ? `<button type="button" class="table-action delete-category" data-delete-sale="${item.id}" ${Number(item.has_returns) ? 'disabled title="A returned sale cannot be deleted"' : ''}>Delete</button>`
              : '';
            return `<tr><td>${escapeHtml(item.invoice_no)}</td><td>${escapeHtml(item.invoice_date)}</td><td>${escapeHtml(item.customer_name)}</td><td>${money(item.discount_amount)}</td><td>${money(item.total_amount)}</td><td>${money(item.balance_amount)}</td><td><div class="sale-invoice-actions"><a class="sale-link-action preview-link" href="/api/sales/${item.id}/preview" target="_blank" rel="noopener">Preview</a><a class="sale-link-action" href="/api/sales/${item.id}/excel" target="_blank" rel="noopener">Excel</a><button type="button" class="table-action" data-view-sale="${item.id}">View</button>${editAction}${deleteAction}</div></td></tr>`;
          }).join('')}
        </tbody></table></div>`
      : '<p class="sale-panel-empty">No recent sale invoice found.</p>', { hideSaleForm: true });
    saleToolPanel.onclick = async (event) => {
      const view = event.target.closest('[data-view-sale]');
      const edit = event.target.closest('[data-edit-sale]');
      const remove = event.target.closest('[data-delete-sale]');
      if (view) showInvoiceDetails(Number(view.dataset.viewSale));
      if (edit && !edit.disabled) beginSaleEdit(Number(edit.dataset.editSale));
      if (remove && !remove.disabled && await deleteSaleInvoice(Number(remove.dataset.deleteSale))) showRecentInvoices();
    };
  }

  function attachInvoiceSearch(input, results, onPick) {
    let timer;
    input.addEventListener('input', () => {
      clearTimeout(timer);
      const query = input.value.trim();
      if (!query) {
        results.innerHTML = '';
        return;
      }
      timer = setTimeout(async () => {
        const response = await fetch(`/api/sales?q=${encodeURIComponent(query)}`, { cache: 'no-store' });
        const data = await response.json();
        const items = data.items || [];
        results.innerHTML = items.length
          ? items.map((item) => `<button type="button" class="ajax-result" data-sale-id="${item.id}"><b>${escapeHtml(item.invoice_no)} — ${escapeHtml(item.customer_name)}</b><small>${escapeHtml(item.invoice_date)} | Net: PKR ${money(item.total_amount)} | Balance: PKR ${money(item.balance_amount)}</small></button>`).join('')
          : '<div class="ajax-empty">No matching sale invoice found.</div>';
      }, 180);
    });
    results.addEventListener('click', (event) => {
      const button = event.target.closest('[data-sale-id]');
      if (button) onPick(Number(button.dataset.saleId));
    });
  }

  function showInvoiceSearch() {
    showPanel(`<div class="sale-panel-heading"><div><b>Search Sale Invoice</b><small>Search by sale invoice number or customer name</small></div></div><label class="ajax-field invoice-search-field">Search<input id="saleInvoiceSearch" autocomplete="off" placeholder="Invoice number or customer name"><div id="saleInvoiceResults" class="ajax-results"></div></label>`);
    const input = saleToolPanel.querySelector('#saleInvoiceSearch');
    attachInvoiceSearch(input, saleToolPanel.querySelector('#saleInvoiceResults'), showInvoiceDetails);
    input.focus();
  }

  async function showHeldInvoices() {
    const response = await fetch('/api/sale-holds', { cache: 'no-store' });
    const data = await response.json();
    const items = data.items || [];
    showPanel(items.length
      ? `<div class="sale-panel-heading"><div><b>Hold Invoices</b><small>Held sales do not change stock until saved</small></div></div>
        <div class="data-table"><table><thead><tr><th>Hold No.</th><th>Date</th><th>Customer</th><th>Qty.</th><th>Net Total</th><th>Updated</th><th></th></tr></thead><tbody>
          ${items.map((item) => `<tr><td>${escapeHtml(item.hold_no)}</td><td>${escapeHtml(item.invoice_date)}</td><td>${escapeHtml(item.customer_name)}</td><td>${item.item_quantity}</td><td>${money(item.total_amount)}</td><td>${escapeHtml(item.updated_at)}</td><td><button type="button" class="table-action" data-resume-hold="${item.id}">Resume</button><button type="button" class="table-action delete-category" data-delete-hold="${item.id}">Delete</button></td></tr>`).join('')}
        </tbody></table></div>`
      : '<p class="sale-panel-empty">No held invoice found.</p>');
    saleToolPanel.onclick = async (event) => {
      const resume = event.target.closest('[data-resume-hold]');
      const remove = event.target.closest('[data-delete-hold]');
      if (resume) {
        if (lines.length && !window.confirm('Replace the current sale with this held invoice?')) return;
        clearSaleDraft();
        const holdResponse = await fetch(`/api/sale-holds/${resume.dataset.resumeHold}`, { cache: 'no-store' });
        const holdData = await holdResponse.json();
        if (!holdResponse.ok) {
          saleMessage.textContent = holdData.message || 'Held invoice could not be loaded.';
          return;
        }
        holdId = holdData.hold.id;
        holdNo = holdData.hold.hold_no;
        quotationId = null;
        quotationNo = '';
        quotationMode = false;
        editingSaleId = null;
        editingInvoiceNo = '';
        chosen = null;
        lines = holdData.lines.map((line) => ({ productId: line.productId, name: line.name, stock: line.stock, quantity: Number(line.quantity), saleRate: Number(line.saleRate) }));
        setSelectedCustomer(holdData.hold.customer_id, holdData.hold.customer_name);
        saleDiscount.value = Number(holdData.hold.discount_amount || 0);
        saleCashReceived.value = Number(holdData.hold.cash_received || 0);
        saleBankReceived.value = Number(holdData.hold.bank_received || 0);
        saleBank.value = String(holdData.hold.bank_id || '');
        closePanel();
        saleMessage.textContent = `${holdNo} resumed. Stock will change only when you save the sale.`;
        render();
        return;
      }
      if (remove) {
        if (!window.confirm('Delete this held invoice? Stock has not been changed.')) return;
        const deleteResponse = await fetch(`/api/sale-holds/${remove.dataset.deleteHold}`, { method: 'DELETE' });
        if (!deleteResponse.ok) {
          const error = await deleteResponse.json();
          saleMessage.textContent = error.message || 'Held invoice could not be deleted.';
          return;
        }
        if (holdId === Number(remove.dataset.deleteHold)) startNewSale('Current held invoice was deleted.');
        await showHeldInvoices();
      }
    };
  }

  function quotationValidationMessage() {
    const summary = totals();
    if (!lines.length) return 'Add at least one product before saving a quotation.';
    if (!saleCustomer.value) {
      saleCustomerSearch.focus();
      return 'Search and select a customer. Choose Walk-in Customer for a counter sale.';
    }
    if (summary.discount < 0 || summary.discount > summary.gross) return 'Discount must be between zero and the sub total.';
    return '';
  }

  async function saveQuotation() {
    if (editingSaleId || holdId) {
      saleMessage.textContent = editingSaleId
        ? 'Finish the saved invoice edit before making a quotation.'
        : 'Resume or delete the held invoice before making a quotation.';
      return;
    }
    quotationMode = true;
    const error = quotationValidationMessage();
    if (error) {
      saleMessage.textContent = error;
      return;
    }
    const response = await fetch(quotationId ? `/api/sale-quotations/${quotationId}` : '/api/sale-quotations', {
      method: quotationId ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(currentPayload())
    });
    const data = await response.json();
    if (!response.ok) {
      saleMessage.textContent = data.message || 'Quotation could not be saved.';
      return;
    }
    quotationId = Number(data.item.id);
    quotationNo = data.item.quotationNo;
    saleCashReceived.value = 0;
    saleBankReceived.value = 0;
    saleBank.value = '';
    closePanel();
    saleMessage.textContent = `${data.message} Quotation no. ${quotationNo}.`;
    render();
  }

  function enterQuotationMode() {
    if (editingSaleId || holdId) {
      saleMessage.textContent = editingSaleId
        ? 'Finish the saved invoice edit before creating a quotation.'
        : 'Resume or delete the held invoice before creating a quotation.';
      return;
    }
    clearSaleDraft();
    quotationMode = true;
    saleCashReceived.value = 0;
    saleBankReceived.value = 0;
    saleBank.value = '';
    closePanel();
    saleMessage.textContent = quotationNo
      ? 'Quotation ' + quotationNo + ' is ready to edit. Use Save Quotation below.'
      : 'Quotation mode is active. Only Save Quotation is shown below.';
    render();
  }

  async function loadQuotation(id, moveToInvoice = false) {
    if (lines.length && !window.confirm('Replace the current sale form with this quotation?')) return false;
    clearSaleDraft();
    const quoteResponse = await fetch('/api/sale-quotations/' + id, { cache: 'no-store' });
    const quoteData = await quoteResponse.json();
    if (!quoteResponse.ok) {
      saleMessage.textContent = quoteData.message || 'Quotation could not be loaded.';
      return false;
    }
    quotationId = Number(quoteData.quotation.id);
    quotationNo = quoteData.quotation.quotation_no;
    quotationMode = !moveToInvoice;
    holdId = null;
    holdNo = '';
    editingSaleId = null;
    editingInvoiceNo = '';
    chosen = null;
    lines = quoteData.lines.map((line) => ({
      productId: line.productId,
      name: line.name,
      stock: Number(line.stock),
      quantity: Number(line.quantity),
      saleRate: Number(line.saleRate)
    }));
    setSelectedCustomer(quoteData.quotation.customer_id, quoteData.quotation.customer_name);
    saleDiscount.value = Number(quoteData.quotation.discount_amount || 0);
    saleCashReceived.value = 0;
    saleBankReceived.value = 0;
    saleBank.value = '';
    saleProductSearch.value = '';
    saleProductResults.innerHTML = '';
    closePanel();
    saleMessage.textContent = moveToInvoice
      ? 'Quotation ' + quotationNo + ' is ready to move to invoice. Enter payment and click Cash Sale or Credit Sale.'
      : 'Quotation ' + quotationNo + ' loaded. Use Save Quotation below to update it.';
    render();
    return true;
  }

  async function deleteQuotation(id) {
    if (!window.confirm('Delete this quotation? Stock has not changed.')) return false;
    const response = await fetch('/api/sale-quotations/' + id, { method: 'DELETE' });
    if (!response.ok) {
      const error = await response.json();
      saleMessage.textContent = error.message || 'Quotation could not be deleted.';
      return false;
    }
    if (quotationId === Number(id)) startNewSale('Quotation was deleted.');
    else saleMessage.textContent = 'Quotation deleted.';
    return true;
  }

  async function showQuotationDetails(id) {
    saleCard.classList.add('quotation-history-active');
    const response = await fetch('/api/sale-quotations/' + id, { cache: 'no-store' });
    const data = await response.json();
    if (!response.ok) {
      showPanel(`<p class="form-error">${escapeHtml(data.message || 'Quotation could not be loaded.')}</p>`, { hideSaleForm: true });
      return;
    }
    const quotation = data.quotation;
    showPanel(`
      <div class="sale-panel-heading">
        <div><b>Quotation ${escapeHtml(quotation.quotation_no)}</b><small>${escapeHtml(quotation.customer_name)} · ${escapeHtml(quotation.quotation_date)}</small></div>
        <div class="sale-panel-actions">
          <button type="button" data-quotation-action="history">Back to History</button>
          <button type="button" data-quotation-action="edit" data-quotation-id="${quotation.id}">Edit</button>
          <button type="button" data-quotation-action="move" data-quotation-id="${quotation.id}">Move to Invoice</button>
          <button type="button" class="delete-category" data-quotation-action="delete" data-quotation-id="${quotation.id}">Delete</button>
        </div>
      </div>
      <div class="sale-detail-summary">
        <span>Items <b>${data.lines.reduce((sum, line) => sum + Number(line.quantity || 0), 0)}</b></span>
        <span>Sub Total <b>PKR ${money(quotation.gross_amount)}</b></span>
        <span>Discount <b>PKR ${money(quotation.discount_amount)}</b></span>
        <span>Quotation Total <b>PKR ${money(quotation.total_amount)}</b></span>
      </div>
      <div class="data-table"><table><thead><tr><th>Product</th><th>Available Stock</th><th>Qty.</th><th>Rate</th><th>Total</th></tr></thead><tbody>
        ${data.lines.map((line) => `<tr><td>${escapeHtml(line.name || 'Deleted product')}</td><td>${line.stock}</td><td>${line.quantity}</td><td>${money(line.saleRate)}</td><td>${money(Number(line.quantity) * Number(line.saleRate))}</td></tr>`).join('')}
      </tbody></table></div>
    `, { hideSaleForm: true });
    saleToolPanel.onclick = async (event) => {
      const button = event.target.closest('[data-quotation-action]');
      if (!button) return;
      const action = button.dataset.quotationAction;
      const quotationId = Number(button.dataset.quotationId);
      if (action === 'history') showQuotationHistory();
      if (action === 'edit') await loadQuotation(quotationId, false);
      if (action === 'move') await loadQuotation(quotationId, true);
      if (action === 'delete' && await deleteQuotation(quotationId)) showQuotationHistory();
    };
  }

  async function showQuotationHistory() {
    saleCard.classList.add('quotation-history-active');
    const response = await fetch('/api/sale-quotations', { cache: 'no-store' });
    const data = await response.json();
    if (!response.ok) {
      showPanel(`<p class="form-error">${escapeHtml(data.message || 'Quotation history could not be loaded.')}</p>`, { hideSaleForm: true });
      return;
    }
    const items = data.items || [];
    showPanel(items.length
      ? `<div class="sale-panel-heading"><div><b>Quotation History</b><small>Saved quotations can be edited, moved to invoice or deleted from here.</small></div><div class="sale-panel-actions"><button type="button" data-close-quotation-history>Back to Sale</button></div></div>
        <div class="data-table"><table><thead><tr><th>Quotation</th><th>Date</th><th>Customer</th><th>Qty.</th><th>Discount</th><th>Total</th><th></th></tr></thead><tbody>
          ${items.map((item) => `<tr><td>${escapeHtml(item.quotation_no)}</td><td>${escapeHtml(item.quotation_date)}</td><td>${escapeHtml(item.customer_name)}</td><td>${item.item_quantity}</td><td>${money(item.discount_amount)}</td><td>${money(item.total_amount)}</td><td><div class="sale-invoice-actions"><button type="button" class="table-action" data-view-quotation="${item.id}">View</button><button type="button" class="table-action" data-edit-quotation="${item.id}">Edit</button><button type="button" class="table-action move-quotation" data-move-quotation="${item.id}">Move to Invoice</button><button type="button" class="table-action delete-category" data-delete-quotation="${item.id}">Delete</button></div></td></tr>`).join('')}
        </tbody></table></div>`
      : '<div class="sale-panel-heading"><div><b>Quotation History</b><small>No quotation saved yet.</small></div><div class="sale-panel-actions"><button type="button" data-close-quotation-history>Back to Sale</button></div></div>', { hideSaleForm: true });
    saleToolPanel.onclick = async (event) => {
      const view = event.target.closest('[data-view-quotation]');
      const edit = event.target.closest('[data-edit-quotation]');
      const move = event.target.closest('[data-move-quotation]');
      const remove = event.target.closest('[data-delete-quotation]');
      const close = event.target.closest('[data-close-quotation-history]');
      if (close) { closePanel(); return; }
      if (view) showQuotationDetails(Number(view.dataset.viewQuotation));
      if (edit) await loadQuotation(Number(edit.dataset.editQuotation), false);
      if (move) await loadQuotation(Number(move.dataset.moveQuotation), true);
      if (remove && await deleteQuotation(Number(remove.dataset.deleteQuotation))) showQuotationHistory();
    };
  }
  function showBankSettings() {
    showPanel(`
      <div class="sale-panel-heading"><div><b>Bank Accounts</b><small>Add the banks that receive sale payments</small></div></div>
      <form id="saleBankForm" class="bank-entry-form">
        <label>Bank Name<input name="name" required placeholder="e.g. HBL"></label>
        <label>Account Title<input name="accountTitle" placeholder="Optional"></label>
        <label>Account Number<input name="accountNumber" placeholder="Optional"></label>
        <label>Opening Balance<input name="openingBalance" type="number" min="0" step="0.01" value="0"></label>
        <button id="bankSaveButton">Add Bank</button><button type="button" id="cancelBankEdit" class="hidden">Cancel Edit</button><p id="saleBankMessage" class="form-error"></p>
      </form>
      <div class="data-table"><table><thead><tr><th>Bank</th><th>Account Title</th><th>Account Number</th><th>Opening</th><th></th></tr></thead><tbody>
        ${banks.length ? banks.map((bank) => `<tr><td>${escapeHtml(bank.name)}</td><td>${escapeHtml(bank.account_title || '—')}</td><td>${escapeHtml(bank.account_number || '—')}</td><td>${money(bank.opening_balance)}</td><td><button type="button" class="table-action delete-category" data-delete-bank="${bank.id}">Delete</button></td></tr>`).join('') : '<tr><td colspan="5">No bank added yet.</td></tr>'}
      </tbody></table></div>
    `);
    const form = saleToolPanel.querySelector('#saleBankForm');
    const message = saleToolPanel.querySelector('#saleBankMessage');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const response = await fetch('/api/banks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(form))) });
      const data = await response.json();
      if (!response.ok && response.status !== 409) {
        message.textContent = data.message || 'Bank could not be added.';
        return;
      }
      await reloadBanks(data.item ? String(data.item.id) : saleBank.value);
      showBankSettings();
      const currentMessage = saleToolPanel.querySelector('#saleBankMessage');
      currentMessage.textContent = response.ok ? 'Bank added and selected for sale payment.' : 'This bank already exists and is now available for selection.';
    });
    saleToolPanel.onclick = async (event) => {
      const button = event.target.closest('[data-delete-bank]');
      if (!button) return;
      if (!window.confirm('Delete this unused bank account?')) return;
      const response = await fetch(`/api/banks/${button.dataset.deleteBank}`, { method: 'DELETE' });
      if (!response.ok) {
        const data = await response.json();
        message.textContent = data.message || 'Bank could not be deleted.';
        return;
      }
      await reloadBanks();
      showBankSettings();
    };
  }

  async function saveSale(mode) {
    if (quotationMode) {
      saleMessage.textContent = 'Use Save Quotation while quotation mode is active.';
      return;
    }
    if (mode === 'cash' && isWalkInSelected()) {
      const walkInSummary = totals();
      saleBankReceived.value = 0;
      saleBank.value = '';
      saleCashReceived.value = walkInSummary.net > 0 ? walkInSummary.net.toFixed(2) : 0;
    }
    const error = validationMessage();
    if (error) {
      saleMessage.textContent = error;
      return;
    }
    const walkIn = isWalkInSelected();
    let summary = totals();
    if (mode === 'cash') {
      if (walkIn) {
        saleBankReceived.value = 0;
        saleBank.value = '';
        saleCashReceived.value = summary.net > 0 ? summary.net.toFixed(2) : 0;
      } else if (summary.balance > 0.000001) {
        saleCashReceived.value = (summary.cash + summary.balance).toFixed(2);
      }
      summary = totals();
      if (summary.balance > 0.000001) {
        saleMessage.textContent = 'Cash Sale needs the full net amount received.';
        return;
      }
    } else {
      if (walkIn) {
        saleMessage.textContent = 'Walk-in Customer can only be saved as Cash Sale.';
        return;
      }
      if (summary.balance <= 0.000001) {
        saleMessage.textContent = 'Credit Sale needs a remaining balance. Use Cash Sale for a fully paid invoice.';
        return;
      }
    }
    render();
    cashSaleButton.disabled = true;
    creditSaleButton.disabled = true;
    try {
      const isEditing = Boolean(editingSaleId);
      const payload = { ...currentPayload(), saleMode: mode };
      if (!isEditing) {
        payload.holdId = holdId;
        payload.quotationId = quotationId;
      }
      const response = await fetch(isEditing ? `/api/sales/${editingSaleId}` : '/api/sales', {
        method: isEditing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await response.json();
      if (!response.ok) {
        saleMessage.textContent = data.message || 'Sale could not be saved.';
        return;
      }
      const invoiceNo = data.invoiceNo || editingInvoiceNo;
      startNewSale(`${data.message} Invoice: ${invoiceNo}`);
    } finally {
      cashSaleButton.disabled = false;
      creditSaleButton.disabled = isWalkInSelected();
    }
  }

  async function holdSale() {
    if (editingSaleId || quotationMode || quotationId) {
      saleMessage.textContent = editingSaleId
        ? 'A saved sale is being edited. Update it instead of placing it on hold.'
        : 'A quotation is open. Save it as a sale or update the quotation instead of placing it on hold.';
      return;
    }
    const error = validationMessage();
    if (error) {
      saleMessage.textContent = error;
      return;
    }
    holdSaleButton.disabled = true;
    try {
      const endpoint = holdId ? `/api/sale-holds/${holdId}` : '/api/sale-holds';
      const response = await fetch(endpoint, { method: holdId ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(currentPayload()) });
      const data = await response.json();
      if (!response.ok) {
        saleMessage.textContent = data.message || 'Invoice could not be held.';
        return;
      }
      startNewSale(`${data.message} ${data.item.holdNo} is ready in Hold Invoices.`);
    } finally {
      holdSaleButton.disabled = false;
    }
  }

  setSelectedCustomer();
  setBankOptions();

  attachAjaxCustomerSearch(saleCustomerSearch, saleCustomerResults, (customer) => {
    if (!customer) {
      saleCustomer.value = '';
      scheduleSaleDraft();
      return;
    }
    setSelectedCustomer(customer.id, customer.name);
    saleMessage.textContent = '';
  });

  attachAjaxProductSearch(saleProductSearch, saleProductResults, true, (product) => {
    chosen = product;
    saleProductSearch.value = product.name;
    saleRate.value = product.sale_price || '';
  }, () => focusInvoiceField(saleQty, true));
  saleProductSearch.addEventListener('input', () => { chosen = null; });
  const addSaleProduct = () => {
    const quantity = Number(saleQty.value);
    const rate = Number(saleRate.value);
    if (!chosen || !Number.isInteger(quantity) || quantity < 1 || !Number.isFinite(rate) || rate <= 0) {
      saleMessage.textContent = 'Search an in-stock product, then enter quantity and rate above zero.';
      return false;
    }
    const existing = lines.find((line) => line.productId === chosen.id);
    const requestedQuantity = (existing ? existing.quantity : 0) + quantity;
    const availableQuantity = Number(chosen.quantity) + (editingSaleId && existing ? Number(existing.quantity) : 0);
    if (requestedQuantity > availableQuantity) {
      saleMessage.textContent = `Only ${availableQuantity} item(s) are available for ${chosen.name}.`;
      return false;
    }
    if (existing) {
      existing.quantity = requestedQuantity;
      existing.saleRate = rate;
      existing.stock = availableQuantity;
    } else {
      lines.push({ productId: chosen.id, name: chosen.name, stock: availableQuantity, quantity, saleRate: rate });
    }
    chosen = null;
    saleProductSearch.value = '';
    saleProductResults.innerHTML = '';
    saleQty.value = 1;
    saleRate.value = '';
    saleMessage.textContent = '';
    render();
    scheduleSaleDraft();
    focusInvoiceField(saleProductSearch);
    return true;
  };
  addSaleLine.addEventListener('click', addSaleProduct);
  moveInvoiceFieldOnEnter(saleQty, saleRate, true);
  moveInvoiceFieldOnEnter(saleRate, addSaleLine);
  saleRows.addEventListener('change', (event) => {
    const input = event.target.closest('.sale-edit');
    if (!input) return;
    const line = lines[Number(input.dataset.i)];
    const value = Number(input.value);
    if (!line || !Number.isFinite(value) || value <= 0 || (input.dataset.f === 'quantity' && !Number.isInteger(value))) {
      saleMessage.textContent = 'Enter a valid quantity and rate.';
      render();
      return;
    }
    if (input.dataset.f === 'quantity' && Number.isFinite(Number(line.stock)) && value > Number(line.stock)) {
      saleMessage.textContent = `Only ${line.stock} item(s) are available for ${line.name}.`;
      render();
      return;
    }
    line[input.dataset.f] = value;
    saleMessage.textContent = '';
    render();
    scheduleSaleDraft();
  });
  saleRows.addEventListener('click', (event) => {
    const button = event.target.closest('[data-remove]');
    if (!button) return;
    lines.splice(Number(button.dataset.remove), 1);
    render();
    scheduleSaleDraft();
  });
  [saleDiscount, saleCashReceived, saleBankReceived].forEach((input) => input.addEventListener('input', () => { render(); scheduleSaleDraft(); }));
  saleBank.addEventListener('change', scheduleSaleDraft);
  cashSaleButton.addEventListener('click', () => saveSale('cash'));
  creditSaleButton.addEventListener('click', () => saveSale('credit'));
  saveQuotationButton.addEventListener('click', saveQuotation);
  holdSaleButton.addEventListener('click', holdSale);
  resetSaleButton.addEventListener('click', () => {
    if (lines.length && !window.confirm('Reset this sale invoice?')) return;
    startNewSale();
  });
  saleToolbar.addEventListener('click', (event) => {
    const button = event.target.closest('[data-sale-tool]');
    if (!button) return;
    if (button.dataset.saleTool === 'hold') showHeldInvoices();
    if (button.dataset.saleTool === 'recent') showRecentInvoices();
    if (button.dataset.saleTool === 'quotation') enterQuotationMode();
    if (button.dataset.saleTool === 'quotation-history') showQuotationHistory();
    if (button.dataset.saleTool === 'search') showInvoiceSearch();
  });
  restoreSaleDraft();
  window.addEventListener('pagehide', persistSaleDraft, { once: true });
  window.addEventListener('hashchange', persistSaleDraft, { once: true });
  render();
}

// Sale Return is a dedicated sidebar module, independent from the Sale Invoice form.
function showSaleReturnModule() {
  showModule(`<div class="module-card sale-return-module"><div class="module-card-head"><div><h2>Sale Return</h2><p>Find the original sale, select returned products and save the return. Stock is restored only after saving.</p></div><button type="button" id="refreshSaleReturns">Refresh History</button></div><label class="ajax-field invoice-search-field">Search Original Sale<input id="saleReturnSearch" autocomplete="off" placeholder="Invoice number or customer name"><div id="saleReturnResults" class="ajax-results"></div></label><div id="saleReturnWorkspace"></div><section class="sale-return-history"><h3>Recent Sale Returns</h3><div id="saleReturnHistory"><p class="empty-cell">Loading return history…</p></div></section></div>`);
  const root = document.querySelector('#moduleView');
  const input = root.querySelector('#saleReturnSearch');
  attachInvoiceSearch(input, root.querySelector('#saleReturnResults'), showSaleReturnInvoice);
  root.querySelector('#refreshSaleReturns').addEventListener('click', refreshSaleReturnHistory);
  refreshSaleReturnHistory();
  input.focus();
}


async function refreshSaleReturnHistory() {
  const root = document.querySelector('#moduleView');
  const target = root?.querySelector('#saleReturnHistory');
  if (!target) return;
  try {
    const response = await fetch('/api/sale-returns', { cache: 'no-store' });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Could not load sale returns.');
    const items = data.items || [];
    target.innerHTML = items.length ? `<div class="data-table"><table><thead><tr><th>Return No.</th><th>Original Invoice</th><th>Date</th><th>Total</th><th>Action</th></tr></thead><tbody>${items.map((item) => `<tr><td>${escapeHtml(item.return_no)}</td><td>${escapeHtml(item.invoice_no)}</td><td>${escapeHtml(item.return_date)}</td><td>${money(item.total_amount)}</td><td><button type="button" class="table-action" data-view-return="${item.id}">View</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="empty-cell">No sale returns found.</p>';
    target.onclick = async (event) => {
      const button = event.target.closest('[data-view-return]');
      if (!button) return;
      const detailResponse = await fetch(`/api/sale-returns/${Number(button.dataset.viewReturn)}`, { cache: 'no-store' });
      const detail = await detailResponse.json();
      if (!detailResponse.ok) { target.insertAdjacentHTML('afterbegin', `<p class="form-error">${escapeHtml(detail.message || 'Return details unavailable.')}</p>`); return; }
      const rows = (detail.lines || []).map((line) => `<tr><td>${escapeHtml(line.product_name)}</td><td>${line.quantity}</td><td>${money(line.sale_rate)}</td><td>${money(line.line_total)}</td></tr>`).join('');
      root.querySelector('#saleReturnWorkspace').innerHTML = `<div class="sale-panel-heading"><div><b>${escapeHtml(detail.return_no)}</b><small>Original invoice ${escapeHtml(detail.invoice_no)} · ${escapeHtml(detail.return_date)}</small></div><button type="button" data-close-return-detail>Close Details</button></div><div class="data-table"><table><thead><tr><th>Product</th><th>Qty.</th><th>Sale Rate</th><th>Total</th></tr></thead><tbody>${rows}<tr><th colspan="3">Return Total</th><th>${money(detail.total_amount)}</th></tr></tbody></table></div>`;
      root.querySelector('[data-close-return-detail]').addEventListener('click', () => { root.querySelector('#saleReturnWorkspace').innerHTML = ''; });
    };
  } catch (error) { target.innerHTML = `<p class="form-error">${escapeHtml(error.message || 'Could not load sale return history.')}</p>`; }
}

async function showSaleReturnInvoice(id) {
  const root = document.querySelector('#moduleView');
  const response = await fetch(`/api/sales/${id}`, { cache: 'no-store' });
  const data = await response.json();
  const workspace = root.querySelector('#saleReturnWorkspace');
  if (!response.ok) {
    workspace.innerHTML = `<p class="form-error">${escapeHtml(data.message || 'Sale invoice could not be loaded.')}</p>`;
    return;
  }

  const originalLines = (data.lines || []).map((line) => ({
    id: Number(line.id), name: String(line.name || 'Deleted product'),
    sold: Number(line.quantity || 0), returned: Number(line.returned_quantity || 0),
    available: Math.max(0, Number(line.quantity || 0) - Number(line.returned_quantity || 0)),
    rate: Number(line.saleRate || 0), stock: Number(line.stock ?? 0)
  })).filter((line) => line.id > 0);
  let selectedProduct = null;
  let returnLines = [];
  const today = new Date();
  const localToday = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;

  workspace.innerHTML = `
    <section class="sale-card sale-return-card">
      <div class="sale-toolbar"><div class="sale-title"><b>Sale Return</b><small>Original Invoice: ${escapeHtml(data.invoice.invoice_no)}</small></div><button type="button" data-back-return>Back to Invoice Search</button></div>
      <div class="sale-head sale-return-head">
        <label class="ajax-field sale-product-field">Product Search<input id="returnProductSearch" autocomplete="off" placeholder="Type product name" ${originalLines.every(x=>!x.available)?'disabled':''}><div id="returnProductResults" class="ajax-results"></div></label>
        <label>Customer<input value="${escapeHtml(data.invoice.customer_name || 'Walk-in Customer')}" readonly></label>
        <label>Quantity<input id="returnQty" type="number" min="1" step="1" value="1" ${originalLines.every(x=>!x.available)?'disabled':''}></label>
        <label>Sale Rate<input id="returnRate" type="number" min="0" step="0.01" readonly></label>
        <button type="button" id="addReturnLine" ${originalLines.every(x=>!x.available)?'disabled':''}>Add Product</button>
      </div>
      <p id="returnProductMessage" class="form-error"></p>
      <div class="data-table sale-items-table"><table><thead><tr><th>Sr.</th><th>Product</th><th>Sold</th><th>Available</th><th>Return Qty.</th><th>Sale Rate</th><th>Total</th><th></th></tr></thead><tbody id="returnRows"><tr><td colspan="8" class="empty-cell">Search an original invoice product to begin return.</td></tr></tbody></table></div>
      <div class="sale-payment-strip sale-return-summary"><section class="sale-totals-grid"><div><span>Total Return Qty.</span><b id="returnQtyTotal">0</b></div><div class="net-total"><span>Return Total</span><b>PKR <i id="returnTotal">0.00</i></b></div></section><section class="sale-payment-fields"><label>Return Date<input id="saleReturnDate" type="date" value="${localToday}" required></label></section><section class="sale-actions"><button type="button" id="saveSaleReturn" class="cash-sale">Save Sale Return</button><button type="button" id="resetSaleReturn" class="danger">Reset</button></section></div>
      <p id="saleReturnMessage" class="form-error"></p>
    </section>`;

  const search = workspace.querySelector('#returnProductSearch');
  const results = workspace.querySelector('#returnProductResults');
  const qtyInput = workspace.querySelector('#returnQty');
  const rateInput = workspace.querySelector('#returnRate');
  const message = workspace.querySelector('#returnProductMessage');
  const rows = workspace.querySelector('#returnRows');
  const totalOutput = workspace.querySelector('#returnTotal');
  const qtyOutput = workspace.querySelector('#returnQtyTotal');
  const fmt = (value) => Number(value || 0).toLocaleString('en-PK', {minimumFractionDigits:2, maximumFractionDigits:2});

  function chooseLine(line) {
    selectedProduct = line;
    search.value = line.name;
    results.innerHTML = '';
    rateInput.value = line.rate.toFixed(2);
    qtyInput.value = '1';
    qtyInput.max = String(line.available);
    qtyInput.disabled = line.available < 1;
    workspace.querySelector('#addReturnLine').disabled = line.available < 1;
    message.textContent = line.available ? '' : 'This product has already been fully returned.';
  }
  function renderReturnLines() {
    rows.innerHTML = returnLines.length ? returnLines.map((line,index)=>`<tr><td>${index+1}</td><td>${escapeHtml(line.name)}</td><td>${line.sold}</td><td>${line.available}</td><td><input class="return-line-qty" data-line="${line.id}" type="number" min="1" max="${line.available}" step="1" value="${line.quantity}"></td><td>${fmt(line.rate)}</td><td>${fmt(line.quantity*line.rate)}</td><td><button type="button" class="table-action" data-remove-return="${line.id}">Remove</button></td></tr>`).join('') : '<tr><td colspan="8" class="empty-cell">Search an original invoice product to begin return.</td></tr>';
    const qty = returnLines.reduce((sum,line)=>sum+line.quantity,0);
    const total = returnLines.reduce((sum,line)=>sum+line.quantity*line.rate,0);
    qtyOutput.textContent = String(qty);
    totalOutput.textContent = fmt(total);
  }
  function renderSearch() {
    const query = search.value.trim().toLowerCase();
    if (!query) { results.innerHTML = ''; return; }
    const matches = originalLines.filter(line => line.available > 0 && line.name.toLowerCase().includes(query)).slice(0,8);
    results.innerHTML = matches.length ? matches.map(line=>`<button type="button" class="ajax-result" data-pick-return="${line.id}"><b>${escapeHtml(line.name)}</b><small>Sold ${line.sold} · Returned ${line.returned} · Available ${line.available} · Rate ${fmt(line.rate)}</small></button>`).join('') : '<div class="ajax-empty">No returnable products found in this invoice.</div>';
  }
  search.addEventListener('input', renderSearch);
  results.addEventListener('click', event => { const button=event.target.closest('[data-pick-return]'); if(button) chooseLine(originalLines.find(line=>line.id===Number(button.dataset.pickReturn))); });
  workspace.querySelector('#addReturnLine').addEventListener('click', () => {
    message.textContent = '';
    if (!selectedProduct) { message.textContent = 'Search and select a product from this original invoice.'; search.focus(); return; }
    const quantity = Number(qtyInput.value);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > selectedProduct.available) { message.textContent = `Enter a return quantity from 1 to ${selectedProduct.available}.`; qtyInput.focus(); return; }
    const existing = returnLines.find(line=>line.id===selectedProduct.id);
    if (existing) {
      if (existing.quantity + quantity > existing.available) { message.textContent = `Only ${existing.available-existing.quantity} more can be added for this product.`; return; }
      existing.quantity += quantity;
    } else returnLines.push({...selectedProduct, quantity});
    selectedProduct = null; search.value=''; rateInput.value=''; qtyInput.value='1'; qtyInput.removeAttribute('max'); results.innerHTML=''; renderReturnLines(); search.focus();
  });
  rows.addEventListener('change', event => {
    const input=event.target.closest('[data-line]'); if(!input) return;
    const line=returnLines.find(item=>item.id===Number(input.dataset.line)); if(!line) return;
    const quantity=Number(input.value);
    if(!Number.isInteger(quantity)||quantity<1||quantity>line.available){input.value=String(line.quantity);return;}
    line.quantity=quantity; renderReturnLines();
  });
  rows.addEventListener('click', event => { const button=event.target.closest('[data-remove-return]'); if(!button)return; returnLines=returnLines.filter(line=>line.id!==Number(button.dataset.removeReturn)); renderReturnLines(); });
  workspace.querySelector('#resetSaleReturn').addEventListener('click',()=>{returnLines=[];selectedProduct=null;search.value='';rateInput.value='';qtyInput.value='1';message.textContent='';workspace.querySelector('#saleReturnMessage').textContent='';results.innerHTML='';renderReturnLines();});
  workspace.querySelector('[data-back-return]').addEventListener('click', showSaleReturnModule);
  workspace.querySelector('#saveSaleReturn').addEventListener('click', async () => {
    const saveButton=workspace.querySelector('#saveSaleReturn'); const saveMessage=workspace.querySelector('#saleReturnMessage');
    if(!returnLines.length){saveMessage.textContent='Add at least one product to return.';return;}
    const returnDate=workspace.querySelector('#saleReturnDate').value;
    if(!/^\d{4}-\d{2}-\d{2}$/.test(returnDate)){saveMessage.textContent='Select a valid return date.';return;}
    saveButton.disabled=true;saveButton.textContent='Saving…';saveMessage.textContent='';
    try{
      const saveResponse=await fetch(`/api/sales/${id}/return`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({returnDate,lines:returnLines.map(line=>({saleLineId:line.id,quantity:line.quantity}))})});
      const result=await saveResponse.json().catch(()=>({}));
      if(!saveResponse.ok){saveMessage.textContent=result.message||'Sale return could not be saved.';return;}
      showSaleReturnModule();
      const module=root.querySelector('.sale-return-module');
      if(module)module.insertAdjacentHTML('afterbegin',`<p class="sale-success">${escapeHtml(result.message||'Sale return saved.')} ${escapeHtml(result.returnNo||'')}</p>`);
    }catch(error){saveMessage.textContent=error.message||'Network error while saving sale return. Please retry.';}
    finally{if(saveButton.isConnected){saveButton.disabled=false;saveButton.textContent='Save Sale Return';}}
  });
  renderReturnLines();
  search.focus();
}


const today = new Date().toISOString().slice(0, 10);
document.querySelector('#fromDate').value = today;
document.querySelector('#toDate').value = today;
document.querySelector('#dashboardFilter').addEventListener('submit', (event) => { event.preventDefault(); refreshDashboard(); });

checkSession();
window.addEventListener('hashchange', restoreCurrentPage);
