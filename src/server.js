import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { errorHandler } from './middleware/errorHandler.js';

// Import Firebase config to initialize
import './config/firebase.js';

// Import routes
import superAdminRoutes from './routes/superAdmin.js';
import eventRoutes from './routes/events.js';
import qrRoutes from './routes/qrs.js';
import guestRoutes from './routes/guests.js';
import mediaRoutes from './routes/media.js';
import userRoutes from './routes/users.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors({
  origin: process.env.CORS_ORIGIN || 'http://localhost:4200',
  credentials: true,
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// API Routes
app.use('/api/super-admin', superAdminRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/qrs', qrRoutes);
app.use('/api/guests', guestRoutes);
app.use('/api/media', mediaRoutes);
app.use('/api/users', userRoutes);

// Error handling middleware (must be last)
app.use(errorHandler);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// Start server
if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
  });
}

export default app;
