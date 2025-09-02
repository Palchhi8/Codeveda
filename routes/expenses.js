const express = require('express');
const router = express.Router();
const {
  createExpense,
  getGroupExpenses,
  getExpense,
  updateExpense,
  deleteExpense,
  getExpenseSummary,
  getExpenseAnalytics
} = require('../controllers/expenseController');
const { authenticate } = require('../middleware/auth');
const {
  validateExpenseCreation,
  validateExpenseUpdate,
  validateExpenseId,
  validatePagination,
  validateDateRange
} = require('../middleware/validation');

// All routes require authentication
router.use(authenticate);

// Expense CRUD operations
router.post('/', validateExpenseCreation, createExpense);
router.get('/summary', validateDateRange, getExpenseSummary);
router.get('/:id', validateExpenseId, getExpense);
router.put('/:id', validateExpenseId, validateExpenseUpdate, updateExpense);
router.delete('/:id', validateExpenseId, deleteExpense);

// Group-specific expense operations
router.get('/group/:groupId', validatePagination, validateDateRange, getGroupExpenses);
router.get('/analytics/:groupId', validateDateRange, getExpenseAnalytics);

module.exports = router;
