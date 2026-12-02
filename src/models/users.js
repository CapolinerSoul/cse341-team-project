import bcrypt from 'bcrypt';
import { User } from './schemas/users.js';
import { Role } from './schemas/roles.js';

export const createUser = async (name, username, email, password) => {
  const customer = await Role.findOne({ name: 'customer' });

  if (!customer) {
    throw new Error('Default role not found. Run the database import.');
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const user = await User.create({
    name,
    username: username.trim().toLowerCase(),
    email: email.trim().toLowerCase(),
    passwordHash,
    role: customer._id
  });

  return user._id.toString();
};

export const getPaginatedUsers = async (page = 1, limit = 10) => {
  const total = await User.countDocuments({}).exec();
  const totalPages = Math.ceil(total / limit);
  const currentPage = Math.min(page, Math.max(1, totalPages));

  const users = await User.find({})
    .sort({ username: 1 })
    .skip((currentPage - 1) * limit)
    .limit(limit)
    .select('-passwordHash')
    .populate('role', 'name')
    .lean()
    .exec();

  return {
    users: users.map((user) => ({
      id: user._id.toString(),
      name: user.name,
      username: user.username,
      email: user.email,
      role: user.role?.name ?? null
    })),
    pagination: {
      page: currentPage,
      limit,
      total,
      totalPages
    },
    sort: 'username'
  };
};

export const findUserById = async (id) => {
  return User.findById(id).lean();
};

export const findUserByEmail = async (email) => {
  return User.findOne({
    email: email.trim().toLowerCase()
  }).populate('role');
};

export const verifyPassword = async (password, passwordHash) => {
  return bcrypt.compare(password, passwordHash);
};