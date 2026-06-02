/* ═══════════════════════════════════════════════════════════════════════════
   Expense Tracker — Frontend JS (vanilla, no frameworks)
   ═══════════════════════════════════════════════════════════════════════════ */

var selectedExpenseId = null;
var allExpenses = [];        // current visible set
var allCategories = [];
var selectedCategoryId = null; // for category modal
var currentFilter = null;

// ─── Bootstrap modal instances (lazily created) ────────────────────────────
var addModalInstance    = null;
var editModalInstance   = null;
var catModalInstance    = null;
var statsModalInstance  = null;
var reportModalInstance = null;

function getModal(id) {
  return bootstrap.Modal.getOrCreateInstance(document.getElementById(id));
}

// ─── Page Load ─────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', function onReady() {
  loadCategories();
  loadExpenses();
});

// ═══════════════════════════════════════════════════════════════════════════
// API helpers
// ═══════════════════════════════════════════════════════════════════════════

function apiFetch(url, options) {
  return fetch(url, options).then(function handleResponse(res) {
    return res.json().then(function parseJSON(data) {
      if (!res.ok) throw new Error(data.error || 'Request failed');
      return data;
    });
  }).catch(function handleError(err) {
    showToast(err.message, 'danger');
    throw err;
  });
}

// ═══════════════════════════════════════════════════════════════════════════
// Categories
// ═══════════════════════════════════════════════════════════════════════════

function loadCategories() {
  apiFetch('/api/categories').then(function onCats(cats) {
    allCategories = cats;
    populateFilterDropdown(cats);
    populateAddCategoryDropdown(cats);
    populateEditCategoryDropdown(cats);
  });
}

function populateFilterDropdown(cats) {
  var sel = document.getElementById('filterCategory');
  sel.innerHTML = '<option selected>All Categories</option>';
  cats.forEach(function addOpt(c) {
    sel.innerHTML += '<option value="' + c.name + '">' + c.name + '</option>';
  });
}

function populateAddCategoryDropdown(cats) {
  var sel = document.getElementById('addCategory');
  sel.innerHTML = '';
  cats.forEach(function addOpt(c) {
    sel.innerHTML += '<option value="' + c.id + '">' + c.name + '</option>';
  });
}

function populateEditCategoryDropdown(cats) {
  var sel = document.getElementById('editCategory');
  sel.innerHTML = '';
  cats.forEach(function addOpt(c) {
    sel.innerHTML += '<option value="' + c.id + '">' + c.name + '</option>';
  });
}

// ═══════════════════════════════════════════════════════════════════════════
// Expenses — Load & Render
// ═══════════════════════════════════════════════════════════════════════════

function loadExpenses(category) {
  var url = '/api/expenses';
  if (category && category !== 'All Categories') {
    url += '?category=' + encodeURIComponent(category);
    currentFilter = category;
  } else {
    currentFilter = null;
  }
  apiFetch(url).then(function onExpenses(data) {
    allExpenses = data;
    renderTable(data);
  });
}

function renderTable(expenses) {
  var tbody = document.getElementById('expenseBody');
  selectedExpenseId = null;

  if (!expenses.length) {
    tbody.innerHTML = '<tr><td colspan="5" class="text-center py-4">No expenses recorded yet.</td></tr>';
    return;
  }

  var html = '';
  expenses.forEach(function buildRow(e) {
    html += '<tr data-id="' + e.id + '" onclick="selectRow(this, ' + e.id + ')">';
    html += '<td>' + e.id + '</td>';
    html += '<td>' + escapeHtml(e.category) + '</td>';
    html += '<td>' + Number(e.amount).toLocaleString() + '</td>';
    html += '<td>' + escapeHtml(e.description) + '</td>';
    html += '<td>' + escapeHtml(e.date) + '</td>';
    html += '</tr>';
  });
  tbody.innerHTML = html;
}

function selectRow(tr, id) {
  document.querySelectorAll('#expenseBody tr').forEach(function clearSel(r) {
    r.classList.remove('selected');
  });
  tr.classList.add('selected');
  selectedExpenseId = id;
}

