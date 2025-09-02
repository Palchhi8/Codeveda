const Expense = require('../models/Expense');
const Group = require('../models/Group');
const User = require('../models/User');

// @desc    Create a new expense
// @route   POST /api/expenses
// @access  Private
const createExpense = async (req, res) => {
  try {
    const {
      title,
      description,
      amount,
      currency = 'INR',
      groupId,
      paidBy,
      splitBetween,
      splitType = 'equal',
      category = 'other',
      date,
      tags = []
    } = req.body;

    const userId = req.user._id;

    // Verify group exists and user is a member
    const group = await Group.findById(groupId);
    if (!group) {
      return res.status(404).json({
        status: 'error',
        message: 'Group not found'
      });
    }

    if (!group.isMember(userId)) {
      return res.status(403).json({
        status: 'error',
        message: 'You are not a member of this group'
      });
    }

    // Verify payer is a group member
    if (!group.isMember(paidBy)) {
      return res.status(400).json({
        status: 'error',
        message: 'Payer must be a member of the group'
      });
    }

    // Verify all split members are group members
    const splitUserIds = splitBetween.map(split => split.user.toString());
    const groupMemberIds = group.members.map(member => member.user.toString());
    
    for (const splitUserId of splitUserIds) {
      if (!groupMemberIds.includes(splitUserId)) {
        return res.status(400).json({
          status: 'error',
          message: 'All split members must be group members'
        });
      }
    }

    // Create expense
    const expense = new Expense({
      title,
      description,
      amount,
      currency,
      groupId,
      paidBy,
      splitBetween,
      splitType,
      category,
      date: date ? new Date(date) : new Date(),
      tags,
      createdBy: userId
    });

    await expense.save();

    // Add expense to group
    await Group.findByIdAndUpdate(groupId, {
      $push: { expenses: expense._id }
    });

    // Populate expense data
    await expense.populate([
      { path: 'paidBy', select: 'name email' },
      { path: 'splitBetween.user', select: 'name email' },
      { path: 'createdBy', select: 'name email' }
    ]);

    // Emit real-time update
    req.io.to(`group-${groupId}`).emit('expenseAdded', {
      expense,
      message: `New expense "${title}" added by ${req.user.name}`
    });

    res.status(201).json({
      status: 'success',
      message: 'Expense created successfully',
      data: { expense }
    });
  } catch (error) {
    console.error('Create expense error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error during expense creation'
    });
  }
};

