console.log("Server is starting...");

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const connectDB = require('./config/database');
const Product = require('./models/Product');
const User = require('./models/User');

const app = express();
const PORT = process.env.PORT || 5000;

// Create uploads directory if it doesn't exist
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
}

// Configure multer for image uploads
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, 'uploads/');
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, 'product-' + uniqueSuffix + path.extname(file.originalname));
    }
});

const fileFilter = (req, file, cb) => {
    // Accept images only
    if (file.mimetype.startsWith('image/')) {
        cb(null, true);
    } else {
        cb(new Error('Only image files are allowed!'), false);
    }
};

const upload = multer({
    storage: storage,
    fileFilter: fileFilter,
    limits: {
        fileSize: 5 * 1024 * 1024 // 5MB limit
    }
});

// Connect to MongoDB
connectDB();

// Middleware
app.use(cors());
app.use(bodyParser.json({ limit: '10mb' }));
app.use(bodyParser.urlencoded({ limit: '10mb', extended: true }));
app.use(express.json({ limit: '10mb' }));

// Serve uploaded images statically
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// ==================== AUTHENTICATION ENDPOINTS ====================

// Sign Up endpoint
app.post('/api/signup', async (req, res) => {
    try {
        const { role, name, phone, gender, address, aadhar } = req.body;

        // Validation
        if (!name || !phone || !role) {
            return res.status(400).json({
                success: false,
                message: "Name, phone, and role are required"
            });
        }

        // Check if user already exists
        const existingUser = await User.findOne({ phone });
        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: "User already exists with this phone number"
            });
        }

        // Create new user
        const newUser = new User({
            name,
            phone,
            role,
            gender: gender || '',
            address: address || '',
            aadhar: aadhar || ''
        });

        await newUser.save();

        // Log user registration details to terminal
        console.log("\n" + "=".repeat(60));
        console.log("✅ NEW USER REGISTERED");
        console.log("=".repeat(60));
        console.log(`👤 Name: ${newUser.name}`);
        console.log(`📞 Phone: ${newUser.phone}`);
        console.log(`👔 Role: ${newUser.role}`);
        if (newUser.gender) {
            console.log(`⚧️  Gender: ${newUser.gender}`);
        }
        if (newUser.address) {
            console.log(`📍 Address: ${newUser.address}`);
        }
        if (newUser.aadhar) {
            console.log(`🆔 Aadhar: ${newUser.aadhar}`);
        }
        console.log(`🆔 User ID: ${newUser._id}`);
        console.log(`📅 Registered At: ${newUser.createdAt}`);
        console.log("=".repeat(60) + "\n");

        res.status(201).json({
            success: true,
            message: "Registration successful",
            user: newUser.getPublicProfile()
        });

    } catch (error) {
        console.error("❌ Error during signup:", error);
        
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "User already exists with this phone number"
            });
        }
        
        if (error.name === 'ValidationError') {
            const messages = Object.values(error.errors).map(err => err.message);
            return res.status(400).json({
                success: false,
                message: messages.join(', ')
            });
        }
        
        res.status(500).json({
            success: false,
            message: "Server error. Please try again later."
        });
    }
});

// Sign In endpoint
app.post('/api/signin', async (req, res) => {
    try {
        const { phone } = req.body;

        // Validation
        if (!phone) {
            return res.status(400).json({
                success: false,
                message: "Phone number is required"
            });
        }

        // Find user by phone
        const user = await User.findOne({ phone, isActive: true });

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found. Please sign up first."
            });
        }

        // Log sign in details to terminal
        console.log("\n" + "=".repeat(60));
        console.log("✅ USER SIGNED IN");
        console.log("=".repeat(60));
        console.log(`👤 Name: ${user.name}`);
        console.log(`📞 Phone: ${user.phone}`);
        console.log(`👔 Role: ${user.role}`);
        console.log(`🆔 User ID: ${user._id}`);
        console.log(`📅 Last Login: ${new Date().toISOString()}`);
        console.log("=".repeat(60) + "\n");

        res.status(200).json({
            success: true,
            message: "Sign in successful",
            user: user.getPublicProfile()
        });

    } catch (error) {
        console.error("❌ Error during signin:", error);
        res.status(500).json({
            success: false,
            message: "Server error. Please try again later."
        });
    }
});

