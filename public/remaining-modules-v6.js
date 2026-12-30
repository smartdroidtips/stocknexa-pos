(() => {
  const money = (value) => Number(value || 0).toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const number = (value) => Number(value || 0).toLocaleString('en-PK', { maximumFractionDigits: 2 });
  const today = () => new Date().toISOString().slice(0, 10);
  const esc = (value) => escapeHtml(value ?? '');
  const json = async (url, options) => {
    const response = await fetch(url, { cache: 'no-store', ...options });
    const data = response.status === 204 ? {} : await response.json().catch(() => ({}));
    return { response, data };
  };
  const endpoint = (url, from, to) => {
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    return params.size ? `${url}${url.includes('?') ? '&' : '?'}${params}` : url;
  };

  function dataTable(columns, rowsId, emptyMessage = 'No record found.') {
    return `<div class="data-table module-data-table"><table><thead><tr>${columns.map((column) => `<th>${esc(column.label)}</th>`).join('')}</tr></thead><tbody id="${rowsId}"><tr><td colspan="${columns.length}">${esc(emptyMessage)}</td></tr></tbody></table></div>`;
  }

  function valueCell(item, column) {
    const value = typeof column.value === 'function' ? column.value(item) : item[column.key];
    if (column.raw) return String(value ?? '');
    if (column.format === 'money') return `PKR ${money(value)}`;
    if (column.format === 'number') return number(value);
    if (column.format === 'badge') return `<span class="module-badge">${esc(value || '—')}</span>`;
    if (column.format === 'delta') {
      const amount = Number(value || 0);
      return `<span class="${amount < 0 ? 'module-debit' : 'module-credit'}">${amount > 0 ? '+' : ''}${number(amount)}</span>`;
    }
    return esc(value === null || value === undefined || value === '' ? '—' : value);
  }

  function reportPage({ title, description, api, columns, emptyMessage, summary, actions }) {
    showModule(`
      <div class="module-card remaining-module-card">
        <div class="module-card-head"><div><h2>${esc(title)}</h2><p>${esc(description)}</p></div><div class="module-card-actions"><button type="button" id="reportExportExcel">Export Excel</button><button type="button" id="reportPrintPdf">Export PDF / Print</button></div></div>
        <form class="module-filter" id="moduleReportFilter"><label>From Date<input id="moduleFromDate" type="date"></label><label>To Date<input id="moduleToDate" type="date"></label>${title === 'All Stock' ? '<label>Quantity Filter<select id="stockQuantityFilter"><option value="all">All</option><option value="gt0">&gt; 0</option><option value="lt0">&lt; 0</option><option value="eq0">= 0</option></select></label><label>Sort By<select id="stockSortBy"><option value="name">Product</option><option value="quantity">Quantity</option><option value="purchase_price">Purchase Rate</option><option value="sale_price">Sale Rate</option></select></label>' : ''}${title === 'Products Low Stock' ? '<label>Quantity Range<select id="lowStockRange"><option value="15">0–14 (below 15)</option><option value="10">0–10</option><option value="5">0–5</option></select></label>' : ''}<button>Refresh</button></form>
        <div id="moduleReportSummary" class="module-summary hidden"></div>
        ${dataTable([...columns, ...(actions ? [{ label: 'Action' }] : [])], 'moduleReportRows', emptyMessage)}
      </div>
    `);
    const root = document.querySelector('#moduleView');
    const form = root.querySelector('#moduleReportFilter');
    const fromInput = root.querySelector('#moduleFromDate');
    const toInput = root.querySelector('#moduleToDate');
    const rows = root.querySelector('#moduleReportRows');
    const summaryNode = root.querySelector('#moduleReportSummary');
    const load = async () => {
      rows.innerHTML = `<tr><td colspan="${columns.length + (actions ? 1 : 0)}">Loading…</td></tr>`;
      const { response, data } = await json(endpoint(api, fromInput.value, toInput.value));
      if (!response.ok) {
        rows.innerHTML = `<tr><td colspan="${columns.length + (actions ? 1 : 0)}">${esc(data.message || 'Data could not be loaded.')}</td></tr>`;
        return;
      }
      let items = data.items || [];
      const stockFilter = root.querySelector('#stockQuantityFilter')?.value || 'all';
      if (title === 'All Stock' && stockFilter !== 'all') items = items.filter((item) => stockFilter === 'gt0' ? Number(item.quantity) > 0 : stockFilter === 'lt0' ? Number(item.quantity) < 0 : Number(item.quantity) === 0);
      if (title === 'All Stock') { const key = root.querySelector('#stockSortBy')?.value || 'name'; items.sort((a,b) => key === 'name' ? String(a.name).localeCompare(String(b.name),undefined,{numeric:true,sensitivity:'base'}) : Number(a[key]||0)-Number(b[key]||0)); }
      const lowRange = Number(root.querySelector('#lowStockRange')?.value || 15);
      if (title === 'Products Low Stock') items = items.filter((item) => Number(item.quantity) >= 0 && Number(item.quantity) < lowRange);
      if (title === 'Price List' && items.length) {
        let lastCategory = null;
        rows.innerHTML = items.map((item) => { const category = item.category_name || 'Uncategorized'; let html = ''; if (category !== lastCategory) { html += `<tr class="price-category-row"><td colspan="${columns.length}"><b>${esc(category)}</b></td></tr>`; lastCategory = category; } html += `<tr>${columns.map((column) => `<td>${valueCell(item, column)}</td>`).join('')}</tr>`; return html; }).join('');
      } else {
        rows.innerHTML = items.length
          ? items.map((item) => `<tr>${columns.map((column) => `<td>${valueCell(item, column)}</td>`).join('')}${actions ? `<td>${actions(item)}</td>` : ''}</tr>`).join('')
          : `<tr><td colspan="${columns.length + (actions ? 1 : 0)}">${esc(emptyMessage || 'No record found.')}</td></tr>`;
      }
      if (summary) {
        const html = summary(data.summary || {}, items);
        summaryNode.classList.toggle('hidden', !html);
        summaryNode.innerHTML = html || '';
      }
    };
    form.addEventListener('submit', (event) => { event.preventDefault(); load(); });
    root.querySelector('#stockQuantityFilter')?.addEventListener('change', load);
    root.querySelector('#stockSortBy')?.addEventListener('change', load);
    root.querySelector('#lowStockRange')?.addEventListener('change', load);
    root.querySelector('#reportPrintPdf')?.addEventListener('click', () => { const w = window.open('', '_blank'); if (!w) return; w.document.write(`<html><head><title>${esc(title)}</title><style>body{font:12px Arial;padding:20px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #aaa;padding:6px;text-align:left}.price-category-row{background:#e8f1f4}</style></head><body><h2>${esc(title)}</h2>${rows.closest('table').outerHTML}</body></html>`); w.document.close(); w.focus(); w.print(); });
    root.querySelector('#reportExportExcel')?.addEventListener('click', () => { const table = rows.closest('table'); const csv = [...table.rows].map((r) => [...r.cells].map((c) => '"' + c.innerText.replace(/"/g, '""') + '"').join(',')).join('\r\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' })); a.download = title.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.csv'; a.click(); URL.revokeObjectURL(a.href); });
    rows.closest('table').querySelectorAll('thead th').forEach((th, index) => { th.style.cursor = 'pointer'; th.title = 'Click to sort'; th.addEventListener('click', () => { const list = [...rows.querySelectorAll('tr')]; const asc = th.dataset.sort !== 'asc'; rows.closest('table').querySelectorAll('thead th').forEach((h) => delete h.dataset.sort); th.dataset.sort = asc ? 'asc' : 'desc'; list.sort((a,b) => { const x = a.cells[index]?.innerText.trim() || '', y = b.cells[index]?.innerText.trim() || ''; const nx = Number(x.replace(/[^0-9.-]/g,'')), ny = Number(y.replace(/[^0-9.-]/g,'')); const cmp = x && y && Number.isFinite(nx) && Number.isFinite(ny) ? nx-ny : x.localeCompare(y, undefined, {numeric:true,sensitivity:'base'}); return asc ? cmp : -cmp; }); list.forEach((r) => rows.appendChild(r)); }); });
    {
      rows.addEventListener('click', async (event) => {
        const button = event.target.closest('[data-sale-slip],[data-purchase-invoice],[data-edit-purchase-return],[data-delete-purchase-return],[data-customer-history],[data-return-invoice]');
        if (!button) return;
        if (button.dataset.saleSlip) { window.open(`/api/sales/${Number(button.dataset.saleSlip)}/preview`, '_blank'); return; }
        if (button.dataset.customerHistory) { await showCustomerInvoices(Number(button.dataset.customerHistory)); return; }
        if (button.dataset.returnInvoice) { await printPurchaseReturn(Number(button.dataset.returnInvoice)); return; }
        if (button.dataset.purchaseInvoice) { if (typeof showPurchaseV2 === 'function') showPurchaseV2(Number(button.dataset.purchaseInvoice)); else alert('Open Purchase History to view this invoice.'); return; }
        if (button.dataset.editPurchaseReturn) { const resp=await json(`/api/purchase-returns/${button.dataset.editPurchaseReturn}`);if(!resp.response.ok){alert(resp.data.message||'Could not load return.');return;}const item=resp.data.item;const date=prompt('Return date (YYYY-MM-DD):',item.return_date);if(date===null)return;const lines=[];for(const line of item.lines){const q=prompt(`${line.product_name} — returned quantity (0 to remove this line):`,String(line.quantity));if(q===null)return;lines.push({purchaseLineId:line.purchase_line_id,quantity:Number(q)});}const r=await fetch(`/api/purchase-returns/${button.dataset.editPurchaseReturn}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({returnDate:date,lines})});const d=await r.json();if(!r.ok)alert(d.message);else load();return; }
        if (button.dataset.deletePurchaseReturn) { if(!confirm('Delete this purchase return? Returned quantities will be added back to stock.')) return; const r=await fetch(`/api/purchase-returns/${button.dataset.deletePurchaseReturn}`,{method:'DELETE'});const d=await r.json();if(!r.ok)alert(d.message);else load(); }
      });
    }
    load();
  }

  function ajaxFilteredReport({ title, description, api, columns, customerFilter = false, productFilter = false, dateFilter = false, emptyMessage = 'No record found.' }) {
    const customerMarkup = customerFilter ? `<label class="ajax-field module-report-filter-field">Customer<input id="reportCustomerSearch" autocomplete="off" placeholder="Search customer"><div id="reportCustomerResults" class="ajax-results"></div><input id="reportCustomerId" type="hidden"></label>` : '';
    const productMarkup = productFilter ? `<label class="ajax-field module-report-filter-field">Product<input id="reportProductSearch" autocomplete="off" placeholder="Search product"><div id="reportProductResults" class="ajax-results"></div><input id="reportProductId" type="hidden"></label>` : '';
    const dateMarkup = dateFilter ? `<label>From Date<input id="reportFromDate" type="date"></label><label>To Date<input id="reportToDate" type="date"></label>` : '';
    showModule(`
      <div class="module-card remaining-module-card">
        <div class="module-card-head"><div><h2>${esc(title)}</h2><p>${esc(description)}</p></div></div>
        <form id="ajaxReportFilter" class="module-filter module-report-filter">${customerMarkup}${productMarkup}${dateMarkup}<button>Apply Filter</button><button type="button" id="clearAjaxReportFilter">Clear</button></form>
        ${dataTable(columns, 'ajaxReportRows', emptyMessage)}
      </div>
    `);
    const root = document.querySelector('#moduleView');
    const form = root.querySelector('#ajaxReportFilter');
    const rows = root.querySelector('#ajaxReportRows');
    const customerId = root.querySelector('#reportCustomerId');
    const customerSearch = root.querySelector('#reportCustomerSearch');
    const customerResults = root.querySelector('#reportCustomerResults');
    const productId = root.querySelector('#reportProductId');
    const productSearch = root.querySelector('#reportProductSearch');
    const productResults = root.querySelector('#reportProductResults');
    const from = root.querySelector('#reportFromDate');
    const to = root.querySelector('#reportToDate');
    const load = async () => {
      const params = new URLSearchParams();
      if (customerId?.value) params.set('customerId', customerId.value);
      if (productId?.value) params.set('productId', productId.value);
      if (from?.value) params.set('from', from.value);
      if (to?.value) params.set('to', to.value);
      rows.innerHTML = `<tr><td colspan="${columns.length}">Loading…</td></tr>`;
      const { response, data } = await json(`${api}${params.size ? `?${params}` : ''}`);
      const items = response.ok ? data.items || [] : [];
      rows.innerHTML = response.ok
        ? (items.length ? items.map((item) => `<tr>${columns.map((column) => `<td>${valueCell(item, column)}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${columns.length}">${esc(emptyMessage)}</td></tr>`)
        : `<tr><td colspan="${columns.length}">${esc(data.message || 'Data could not be loaded.')}</td></tr>`;
    };
    if (customerFilter) {
      attachAjaxCustomerSearch(customerSearch, customerResults, (customer) => {
        if (!customer) { customerId.value = ''; return; }
        customerId.value = customer.id;
        customerSearch.value = customer.name;
        load();
      });
    }
    if (productFilter) {
      attachAjaxProductSearch(productSearch, productResults, false, (product) => {
        if (!product) { productId.value = ''; return; }
        productId.value = product.id;
        productSearch.value = product.name;
        load();
      });
    }
    form.addEventListener('submit', (event) => { event.preventDefault(); load(); });
    root.querySelector('#stockQuantityFilter')?.addEventListener('change', load);
    root.querySelector('#stockSortBy')?.addEventListener('change', load);
    root.querySelector('#lowStockRange')?.addEventListener('change', load);
    [from, to].filter(Boolean).forEach((input) => input.addEventListener('change', load));
    root.querySelector('#clearAjaxReportFilter').addEventListener('click', () => {
      form.reset();
      if (customerId) customerId.value = '';
      if (productId) productId.value = '';
      load();
    });
    load();
  }

  function showPriceList() {
    reportPage({
      title: 'Price List', description: 'Category-wise price list. Zero-quantity products are hidden.', api: '/api/module-data/price-list',
      columns: [{ label: 'Product', key: 'name' }, { label: 'Purchase Rate', key: 'purchase_price', format: 'money' }, { label: 'Sale Rate', key: 'sale_price', format: 'money' }, { label: 'Qty.', key: 'quantity', format: 'number' }]
    });
    const head = document.querySelector('#moduleView .module-card-head');
    head.insertAdjacentHTML('beforeend', '<div class="module-card-actions"><button type="button" id="printPriceList">Print</button><button type="button" id="excelPriceList">Excel</button></div>');
    document.querySelector('#printPriceList').addEventListener('click', () => window.open('/api/reports/price-list/preview', '_blank'));
    document.querySelector('#excelPriceList').addEventListener('click', () => { window.location.href = '/api/reports/price-list/excel'; });
  }

  async function showExpenseCategories() {
    showModule(`
      <div class="module-card remaining-module-card">
        <div class="module-card-head"><div><h2>Expense Categories</h2><p>Create categories to keep every shop expense organised.</p></div></div>
        <form id="expenseCategoryForm" class="module-entry-form"><label>Category Name<input name="name" required autofocus placeholder="e.g. Rent, Electricity"></label><label>Description<input name="description" placeholder="Optional"></label><button>Add Category</button><p id="expenseCategoryMessage" class="form-error"></p></form>
        ${dataTable([{ label: 'Category' }, { label: 'Description' }, { label: 'Action' }], 'expenseCategoryRows')}
      </div>
    `);
    const root = document.querySelector('#moduleView');
    const form = root.querySelector('#expenseCategoryForm');
    const rows = root.querySelector('#expenseCategoryRows');
    const message = root.querySelector('#expenseCategoryMessage');
    let categories = [];
    const load = async () => {
      const { response, data } = await json('/api/expense-categories');
      categories = response.ok ? data.items || [] : [];
      rows.innerHTML = categories.length ? categories.map((item) => `<tr><td><b>${esc(item.name)}</b></td><td>${esc(item.description || '—')}</td><td><button type="button" class="table-action" data-edit-category="${item.id}">Edit</button><button type="button" class="table-action delete-category" data-delete-category="${item.id}">Delete</button></td></tr>`).join('') : '<tr><td colspan="3">No expense category added yet.</td></tr>';
    };
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const { response, data } = await json('/api/expense-categories', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(form))) });
      message.textContent = data.message || (response.ok ? 'Expense category added.' : 'Expense category could not be saved.');
      if (response.ok) { form.reset(); await load(); }
    });
    rows.addEventListener('click', async (event) => {
      const edit = event.target.closest('[data-edit-category]');
      const remove = event.target.closest('[data-delete-category]');
      const item = categories.find((entry) => entry.id === Number((edit || remove)?.dataset.editCategory || (edit || remove)?.dataset.deleteCategory));
      if (!item) return;
      if (edit) {
        const name = window.prompt('Expense category name', item.name);
        if (name === null) return;
        const description = window.prompt('Description', item.description || '');
        if (description === null) return;
        const { response, data } = await json(`/api/expense-categories/${item.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, description }) });
        message.textContent = data.message || (response.ok ? 'Expense category updated.' : 'Expense category could not be updated.');
        if (response.ok) await load();
      }
      if (remove) {
        if (!window.confirm(`Delete ${item.name}?`)) return;
        const { response, data } = await json(`/api/expense-categories/${item.id}`, { method: 'DELETE' });
        message.textContent = data.message || (response.ok ? 'Expense category deleted.' : 'Expense category could not be deleted.');
        if (response.ok) await load();
      }
    });
    load();
  }

  async function showExpenses() {
    showModule(`
      <div class="module-card remaining-module-card">
        <div class="module-card-head"><div><h2>Expenses</h2><p>Record cash or bank expenses and keep a clear history.</p></div></div>
        <form id="expenseForm" class="module-entry-form module-expense-form">
          <input id="expenseEditId" type="hidden"><label>Category<select name="categoryId" id="expenseCategory" required></select></label><label>Date<input name="expenseDate" id="expenseDate" type="date" required></label><label>Payment<select name="paymentType" id="expensePaymentType"><option>Cash</option><option>Bank</option></select></label><label id="expenseBankWrap" class="hidden">Bank<select name="bankId" id="expenseBank"></select></label><label>Amount (PKR)<input name="amount" type="number" min="0.01" step="0.01" required></label><label class="module-wide">Note<input name="note" placeholder="Optional"></label><button id="saveExpenseButton">Save Expense</button><button type="button" id="cancelExpenseEdit" class="hidden">Cancel Edit</button><p id="expenseMessage" class="form-error"></p>
        </form>
        ${dataTable([{ label: 'No.' }, { label: 'Date' }, { label: 'Category' }, { label: 'Payment' }, { label: 'Bank' }, { label: 'Amount' }, { label: 'Note' }, { label: 'Action' }], 'expenseRows')}
      </div>
    `);
    const root = document.querySelector('#moduleView');
    const form = root.querySelector('#expenseForm');
    const categorySelect = root.querySelector('#expenseCategory');
    const bankSelect = root.querySelector('#expenseBank');
    const paymentType = root.querySelector('#expensePaymentType');
    const bankWrap = root.querySelector('#expenseBankWrap');
    const rows = root.querySelector('#expenseRows');
    const message = root.querySelector('#expenseMessage');
    const editId = root.querySelector('#expenseEditId');
    const saveButton = root.querySelector('#saveExpenseButton');
    const cancelEdit = root.querySelector('#cancelExpenseEdit');
    let expenses = [];
    root.querySelector('#expenseDate').value = today();
    const toggleBank = () => bankWrap.classList.toggle('hidden', paymentType.value !== 'Bank');
    const loadOptions = async () => {
      const [{ response: categoryResponse, data: categoryData }, { response: bankResponse, data: bankData }] = await Promise.all([json('/api/expense-categories'), json('/api/banks')]);
      const categories = categoryResponse.ok ? categoryData.items || [] : [];
      const banks = bankResponse.ok ? bankData.items || [] : [];
      categorySelect.innerHTML = `<option value="">Select expense category</option>${categories.map((item) => `<option value="${item.id}">${esc(item.name)}</option>`).join('')}`;
      bankSelect.innerHTML = `<option value="">Select bank account</option>${banks.map((item) => `<option value="${item.id}">${esc(item.name)}</option>`).join('')}`;
    };
    const loadRows = async () => {
      const { response, data } = await json('/api/expenses');
      expenses = response.ok ? data.items || [] : [];
      rows.innerHTML = expenses.length ? expenses.map((item) => `<tr><td>${esc(item.expense_no)}</td><td>${esc(item.expense_date)}</td><td>${esc(item.category_name)}</td><td>${esc(item.payment_type)}</td><td>${esc(item.bank_name || '—')}</td><td><b>PKR ${money(item.amount)}</b></td><td>${esc(item.note || '—')}</td><td><button type="button" class="table-action" data-edit-expense="${item.id}">Edit</button><button type="button" class="table-action delete-category" data-delete-expense="${item.id}">Delete</button></td></tr>`).join('') : '<tr><td colspan="8">No expense saved yet.</td></tr>';
    };
    paymentType.addEventListener('change', toggleBank);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const payload = Object.fromEntries(new FormData(form));
      if (payload.paymentType !== 'Bank') payload.bankId = null;
      const editing = Number(editId.value);
      const { response, data } = await json(editing ? `/api/expenses/${editing}` : '/api/expenses', { method: editing ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      message.textContent = data.message || (response.ok ? (editing ? 'Expense updated.' : 'Expense saved.') : 'Expense could not be saved.');
      if (response.ok) { form.reset(); editId.value = ''; saveButton.textContent = 'Save Expense'; cancelEdit.classList.add('hidden'); root.querySelector('#expenseDate').value = today(); paymentType.value = 'Cash'; toggleBank(); await loadRows(); }
    });
    rows.addEventListener('click', async (event) => {
      const edit = event.target.closest('[data-edit-expense]');
      const remove = event.target.closest('[data-delete-expense]');
      if (edit) {
        const item = expenses.find((entry) => Number(entry.id) === Number(edit.dataset.editExpense));
        if (!item) return;
        editId.value = item.id;
        categorySelect.value = String(item.category_id);
        root.querySelector('#expenseDate').value = item.expense_date;
        paymentType.value = item.payment_type;
        bankSelect.value = String(item.bank_id || '');
        form.amount.value = item.amount;
        form.note.value = item.note || '';
        saveButton.textContent = 'Update Expense';
        cancelEdit.classList.remove('hidden');
        toggleBank();
        message.textContent = `${item.expense_no} loaded for editing.`;
        return;
      }
      if (!remove || !window.confirm('Delete this expense?')) return;
      const { response, data } = await json(`/api/expenses/${remove.dataset.deleteExpense}`, { method: 'DELETE' });
      message.textContent = data.message || (response.ok ? 'Expense deleted.' : 'Expense could not be deleted.');
      if (response.ok) await loadRows();
    });
    cancelEdit.addEventListener('click', () => { form.reset(); editId.value = ''; saveButton.textContent = 'Save Expense'; cancelEdit.classList.add('hidden'); root.querySelector('#expenseDate').value = today(); paymentType.value = 'Cash'; toggleBank(); message.textContent = ''; });
    await loadOptions();
    toggleBank();
    loadRows();
  }

  async function showShopAssets() {
    showModule(`
      <div class="module-card remaining-module-card">
        <div class="module-card-head"><div><h2>Shop Assets</h2><p>Record shop equipment, furniture and other long-term business assets separately from daily expenses.</p></div></div>
        <form id="shopAssetForm" class="module-entry-form module-expense-form">
          <label class="module-wide">Asset Name<input name="assetName" required placeholder="e.g. Counter, Laptop, Display Rack"></label><label>Date<input name="assetDate" id="shopAssetDate" type="date" required></label><label>Payment<select name="paymentType" id="shopAssetPaymentType"><option>Cash</option><option>Bank</option></select></label><label id="shopAssetBankWrap" class="hidden">Bank<select name="bankId" id="shopAssetBank"></select></label><label>Amount (PKR)<input name="amount" type="number" min="0.01" step="0.01" required></label><label class="module-wide">Note<input name="note" placeholder="Optional"></label><button>Save Shop Asset</button><p id="shopAssetMessage" class="form-error"></p>
        </form>
        ${dataTable([{ label: 'Asset' }, { label: 'Date' }, { label: 'Payment' }, { label: 'Bank' }, { label: 'Amount' }, { label: 'Note' }, { label: 'Action' }], 'shopAssetRows')}
      </div>
    `);
    const root = document.querySelector('#moduleView');
    const form = root.querySelector('#shopAssetForm');
    const paymentType = root.querySelector('#shopAssetPaymentType');
    const bankWrap = root.querySelector('#shopAssetBankWrap');
    const bank = root.querySelector('#shopAssetBank');
    const rows = root.querySelector('#shopAssetRows');
    const message = root.querySelector('#shopAssetMessage');
    root.querySelector('#shopAssetDate').value = today();
    const toggleBank = () => bankWrap.classList.toggle('hidden', paymentType.value !== 'Bank');
    const loadBanks = async () => {
      const { response, data } = await json('/api/banks');
      const banks = response.ok ? data.items || [] : [];
      bank.innerHTML = `<option value="">Select bank account</option>${banks.map((item) => `<option value="${item.id}">${esc(item.name)}</option>`).join('')}`;
    };
    const loadRows = async () => {
      const { response, data } = await json('/api/shop-assets');
      const items = response.ok ? data.items || [] : [];
      rows.innerHTML = items.length ? items.map((item) => `<tr><td><b>${esc(item.asset_name)}</b></td><td>${esc(item.asset_date)}</td><td>${esc(item.payment_type)}</td><td>${esc(item.bank_name || '—')}</td><td><b>PKR ${money(item.amount)}</b></td><td>${esc(item.note || '—')}</td><td><button type="button" class="table-action delete-category" data-delete-shop-asset="${item.id}">Delete</button></td></tr>`).join('') : '<tr><td colspan="7">No shop asset saved yet.</td></tr>';
    };
    paymentType.addEventListener('change', toggleBank);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const payload = Object.fromEntries(new FormData(form));
      if (payload.paymentType !== 'Bank') payload.bankId = null;
      const { response, data } = await json('/api/shop-assets', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      message.textContent = data.message || (response.ok ? 'Shop asset saved.' : 'Shop asset could not be saved.');
      if (response.ok) { form.reset(); root.querySelector('#shopAssetDate').value = today(); paymentType.value = 'Cash'; toggleBank(); await loadRows(); }
    });
    rows.addEventListener('click', async (event) => {
      const button = event.target.closest('[data-delete-shop-asset]');
      if (!button || !window.confirm('Delete this shop asset?')) return;
      const { response, data } = await json(`/api/shop-assets/${button.dataset.deleteShopAsset}`, { method: 'DELETE' });
      message.textContent = data.message || (response.ok ? 'Shop asset deleted.' : 'Shop asset could not be deleted.');
      if (response.ok) await loadRows();
    });
    await loadBanks();
    toggleBank();
    loadRows();
  }

  async function showOwnerDrawings() {
    showModule(`
      <div class="module-card remaining-module-card">
        <div class="module-card-head"><div><h2>Owner Drawings</h2><p>Record cash or bank money taken by the owner. It affects available cash but not business profit.</p></div></div>
        <form id="ownerDrawingForm" class="module-entry-form module-expense-form">
          <label>Date<input name="drawingDate" id="ownerDrawingDate" type="date" required></label><label>Payment<select name="paymentType" id="ownerDrawingPaymentType"><option>Cash</option><option>Bank</option></select></label><label id="ownerDrawingBankWrap" class="hidden">Bank<select name="bankId" id="ownerDrawingBank"></select></label><label>Amount (PKR)<input name="amount" type="number" min="0.01" step="0.01" required></label><label class="module-wide">Note<input name="note" placeholder="Optional reason or reference"></label><button>Save Owner Drawing</button><p id="ownerDrawingMessage" class="form-error"></p>
        </form>
        ${dataTable([{ label: 'Date' }, { label: 'Payment' }, { label: 'Bank' }, { label: 'Amount' }, { label: 'Note' }, { label: 'Action' }], 'ownerDrawingRows')}
      </div>
    `);
    const root = document.querySelector('#moduleView');
    const form = root.querySelector('#ownerDrawingForm');
    const paymentType = root.querySelector('#ownerDrawingPaymentType');
    const bankWrap = root.querySelector('#ownerDrawingBankWrap');
    const bank = root.querySelector('#ownerDrawingBank');
    const rows = root.querySelector('#ownerDrawingRows');
    const message = root.querySelector('#ownerDrawingMessage');
    root.querySelector('#ownerDrawingDate').value = today();
    const toggleBank = () => bankWrap.classList.toggle('hidden', paymentType.value !== 'Bank');
    const loadBanks = async () => {
      const { response, data } = await json('/api/banks');
      const banks = response.ok ? data.items || [] : [];
      bank.innerHTML = `<option value="">Select bank account</option>${banks.map((item) => `<option value="${item.id}">${esc(item.name)}</option>`).join('')}`;
    };
    const loadRows = async () => {
      const { response, data } = await json('/api/owner-drawings');
      const items = response.ok ? data.items || [] : [];
      rows.innerHTML = items.length ? items.map((item) => `<tr><td>${esc(item.drawing_date)}</td><td>${esc(item.payment_type)}</td><td>${esc(item.bank_name || '—')}</td><td><b>PKR ${money(item.amount)}</b></td><td>${esc(item.note || '—')}</td><td><button type="button" class="table-action delete-category" data-delete-owner-drawing="${item.id}">Delete</button></td></tr>`).join('') : '<tr><td colspan="6">No owner drawing saved yet.</td></tr>';
    };
    paymentType.addEventListener('change', toggleBank);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const payload = Object.fromEntries(new FormData(form));
      if (payload.paymentType !== 'Bank') payload.bankId = null;
      const { response, data } = await json('/api/owner-drawings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      message.textContent = data.message || (response.ok ? 'Owner drawing saved.' : 'Owner drawing could not be saved.');
      if (response.ok) { form.reset(); root.querySelector('#ownerDrawingDate').value = today(); paymentType.value = 'Cash'; toggleBank(); await loadRows(); }
    });
    rows.addEventListener('click', async (event) => {
      const button = event.target.closest('[data-delete-owner-drawing]');
      if (!button || !window.confirm('Delete this owner drawing?')) return;
      const { response, data } = await json(`/api/owner-drawings/${button.dataset.deleteOwnerDrawing}`, { method: 'DELETE' });
      message.textContent = data.message || (response.ok ? 'Owner drawing deleted.' : 'Owner drawing could not be deleted.');
      if (response.ok) await loadRows();
    });
    await loadBanks();
    toggleBank();
    loadRows();
  }

  function attachPurchaseSearch(input, results, onPick) {
    let timer;
    let map = new Map();
    const search = async () => {
      const query = input.value.trim();
      const { response, data } = await json(`/api/purchases/search?q=${encodeURIComponent(query)}`);
      const items = response.ok ? data.items || [] : [];
      map = new Map(items.map((item) => [Number(item.id), item]));
      results.innerHTML = items.length ? items.map((item) => `<button type="button" class="ajax-result" data-purchase-id="${item.id}"><b>${esc(item.invoice_no)}</b><small>${esc(item.supplier_name)} · ${esc(item.invoice_date)} · PKR ${money(item.total_amount)}</small></button>`).join('') : '<div class="ajax-empty">No moved purchase found.</div>';
    };
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(search, 180); });
    input.addEventListener('blur', () => window.setTimeout(() => { results.innerHTML = ''; }, 150));
    results.addEventListener('click', (event) => {
      const button = event.target.closest('[data-purchase-id]');
      const item = button ? map.get(Number(button.dataset.purchaseId)) : null;
      if (!item) return;
      input.value = `${item.invoice_no} — ${item.supplier_name}`;
      results.innerHTML = '';
      onPick(item);
    });
  }

  async function showPurchaseReturn() {
    showModule(`
      <div class="module-card remaining-module-card purchase-return-module">
        <div class="module-card-head"><div><h2>Purchase Return</h2><p>Choose a moved purchase invoice, then return available quantities to the supplier.</p></div></div>
        <section class="module-search-bar"><label class="ajax-field">Search Moved Purchase<input id="purchaseReturnSearch" autocomplete="off" placeholder="Invoice number or supplier name"><div id="purchaseReturnResults" class="ajax-results"></div></label><label>Return Date<input id="purchaseReturnDate" type="date"></label></section>
        <div id="purchaseReturnInfo" class="module-selection-note">Search and select a moved purchase invoice.</div>
        ${dataTable([{ label: '' }, { label: 'Product' }, { label: 'Purchased' }, { label: 'Already Returned' }, { label: 'Current Stock' }, { label: 'Return Qty.' }, { label: 'Rate' }], 'purchaseReturnRows', 'Select a purchase invoice to view its products.')}
        <div class="module-save-row"><button type="button" id="savePurchaseReturn">Save Purchase Return</button><p id="purchaseReturnMessage" class="form-error"></p></div>
      </div>
    `);
    const root = document.querySelector('#moduleView');
    const input = root.querySelector('#purchaseReturnSearch');
    const results = root.querySelector('#purchaseReturnResults');
    const info = root.querySelector('#purchaseReturnInfo');
    const rows = root.querySelector('#purchaseReturnRows');
    const message = root.querySelector('#purchaseReturnMessage');
    const date = root.querySelector('#purchaseReturnDate');
    date.value = today();
    let purchase = null;
    let lines = [];
    const render = () => {
      info.textContent = purchase ? `${purchase.invoice_no} · ${purchase.supplier_name} · Purchase Date: ${purchase.invoice_date}` : 'Search and select a moved purchase invoice.';
      rows.innerHTML = lines.length ? lines.map((line) => `<tr class="${line.returnableQuantity ? '' : 'module-muted-row'}"><td>${line.returnableQuantity ? `<input type="checkbox" data-return-line="${line.purchaseLineId}">` : '—'}</td><td><b>${esc(line.name)}</b></td><td>${number(line.quantity)}</td><td>${number(line.returnedQuantity)}</td><td>${number(line.stock)}</td><td>${line.returnableQuantity ? `<input class="module-qty-input" data-return-qty="${line.purchaseLineId}" type="number" min="1" max="${Math.min(Number(line.returnableQuantity), Number(line.stock))}" value="1" disabled>` : '—'}</td><td>PKR ${money(line.purchaseRate)}</td></tr>`).join('') : '<tr><td colspan="7">Select a purchase invoice to view its products.</td></tr>';
    };
    const loadPurchase = async (selected) => {
      const { response, data } = await json(`/api/purchases/${selected.id}/returnable`);
      if (!response.ok) { message.textContent = data.message || 'Purchase could not be loaded.'; return; }
      purchase = data.purchase;
      lines = data.lines || [];
      message.textContent = '';
      render();
    };
    attachPurchaseSearch(input, results, loadPurchase);
    rows.addEventListener('change', (event) => {
      const checkbox = event.target.closest('[data-return-line]');
      if (!checkbox) return;
      const qty = rows.querySelector(`[data-return-qty="${checkbox.dataset.returnLine}"]`);
      if (qty) qty.disabled = !checkbox.checked;
    });
    root.querySelector('#savePurchaseReturn').addEventListener('click', async () => {
      if (!purchase) { message.textContent = 'Select a moved purchase invoice first.'; return; }
      const selected = [...rows.querySelectorAll('[data-return-line]:checked')].map((box) => ({ purchaseLineId: Number(box.dataset.returnLine), quantity: Number(rows.querySelector(`[data-return-qty="${box.dataset.returnLine}"]`).value) }));
      if (!selected.length) { message.textContent = 'Select at least one product to return.'; return; }
      const invalid = selected.some((line) => !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > Number(lines.find((item) => Number(item.purchaseLineId) === line.purchaseLineId)?.returnableQuantity || 0));
      if (invalid) { message.textContent = 'Enter a valid available return quantity.'; return; }
      const { response, data } = await json(`/api/purchases/${purchase.id}/return`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ returnDate: date.value, lines: selected }) });
      message.textContent = data.message || (response.ok ? 'Purchase return saved.' : 'Purchase return could not be saved.');
      if (response.ok) { purchase = null; lines = []; input.value = ''; render(); }
    });
    render();
  }

  async function showStockAdjustment() {
    showModule(`
      <div class="module-card remaining-module-card">
        <div class="module-card-head"><div><h2>Stock Adjustment</h2><p>Set the actual counted quantity; the system records the difference automatically.</p></div></div>
        <form id="stockAdjustmentForm" class="module-entry-form module-adjustment-form"><label class="ajax-field module-wide">Product<input id="adjustmentProductSearch" autocomplete="off" placeholder="Search product"><div id="adjustmentProductResults" class="ajax-results"></div><input name="productId" id="adjustmentProductId" type="hidden"></label><label>Current Qty.<input id="adjustmentCurrentQty" disabled></label><label>New Qty.<input name="newQuantity" id="adjustmentNewQty" type="number" min="0" step="1" required></label><label>Date<input name="adjustmentDate" id="adjustmentDate" type="date" required></label><label class="module-wide">Reason<input name="reason" placeholder="e.g. Physical stock count"></label><button>Save Adjustment</button><p id="stockAdjustmentMessage" class="form-error"></p></form>
        ${dataTable([{ label: 'No.' }, { label: 'Date' }, { label: 'Product' }, { label: 'Previous' }, { label: 'Change' }, { label: 'New Qty.' }, { label: 'Value Effect' }, { label: 'Reason' }], 'stockAdjustmentRows')}
      </div>
    `);
    const root = document.querySelector('#moduleView');
    const form = root.querySelector('#stockAdjustmentForm');
    const search = root.querySelector('#adjustmentProductSearch');
    const results = root.querySelector('#adjustmentProductResults');
    const productId = root.querySelector('#adjustmentProductId');
    const currentQty = root.querySelector('#adjustmentCurrentQty');
    const newQty = root.querySelector('#adjustmentNewQty');
    const rows = root.querySelector('#stockAdjustmentRows');
    const message = root.querySelector('#stockAdjustmentMessage');
    root.querySelector('#adjustmentDate').value = today();
    const load = async () => {
      const { response, data } = await json('/api/stock-adjustments');
      const items = response.ok ? data.items || [] : [];
      rows.innerHTML = items.length ? items.map((item) => `<tr><td>${esc(item.adjustment_no)}</td><td>${esc(item.adjustment_date)}</td><td>${esc(item.product_name)}</td><td>${number(item.previous_quantity)}</td><td><span class="${Number(item.change_quantity) < 0 ? 'module-debit' : 'module-credit'}">${Number(item.change_quantity) > 0 ? '+' : ''}${number(item.change_quantity)}</span></td><td><b>${number(item.new_quantity)}</b></td><td><span class="${Number(item.value_effect) < 0 ? 'module-debit' : 'module-credit'}">${Number(item.value_effect) > 0 ? '+' : ''}PKR ${money(item.value_effect)}</span></td><td>${esc(item.reason || '—')}</td></tr>`).join('') : '<tr><td colspan="8">No stock adjustment saved yet.</td></tr>';
    };
    attachAjaxProductSearch(search, results, false, (product) => {
      productId.value = product.id;
      search.value = product.name;
      currentQty.value = product.quantity;
      newQty.value = product.quantity;
      message.textContent = '';
    });
    search.addEventListener('input', () => { productId.value = ''; currentQty.value = ''; });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const { response, data } = await json('/api/stock-adjustments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(form))) });
      message.textContent = data.message || (response.ok ? 'Stock adjusted.' : 'Stock adjustment could not be saved.');
      if (response.ok) { form.reset(); productId.value = ''; currentQty.value = ''; root.querySelector('#adjustmentDate').value = today(); await load(); }
    });
    load();
  }

  function showStockExpiry() {
    showModule(`
      <div class="module-card remaining-module-card">
        <div class="module-card-head"><div><h2>Stock Expiry</h2><p>Maintain expiry dates against products. Leave a date empty when the item has no expiry.</p></div><button type="button" id="refreshExpiry">Refresh</button></div>
        ${dataTable([{ label: 'Product' }, { label: 'Category' }, { label: 'Qty.' }, { label: 'Expiry Date' }, { label: 'Action' }], 'stockExpiryRows')}
        <p id="stockExpiryMessage" class="form-error"></p>
      </div>
    `);
    const root = document.querySelector('#moduleView');
    const rows = root.querySelector('#stockExpiryRows');
    const message = root.querySelector('#stockExpiryMessage');
    const load = async () => {
      const { response, data } = await json('/api/module-data/stock-expiry');
      const items = response.ok ? data.items || [] : [];
      rows.innerHTML = items.length ? items.map((item) => `<tr><td><b>${esc(item.name)}</b></td><td>${esc(item.category_name || '—')}</td><td>${number(item.quantity)}</td><td><input class="module-date-input" data-expiry-input="${item.id}" type="date" value="${esc(item.expiry_date || '')}"></td><td><button type="button" class="table-action" data-save-expiry="${item.id}">Save Date</button></td></tr>`).join('') : '<tr><td colspan="5">No products found.</td></tr>';
    };
    root.querySelector('#refreshExpiry').addEventListener('click', load);
    rows.addEventListener('click', async (event) => {
      const button = event.target.closest('[data-save-expiry]');
      if (!button) return;
      const expiryDate = rows.querySelector(`[data-expiry-input="${button.dataset.saveExpiry}"]`).value;
      const { response, data } = await json(`/api/products/${button.dataset.saveExpiry}/expiry`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ expiryDate }) });
      message.textContent = data.message || (response.ok ? 'Expiry date saved.' : 'Expiry date could not be saved.');
      if (response.ok) await load();
    });
    load();
  }

  async function showCustomerCollections() {
    showModule(`
      <div class="module-card remaining-module-card">
        <div class="module-card-head"><div><h2>Customers Collections</h2><p>Receive a customer’s outstanding credit payment and apply it to oldest invoices first.</p></div></div>
        <form id="customerCollectionForm" class="module-entry-form module-collection-form"><label class="ajax-field module-wide">Customer<input id="collectionCustomerSearch" autocomplete="off" placeholder="Search customer with credit sale"><div id="collectionCustomerResults" class="ajax-results"></div><input name="customerId" id="collectionCustomerId" type="hidden"></label><label>Current Balance<input id="collectionCustomerBalance" disabled></label><label>Date<input name="collectionDate" id="collectionDate" type="date" required></label><label>Payment<select name="paymentType" id="collectionPaymentType"><option>Cash</option><option>Bank</option></select></label><label id="collectionBankWrap" class="hidden">Bank<select name="bankId" id="collectionBank"></select></label><label>Received (PKR)<input name="amount" type="number" min="0" step="0.01" value="0" required></label><label>Payment Less (PKR)<input name="discountAmount" type="number" min="0" step="0.01" value="0" required></label><label class="module-wide">Note<input name="note" placeholder="Optional"></label><button>Save Collection</button><p id="collectionMessage" class="form-error"></p></form>
        ${dataTable([{ label: 'No.' }, { label: 'Date' }, { label: 'Customer' }, { label: 'Payment' }, { label: 'Bank' }, { label: 'Received' }, { label: 'Payment Less' }, { label: 'Note' }, { label: 'Print' }], 'collectionRows')}
      </div>
    `);
    const root = document.querySelector('#moduleView');
    const form = root.querySelector('#customerCollectionForm');
    const search = root.querySelector('#collectionCustomerSearch');
    const results = root.querySelector('#collectionCustomerResults');
    const customerId = root.querySelector('#collectionCustomerId');
    const balance = root.querySelector('#collectionCustomerBalance');
    const paymentType = root.querySelector('#collectionPaymentType');
    const bankWrap = root.querySelector('#collectionBankWrap');
    const bank = root.querySelector('#collectionBank');
    const rows = root.querySelector('#collectionRows');
    const message = root.querySelector('#collectionMessage');
    root.querySelector('#collectionDate').value = today();
    const toggleBank = () => bankWrap.classList.toggle('hidden', paymentType.value !== 'Bank');
    const loadBanks = async () => {
      const { response, data } = await json('/api/banks');
      const banks = response.ok ? data.items || [] : [];
      bank.innerHTML = `<option value="">Select bank account</option>${banks.map((item) => `<option value="${item.id}">${esc(item.name)}</option>`).join('')}`;
    };
    const loadRows = async () => {
      const { response, data } = await json('/api/customer-collections');
      const items = response.ok ? data.items || [] : [];
      rows.innerHTML = items.length ? items.map((item) => `<tr><td>${esc(item.collection_no)}</td><td>${esc(item.collection_date)}</td><td>${esc(item.customer_name)}</td><td>${esc(item.payment_type)}</td><td>${esc(item.bank_name || '—')}</td><td><b>PKR ${money(item.amount)}</b></td><td>PKR ${money(item.discount_amount)}</td><td>${esc(item.note || '—')}</td><td><button type="button" class="table-action" data-print-collection="${esc(item.collection_no)}" data-print-date="${esc(item.collection_date)}" data-print-customer="${esc(item.customer_name)}" data-print-payment="${esc(item.payment_type)}" data-print-bank="${esc(item.bank_name || '—')}" data-print-amount="${Number(item.amount)}" data-print-less="${Number(item.discount_amount)}">Print</button></td></tr>`).join('') : '<tr><td colspan="9">No customer collection saved yet.</td></tr>';
      rows.querySelectorAll('[data-print-collection]').forEach((button) => button.addEventListener('click', () => { const w=window.open('', '_blank', 'width=700,height=700'); if(!w)return; const escPrint=(v)=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); w.document.write(`<title>Customer Collection ${escPrint(button.dataset.printCollection)}</title><h2>STOCKNEXA</h2><h3>Customer Collection Receipt</h3><p>Receipt No: ${escPrint(button.dataset.printCollection)}</p><p>Date: ${escPrint(button.dataset.printDate)}</p><p>Customer: ${escPrint(button.dataset.printCustomer)}</p><p>Payment: ${escPrint(button.dataset.printPayment)} (${escPrint(button.dataset.printBank)})</p><p>Payment Received: PKR ${money(button.dataset.printAmount)}</p><p>Payment Less: PKR ${money(button.dataset.printLess)}</p><hr><p>Net Credit Adjustment: PKR ${money(Number(button.dataset.printAmount)+Number(button.dataset.printLess))}</p>`); w.document.close(); w.focus(); w.print(); }));
    };
    attachAjaxCustomerSearch(search, results, async (customer) => {
      customerId.value = '';
      balance.value = '';
      if (!customer) return;
      const { response, data } = await json('/api/module-data/customer-history');
      const customerRow = response.ok ? (data.items || []).find((item) => Number(item.id) === Number(customer.id)) : null;
      const currentBalance = Number(customerRow?.balance_amount || 0);
      if (currentBalance <= 0.000001) {
        message.textContent = `${customer.name} has no outstanding credit balance.`;
        return;
      }
      search.value = customer.name;
      customerId.value = customer.id;
      balance.value = `PKR ${money(currentBalance)}`;
      message.textContent = '';
    });
    search.addEventListener('input', () => { customerId.value = ''; balance.value = ''; });
    paymentType.addEventListener('change', toggleBank);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const payload = Object.fromEntries(new FormData(form));
      if (payload.paymentType !== 'Bank') payload.bankId = null;
      const { response, data } = await json('/api/customer-collections', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      message.textContent = data.message || (response.ok ? 'Customer collection saved.' : 'Customer collection could not be saved.');
      if (response.ok) { form.reset(); customerId.value = ''; balance.value = ''; root.querySelector('#collectionDate').value = today(); paymentType.value = 'Cash'; toggleBank(); await loadRows(); }
    });
    await loadBanks();
    toggleBank();
    loadRows();
  }

  function showCustomerInvoiceReport() {
    showModule(`<div class="module-card remaining-module-card"><div class="module-card-head"><div><h2>Customer Invoice</h2><p>Find a customer's invoice number and the products they purchased.</p></div></div><form id="customerInvoiceFilter" class="module-filter module-report-filter"><label class="ajax-field module-report-filter-field">Customer<input id="customerInvoiceCustomerSearch" autocomplete="off" placeholder="Search customer"><div id="customerInvoiceCustomerResults" class="ajax-results"></div><input id="customerInvoiceCustomerId" type="hidden"></label><label>From Date<input id="customerInvoiceFrom" type="date"></label><label>To Date<input id="customerInvoiceTo" type="date"></label><label>Display<select id="customerInvoiceView"><option value="invoices">Only Invoices</option><option value="products">With Products</option></select></label><button>Search</button><button type="button" id="customerInvoiceClear">Clear</button></form><div id="customerInvoiceRows" class="module-data-table"></div></div>`);
    const root=document.querySelector('#moduleView'), form=root.querySelector('#customerInvoiceFilter'), customerId=root.querySelector('#customerInvoiceCustomerId'), search=root.querySelector('#customerInvoiceCustomerSearch'), results=root.querySelector('#customerInvoiceCustomerResults'), rows=root.querySelector('#customerInvoiceRows');
    attachAjaxCustomerSearch(search,results,(c)=>{customerId.value=c?.id||'';search.value=c?.name||'';});
    const load=async()=>{const q=new URLSearchParams();if(customerId.value)q.set('customerId',customerId.value);const from=root.querySelector('#customerInvoiceFrom').value,to=root.querySelector('#customerInvoiceTo').value;if(from)q.set('from',from);if(to)q.set('to',to);q.set('view',root.querySelector('#customerInvoiceView').value);rows.innerHTML='<p>Loading invoices…</p>';const {response,data}=await json('/api/module-data/customer-credit?'+q);const items=response.ok?data.items||[]:[];if(!items.length){rows.innerHTML='<p>No customer invoices found for these filters.</p>';return;}const view=q.get('view');rows.innerHTML=`<table><thead><tr><th>Invoice No.</th><th>Date</th><th>Customer</th><th>Total</th><th>Received</th><th>Balance</th>${view==='products'?'<th>Products</th>':''}<th>Print</th></tr></thead><tbody>${items.map(x=>`<tr><td>${esc(x.invoice_no)}</td><td>${esc(x.invoice_date)}</td><td>${esc(x.customer_name)}</td><td>PKR ${money(x.total_amount)}</td><td>PKR ${money(Number(x.cash_received)+Number(x.bank_received))}</td><td>PKR ${money(x.balance_amount)}</td>${view==='products'?`<td>${esc(x.products||'—')}</td>`:''}<td><a class="table-action" href="/api/sales/${Number(x.id)}/preview" target="_blank" rel="noopener">Print Invoice</a></td></tr>`).join('')}</tbody></table>`;};
    form.addEventListener('submit',e=>{e.preventDefault();load();});root.querySelector('#customerInvoiceClear').addEventListener('click',()=>{form.reset();customerId.value='';search.value='';load();});load();
  }

  function showUsers() {
    showModule(`
      <div class="module-card remaining-module-card">
        <div class="module-card-head"><div><h2>Users</h2><p>Add staff users and activate or deactivate their access.</p></div></div>
        <form id="userForm" class="module-entry-form module-user-form"><label>Full Name<input name="fullName" required></label><label>Username<input name="username" required></label><label>Password<input name="password" type="password" minlength="4" required></label><label>Role<select name="role"><option>Cashier</option><option>Manager</option><option>Admin</option></select></label><button>Add User</button><p id="userMessage" class="form-error"></p></form>
        ${dataTable([{ label: 'Name' }, { label: 'Username' }, { label: 'Role' }, { label: 'Status' }, { label: 'Action' }], 'userRows')}
      </div>
    `);
    const root = document.querySelector('#moduleView');
    const form = root.querySelector('#userForm');
    const rows = root.querySelector('#userRows');
    const message = root.querySelector('#userMessage');
    let users = [];
    const load = async () => {
      const { response, data } = await json('/api/users');
      users = response.ok ? data.items || [] : [];
      rows.innerHTML = users.length ? users.map((user) => `<tr><td><b>${esc(user.full_name)}</b></td><td>${esc(user.username)}</td><td>${esc(user.role)}</td><td><span class="module-badge ${Number(user.active) ? '' : 'module-badge-muted'}">${Number(user.active) ? 'Active' : 'Inactive'}</span></td><td><button type="button" class="table-action" data-edit-user="${user.id}">Edit</button><button type="button" class="table-action ${Number(user.active) ? 'delete-category' : ''}" data-toggle-user="${user.id}">${Number(user.active) ? 'Deactivate' : 'Activate'}</button></td></tr>`).join('') : '<tr><td colspan="5">No users found.</td></tr>';
    };
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const { response, data } = await json('/api/users', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(form))) });
      message.textContent = data.message || (response.ok ? 'User added.' : 'User could not be added.');
      if (response.ok) { form.reset(); await load(); }
    });
    rows.addEventListener('click', async (event) => {
      const button = event.target.closest('[data-edit-user],[data-toggle-user]');
      if (!button) return;
      const id = Number(button.dataset.editUser || button.dataset.toggleUser);
      const user = users.find((item) => Number(item.id) === id);
      if (!user) return;
      let payload;
      if (button.dataset.editUser) {
        const fullName = window.prompt('Full name', user.full_name);
        if (fullName === null) return;
        const username = window.prompt('Username', user.username);
        if (username === null) return;
        const role = window.prompt('Role: Admin, Manager or Cashier', user.role);
        if (role === null) return;
        const password = window.prompt('New password (leave blank to keep current)', '');
        if (password === null) return;
        payload = { fullName, username, role, password, active: Number(user.active) === 1 };
      } else {
        payload = { fullName: user.full_name, username: user.username, role: user.role, active: Number(user.active) !== 1 };
      }
      const { response, data } = await json(`/api/users/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      message.textContent = data.message || (response.ok ? 'User updated.' : 'User could not be updated.');
      if (response.ok) await load();
    });
    load();
  }

  function showUserPermissions() {
    showModule(`
      <div class="module-card remaining-module-card">
        <div class="module-card-head"><div><h2>User Permissions</h2><p>Choose which areas each staff user can access.</p></div></div>
        ${dataTable([{ label: 'User' }, { label: 'Sales' }, { label: 'Purchase' }, { label: 'Reports' }, { label: 'Setup' }, { label: 'Action' }], 'permissionRows')}
        <p id="permissionMessage" class="form-error"></p>
      </div>
    `);
    const root = document.querySelector('#moduleView');
    const rows = root.querySelector('#permissionRows');
    const message = root.querySelector('#permissionMessage');
    const load = async () => {
      const { response, data } = await json('/api/user-permissions');
      const items = response.ok ? data.items || [] : [];
      rows.innerHTML = items.length ? items.map((user) => `<tr data-permission-row="${user.id}"><td><b>${esc(user.full_name)}</b><small class="module-cell-note">${esc(user.role)}</small></td>${['sales', 'purchases', 'reports', 'setup'].map((key) => `<td><input type="checkbox" data-permission="${key}" ${Number(user[key]) ? 'checked' : ''}></td>`).join('')}<td><button type="button" class="table-action" data-save-permission="${user.id}">Save</button></td></tr>`).join('') : '<tr><td colspan="6">No users found.</td></tr>';
    };
    rows.addEventListener('click', async (event) => {
      const button = event.target.closest('[data-save-permission]');
      if (!button) return;
      const row = button.closest('[data-permission-row]');
      const payload = Object.fromEntries(['sales', 'purchases', 'reports', 'setup'].map((key) => [key, row.querySelector(`[data-permission="${key}"]`).checked]));
      const { response, data } = await json(`/api/user-permissions/${button.dataset.savePermission}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      message.textContent = data.message || (response.ok ? 'Permissions saved.' : 'Permissions could not be saved.');
    });
    load();
  }

  function showSettings() {
    showModule(`
      <div class="module-card remaining-module-card">
        <div class="module-card-head"><div><h2>Settings</h2><p>Set the defaults used by stock, purchase pricing and cash reports.</p></div></div>
        <form id="settingsForm" class="module-entry-form module-settings-form"><label>Low Stock Level<input name="lowStockLevel" type="number" min="0" step="1" required></label><label>Default Profit Average (%)<input name="defaultProfitPercent" type="number" min="0" step="0.01" required></label><label>Sale Rate Rounding Step (PKR)<input name="saleRoundingStep" type="number" min="1" step="1" required></label><label>Cash Opening Balance (PKR)<input name="cashOpeningBalance" type="number" step="0.01" required></label><button>Save Settings</button><p id="settingsMessage" class="form-error"></p></form>
      </div>
    `);
    const root = document.querySelector('#moduleView');
    const form = root.querySelector('#settingsForm');
    const message = root.querySelector('#settingsMessage');
    const load = async () => {
      const { response, data } = await json('/api/settings');
      if (!response.ok) { message.textContent = data.message || 'Settings could not be loaded.'; return; }
      const settings = data.settings || {};
      form.lowStockLevel.value = settings.low_stock_level ?? 5;
      form.defaultProfitPercent.value = settings.default_profit_percent ?? 0;
      form.saleRoundingStep.value = settings.sale_rounding_step ?? 100;
      form.cashOpeningBalance.value = settings.cash_opening_balance ?? 0;
    };
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const { response, data } = await json('/api/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(form))) });
      message.textContent = data.message || (response.ok ? 'Settings saved.' : 'Settings could not be saved.');
      if (response.ok) {
        try { window.localStorage.setItem('de-mobiles-purchase-profit-average', String(form.defaultProfitPercent.value)); } catch {}
      }
    });
    load();
  }


  async function showCustomerSaleHistory(){
    showModule(`<div class="module-card remaining-module-card customer-history-page">
      <div class="module-card-head"><div><h2>Customer Sale History</h2><p>Search a customer and click their row to expand invoice details directly underneath.</p></div></div>
      <div id="customerHistoryListView">
        <label class="customer-history-search-label" for="customerHistorySearch">Search Customer</label>
        <input id="customerHistorySearch" class="customer-history-search" type="search" autocomplete="off" placeholder="Type customer name or phone to search…">
        <div class="data-table module-data-table"><table><thead><tr><th>Customer</th><th>Phone</th><th>Invoices</th><th>Sales</th><th>Received</th><th>Balance</th></tr></thead><tbody id="customerHistoryRows"><tr><td colspan="6">Loading customers…</td></tr></tbody></table></div>
      </div>
    </div>`);
    const root=document.querySelector('#moduleView');
    const search=root.querySelector('#customerHistorySearch'), rows=root.querySelector('#customerHistoryRows');
    let customers=[]; let selectedCustomerId=null; const invoiceCache=new Map(); const loadingInvoices=new Set();
    const renderInvoiceDetails=(customerId)=>{
      const items=invoiceCache.get(Number(customerId))||[];
      return `<div class="customer-history-inline-head"><strong>Invoice History</strong><label class="customer-invoices-toggle"><input type="checkbox" data-invoices-toggle="${Number(customerId)}" checked> Invoices</label></div><div class="customer-history-inline-invoices" data-invoice-list="${Number(customerId)}"><div class="data-table module-data-table"><table><thead><tr><th>Invoice</th><th>Date</th><th>Total</th><th>Cash Received</th><th>Bank Received</th><th>Balance</th><th>Details</th></tr></thead><tbody>${items.length?items.map(x=>`<tr><td>${esc(x.invoice_no)}</td><td>${esc(x.invoice_date)}</td><td>PKR ${money(x.total_amount)}</td><td>PKR ${money(x.cash_received)}</td><td>PKR ${money(x.bank_received)}</td><td>PKR ${money(x.balance_amount)}</td><td><button type="button" class="table-action" data-sale-slip="${Number(x.id)}">Open Invoice</button></td></tr>`).join(''):'<tr><td colspan="7">No invoices found for this customer.</td></tr>'}</tbody></table></div></div>`;
    };
    const renderCustomers=()=>{
      const q=search.value.trim().toLowerCase();
      const list=customers.filter(x=>!q||String(x.name||'').toLowerCase().includes(q)||String(x.phone||'').toLowerCase().includes(q));
      rows.innerHTML=list.length?list.map(x=>{
        const id=Number(x.id),expanded=selectedCustomerId===id;
        return `<tr class="customer-history-row ${expanded?'customer-history-row-selected':''}" tabindex="0" role="button" aria-expanded="${expanded}" data-customer-id="${id}"><td><button type="button" class="table-link" data-select-customer="${id}">${esc(x.name)}</button></td><td>${esc(x.phone||'—')}</td><td>${number(x.invoice_count)}</td><td>PKR ${money(x.sale_amount)}</td><td>PKR ${money(x.received_amount)}</td><td>PKR ${money(x.balance_amount)}</td></tr>${expanded?`<tr class="customer-history-inline-row" data-customer-invoices-row="${id}"><td colspan="6">${loadingInvoices.has(id)?'<p class="customer-history-loading">Loading invoices…</p>':renderInvoiceDetails(id)}</td></tr>`:''}`;
      }).join(''):'<tr><td colspan="6">No matching customers.</td></tr>';
    };
    const selectCustomer=async id=>{
      const n=Number(id); if(!customers.some(x=>Number(x.id)===n))return;
      selectedCustomerId=selectedCustomerId===n?null:n;
      renderCustomers();
      if(selectedCustomerId!==n||invoiceCache.has(n)||loadingInvoices.has(n))return;
      loadingInvoices.add(n);renderCustomers();
      const {response,data}=await json(`/api/customers/${n}/sale-history`);
      loadingInvoices.delete(n);
      if(!response.ok){invoiceCache.set(n,[]);renderCustomers();const cell=rows.querySelector(`[data-customer-invoices-row="${n}"] td`);if(cell)cell.innerHTML=`<p>${esc(data.message||'Could not load invoices.')}</p>`;return;}
      invoiceCache.set(n,data.items||[]);renderCustomers();
    };
    const load=async()=>{const {response,data}=await json('/api/module-data/customer-history');if(!response.ok){rows.innerHTML=`<tr><td colspan="6">${esc(data.message||'Could not load customers.')}</td></tr>`;return;}customers=data.items||[];renderCustomers();};
    search.addEventListener('input',renderCustomers);
    rows.addEventListener('click',e=>{
      const toggle=e.target.closest('[data-invoices-toggle]');
      if(toggle){const list=rows.querySelector(`[data-invoice-list="${Number(toggle.dataset.invoicesToggle)}"]`);if(list)list.classList.toggle('hidden',!toggle.checked);return;}
      const invoice=e.target.closest('[data-sale-slip]');if(invoice){window.open(`/api/sales/${Number(invoice.dataset.saleSlip)}/preview`,'_blank','noopener');return;}
      const row=e.target.closest('[data-customer-id]');const btn=e.target.closest('[data-select-customer]');const id=btn?.dataset.selectCustomer||row?.dataset.customerId;if(id)selectCustomer(Number(id));
    });
    rows.addEventListener('keydown',e=>{if(e.target.closest('button,input'))return;if(e.key==='Enter'||e.key===' '){const row=e.target.closest('[data-customer-id]');if(row){e.preventDefault();selectCustomer(Number(row.dataset.customerId));}}});
    load();
  }

  async function showCustomerInvoices(customerId){const root=document.querySelector('#moduleView');let panel=root.querySelector('#customerInvoiceDetails');if(!panel){panel=document.createElement('div');panel.id='customerInvoiceDetails';panel.className='module-card customer-invoice-details';root.appendChild(panel)}panel.innerHTML='<p>Loading customer invoices…</p>';const {response,data}=await json(`/api/customers/${customerId}/sale-history`);if(!response.ok){panel.innerHTML=`<p>${esc(data.message||'Could not load invoices.')}</p>`;return}panel.innerHTML=`<div class="module-card-head"><div><h3>${esc(data.customer.name)} — Invoice History</h3><p>${esc(data.customer.phone||'')}</p></div><button type="button" id="closeCustomerInvoices">Close</button></div><div class="data-table module-data-table"><table><thead><tr><th>Invoice</th><th>Date</th><th>Total</th><th>Cash</th><th>Bank</th><th>Balance</th><th>Action</th></tr></thead><tbody>${data.items.length?data.items.map(x=>`<tr><td>${esc(x.invoice_no)}</td><td>${esc(x.invoice_date)}</td><td>PKR ${money(x.total_amount)}</td><td>PKR ${money(x.cash_received)}</td><td>PKR ${money(x.bank_received)}</td><td>PKR ${money(x.balance_amount)}</td><td><button class="table-action" data-sale-slip="${x.id}">Open Invoice</button></td></tr>`).join(''):'<tr><td colspan="7">No invoices found for this customer.</td></tr>'}</tbody></table></div>`;panel.querySelector('#closeCustomerInvoices').addEventListener('click',()=>panel.remove());panel.addEventListener('click',e=>{const b=e.target.closest('[data-sale-slip]');if(b)window.open(`/api/sales/${Number(b.dataset.saleSlip)}/preview`,'_blank')});}
  async function printPurchaseReturn(id){const {response,data}=await json(`/api/purchase-returns/${id}`);if(!response.ok){alert(data.message||'Could not open return invoice.');return}const r=data.item;const w=window.open('','_blank');if(!w){alert('Please allow pop-ups to print the return invoice.');return}w.document.write(`<html><head><title>${esc(r.return_no)}</title><style>body{font:14px Arial;padding:28px;color:#172d39}h1{font-size:22px}table{border-collapse:collapse;width:100%;margin-top:18px}th,td{border:1px solid #aaa;padding:8px;text-align:left}.total{text-align:right;font-size:18px;margin-top:18px}</style></head><body><h1>Purchase Return Invoice</h1><p><b>Return No:</b> ${esc(r.return_no)} &nbsp; <b>Date:</b> ${esc(r.return_date)}</p><p><b>Original Purchase:</b> ${esc(r.purchase_invoice_no)} &nbsp; <b>Supplier:</b> ${esc(r.supplier_name)}</p><table><thead><tr><th>Product</th><th>Qty</th><th>Rate</th><th>Total</th></tr></thead><tbody>${r.lines.map(x=>`<tr><td>${esc(x.product_name)}</td><td>${x.quantity}</td><td>${money(x.purchase_rate)}</td><td>${money(x.line_total)}</td></tr>`).join('')}</tbody></table><p class="total"><b>Total Return: PKR ${money(r.total_amount)}</b></p><script>window.onload=()=>window.print()<\/script></body></html>`);w.document.close();}

  async function showCapital(){showModule(`<div class="module-card remaining-module-card"><div class="module-card-head"><div><h2>Capital Contributions</h2><p>Record owner capital introduced into the business. Entries affect cash/bank and equity, not profit.</p></div></div><form id="capitalForm" class="module-entry-form"><label>Date<input name="date" type="date" value="${today()}" required></label><label>Amount (PKR)<input name="amount" type="number" min="0.01" step="0.01" required></label><label>Payment Type<select name="paymentType"><option>Cash</option><option>Bank</option></select></label><label id="capitalBankWrap" class="hidden">Bank<select name="bankId" id="capitalBank"><option value="">Select bank</option></select></label><label class="module-wide">Note<input name="note" maxlength="500"></label><button>Save Capital</button><p id="capitalMessage" class="form-error"></p></form><div id="capitalTotal" class="module-summary"></div>${dataTable([{label:'Date',key:'contribution_date'},{label:'Amount',key:'amount',format:'money'},{label:'Payment',key:'payment_type'},{label:'Bank',key:'bank_name'},{label:'Note',key:'note'},{label:'Action',value:x=>`<button class="table-action delete-category" data-delete-capital="${x.id}">Delete</button>`}],'capitalRows')}</div>`);const root=document.querySelector('#moduleView'),form=root.querySelector('#capitalForm');const banks=await json('/api/banks');(banks.data.items||[]).filter(x=>x.is_active).forEach(x=>form.bankId.add(new Option(x.name,x.id)));form.paymentType.addEventListener('change',()=>root.querySelector('#capitalBankWrap').classList.toggle('hidden',form.paymentType.value!=='Bank'));const load=async()=>{const {data}=await json('/api/capital-contributions');root.querySelector('#capitalTotal').textContent=`Total Capital Introduced: PKR ${money(data.total)}`;root.querySelector('#capitalRows').innerHTML=(data.items||[]).map(x=>`<tr><td>${esc(x.contribution_date)}</td><td>PKR ${money(x.amount)}</td><td>${esc(x.payment_type)}</td><td>${esc(x.bank_name||'—')}</td><td>${esc(x.note||'—')}</td><td><button class="table-action delete-category" data-delete-capital="${x.id}">Delete</button></td></tr>`).join('')||'<tr><td colspan="6">No capital entries.</td></tr>'};form.addEventListener('submit',async e=>{e.preventDefault();const fd=new FormData(form);const {response,data}=await json('/api/capital-contributions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({date:fd.get('date'),amount:fd.get('amount'),paymentType:fd.get('paymentType'),bankId:fd.get('bankId'),note:fd.get('note')})});root.querySelector('#capitalMessage').textContent=data.message||'Saved';if(response.ok){form.reset();form.date.value=today();load()}});root.addEventListener('click',async e=>{const b=e.target.closest('[data-delete-capital]');if(!b)return;if(!confirm('Delete this capital entry?'))return;await json(`/api/capital-contributions/${b.dataset.deleteCapital}`,{method:'DELETE'});load()});load();}
  async function showReplacement(){
    showModule(`<div class="module-card remaining-module-card"><div class="module-card-head"><div><h2>Product Replacement</h2><p>Choose the original sale invoice and products. The returned product is added to stock and the replacement product is deducted.</p></div></div><form id="replacementForm" class="module-entry-form"><label>Replacement Date<input name="date" type="date" value="${today()}" required></label><label class="ajax-field">Original Sale Invoice<input id="replacementSaleSearch" autocomplete="off" placeholder="Search invoice or customer" required><input name="saleId" id="replacementSaleId" type="hidden"><div id="replacementSaleResults" class="ajax-results"></div></label><label class="ajax-field">Returned Product<input id="replacementOldSearch" autocomplete="off" placeholder="Search product sold" required><input name="returnedProductId" id="replacementOldId" type="hidden"><div id="replacementOldResults" class="ajax-results"></div></label><label class="ajax-field">Replacement Product<input id="replacementNewSearch" autocomplete="off" placeholder="Search product to issue" required><input name="replacementProductId" id="replacementNewId" type="hidden"><div id="replacementNewResults" class="ajax-results"></div></label><label>Quantity<input name="quantity" type="number" min="1" step="1" required></label><label class="module-wide">Note<input name="note" maxlength="500"></label><button>Save Replacement</button><p id="replacementMessage" class="form-error"></p></form><h3>Replacement History</h3>${dataTable([{label:'Replacement No.',key:'replacement_no'},{label:'Date',key:'replacement_date'},{label:'Sale Invoice',key:'invoice_no'},{label:'Customer',key:'customer_name'},{label:'Returned Product',key:'returned_product_name'},{label:'Replacement Product',key:'replacement_product_name'},{label:'Qty.',key:'quantity',format:'number'},{label:'Note',key:'note'}],'replacementRows')}</div>`);
    const root=document.querySelector('#moduleView'),form=root.querySelector('#replacementForm');
    const wireSearch=(inputId,resultsId,hiddenId,endpoint,render)=>{const input=root.querySelector(inputId),results=root.querySelector(resultsId),hidden=root.querySelector(hiddenId);let timer;input.addEventListener('input',()=>{hidden.value='';clearTimeout(timer);timer=setTimeout(async()=>{const q=input.value.trim();if(!q){results.innerHTML='';return}const {data}=await json(`${endpoint}${encodeURIComponent(q)}`);results.innerHTML=(data.items||[]).map(render).join('')||'<div class="ajax-empty">No matching record</div>';},160)});results.addEventListener('click',e=>{const b=e.target.closest('[data-id]');if(!b)return;hidden.value=b.dataset.id;input.value=b.dataset.label;results.innerHTML='';});};
    wireSearch('#replacementSaleSearch','#replacementSaleResults','#replacementSaleId','/api/sales?q=',x=>`<button type="button" class="ajax-result" data-id="${x.id}" data-label="${esc(x.invoice_no+' — '+x.customer_name)}"><b>${esc(x.invoice_no)}</b><small>${esc(x.customer_name)} · ${esc(x.invoice_date||'')}</small></button>`);
    wireSearch('#replacementOldSearch','#replacementOldResults','#replacementOldId','/api/products/search?q=',x=>`<button type="button" class="ajax-result" data-id="${x.id}" data-label="${esc(x.name)}"><b>${esc(x.name)}</b><small>Available stock: ${number(x.quantity)}</small></button>`);
    wireSearch('#replacementNewSearch','#replacementNewResults','#replacementNewId','/api/products/search?q=',x=>`<button type="button" class="ajax-result" data-id="${x.id}" data-label="${esc(x.name)}"><b>${esc(x.name)}</b><small>Available stock: ${number(x.quantity)}</small></button>`);
    const load=async()=>{const {data}=await json('/api/replacements');root.querySelector('#replacementRows').innerHTML=(data.items||[]).map(x=>`<tr>${[x.replacement_no,x.replacement_date,x.invoice_no,x.customer_name,x.returned_product_name,x.replacement_product_name,x.quantity,x.note].map(v=>`<td>${esc(v??'—')}</td>`).join('')}</tr>`).join('')||'<tr><td colspan="8">No replacements recorded.</td></tr>'};
    form.addEventListener('submit',async e=>{e.preventDefault();if(!form.saleId.value||!form.returnedProductId.value||!form.replacementProductId.value){root.querySelector('#replacementMessage').textContent='Select invoice and both products from the search suggestions.';return}const fd=new FormData(form);const {response,data}=await json('/api/replacements',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(fd))});root.querySelector('#replacementMessage').textContent=data.message||'Could not save replacement.';if(response.ok){form.reset();form.date.value=today();root.querySelectorAll('#replacementSaleId,#replacementOldId,#replacementNewId').forEach(x=>x.value='');load()}});load();}


  async function showAccountingSetup(){
    showModule(`<div class="module-card remaining-module-card"><div class="module-card-head"><div><h2>Accounting Setup & Opening Balances</h2><p>Enter balances as of one cut-off date. Any net opening difference is transparently posted to Opening Balance Equity.</p></div></div><form id="openingBalanceForm" class="module-entry-form"><label>Opening Date<input type="date" name="openingDate" required></label><div class="module-wide"><table class="data-table"><thead><tr><th>Account</th><th>Side</th><th>Amount (PKR)</th><th>Note</th></tr></thead><tbody id="openingBalanceRows"></tbody></table></div><button>Save Opening Balances</button><p id="openingBalanceMessage" class="form-error"></p></form><p>Transactions on or before the opening date are treated as prior-period activity and are not re-posted from POS source records. Reconcile to bank statements and signed customer/supplier ledgers before relying on reports.</p></div>`);
    const root=document.querySelector('#moduleView'),form=root.querySelector('#openingBalanceForm');const accounts=[['CASH','Cash in Hand'],['BANK','Bank Accounts'],['AR','Accounts Receivable'],['ALLOWANCE_AR','Allowance for Doubtful Receivables'],['INVENTORY','Inventory'],['FIXED_ASSET','Shop Assets'],['ACCUM_DEPRECIATION','Accumulated Depreciation'],['AP','Accounts Payable'],['TAX_PAYABLE','Tax Payable'],['CAPITAL','Owner Capital'],['RETAINED_EARNINGS','Retained Earnings'],['DRAWINGS','Owner Drawings']];const {data}=await json('/api/accounting/opening-balances');form.openingDate.value=data.openingDate||today();const saved=Object.fromEntries((data.items||[]).map(x=>[x.account_code,x]));const normalSide={CASH:'Debit',BANK:'Debit',AR:'Debit',ALLOWANCE_AR:'Credit',INVENTORY:'Debit',FIXED_ASSET:'Debit',ACCUM_DEPRECIATION:'Credit',AP:'Credit',TAX_PAYABLE:'Credit',CAPITAL:'Credit',RETAINED_EARNINGS:'Credit',DRAWINGS:'Debit'};root.querySelector('#openingBalanceRows').innerHTML=accounts.map(([code,name])=>{const x=saved[code]||{};const side=x.side||normalSide[code]||'Debit';return `<tr><td>${esc(name)}</td><td><select data-ob-side="${code}"><option ${side==='Debit'?'selected':''}>Debit</option><option ${side==='Credit'?'selected':''}>Credit</option></select></td><td><input data-ob-amount="${code}" type="number" min="0" step="0.01" value="${Number(x.amount||0)}"></td><td><input data-ob-note="${code}" value="${esc(x.note||'')}"></td></tr>`}).join('');form.addEventListener('submit',async e=>{e.preventDefault();const items=accounts.map(([code])=>({account_code:code,side:root.querySelector(`[data-ob-side="${code}"]`).value,amount:root.querySelector(`[data-ob-amount="${code}"]`).value,note:root.querySelector(`[data-ob-note="${code}"]`).value}));const {response,data}=await json('/api/accounting/opening-balances',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({openingDate:form.openingDate.value,items})});root.querySelector('#openingBalanceMessage').textContent=data.message||'Saved';});
  }
  async function showInventoryValuation(){
    showModule(`<div class="module-card remaining-module-card"><div class="module-card-head"><div><h2>Inventory Valuation</h2><p>Confirm physical quantity and unit cost for each product. A valuation is verified only when counted quantity matches current stock.</p></div></div><div id="inventoryValuationSummary" class="module-summary"></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Product</th><th>Current Qty.</th><th>Counted Qty.</th><th>Unit Cost</th><th>Stock Value</th><th>Date</th><th>Note</th><th>Action</th></tr></thead><tbody id="inventoryValuationRows"></tbody></table></div></div>`);const root=document.querySelector('#moduleView');const load=async()=>{const {data}=await json('/api/accounting/inventory-valuation');root.querySelector('#inventoryValuationSummary').textContent=`Stock value: PKR ${money(data.summary.stockValue)} · Products needing verification: ${data.summary.unverified}`;root.querySelector('#inventoryValuationRows').innerHTML=(data.items||[]).map(x=>`<tr><td>${esc(x.name)}</td><td>${x.quantity}</td><td><input type="number" min="0" step="1" value="${x.counted_quantity??x.quantity}" data-iv-qty="${x.product_id}" style="width:80px"></td><td><input type="number" min="0" step="0.01" value="${x.unit_cost}" data-iv-cost="${x.product_id}" style="width:100px"></td><td>PKR ${money(x.stock_value)}</td><td><input type="date" value="${x.valuation_date||today()}" data-iv-date="${x.product_id}"></td><td><input value="${esc(x.note||'')}" data-iv-note="${x.product_id}"></td><td><button class="table-action" data-save-iv="${x.product_id}">Save</button> ${x.verified?'Verified':'Unverified'}</td></tr>`).join('')||'<tr><td colspan="8">No products found.</td></tr>'};root.addEventListener('click',async e=>{const b=e.target.closest('[data-save-iv]');if(!b)return;const id=b.dataset.saveIv;const {response,data}=await json(`/api/accounting/inventory-valuation/${id}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({countedQuantity:root.querySelector(`[data-iv-qty="${id}"]`).value,unitCost:root.querySelector(`[data-iv-cost="${id}"]`).value,valuationDate:root.querySelector(`[data-iv-date="${id}"]`).value,note:root.querySelector(`[data-iv-note="${id}"]`).value})});alert(data.message||'Saved');if(response.ok)load()});load();
  }
  async function showGeneralLedger(){
    showModule(`<div class="module-card remaining-module-card"><div class="module-card-head"><div><h2>General Ledger</h2><p>Double-entry journal lines from POS transactions and opening balances. Unbalanced source transactions are excluded for reconciliation.</p></div><button id="exportLedgerCsv" type="button">Export CSV</button></div><div id="ledgerSummary" class="module-summary"></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Date</th><th>Reference</th><th>Description</th><th>Account</th><th>Debit</th><th>Credit</th></tr></thead><tbody id="ledgerRows"></tbody></table></div></div>`);const {data}=await json('/api/accounting/ledger');const root=document.querySelector('#moduleView');root.querySelector('#ledgerSummary').textContent=`Opening date: ${data.summary.openingDate} · Journals: ${data.summary.journals} · Debit: PKR ${money(data.summary.debit)} · Credit: PKR ${money(data.summary.credit)} · Difference: PKR ${money(data.summary.difference)}`;root.querySelector('#ledgerRows').innerHTML=(data.items||[]).map(x=>`<tr><td>${esc(x.journal_date)}</td><td>${esc(x.reference)}</td><td>${esc(x.description)}</td><td>${esc(x.account_name)}</td><td>${money(x.debit)}</td><td>${money(x.credit)}</td></tr>`).join('')||'<tr><td colspan="6">No journal entries yet.</td></tr>';root.querySelector('#exportLedgerCsv').onclick=()=>{const csv=[['Date','Reference','Description','Account','Debit','Credit'],...(data.items||[]).map(x=>[x.journal_date,x.reference,x.description,x.account_name,x.debit,x.credit])].map(r=>r.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.download='general-ledger.csv';a.click();URL.revokeObjectURL(a.href)};
  }

  async function showPartyOpeningBalances(){
    showModule(`<div class="module-card remaining-module-card"><div class="module-card-head"><div><h2>Customer / Supplier Opening Balances</h2><p>Enter each customer's receivable (normally Debit) and each supplier's payable (normally Credit) as of the accounting opening date. These details do not post twice to the general ledger; compare their totals with aggregate AR/AP.</p></div><button type="button" id="savePartyOpenings">Save Opening Balances</button></div><div id="partyOpeningSummary" class="module-summary"></div><div id="partyOpeningRows" class="table-wrap"></div><p id="partyOpeningMessage" class="form-error"></p></div>`);const root=document.querySelector('#moduleView');const load=async()=>{const {data}=await json('/api/accounting/party-openings');root.querySelector('#partyOpeningSummary').textContent=`Customers: ${data.summary.customers} · Suppliers: ${data.summary.suppliers} · Customer debit total: PKR ${money(data.summary.customerDebit)} · Supplier credit total: PKR ${money(data.summary.supplierCredit)}`;root.querySelector('#partyOpeningRows').innerHTML=`<table class="data-table"><thead><tr><th>Type</th><th>Name</th><th>Phone</th><th>Side</th><th>Opening Amount (PKR)</th><th>Note</th></tr></thead><tbody>${(data.items||[]).map(x=>`<tr data-party-row="${x.party_type}:${x.party_id}"><td>${esc(x.party_type)}</td><td>${esc(x.name)}</td><td>${esc(x.phone||'')}</td><td><select data-party-side><option ${x.side==='Debit'?'selected':''}>Debit</option><option ${x.side==='Credit'?'selected':''}>Credit</option></select></td><td><input data-party-amount type="number" min="0" step="0.01" value="${Number(x.amount||0)}" style="width:130px"></td><td><input data-party-note maxlength="250" value="${esc(x.note||'')}" style="min-width:180px"></td></tr>`).join('')||'<tr><td colspan="6">No customers or suppliers found.</td></tr>'}</tbody></table>`};root.querySelector('#savePartyOpenings').addEventListener('click',async()=>{const items=[...root.querySelectorAll('[data-party-row]')].map(tr=>{const [party_type,party_id]=tr.dataset.partyRow.split(':');return {party_type,party_id:Number(party_id),side:tr.querySelector('[data-party-side]').value,amount:tr.querySelector('[data-party-amount]').value,note:tr.querySelector('[data-party-note]').value}});const {response,data}=await json('/api/accounting/party-openings',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({items})});root.querySelector('#partyOpeningMessage').textContent=data.message||'Saved';if(response.ok)load()});load();
  }

  async function showAccountingControl(page){
    if(page==='Bank Reconciliation'){
      showModule(`<div class="module-card remaining-module-card"><div class="module-card-head"><div><h2>Bank Reconciliation</h2><p>Compare your bank statement closing balance with the POS book balance up to the statement date. A difference is not auto-adjusted.</p></div></div><form id="bankRecForm" class="module-entry-form"><label>Bank Account<select name="bankId" required><option value="">Select bank</option></select></label><label>Statement Date<input name="statementDate" type="date" value="${today()}" required></label><label>Statement Closing Balance (PKR)<input name="statementBalance" type="number" step="0.01" required></label><label class="module-wide">Note<input name="note" maxlength="500" placeholder="Outstanding cheque, bank fee, deposit in transit…"></label><button>Reconcile Statement</button><p id="bankRecMessage" class="form-error"></p></form><div id="bankRecRows" class="table-wrap"></div></div>`);
      const root=document.querySelector('#moduleView'),form=root.querySelector('#bankRecForm');const {data:banks}=await json('/api/banks?includeInactive=1');(banks.items||[]).forEach(b=>form.bankId.add(new Option(`${b.name}${b.is_active?'':' (inactive)'}`,b.id)));const load=async()=>{const {data}=await json('/api/accounting/bank-reconciliations');root.querySelector('#bankRecRows').innerHTML=`<table class="data-table"><thead><tr><th>Date</th><th>Bank</th><th>Statement</th><th>Book Balance</th><th>Difference</th><th>Status</th><th>Note</th></tr></thead><tbody>${(data.items||[]).map(x=>`<tr><td>${esc(x.statement_date)}</td><td>${esc(x.bank_name)}</td><td>PKR ${money(x.statement_balance)}</td><td>PKR ${money(x.book_balance)}</td><td>PKR ${money(x.difference)}</td><td>${esc(x.status)}</td><td>${esc(x.note||'')}</td></tr>`).join('')||'<tr><td colspan="7">No reconciliation history.</td></tr>'}</tbody></table>`};form.addEventListener('submit',async e=>{e.preventDefault();const fd=new FormData(form);const {response,data}=await json('/api/accounting/bank-reconciliations',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({bankId:fd.get('bankId'),statementDate:fd.get('statementDate'),statementBalance:fd.get('statementBalance'),note:fd.get('note')})});root.querySelector('#bankRecMessage').textContent=data.message||'Saved';if(response.ok)load()});load();return true;
    }
    if(page==='Asset Depreciation'){
      showModule(`<div class="module-card remaining-module-card"><div class="module-card-head"><div><h2>Asset Depreciation</h2><p>Post manual depreciation or configure an automatic straight-line schedule. Confirm useful life and method with your accountant.</p></div></div><form id="deprForm" class="module-entry-form"><label>Date<input name="date" type="date" value="${today()}" required></label><label>Amount (PKR)<input name="amount" type="number" min="0.01" step="0.01" required></label><label>Asset (optional)<select name="assetId"><option value="">General / not linked</option></select></label><label class="module-wide">Note<input name="note" maxlength="500" placeholder="Asset, period and depreciation method"></label><button>Post Depreciation</button><p id="deprMessage" class="form-error"></p></form><h3>Automatic Straight-Line Schedules</h3><p>Set useful life and salvage value for each asset. New monthly entries are generated through the latest completed month-end; review the schedule with your accountant.</p><div id="deprProfiles" class="table-wrap"></div><div id="deprRows" class="table-wrap"></div></div>`);const root=document.querySelector('#moduleView'),form=root.querySelector('#deprForm');const {data:assets}=await json('/api/shop-assets');(assets.items||[]).forEach(a=>form.assetId.add(new Option(`${a.asset_name} — PKR ${money(a.amount)}`,a.id)));const load=async()=>{const {data}=await json('/api/accounting/depreciation');root.querySelector('#deprRows').innerHTML=`<p class="module-summary">Total depreciation posted: PKR ${money(data.total)}</p><table class="data-table"><thead><tr><th>Date</th><th>Asset</th><th>Amount</th><th>Source</th><th>Note</th></tr></thead><tbody>${(data.items||[]).map(x=>`<tr><td>${esc(x.depreciation_date)}</td><td>${esc(x.asset_name||'—')}</td><td>PKR ${money(x.amount)}</td><td>${x.auto_generated?'Automatic':'Manual'}</td><td>${esc(x.note||'')}</td></tr>`).join('')||'<tr><td colspan="5">No depreciation entries.</td></tr>'}</tbody></table>`;const {data:profiles}=await json('/api/accounting/depreciation/profiles');root.querySelector('#deprProfiles').innerHTML=`<table class="data-table"><thead><tr><th>Asset</th><th>Cost</th><th>Life (months)</th><th>Salvage Value</th><th>Schedule Start</th><th>Accumulated at Opening</th><th>Action</th></tr></thead><tbody>${(profiles.items||[]).map(x=>`<tr data-depr-profile="${x.asset_id}"><td>${esc(x.asset_name)}</td><td>PKR ${money(x.asset_cost)}</td><td><input data-life type="number" min="1" step="1" value="${x.useful_life_months||36}" style="width:85px"></td><td><input data-salvage type="number" min="0" step="0.01" value="${x.salvage_value||0}" style="width:100px"></td><td><input data-start type="date" value="${esc(x.start_date||x.asset_date||today())}"></td><td><input data-opening-accum type="number" min="0" step="0.01" value="${x.opening_accumulated||0}" style="width:110px"></td><td><button type="button" class="table-action" data-save-depr-profile="${x.asset_id}">Save Schedule</button></td></tr>`).join('')||'<tr><td colspan="7">No assets found. Add a shop asset first.</td></tr>'}</tbody></table>`};form.addEventListener('submit',async e=>{e.preventDefault();const fd=new FormData(form);const {response,data}=await json('/api/accounting/depreciation',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({date:fd.get('date'),amount:fd.get('amount'),assetId:fd.get('assetId'),note:fd.get('note')})});root.querySelector('#deprMessage').textContent=data.message||'Saved';if(response.ok)load()});root.addEventListener('click',async e=>{const b=e.target.closest('[data-save-depr-profile]');if(!b)return;const tr=b.closest('[data-depr-profile]');const {response,data}=await json(`/api/accounting/depreciation/profiles/${b.dataset.saveDeprProfile}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({usefulLifeMonths:tr.querySelector('[data-life]').value,salvageValue:tr.querySelector('[data-salvage]').value,startDate:tr.querySelector('[data-start]').value,openingAccumulated:tr.querySelector('[data-opening-accum]').value})});root.querySelector('#deprMessage').textContent=data.message||'Saved';if(response.ok)load()});load();return true;
    }
    if(page==='Bad Debt Provision'){
      showModule(`<div class="module-card remaining-module-card"><div class="module-card-head"><div><h2>Bad Debt Provision</h2><p>Record an allowance for doubtful customer balances. This is a provision, not a customer payment or write-off.</p></div></div><form id="badDebtForm" class="module-entry-form"><label>Date<input name="date" type="date" value="${today()}" required></label><label>Amount (PKR)<input name="amount" type="number" min="0.01" step="0.01" required></label><label>Customer ID (optional)<input name="customerId" type="number" min="1" step="1" placeholder="Customer ID"></label><label class="module-wide">Note<input name="note" maxlength="500" placeholder="Reason and supporting details"></label><button>Post Provision</button><p id="badDebtMessage" class="form-error"></p></form><div id="badDebtRows" class="table-wrap"></div></div>`);const root=document.querySelector('#moduleView'),form=root.querySelector('#badDebtForm');const load=async()=>{const {data}=await json('/api/accounting/bad-debt');root.querySelector('#badDebtRows').innerHTML=`<p class="module-summary">Total provision: PKR ${money(data.total)}</p><table class="data-table"><thead><tr><th>Date</th><th>Customer</th><th>Amount</th><th>Note</th></tr></thead><tbody>${(data.items||[]).map(x=>`<tr><td>${esc(x.provision_date)}</td><td>${esc(x.customer_name||'All receivables / unassigned')}</td><td>PKR ${money(x.amount)}</td><td>${esc(x.note||'')}</td></tr>`).join('')||'<tr><td colspan="4">No provisions recorded.</td></tr>'}</tbody></table>`};form.addEventListener('submit',async e=>{e.preventDefault();const fd=new FormData(form);const {response,data}=await json('/api/accounting/bad-debt',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({date:fd.get('date'),amount:fd.get('amount'),customerId:fd.get('customerId'),note:fd.get('note')})});root.querySelector('#badDebtMessage').textContent=data.message||'Saved';if(response.ok)load()});load();return true;
    }
    if(page==='Tax Entries'){
      showModule(`<div class="module-card remaining-module-card"><div class="module-card-head"><div><h2>Tax Entries</h2><p>Manual tax journal support. This does not calculate Pakistan sales tax/FBR liability from invoices automatically.</p></div></div><form id="taxForm" class="module-entry-form"><label>Date<input name="date" type="date" value="${today()}" required></label><label>Entry Type<select name="type"><option value="Payable">Tax payable accrued</option><option value="Expense">Tax expense paid</option><option value="Payment">Pay tax payable</option></select></label><label>Payment Type<select name="paymentType"><option>Cash</option><option>Bank</option></select></label><label>Bank Account<select name="bankId"><option value="">Select bank if paying by bank</option></select></label><label>Amount (PKR)<input name="amount" type="number" min="0.01" step="0.01" required></label><label>Reference<input name="reference" maxlength="80"></label><label class="module-wide">Note<input name="note" maxlength="500"></label><button>Post Tax Entry</button><p id="taxMessage" class="form-error"></p></form><div id="taxRows" class="table-wrap"></div></div>`);const root=document.querySelector('#moduleView'),form=root.querySelector('#taxForm');const {data:banks}=await json('/api/banks');(banks.items||[]).filter(b=>b.is_active).forEach(b=>form.bankId.add(new Option(b.name,b.id)));const load=async()=>{const {data}=await json('/api/accounting/tax-entries');root.querySelector('#taxRows').innerHTML=`<table class="data-table"><thead><tr><th>Date</th><th>Type</th><th>Amount</th><th>Reference</th><th>Note</th></tr></thead><tbody>${(data.items||[]).map(x=>`<tr><td>${esc(x.entry_date)}</td><td>${esc(x.tax_type)}</td><td>PKR ${money(x.amount)}</td><td>${esc(x.reference||'')}</td><td>${esc(x.note||'')}</td></tr>`).join('')||'<tr><td colspan="5">No tax entries.</td></tr>'}</tbody></table>`};form.addEventListener('submit',async e=>{e.preventDefault();const fd=new FormData(form);const {response,data}=await json('/api/accounting/tax-entries',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({date:fd.get('date'),type:fd.get('type'),paymentType:fd.get('paymentType'),bankId:fd.get('bankId'),amount:fd.get('amount'),reference:fd.get('reference'),note:fd.get('note')})});root.querySelector('#taxMessage').textContent=data.message||'Saved';if(response.ok)load()});load();return true;
    }
    if(page==='Accounting Audit'){
      showModule(`<div class="module-card remaining-module-card"><div class="module-card-head"><div><h2>Accounting Audit & Controls</h2><p>Rebuild and inspect journal balance and inventory costing exceptions. This check does not replace external reconciliation.</p></div><button id="refreshAccountingAudit" type="button">Refresh Audit</button></div><div id="accountingAuditResult" class="module-summary">Loading audit…</div><div id="accountingAuditDetails" class="table-wrap"></div></div>`);const root=document.querySelector('#moduleView');const load=async()=>{const {response,data}=await json('/api/accounting/audit');if(!response.ok){root.querySelector('#accountingAuditResult').textContent=data.message||'Audit failed';return}root.querySelector('#accountingAuditResult').innerHTML=`<b>Journal status:</b> ${data.ok?'Balanced':'Review required'} · Debit PKR ${money(data.totals.debit)} · Credit PKR ${money(data.totals.credit)} · Unverified stock items ${number(data.inventory.unverified)} · FIFO fallback products ${(data.inventory.fifoUncostedProducts||[]).length} · Source data warnings ${(data.sourceWarnings||[]).length} · Customer opening difference PKR ${money(data.partyReconciliation?.customerDifference||0)} · Supplier opening difference PKR ${money(data.partyReconciliation?.supplierDifference||0)}`;root.querySelector('#accountingAuditDetails').innerHTML=`<h3>Unbalanced journals</h3><table class="data-table"><thead><tr><th>Date</th><th>Reference</th><th>Description</th><th>Debit</th><th>Credit</th></tr></thead><tbody>${(data.unbalancedJournals||[]).map(x=>`<tr><td>${esc(x.journal_date)}</td><td>${esc(x.reference)}</td><td>${esc(x.description)}</td><td>${money(x.debit)}</td><td>${money(x.credit)}</td></tr>`).join('')||'<tr><td colspan="5">No unbalanced journals.</td></tr>'}</tbody></table><h3>Source Data Warnings</h3><table class="data-table"><thead><tr><th>Source</th><th>Reference</th><th>Header Total</th><th>Line Total</th></tr></thead><tbody>${(data.sourceWarnings||[]).map(x=>`<tr><td>${esc(x.source_type)}</td><td>${esc(x.reference)}</td><td>${money(x.header_total)}</td><td>${money(x.line_total)}</td></tr>`).join('')||'<tr><td colspan="4">No source total mismatches detected.</td></tr>'}</tbody></table><h3>Posting exceptions</h3><table class="data-table"><thead><tr><th>Date</th><th>Reference</th><th>Source</th><th>Reason</th><th>Debit</th><th>Credit</th></tr></thead><tbody>${(data.postingExceptions||[]).map(x=>`<tr><td>${esc(x.journal_date)}</td><td>${esc(x.reference)}</td><td>${esc(x.source_type)}</td><td>${esc(x.reason)}</td><td>${money(x.debit)}</td><td>${money(x.credit)}</td></tr>`).join('')||'<tr><td colspan="6">No skipped posting exceptions.</td></tr>'}</tbody></table><h3>FIFO cost fallback</h3><table class="data-table"><thead><tr><th>Product</th><th>Quantity requiring fallback cost</th></tr></thead><tbody>${(data.inventory.fifoUncostedProducts||[]).map(x=>`<tr><td>${esc(x.name)}</td><td>${number(x.quantity)}</td></tr>`).join('')||'<tr><td colspan="2">No FIFO shortage fallback detected.</td></tr>'}</tbody></table>`};root.querySelector('#refreshAccountingAudit').addEventListener('click',load);load();return true;
    }
    return false;
  }

  const reportPages = {
    'Purchase Return History': { title: 'Purchase Return History', description: 'Open a separate return invoice, edit date and every return line, or delete a return (stock is restored).', api: '/api/purchase-returns', actions: (item) => `<button class="table-action" data-return-invoice="${item.id}">Invoice</button> <button class="table-action" data-edit-purchase-return="${item.id}" data-date="${esc(item.return_date)}">Edit Invoice</button> <button class="table-action delete-category" data-delete-purchase-return="${item.id}">Delete</button>`, columns: [{ label: 'Return No.', key: 'return_no' }, { label: 'Date', key: 'return_date' }, { label: 'Purchase Invoice', key: 'invoice_no' }, { label: 'Supplier', key: 'supplier_name' }, { label: 'Qty.', key: 'item_quantity', format: 'number' }, { label: 'Total', key: 'total_amount', format: 'money' }], actions: (item) => `<button class="table-action" data-return-invoice="${item.id}">Invoice</button> <button class="table-action" data-edit-purchase-return="${item.id}" data-date="${esc(item.return_date)}">Edit Invoice</button> <button class="table-action delete-category" data-delete-purchase-return="${item.id}">Delete</button>` },
    'Product Purchase History': { title: 'Product Purchase History', description: 'Click a purchase invoice to open it in the purchase invoice screen.', api: '/api/module-data/product-purchases', actions: (item) => `<button class="table-action" data-purchase-invoice="${item.purchase_id}">Open Invoice</button>`, columns: [{ label: 'Date', key: 'invoice_date' }, { label: 'Purchase Invoice', key: 'invoice_no' }, { label: 'Supplier', key: 'supplier_name' }, { label: 'Product', key: 'product_name' }, { label: 'Qty.', key: 'quantity', format: 'number' }, { label: 'Purchase Rate', key: 'purchase_rate', format: 'money' }, { label: 'Sale Rate', key: 'sale_rate', format: 'money' }, { label: 'Total', key: 'line_total', format: 'money' }] },
    'Customer Sale History': { title: 'Customer Sale History', description: 'Click View Invoices to see all invoices for that customer.', api: '/api/module-data/customer-history', actions: (item) => `<button class="table-action" data-customer-history="${item.id}">View Invoices</button>`, columns: [{ label: 'Customer', key: 'name', raw: true, value: (item) => `<button class="table-link" data-customer-history="${item.id}">${esc(item.name)}</button>` }, { label: 'Phone', key: 'phone' }, { label: 'Invoices', key: 'invoice_count', format: 'number' }, { label: 'Sales', key: 'sale_amount', format: 'money' }, { label: 'Received', key: 'received_amount', format: 'money' }, { label: 'Balance', key: 'balance_amount', format: 'money' }] },
    'Customer Register': { title: 'Customer Register', description: 'A customer ledger of sales and later collections.', api: '/api/module-data/customer-register', columns: [{ label: 'Date', key: 'entry_date' }, { label: 'Customer', key: 'customer_name' }, { label: 'Type', key: 'entry_type', format: 'badge' }, { label: 'Reference', key: 'reference_no' }, { label: 'Debit', key: 'debit', format: 'money' }, { label: 'Credit', key: 'credit', format: 'money' }, { label: 'Current Balance', key: 'current_balance', format: 'money' }] },
    'Customer Sale Products': { title: 'Customer Sale Products', description: 'Products sold to each customer.', api: '/api/module-data/customer-products', columns: [{ label: 'Customer', key: 'customer_name' }, { label: 'Product', key: 'product_name' }, { label: 'Qty.', key: 'quantity', format: 'number' }, { label: 'Invoices', key: 'invoice_count', format: 'number' }, { label: 'Sale Amount', key: 'sale_amount', format: 'money' }] },
    'Customers Credit Sales': { title: 'Customers Credit Sales', description: 'All invoices with a remaining receivable balance.', api: '/api/module-data/customer-credit', columns: [{ label: 'Invoice', key: 'invoice_no', raw: true, value: (item) => `<button class="table-link" data-sale-slip="${item.id}">${esc(item.invoice_no)}</button>` }, { label: 'Date', key: 'invoice_date' }, { label: 'Customer', key: 'customer_name' }, { label: 'Total', key: 'total_amount', format: 'money' }, { label: 'Received', value: (item) => Number(item.cash_received) + Number(item.bank_received), format: 'money' }, { label: 'Balance', key: 'balance_amount', format: 'money' }] },
    'Stock': { title: 'Stock', description: 'Available stock with current purchase and sale rates.', api: '/api/module-data/stock', columns: [{ label: 'Product', key: 'name' }, { label: 'Category', key: 'category_name' }, { label: 'Maker', key: 'maker_name' }, { label: 'Qty.', key: 'quantity', format: 'number' }, { label: 'Purchase Rate', key: 'purchase_price', format: 'money' }, { label: 'Sale Rate', key: 'sale_price', format: 'money' }] },
    'Low Stock': { title: 'Low Stock', description: 'Products below your configured low-stock level.', api: '/api/module-data/low-stock', columns: [{ label: 'Product', key: 'name' }, { label: 'Category', key: 'category_name' }, { label: 'Maker', key: 'maker_name' }, { label: 'Qty.', key: 'quantity', format: 'number' }, { label: 'Sale Rate', key: 'sale_price', format: 'money' }], summary: (value) => `<b>Low-stock level: ${number(value.lowStockLevel)}</b>` },
    'Price List': { title: 'Price List', description: 'A complete product purchase and sale price list.', api: '/api/module-data/price-list', columns: [{ label: 'Product', key: 'name' }, { label: 'Category', key: 'category_name' }, { label: 'Purchase Rate', key: 'purchase_price', format: 'money' }, { label: 'Sale Rate', key: 'sale_price', format: 'money' }, { label: 'Qty.', key: 'quantity', format: 'number' }] },
    'All Stock': { title: 'All Stock', description: 'All products including zero-quantity items.', api: '/api/module-data/all-stock', columns: [{ label: 'Product', key: 'name' }, { label: 'Category', key: 'category_name' }, { label: 'Maker', key: 'maker_name' }, { label: 'Qty.', key: 'quantity', format: 'number' }, { label: 'Purchase Rate', key: 'purchase_price', format: 'money' }, { label: 'Sale Rate', key: 'sale_price', format: 'money' }] },
    'Products Low Stock': { title: 'Products Low Stock', description: 'A focused reorder list for low quantity products.', api: '/api/module-data/products-low-stock', columns: [{ label: 'Product', key: 'name' }, { label: 'Qty.', key: 'quantity', format: 'number' }, { label: 'Purchase Rate', key: 'purchase_price', format: 'money' }, { label: 'Sale Rate', key: 'sale_price', format: 'money' }], summary: (value) => `<b>Reorder level: ${number(value.lowStockLevel)}</b>` },
    'Zero Stock': { title: 'Zero Stock', description: 'Products that currently have no available stock.', api: '/api/module-data/zero-stock', columns: [{ label: 'Product', key: 'name' }, { label: 'Category', key: 'category_name' }, { label: 'Maker', key: 'maker_name' }, { label: 'Purchase Rate', key: 'purchase_price', format: 'money' }, { label: 'Sale Rate', key: 'sale_price', format: 'money' }] },
    'Sale History': { title: 'Sale History', description: 'Click an invoice number to open its invoice directly.', api: '/api/module-data/sales', columns: [{ label: 'Invoice', key: 'invoice_no', raw: true, value: (item) => `<button class="table-link" data-sale-slip="${item.id}">${esc(item.invoice_no)}</button>` }, { label: 'Date', key: 'invoice_date' }, { label: 'Customer', key: 'customer_name' }, { label: 'User', key: 'user_name' }, { label: 'Total', key: 'total_amount', format: 'money' }, { label: 'Cash', key: 'cash_received', format: 'money' }, { label: 'Bank', key: 'bank_received', format: 'money' }, { label: 'Balance', key: 'balance_amount', format: 'money' }] },
    'User Sale History': { title: 'User Sale History', description: 'Sales performance grouped by saved invoice user.', api: '/api/module-data/user-sales', columns: [{ label: 'User', key: 'user_name' }, { label: 'Invoices', key: 'invoice_count', format: 'number' }, { label: 'Sale Amount', key: 'sale_amount', format: 'money' }, { label: 'Received', key: 'received_amount', format: 'money' }, { label: 'Balance', key: 'balance_amount', format: 'money' }] },
    'Shift Sale History': { title: 'Shift Sale History', description: 'Daily sale shift totals based on invoice date.', api: '/api/module-data/shift-sales', columns: [{ label: 'Date', key: 'shift_date' }, { label: 'Invoices', key: 'invoice_count', format: 'number' }, { label: 'Sale', key: 'sale_amount', format: 'money' }, { label: 'Cash', key: 'cash_amount', format: 'money' }, { label: 'Bank', key: 'bank_amount', format: 'money' }, { label: 'Balance', key: 'balance_amount', format: 'money' }] },
    'Category Sale History': { title: 'Category Sale History', description: 'Sales grouped by product category.', api: '/api/module-data/category-sales', columns: [{ label: 'Category', key: 'category_name' }, { label: 'Invoices', key: 'invoice_count', format: 'number' }, { label: 'Qty.', key: 'quantity', format: 'number' }, { label: 'Sale Amount', key: 'sale_amount', format: 'money' }] },
    'Product Sale History': { title: 'Product Sale History', description: 'Quantity and value sold per product.', api: '/api/module-data/product-sales', columns: [{ label: 'Product', key: 'product_name' }, { label: 'Category', key: 'category_name' }, { label: 'Invoices', key: 'invoice_count', format: 'number' }, { label: 'Qty.', key: 'quantity', format: 'number' }, { label: 'Sale Amount', key: 'sale_amount', format: 'money' }] },
    'Sale Category': { title: 'Sale Category', description: 'Category-wise sales analysis.', api: '/api/module-data/sale-category', columns: [{ label: 'Category', key: 'category_name' }, { label: 'Invoices', key: 'invoice_count', format: 'number' }, { label: 'Qty.', key: 'quantity', format: 'number' }, { label: 'Sale Amount', key: 'sale_amount', format: 'money' }] },
    'Products Report': { title: 'Products Report', description: 'Full catalogue, stock and current prices.', api: '/api/module-data/products-report', columns: [{ label: 'Product', key: 'name' }, { label: 'Category', key: 'category_name' }, { label: 'Maker', key: 'maker_name' }, { label: 'Qty.', key: 'quantity', format: 'number' }, { label: 'Purchase Rate', key: 'purchase_price', format: 'money' }, { label: 'Sale Rate', key: 'sale_price', format: 'money' }, { label: 'Expiry', key: 'expiry_date' }] },
    'Sale Category Summary': { title: 'Sale Category Summary', description: 'A concise category sales summary.', api: '/api/module-data/category-summary', columns: [{ label: 'Category', key: 'category_name' }, { label: 'Invoices', key: 'invoice_count', format: 'number' }, { label: 'Qty.', key: 'quantity', format: 'number' }, { label: 'Sale Amount', key: 'sale_amount', format: 'money' }] },
    'Sale Return History': { title: 'Sale Return History', description: 'All customer sale returns and restored quantities.', api: '/api/module-data/sale-returns', columns: [{ label: 'Return No.', key: 'return_no' }, { label: 'Date', key: 'return_date' }, { label: 'Sale Invoice', key: 'invoice_no' }, { label: 'Customer', key: 'customer_name' }, { label: 'Qty.', key: 'item_quantity', format: 'number' }, { label: 'Total', key: 'total_amount', format: 'money' }] },
    'Sale Product Discount': { title: 'Sale Product Discount', description: 'Invoices that used a sale discount.', api: '/api/module-data/sale-discounts', columns: [{ label: 'Invoice', key: 'invoice_no' }, { label: 'Date', key: 'invoice_date' }, { label: 'Customer', key: 'customer_name' }, { label: 'Gross', key: 'gross_amount', format: 'money' }, { label: 'Discount', key: 'discount_amount', format: 'money' }, { label: 'Net Total', key: 'total_amount', format: 'money' }] },
    'Sale Payments': { title: 'Sale Payments', description: 'Every cash and bank payment received against sale invoices.', api: '/api/module-data/sale-payments', columns: [{ label: 'Date', key: 'payment_date' }, { label: 'Invoice', key: 'invoice_no' }, { label: 'Customer', key: 'customer_name' }, { label: 'Payment Type', key: 'payment_type', format: 'badge' }, { label: 'Bank', key: 'bank_name' }, { label: 'Amount', key: 'amount', format: 'money' }] },
    'Sale Slip': { title: 'Sale Slip', description: 'Open a print-ready invoice preview for any saved sale.', api: '/api/module-data/sale-slips', columns: [{ label: 'Invoice', key: 'invoice_no' }, { label: 'Date', key: 'invoice_date' }, { label: 'Customer', key: 'customer_name' }, { label: 'Total', key: 'total_amount', format: 'money' }], actions: (item) => `<button type="button" class="table-action" data-sale-slip="${item.id}">Preview</button>` },
    'Cash States': { title: 'Cash States', description: 'Cash sale receipts and every cash payment during the selected period.', api: '/api/module-data/cash-states', columns: [{ label: 'Cash Entry', key: 'entry' }, { label: 'Amount', key: 'amount', format: 'delta' }], summary: (value) => `<b>Closing Cash: PKR ${money(value.cashInHand)}</b>` },
    'Cash In Hand': { title: 'Cash In Hand', description: 'Cash sale receipts, expenses, purchases, assets and owner drawings. Closing balance is the cash in your locker on the selected To Date.', api: '/api/module-data/cash-in-hand', columns: [{ label: 'Cash Entry', key: 'entry' }, { label: 'Amount', key: 'amount', format: 'delta' }], summary: (value) => `<b>Cash in Locker: PKR ${money(value.cashInHand)}</b>` },
    'Balance Sheet': { title: 'Balance Sheet', description: 'Double-entry ledger based balance sheet. Verify opening balances and inventory valuation before relying on it.', api: '/api/accounting/balance-sheet', columns: [{ label: 'Account', key: 'entry' }, { label: 'Amount', key: 'amount', format: 'delta' }], summary: (value) => `<b>Assets: PKR ${money(value.assets)} · Liabilities: PKR ${money(value.liabilities)} · Equity: PKR ${money(value.equity)}</b><br>Balance difference: PKR ${money(value.difference)} · Inventory products needing verification: ${number(value.unverifiedInventory)} · Opening date: ${esc(value.openingDate)}` },
    'Product Wise Profit': { title: 'Product Wise Profit', description: 'Estimated product-level gross profit from sold quantities.', api: '/api/accounting/product-profit', columns: [{ label: 'Product', key: 'product_name' }, { label: 'Qty.', key: 'quantity', format: 'number' }, { label: 'Sale Amount', key: 'sale_amount', format: 'money' }, { label: 'Cost', key: 'cost_amount', format: 'money' }, { label: 'Profit', key: 'profit_amount', format: 'money' }] },
    'Customer Wise Profit': { title: 'Customer Wise Profit', description: 'Estimated gross profit grouped by customer.', api: '/api/accounting/customer-profit', columns: [{ label: 'Customer', key: 'customer_name' }, { label: 'Sale Amount', key: 'sale_amount', format: 'money' }, { label: 'Cost', key: 'cost_amount', format: 'money' }, { label: 'Profit', key: 'profit_amount', format: 'money' }] },
    'Stock Adjustment Report': { title: 'Stock Adjustment Report', description: 'History of stock count changes, quantities and value impact.', api: '/api/stock-adjustments', columns: [{ label: 'Adjustment', key: 'adjustment_no' }, { label: 'Date', key: 'adjustment_date' }, { label: 'Product', key: 'product_name' }, { label: 'Previous Qty.', key: 'previous_quantity', format: 'number' }, { label: 'Change', key: 'change_quantity', format: 'number' }, { label: 'New Qty.', key: 'new_quantity', format: 'number' }, { label: 'Value Effect', key: 'value_effect', format: 'money' }, { label: 'Reason', key: 'reason' }] },
    'Replacement Report': { title: 'Replacement Report', description: 'Recorded product exchanges with original invoice and stock movement details.', api: '/api/replacements', columns: [{ label: 'Replacement No.', key: 'replacement_no' }, { label: 'Date', key: 'replacement_date' }, { label: 'Sale Invoice', key: 'invoice_no' }, { label: 'Customer', key: 'customer_name' }, { label: 'Returned Product', key: 'returned_product_name' }, { label: 'Replacement Product', key: 'replacement_product_name' }, { label: 'Qty.', key: 'quantity', format: 'number' }, { label: 'Note', key: 'note' }] },
    'Product Aging': { title: 'Product Aging', description: 'Stock age from purchase history; products without purchase history are marked unknown.', api: '/api/module-data/product-aging', columns: [{ label: 'Product', key: 'name' }, { label: 'Qty.', key: 'quantity', format: 'number' }, { label: 'Purchase Date', key: 'purchase_date' }, { label: 'Age (Days)', key: 'age_days', format: 'number' }, { label: 'Stock Value', key: 'stock_value', format: 'money' }] },
    'Profit & Loss': { title: 'Profit & Loss', description: 'Sales, cost, expenses and stock adjustment gain or loss. Credit purchases, assets and drawings are shown separately so profit is not deducted twice.', api: '/api/accounting/profit-loss', columns: [{ label: 'Entry', key: 'entry' }, { label: 'Amount', key: 'amount', format: 'delta' }], summary: (value) => `<b>Net Profit / Loss: PKR ${money(value.netProfit)}</b><br>Supplier Credit Outstanding: PKR ${money(value.supplierCreditOutstanding)}<br>Shop Assets: PKR ${money(value.shopAssetAmount)} · Owner Drawings: PKR ${money(value.ownerDrawingsAmount)}` }
  };

  window.showRemainingModule = (page) => {
    if (page === 'Expense Categories') { showExpenseCategories(); return true; }
    if (page === 'Expenses') { showExpenses(); return true; }
    if (page === 'Capital') { showCapital(); return true; }
    if (page === 'Accounting Setup') { showAccountingSetup(); return true; }
    if (page === 'General Ledger') { showGeneralLedger(); return true; }
    if (page === 'Inventory Valuation') { showInventoryValuation(); return true; }
    if (page === 'Party Opening Balances') { showPartyOpeningBalances(); return true; }
    if (['Bank Reconciliation','Asset Depreciation','Bad Debt Provision','Tax Entries','Accounting Audit'].includes(page)) { showAccountingControl(page); return true; }
    if (page === 'Replacement') { showReplacement(); return true; }
    if (page === 'Shop Assets') { showShopAssets(); return true; }
    if (page === 'Owner Drawings') { showOwnerDrawings(); return true; }
    if (page === 'Purchase Return') { showPurchaseReturn(); return true; }
    if (page === 'Stock Adjustment') { showStockAdjustment(); return true; }
    if (page === 'Stock Expiry') { showStockExpiry(); return true; }
    if (page === 'Customers Collections') { showCustomerCollections(); return true; }
    if (page === 'Customer Sale History') { showCustomerSaleHistory(); return true; }
    if (page === 'Customer Sale Products') { ajaxFilteredReport({ title: 'Customer Sale Products', description: 'Filter products sold by selected customer, product and sale date.', api: '/api/module-data/customer-products', customerFilter: true, productFilter: true, dateFilter: true, columns: [{ label: 'Customer', key: 'customer_name' }, { label: 'Product', key: 'product_name' }, { label: 'Qty.', key: 'quantity', format: 'number' }, { label: 'Invoices', key: 'invoice_count', format: 'number' }, { label: 'Sale Amount', key: 'sale_amount', format: 'money' }] }); return true; }
    if (page === 'Customers Credit Sales') { showCustomerInvoiceReport(); return true; }
    if (page === 'Products Report') { ajaxFilteredReport({ title: 'Products Report', description: 'Search a product with the same live AJAX search used in invoices.', api: '/api/module-data/products-report', productFilter: true, columns: [{ label: 'Product', key: 'name' }, { label: 'Category', key: 'category_name' }, { label: 'Maker', key: 'maker_name' }, { label: 'Qty.', key: 'quantity', format: 'number' }, { label: 'Purchase Rate', key: 'purchase_price', format: 'money' }, { label: 'Sale Rate', key: 'sale_price', format: 'money' }, { label: 'Expiry', key: 'expiry_date' }] }); return true; }
    if (page === 'Price List') { showPriceList(); return true; }
    if (page === 'Users') { showUsers(); return true; }
    if (page === 'User Permissions') { showUserPermissions(); return true; }
    if (page === 'Settings') { showSettings(); return true; }
    const report = reportPages[page];
    if (report) { reportPage(report); return true; }
    return false;
  };
})();
