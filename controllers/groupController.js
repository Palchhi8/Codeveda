const Group = require('../models/Group');
const User = require('../models/User');
const Expense = require('../models/Expense');


const createGroup = async (req, res) => {
  try {
    const { name, description, members = [] } = req.body;
    const userId = req.user._id;

    const group = new Group({
      name,
      description,
      createdBy: userId,
      members: [
        {
          user: userId,
          role: 'admin',
          joinedAt: new Date()
        }
      ]
    });

   
    for (const memberId of members) {
      if (memberId.toString() !== userId.toString()) {
        // Verify user exists
        const user = await User.findById(memberId);
        if (!user) {
          return res.status(400).json({
            status: 'error',
            message: `User with ID ${memberId} not found`
          });
        }

       
        const existingMember = group.members.find(member => 
          member.user.toString() === memberId.toString()
        );
        
        if (!existingMember) {
          group.members.push({
            user: memberId,
            role: 'member',
            joinedAt: new Date()
          });
        }
      }
    }

    await group.save();

    const allMemberIds = group.members.map(member => member.user);
    await User.updateMany(
      { _id: { $in: allMemberIds } },
      { $addToSet: { groups: group._id } }
    );

  
    await group.populate([
      { path: 'members.user', select: 'name email' },
      { path: 'createdBy', select: 'name email' }
    ]);

    
    req.io.to(`group-${group._id}`).emit('groupCreated', {
      group: group,
      message: `Group "${group.name}" has been created`
    });

    res.status(201).json({
      status: 'success',
      message: 'Group created successfully',
      data: { group }
    });
  } catch (error) {
    console.error('Create group error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error during group creation'
    });
  }
};


