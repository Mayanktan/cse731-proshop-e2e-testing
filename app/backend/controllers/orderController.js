import { isValidObjectId } from 'mongoose';
import asyncHandler from '../middleware/asyncHandler.js';
import Order from '../models/orderModel.js';
import Product from '../models/productModel.js';
import { calcPrices } from '../utils/calcPrices.js';
import { verifyPayPalPayment, checkIfNewTransaction } from '../utils/paypal.js';
import { isNonEmptyString, rejectInput } from '../utils/validation.js';

// The checkout UI offers PayPal only.
const PAYMENT_METHODS = ['PayPal'];
const ADDRESS_FIELDS = ['address', 'city', 'postalCode', 'country'];

/** Returns a trimmed copy of the address, or null if a field is missing or blank. */
function cleanShippingAddress(address) {
  if (!address || typeof address !== 'object') return null;
  const clean = {};
  for (const field of ADDRESS_FIELDS) {
    if (!isNonEmptyString(address[field], 200)) return null;
    clean[field] = address[field].trim();
  }
  return clean;
}

const isOwner = (order, user) =>
  String(order.user && order.user._id ? order.user._id : order.user) === String(user._id);

/** Finds an order the current user may see: their own, or any order for an admin. */
async function findVisibleOrder(req, res, { populateUser = false } = {}) {
  const query = Order.findById(req.params.id);
  const order = populateUser ? await query.populate('user', 'name email') : await query;
  // FIX (BUG-03): orders used to be returned to any logged-in user, exposing other customers'
  // names, emails and addresses. 404 (not 403) so the order's existence is not revealed either.
  if (!order || (!req.user.isAdmin && !isOwner(order, req.user))) {
    res.status(404);
    throw new Error('Order not found');
  }
  return order;
}

// @desc    Create new order
// @route   POST /api/orders
// @access  Private
const addOrderItems = asyncHandler(async (req, res) => {
  const { orderItems, shippingAddress, paymentMethod } = req.body;

  // FIX (BUG-18): a missing/invalid orderItems list used to crash with a 500.
  if (!Array.isArray(orderItems) || orderItems.length === 0) {
    rejectInput(res, 'No order items');
  }

  // FIX (BUG-04): quantities must be whole numbers of at least 1 (the UI offers 1..stock).
  // Lines for the same product are merged so the stock check sees the full quantity.
  const quantities = new Map();
  for (const item of orderItems) {
    const id = item && item._id;
    if (typeof id !== 'string' || !isValidObjectId(id)) rejectInput(res, 'Order contains an invalid product');
    if (!Number.isInteger(item.qty) || item.qty < 1) {
      rejectInput(res, 'Quantity must be a whole number of at least 1');
    }
    quantities.set(id, (quantities.get(id) || 0) + item.qty);
  }

  // FIX (BUG-18): blank/missing address fields and payment methods the UI does not offer.
  const address = cleanShippingAddress(shippingAddress);
  if (!address) rejectInput(res, 'Please provide a complete shipping address');
  if (!PAYMENT_METHODS.includes(paymentMethod)) rejectInput(res, 'Unsupported payment method');

  // NOTE: here we must assume that the prices from our client are incorrect.
  // We must only trust the price of the item as it exists in
  // our DB. This prevents a user paying whatever they want by hacking our client
  // side code - https://gist.github.com/bushblade/725780e6043eaf59415fbaf6ca7376ff
  const itemsFromDB = await Product.find({ _id: { $in: [...quantities.keys()] } });

  // FIX (BUG-18): an unknown product id used to crash with "Cannot read properties of undefined".
  if (itemsFromDB.length !== quantities.size) {
    rejectInput(res, 'One or more products in your cart are no longer available');
  }

  // FIX (BUG-04/05): never sell more than is in stock.
  for (const product of itemsFromDB) {
    const wanted = quantities.get(product._id.toString());
    if (product.countInStock < wanted) {
      rejectInput(
        res,
        product.countInStock === 0
          ? `${product.name} is out of stock`
          : `Only ${product.countInStock} of ${product.name} left in stock`
      );
    }
  }

  // FIX (BUG-05): placing an order now takes the items out of stock. Each decrement is
  // conditional, so two customers racing for the last unit cannot both get it.
  const reserved = [];
  try {
    for (const product of itemsFromDB) {
      const qty = quantities.get(product._id.toString());
      const result = await Product.updateOne(
        { _id: product._id, countInStock: { $gte: qty } },
        { $inc: { countInStock: -qty } }
      );
      if (result.modifiedCount !== 1) {
        rejectInput(res, `${product.name} no longer has enough stock`);
      }
      reserved.push({ id: product._id, qty });
    }

    // FIX (BUG-18): name, image and price all come from the catalogue, not from the client.
    const dbOrderItems = itemsFromDB.map((product) => ({
      name: product.name,
      qty: quantities.get(product._id.toString()),
      image: product.image,
      price: product.price,
      product: product._id,
    }));

    // calculate prices
    const { itemsPrice, taxPrice, shippingPrice, totalPrice } = calcPrices(dbOrderItems);

    const order = new Order({
      orderItems: dbOrderItems,
      user: req.user._id,
      shippingAddress: address,
      paymentMethod,
      itemsPrice,
      taxPrice,
      shippingPrice,
      totalPrice,
    });

    const createdOrder = await order.save();

    res.status(201).json(createdOrder);
  } catch (error) {
    // Put back any stock that was reserved before the failure.
    await Promise.all(
      reserved.map(({ id, qty }) => Product.updateOne({ _id: id }, { $inc: { countInStock: qty } }))
    );
    throw error;
  }
});

