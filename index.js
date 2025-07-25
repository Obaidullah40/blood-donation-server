const express = require('express');
const cors = require('cors');
const app = express();
const cookieParser = require("cookie-parser");
require('dotenv').config();
const port = process.env.PORT || 5000;
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');


// middleware
app.use(cors());
app.use(express.json());
app.use(cookieParser());


const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@sheikh0.8n6xmjo.mongodb.net/?retryWrites=true&w=majority&appName=Sheikh0`;


const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  }
});


async function run() {
  try {
    await client.connect();
   
    // Replace 'careerCode' and 'jobs' with your actual DB and collection name
    const db = client.db("careerCode");
    const jobsCollection = db.collection("jobs");
    const applicationsCollection = db.collection("applications");


    // Get all jobs
    app.get('/jobs', async (req, res) => {
      const result = await jobsCollection.find().toArray();
      res.send(result);
    });


    // Get a job by ID
    app.get('/jobs/:id', async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };
      const result = await jobsCollection.findOne(query);
      res.send(result);
    });


    // Post a new application
    app.post('/applications', async (req, res) => {
      const application = req.body;
      const result = await applicationsCollection.insertOne(application);
      res.send(result);
    });


    console.log("Connected to MongoDB!");


  } catch (err) {
    console.error(err);
  }
}


run().catch(console.dir);


// test route
app.get("/", (req, res) => {
  res.send("Blood Donation Server is running");
});

app.listen(port, () => {
  console.log("Server running on port", port);
});