// Get user profile endpoint
app.get('/api/user/:phone', async (req, res) => {
    try {
        const user = await User.findOne({ phone: req.params.phone, isActive: true });

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        res.status(200).json({
            success: true,
            user: user.getPublicProfile()
        });

    } catch (error) {
        console.error("❌ Error fetching user:", error);
        res.status(500).json({
            success: false,
            message: "Server error. Please try again later."
        });
    }
});

// Get all users (admin endpoint)
app.get('/api/users', async (req, res) => {
    try {
        const { role } = req.query;
        
        const filter = { isActive: true };
        if (role) {
            filter.role = role;
        }

        const users = await User.find(filter)
            .sort({ createdAt: -1 })
            .lean();

        const transformedUsers = users.map(user => ({
            id: user._id,
            name: user.name,
            phone: user.phone,
            role: user.role,
            gender: user.gender,
            address: user.address,
            email: user.email,
            createdAt: user.createdAt
        }));

        res.status(200).json({
            success: true,
            count: transformedUsers.length,
            users: transformedUsers
        });

    } catch (error) {
        console.error("❌ Error fetching users:", error);
        res.status(500).json({
            success: false,
            message: "Server error. Please try again later."
        });
    }
});

// ==================== PRODUCT ENDPOINTS ====================

// API endpoint to add farmer products with image
app.post('/api/products/add', upload.single('productImage'), async (req, res) => {
    try {
        const {
            farmerName,
            productName,
            category,
            quantity,
            unit,
            pricePerUnit,
            location,
            contactNumber,
            description,
            imageUrl
        } = req.body;

        // Validation
        if (!farmerName || !productName || !category || !quantity || !pricePerUnit || !location || !contactNumber) {
            return res.status(400).json({
                success: false,
                message: "All required fields must be filled"
            });
        }

        // Determine image URL
        let finalImageUrl = imageUrl || '';
        if (req.file) {
            finalImageUrl = `/uploads/${req.file.filename}`;
        }

        // Create new product in MongoDB
        const newProduct = new Product({
            farmerName,
            productName,
            category,
            quantity: parseFloat(quantity),
            unit,
            pricePerUnit: parseFloat(pricePerUnit),
            location,
            contactNumber,
            description: description || "",
            imageUrl: finalImageUrl,
            status: "available"
        });

        // Save to database
        await newProduct.save();

        // Log product details to terminal
        console.log("\n" + "=".repeat(60));
        console.log("✅ NEW PRODUCT ADDED TO DATABASE");
        console.log("=".repeat(60));
        console.log(`📦 Product Name: ${newProduct.productName}`);
        console.log(`👨‍🌾 Farmer Name: ${newProduct.farmerName}`);
        console.log(`📂 Category: ${newProduct.category}`);
        console.log(`📊 Quantity: ${newProduct.quantity} ${newProduct.unit}`);
        console.log(`💰 Price: ₹${newProduct.pricePerUnit}/${newProduct.unit}`);
        console.log(`📍 Location: ${newProduct.location}`);
        console.log(`📞 Contact: ${newProduct.contactNumber}`);
        if (newProduct.description) {
            console.log(`📝 Description: ${newProduct.description}`);
        }
        if (newProduct.imageUrl) {
            console.log(`🖼️  Image: ${newProduct.imageUrl}`);
        }
        console.log(`🆔 Product ID: ${newProduct._id}`);
        console.log(`📅 Created At: ${newProduct.createdAt}`);
        console.log("=".repeat(60) + "\n");

        const productResponse = {
            id: newProduct._id,
            farmerName: newProduct.farmerName,
            productName: newProduct.productName,
            category: newProduct.category,
            quantity: newProduct.quantity,
            unit: newProduct.unit,
            pricePerUnit: newProduct.pricePerUnit,
            location: newProduct.location,
            contactNumber: newProduct.contactNumber,
            description: newProduct.description,
            imageUrl: newProduct.imageUrl,
            status: newProduct.status,
            createdAt: newProduct.createdAt
        };

        res.status(201).json({
            success: true,
            message: "Product added successfully",
            product: productResponse
        });

    } catch (error) {
        console.error("❌ Error adding product:", error);
        
        // Handle validation errors
        if (error.name === 'ValidationError') {
            const messages = Object.values(error.errors).map(err => err.message);
            return res.status(400).json({
                success: false,
                message: messages.join(', ')
            });
        }
        
        res.status(500).json({
            success: false,
            message: "Server error. Please try again later."
        });
    }
});