// ═══════════════════════════════════════════════════════════════════════════
// Filter
// ═══════════════════════════════════════════════════════════════════════════

function applyFilter() {
  var val = document.getElementById('filterCategory').value;
  loadExpenses(val);
}

function clearFilter() {
  document.getElementById('filterCategory').value = 'All Categories';
  loadExpenses();
}

// ═══════════════════════════════════════════════════════════════════════════
// Add Expense
// ═══════════════════════════════════════════════════════════════════════════

function openAddModal() {
  document.getElementById('addAlert').classList.add('d-none');
  document.getElementById('addDate').value = todayISO();
  document.getElementById('addAmount').value = '';
  document.getElementById('addDescription').value = '';
  loadCategories(); // refresh
  getModal('addModal').show();
}

function submitAddExpense() {
  var date = document.getElementById('addDate').value;
  var catId = document.getElementById('addCategory').value;
  var amount = document.getElementById('addAmount').value;
  var desc = document.getElementById('addDescription').value;
  var alert = document.getElementById('addAlert');

  if (!date || !catId || !amount || !desc) {
    alert.textContent = 'All fields are required.';
    alert.classList.remove('d-none');
    return;
  }
  if (Number(amount) <= 0) {
    alert.textContent = 'Amount must be a positive number.';
    alert.classList.remove('d-none');
    return;
  }

  apiFetch('/api/expenses', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ category_id: Number(catId), amount: Number(amount), description: desc, date: date })
  }).then(function onAdd() {
    getModal('addModal').hide();
    loadExpenses(currentFilter);
    showToast('Expense added successfully!', 'success');
  });
}

// ═══════════════════════════════════════════════════════════════════════════
// Edit / Update Expense
// ═══════════════════════════════════════════════════════════════════════════

function openEditModal() {
  if (!selectedExpenseId) {
    showToast('Please select an expense from the table first.', 'warning');
    return;
  }

  var expense = allExpenses.find(function findExp(e) { return e.id === selectedExpenseId; });
  if (!expense) return;

  document.getElementById('editAlert').classList.add('d-none');
  document.getElementById('editDate').value = expense.date;
  document.getElementById('editAmount').value = expense.amount;
  document.getElementById('editDescription').value = expense.description;

  // set category dropdown
  loadCategories();
  setTimeout(function setEditCat() {
    var sel = document.getElementById('editCategory');
    var cat = allCategories.find(function findCat(c) { return c.name === expense.category; });
    if (cat) sel.value = cat.id;
  }, 200);

  getModal('editModal').show();
}

function submitEditExpense() {
  var date = document.getElementById('editDate').value;
  var catId = document.getElementById('editCategory').value;
  var amount = document.getElementById('editAmount').value;
  var desc = document.getElementById('editDescription').value;
  var alert = document.getElementById('editAlert');

  if (!date || !catId || !amount || !desc) {
    alert.textContent = 'All fields are required.';
    alert.classList.remove('d-none');
    return;
  }
  if (Number(amount) <= 0) {
    alert.textContent = 'Amount must be a positive number.';
    alert.classList.remove('d-none');
    return;
  }

  apiFetch('/api/expenses/' + selectedExpenseId, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ category_id: Number(catId), amount: Number(amount), description: desc, date: date })
  }).then(function onEdit() {
    getModal('editModal').hide();
    loadExpenses(currentFilter);
    showToast('Expense updated!', 'success');
  });
}

// ═══════════════════════════════════════════════════════════════════════════
// Delete
// ═══════════════════════════════════════════════════════════════════════════

function deleteSingle() {
  if (!selectedExpenseId) {
    showToast('Please select an expense from the table first.', 'warning');
    return;
  }
  if (!confirm('Delete this expense?')) return;

  apiFetch('/api/expenses/' + selectedExpenseId, { method: 'DELETE' }).then(function onDel() {
    loadExpenses(currentFilter);
    showToast('Expense deleted.', 'success');
  });
}

