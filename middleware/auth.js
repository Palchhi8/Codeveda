const jwt = require('jsonwebtoken');
const User = require('../models/User');

// Generate JWT token
const generateToken = (userId) => {
  return jwt.sign({ userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRE || '7d'
  });
};

// Verify JWT token
const verifyToken = (token) => {
  return jwt.verify(token, process.env.JWT_SECRET);
};

// Authentication middleware
const authenticate = async (req, res, next) => {
  try {
    let token;

    // Check for token in Authorization header
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    }
    // Check for token in cookies
    else if (req.cookies && req.cookies.token) {
      token = req.cookies.token;
    }

    if (!token) {
      return res.status(401).json({
        status: 'error',
        message: 'Access denied. No token provided.'
      });
    }

    // Verify token
    const decoded = verifyToken(token);
    
    // Get user from database
    const user = await User.findById(decoded.userId);
    if (!user) {
      return res.status(401).json({
        status: 'error',
        message: 'Token is valid but user no longer exists.'
      });
    }

    if (!user.isActive) {
      return res.status(401).json({
        status: 'error',
        message: 'Account is deactivated.'
      });
    }

    // Add user to request object
    req.user = user;
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        status: 'error',
        message: 'Invalid token.'
      });
    } else if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        status: 'error',
        message: 'Token has expired.'
      });
    }
    
    console.error('Auth middleware error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Internal server error during authentication.'
    });
  }
};

// Optional authentication middleware (doesn't fail if no token)
const optionalAuth = async (req, res, next) => {
  try {
    let token;

    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    } else if (req.cookies && req.cookies.token) {
      token = req.cookies.token;
    }

    if (token) {
      const decoded = verifyToken(token);
      const user = await User.findById(decoded.userId);
      if (user && user.isActive) {
        req.user = user;
      }
    }

    next();
  } catch (error) {
    // Continue without authentication if token is invalid
    next();
  }
};

// Role-based authorization middleware
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        status: 'error',
        message: 'Authentication required.'
      });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        status: 'error',
        message: 'Access denied. Insufficient permissions.'
      });
    }

    next();
  };
};

// Group membership authorization
const authorizeGroupMember = async (req, res, next) => {
  try {
    const Group = require('../models/Group');
    const groupId = req.params.groupId || req.params.id;
    
    if (!groupId) {
      return res.status(400).json({
        status: 'error',
        message: 'Group ID is required.'
      });
    }

    const group = await Group.findById(groupId);
    if (!group) {
      return res.status(404).json({
        status: 'error',
        message: 'Group not found.'
      });
    }

    if (!group.isMember(req.user._id)) {
      return res.status(403).json({
        status: 'error',
        message: 'Access denied. You are not a member of this group.'
      });
    }

    req.group = group;
    next();
  } catch (error) {
    console.error('Group authorization error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Internal server error during group authorization.'
    });
  }
};

// Group admin authorization
const authorizeGroupAdmin = async (req, res, next) => {
  try {
    const Group = require('../models/Group');
    const groupId = req.params.groupId || req.params.id;
    
    if (!groupId) {
      return res.status(400).json({
        status: 'error',
        message: 'Group ID is required.'
      });
    }

    const group = await Group.findById(groupId);
    if (!group) {
      return res.status(404).json({
        status: 'error',
        message: 'Group not found.'
      });
    }

    if (!group.isMember(req.user._id)) {
      return res.status(403).json({
        status: 'error',
        message: 'Access denied. You are not a member of this group.'
      });
    }

    if (!group.isAdmin(req.user._id) && req.user.role !== 'groupAdmin') {
      return res.status(403).json({
        status: 'error',
        message: 'Access denied. Admin privileges required.'
      });
    }

    req.group = group;
    next();
  } catch (error) {
    console.error('Group admin authorization error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Internal server error during group admin authorization.'
    });
  }
};

module.exports = {
  generateToken,
  verifyToken,
  authenticate,
  optionalAuth,
  authorize,
  authorizeGroupMember,
  authorizeGroupAdmin
};