// API endpoint to get all products
app.get('/api/products', async (req, res) => {
    try {
        // Get all products, sorted by newest first
        const products = await Product.find({ status: 'available' })
            .sort({ createdAt: -1 })
            .lean();

        // Transform _id to id for frontend compatibility
        const transformedProducts = products.map(product => ({
            id: product._id,
            farmerName: product.farmerName,
            productName: product.productName,
            category: product.category,
            quantity: product.quantity,
            unit: product.unit,
            pricePerUnit: product.pricePerUnit,
            location: product.location,
            contactNumber: product.contactNumber,
            description: product.description,
            imageUrl: product.imageUrl,
            status: product.status,
            createdAt: product.createdAt
        }));

        res.status(200).json({
            success: true,
            count: transformedProducts.length,
            products: transformedProducts
        });
    } catch (error) {
        console.error("❌ Error fetching products:", error);
        res.status(500).json({
            success: false,
            message: "Server error. Please try again later."
        });
    }
});

// API endpoint to get product by ID
app.get('/api/products/:id', async (req, res) => {
    try {
        const product = await Product.findById(req.params.id);
        
        if (!product) {
            return res.status(404).json({
                success: false,
                message: "Product not found"
            });
        }

        res.status(200).json({
            success: true,
            product: {
                id: product._id,
                farmerName: product.farmerName,
                productName: product.productName,
                category: product.category,
                quantity: product.quantity,
                unit: product.unit,
                pricePerUnit: product.pricePerUnit,
                location: product.location,
                contactNumber: product.contactNumber,
                description: product.description,
                imageUrl: product.imageUrl,
                status: product.status,
                createdAt: product.createdAt
            }
        });
    } catch (error) {
        console.error("❌ Error fetching product:", error);
        
        if (error.name === 'CastError') {
            return res.status(400).json({
                success: false,
                message: "Invalid product ID"
            });
        }
        
        res.status(500).json({
            success: false,
            message: "Server error. Please try again later."
        });
    }
});

// API endpoint to update product status
app.patch('/api/products/:id/status', async (req, res) => {
    try {
        const { status } = req.body;
        
        if (!['available', 'sold', 'unavailable'].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Invalid status value"
            });
        }

        const product = await Product.findByIdAndUpdate(
            req.params.id,
            { status },
            { new: true, runValidators: true }
        );

        if (!product) {
            return res.status(404).json({
                success: false,
                message: "Product not found"
            });
        }

        res.status(200).json({
            success: true,
            message: "Product status updated",
            product
        });
    } catch (error) {
        console.error("❌ Error updating product:", error);
        res.status(500).json({
            success: false,
            message: "Server error. Please try again later."
        });
    }
});

