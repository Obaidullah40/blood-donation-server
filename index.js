const express = require('express');
const cors = require('cors');
const app = express();
const cookieParser = require("cookie-parser");
require('dotenv').config();
const port = process.env.PORT || 5000;
const {
    MongoClient,
    ServerApiVersion,
    ObjectId
} = require('mongodb');


// middleware
app.use(cors({
    origin: 'http://localhost:5173',
    credentials: true
}));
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

        const db = client.db("bloodDonationDB");
        const usersCollection = db.collection("users");


        app.post('/users', async (req, res) => {
            const user = req.body;

            try {
                // check if user already exists
                const existing = await usersCollection.findOne({
                    email: user.email
                });
                if (existing) {
                    return res.status(409).send({
                        message: 'User already exists'
                    });
                }

                const result = await usersCollection.insertOne(user);
                res.send(result);
            } catch (err) {
                console.error(err);
                res.status(500).send({
                    message: 'Failed to create user'
                });
            }
        });


        // Check ping
        await client.db("admin").command({
            ping: 1
        });
        console.log("✅ Pinged your deployment. Connected to MongoDB!");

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