# Smart Expense Splitter - Backend API

A comprehensive backend API for managing shared expenses among groups of people. Built with Node.js, Express, MongoDB, and Socket.io for real-time updates.

## Features

- **User Authentication**: JWT-based authentication with bcrypt password hashing
- **Group Management**: Create, join, and manage expense groups
- **Expense Tracking**: Add, edit, and delete shared expenses
- **Smart Splitting**: Equal, percentage, or exact amount splitting
- **Real-time Updates**: WebSocket integration for live notifications
- **Balance Calculations**: Automatic calculation of who owes whom
- **Analytics**: Comprehensive expense analytics and reporting
- **Security**: Rate limiting, CORS, helmet, and input validation

## Tech Stack

- **Runtime**: Node.js
- **Framework**: Express.js
- **Database**: MongoDB with Mongoose ODM
- **Authentication**: JWT (JSON Web Tokens)
- **Real-time**: Socket.io
- **Security**: Helmet, CORS, Rate Limiting
- **Validation**: Express-validator

## API Endpoints

### Authentication
- `POST /api/auth/signup` - Register new user
- `POST /api/auth/login` - User login
- `POST /api/auth/logout` - User logout
- `GET /api/auth/me` - Get current user
- `PUT /api/auth/profile` - Update user profile
- `PUT /api/auth/change-password` - Change password
- `DELETE /api/auth/deactivate` - Deactivate account

### Groups
- `POST /api/groups` - Create new group
- `GET /api/groups` - Get user's groups
- `GET /api/groups/:id` - Get group details
- `PUT /api/groups/:id` - Update group
- `DELETE /api/groups/:id` - Delete group
- `POST /api/groups/join` - Join group by invitation code
- `POST /api/groups/:id/members` - Add member to group
- `DELETE /api/groups/:id/members/:userId` - Remove member from group
- `POST /api/groups/:id/leave` - Leave group
- `GET /api/groups/:id/balance` - Get group balance summary

### Expenses
- `POST /api/expenses` - Create new expense
- `GET /api/expenses/summary` - Get user's expense summary
- `GET /api/expenses/:id` - Get expense details
- `PUT /api/expenses/:id` - Update expense
- `DELETE /api/expenses/:id` - Delete expense
- `GET /api/expenses/group/:groupId` - Get group expenses
- `GET /api/expenses/analytics/:groupId` - Get group expense analytics

## Installation

1. Clone the repository
```bash
git clone <repository-url>
cd smart-expense-splitter-backend
```

2. Install dependencies
```bash
npm install
```

3. Create environment file
```bash
# Create .env file with the following variables:
```

4. Configure environment variables in `.env`
```env
MONGODB_URI=mongodb://localhost:27017/expense-splitter
JWT_SECRET=your-super-secret-jwt-key-here
JWT_EXPIRE=7d
PORT=5000
NODE_ENV=development
FRONTEND_URL=http://localhost:3000
```

5. Start the server
```bash
# Development
npm run dev

# Production
npm start
```

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `MONGODB_URI` | MongoDB connection string | `mongodb://localhost:27017/expense-splitter` |
| `JWT_SECRET` | Secret key for JWT tokens | Required |
| `JWT_EXPIRE` | JWT token expiration time | `7d` |
| `PORT` | Server port | `5000` |
| `NODE_ENV` | Environment mode | `development` |
| `FRONTEND_URL` | Frontend URL for CORS | `http://localhost:3000` |
| `RATE_LIMIT_WINDOW_MS` | Rate limit window | `900000` (15 minutes) |
| `RATE_LIMIT_MAX_REQUESTS` | Max requests per window | `100` |

## Database Models

### User
- `name`: String (required)
- `email`: String (required, unique)
- `password`: String (required, hashed)
- `role`: String (user/groupAdmin)
- `groups`: Array of Group IDs
- `isActive`: Boolean
- `lastLogin`: Date

### Group
- `name`: String (required)
- `description`: String
- `members`: Array of member objects
- `expenses`: Array of Expense IDs
- `createdBy`: User ID
- `invitationCode`: String (unique)
- `settings`: Object (currency, defaultSplitType)

### Expense
- `title`: String (required)
- `description`: String
- `amount`: Number (required)
- `currency`: String (INR/USD/EUR/GBP)
- `groupId`: Group ID
- `paidBy`: User ID
- `splitBetween`: Array of split objects
- `splitType`: String (equal/percentage/exact)
- `category`: String
- `date`: Date
- `tags`: Array of strings
- `createdBy`: User ID

## WebSocket Events

### Client to Server
- `join-group`: Join a group room
- `leave-group`: Leave a group room

### Server to Client 
- `groupCreated`: New group created
- `groupUpdated`: Group updated
- `groupDeleted`: Group deleted
- `memberAdded`: New member added
- `memberRemoved`: Member removed
- `memberJoined`: Member joined via invitation
- `memberLeft`: Member left group
- `expenseAdded`: New expense added
- `expenseUpdated`: Expense updated
- `expenseDeleted`: Expense deleted

## API Response Format

All API responses follow this format:

```json
{
  "status": "success|error",
  "message": "Response message",
  "data": {
    // Response data
  }
}
```

## Error Handling

The API includes comprehensive error handling for:
- Validation errors
- Authentication errors
- Authorization errors
- Database errors
- JWT errors
- Rate limiting

## Security Features

- **Password Hashing**: bcrypt with salt rounds
- **JWT Authentication**: Secure token-based auth
- **Rate Limiting**: Prevents abuse
- **CORS**: Cross-origin resource sharing
- **Helmet**: Security headers
- **Input Validation**: Express-validator
- **SQL Injection Protection**: Mongoose ODM

## Deployment

### Using Render/Railway
1. Connect your GitHub repository
2. Set environment variables
3. Deploy

## Contributing

1. Fork the repository
2. Create a feature branch
3. Commit your changes
4. Push to the branch
5. Create a Pull Request

## License

MIT License - see LICENSE file for details