// @desc    Get expenses for a group
// @route   GET /api/expenses/group/:groupId
// @access  Private (Group members only)
const getGroupExpenses = async (req, res) => {
  try {
    const { groupId } = req.params;
    const { page = 1, limit = 20, category, startDate, endDate } = req.query;
    const userId = req.user._id;

    // Verify group exists and user is a member
    const group = await Group.findById(groupId);
    if (!group) {
      return res.status(404).json({
        status: 'error',
        message: 'Group not found'
      });
    }

    if (!group.isMember(userId)) {
      return res.status(403).json({
        status: 'error',
        message: 'You are not a member of this group'
      });
    }

    // Build query
    const query = { groupId };
    
    if (category) {
      query.category = category;
    }
    
    if (startDate || endDate) {
      query.date = {};
      if (startDate) query.date.$gte = new Date(startDate);
      if (endDate) query.date.$lte = new Date(endDate);
    }

    // Get expenses with pagination
    const expenses = await Expense.find(query)
      .populate([
        { path: 'paidBy', select: 'name email' },
        { path: 'splitBetween.user', select: 'name email' },
        { path: 'createdBy', select: 'name email' }
      ])
      .sort({ date: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Expense.countDocuments(query);

    // Calculate summary statistics
    const summary = await Expense.aggregate([
      { $match: query },
      {
        $group: {
          _id: null,
          totalAmount: { $sum: '$amount' },
          totalExpenses: { $sum: 1 },
          averageAmount: { $avg: '$amount' }
        }
      }
    ]);

    res.status(200).json({
      status: 'success',
      data: {
        expenses,
        pagination: {
          current: parseInt(page),
          pages: Math.ceil(total / limit),
          total
        },
        summary: summary[0] || {
          totalAmount: 0,
          totalExpenses: 0,
          averageAmount: 0
        }
      }
    });
  } catch (error) {
    console.error('Get group expenses error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  }
};

// @desc    Get expense by ID
// @route   GET /api/expenses/:id
// @access  Private (Group members only)
const getExpense = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;

    const expense = await Expense.findById(id)
      .populate([
        { path: 'paidBy', select: 'name email' },
        { path: 'splitBetween.user', select: 'name email' },
        { path: 'createdBy', select: 'name email' }
      ]);

    if (!expense) {
      return res.status(404).json({
        status: 'error',
        message: 'Expense not found'
      });
    }

    // Verify user is a member of the group
    const group = await Group.findById(expense.groupId);
    if (!group || !group.isMember(userId)) {
      return res.status(403).json({
        status: 'error',
        message: 'Access denied'
      });
    }

    res.status(200).json({
      status: 'success',
      data: { expense }
    });
  } catch (error) {
    console.error('Get expense error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  }
};

// @desc    Update expense
// @route   PUT /api/expenses/:id
// @access  Private (Expense creator or group admin only)
const updateExpense = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;
    const updateData = req.body;

    const expense = await Expense.findById(id);
    if (!expense) {
      return res.status(404).json({
        status: 'error',
        message: 'Expense not found'
      });
    }

    // Verify user has permission to update
    const group = await Group.findById(expense.groupId);
    if (!group || !group.isMember(userId)) {
      return res.status(403).json({
        status: 'error',
        message: 'Access denied'
      });
    }

    // Check if user is the creator or group admin
    const isCreator = expense.createdBy.toString() === userId.toString();
    const isGroupAdmin = group.isAdmin(userId);

    if (!isCreator && !isGroupAdmin) {
      return res.status(403).json({
        status: 'error',
        message: 'Only the expense creator or group admin can update this expense'
      });
    }

    // If updating split members, verify they are group members
    if (updateData.splitBetween) {
      const splitUserIds = updateData.splitBetween.map(split => split.user.toString());
      const groupMemberIds = group.members.map(member => member.user.toString());
      
      for (const splitUserId of splitUserIds) {
        if (!groupMemberIds.includes(splitUserId)) {
          return res.status(400).json({
            status: 'error',
            message: 'All split members must be group members'
          });
        }
      }
    }

    // If updating payer, verify they are a group member
    if (updateData.paidBy && !group.isMember(updateData.paidBy)) {
      return res.status(400).json({
        status: 'error',
        message: 'Payer must be a member of the group'
      });
    }

    const updatedExpense = await Expense.findByIdAndUpdate(
      id,
      updateData,
      { new: true, runValidators: true }
    ).populate([
      { path: 'paidBy', select: 'name email' },
      { path: 'splitBetween.user', select: 'name email' },
      { path: 'createdBy', select: 'name email' }
    ]);

    // Emit real-time update
    req.io.to(`group-${expense.groupId}`).emit('expenseUpdated', {
      expense: updatedExpense,
      message: `Expense "${updatedExpense.title}" has been updated`
    });

    res.status(200).json({
      status: 'success',
      message: 'Expense updated successfully',
      data: { expense: updatedExpense }
    });
  } catch (error) {
    console.error('Update expense error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error during expense update'
    });
  }
};

// @desc    Delete expense
// @route   DELETE /api/expenses/:id
// @access  Private (Expense creator or group admin only)
const deleteExpense = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;

    const expense = await Expense.findById(id);
    if (!expense) {
      return res.status(404).json({
        status: 'error',
        message: 'Expense not found'
      });
    }

    // Verify user has permission to delete
    const group = await Group.findById(expense.groupId);
    if (!group || !group.isMember(userId)) {
      return res.status(403).json({
        status: 'error',
        message: 'Access denied'
      });
    }

    // Check if user is the creator or group admin
    const isCreator = expense.createdBy.toString() === userId.toString();
    const isGroupAdmin = group.isAdmin(userId);

    if (!isCreator && !isGroupAdmin) {
      return res.status(403).json({
        status: 'error',
        message: 'Only the expense creator or group admin can delete this expense'
      });
    }

    // Remove expense from group
    await Group.findByIdAndUpdate(expense.groupId, {
      $pull: { expenses: expense._id }
    });

    // Delete the expense
    await Expense.findByIdAndDelete(id);

    // Emit real-time update
    req.io.to(`group-${expense.groupId}`).emit('expenseDeleted', {
      expenseId: id,
      expenseTitle: expense.title,
      message: `Expense "${expense.title}" has been deleted`
    });

    res.status(200).json({
      status: 'success',
      message: 'Expense deleted successfully'
    });
  } catch (error) {
    console.error('Delete expense error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error during expense deletion'
    });
  }
};

