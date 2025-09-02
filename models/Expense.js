const mongoose = require('mongoose');

const expenseSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Expense title is required'],
    trim: true,
    minlength: [1, 'Title cannot be empty'],
    maxlength: [100, 'Title cannot exceed 100 characters']
  },
  description: {
    type: String,
    trim: true,
    maxlength: [500, 'Description cannot exceed 500 characters']
  },
  amount: {
    type: Number,
    required: [true, 'Amount is required'],
    min: [0.01, 'Amount must be greater than 0'],
    max: [999999.99, 'Amount cannot exceed 999999.99']
  },
  currency: {
    type: String,
    default: 'INR',
    enum: ['INR', 'USD', 'EUR', 'GBP']
  },
  groupId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Group',
    required: true
  },
  paidBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  splitBetween: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    amount: {
      type: Number,
      required: true,
      min: [0, 'Split amount cannot be negative']
    },
    percentage: {
      type: Number,
      min: [0, 'Percentage cannot be negative'],
      max: [100, 'Percentage cannot exceed 100']
    }
  }],
  splitType: {
    type: String,
    enum: ['equal', 'percentage', 'exact'],
    default: 'equal'
  },
  category: {
    type: String,
    enum: ['food', 'transport', 'entertainment', 'utilities', 'shopping', 'travel', 'other'],
    default: 'other'
  },
  date: {
    type: Date,
    default: Date.now
  },
  receipt: {
    url: String,
    filename: String
  },
  tags: [{
    type: String,
    trim: true,
    maxlength: [20, 'Tag cannot exceed 20 characters']
  }],
  isSettled: {
    type: Boolean,
    default: false
  },
  settledAt: Date,
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  }
}, {
  timestamps: true
});

// Indexes for better query performance
expenseSchema.index({ groupId: 1, date: -1 });
expenseSchema.index({ paidBy: 1 });
expenseSchema.index({ 'splitBetween.user': 1 });
expenseSchema.index({ category: 1 });

// Virtual for split count
expenseSchema.virtual('splitCount').get(function() {
  return this.splitBetween.length;
});

// Method to calculate equal split
expenseSchema.methods.calculateEqualSplit = function() {
  const splitAmount = this.amount / this.splitBetween.length;
  this.splitBetween.forEach(split => {
    split.amount = Math.round(splitAmount * 100) / 100; // Round to 2 decimal places
    split.percentage = (split.amount / this.amount) * 100;
  });
};

// Method to calculate percentage split
expenseSchema.methods.calculatePercentageSplit = function() {
  this.splitBetween.forEach(split => {
    split.amount = Math.round((this.amount * split.percentage / 100) * 100) / 100;
  });
};

// Method to validate exact split
expenseSchema.methods.validateExactSplit = function() {
  const totalSplit = this.splitBetween.reduce((sum, split) => sum + split.amount, 0);
  const difference = Math.abs(totalSplit - this.amount);
  return difference < 0.01; // Allow for small rounding differences
};

// Method to get balance for a user
expenseSchema.methods.getUserBalance = function(userId) {
  const paidAmount = this.paidBy.toString() === userId.toString() ? this.amount : 0;
  const owedAmount = this.splitBetween
    .filter(split => split.user.toString() === userId.toString())
    .reduce((sum, split) => sum + split.amount, 0);
  
  return {
    paid: paidAmount,
    owed: owedAmount,
    net: paidAmount - owedAmount
  };
};

// Method to get settlement data
expenseSchema.methods.getSettlementData = function() {
  const settlements = [];
  const balances = {};
  
  // Calculate balances for each user
  this.splitBetween.forEach(split => {
    const userId = split.user.toString();
    const paidBy = this.paidBy.toString();
    
    if (!balances[userId]) {
      balances[userId] = { paid: 0, owed: 0 };
    }
    if (!balances[paidBy]) {
      balances[paidBy] = { paid: 0, owed: 0 };
    }
    
    balances[userId].owed += split.amount;
    balances[paidBy].paid += this.amount;
  });
  
  // Generate settlement suggestions
  const creditors = [];
  const debtors = [];
  
  Object.entries(balances).forEach(([userId, balance]) => {
    const net = balance.paid - balance.owed;
    if (net > 0.01) {
      creditors.push({ userId, amount: net });
    } else if (net < -0.01) {
      debtors.push({ userId, amount: Math.abs(net) });
    }
  });
  
  // Match creditors with debtors
  creditors.sort((a, b) => b.amount - a.amount);
  debtors.sort((a, b) => b.amount - a.amount);
  
  let i = 0, j = 0;
  while (i < creditors.length && j < debtors.length) {
    const settlement = Math.min(creditors[i].amount, debtors[j].amount);
    settlements.push({
      from: debtors[j].userId,
      to: creditors[i].userId,
      amount: settlement
    });
    
    creditors[i].amount -= settlement;
    debtors[j].amount -= settlement;
    
    if (creditors[i].amount < 0.01) i++;
    if (debtors[j].amount < 0.01) j++;
  }
  
  return settlements;
};

// Pre-save middleware to calculate splits
expenseSchema.pre('save', function(next) {
  if (this.isModified('splitType') || this.isModified('amount') || this.isModified('splitBetween')) {
    switch (this.splitType) {
      case 'equal':
        this.calculateEqualSplit();
        break;
      case 'percentage':
        this.calculatePercentageSplit();
        break;
      case 'exact':
        if (!this.validateExactSplit()) {
          return next(new Error('Exact split amounts do not match total expense amount'));
        }
        break;
    }
  }
  next();
});

// Transform JSON output
expenseSchema.methods.toJSON = function() {
  const expenseObject = this.toObject();
  expenseObject.splitCount = this.splitCount;
  return expenseObject;
};

module.exports = mongoose.model('Expense', expenseSchema);
