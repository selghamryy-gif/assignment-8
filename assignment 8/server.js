const express = require('express');
const { MongoClient, ObjectId } = require('mongodb');

const app = express();
app.use(express.json());

const url = "mongodb://localhost:27017";
const dbName = "assignment8";

let db;

// ---------------- COLLECTION SETUP ROUTES ----------------

// Q1 - explicit collection "books" with validator (title must be non-empty)
app.post('/collection/books', async (req, res) => {
  try {
    const result = await db.command({
      create: "books",
      validator: {
        $jsonSchema: {
          bsonType: "object",
          required: ["title"],
          properties: {
            title: {
              bsonType: "string",
              minLength: 1,
              description: "title must be a non-empty string"
            }
          }
        }
      }
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Q2 - implicit collection "authors", just insert and mongo makes it
app.post('/collection/authors', async (req, res) => {
  try {
    const result = await db.collection('authors').insertOne(req.body);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Q3 - capped collection "logs", 1MB
app.post('/collection/logs/capped', async (req, res) => {
  try {
    const result = await db.command({
      create: "logs",
      capped: true,
      size: 1048576 // 1MB
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Q4 - index on title field
app.post('/collection/books/index', async (req, res) => {
  try {
    const indexName = await db.collection('books').createIndex({ title: 1 });
    res.json(indexName);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------------- BOOKS ROUTES ----------------
// note: specific routes are written before /books/:title
// so express does not think "title", "year" etc. are a book title

// Q9 - find book by title
app.get('/books/title', async (req, res) => {
  try {
    const book = await db.collection('books').findOne({ title: req.query.title });
    res.json(book);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Q10 - find books between two years
app.get('/books/year', async (req, res) => {
  try {
    const from = parseInt(req.query.from);
    const to = parseInt(req.query.to);
    const books = await db.collection('books').find({
      year: { $gte: from, $lte: to }
    }).toArray();
    res.json(books);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Q11 - find books by genre
app.get('/books/genre', async (req, res) => {
  try {
    const books = await db.collection('books').find({
      genres: req.query.genre
    }).toArray();
    res.json(books);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Q12 - skip first 2, limit next 3, sorted by year descending
app.get('/books/skip-limit', async (req, res) => {
  try {
    const books = await db.collection('books')
      .find()
      .sort({ year: -1 })
      .skip(2)
      .limit(3)
      .toArray();
    res.json(books);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Q13 - year stored as integer
app.get('/books/year-integer', async (req, res) => {
  try {
    const books = await db.collection('books').find({
      year: { $type: "int" }
    }).toArray();
    res.json(books);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Q14 - genres does not include Horror or Science Fiction
app.get('/books/exclude-genres', async (req, res) => {
  try {
    const books = await db.collection('books').find({
      genres: { $nin: ["Horror", "Science Fiction"] }
    }).toArray();
    res.json(books);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Q15 - delete books published before a given year
app.delete('/books/before-year', async (req, res) => {
  try {
    const year = parseInt(req.query.year);
    const result = await db.collection('books').deleteMany({
      year: { $lt: year }
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Q16 - aggregate1: books after 2000, sorted by year desc
app.get('/books/aggregate1', async (req, res) => {
  try {
    const result = await db.collection('books').aggregate([
      { $match: { year: { $gt: 2000 } } },
      { $sort: { year: -1 } }
    ]).toArray();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Q17 - aggregate2: books after 2000, only title/author/year
app.get('/books/aggregate2', async (req, res) => {
  try {
    const result = await db.collection('books').aggregate([
      { $match: { year: { $gt: 2000 } } },
      { $project: { _id: 0, title: 1, author: 1, year: 1 } }
    ]).toArray();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Q18 - aggregate3: split genres array into separate documents
app.get('/books/aggregate3', async (req, res) => {
  try {
    const result = await db.collection('books').aggregate([
      { $unwind: "$genres" },
      { $project: { _id: 0, title: 1, genres: 1 } }
    ]).toArray();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Q19 - aggregate4: join logs with books
// (book_id in logs needs to be a real ObjectId matching a book's _id)
app.get('/books/aggregate4', async (req, res) => {
  try {
    const result = await db.collection('logs').aggregate([
      {
        $lookup: {
          from: "books",
          localField: "book_id",
          foreignField: "_id",
          as: "book_details"
        }
      },
      {
        $project: {
          _id: 0,
          action: 1,
          "book_details.title": 1,
          "book_details.author": 1,
          "book_details.year": 1
        }
      }
    ]).toArray();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Q6 - insert many books (send an array in the body, at least 3)
app.post('/books/batch', async (req, res) => {
  try {
    const result = await db.collection('books').insertMany(req.body);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Q5 - insert one book
app.post('/books', async (req, res) => {
  try {
    const result = await db.collection('books').insertOne(req.body);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Q8 - update year for a book by its title
// example: PATCH /books/Future  body: { "year": 2022 }
app.patch('/books/:title', async (req, res) => {
  try {
    const result = await db.collection('books').updateOne(
      { title: req.params.title },
      { $set: { year: req.body.year } }
    );
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------------- LOGS ROUTE ----------------

// Q7 - insert one log
app.post('/logs', async (req, res) => {
  try {
    const result = await db.collection('logs').insertOne(req.body);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------------- START SERVER ----------------

const PORT = 3000;

MongoClient.connect(url).then((client) => {
  db = client.db(dbName);
  console.log("mongodb connected");
  app.listen(PORT, () => {
    console.log(`server running on port ${PORT}`);
  });
}).catch((err) => {
  console.log("could not connect to mongodb", err);
});const express = require('express');
const { MongoClient, ObjectId } = require('mongodb');

const app = express();
app.use(express.json());

const url = "mongodb://localhost:27017";
const dbName = "assignment8";

let db;

// ---------------- COLLECTION SETUP ROUTES ----------------

// Q1 - explicit collection "books" with validator (title must be non-empty)
app.post('/collection/books', async (req, res) => {
  try {
    const result = await db.command({
      create: "books",
      validator: {
        $jsonSchema: {
          bsonType: "object",
          required: ["title"],
          properties: {
            title: {
              bsonType: "string",
              minLength: 1,
              description: "title must be a non-empty string"
            }
          }
        }
      }
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Q2 - implicit collection "authors", just insert and mongo makes it
app.post('/collection/authors', async (req, res) => {
  try {
    const result = await db.collection('authors').insertOne(req.body);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Q3 - capped collection "logs", 1MB
app.post('/collection/logs/capped', async (req, res) => {
  try {
    const result = await db.command({
      create: "logs",
      capped: true,
      size: 1048576 // 1MB
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Q4 - index on title field
app.post('/collection/books/index', async (req, res) => {
  try {
    const indexName = await db.collection('books').createIndex({ title: 1 });
    res.json(indexName);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Q9 - find book by title
app.get('/books/title', async (req, res) => {
  try {
    const book = await db.collection('books').findOne({ title: req.query.title });
    res.json(book);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Q10 - find books between two years
app.get('/books/year', async (req, res) => {
  try {
    const from = parseInt(req.query.from);
    const to = parseInt(req.query.to);
    const books = await db.collection('books').find({
      year: { $gte: from, $lte: to }
    }).toArray();
    res.json(books);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Q11  find books by genre
app.get('/books/genre', async (req, res) => {
  try {
    const books = await db.collection('books').find({
      genres: req.query.genre
    }).toArray();
    res.json(books);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Q12 - skip first 2, limit next 3, sorted by year descending
app.get('/books/skip-limit', async (req, res) => {
  try {
    const books = await db.collection('books')
      .find()
      .sort({ year: -1 })
      .skip(2)
      .limit(3)
      .toArray();
    res.json(books);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Q13 - year stored as integer
app.get('/books/year-integer', async (req, res) => {
  try {
    const books = await db.collection('books').find({
      year: { $type: "int" }
    }).toArray();
    res.json(books);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Q14 - genres does not include Horror or Science Fiction
app.get('/books/exclude-genres', async (req, res) => {
  try {
    const books = await db.collection('books').find({
      genres: { $nin: ["Horror", "Science Fiction"] }
    }).toArray();
    res.json(books);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Q15 - delete books published before a given year
app.delete('/books/before-year', async (req, res) => {
  try {
    const year = parseInt(req.query.year);
    const result = await db.collection('books').deleteMany({
      year: { $lt: year }
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Q16 - aggregate1: books after 2000, sorted by year desc
app.get('/books/aggregate1', async (req, res) => {
  try {
    const result = await db.collection('books').aggregate([
      { $match: { year: { $gt: 2000 } } },
      { $sort: { year: -1 } }
    ]).toArray();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Q17 - aggregate2: books after 2000, only title/author/year
app.get('/books/aggregate2', async (req, res) => {
  try {
    const result = await db.collection('books').aggregate([
      { $match: { year: { $gt: 2000 } } },
      { $project: { _id: 0, title: 1, author: 1, year: 1 } }
    ]).toArray();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Q18 - aggregate3: split genres array into separate documents
app.get('/books/aggregate3', async (req, res) => {
  try {
    const result = await db.collection('books').aggregate([
      { $unwind: "$genres" },
      { $project: { _id: 0, title: 1, genres: 1 } }
    ]).toArray();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Q19 - aggregate4: join logs with books
// (book_id in logs needs to be a real ObjectId matching a book's _id)
app.get('/books/aggregate4', async (req, res) => {
  try {
    const result = await db.collection('logs').aggregate([
      {
        $lookup: {
          from: "books",
          localField: "book_id",
          foreignField: "_id",
          as: "book_details"
        }
      },
      {
        $project: {
          _id: 0,
          action: 1,
          "book_details.title": 1,
          "book_details.author": 1,
          "book_details.year": 1
        }
      }
    ]).toArray();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Q6 - insert many books (send an array in the body, at least 3)
app.post('/books/batch', async (req, res) => {
  try {
    const result = await db.collection('books').insertMany(req.body);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Q5 - insert one book
app.post('/books', async (req, res) => {
  try {
    const result = await db.collection('books').insertOne(req.body);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Q8 - update year for a book by its title
// example: PATCH /books/Future  body: { "year": 2022 }
app.patch('/books/:title', async (req, res) => {
  try {
    const result = await db.collection('books').updateOne(
      { title: req.params.title },
      { $set: { year: req.body.year } }
    );
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// Q7 - insert one log
app.post('/logs', async (req, res) => {
  try {
    const result = await db.collection('logs').insertOne(req.body);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});



const PORT = 3000;

MongoClient.connect(url).then((client) => {
  db = client.db(dbName);
  console.log("mongodb connected");
  app.listen(PORT, () => {
    console.log(`server running on port ${PORT}`);
  });
}).catch((err) => {
  console.log("could not connect to mongodb", err);
});