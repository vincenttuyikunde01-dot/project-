const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(__dirname, 'expense_tracker.db');
const db = new Database(dbPath);

// Enable WAL mode for better performance
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// ─── Schema ────────────────────────────────────────────────────────────────────

db.exec(`
  CREATE TABLE IF NOT EXISTS categories (
    id   INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL
  );

  CREATE TABLE IF NOT EXISTS expenses (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    category_id INTEGER REFERENCES categories(id),
    amount      REAL NOT NULL,
    description TEXT,
    date        TEXT NOT NULL
  );
`);

// ─── Seed default categories ───────────────────────────────────────────────────

const DEFAULT_CATEGORIES = [
  'Education', 'Entertainment', 'Food', 'Health', 'Rent', 'Shopping', 'Transport'
];

function seedCategories() {
  const count = db.prepare('SELECT COUNT(*) AS cnt FROM categories').get().cnt;
  if (count === 0) {
    const insert = db.prepare('INSERT INTO categories (name) VALUES (?)');
    const tx = db.transaction(function seedTx(cats) {
      for (const cat of cats) {
        insert.run(cat);
      }
    });
    tx(DEFAULT_CATEGORIES);
  }
}
seedCategories();

// ─── Category queries ──────────────────────────────────────────────────────────

function getAllCategories() {
  return db.prepare('SELECT * FROM categories ORDER BY name').all();
}

function addCategory(name) {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Category name cannot be empty');
  const info = db.prepare('INSERT INTO categories (name) VALUES (?)').run(trimmed);
  return { id: info.lastInsertRowid, name: trimmed };
}

function deleteCategory(id) {
  const usageCount = db.prepare(
    'SELECT COUNT(*) AS cnt FROM expenses WHERE category_id = ?'
  ).get(id).cnt;
  if (usageCount > 0) {
    throw new Error('Cannot delete category — it is used by existing expenses');
  }
  const info = db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  if (info.changes === 0) throw new Error('Category not found');
  return true;
}

// ─── Expense queries ───────────────────────────────────────────────────────────

function getAllExpenses(categoryName) {
  if (categoryName && categoryName !== 'All Categories') {
    return db.prepare(`
      SELECT e.id, c.name AS category, e.amount, e.description, e.date
      FROM expenses e
      JOIN categories c ON e.category_id = c.id
      WHERE c.name = ?
      ORDER BY e.date DESC, e.id DESC
    `).all(categoryName);
  }
  return db.prepare(`
    SELECT e.id, c.name AS category, e.amount, e.description, e.date
    FROM expenses e
    JOIN categories c ON e.category_id = c.id
    ORDER BY e.date DESC, e.id DESC
  `).all();
}

function addExpense(categoryId, amount, description, date) {
  if (!categoryId || !amount || !date) throw new Error('Missing required fields');
  if (Number(amount) <= 0) throw new Error('Amount must be positive');
  const info = db.prepare(
    'INSERT INTO expenses (category_id, amount, description, date) VALUES (?, ?, ?, ?)'
  ).run(categoryId, amount, description || '', date);
  return { id: info.lastInsertRowid };
}

function updateExpense(id, categoryId, amount, description, date) {
  if (!categoryId || !amount || !date) throw new Error('Missing required fields');
  if (Number(amount) <= 0) throw new Error('Amount must be positive');
  const info = db.prepare(
    'UPDATE expenses SET category_id = ?, amount = ?, description = ?, date = ? WHERE id = ?'
  ).run(categoryId, amount, description || '', date, id);
  if (info.changes === 0) throw new Error('Expense not found');
  return true;
}

function deleteExpense(id) {
  const info = db.prepare('DELETE FROM expenses WHERE id = ?').run(id);
  if (info.changes === 0) throw new Error('Expense not found');
  return true;
}

function deleteAllExpenses() {
  db.prepare('DELETE FROM expenses').run();
  return true;
}

// ─── Statistics ────────────────────────────────────────────────────────────────

