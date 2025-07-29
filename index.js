const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const {
  MongoClient,
  ServerApiVersion,
  ObjectId
} = require("mongodb");
const admin = require("firebase-admin");
require("dotenv").config();

const app = express();
const port = process.env.PORT || 5000;

// 🔐 Firebase Admin Initialization
const serviceAccount = require("./firebase-service-account.json");
const stripe = require("stripe")(process.env.STRIPE_SECRET_KEY);

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

// 🔧 Middleware
app.use(
  cors({
    origin: "http://localhost:5173", // frontend URL
    credentials: true,
  })
);
app.use(express.json());
app.use(cookieParser());

// 🔐 Firebase Token Verify Middleware (dual support: cookie + header)
const verifyFBToken = async (req, res, next) => {
  let token = null;

  if (req.cookies.token) {
    token = req.cookies.token;
  } else if (req.headers.authorization.startsWith("Bearer ")) {
    token = req.headers.authorization.split(" ")[1];
  }

  if (!token) {
    return res.status(401).send({
      message: "unauthorized access",
    });
  }

  try {
    const decoded = await admin.auth().verifyIdToken(token);
    req.decoded = decoded;
    next();
  } catch (err) {
    return res.status(403).send({
      message: "forbidden access",
    });
  }
};

// 🔗 MongoDB URI
const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@sheikh0.8n6xmjo.mongodb.net/?retryWrites=true&w=majority&appName=Sheikh0`;

const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

// 🔧 Server Function
async function run() {
  try {
    await client.connect();
    const db = client.db("bloodDonationDB");
    const usersCollection = db.collection("users");
    const donationRequestsCollection = db.collection("donationRequests");
    const blogsCollection = db.collection("blogs");
    const fundingCollection = db.collection("fundings");


    // ✅ Protected Route
    app.get("/profile", verifyFBToken, async (req, res) => {
      const email = req.decoded.email; // 🔐 comes from decoded Firebase token
      const user = await usersCollection.findOne({
        email,
      });
      if (!user)
        return res.status(404).send({
          message: "User not found",
        });
      res.send(user);
    });

    app.get("/admin-stats", verifyFBToken, async (req, res) => {
      const totalUsers = await usersCollection.countDocuments({
        role: "donor",
      });
      const totalFunds = await db
        .collection("donations")
        .aggregate([{
          $group: {
            _id: null,
            total: {
              $sum: "$amount"
            }
          }
        }])
        .toArray();

      const totalRequests =
        await donationRequestsCollection.estimatedDocumentCount();

      res.send({
        totalUsers,
        totalFunds: totalFunds[0]?.total || 0,
        totalRequests,
      });
    });

    // ✅ Volunteer: Get all donation requests with pagination & filtering
    app.get("/volunteer/all-donation-requests", verifyFBToken, async (req, res) => {
      try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const status = req.query.status;

        const query = {};
        if (status && status !== "all") {
          query.status = status;
        }

        const total = await donationRequestsCollection.countDocuments(query);

        const requests = await donationRequestsCollection
          .find(query)
          .sort({
            createdAt: -1
          })
          .skip((page - 1) * limit)
          .limit(limit)
          .toArray();

        res.send({
          total,
          page,
          requests,
        });
      } catch (err) {
        console.error("Volunteer fetch error:", err);
        res.status(500).send({
          message: "Failed to load donation requests"
        });
      }
    });

    app.get("/admin/all-donation-requests", verifyFBToken, async (req, res) => {
      const {
        page = 1, limit = 10, status = "all"
      } = req.query;

      const query = {};
      if (status !== "all") {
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
        requests
      });
    });

    // ✅ Get all users with optional filtering and pagination
    app.get("/users", verifyFBToken, async (req, res) => {
      const status = req.query.status;
      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 10;

      const query = {};
      if (status && status !== "all") {
        query.status = status;
      }

      const total = await usersCollection.countDocuments(query);
      const users = await usersCollection
        .find(query)
        .sort({
          createdAt: -1
        }) // Optional sorting
        .skip((page - 1) * limit)
        .limit(limit)
        .toArray();

      res.send({
        total,
        users
      });
    });


    // ✅ Get User Role by Email (for useRole hook)
    app.get("/users/:email", verifyFBToken, async (req, res) => {
      const email = req.params.email;

      if (req.decoded.email !== email) {
        return res.status(403).send({
          message: "forbidden access"
        });
      }

      const user = await usersCollection.findOne({
        email
      });

      if (!user) {
        return res.status(404).send({
          message: "User not found"
        });
      }

      res.send({
        role: user.role
      }); // e.g., "admin", "donor", "volunteer"
    });

    // ✅ Create new user
    app.post("/users", async (req, res) => {
      const user = req.body;
      const existing = await usersCollection.findOne({
        email: user.email,
      });
      if (existing) {
        return res.status(409).send({
          message: "User already exists",
        });
      }
      const result = await usersCollection.insertOne(user);
      res.send(result);
    });

    app.patch("/users/:id", verifyFBToken, async (req, res) => {
      const {
        id
      } = req.params;
      const update = req.body;

      // 🔐 Remove _id from body if it exists
      delete update._id;

      const result = await usersCollection.updateOne({
        _id: new ObjectId(id)
      }, {
        $set: update
      });

      res.send(result);
    });

    // ✅ Create Donation Request
    app.post("/donation-requests", verifyFBToken, async (req, res) => {
      const data = req.body;
      data.status = "pending";
      data.createdAt = new Date();

      const result = await donationRequestsCollection.insertOne(data);
      res.send(result);
    });

    // ✅ Get Donation Requests by User Email with Filter + Pagination
    app.get("/donation-requests", verifyFBToken, async (req, res) => {
      const email = req.query.email;
      const status = req.query.status;
      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 5;

      if (!email) return res.status(400).send({
        message: "Email is required"
      });

      const query = {
        requesterEmail: email
      };
      if (status && status !== "all") query.status = status;

      const total = await donationRequestsCollection.countDocuments(query);
      const requests = await donationRequestsCollection
        .find(query)
        .sort({
          createdAt: -1
        })
        .skip((page - 1) * limit)
        .limit(limit)
        .toArray();

      res.send({
        total,
        page,
        requests
      });
    });

    // ✅ Get Single Donation Request
    app.get("/donation-requests/:id", verifyFBToken, async (req, res) => {
      const {
        id
      } = req.params;
      const request = await donationRequestsCollection.findOne({
        _id: new ObjectId(id),
      });
      res.send(request);
    });

    // ✅ Update Donation Request
    app.patch("/donation-requests/:id", verifyFBToken, async (req, res) => {
      const {
        id
      } = req.params;
      const updateDoc = {
        $set: req.body
      };
      const result = await donationRequestsCollection.updateOne({
          _id: new ObjectId(id)
        },
        updateDoc
      );
      res.send(result);
    });

    // ✅ Delete Donation Request
    app.delete("/donation-requests/:id", verifyFBToken, async (req, res) => {
      const {
        id
      } = req.params;
      const result = await donationRequestsCollection.deleteOne({
        _id: new ObjectId(id),
      });
      res.send(result);
    });


    // Get blogs
    app.get("/blogs", async (req, res) => {
      const status = req.query.status;
      const query = status && status !== "all" ? {
        status
      } : {};
      const blogs = await db.collection("blogs").find(query).sort({
        createdAt: -1
      }).toArray();
      res.send(blogs);
    });

    // Get a single blog by ID
    app.get("/blogs/:id", async (req, res) => {
      const {
        id
      } = req.params;

      try {
        const blog = await db.collection("blogs").findOne({
          _id: new ObjectId(id),
          status: "published"
        });

        if (!blog) {
          return res.status(404).send({
            message: "Blog not found"
          });
        }

        res.send(blog);
      } catch (err) {
        res.status(500).send({
          message: "Internal server error"
        });
      }
    });

    // Create blog
    app.post("/blogs", async (req, res) => {
      const blog = req.body;
      const result = await db.collection("blogs").insertOne(blog);
      res.send(result);
    });

    // Change status (publish/unpublish)
    app.patch("/blogs/:id", async (req, res) => {
      const {
        id
      } = req.params;
      const updateData = req.body;

      try {
        const result = await db.collection("blogs").updateOne({
          _id: new ObjectId(id)
        }, {
          $set: updateData
        });

        res.send(result);
      } catch (err) {
        res.status(500).send({
          message: "Failed to update blog"
        });
      }
    });

    // Delete blog
    app.delete("/blogs/:id", async (req, res) => {
      const id = req.params.id;
      const result = await db.collection("blogs").deleteOne({
        _id: new ObjectId(id)
      });
      res.send(result);
    });

    // GET /search-donors
    app.get("/search-donors", async (req, res) => {
      const {
        bloodGroup,
        district,
        upazila
      } = req.query;
      const query = {
        bloodGroup,
        district,
        upazila,
        status: "active", // ensure only active donors
        role: {
          $in: ["donor", "volunteer"]
        },
      };
      const donors = await usersCollection.find(query).toArray();
      res.send(donors);
    });

    app.get("/fundings", verifyFBToken, async (req, res) => {
      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 10;

      const total = await fundingCollection.countDocuments();
      const fundings = await fundingCollection
        .find()
        .sort({
          createdAt: -1
        })
        .skip((page - 1) * limit)
        .limit(limit)
        .toArray();

      res.send({
        total,
        page,
        fundings
      });
    });

    app.post("/create-payment-intent", verifyFBToken, async (req, res) => {
      const {
        amount
      } = req.body;
      if (!amount) return res.status(400).send({
        message: "Amount required"
      });

      try {
        const paymentIntent = await stripe.paymentIntents.create({
          amount: parseInt(amount * 100), // amount in cents
          currency: "usd",
          payment_method_types: ["card"],
        });

        res.send({
          clientSecret: paymentIntent.client_secret,
        });
      } catch (err) {
        console.error(err);
        res.status(500).send({
          message: "Payment intent creation failed"
        });
      }
    });

    app.post("/fundings", verifyFBToken, async (req, res) => {
      const funding = req.body;
      funding.createdAt = new Date();
      const result = await fundingCollection.insertOne(funding);
      res.send(result);
    });

    // ✅ Set Firebase ID Token in HTTP-only cookie
    app.post("/jwt", async (req, res) => {
      const {
        token
      } = req.body;

      if (!token)
        return res.status(400).send({
          message: "No token provided",
        });

      try {
        await admin.auth().verifyIdToken(token); // verify token
        res
          .cookie("token", token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "strict",
            maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
          })
          .send({
            success: true,
          });
      } catch (err) {
        res.status(401).send({
          message: "Invalid Firebase token",
        });
      }
    });

    // ✅ Logout: clear cookie
    app.post("/logout", (req, res) => {
      res
        .clearCookie("token", {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "strict",
        })
        .send({
          success: true,
        });
    });

    console.log("✅ Connected to MongoDB!");
  } catch (err) {
    console.error(err);
  }
}

run().catch(console.dir);

// 🔁 Root route
app.get("/", (req, res) => {
  res.send(
    "🔥 Blood Donation Server is running securely with Firebase ID Token."
  );
});

app.listen(port, () => {
  console.log(`🚀 Server is running on port ${port}`);
});