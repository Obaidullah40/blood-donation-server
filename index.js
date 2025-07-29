require('dotenv').config();
const express = require('express');
const cors = require('cors');
const {
  MongoClient,
  ServerApiVersion,
  ObjectId
} = require('mongodb');
const admin = require('firebase-admin');
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);

const app = express();
const port = process.env.PORT || 5000;

// Firebase Admin Initialization
const decodedKey = Buffer.from(process.env.FB_SERVICE_KEY, 'base64').toString('utf8');
const serviceAccount = JSON.parse(decodedKey);

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

// Middleware
app.use(cors({
  origin: ['http://localhost:5173', 'https://blood-donation-91267.web.app'],
  credentials: true,
}));
app.use(express.json());

// MongoDB
const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@sheikh0.8n6xmjo.mongodb.net/?retryWrites=true&w=majority&appName=Sheikh0`;
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true
  },
});

// Middleware to verify Firebase Token
const verifyFBToken = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    return res.status(401).send({
      message: 'unauthorized access'
    });
  }

  const token = authHeader.split(' ')[1];
  if (!token) {
    return res.status(401).send({
      message: 'unauthorized access'
    });
  }

  try {
    const decoded = await admin.auth().verifyIdToken(token);
    req.decoded = decoded;
    next();
  } catch (error) {
    console.error("❌ Token verification failed:", error);
    return res.status(403).send({
      message: 'forbidden access'
    });
  }
};

const run = async () => {
  try {
    const db = client.db('bloodDonationDB');
    const usersCollection = db.collection('users');
    const donationRequestsCollection = db.collection('donationRequests');
    const blogsCollection = db.collection('blogs');
    const fundingCollection = db.collection('fundings');

    // Middleware to verify Admin
    const verifyAdmin = async (req, res, next) => {
      const email = req.decoded.email;
      const user = await usersCollection.findOne({
        email
      });
      if (!user || user.role !== 'admin') return res.status(403).send({
        message: 'forbidden access'
      });
      next();
    };

    const verifyAdminOrVolunteer = async (req, res, next) => {
      const email = req.decoded.email;
      const user = await usersCollection.findOne({
        email
      });
      if (!user || !["admin", "volunteer"].includes(user.role)) {
        return res.status(403).send({
          message: "forbidden access"
        });
      }
      next();
    };

    // Public Routes
    app.post('/users', async (req, res) => {
      const user = req.body;
      const existing = await usersCollection.findOne({
        email: user.email
      });
      if (existing) return res.status(409).send({
        message: 'User already exists'
      });
      const result = await usersCollection.insertOne(user);
      res.send(result);
    });

    app.get('/users', verifyFBToken,verifyAdmin, async (req, res) => {
      try {
        const {
          status,
          page = 1,
          limit = 10
        } = req.query;
        const parsedPage = parseInt(page);
        const parsedLimit = parseInt(limit);

        const query = status && status !== 'all' ? {
          status
        } : {};

        const total = await usersCollection.countDocuments(query);
        const users = await usersCollection
          .find(query)
          .sort({
            createdAt: -1
          })
          .skip((parsedPage - 1) * parsedLimit)
          .limit(parsedLimit)
          .toArray();

        res.send({
          total,
          users
        });
      } catch (err) {
        console.error("Error fetching users:", err);
        res.status(500).send({
          message: "Internal Server Error"
        });
      }
    });


    // Protected Routes
    app.get('/profile', verifyFBToken, async (req, res) => {
      const email = req.decoded.email;
      if (!email) {
        return res.status(400).send({
          message: 'email is missing from token'
        });
      }

      const user = await usersCollection.findOne({
        email
      });
      if (!user) return res.status(404).send({
        message: 'User not found'
      });

      res.send(user);
    });

    app.get('/users/:email', verifyFBToken, async (req, res) => {
      const email = req.params.email;
      if (req.decoded.email !== email) return res.status(403).send({
        message: 'forbidden access'
      });
      const user = await usersCollection.findOne({
        email
      });
      if (!user) return res.status(404).send({
        message: 'User not found'
      });
      res.send({
        role: user.role
      });
    });

    app.patch('/users/:id', async (req, res) => {
      const {
        id
      } = req.params;
      const update = req.body;
      delete update._id;
      const result = await usersCollection.updateOne({
        _id: new ObjectId(id)
      }, {
        $set: update
      });
      res.send(result);
    });

    // donation requests
    app.get('/donation-requests', async (req, res) => {
      try {
        const {
          email,
          status,
          page = 1,
          limit = 5
        } = req.query;

        if (!email) {
          return res.status(400).send({
            message: 'Email is required'
          });
        }

        // Modify this line if you're showing donor OR requester requests
        const query = {
          requesterEmail: email
        }; // Change to donorEmail if needed

        if (status && status !== 'all') {
          query.status = status;
        }

        const total = await donationRequestsCollection.countDocuments(query);
        const requests = await donationRequestsCollection
          .find(query)
          .sort({
            createdAt: -1
          })
          .skip((parseInt(page) - 1) * parseInt(limit))
          .limit(parseInt(limit))
          .toArray();

        res.send({
          total,
          page: parseInt(page),
          requests
        });
      } catch (error) {
        console.error("Error fetching donation requests:", error);
        res.status(500).send({
          message: "Internal Server Error"
        });
      }
    });

    app.get('/donation-requests/:id', async (req, res) => {
      const {
        id
      } = req.params;
      const request = await donationRequestsCollection.findOne({
        _id: new ObjectId(id)
      });
      res.send(request);
    });

    app.post('/donation-requests', async (req, res) => {
      const data = req.body;
      data.status = 'pending';
      data.createdAt = new Date();
      const result = await donationRequestsCollection.insertOne(data);
      res.send(result);
    });

    app.patch('/donation-requests/:id', async (req, res) => {
      const {
        id
      } = req.params;
      const updateDoc = {
        $set: req.body
      };
      const result = await donationRequestsCollection.updateOne({
        _id: new ObjectId(id)
      }, updateDoc);
      res.send(result);
    });

    app.delete('/donation-requests/:id', async (req, res) => {
      const {
        id
      } = req.params;
      const result = await donationRequestsCollection.deleteOne({
        _id: new ObjectId(id)
      });
      res.send(result);
    });

    app.get('/public/donation-requests', async (req, res) => {
      const {
        status,
        page = 1,
        limit = 5
      } = req.query;

      const query = {};
      if (status && status !== 'all') {
        query.status = status;
      }

      try {
        const total = await donationRequestsCollection.countDocuments(query);
        const requests = await donationRequestsCollection
          .find(query)
          .sort({
            createdAt: -1
          })
          .skip((page - 1) * parseInt(limit))
          .limit(parseInt(limit))
          .toArray();

        res.send({
          total,
          page: Number(page),
          requests
        });
      } catch (err) {
        console.error(err);
        res.status(500).send({
          message: 'Failed to fetch public donation requests'
        });
      }
    });

    // ✅ Admin: Get all donation requests
    app.get('/admin/all-donation-requests', verifyFBToken, verifyAdminOrVolunteer, async (req, res) => {
      const {
        status,
        page = 1,
        limit = 10
      } = req.query;
      const parsedPage = parseInt(page);
      const parsedLimit = parseInt(limit);

      const query = {};
      if (status && status !== 'all') {
        query.status = status;
      }

      try {
        const total = await donationRequestsCollection.countDocuments(query);
        const requests = await donationRequestsCollection
          .find(query)
          .sort({
            createdAt: -1
          })
          .skip((parsedPage - 1) * parsedLimit)
          .limit(parsedLimit)
          .toArray();

        res.send({
          total,
          page: parsedPage,
          requests,
        });
      } catch (err) {
        console.error("Admin fetch error:", err);
        res.status(500).send({
          message: "Internal Server Error"
        });
      }
    });

    // Admin Routes
    app.get('/admin-stats', verifyFBToken, verifyAdminOrVolunteer, async (req, res) => {
      try {
        const totalUsers = await usersCollection.countDocuments({
          role: "donor"
        });
        const totalFundsResult = await db
          .collection("fundings")
          .aggregate([{
              $addFields: {
                numericAmount: {
                  $convert: {
                    input: "$amount",
                    to: "double",
                    onError: 0,
                    onNull: 0,
                  },
                },
              },
            },
            {
              $group: {
                _id: null,
                total: {
                  $sum: "$numericAmount"
                },
              },
            },
          ])
          .toArray();

        const totalFunds = totalFundsResult[0].total || 0;
        const totalRequests = await donationRequestsCollection.estimatedDocumentCount();

        res.send({
          totalUsers,
          totalFunds,
          totalRequests
        });
      } catch (error) {
        console.error("Error fetching admin stats:", error);
        res.status(500).send({
          message: "Internal Server Error"
        });
      }
    });

    // Blog Routes
    app.get('/blogs',  async (req, res) => {
      const status = req.query.status;
      const query = status && status !== 'all' ? {
        status
      } : {};
      const blogs = await blogsCollection.find(query).sort({
        createdAt: -1
      }).toArray();
      res.send(blogs);
    });

    app.get('/blogs/:id', async (req, res) => {
      const {
        id
      } = req.params;
      const blog = await blogsCollection.findOne({
        _id: new ObjectId(id),
        status: 'published'
      });
      if (!blog) return res.status(404).send({
        message: 'Blog not found'
      });
      res.send(blog);
    });

    app.post('/blogs', async (req, res) => {
      const blog = req.body;
      const result = await blogsCollection.insertOne(blog);
      res.send(result);
    });

    app.patch('/blogs/:id', async (req, res) => {
      const {
        id
      } = req.params;
      const update = req.body;
      const result = await blogsCollection.updateOne({
        _id: new ObjectId(id)
      }, {
        $set: update
      });
      res.send(result);
    });

    app.delete('/blogs/:id', async (req, res) => {
      const {
        id
      } = req.params;
      const result = await blogsCollection.deleteOne({
        _id: new ObjectId(id)
      });
      res.send(result);
    });

    // Stripe Payments
    app.post('/create-payment-intent', async (req, res) => {
      const {
        amount
      } = req.body;
      if (!amount) return res.status(400).send({
        message: 'Amount required'
      });
      const paymentIntent = await stripe.paymentIntents.create({
        amount: parseInt(amount * 100),
        currency: 'usd',
        payment_method_types: ['card'],
      });
      res.send({
        clientSecret: paymentIntent.client_secret
      });
    });

    app.post('/fundings', async (req, res) => {
      const funding = req.body;
      funding.createdAt = new Date();
      const result = await fundingCollection.insertOne(funding);
      res.send(result);
    });

    app.get('/fundings', async (req, res) => {
      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 10;
      const total = await fundingCollection.countDocuments();
      const fundings = await fundingCollection.find().sort({
        createdAt: -1
      }).skip((page - 1) * limit).limit(limit).toArray();
      res.send({
        total,
        page,
        fundings
      });
    });

    app.get('/search-donors', async (req, res) => {
      const {
        bloodGroup,
        district,
        upazila
      } = req.query;

      // Basic validation
      if (!bloodGroup || !district || !upazila) {
        return res.status(400).send({
          message: "Missing required query parameters"
        });
      }

      try {
        const query = {
          bloodGroup,
          district,
          upazila
        };

        const donors = await usersCollection
          .find({
            ...query,
            role: 'donor',
            status: 'active'
          }) // Only active donors
          .project({
            password: 0
          }) // Exclude sensitive data if applicable
          .toArray();

        res.send(donors);
      } catch (err) {
        console.error("Search failed", err);
        res.status(500).send({
          message: "Server error"
        });
      }
    });


    console.log('✅ Connected to MongoDB!');
  } catch (err) {
    console.error(err);
  }
};

run().catch(console.dir);

app.get('/', (req, res) => {
  res.send('🔥 Blood Donation Server is running securely with Firebase ID Token.');
});

app.listen(port, () => {
  console.log(`🚀 Server is running on port ${port}`);
});