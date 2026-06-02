const express = require('express');
const cors = require('cors');
const path = require('path');
const db = require('./database');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ─── Category routes ───────────────────────────────────────────────────────────

app.get('/api/categories', function getCategories(req, res) {
  try {
    const categories = db.getAllCategories();
    res.json(categories);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/categories', function createCategory(req, res) {
  try {
    const cat = db.addCategory(req.body.name);
    res.status(201).json(cat);
  } catch (err) {
    const status = err.message.includes('UNIQUE') ? 409 : 400;
    res.status(status).json({ error: err.message });
  }
});

app.delete('/api/categories/:id', function removeCategory(req, res) {
  try {
    db.deleteCategory(Number(req.params.id));
    res.json({ success: true });
  } catch (err) {
    const status = err.message.includes('used by') ? 409 : 404;
    res.status(status).json({ error: err.message });
  }
});

// ─── Expense routes ────────────────────────────────────────────────────────────

app.get('/api/expenses', function getExpenses(req, res) {
  try {
    const category = req.query.category || null;
    const expenses = db.getAllExpenses(category);
    res.json(expenses);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/expenses', function createExpense(req, res) {
  try {
    const { category_id, amount, description, date } = req.body;
    const result = db.addExpense(category_id, amount, description, date);
    res.status(201).json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/expenses/:id', function updateExpense(req, res) {
  try {
    const { category_id, amount, description, date } = req.body;
    db.updateExpense(Number(req.params.id), category_id, amount, description, date);
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/expenses/:id', function removeExpense(req, res) {
  try {
    db.deleteExpense(Number(req.params.id));
    res.json({ success: true });
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

app.delete('/api/expenses', function removeAllExpenses(req, res) {
  try {
    db.deleteAllExpenses();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Statistics & Report ───────────────────────────────────────────────────────

app.get('/api/statistics', function getStats(req, res) {
  try {
    const stats = db.getStatistics();
    res.json(stats);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/report', function getReport(req, res) {
  try {
    const report = db.getReport();
    res.json({ report: report });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Start server ──────────────────────────────────────────────────────────────

app.listen(PORT, function onListen() {
  console.log('Expense Tracker running at http://localhost:' + PORT);
});