// @desc    Get user's expense summary across all groups
// @route   GET /api/expenses/summary
// @access  Private
const getExpenseSummary = async (req, res) => {
  try {
    const userId = req.user._id;
    const { startDate, endDate } = req.query;

    // Build date filter
    const dateFilter = {};
    if (startDate || endDate) {
      dateFilter.date = {};
      if (startDate) dateFilter.date.$gte = new Date(startDate);
      if (endDate) dateFilter.date.$lte = new Date(endDate);
    }

    // Get user's groups
    const user = await User.findById(userId).populate('groups');
    const groupIds = user.groups.map(group => group._id);

    // Calculate total paid
    const totalPaid = await Expense.aggregate([
      {
        $match: {
          paidBy: userId,
          groupId: { $in: groupIds },
          ...dateFilter
        }
      },
      { $group: { _id: null, total: { $sum: '$amount' } } }
    ]);

    // Calculate total owed
    const totalOwed = await Expense.aggregate([
      {
        $match: {
          groupId: { $in: groupIds },
          'splitBetween.user': userId,
          ...dateFilter
        }
      },
      { $unwind: '$splitBetween' },
      {
        $match: {
          'splitBetween.user': userId
        }
      },
      { $group: { _id: null, total: { $sum: '$splitBetween.amount' } } }
    ]);

    // Get expenses by category
    const expensesByCategory = await Expense.aggregate([
      {
        $match: {
          groupId: { $in: groupIds },
          $or: [
            { paidBy: userId },
            { 'splitBetween.user': userId }
          ],
          ...dateFilter
        }
      },
      { $group: { _id: '$category', total: { $sum: '$amount' }, count: { $sum: 1 } } },
      { $sort: { total: -1 } }
    ]);

    // Get recent expenses
    const recentExpenses = await Expense.find({
      groupId: { $in: groupIds },
      $or: [
        { paidBy: userId },
        { 'splitBetween.user': userId }
      ],
      ...dateFilter
    })
    .populate([
      { path: 'paidBy', select: 'name email' },
      { path: 'splitBetween.user', select: 'name email' },
      { path: 'groupId', select: 'name' }
    ])
    .sort({ date: -1 })
    .limit(10);

    res.status(200).json({
      status: 'success',
      data: {
        summary: {
          totalPaid: totalPaid[0]?.total || 0,
          totalOwed: totalOwed[0]?.total || 0,
          netBalance: (totalPaid[0]?.total || 0) - (totalOwed[0]?.total || 0)
        },
        expensesByCategory,
        recentExpenses
      }
    });
  } catch (error) {
    console.error('Get expense summary error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  }
};

// @desc    Get expense analytics for a group
// @route   GET /api/expenses/analytics/:groupId
// @access  Private (Group members only)
const getExpenseAnalytics = async (req, res) => {
  try {
    const { groupId } = req.params;
    const { startDate, endDate } = req.query;
    const userId = req.user._id;

    // Verify group exists and user is a member
    const group = await Group.findById(groupId);
    if (!group) {
      return res.status(404).json({
        status: 'error',
        message: 'Group not found'
      });
    }

    if (!group.isMember(userId)) {
      return res.status(403).json({
        status: 'error',
        message: 'You are not a member of this group'
      });
    }

    // Build date filter
    const dateFilter = {};
    if (startDate || endDate) {
      dateFilter.date = {};
      if (startDate) dateFilter.date.$gte = new Date(startDate);
      if (endDate) dateFilter.date.$lte = new Date(endDate);
    }

    // Get expenses by category
    const expensesByCategory = await Expense.aggregate([
      {
        $match: {
          groupId: groupId,
          ...dateFilter
        }
      },
      {
        $group: {
          _id: '$category',
          total: { $sum: '$amount' },
          count: { $sum: 1 },
          average: { $avg: '$amount' }
        }
      },
      { $sort: { total: -1 } }
    ]);

    // Get expenses by member (who paid)
    const expensesByMember = await Expense.aggregate([
      {
        $match: {
          groupId: groupId,
          ...dateFilter
        }
      },
      {
        $group: {
          _id: '$paidBy',
          total: { $sum: '$amount' },
          count: { $sum: 1 }
        }
      },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'user'
        }
      },
      { $unwind: '$user' },
      {
        $project: {
          _id: 1,
          name: '$user.name',
          email: '$user.email',
          total: 1,
          count: 1
        }
      },
      { $sort: { total: -1 } }
    ]);

    // Get monthly spending trend
    const monthlyTrend = await Expense.aggregate([
      {
        $match: {
          groupId: groupId,
          ...dateFilter
        }
      },
      {
        $group: {
          _id: {
            year: { $year: '$date' },
            month: { $month: '$date' }
          },
          total: { $sum: '$amount' },
          count: { $sum: 1 }
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } }
    ]);

    // Get top expenses
    const topExpenses = await Expense.find({
      groupId: groupId,
      ...dateFilter
    })
    .populate([
      { path: 'paidBy', select: 'name email' },
      { path: 'splitBetween.user', select: 'name email' }
    ])
    .sort({ amount: -1 })
    .limit(5);

    res.status(200).json({
      status: 'success',
      data: {
        expensesByCategory,
        expensesByMember,
        monthlyTrend,
        topExpenses
      }
    });
  } catch (error) {
    console.error('Get expense analytics error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  }
};

module.exports = {
  createExpense,
  getGroupExpenses,
  getExpense,
  updateExpense,
  deleteExpense,
  getExpenseSummary,
  getExpenseAnalytics
};
