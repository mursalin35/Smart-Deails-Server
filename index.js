const express = require("express");
const cors = require("cors");
require("dotenv").config();
// jwt token
var jwt = require("jsonwebtoken");
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
const app = express();
const admin = require("firebase-admin");
const port = process.env.PORT || 3000;
// console.log(process.env);

// firebase token verify
// line 6
const serviceAccount = require("./firebase-admin-key.json");
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

// middleware
app.use(cors());
app.use(express.json());

// user api check middleware
const logger = (req, res, next) => {
  console.log("logging info");
  next();
};

// verify firebase token middleware
const verifyFirebaseAxiosToken = async (req, res, next) => {
  const authorization = req.headers.authorization;
  if (!authorization) {
    return res.status(401).send({ message: "unauthorized access" });
  }
  const token = authorization.split(" ")[1];
  try {
    const decoded = await admin.auth().verifyIdToken(token);
    console.log("inside token", decoded);
    req.token_email = decoded.email;
    next();
  } catch (error) {
    return res.status(401).send({message: 'unauthorized access'})
  }
};
// // verify firebase token middleware
// const verifyFirebaseToken = async (req, res, next) => {
//   console.log("in the verify firebase middleware", req.headers.authorization);
//   if (!req.headers.authorization) {
//     return res.status(401).send({ message: "unauthorized access" });
//   }
//   const token = req.headers.authorization.split(" ")[1];
//   if (!token) {
//     return res.status(401).send({ message: "unauthorized access" });
//   }
//   // verify token
//   try {
//     const userInfo = await admin.auth().verifyIdToken(token);
//     req.token_email = userInfo.email;
//     console.log("after token validation", userInfo);
//     next();
//   } catch {
//     return res.status(401).send({ message: "unauthorized access" });
//   }
// };

// localStorage verify => token 2
const verifyJWTtoken = (req, res, next) => {
  const authorization = req.headers.authorization;
  if (!authorization) {
    return res.status(401).send({ message: "unauthorize access" });
  }
  const token = authorization.split(" ")[1];
  if (!token) {
    return res.status(401).send({ message: "unauthorize access" });
  }
  jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.status(401).send({ message: "unauthorize access" });
    }
    console.log("after decoded", decoded);
    req.token_email = decoded.email;
    next();
  });
};



