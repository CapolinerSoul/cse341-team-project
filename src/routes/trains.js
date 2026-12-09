
import { getDb } from '../db/connect.js';

const trainsPage = (req, res) => {
    return res.render('trains', { title: 'Trains' });
};

const trainsApi = async (req, res, next) => {
    try {
        const { page: requestedPage = '1', limit: requestedLimit = '10' } = req.query;

        if (
            typeof requestedPage !== 'string' ||
            !/^[1-9]\d*$/.test(requestedPage) ||
            !Number.isSafeInteger(Number(requestedPage))
        ) {
            return res.status(400).json({
                error: 'Page must be a positive integer'
            });
        }

        if (
            typeof requestedLimit !== 'string' ||
            !/^[1-9]\d*$/.test(requestedLimit) ||
            !Number.isSafeInteger(Number(requestedLimit)) ||
            Number(requestedLimit) > 50
        ) {
            return res.status(400).json({
                error: 'Limit must be an integer between 1 and 50'
            });
        }

        const page = Number(requestedPage);
        const limit = Number(requestedLimit);
        const trainsCollection = getDb().collection('trains');

        const total = await trainsCollection.countDocuments();
        const totalPages = Math.ceil(total / limit);
        const currentPage = totalPages === 0
            ? 1
            : Math.min(page, totalPages);

        const trains = await trainsCollection
            .find({})
            .sort({ id: 1 })
            .skip((currentPage - 1) * limit)
            .limit(limit)
            .toArray();

        return res.status(200).json({
            trains,
            pagination: {
                page: currentPage,
                limit,
                total,
                totalPages
            }
        });
    } catch (error) {
        return next(error);
    }
};

export { trainsApi, trainsPage };
