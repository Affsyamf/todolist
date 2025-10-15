require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const {createClient} = require('redis');


//inisialisasi express dan redis
const app = express();
const client = createClient({
  url: 'redis://127.0.0.1:6379'
});

app.use(cors());
app.use(express.json());

client.on('error', (err) => console.log('Redis Client Error', err));

app.post('/api/register', async (req, res) => {
    const {username, password} = req.body;
   
    if (!username || !password) {
        return res.status(400).json({message: 'Username and password are required'});
    }

try{
    const userKey = `user: ${username}`;
    const userExists = await client.exists(userKey);
    if (userExists) {
        return res.status(400).json({message: 'Username already exists'});
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    await client.hset(userKey, {
        password: hashedPassword,
    }) 
    res.status(201).json({message: 'User registered successfully'});
}catch (error) {
    console.log(error);
    res.status(500).json({message: 'Internal server error'});
   }
})

app.post('/api/login', async (req, res) => {
    const {username, password} = req.body;
    
    try {
        const userKey = `user:${username}`;
        const user = await client.hGetAll(userKey);

        if (Object.keys(user).length === 0) {
            return res.status(400).json({message: 'Invalid username or password'});
        }

        const isPasswordValid = await bcrypt.compare(password, user.password);
        if (!isPasswordValid) {
            return res.status(400).json({message: 'Invalid username or password'});
        }

        const token = jwt.sign(
            {username: username},
            process.env.JWT_SECRET,
            {expiresIn: '1h'}
        )
        res.json({ message: 'login berhasil', token});
    }catch (error) {
        console.log(error);
        res.status(500).json({message: 'Internal server error'});
    }
})

//midedleware untuk verifikasi token
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (token == null) return res.sendStatus(401); 
        jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
            if (err) return res.sendStatus(403);
            req.user = user;
            next();
        });
}

//endpoint todo dibawah middleware

app.get('/api/todos', authenticateToken, async (req, res) => {
    try{
        const todosKey = `todos : ${req.user.username}`;
        const todos = await client.lrange(todosKey, 0, -1)
        const parsedTodos = todos.map((todo) => JSON.parse(todo));
        res.json(parsedTodos);
    } catch (error) {
        console.log(error);
        res.status(500).json({message: 'Internal server error'});
    }
})


//post todo
app.post('/api/todos', authenticateToken, async (req, res) => {
    const {text} = req.body;
    if (!text) {
        return res.status(400).json({message: 'Text is required'});
    }   

    const newTodo = {
        id: Date.now(). toString(),
        text: text,
        completed: false,
    }

    try {
        const todosKey = `todos:${req.user.username}`;
        await client.lPush(todosKey, JSON.stringify(newTodo));
        res.status(201).json(newTodo);
    }catch (error) {
        console.log(error);
        res.status(500).json({message: 'Gagal Menambahkan Todo'});
    }
})



//update todo
app.put('/api/todos/:id', authenticateToken, async (req, res) => {
    const {id} = req.params;
    const {text, completed} = req.body;
    const todosKey = `todos:${req.user.username}`;

    try {
        const todos = await client.lRange(todosKey, 0, -1);
        let todoToUpdate = null;
        let indexToUpdate = -1;

        for (let i = 0; i < todos.length; i++) {
            const currentTodo = JSON.parse(todos[i])
            if (currentTodo.id === id) {
                todoToUpdate = currentTodo;
                indexToUpdate = i;
                break;
            }
        }
        if (!todoToUpdate) {
        return res.status(404).json({message: 'Todo not found'});
    }

    todoToUpdate.completed = completed ?? todoToUpdate.completed;
    todoToUpdate.text = text ?? todoToUpdate.text;

    await client.lSet(todosKey, indexToUpdate, JSON.stringify(todoToUpdate));
    res.json(todoToUpdate);
    }catch (error) {
        console.log(error);
        res.status(500).json({message: 'Gagal Update Todo'});
    }
})


//delete todo

app.delete('/api/todos/:id', authenticateToken, async (req, res) => {
    const {id} = req.params;
    const todosKey = `todos:${req.user.username}`;

    try{
        const todos = await client.lRange(todosKey, 0, -1);
        const todoToDelete = todos.find((todo) => JSON.parse(todo).id === id);

        if (!todoToDelete) {
            return res.status(404).json({message: 'Todo not found'});
        }

        await client.lRem(todosKey, 1, todoToDelete);
        res.json({message: 'Todo deleted successfully'});
    }catch (error) {
        console.log(error);
        res.status(500).json({message: 'Gagal menghapus todo'})
    }
})

//menjalankan server
const startServer = async () => {
    try {
        await client.connect();
        console.log('Connected to Redis');

        const PORT = process.env.PORT || 5000;
        app.listen(PORT, () => {
        console.log(`Server running on port ${PORT}`);
        })
    }catch (error) {
        console.log('Gagal terhubung ke Redis', error);
        process.exit(1);
    }
}

startServer();