const getGroups = async (req, res) => {
  try {
    const userId = req.user._id;
    const { page = 1, limit = 10 } = req.query;

    const groups = await Group.find({
      'members.user': userId,
      isActive: true
    })
    .populate([
      { path: 'members.user', select: 'name email' },
      { path: 'createdBy', select: 'name email' }
    ])
    .sort({ updatedAt: -1 })
    .limit(limit * 1)
    .skip((page - 1) * limit);

    const total = await Group.countDocuments({
      'members.user': userId,
      isActive: true
    });

    res.status(200).json({
      status: 'success',
      data: {
        groups,
        pagination: {
          current: parseInt(page),
          pages: Math.ceil(total / limit),
          total
        }
      }
    });
  } catch (error) {
    console.error('Get groups error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  }
};


const getGroup = async (req, res) => {
  try {
    const group = req.group; 

    
    const recentExpenses = await Expense.find({ groupId: group._id })
      .populate('paidBy', 'name email')
      .populate('splitBetween.user', 'name email')
      .sort({ date: -1 })
      .limit(5);

    const totalExpenses = await Expense.countDocuments({ groupId: group._id });
    const totalAmount = await Expense.aggregate([
      { $match: { groupId: group._id } },
      { $group: { _id: null, total: { $sum: '$amount' } } }
    ]);

    await group.populate([
      { path: 'members.user', select: 'name email' },
      { path: 'createdBy', select: 'name email' }
    ]);

    res.status(200).json({
      status: 'success',
      data: {
        group,
        statistics: {
          totalExpenses,
          totalAmount: totalAmount[0]?.total || 0,
          memberCount: group.members.length
        },
        recentExpenses
      }
    });
  } catch (error) {
    console.error('Get group error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  }
};


const updateGroup = async (req, res) => {
  try {
    const group = req.group; 
    const { name, description, settings } = req.body;

    const updateData = {};
    if (name) updateData.name = name;
    if (description !== undefined) updateData.description = description;
    if (settings) updateData.settings = { ...group.settings, ...settings };

    const updatedGroup = await Group.findByIdAndUpdate(
      group._id,
      updateData,
      { new: true, runValidators: true }
    ).populate([
      { path: 'members.user', select: 'name email' },
      { path: 'createdBy', select: 'name email' }
    ]);

  
    req.io.to(`group-${group._id}`).emit('groupUpdated', {
      group: updatedGroup,
      message: `Group "${updatedGroup.name}" has been updated`
    });

    res.status(200).json({
      status: 'success',
      message: 'Group updated successfully',
      data: { group: updatedGroup }
    });
  } catch (error) {
    console.error('Update group error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error during group update'
    });
  }
};

const addMember = async (req, res) => {
  try {
    const group = req.group; // Set by authorizeGroupAdmin middleware
    const { userId, role = 'member' } = req.body;

    
    const user = await User.findById(userId);
    if (!user) {
      return res.status(400).json({
        status: 'error',
        message: 'User not found'
      });
    }

    if (group.isMember(userId)) {
      return res.status(400).json({
        status: 'error',
        message: 'User is already a member of this group'
      });
    }

   
    await group.addMember(userId, role);

    // Add group to user's groups array
    await User.findByIdAndUpdate(userId, {
      $addToSet: { groups: group._id }
    });

    // Populate updated group
    await group.populate([
      { path: 'members.user', select: 'name email' },
      { path: 'createdBy', select: 'name email' }
    ]);

    // Emit real-time update
    req.io.to(`group-${group._id}`).emit('memberAdded', {
      group: group,
      newMember: { user, role },
      message: `${user.name} has been added to the group`
    });

    res.status(200).json({
      status: 'success',
      message: 'Member added successfully',
      data: { group }
    });
  } catch (error) {
    console.error('Add member error:', error);
    if (error.message === 'User is already a member of this group') {
      return res.status(400).json({
        status: 'error',
        message: error.message
      });
    }
    res.status(500).json({
      status: 'error',
      message: 'Internal server error during member addition'
    });
  }
};

// @desc    Remove member from group
// @route   DELETE /api/groups/:id/members/:userId
// @access  Private (Group admins only)
const removeMember = async (req, res) => {
  try {
    const group = req.group; // Set by authorizeGroupAdmin middleware
    const { userId } = req.params;

    // Check if user is a member
    if (!group.isMember(userId)) {
      return res.status(400).json({
        status: 'error',
        message: 'User is not a member of this group'
      });
    }

    // Prevent removing the last admin
    const adminCount = group.members.filter(member => member.role === 'admin').length;
    const memberToRemove = group.members.find(member => member.user.toString() === userId);
    
    if (memberToRemove.role === 'admin' && adminCount === 1) {
      return res.status(400).json({
        status: 'error',
        message: 'Cannot remove the last admin from the group'
      });
    }

    // Get user info before removal
    const user = await User.findById(userId);

    // Remove member from group
    await group.removeMember(userId);

    // Remove group from user's groups array
    await User.findByIdAndUpdate(userId, {
      $pull: { groups: group._id }
    });

    // Populate updated group
    await group.populate([
      { path: 'members.user', select: 'name email' },
      { path: 'createdBy', select: 'name email' }
    ]);

    // Emit real-time update
    req.io.to(`group-${group._id}`).emit('memberRemoved', {
      group: group,
      removedMember: user,
      message: `${user.name} has been removed from the group`
    });

    res.status(200).json({
      status: 'success',
      message: 'Member removed successfully',
      data: { group }
    });
  } catch (error) {
    console.error('Remove member error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error during member removal'
    });
  }
};

// @desc    Join group by invitation code
// @route   POST /api/groups/join
// @access  Private
const joinGroupByCode = async (req, res) => {
  try {
    const { invitationCode } = req.body;
    const userId = req.user._id;

    // Find group by invitation code
    const group = await Group.findOne({ 
      invitationCode,
      isActive: true 
    });

    if (!group) {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid invitation code'
      });
    }

    // Check if user is already a member
    if (group.isMember(userId)) {
      return res.status(400).json({
        status: 'error',
        message: 'You are already a member of this group'
      });
    }

    // Add user to group
    await group.addMember(userId, 'member');

    // Add group to user's groups array
    await User.findByIdAndUpdate(userId, {
      $addToSet: { groups: group._id }
    });

    // Populate group data
    await group.populate([
      { path: 'members.user', select: 'name email' },
      { path: 'createdBy', select: 'name email' }
    ]);

    // Emit real-time update
    req.io.to(`group-${group._id}`).emit('memberJoined', {
      group: group,
      newMember: req.user,
      message: `${req.user.name} has joined the group`
    });

    res.status(200).json({
      status: 'success',
      message: 'Successfully joined the group',
      data: { group }
    });
  } catch (error) {
    console.error('Join group error:', error);
    if (error.message === 'User is already a member of this group') {
      return res.status(400).json({
        status: 'error',
        message: error.message
      });
    }
    res.status(500).json({
      status: 'error',
      message: 'Internal server error during group join'
    });
  }
};

