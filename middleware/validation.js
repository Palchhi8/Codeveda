const { body, param, query, validationResult } = require('express-validator');

// Handle validation errors
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      status: 'error',
      message: 'Validation failed',
      errors: errors.array()
    });
  }
  next();
};

// User validation rules
const validateUserSignup = [
  body('name')
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Name must be between 2 and 50 characters'),
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid email'),
  body('password')
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters long')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('Password must contain at least one lowercase letter, one uppercase letter, and one number'),
  handleValidationErrors
];

const validateUserLogin = [
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid email'),
  body('password')
    .notEmpty()
    .withMessage('Password is required'),
  handleValidationErrors
];

// Group validation rules
const validateGroupCreation = [
  body('name')
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Group name must be between 2 and 50 characters'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 200 })
    .withMessage('Description cannot exceed 200 characters'),
  body('members')
    .optional()
    .isArray()
    .withMessage('Members must be an array'),
  body('members.*')
    .optional()
    .isMongoId()
    .withMessage('Invalid member ID format'),
  handleValidationErrors
];

const validateGroupUpdate = [
  body('name')
    .optional()
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Group name must be between 2 and 50 characters'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 200 })
    .withMessage('Description cannot exceed 200 characters'),
  handleValidationErrors
];

const validateGroupId = [
  param('id')
    .isMongoId()
    .withMessage('Invalid group ID format'),
  handleValidationErrors
];

// Expense validation rules
const validateExpenseCreation = [
  body('title')
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Title must be between 1 and 100 characters'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Description cannot exceed 500 characters'),
  body('amount')
    .isFloat({ min: 0.01, max: 999999.99 })
    .withMessage('Amount must be between 0.01 and 999999.99'),
  body('currency')
    .optional()
    .isIn(['INR', 'USD', 'EUR', 'GBP'])
    .withMessage('Invalid currency'),
  body('paidBy')
    .isMongoId()
    .withMessage('Invalid payer ID format'),
  body('splitBetween')
    .isArray({ min: 1 })
    .withMessage('At least one person must be included in the split'),
  body('splitBetween.*.user')
    .isMongoId()
    .withMessage('Invalid user ID in split'),
  body('splitBetween.*.amount')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Split amount must be a positive number'),
  body('splitBetween.*.percentage')
    .optional()
    .isFloat({ min: 0, max: 100 })
    .withMessage('Split percentage must be between 0 and 100'),
  body('splitType')
    .optional()
    .isIn(['equal', 'percentage', 'exact'])
    .withMessage('Invalid split type'),
  body('category')
    .optional()
    .isIn(['food', 'transport', 'entertainment', 'utilities', 'shopping', 'travel', 'other'])
    .withMessage('Invalid category'),
  body('date')
    .optional()
    .isISO8601()
    .withMessage('Invalid date format'),
  handleValidationErrors
];

const validateExpenseUpdate = [
  body('title')
    .optional()
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Title must be between 1 and 100 characters'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Description cannot exceed 500 characters'),
  body('amount')
    .optional()
    .isFloat({ min: 0.01, max: 999999.99 })
    .withMessage('Amount must be between 0.01 and 999999.99'),
  body('currency')
    .optional()
    .isIn(['INR', 'USD', 'EUR', 'GBP'])
    .withMessage('Invalid currency'),
  body('paidBy')
    .optional()
    .isMongoId()
    .withMessage('Invalid payer ID format'),
  body('splitBetween')
    .optional()
    .isArray({ min: 1 })
    .withMessage('At least one person must be included in the split'),
  body('splitBetween.*.user')
    .optional()
    .isMongoId()
    .withMessage('Invalid user ID in split'),
  body('splitBetween.*.amount')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Split amount must be a positive number'),
  body('splitBetween.*.percentage')
    .optional()
    .isFloat({ min: 0, max: 100 })
    .withMessage('Split percentage must be between 0 and 100'),
  body('splitType')
    .optional()
    .isIn(['equal', 'percentage', 'exact'])
    .withMessage('Invalid split type'),
  body('category')
    .optional()
    .isIn(['food', 'transport', 'entertainment', 'utilities', 'shopping', 'travel', 'other'])
    .withMessage('Invalid category'),
  body('date')
    .optional()
    .isISO8601()
    .withMessage('Invalid date format'),
  handleValidationErrors
];

const validateExpenseId = [
  param('id')
    .isMongoId()
    .withMessage('Invalid expense ID format'),
  handleValidationErrors
];

// Query validation
const validatePagination = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100'),
  handleValidationErrors
];

const validateDateRange = [
  query('startDate')
    .optional()
    .isISO8601()
    .withMessage('Invalid start date format'),
  query('endDate')
    .optional()
    .isISO8601()
    .withMessage('Invalid end date format'),
  handleValidationErrors
];

module.exports = {
  handleValidationErrors,
  validateUserSignup,
  validateUserLogin,
  validateGroupCreation,
  validateGroupUpdate,
  validateGroupId,
  validateExpenseCreation,
  validateExpenseUpdate,
  validateExpenseId,
  validatePagination,
  validateDateRange
};
