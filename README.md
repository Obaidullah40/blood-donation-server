# 🩸 Blood Donation Server

This is the **Backend (Server)** for the Blood Donation Web Application.  
It is built using **Node.js, Express, MongoDB, Firebase Authentication, and Stripe Payment Integration**.

---


## 🔗 Live Client
**[https://blood-donation-91267.web.app](https://blood-donation-91267.web.app)**

---

## 👤 Admin Login Credentials
**Email:** `sheikhmuhammadobaidullah@gmail.com`  
**Password:** `AdssJ754@`

---

## ✨ Features
1. **User Authentication** using Firebase Auth & JWT (HttpOnly Cookie)
2. **Role-based Access Control** – Admin, Volunteer, Donor
3. **Blood Donation Requests** – Create, Manage, and Filter by Status
4. **Funding System** – Users can donate funds via Stripe Payment
5. **Dashboard Statistics** – Total requests, completed donations, total funds
6. **Blog Management** – Admin can create, publish/unpublish, delete blogs
7. **Pagination & Filtering** for large datasets
8. **Secure API Routes** with Firebase Admin SDK
9. **MongoDB Database Integration** with Mongoose
10. **CORS & Security Middleware** for safe API access

---

## 🛠 Technologies Used
- **Node.js** & **Express.js**
- **MongoDB** & **Mongoose**
- **Firebase Admin SDK**
- **Stripe Payment Gateway**
- **JWT Authentication** (HttpOnly Cookies)
- **dotenv** for environment variables
- **cors** for cross-origin access
- **morgan** for API logging

---

## 🚀 Installation & Setup

```bash
# Clone the repository
git clone https://github.com/Obaidullah40/blood-donation-server.git

# Go into the directory
cd blood-donation-server

# Install dependencies
npm install

# Create a .env file and add the required environment variables
touch .env

# Run the server (development mode)
npm run dev

# Or run in production
npm start
