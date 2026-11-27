import asyncHandler from '../middleware/asyncHandler.js';
import Product from '../models/productModel.js';
import {
  escapeRegex,
  isNonEmptyString,
  rejectInput,
  toNumber,
  toWholeNumber,
} from '../utils/validation.js';

// @desc    Fetch all products
// @route   GET /api/products
// @access  Public
const getProducts = asyncHandler(async (req, res) => {
  const pageSize = Number(process.env.PAGINATION_LIMIT) || 8;
  // FIX (BUG-14): page numbers below 1 (or not numbers at all) mean the first page.
  const requestedPage = toWholeNumber(req.query.pageNumber);
  const page = requestedPage >= 1 ? requestedPage : 1;

  // FIX (BUG-14): the search text is matched literally. It used to be used as a regular
  // expression, so "(" or "*" crashed the request (and crafted patterns could be very slow).
  const search = typeof req.query.keyword === 'string' ? req.query.keyword.trim() : '';
  const keyword = search
    ? {
        name: {
          $regex: escapeRegex(search),
          $options: 'i',
        },
      }
    : {};

  const count = await Product.countDocuments({ ...keyword });
  const products = await Product.find({ ...keyword })
    .limit(pageSize)
    .skip(pageSize * (page - 1));

  res.json({ products, page, pages: Math.ceil(count / pageSize) });
});

// @desc    Fetch single product
// @route   GET /api/products/:id
// @access  Public
const getProductById = asyncHandler(async (req, res) => {
  // NOTE: checking for valid ObjectId to prevent CastError moved to separate
  // middleware. See README for more info.

  const product = await Product.findById(req.params.id);
  if (product) {
    return res.json(product);
  } else {
    // NOTE: this will run if a valid ObjectId but no product was found
    // i.e. product may be null
    res.status(404);
    throw new Error('Product not found');
  }
});

// @desc    Create a product
// @route   POST /api/products
// @access  Private/Admin
const createProduct = asyncHandler(async (req, res) => {
  const product = new Product({
    name: 'Sample name',
    price: 0,
    user: req.user._id,
    image: '/images/sample.jpg',
    brand: 'Sample brand',
    category: 'Sample category',
    countInStock: 0,
    numReviews: 0,
    description: 'Sample description',
  });

  const createdProduct = await product.save();
  res.status(201).json(createdProduct);
});

// @desc    Update a product
// @route   PUT /api/products/:id
// @access  Private/Admin
const updateProduct = asyncHandler(async (req, res) => {
  const { name, description, image, brand, category } = req.body;

  // FIX (BUG-17): validate every field. Negative prices/stock used to be saved and blank or
  // non-numeric values caused 500 errors with internal Mongoose messages.
  const price = toNumber(req.body.price);
  const countInStock = toWholeNumber(req.body.countInStock);
  if (!isNonEmptyString(name, 200)) rejectInput(res, 'Name is required (up to 200 characters)');
  if (!(price >= 0 && price <= 1000000)) rejectInput(res, 'Price must be a number of 0 or more');
  if (!(countInStock >= 0 && countInStock <= 1000000)) {
    rejectInput(res, 'Count in stock must be a whole number of 0 or more');
  }
  if (!isNonEmptyString(image, 500)) rejectInput(res, 'Image is required');
  if (!isNonEmptyString(brand, 100)) rejectInput(res, 'Brand is required');
  if (!isNonEmptyString(category, 100)) rejectInput(res, 'Category is required');
  if (!isNonEmptyString(description, 2000)) rejectInput(res, 'Description is required');

  const product = await Product.findById(req.params.id);

  if (product) {
    product.name = name.trim();
    product.price = Math.round(price * 100) / 100;
    product.description = description.trim();
    product.image = image.trim();
    product.brand = brand.trim();
    product.category = category.trim();
    product.countInStock = countInStock;

    const updatedProduct = await product.save();
    res.json(updatedProduct);
  } else {
    res.status(404);
    throw new Error('Product not found');
  }
});

// @desc    Delete a product
// @route   DELETE /api/products/:id
// @access  Private/Admin
const deleteProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);

  if (product) {
    await Product.deleteOne({ _id: product._id });
    res.json({ message: 'Product removed' });
  } else {
    res.status(404);
    throw new Error('Product not found');
  }
});

// @desc    Create new review
// @route   POST /api/products/:id/reviews
// @access  Private
const createProductReview = asyncHandler(async (req, res) => {
  const { comment } = req.body;

  // FIX (BUG-06): the UI offers ratings 1-5 only; anything else (0, 6, 100, "abc") used to be
  // stored and corrupted the product's average rating, or caused a 500 error.
  const rating = toWholeNumber(req.body.rating);
  if (!(rating >= 1 && rating <= 5)) rejectInput(res, 'Rating must be a whole number from 1 to 5');
  if (!isNonEmptyString(comment, 1000)) rejectInput(res, 'Please write a comment (up to 1000 characters)');

  const product = await Product.findById(req.params.id);

  if (product) {
    const alreadyReviewed = product.reviews.find(
      (r) => r.user.toString() === req.user._id.toString()
    );

    if (alreadyReviewed) {
      res.status(400);
      throw new Error('Product already reviewed');
    }

    const review = {
      name: req.user.name,
      rating,
      comment: comment.trim(),
      user: req.user._id,
    };

    product.reviews.push(review);

    product.numReviews = product.reviews.length;

    product.rating =
      product.reviews.reduce((acc, item) => item.rating + acc, 0) /
      product.reviews.length;

    await product.save();
    res.status(201).json({ message: 'Review added' });
  } else {
    res.status(404);
    throw new Error('Product not found');
  }
});

// @desc    Get top rated products
// @route   GET /api/products/top
// @access  Public
const getTopProducts = asyncHandler(async (req, res) => {
  const products = await Product.find({}).sort({ rating: -1 }).limit(3);

  res.json(products);
});

export {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
  createProductReview,
  getTopProducts,
};