function getStatistics() {
  const total = db.prepare('SELECT COUNT(*) AS count, COALESCE(SUM(amount),0) AS total FROM expenses').get();
  const avg = total.count > 0 ? total.total / total.count : 0;

  const highest = db.prepare(
    'SELECT amount, description, date FROM expenses ORDER BY amount DESC LIMIT 1'
  ).get() || { amount: 0, description: 'N/A', date: 'N/A' };

  const lowest = db.prepare(
    'SELECT amount, description, date FROM expenses ORDER BY amount ASC LIMIT 1'
  ).get() || { amount: 0, description: 'N/A', date: 'N/A' };

  const now = new Date();
  const monthStart = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-01';
  const monthEnd = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-31';
  const monthTotal = db.prepare(
    'SELECT COALESCE(SUM(amount),0) AS total FROM expenses WHERE date >= ? AND date <= ?'
  ).get(monthStart, monthEnd).total;

  const mostExpensive = db.prepare(`
    SELECT c.name, SUM(e.amount) AS total
    FROM expenses e JOIN categories c ON e.category_id = c.id
    GROUP BY c.name ORDER BY total DESC LIMIT 1
  `).get() || { name: 'N/A', total: 0 };

  const byCategory = db.prepare(`
    SELECT c.name, SUM(e.amount) AS total, COUNT(*) AS count
    FROM expenses e JOIN categories c ON e.category_id = c.id
    GROUP BY c.name ORDER BY total DESC
  `).all();

  const grandTotal = total.total || 1;
  const categoryBreakdown = byCategory.map(function mapCat(row) {
    return {
      name: row.name,
      total: row.total,
      count: row.count,
      percentage: ((row.total / grandTotal) * 100).toFixed(1)
    };
  });

  return {
    totalCount: total.count,
    totalAmount: total.total,
    average: Math.round(avg * 100) / 100,
    highest: highest,
    lowest: lowest,
    monthTotal: monthTotal,
    mostExpensiveCategory: mostExpensive.name,
    categoryBreakdown: categoryBreakdown
  };
}

// ─── Report ────────────────────────────────────────────────────────────────────

function getReport() {
  const stats = getStatistics();
  const dateRange = db.prepare(
    'SELECT MIN(date) AS earliest, MAX(date) AS latest FROM expenses'
  ).get();

  const now = new Date();
  const genDate = now.toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'medium' });

  let report = '';
  report += 'EXPENSE TRACKER - COMPREHENSIVE REPORT\n';
  report += '=======================================\n\n';
  report += 'Generated: ' + genDate + '\n';
  report += 'Total Expenses: ' + stats.totalCount + '\n\n';
  report += 'FINANCIAL SUMMARY:\n';
  report += '---\n';
  report += 'Total Spent: Rwf ' + stats.totalAmount.toLocaleString() + '\n';
  report += 'Average per Expense: Rwf ' + stats.average.toLocaleString() + '\n';
  report += 'Highest Expense: Rwf ' + (stats.highest.amount || 0).toLocaleString() + '\n';
  report += 'Lowest Expense: Rwf ' + (stats.lowest.amount || 0).toLocaleString() + '\n';
  report += 'Date Range: ' + (dateRange.earliest || 'N/A') + ' to ' + (dateRange.latest || 'N/A') + '\n\n';

  report += 'CATEGORY BREAKDOWN:\n';
  report += '---\n';
  report += padRight('Category', 15) + '| ' + padRight('Amount', 14) + '| ' + padRight('%', 6) + '| ' + padRight('Count', 6) + '| Avg/Trans\n';
  report += '---\n';

  for (const cat of stats.categoryBreakdown) {
    const avgPerTrans = cat.count > 0 ? Math.round(cat.total / cat.count) : 0;
    report += padRight(cat.name, 15) + '| Rwf ' + padRight(cat.total.toLocaleString(), 9) + '| ' + padRight(cat.percentage + '%', 6) + '| ' + padRight(String(cat.count), 6) + '| Rwf ' + avgPerTrans.toLocaleString() + '\n';
  }

  report += '\nSPENDING INSIGHTS:\n';
  report += '---\n';

  let hasInsight = false;
  for (const cat of stats.categoryBreakdown) {
    if (parseFloat(cat.percentage) > 30) {
      report += '- ' + cat.name + ' expenses are high (' + cat.percentage + '% of total). Consider budgeting.\n';
      hasInsight = true;
    }
  }
  if (!hasInsight) {
    report += '- Spending is well-distributed across categories.\n';
  }

  return report;
}

function padRight(str, len) {
  str = String(str);
  while (str.length < len) str += ' ';
  return str;
}

module.exports = {
  getAllCategories,
  addCategory,
  deleteCategory,
  getAllExpenses,
  addExpense,
  updateExpense,
  deleteExpense,
  deleteAllExpenses,
  getStatistics,
  getReport
};
