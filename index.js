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


// test route
app.get("/", (req, res) => {
  res.send("Blood Donation Server is running");
});

app.listen(port, () => {
  console.log("Server running on port", port);
});