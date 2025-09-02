const express = require('express');
const router = express.Router();
const {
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
} = require('../controllers/groupController');
const { authenticate, authorizeGroupMember, authorizeGroupAdmin } = require('../middleware/auth');
const {
  validateGroupCreation,
  validateGroupUpdate,
  validateGroupId,
  validatePagination
} = require('../middleware/validation');

// All routes require authentication
router.use(authenticate);

// Public group operations
router.post('/join', joinGroupByCode);

// Group CRUD operations
router.post('/', validateGroupCreation, createGroup);
router.get('/', validatePagination, getGroups);
router.get('/:id', validateGroupId, authorizeGroupMember, getGroup);
router.put('/:id', validateGroupId, validateGroupUpdate, authorizeGroupAdmin, updateGroup);
router.delete('/:id', validateGroupId, authorizeGroupMember, deleteGroup);

// Group member operations
router.post('/:id/members', validateGroupId, authorizeGroupAdmin, addMember);
router.delete('/:id/members/:userId', validateGroupId, authorizeGroupAdmin, removeMember);
router.post('/:id/leave', validateGroupId, authorizeGroupMember, leaveGroup);

// Group analytics
router.get('/:id/balance', validateGroupId, authorizeGroupMember, getGroupBalance);

module.exports = router;
