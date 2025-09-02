const express = require('express');
const router = express.Router();
const {
  signup,
  login,
  logout,
  getMe,
  updateProfile,
  changePassword,
  deactivateAccount
} = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');
const {
  validateUserSignup,
  validateUserLogin
} = require('../middleware/validation');


router.post('/signup', validateUserSignup, signup);
router.post('/login', validateUserLogin, login);

router.use(authenticate); 

router.post('/logout', logout);
router.get('/me', getMe);
router.put('/profile', updateProfile);
router.put('/change-password', changePassword);
router.delete('/deactivate', deactivateAccount);

module.exports = router;
