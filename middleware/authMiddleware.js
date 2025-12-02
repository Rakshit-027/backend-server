const jwt = require('jsonwebtoken');

const protect = (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    try {
      // Get token from header
      token = req.headers.authorization.split(' ')[1];

      // Verify token
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      // Get user from the token
      req.user = decoded;
      next();
    } catch (error) {
      console.error(error);
      res.status(401).json({ message: 'Not authorized, token failed' });
    }
  }

  if (!token) {
    res.status(401).json({ message: 'Not authorized, no token' });
  }
};

/**
 * Role-checking middleware factory.
 * Usage: `auth.checkRole('doctor')` returns middleware that allows only users whose
 * `req.user.role` matches one of the provided roles.
 */
const checkRole = (...roles) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Not authorized' });
  }

  const userRole = req.user.role;
  if (!userRole) {
    return res.status(403).json({ message: 'Forbidden: role not found' });
  }

  if (roles.includes(userRole)) {
    return next();
  }

  return res.status(403).json({ message: 'Forbidden: insufficient role' });
};

module.exports = { protect, checkRole };