// @desc    Leave group
// @route   POST /api/groups/:id/leave
// @access  Private (Group members only)
const leaveGroup = async (req, res) => {
  try {
    const group = req.group; // Set by authorizeGroupMember middleware
    const userId = req.user._id;

    // Check if user is the creator
    if (group.createdBy.toString() === userId.toString()) {
      return res.status(400).json({
        status: 'error',
        message: 'Group creator cannot leave the group. Transfer ownership or delete the group instead.'
      });
    }

    // Prevent leaving if user is the last admin
    const adminCount = group.members.filter(member => member.role === 'admin').length;
    const memberToLeave = group.members.find(member => member.user.toString() === userId);
    
    if (memberToLeave.role === 'admin' && adminCount === 1) {
      return res.status(400).json({
        status: 'error',
        message: 'Cannot leave as the last admin. Promote another member to admin first.'
      });
    }

    // Remove user from group
    await group.removeMember(userId);

    // Remove group from user's groups array
    await User.findByIdAndUpdate(userId, {
      $pull: { groups: group._id }
    });

    // Populate updated group
    await group.populate([
      { path: 'members.user', select: 'name email' },
      { path: 'createdBy', select: 'name email' }
    ]);

    // Emit real-time update
    req.io.to(`group-${group._id}`).emit('memberLeft', {
      group: group,
      leftMember: req.user,
      message: `${req.user.name} has left the group`
    });

    res.status(200).json({
      status: 'success',
      message: 'Successfully left the group',
      data: { group }
    });
  } catch (error) {
    console.error('Leave group error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error during group leave'
    });
  }
};

// @desc    Delete group
// @route   DELETE /api/groups/:id
// @access  Private (Group creator only)
const deleteGroup = async (req, res) => {
  try {
    const group = req.group; // Set by authorizeGroupMember middleware
    const userId = req.user._id;

    // Check if user is the creator
    if (group.createdBy.toString() !== userId.toString()) {
      return res.status(403).json({
        status: 'error',
        message: 'Only the group creator can delete the group'
      });
    }

    // Get all member IDs
    const memberIds = group.members.map(member => member.user);

    // Remove group from all users' groups array
    await User.updateMany(
      { _id: { $in: memberIds } },
      { $pull: { groups: group._id } }
    );

    // Delete all expenses in the group
    await Expense.deleteMany({ groupId: group._id });

    // Delete the group
    await Group.findByIdAndDelete(group._id);

    // Emit real-time update
    req.io.to(`group-${group._id}`).emit('groupDeleted', {
      groupId: group._id,
      message: `Group "${group.name}" has been deleted`
    });

    res.status(200).json({
      status: 'success',
      message: 'Group deleted successfully'
    });
  } catch (error) {
    console.error('Delete group error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error during group deletion'
    });
  }
};


const getGroupBalance = async (req, res) => {
  try {
    const group = req.group; 
    const userId = req.user._id;

   
    const expenses = await Expense.find({ groupId: group._id })
      .populate('paidBy', 'name email')
      .populate('splitBetween.user', 'name email');


    const balances = {};
    const settlements = [];

 
    group.members.forEach(member => {
      balances[member.user.toString()] = {
        user: member.user,
        paid: 0,
        owed: 0,
        net: 0
      };
    });

    
    expenses.forEach(expense => {
      const paidBy = expense.paidBy._id.toString();
      balances[paidBy].paid += expense.amount;

      expense.splitBetween.forEach(split => {
        const userId = split.user._id.toString();
        balances[userId].owed += split.amount;
      });
    });

   
    Object.values(balances).forEach(balance => {
      balance.net = balance.paid - balance.owed;
    });

 
    const creditors = [];
    const debtors = [];

    Object.values(balances).forEach(balance => {
      if (balance.net > 0.01) {
        creditors.push(balance);
      } else if (balance.net < -0.01) {
        debtors.push(balance);
      }
    });

  
    creditors.sort((a, b) => b.net - a.net);
    debtors.sort((a, b) => a.net - b.net);

    let i = 0, j = 0;
    while (i < creditors.length && j < debtors.length) {
      const settlement = Math.min(creditors[i].net, Math.abs(debtors[j].net));
      settlements.push({
        from: debtors[j].user,
        to: creditors[i].user,
        amount: settlement
      });

      creditors[i].net -= settlement;
      debtors[j].net += settlement;

      if (creditors[i].net < 0.01) i++;
      if (debtors[j].net > -0.01) j++;
    }

    res.status(200).json({
      status: 'success',
      data: {
        balances: Object.values(balances),
        settlements,
        totalExpenses: expenses.length,
        totalAmount: expenses.reduce((sum, expense) => sum + expense.amount, 0)
      }
    });
  } catch (error) {
    console.error('Get group balance error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error'
    });
  }
};

module.exports = {
  createGroup,
  getGroups,
  getGroup,
  updateGroup,
  addMember,
  removeMember,
  joinGroupByCode,
  leaveGroup,
  deleteGroup,
  getGroupBalance
};