function deleteAll() {
  if (!confirm('Are you sure you want to delete ALL expenses? This cannot be undone.')) return;

  apiFetch('/api/expenses', { method: 'DELETE' }).then(function onDelAll() {
    loadExpenses(currentFilter);
    showToast('All expenses deleted.', 'success');
  });
}

// ═══════════════════════════════════════════════════════════════════════════
// Manage Categories Modal
// ═══════════════════════════════════════════════════════════════════════════

function openCategoriesModal() {
  selectedCategoryId = null;
  document.getElementById('catAlert').classList.add('d-none');
  document.getElementById('newCatName').value = '';
  refreshCategoryList();
  getModal('categoriesModal').show();
}

function refreshCategoryList() {
  apiFetch('/api/categories').then(function onCats(cats) {
    allCategories = cats;
    var listEl = document.getElementById('categoryList');
    listEl.innerHTML = '';
    cats.forEach(function addItem(c) {
      var item = document.createElement('button');
      item.type = 'button';
      item.className = 'list-group-item list-group-item-action';
      item.textContent = c.name;
      item.dataset.id = c.id;
      item.onclick = function selectCat() {
        listEl.querySelectorAll('.list-group-item').forEach(function clearA(el) { el.classList.remove('active'); });
        item.classList.add('active');
        selectedCategoryId = c.id;
      };
      listEl.appendChild(item);
    });
  });
}

function addCategoryAction() {
  var name = document.getElementById('newCatName').value.trim();
  var alert = document.getElementById('catAlert');
  if (!name) {
    alert.textContent = 'Category name cannot be empty.';
    alert.classList.remove('d-none');
    return;
  }
  apiFetch('/api/categories', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: name })
  }).then(function onAdd() {
    document.getElementById('newCatName').value = '';
    alert.classList.add('d-none');
    refreshCategoryList();
    loadCategories();
    showToast('Category added!', 'success');
  }).catch(function onErr() {
    alert.textContent = 'Could not add category (may already exist).';
    alert.classList.remove('d-none');
  });
}

function deleteSelectedCategory() {
  var alert = document.getElementById('catAlert');
  if (!selectedCategoryId) {
    alert.textContent = 'Please select a category first.';
    alert.classList.remove('d-none');
    return;
  }
  apiFetch('/api/categories/' + selectedCategoryId, { method: 'DELETE' }).then(function onDel() {
    selectedCategoryId = null;
    alert.classList.add('d-none');
    refreshCategoryList();
    loadCategories();
    showToast('Category deleted!', 'success');
  }).catch(function onErr() {
    alert.textContent = 'Cannot delete — category is used by existing expenses.';
    alert.classList.remove('d-none');
  });
}

// ═══════════════════════════════════════════════════════════════════════════
// Quick Statistics Modal
// ═══════════════════════════════════════════════════════════════════════════

function openStatsModal() {
  document.getElementById('statsBody').innerHTML = '<p class="text-center text-secondary">Loading...</p>';
  getModal('statsModal').show();

  apiFetch('/api/statistics').then(function onStats(s) {
    var html = '<div class="row g-3">';

    html += statCard('Total Expenses Count', s.totalCount);
    html += statCard('Total Amount Spent (RWF)', 'Rwf ' + s.totalAmount.toLocaleString());
    html += statCard('Average Expense (RWF)', 'Rwf ' + s.average.toLocaleString());
    html += statCard('Highest Single Expense (RWF)', 'Rwf ' + (s.highest.amount || 0).toLocaleString(),
      s.highest.description + ' — ' + s.highest.date);
    html += statCard('Lowest Single Expense (RWF)', 'Rwf ' + (s.lowest.amount || 0).toLocaleString());
    html += statCard('Most Expensive Category', s.mostExpensiveCategory);
    html += statCard("This Month's Total (RWF)", 'Rwf ' + s.monthTotal.toLocaleString());

    html += '</div>';

    // Category table
    if (s.categoryBreakdown.length) {
      html += '<h6 class="text-orange mt-4 mb-2">Expenses by Category</h6>';
      html += '<table class="table table-sm table-dark mb-3"><thead><tr>' +
        '<th>Category</th><th>Total</th><th>Count</th><th>% of Total</th></tr></thead><tbody>';
      s.categoryBreakdown.forEach(function addRow(cat) {
        html += '<tr><td>' + cat.name + '</td><td>Rwf ' + cat.total.toLocaleString() +
          '</td><td>' + cat.count + '</td><td>' + cat.percentage + '%</td></tr>';
      });
      html += '</tbody></table>';

      // Bar chart
      html += '<h6 class="text-orange mb-2">Spending Distribution</h6>';
      s.categoryBreakdown.forEach(function addBar(cat) {
        html += '<div class="d-flex align-items-center mb-1">';
        html += '<span style="min-width:100px;font-size:0.85rem">' + cat.name + '</span>';
        html += '<div class="cat-bar-bg flex-grow-1 ms-2">';
        html += '<div class="cat-bar-fill" style="width:' + cat.percentage + '%"></div>';
        html += '</div>';
        html += '<span class="ms-2" style="font-size:0.8rem;min-width:45px;text-align:right">' + cat.percentage + '%</span>';
        html += '</div>';
      });
    }

    document.getElementById('statsBody').innerHTML = html;
  });
}