// API endpoint to update product
app.put('/api/products/:id', upload.single('productImage'), async (req, res) => {
    try {
        const {
            farmerName,
            productName,
            category,
            quantity,
            unit,
            pricePerUnit,
            location,
            contactNumber,
            description,
            imageUrl
        } = req.body;

        // Find existing product
        const existingProduct = await Product.findById(req.params.id);
        if (!existingProduct) {
            return res.status(404).json({
                success: false,
                message: "Product not found"
            });
        }

        // Determine image URL
        let finalImageUrl = imageUrl || existingProduct.imageUrl;
        if (req.file) {
            finalImageUrl = `/uploads/${req.file.filename}`;
            
            // Delete old image if exists
            if (existingProduct.imageUrl && existingProduct.imageUrl.startsWith('/uploads/')) {
                const oldImagePath = path.join(__dirname, existingProduct.imageUrl);
                if (fs.existsSync(oldImagePath)) {
                    fs.unlinkSync(oldImagePath);
                }
            }
        }

        // Update product
        const updatedProduct = await Product.findByIdAndUpdate(
            req.params.id,
            {
                farmerName: farmerName || existingProduct.farmerName,
                productName: productName || existingProduct.productName,
                category: category || existingProduct.category,
                quantity: quantity ? parseFloat(quantity) : existingProduct.quantity,
                unit: unit || existingProduct.unit,
                pricePerUnit: pricePerUnit ? parseFloat(pricePerUnit) : existingProduct.pricePerUnit,
                location: location || existingProduct.location,
                contactNumber: contactNumber || existingProduct.contactNumber,
                description: description || existingProduct.description,
                imageUrl: finalImageUrl
            },
            { new: true, runValidators: true }
        );

        console.log("\n" + "=".repeat(60));
        console.log("✏️  PRODUCT UPDATED");
        console.log("=".repeat(60));
        console.log(`📦 Product Name: ${updatedProduct.productName}`);
        console.log(`👨‍🌾 Farmer Name: ${updatedProduct.farmerName}`);
        console.log(`💰 Price: ₹${updatedProduct.pricePerUnit}/${updatedProduct.unit}`);
        console.log(`🆔 Product ID: ${updatedProduct._id}`);
        console.log("=".repeat(60) + "\n");

        res.status(200).json({
            success: true,
            message: "Product updated successfully",
            product: {
                id: updatedProduct._id,
                farmerName: updatedProduct.farmerName,
                productName: updatedProduct.productName,
                category: updatedProduct.category,
                quantity: updatedProduct.quantity,
                unit: updatedProduct.unit,
                pricePerUnit: updatedProduct.pricePerUnit,
                location: updatedProduct.location,
                contactNumber: updatedProduct.contactNumber,
                description: updatedProduct.description,
                imageUrl: updatedProduct.imageUrl,
                status: updatedProduct.status,
                createdAt: updatedProduct.createdAt
            }
        });
    } catch (error) {
        console.error("❌ Error updating product:", error);
        
        if (error.name === 'ValidationError') {
            const messages = Object.values(error.errors).map(err => err.message);
            return res.status(400).json({
                success: false,
                message: messages.join(', ')
            });
        }
        
        res.status(500).json({
            success: false,
            message: "Server error. Please try again later."
        });
    }
});

// API endpoint to delete product
app.delete('/api/products/:id', async (req, res) => {
    try {
        const product = await Product.findByIdAndDelete(req.params.id);

        if (!product) {
            return res.status(404).json({
                success: false,
                message: "Product not found"
            });
        }

        // Delete associated image file if exists
        if (product.imageUrl && product.imageUrl.startsWith('/uploads/')) {
            const imagePath = path.join(__dirname, product.imageUrl);
            if (fs.existsSync(imagePath)) {
                fs.unlinkSync(imagePath);
            }
        }

        res.status(200).json({
            success: true,
            message: "Product deleted successfully"
        });
    } catch (error) {
        console.error("❌ Error deleting product:", error);
        res.status(500).json({
            success: false,
            message: "Server error. Please try again later."
        });
    }
});

// Health check endpoint
app.get('/api/health', (req, res) => {
    res.status(200).json({
        success: true,
        message: "Server is running",
        database: "MongoDB Atlas connected",
        timestamp: new Date().toISOString()
    });
});

// Start server
app.listen(PORT, () => {
    console.log("\n" + "=".repeat(60));
    console.log("🚀 MANDICONNECT SERVER STARTED");
    console.log("=".repeat(60));
    console.log(`✅ Server running on: http://localhost:${PORT}`);
    console.log(`📦 Products API: http://localhost:${PORT}/api/products`);
    console.log(`👤 Auth API: http://localhost:${PORT}/api/signup & /api/signin`);
    console.log(`🖼️  Image uploads: http://localhost:${PORT}/uploads`);
    console.log(`🔍 Health check: http://localhost:${PORT}/api/health`);
    console.log(`💾 Database: MongoDB Atlas (mandiconnect)`);
    console.log("=".repeat(60) + "\n");
});