const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.vx3mlx4.mongodb.net/?appName=Cluster0`;

const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

app.get("/", (req, res) => {
  res.send("smart server is running");
});

async function run() {
  try {
    await client.connect();

    const db = client.db("smart_db");
    const productsCollection = db.collection("products");
    const bidsCollection = db.collection("bids");
    const userCollection = db.collection("users");

    // jwt releted api
    app.post("/getToken", (req, res) => {
      const loggedUser = req.body;
      const token = jwt.sign(loggedUser, process.env.JWT_SECRET, {
        expiresIn: "1h",
      });
      res.send({ token: token });
    });

    // -------------------- User API --------------------
    app.post("/users", async (req, res) => {
      const newUSer = req.body;
      const email = req.body.email;
      const query = { email: email };
      const existingUser = await userCollection.findOne(query);
      if (existingUser) {
        res.send({ message: "user already exist" });
      } else {
        const result = await userCollection.insertOne(newUSer);
        res.send(result);
      }
    });

    // -------------------- Products API --------------------
    app.get("/products", async (req, res) => {
      //   const projectFields = {
      //     _id: 0,
      //     title: 1,
      //     price_min: 1,
      //     price_max: 1,
      //     image: 1,
      //   };
      //   const cursor = productsCollection
      //     .find()
      //     .sort({ price_min: 1 })
      //     .skip(2)
      //     .limit(3)
      //     .project(projectFields);
      console.log(req.query);
      const email = req.query.email;
      const query = {};
      if (email) {
        query.email = email;
      }

      const cursor = productsCollection.find(query);
      const result = await cursor.toArray();
      res.send(result);
    });

    // Latest products API
    app.get("/latest-products", async (req, res) => {
      const cursor = productsCollection
        .find()
        .sort({ created_at: -1 })
        .limit(6);
      const result = await cursor.toArray();
      res.send(result);
    });

    // ✅ FIXED: এখানে new ObjectId() বাদ দেওয়া হয়েছে কারণ _id string আকারে আছে
    app.get("/products/:id", async (req, res) => {
      const id = req.params.id;
      const query = { _id: id }; // 🔧 আগের ছিল new ObjectId(id)
      const result = await productsCollection.findOne(query);
      res.send(result);
    });

    app.post("/products", verifyFirebaseAxiosToken, async (req, res) => {
      const newProduct = req.body;
      const result = await productsCollection.insertOne(newProduct);
      res.send(result);
    });

    // ✅ FIXED: একইভাবে update route এও ObjectId বাদ
    app.patch("/products/:id", async (req, res) => {
      const id = req.params.id;
      const updatedProduct = req.body;
      const query = { _id: id }; // 🔧 new ObjectId(id) বাদ
      const update = {
        $set: {
          name: updatedProduct.name,
          price: updatedProduct.price,
        },
      };
      const result = await productsCollection.updateOne(query, update);
      res.send(result);
    });

    // ✅ FIXED: delete route এও ObjectId বাদ
    app.delete("/products/:id", async (req, res) => {
      const id = req.params.id;
      const query = { _id: id }; // 🔧 আগের ছিল new ObjectId(id)
      const result = await productsCollection.deleteOne(query);
      res.send(result);
    });
    // --------------------------------------------------------------------------------------
    // bids token localStorage verify - token 2
    app.get("/bids", verifyFirebaseAxiosToken, async (req, res) => { //verifyJWTtoken <= no axios
      const email = req.query.email;
      const query = {};
      if (email) {
        query.buyer_email = email;
      }
      // verify user have access to see this data
      if (email !== req.token_email) {
        return res.status(403).send({ message: "forbidden access" });
      }
      const cursor = bidsCollection.find(query);
      const result = await cursor.toArray();
      res.send(result);
    });

    // // -------------------- Bids API Firebase token verify--------------------
    // app.get("/bids", logger, verifyFirebaseToken, async (req, res) => {
    //   // console.log('headers', req.headers)
    //   const email = req.query.email;
    //   const query = {};
    //   if (email) {
    //     if (email !== req.token_email) {
    //       return res.status(403).send({ message: "forbidden access" });
    //     }
    //     query.buyer_email = email;
    //   }

    //   const cursor = bidsCollection.find(query);
    //   const result = await cursor.toArray();
    //   res.send(result);
    // });

    // product bids surch
    app.get(
      "/products/bids/:productId",
      verifyFirebaseToken,
      async (req, res) => {
        const productId = req.params.productId;
        const query = { product: productId };
        const cursor = bidsCollection.find(query).sort({ bid_price: -1 });
        const result = await cursor.toArray();
        res.send(result);
      }
    );

    // My bids delete by handle
    app.delete("/bids/:id", async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };
      const result = await bidsCollection.deleteOne(query);
      res.send(result);
    });

    app.post("/bids", async (req, res) => {
      const newBids = req.body;
      const result = await bidsCollection.insertOne(newBids);
      res.send(result);
    });

    // ✅ FIXED: bids এর _id ও string হিসেবে ধরা হবে
    app.delete("/bids/:id", async (req, res) => {
      const id = req.params.id;
      const query = { _id: id }; // 🔧 ObjectId বাদ
      const result = await bidsCollection.deleteOne(query);
      res.send(result);
    });

    app.get("/bids/:id", async (req, res) => {
      const id = req.params.id;
      const query = { _id: id }; // 🔧 ObjectId বাদ
      const result = await bidsCollection.findOne(query);
      res.send(result);
    });

    // ✅ Connection check
    // await client.db("admin").command({ ping: 1 });
    console.log(
      "Pinged your deployment. You successfully connected to MongoDB!"
    );
  } finally {
  }
}
run().catch(console.dir);

app.listen(port, () => {
  console.log(`smart server is running port: ${port}`);
});