function statCard(title, value, sub) {
  var s = '<div class="col-sm-6 col-lg-4"><div class="stat-card">';
  s += '<h6>' + title + '</h6>';
  s += '<div class="stat-value">' + value + '</div>';
  if (sub) s += '<div class="stat-sub">' + escapeHtml(sub) + '</div>';
  s += '</div></div>';
  return s;
}

// ═══════════════════════════════════════════════════════════════════════════
// Report Modal
// ═══════════════════════════════════════════════════════════════════════════

function openReportModal() {
  document.getElementById('reportContent').textContent = 'Loading...';
  getModal('reportModal').show();

  apiFetch('/api/report').then(function onReport(data) {
    document.getElementById('reportContent').textContent = data.report;
  });
}

function saveReportText() {
  var text = document.getElementById('reportContent').textContent;
  var blob = new Blob([text], { type: 'text/plain' });
  downloadBlob(blob, 'expense_report.txt');
}

function printReport() {
  var content = document.getElementById('reportContent').textContent;
  var win = window.open('', '_blank');
  win.document.write('<pre style="font-family:Courier New,monospace">' + escapeHtml(content) + '</pre>');
  win.document.close();
  win.print();
}

// ═══════════════════════════════════════════════════════════════════════════
// Export CSV
// ═══════════════════════════════════════════════════════════════════════════

function exportCSV() {
  var rows = [['ID', 'Category', 'Amount', 'Description', 'Date']];
  allExpenses.forEach(function addRow(e) {
    rows.push([e.id, e.category, e.amount, '"' + (e.description || '').replace(/"/g, '""') + '"', e.date]);
  });
  var csv = rows.map(function joinRow(r) { return r.join(','); }).join('\n');
  var blob = new Blob([csv], { type: 'text/csv' });
  downloadBlob(blob, 'expenses_export.csv');
  showToast('Data exported successfully!', 'success');
}

// ═══════════════════════════════════════════════════════════════════════════
// Utilities
// ═══════════════════════════════════════════════════════════════════════════

function showToast(message, type) {
  var box = document.getElementById('toastBox');
  var id = 'toast-' + Date.now();
  var bgClass = type === 'success' ? 'bg-success' : type === 'danger' ? 'bg-danger' : 'bg-warning text-dark';
  var html = '<div id="' + id + '" class="toast align-items-center ' + bgClass + ' text-white border-0" role="alert">' +
    '<div class="d-flex"><div class="toast-body">' + escapeHtml(message) + '</div>' +
    '<button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button></div></div>';
  box.insertAdjacentHTML('beforeend', html);
  var toastEl = document.getElementById(id);
  var bsToast = new bootstrap.Toast(toastEl, { delay: 3000 });
  bsToast.show();
  toastEl.addEventListener('hidden.bs.toast', function removeToast() { toastEl.remove(); });
}

function downloadBlob(blob, filename) {
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(a.href);
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function todayISO() {
  var d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function showSection(name) {
  // single-page app — all sections visible; just scroll to top
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