// @desc    Get logged in user orders
// @route   GET /api/orders/myorders
// @access  Private
const getMyOrders = asyncHandler(async (req, res) => {
  const orders = await Order.find({ user: req.user._id });
  res.json(orders);
});

// @desc    Get order by ID
// @route   GET /api/orders/:id
// @access  Private (owner or admin)
const getOrderById = asyncHandler(async (req, res) => {
  const order = await findVisibleOrder(req, res, { populateUser: true });
  res.json(order);
});

// @desc    Update order to paid
// @route   PUT /api/orders/:id/pay
// @access  Private (owner)
const updateOrderToPaid = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id);

  // FIX (BUG-03): only the customer who placed the order may pay for it.
  if (!order || !isOwner(order, req.user)) {
    res.status(404);
    throw new Error('Order not found');
  }

  // FIX (BUG-20): a paid order cannot be paid again (that overwrote the payment record).
  if (order.isPaid) rejectInput(res, 'Order is already paid');

  const transactionId = req.body && req.body.id;
  if (!isNonEmptyString(transactionId, 100)) rejectInput(res, 'Missing PayPal transaction id');

  // NOTE: here we need to verify the payment was made to PayPal before marking
  // the order as paid
  let payment;
  try {
    payment = await verifyPayPalPayment(transactionId);
  } catch (error) {
    res.status(502);
    throw new Error('Could not reach PayPal to verify the payment. Please try again.');
  }

  // FIX (BUG-27): rejected payments are client errors (400), not server errors (500).
  if (!payment.verified) rejectInput(res, 'Payment not verified');

  // check if this transaction has been used before
  const isNewTransaction = await checkIfNewTransaction(Order, transactionId);
  if (!isNewTransaction) rejectInput(res, 'Transaction has been used before');

  // FIX (BUG-07): compare amounts as money, not as text. PayPal returns "33.00" while
  // (33).toString() is "33", so orders with round totals could never be paid.
  const paidCorrectAmount = Number(payment.value).toFixed(2) === Number(order.totalPrice).toFixed(2);
  if (!paidCorrectAmount) rejectInput(res, 'Incorrect amount paid');

  order.isPaid = true;
  order.paidAt = Date.now();
  order.paymentResult = {
    id: transactionId,
    status: req.body.status,
    update_time: req.body.update_time,
    email_address: req.body.payer && req.body.payer.email_address,
  };

  const updatedOrder = await order.save();

  res.json(updatedOrder);
});

// @desc    Update order to delivered
// @route   GET /api/orders/:id/deliver
// @access  Private/Admin
const updateOrderToDelivered = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id);

  if (order) {
    // FIX (BUG-20): the UI only offers "Mark As Delivered" for paid orders; enforce it here too.
    if (!order.isPaid) rejectInput(res, 'Order has not been paid yet');
    if (order.isDelivered) rejectInput(res, 'Order is already delivered');

    order.isDelivered = true;
    order.deliveredAt = Date.now();

    const updatedOrder = await order.save();

    res.json(updatedOrder);
  } else {
    res.status(404);
    throw new Error('Order not found');
  }
});

// @desc    Get all orders
// @route   GET /api/orders
// @access  Private/Admin
const getOrders = asyncHandler(async (req, res) => {
  const orders = await Order.find({}).populate('user', 'id name');
  res.json(orders);
});

export {
  addOrderItems,
  getMyOrders,
  getOrderById,
  updateOrderToPaid,
  updateOrderToDelivered,
  getOrders,
};
