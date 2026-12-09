import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { User } from './schemas/users.js';
import { Role } from './schemas/roles.js';

const toPublicUser = (user) => ({
  id: user._id.toString(),
  name: user.name,
  username: user.username,
  email: user.email,
  role: user.role?.name ?? null
});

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

export const getPaginatedUsers = async (page = 1, limit = 10, filters = {}) => {
  const query = {};

  if (filters.role && filters.role !== 'all') {
    const role = await Role.findOne({ name: filters.role }).lean();

    // Unknown role names match no users.
    query.role = role ? role._id : { $in: [] };
  }

  if (filters.search) {
    // Escape regex characters so keywords are treated as literal text.
    const keyword = filters.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    query.$or = [
      { name: { $regex: keyword, $options: 'i' } },
      { username: { $regex: keyword, $options: 'i' } },
      { email: { $regex: keyword, $options: 'i' } }
    ];
  }

  const total = await User.countDocuments(query).exec();
  const totalPages = Math.ceil(total / limit);
  const currentPage = Math.min(page, Math.max(1, totalPages));

  const [users, roles] = await Promise.all([
    User.find(query)
      .sort({ username: 1 })
      .skip((currentPage - 1) * limit)
      .limit(limit)
      .select('-passwordHash')
      .populate('role', 'name')
      .lean()
      .exec(),
    Role.distinct('name').exec()
  ]);

  return {
    users: users.map(toPublicUser),
    pagination: {
      page: currentPage,
      limit,
      total,
      totalPages
    },
    sort: 'username',
    filters: {
      roles: roles.sort()
    },
    query: {
      role: filters.role || 'all',
      search: filters.search || ''
    }
  };
};

export const findUserById = async (id) => {
  return User.findById(id).lean();
};

export const getPublicUserById = async (id) => {
  if (!mongoose.isValidObjectId(id)) {
    return null;
  }

  const user = await User.findById(id)
    .select('-passwordHash')
    .populate('role', 'name')
    .lean();

  return user ? toPublicUser(user) : null;
};

export const updateUserById = async (id, updates) => {
  if (!mongoose.isValidObjectId(id)) {
    return null;
  }

  const user = await User.findByIdAndUpdate(
    id,
    { $set: updates },
    { returnDocument: 'after', runValidators: true }
  )
    .select('-passwordHash')
    .populate('role', 'name')
    .lean();

  return user ? toPublicUser(user) : null;
};

export const deleteUserById = async (id) => {
  if (!mongoose.isValidObjectId(id)) {
    return null;
  }

  return User.findByIdAndDelete(id).lean();
};

export const findUserByEmail = async (email) => {
  return User.findOne({
    email: email.trim().toLowerCase()
  }).populate('role');
};

export const verifyPassword = async (password, passwordHash) => {
  return bcrypt.compare(password, passwordHash);
};